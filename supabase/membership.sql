-- 会员/积分系统（Supabase）
-- 在 Supabase SQL Editor 中执行一次。执行后把生产环境 MEMBERSHIP_STORE 设为 supabase（或留空，默认 supabase），
-- 并确保 SUPABASE_SERVICE_ROLE_KEY 已配置。测试环境可用 MEMBERSHIP_TEST_MODE=1 走本地 JSON 存储。

begin;
create extension if not exists "pgcrypto";

create table if not exists public.membership_accounts (
  user_id uuid primary key references auth.users(id) on delete cascade,
  email text,
  plan text not null default 'free',
  membership_expires_at timestamptz,
  points_balance integer not null default 0 check (points_balance >= 0),
  welcome_granted boolean not null default false,
  invite_code text unique,
  referred_by uuid references auth.users(id) on delete set null,
  referral_rewarded boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.membership_orders (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  out_trade_no text not null unique,
  plan_id text not null,
  provider text not null check (provider in ('wechat', 'alipay')),
  amount_cents integer not null check (amount_cents > 0),
  points integer not null check (points >= 0),
  status text not null default 'pending' check (status in ('pending', 'paid', 'failed', 'refunded')),
  provider_trade_no text,
  paid_at timestamptz,
  pay_payload jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists idx_membership_orders_user on public.membership_orders(user_id, created_at desc);

create table if not exists public.membership_point_ledger (
  id bigserial primary key,
  user_id uuid not null references auth.users(id) on delete cascade,
  delta integer not null,
  balance_after integer not null,
  kind text not null,
  feature text,
  ref_id text,
  note text,
  created_at timestamptz not null default now()
);
create unique index if not exists uq_membership_ledger_user_ref
  on public.membership_point_ledger(user_id, ref_id)
  where ref_id is not null;
create index if not exists idx_membership_ledger_user_time
  on public.membership_point_ledger(user_id, created_at desc);

create table if not exists public.membership_referrals (
  id uuid primary key default gen_random_uuid(),
  inviter_user_id uuid not null references auth.users(id) on delete cascade,
  invitee_user_id uuid not null unique references auth.users(id) on delete cascade,
  invite_code text not null,
  status text not null default 'pending' check (status in ('pending', 'rewarded', 'rewarded_capped', 'cancelled')),
  inviter_reward integer not null default 0,
  invitee_reward integer not null default 0,
  created_at timestamptz not null default now(),
  rewarded_at timestamptz
);
create index if not exists idx_membership_referrals_inviter on public.membership_referrals(inviter_user_id, created_at desc);

-- ── RLS：用户只能读自己的记录；写操作只允许 service_role ──
alter table public.membership_accounts enable row level security;
alter table public.membership_orders enable row level security;
alter table public.membership_point_ledger enable row level security;
alter table public.membership_referrals enable row level security;

drop policy if exists "membership_accounts_select_own" on public.membership_accounts;
create policy "membership_accounts_select_own" on public.membership_accounts
  for select using (auth.uid() = user_id);

drop policy if exists "membership_orders_select_own" on public.membership_orders;
create policy "membership_orders_select_own" on public.membership_orders
  for select using (auth.uid() = user_id);

drop policy if exists "membership_ledger_select_own" on public.membership_point_ledger;
create policy "membership_ledger_select_own" on public.membership_point_ledger
  for select using (auth.uid() = user_id);

drop policy if exists "membership_referrals_select_own" on public.membership_referrals;
create policy "membership_referrals_select_own" on public.membership_referrals
  for select using (auth.uid() = inviter_user_id or auth.uid() = invitee_user_id);

-- ── 初始化账户：免费体验按浏览器计，注册不重复赠送 ──
create or replace function public.membership_ensure_account(
  p_user_id uuid,
  p_email text default '',
  p_welcome_points integer default 0,
  p_invite_code text default null
) returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_account public.membership_accounts%rowtype;
  v_code text;
  v_created boolean := false;
  v_i integer;
begin
  select * into v_account from public.membership_accounts where user_id = p_user_id;
  if found then
    return to_jsonb(v_account);
  end if;

  v_code := nullif(upper(p_invite_code), '');
  for v_i in 1..5 loop
    if v_code is null or exists (select 1 from public.membership_accounts where invite_code = v_code) then
      v_code := upper(substr(md5(random()::text || clock_timestamp()::text || p_user_id::text), 1, 8));
    end if;
    begin
      insert into public.membership_accounts (
        user_id, email, plan, points_balance, welcome_granted, invite_code, created_at, updated_at
      ) values (
        p_user_id, coalesce(p_email, ''), 'free', greatest(coalesce(p_welcome_points, 0), 0), p_welcome_points > 0, v_code, now(), now()
      ) on conflict (user_id) do nothing
      returning * into v_account;
      if v_account.user_id is not null then
        v_created := true;
      end if;
      exit;
    exception when unique_violation then
      v_code := null;
      v_account := null;
    end;
  end loop;

  if not v_created then
    select * into v_account from public.membership_accounts where user_id = p_user_id;
  end if;
  if v_account.user_id is null then
    raise exception 'membership_ensure_account_failed';
  end if;

  if v_created and p_welcome_points > 0 then
    insert into public.membership_point_ledger (
      user_id, delta, balance_after, kind, ref_id, note, created_at
    ) values (
      p_user_id, greatest(coalesce(p_welcome_points, 0), 0), v_account.points_balance, 'welcome', 'welcome:' || p_user_id::text, '新用户注册赠送', now()
    ) on conflict do nothing;
  end if;

  select * into v_account from public.membership_accounts where user_id = p_user_id;
  return to_jsonb(v_account);
end;
$$;

revoke execute on function public.membership_ensure_account(uuid, text, integer, text) from public, anon, authenticated;
grant execute on function public.membership_ensure_account(uuid, text, integer, text) to service_role;

-- 新注册用户自动创建账户
create or replace function public.membership_handle_new_user() returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  begin
    perform public.membership_ensure_account(new.id, coalesce(new.email, ''), 0, null);
  exception when others then
    -- 不让会员初始化问题阻断 auth 注册
    raise warning 'membership_handle_new_user failed: %', sqlerrm;
  end;
  return new;
end;
$$;

drop trigger if exists on_auth_user_created_membership on auth.users;
create trigger on_auth_user_created_membership
  after insert on auth.users
  for each row execute function public.membership_handle_new_user();

-- ── 原子扣减积分（含幂等、会员 BYOK 免扣、每日首次问答免费）──
create or replace function public.membership_consume_points(
  p_user_id uuid,
  p_feature text,
  p_cost integer,
  p_label text default '',
  p_ref_id text default null,
  p_byok boolean default false,
  p_daily_free boolean default false,
  p_daily_key text default null
) returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_account public.membership_accounts%rowtype;
  v_existing public.membership_point_ledger%rowtype;
  v_cost integer := greatest(coalesce(p_cost, 0), 0);
begin
  select * into v_account from public.membership_accounts where user_id = p_user_id for update;
  if not found then
    return jsonb_build_object('status', 'account_missing');
  end if;

  if v_account.plan <> 'annual' or v_account.membership_expires_at is null or v_account.membership_expires_at <= now() then
    return jsonb_build_object('status', 'inactive');
  end if;
  if p_byok and v_account.plan = 'annual' and v_account.membership_expires_at is not null and v_account.membership_expires_at > now() then
    return jsonb_build_object('status', 'free_byok', 'balance', v_account.points_balance, 'account', to_jsonb(v_account));
  end if;

  if p_ref_id is not null then
    select * into v_existing from public.membership_point_ledger
      where user_id = p_user_id and ref_id = p_ref_id and kind = 'usage'
      limit 1;
    if found then
      return jsonb_build_object('status', 'already', 'balance', v_account.points_balance, 'account', to_jsonb(v_account));
    end if;
  end if;

  if p_daily_free and p_daily_key is not null then
    select * into v_existing from public.membership_point_ledger
      where user_id = p_user_id and ref_id = p_daily_key
      limit 1;
    if not found then
      insert into public.membership_point_ledger (
        user_id, delta, balance_after, kind, feature, ref_id, note, created_at
      ) values (
        p_user_id, 0, v_account.points_balance, 'daily_free', p_feature, p_daily_key, '每日首次知识问答免费', now()
      ) on conflict do nothing;
      return jsonb_build_object('status', 'free_daily', 'balance', v_account.points_balance, 'account', to_jsonb(v_account));
    end if;
  end if;

  if v_account.points_balance < v_cost then
    return jsonb_build_object('status', 'insufficient', 'balance', v_account.points_balance, 'required', v_cost);
  end if;

  update public.membership_accounts
    set points_balance = points_balance - v_cost, updated_at = now()
    where user_id = p_user_id
    returning * into v_account;

  insert into public.membership_point_ledger (
    user_id, delta, balance_after, kind, feature, ref_id, note, created_at
  ) values (
    p_user_id, -v_cost, v_account.points_balance, 'usage', p_feature, p_ref_id, coalesce(nullif(p_label, ''), p_feature), now()
  );

  return jsonb_build_object('status', 'ok', 'balance', v_account.points_balance, 'account', to_jsonb(v_account));
end;
$$;

revoke execute on function public.membership_consume_points(uuid, text, integer, text, text, boolean, boolean, text) from public, anon, authenticated;
grant execute on function public.membership_consume_points(uuid, text, integer, text, text, boolean, boolean, text) to service_role;

-- ── 退款（幂等）──
create or replace function public.membership_refund_points(
  p_user_id uuid,
  p_feature text,
  p_amount integer,
  p_ref_id text,
  p_reason text default ''
) returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_account public.membership_accounts%rowtype;
  v_existing public.membership_point_ledger%rowtype;
  v_amount integer := greatest(coalesce(p_amount, 0), 0);
begin
  select * into v_account from public.membership_accounts where user_id = p_user_id for update;
  if not found then
    return jsonb_build_object('status', 'account_missing');
  end if;
  if v_amount <= 0 then
    return jsonb_build_object('status', 'nothing', 'balance', v_account.points_balance);
  end if;
  if p_ref_id is not null then
    select * into v_existing from public.membership_point_ledger where user_id = p_user_id and ref_id = p_ref_id limit 1;
    if found then
      return jsonb_build_object('status', 'already', 'balance', v_account.points_balance);
    end if;
  end if;
  update public.membership_accounts
    set points_balance = points_balance + v_amount, updated_at = now()
    where user_id = p_user_id
    returning * into v_account;
  insert into public.membership_point_ledger (
    user_id, delta, balance_after, kind, feature, ref_id, note, created_at
  ) values (
    p_user_id, v_amount, v_account.points_balance, 'refund', p_feature, p_ref_id, coalesce(nullif(p_reason, ''), '研究未成功完成，自动退回积分'), now()
  );
  return jsonb_build_object('status', 'refunded', 'balance', v_account.points_balance, 'account', to_jsonb(v_account));
end;
$$;

revoke execute on function public.membership_refund_points(uuid, text, integer, text, text) from public, anon, authenticated;
grant execute on function public.membership_refund_points(uuid, text, integer, text, text) to service_role;

-- ── 订单支付完成：幂等、原子开通/续费、赠送积分 ──
create or replace function public.membership_complete_order(
  p_out_trade_no text,
  p_provider_trade_no text default null,
  p_provider text default null
) returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_order public.membership_orders%rowtype;
  v_account public.membership_accounts%rowtype;
  v_base timestamptz;
  v_days integer := 0;
begin
  select * into v_order from public.membership_orders where out_trade_no = p_out_trade_no for update;
  if not found then
    return jsonb_build_object('status', 'not_found');
  end if;
  select * into v_account from public.membership_accounts where user_id = v_order.user_id for update;
  if not found then
    return jsonb_build_object('status', 'invalid', 'message', '会员账户不存在');
  end if;
  if p_provider is distinct from v_order.provider or nullif(p_provider_trade_no,'') is null then
    return jsonb_build_object('status', 'invalid', 'message', '支付渠道或流水号无效');
  end if;
  if v_order.status = 'paid' then
    return jsonb_build_object('status', 'already_paid', 'order', to_jsonb(v_order), 'account', to_jsonb(v_account));
  end if;
  if v_order.status <> 'pending' then
    return jsonb_build_object('status', 'invalid', 'message', '订单状态不可支付');
  end if;

  if v_order.plan_id = 'annual' then
    if v_account.plan <> 'annual' or coalesce(v_account.membership_expires_at, now()) <= now() then
      v_account.points_balance := 0;
    end if;
    v_days := 365;
    v_base := greatest(coalesce(v_account.membership_expires_at, now()), now());
    v_account.membership_expires_at := v_base + (v_days || ' days')::interval;
    v_account.plan := 'annual';
  end if;

  update public.membership_accounts
    set plan = v_account.plan,
        membership_expires_at = v_account.membership_expires_at,
        points_balance = v_account.points_balance + v_order.points,
        updated_at = now()
    where user_id = v_account.user_id
    returning * into v_account;

  insert into public.membership_point_ledger (
    user_id, delta, balance_after, kind, feature, ref_id, note, created_at
  ) values (
    v_account.user_id, v_order.points, v_account.points_balance, 'order', v_order.plan_id,
    'order:' || v_order.out_trade_no,
    case when v_order.plan_id = 'annual' then '年度会员开通/续费' else '会员订单' end,
    now()
  ) on conflict do nothing;

  update public.membership_orders
    set status = 'paid',
        provider_trade_no = coalesce(nullif(p_provider_trade_no, ''), provider_trade_no),
        provider = coalesce(nullif(p_provider, ''), provider),
        paid_at = now(),
        updated_at = now()
    where id = v_order.id
    returning * into v_order;

  return jsonb_build_object('status', 'paid', 'order', to_jsonb(v_order), 'account', to_jsonb(v_account));
end;
$$;

revoke execute on function public.membership_complete_order(text, text, text) from public, anon, authenticated;
grant execute on function public.membership_complete_order(text, text, text) to service_role;

-- ── 邀请奖励：好友首次研究成功后，邀请人 +30、好友 +10（邀请人每月最多 10 个有效邀请）──
create or replace function public.membership_complete_referral(p_invitee_user_id uuid) returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_ref public.membership_referrals%rowtype;
  v_inviter public.membership_accounts%rowtype;
  v_invitee public.membership_accounts%rowtype;
  v_count integer := 0;
  v_inviter_reward integer := 0;
  v_invitee_reward integer := 10;
  v_status text;
begin
  select * into v_ref from public.membership_referrals
    where invitee_user_id = p_invitee_user_id and status = 'pending'
    for update;
  if not found then
    return jsonb_build_object('status', 'none');
  end if;
  select * into v_inviter from public.membership_accounts where user_id = v_ref.inviter_user_id for update;
  select * into v_invitee from public.membership_accounts where user_id = v_ref.invitee_user_id for update;
  if v_inviter.user_id is null or v_invitee.user_id is null then
    return jsonb_build_object('status', 'missing_account');
  end if;

  select count(*) into v_count from public.membership_referrals
    where inviter_user_id = v_inviter.user_id
      and status in ('rewarded', 'rewarded_capped')
      and rewarded_at is not null
      and (rewarded_at at time zone 'Asia/Shanghai') >= date_trunc('month', now() at time zone 'Asia/Shanghai');

  if v_count < 10 then
    v_inviter_reward := 30;
    v_status := 'rewarded';
  else
    v_status := 'rewarded_capped';
  end if;

  if v_inviter_reward > 0 then
    update public.membership_accounts
      set points_balance = points_balance + v_inviter_reward, updated_at = now()
      where user_id = v_inviter.user_id;
    insert into public.membership_point_ledger (
      user_id, delta, balance_after, kind, feature, ref_id, note, created_at
    ) values (
      v_inviter.user_id, v_inviter_reward,
      (select points_balance from public.membership_accounts where user_id = v_inviter.user_id),
      'invite_bonus', 'invite', 'invite-inviter:' || p_invitee_user_id::text,
      '邀请好友奖励（好友完成首次研究）', now()
    ) on conflict do nothing;
  end if;

  if v_invitee_reward > 0 then
    update public.membership_accounts
      set points_balance = points_balance + v_invitee_reward, updated_at = now()
      where user_id = v_invitee.user_id;
    insert into public.membership_point_ledger (
      user_id, delta, balance_after, kind, feature, ref_id, note, created_at
    ) values (
      v_invitee.user_id, v_invitee_reward,
      (select points_balance from public.membership_accounts where user_id = v_invitee.user_id),
      'invite_bonus', 'invite', 'invite-invitee:' || p_invitee_user_id::text,
      '填写邀请码奖励（完成首次研究）', now()
    ) on conflict do nothing;
  end if;

  update public.membership_referrals
    set status = v_status, inviter_reward = v_inviter_reward, invitee_reward = v_invitee_reward, rewarded_at = now()
    where id = v_ref.id;

  update public.membership_accounts
    set referral_rewarded = true, updated_at = now()
    where user_id = v_invitee.user_id;

  select * into v_invitee from public.membership_accounts where user_id = v_invitee.user_id;
  return jsonb_build_object(
    'status', v_status,
    'inviter_reward', v_inviter_reward,
    'invitee_reward', v_invitee_reward,
    'invitee_balance', v_invitee.points_balance
  );
end;
$$;

revoke execute on function public.membership_complete_referral(uuid) from public, anon, authenticated;
grant execute on function public.membership_complete_referral(uuid) to service_role;

-- 订单确认只允许服务端执行。同一渠道交易号不能给多张订单开通。
create unique index if not exists uq_membership_provider_trade
  on public.membership_orders(provider, provider_trade_no) where provider_trade_no is not null;
grant select, insert, update on public.membership_accounts, public.membership_orders,
  public.membership_point_ledger, public.membership_referrals to service_role;
grant usage on sequence public.membership_point_ledger_id_seq to service_role;

-- 仅保存随机浏览器标识的摘要和研究轮次摘要，不存提问、IP 或邮箱。
create table if not exists public.membership_trials (
  visitor text primary key,
  rounds text[] not null default '{}',
  updated_at timestamptz not null default now()
);
alter table public.membership_trials enable row level security;
revoke all on public.membership_trials from public, anon, authenticated;
grant select, insert, update on public.membership_trials to service_role;

create or replace function public.membership_trial(
  p_visitor text, p_round text, p_action text, p_limit integer
) returns jsonb language plpgsql security invoker set search_path = '' as $$
declare
  keys text[];
  charged boolean := false;
begin
  if p_action = 'read' then
    select rounds into keys from public.membership_trials where visitor = p_visitor;
  else
    if p_action not in ('reserve','refund') or nullif(p_round,'') is null then
      raise exception 'invalid trial action';
    end if;
    insert into public.membership_trials(visitor) values (p_visitor) on conflict do nothing;
    select rounds into keys from public.membership_trials where visitor = p_visitor for update;
    if p_action = 'refund' then
      keys := array_remove(keys, p_round);
    elsif not (p_round = any(keys)) then
      if cardinality(keys) >= p_limit then
        return jsonb_build_object('ok',false,'remaining',0);
      end if;
      keys := array_append(keys, p_round);
      charged := true;
    end if;
    update public.membership_trials set rounds = keys, updated_at = now() where visitor = p_visitor;
  end if;
  return jsonb_build_object('ok',true,'charged',charged,'remaining',greatest(0,p_limit-coalesce(cardinality(keys),0)));
end;
$$;
revoke execute on function public.membership_trial(text,text,text,integer) from public,anon,authenticated;
grant execute on function public.membership_trial(text,text,text,integer) to service_role;
-- 人工确认收款后签发，兑换时才开通权益。仅服务端可以调用。
alter table public.membership_orders drop constraint if exists membership_orders_provider_check;
alter table public.membership_orders add constraint membership_orders_provider_check
  check (provider in ('wechat', 'alipay', 'manual'));

create table if not exists public.membership_codes (
  id uuid primary key default gen_random_uuid(),
  recipient uuid references public.membership_accounts(user_id) on delete cascade,
  target text, -- 仅保留旧记录
  issuer uuid not null,
  hash text unique not null,
  suffix text not null,
  issued timestamptz not null default now(),
  used timestamptz,
  revoked timestamptz,
  revoker uuid,
  check (used is null or revoked is null)
);
-- 已发行的绑定码保留 recipient，新码首次核销时记录领取人。
alter table public.membership_codes alter column recipient drop not null, alter column target drop not null;
drop index if exists public.membership_code_pending;
drop function if exists public.membership_code_action(text,uuid,text,uuid,text,text,integer,integer);
create index if not exists membership_code_recent on public.membership_codes(issued desc);
alter table public.membership_codes enable row level security;
revoke all on public.membership_codes from public, anon, authenticated;

create or replace function public.membership_code_action(
  p_action text, p_actor uuid, p_id uuid, p_hash text, p_suffix text, p_price integer, p_points integer
) returns jsonb language plpgsql security definer set search_path = public as $$
declare
  v_code public.membership_codes%rowtype;
  v_id uuid;
  v_result jsonb;
  v_no text;
begin
  if p_action = 'list' then
    return jsonb_build_object('ok', true, 'records', coalesce((
      select jsonb_agg(to_jsonb(r) order by r.issued desc) from (
        select id,issued,suffix,used,revoked from public.membership_codes
        where p_suffix = '' or suffix = p_suffix order by issued desc limit 50
      ) r
    ), '[]'::jsonb));
  elsif p_action = 'issue' then
    insert into public.membership_codes(issuer,hash,suffix)
      values (p_actor,p_hash,p_suffix) returning id into v_id;
    return jsonb_build_object('ok',true,'id',v_id);
  elsif p_action = 'revoke' then
    update public.membership_codes set revoked=now(),revoker=p_actor
      where id=p_id and used is null and revoked is null;
    if not found then return jsonb_build_object('ok',false,'reason','stale'); end if;
    return jsonb_build_object('ok',true);
  elsif p_action = 'redeem' then
    select * into v_code from public.membership_codes
      where hash=p_hash and (recipient is null or recipient=p_actor) and used is null and revoked is null for update;
    if not found then return jsonb_build_object('ok',false,'reason','invalid'); end if;
    perform public.membership_ensure_account(p_actor);
    v_no := 'WXCODE' || v_code.id;
    insert into public.membership_orders(user_id,out_trade_no,plan_id,provider,amount_cents,points)
      values (p_actor,v_no,'annual','manual',p_price,p_points);
    v_result := public.membership_complete_order(v_no,v_code.id::text,'manual');
    if v_result->>'status' is distinct from 'paid' then raise exception 'redemption failed'; end if;
    update public.membership_orders set paid_at=v_code.issued where out_trade_no=v_no;
    update public.membership_codes set used=now(),recipient=p_actor where id=v_code.id;
    return jsonb_build_object('ok',true,'expiresAt',v_result->'account'->>'membership_expires_at');
  end if;
  raise exception 'invalid action';
end;
$$;
revoke execute on function public.membership_code_action(text,uuid,uuid,text,text,integer,integer) from public,anon,authenticated;
grant execute on function public.membership_code_action(text,uuid,uuid,text,text,integer,integer) to service_role;

revoke execute on function public.membership_handle_new_user() from public, anon, authenticated;
grant execute on function public.membership_handle_new_user() to supabase_auth_admin;
notify pgrst, 'reload schema';
commit;

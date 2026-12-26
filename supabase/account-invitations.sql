-- For a fresh installation without membership.sql. Run once in Supabase SQL Editor.
-- Keep the membership schema compatible without enabling paid features or auth triggers.
begin;
create table if not exists public.membership_accounts (
  user_id uuid primary key references auth.users(id) on delete cascade,
  email text, plan text not null default 'free', membership_expires_at timestamptz,
  points_balance integer not null default 0 check (points_balance >= 0),
  welcome_granted boolean not null default false, invite_code text unique,
  referred_by uuid references auth.users(id) on delete set null,
  referral_rewarded boolean not null default false,
  created_at timestamptz not null default now(), updated_at timestamptz not null default now()
);
create table if not exists public.membership_point_ledger (
  id bigserial primary key, user_id uuid not null references auth.users(id) on delete cascade,
  delta integer not null, balance_after integer not null, kind text not null,
  feature text, ref_id text, note text, created_at timestamptz not null default now()
);
create unique index if not exists uq_membership_ledger_user_ref on public.membership_point_ledger(user_id, ref_id) where ref_id is not null;
create table if not exists public.membership_referrals (
  id uuid primary key default gen_random_uuid(),
  inviter_user_id uuid not null references auth.users(id) on delete cascade,
  invitee_user_id uuid not null unique references auth.users(id) on delete cascade,
  invite_code text not null, status text not null default 'pending' check (status in ('pending','rewarded','rewarded_capped','cancelled')),
  inviter_reward integer not null default 0, invitee_reward integer not null default 0,
  created_at timestamptz not null default now(), rewarded_at timestamptz,
  check (inviter_user_id <> invitee_user_id)
);
create index if not exists idx_membership_referrals_inviter on public.membership_referrals(inviter_user_id, created_at desc);
alter table public.membership_accounts enable row level security;
alter table public.membership_point_ledger enable row level security;
alter table public.membership_referrals enable row level security;
grant select,insert,update on public.membership_accounts, public.membership_referrals to service_role;
grant select,insert on public.membership_point_ledger to service_role;
grant usage on sequence public.membership_point_ledger_id_seq to service_role;
create function public.membership_ensure_account(p_user_id uuid, p_email text default '', p_welcome_points integer default 0, p_invite_code text default null)
returns jsonb language plpgsql security invoker set search_path = '' as $$
declare
  acc public.membership_accounts%rowtype;
  code text := nullif(upper(p_invite_code),'');
  points integer := greatest(p_welcome_points,0);
begin
  for i in 1..5 loop
    select * into acc from public.membership_accounts where user_id=p_user_id;
    if found then return to_jsonb(acc); end if;
    insert into public.membership_accounts(user_id,email,points_balance,welcome_granted,invite_code)
    values(p_user_id,p_email,points,points>0,coalesce(code,upper(left(gen_random_uuid()::text,8))))
    on conflict do nothing returning * into acc;
    if found then
      if points > 0 then
        insert into public.membership_point_ledger(user_id,delta,balance_after,kind,ref_id,note)
      values(p_user_id,points,points,'welcome','welcome:'||p_user_id::text,'新用户注册赠送');
      end if;
      return to_jsonb(acc);
    end if;
    code := null;
  end loop;
  raise exception 'membership_ensure_account_failed';
end;
$$;
revoke execute on function public.membership_ensure_account(uuid,text,integer,text) from public,anon,authenticated;
grant execute on function public.membership_ensure_account(uuid,text,integer,text) to service_role;
notify pgrst, 'reload schema';
commit;

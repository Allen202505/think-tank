-- 纯赞助订单（Supabase）
-- 赞助仅用于网站服务器与日常维护，不发放会员、积分或任何权益。
-- 生产环境执行一次；测试环境使用 MEMBERSHIP_TEST_MODE=1 时不写远端表。
create extension if not exists "pgcrypto";

create table if not exists public.sponsor_orders (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references auth.users(id) on delete set null,
  out_trade_no text not null unique,
  provider text not null check (provider in ('wechat', 'alipay')),
  amount_cents integer not null check (amount_cents > 0),
  status text not null default 'pending' check (status in ('pending', 'paid', 'failed')),
  provider_trade_no text,
  paid_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists idx_sponsor_orders_created on public.sponsor_orders(created_at desc);

-- 只有服务端 service_role 可读写；不开放匿名/普通用户直接访问
alter table public.sponsor_orders enable row level security;
revoke all on table public.sponsor_orders from anon, authenticated;

create or replace function public.sponsor_complete_order(
  p_out_trade_no text,
  p_provider_trade_no text default null,
  p_provider text default null
) returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_order public.sponsor_orders%rowtype;
begin
  select * into v_order from public.sponsor_orders where out_trade_no = p_out_trade_no for update;
  if not found then
    return jsonb_build_object('status', 'not_found');
  end if;
  if v_order.status = 'paid' then
    return jsonb_build_object('status', 'already_paid', 'order', to_jsonb(v_order));
  end if;
  if v_order.status <> 'pending' then
    return jsonb_build_object('status', 'invalid', 'message', '订单状态不可支付');
  end if;
  update public.sponsor_orders
    set status = 'paid',
        provider_trade_no = coalesce(nullif(p_provider_trade_no, ''), provider_trade_no),
        provider = coalesce(nullif(p_provider, ''), provider),
        paid_at = now(),
        updated_at = now()
    where id = v_order.id
    returning * into v_order;
  return jsonb_build_object('status', 'paid', 'order', to_jsonb(v_order));
end;
$$;

revoke all on function public.sponsor_complete_order(text, text, text) from public, anon, authenticated;
grant execute on function public.sponsor_complete_order(text, text, text) to service_role;

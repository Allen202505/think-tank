-- 功能访问白名单（服务端控制，前端不可见）
-- feature_key='pool_levels' 控制「大师的选股池 / 寒武纪的鳄鱼」四档价位：
-- 入场价格、重仓价格、第一次止盈价格、第二次止盈价格。
-- feature_key='pool_cambrian' 控制「大师的选股池」里寒武纪的鳄鱼预置池是否可见
-- （列表入口、移动端鱼池指数、/api/pools 与 /api/pools/suggest 的该池请求）。
-- feature_key='zen_short' 控制「缠中说禅 · 看短线」入口与 /api/zen。
-- feature_key='master_league' 控制「大师实盘联赛」入口与 /api/master-league*。
create extension if not exists "pgcrypto";

create table if not exists public.feature_access_whitelist (
  id uuid primary key default gen_random_uuid(),
  feature_key text not null,
  email text not null,
  enabled boolean not null default true,
  note text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (feature_key, email)
);

create index if not exists idx_feature_access_feature_enabled
  on public.feature_access_whitelist(feature_key, enabled);

alter table public.feature_access_whitelist enable row level security;
revoke all on table public.feature_access_whitelist from anon, authenticated;
grant select, insert, update, delete on table public.feature_access_whitelist to service_role;

insert into public.feature_access_whitelist (feature_key, email, enabled, note)
values
  ('pool_levels', 'zhh0551@gmail.com', true, '大师选股池四档价位可见'),
  ('pool_cambrian', 'zhh0551@gmail.com', true, '寒武纪的鳄鱼预置池可见'),
  ('zen_short', 'zhh0551@gmail.com', true, '缠中说禅看短线可见'),
  ('master_league', 'zhh0551@gmail.com', true, '大师实盘联赛可见')
on conflict (feature_key, email) do update
  set enabled = true,
      updated_at = now();

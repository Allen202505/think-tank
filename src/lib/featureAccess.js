// 服务端功能访问判定：登录身份 + 服务端默认/环境变量/Supabase 白名单。
// 该模块只在 API Route / 服务端任务中导入，白名单配置不会下发到浏览器。
import { createClient } from '@supabase/supabase-js';
import { getRequestUser } from './membershipServer.js';
import {
  FEATURE_KEYS,
  getWhitelistEnvKey,
  isEmailWhitelisted,
  normalizeEmail,
} from './featureAccessPolicy.mjs';
import { MASTER_POOL_LEVELS } from './masterPoolLevels.server.mjs';

const DB_CACHE_MS = 60 * 1000;
const dbCache = new Map();
let adminClient = null;

function getAdminClient() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL || '';
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY || '';
  if (!url || !key) return null;
  if (!adminClient) {
    adminClient = createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } });
  }
  return adminClient;
}

async function loadDbWhitelist(featureKey) {
  const client = getAdminClient();
  if (!client) return [];
  const now = Date.now();
  const hit = dbCache.get(featureKey);
  if (hit && now - hit.at < DB_CACHE_MS) return hit.emails;
  try {
    const { data, error } = await client
      .from('feature_access_whitelist')
      .select('email')
      .eq('feature_key', featureKey)
      .eq('enabled', true);
    const emails = error ? [] : (data || []).map((row) => normalizeEmail(row.email)).filter(Boolean);
    dbCache.set(featureKey, { at: now, emails });
    return emails;
  } catch {
    dbCache.set(featureKey, { at: now, emails: [] });
    return [];
  }
}

async function canAccessFeatureForUser(user, featureKey) {
  if (!user?.email) return false;
  const email = normalizeEmail(user.email);
  const envValue = process.env[getWhitelistEnvKey(featureKey)] || '';
  // 默认/环境变量命中时直接放行，避免为站长账号额外访问数据库。
  if (isEmailWhitelisted(email, featureKey, { envValue })) return true;
  const dbEmails = await loadDbWhitelist(featureKey);
  return isEmailWhitelisted(email, featureKey, { envValue, dbEmails });
}

async function resolveRequestUser(request, resolveUser = getRequestUser) {
  try {
    return await Promise.resolve().then(() => resolveUser(request));
  } catch {
    return null;
  }
}

export async function canAccessFeatureForRequest(request, featureKey, { resolveUser = getRequestUser } = {}) {
  const user = await resolveRequestUser(request, resolveUser);
  return canAccessFeatureForUser(user, featureKey);
}

export async function getFeatureAccessMapForRequest(request, { resolveUser = getRequestUser } = {}) {
  const user = await resolveRequestUser(request, resolveUser);
  const features = Object.fromEntries(await Promise.all(
    Object.values(FEATURE_KEYS).map(async (featureKey) => [featureKey, user ? await canAccessFeatureForUser(user, featureKey) : false]),
  ));
  return { authenticated: Boolean(user), features };
}

export function featureBlockedResponse(feature = '该功能') {
  return Response.json(
    { ok: false, code: 'FEATURE_NOT_AVAILABLE', error: `${feature}暂未对当前账号开放。` },
    { status: 403, headers: { 'Cache-Control': 'no-store' } },
  );
}

/**
 * 仅对白名单登录用户返回寒武纪鱼池的四档价位。
 * 非白名单、未登录或非该池子一律返回 null，调用方不得把 null 当作公开数据下发。
 */
export async function getPoolLevelsForRequest(request, poolId, { resolveUser = getRequestUser } = {}) {
  if (String(poolId || '') !== 'pool_cambrian') return null;
  if (!(await canAccessFeatureForRequest(request, FEATURE_KEYS.POOL_LEVELS, { resolveUser }))) return null;
  return MASTER_POOL_LEVELS.pool_cambrian || null;
}

/**
 * 预置选股池的可见性：`pool_cambrian`（寒武纪的鳄鱼）只对 pool_cambrian 白名单开放；
 * 其他预置池不受影响。未登录、非白名单或该功能被关闭时返回 false。
 */
export async function canAccessPresetPoolForRequest(request, poolId, { resolveUser = getRequestUser } = {}) {
  if (String(poolId || '') !== 'pool_cambrian') return true;
  return canAccessFeatureForRequest(request, FEATURE_KEYS.POOL_CAMBIAN, { resolveUser });
}

export { FEATURE_KEYS };

// 服务端功能白名单策略。禁止从前端组件导入，避免白名单邮箱进入客户端 bundle。
export const FEATURE_KEYS = Object.freeze({
  POOL_LEVELS: 'pool_levels',
  POOL_CAMBIAN: 'pool_cambrian',
  ZEN_SHORT: 'zen_short',
  MASTER_LEAGUE: 'master_league',
});

const DEFAULT_WHITELIST = Object.freeze({
  [FEATURE_KEYS.POOL_LEVELS]: ['zhh0551@gmail.com'],
  [FEATURE_KEYS.POOL_CAMBIAN]: ['zhh0551@gmail.com'],
  [FEATURE_KEYS.ZEN_SHORT]: ['zhh0551@gmail.com'],
  [FEATURE_KEYS.MASTER_LEAGUE]: ['zhh0551@gmail.com'],
});

const ENV_KEYS = Object.freeze({
  [FEATURE_KEYS.POOL_LEVELS]: 'FEATURE_WHITELIST_POOL_LEVELS',
  [FEATURE_KEYS.POOL_CAMBIAN]: 'FEATURE_WHITELIST_POOL_CAMBIAN',
  [FEATURE_KEYS.ZEN_SHORT]: 'FEATURE_WHITELIST_ZEN_SHORT',
  [FEATURE_KEYS.MASTER_LEAGUE]: 'FEATURE_WHITELIST_MASTER_LEAGUE',
});

export function normalizeEmail(value) {
  return String(value || '').trim().toLowerCase();
}

export function parseWhitelistEmails(value) {
  return String(value || '')
    .split(/[,\n;]+/)
    .map(normalizeEmail)
    .filter(Boolean);
}

export function getWhitelistEnvKey(featureKey) {
  return ENV_KEYS[String(featureKey || '')] || '';
}

export function isEmailWhitelisted(email, featureKey, { envValue = '', dbEmails = [] } = {}) {
  const target = normalizeEmail(email);
  if (!target) return false;
  const key = String(featureKey || '');
  const allowed = new Set([
    ...(DEFAULT_WHITELIST[key] || []).map(normalizeEmail),
    ...parseWhitelistEmails(envValue),
    ...(Array.isArray(dbEmails) ? dbEmails : []).map(normalizeEmail),
  ]);
  return allowed.has(target);
}

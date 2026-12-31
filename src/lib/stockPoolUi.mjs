export const STOCK_POOL_FREEZE_OPTIONS = [0, 1, 2, 3, 4, 5];
export const CAMBRIAN_POOL_ID = 'pool_cambrian';

/**
 * 大师的股票池列表：预置池可被本地隐藏；寒武纪的鳄鱼还需服务端白名单可见性
 * （features.pool_cambrian）为真才展示。其他预置池与本地隐藏规则不变。
 */
export function filterVisiblePresetPools(pools, { canSeeCambrian = false, hiddenIds = [] } = {}) {
  const hidden = new Set(Array.isArray(hiddenIds) ? hiddenIds : []);
  return (Array.isArray(pools) ? pools : []).filter((pool) => (
    pool
    && !hidden.has(pool.id)
    && (pool.id !== CAMBRIAN_POOL_ID || Boolean(canSeeCambrian))
  ));
}

export function normalizePoolFreezeCount(value, max = 5) {
  const count = Math.floor(Number(value));
  if (!Number.isFinite(count)) return 2;
  return Math.max(0, Math.min(Math.max(0, max), count));
}

export function removeSymbolFromPool(pool, symbol) {
  if (!pool || !symbol) return pool;
  const code = String(symbol).trim();
  const symbols = Array.isArray(pool.symbols) ? pool.symbols : [];
  const nextSymbols = symbols.filter((item) => String(item).trim() !== code);
  if (nextSymbols.length === symbols.length) return pool;
  return { ...pool, symbols: nextSymbols };
}

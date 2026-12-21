import { DEFAULT_INDUSTRIES } from './indexDewater.mjs';
import { readApiResponse } from './apiResponse.mjs';
import { readJsonCache, writeJsonCache, marketAwareTtlMs } from './browserCache.mjs';

export const LS_KEY = 'thinktank_index_dewater_state_v2';
export const ANALYSIS_RANGE = '1y';
const RESULT_CACHE_SCOPE = 'index-dewater-v5';
const pending = new Map();

export function selectionKey(rangeId, startDate, endDate, industries, stocks) {
  return JSON.stringify({
    range: rangeId,
    startDate: rangeId === 'custom' ? startDate : '',
    endDate: rangeId === 'custom' ? endDate : '',
    industries: [...industries].sort(),
    stocks: stocks.map((stock) => stock.code).sort(),
  });
}

export function savedSelection() {
  let saved;
  try { saved = JSON.parse(localStorage.getItem(LS_KEY)); } catch { /* use defaults */ }
  return {
    industries: Array.isArray(saved?.industries) ? saved.industries.filter(id => typeof id === 'string') : DEFAULT_INDUSTRIES,
    stocks: Array.isArray(saved?.stocks) ? saved.stocks.filter(stock => /^\d{6}$/.test(String(stock?.code || ''))) : [],
  };
}

// Share both the completed report and the in-flight request when opening a preview.
export function loadDewaterReport({ range = ANALYSIS_RANGE, startDate = '', endDate = '', industries, stocks, signal, force = false }) {
  const key = selectionKey(range, startDate, endDate, industries, stocks);
  if (!force) {
    const cached = readJsonCache(RESULT_CACHE_SCOPE, key)?.value;
    if (cached?.ok && cached.schemaVersion === 5) return Promise.resolve(cached);
    if (pending.has(key)) return pending.get(key);
  }
  const task = fetch('/api/index-dewater', {
    method: 'POST', signal,
    headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
    body: JSON.stringify({ range, startDate, endDate, industries, stocks, force }),
  }).then(async response => {
    const data = await readApiResponse(response);
    if (!response.ok || data.error) throw new Error(data.error || '脱水计算失败，请稍后重试');
    if (pending.get(key) === task) writeJsonCache(RESULT_CACHE_SCOPE, key, data, marketAwareTtlMs());
    return data;
  }).finally(() => {
    if (pending.get(key) === task) pending.delete(key);
  });
  pending.set(key, task);
  return task;
}

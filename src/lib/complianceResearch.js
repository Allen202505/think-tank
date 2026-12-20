// 合规研究模块共享的服务端工具：快照获取、字段清洗与错误响应。
import { resolveSymbols, getMarketOverview } from '../app/api/chat/marketData.js';
import { getQuoteContextInfo } from '../app/api/chat/quoteContext.js';
import { hasActionableInvestmentAdvice } from './compliancePolicy.mjs';

export function complianceJsonError(error, status = 400, code = '') {
  return Response.json(
    { ok: false, error, ...(code ? { code } : {}) },
    { status, headers: { 'Cache-Control': 'no-store' } },
  );
}

export function cleanResearchText(value, max = 1600) {
  return String(value ?? '').replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, '').trim().slice(0, max);
}

export function cleanResearchList(value, { maxItems = 8, maxLen = 600 } = {}) {
  if (!Array.isArray(value)) return [];
  return value
    .map((item) => cleanResearchText(item, maxLen))
    .filter(Boolean)
    .slice(0, maxItems);
}

export function cleanResearchObjects(value, mapper, { maxItems = 8, maxLen = 600 } = {}) {
  if (!Array.isArray(value)) return [];
  return value
    .map((item) => mapper(item || {}, cleanResearchText, maxLen))
    .filter(Boolean)
    .slice(0, maxItems);
}

export function containsActionableAdvice(payload) {
  try {
    return hasActionableInvestmentAdvice(JSON.stringify(payload || {}));
  } catch {
    return true;
  }
}

export async function getResearchSnapshot(query) {
  const q = String(query || '').trim();
  if (!q) return { snapshot: '', hasCompany: false, notice: '' };
  const symbols = await resolveSymbols(q).catch(() => []);
  if (Array.isArray(symbols) && symbols.length > 0) {
    const ctx = await getQuoteContextInfo(q).catch(() => ({ snapshot: '', notice: '' }));
    return { snapshot: String(ctx?.snapshot || '').slice(0, 16000), hasCompany: true, notice: String(ctx?.notice || '') };
  }
  const overview = await getMarketOverview().catch(() => '');
  return { snapshot: overview ? `【大盘环境】\n${overview}` : '', hasCompany: false, notice: '' };
}

export async function getFundamentalSnapshot(symbolInput) {
  const symbol = String(symbolInput || '').trim();
  if (!symbol) return { ok: false, error: '请输入公司名称或股票代码' };
  const symbols = await resolveSymbols(symbol).catch(() => []);
  const info = Array.isArray(symbols) ? symbols[0] : null;
  if (!info) return { ok: false, error: '未识别到该公司，请检查名称或代码后重试' };
  const ctx = await getQuoteContextInfo(symbol).catch(() => ({ snapshot: '', notice: '' }));
  return {
    ok: true,
    info,
    snapshot: String(ctx?.snapshot || '').slice(0, 16000),
    notice: String(ctx?.notice || ''),
  };
}

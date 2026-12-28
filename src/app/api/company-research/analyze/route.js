import { generateJson } from '../../../../lib/ai';
import { SYSTEM_GUARD } from '../../../../lib/security';
import { getClientIp, rateLimit, limitResponse, guardFreeDaily, quotaResponse } from '../../../../lib/rateLimit';
import { isComplianceModeEnabled } from '../../../../lib/complianceMode';
import { withMembershipRoute } from '../../../../lib/membershipServer';
import { resolveSymbols, getFinancials } from '../../chat/marketData';
import { getQuoteContextInfo } from '../../chat/quoteContext';
import {
  checkCompanyAnalysis,
  isFreshAnalysis,
  COMPANY_ANALYSIS_SCHEMA_VERSION,
  COMPANY_ANALYSIS_FRAMEWORK_VERSION,
  COMPANY_ANALYSIS_TTL_DAYS,
  analysisToSummary,
} from '../../../../research/companyAnalysisSchema.mjs';
import {
  buildAnalysisSources,
  buildCompanyAnalysisMessages,
  exchangeOf,
} from '../../../../research/companyAnalysisPrompt.mjs';
import { getCachedCompanyAnalysis, putCachedCompanyAnalysis, listCachedCompanyAnalyses } from '../../../../research/companyAnalysisStore.mjs';

export const dynamic = 'force-dynamic';

const inflight = (globalThis.__thinkTankCompanyAnalysisInflight ||= new Map());
const MATERIAL_NOTICE_RE = /(年度报告|半年度报告|季度报告|业绩预告|业绩快报|重大合同|重大协议|中标|重组|收购|控制权|立案|处罚|问询|回购|增持|减持|分红|权益分派|停牌|复牌|退市|风险警示)/;

function json(data, init = {}) {
  return Response.json(data, { ...init, headers: { 'Cache-Control': 'no-store', ...(init.headers || {}) } });
}

function todayInShanghai() {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Shanghai',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(new Date());
}

function exchangeOfInfo(info) {
  const secid = String(info?.secid || '');
  if (secid.startsWith('1.')) return 'SH';
  if (/^(4|8|92)/.test(String(info?.symbol || ''))) return 'BJ';
  return 'SZ';
}

async function resolveACompany(query) {
  const infos = await resolveSymbols(query);
  const cn = (Array.isArray(infos) ? infos : []).filter(
    (info) => info?.market === 'CN' && /^\d{6}$/.test(String(info.symbol || '')),
  );
  if (!cn.length) return null;
  const q = String(query || '').trim();
  return (
    cn.find((info) => info.symbol === q || info.name === q) ||
    cn[0]
  );
}

async function latestMaterialAnnouncement(info) {
  try {
    const url =
      'https://np-anotice-stock.eastmoney.com/api/security/ann?sr=-1&page_size=30&page_index=1&ann_type=A&client_source=web&stock_list=' +
      encodeURIComponent(String(info.symbol || ''));
    const res = await fetch(url, { signal: AbortSignal.timeout(4500) });
    if (!res.ok) return null;
    const data = await res.json();
    const found = (data?.data?.list || []).find((x) => MATERIAL_NOTICE_RE.test(String(x.title || '')));
    return found ? String(found.art_code || found.notice_date || '') : '';
  } catch {
    return null;
  }
}

export async function POST(request) {
  if (isComplianceModeEnabled()) return new Response(null, { status: 404 });
  const rl = rateLimit('company-research:' + getClientIp(request), { limit: 30, windowMs: 60000 });
  if (!rl.ok) return limitResponse(rl.retryAfter);

  let body;
  try {
    body = await request.clone().json();
  } catch {
    return json({ error: '请求格式错误' }, { status: 400 });
  }
  const query = String(body?.query || body?.symbol || '').trim().slice(0, 60);
  if (!query) return json({ error: '请输入公司名称或股票代码' }, { status: 400 });

  let info;
  try {
    info = await resolveACompany(query);
  } catch {
    info = null;
  }
  if (!info) {
    return json({ error: '未识别到 A 股公司，请换一个名称或输入六位股票代码' }, { status: 400 });
  }
  const symbol = String(info.symbol);
  const name = info.name || symbol;

  let latest = null;
  try {
    const fin = await getFinancials(info);
    latest = fin?.latest || fin?.annual || null;
  } catch { /* 快照里仍可能有财务数据 */ }
  const announcementKey = await latestMaterialAnnouncement(info);

  const cached = await getCachedCompanyAnalysis(symbol);
  let validCache = null;
  if (cached && !body?.force) {
    try {
      checkCompanyAnalysis(cached);
      const sameReport = !latest?.reportDate || cached.latestReportDate === latest.reportDate;
      const sameAnnouncement =
        !announcementKey || !cached.announcementKey || cached.announcementKey === announcementKey;
      if (isFreshAnalysis(cached) && sameReport && sameAnnouncement) validCache = cached;
    } catch { /* 旧缓存结构不认，直接重新生成 */ }
  }
  if (validCache) {
    return json({
      ok: true,
      cached: true,
      analysis: validCache,
      history: await listCachedCompanyAnalyses(),
    });
  }

  const handler = async () => {
    const gq = guardFreeDaily(request, body.aiConfig, { limit: 40 });
    if (!gq.ok) return quotaResponse(gq.retryAfter);

    // 同一进程内相同股票的并发请求共享这一次生成，不重复调用模型。
    if (!body?.force && inflight.has(symbol)) {
      try {
        const shared = await inflight.get(symbol);
        if (shared) return json({ ok: true, cached: true, analysis: shared, history: await listCachedCompanyAnalyses() });
      } catch { /* 上一轮失败，本轮自己生成 */ }
    }

    const generate = (async () => {
      let snapshot = '';
      try {
        const ctx = await getQuoteContextInfo(symbol);
        snapshot = String(ctx?.snapshot || '');
      } catch { snapshot = ''; }
      if (!snapshot.trim()) throw Error('暂时无法获取该公司的行情与财务数据，请稍后再试');

      const asOf = todayInShanghai();
      const sources = buildAnalysisSources(info, latest, asOf);
      const messages = buildCompanyAnalysisMessages({ info, snapshot, latest, sources, asOf });
      let parsed = null;
      let lastError = null;
      let raw = '';
      for (let attempt = 0; attempt < 2; attempt++) {
        try {
          const out = await generateJson(
            [{ role: 'system', content: SYSTEM_GUARD }, ...messages],
            '{"conclusion":"一句话判断"}',
            7800,
            false,
            body.aiConfig,
          );
          raw = String(out.raw || '');
          parsed = out.parsed;
        } catch (e) {
          lastError = e;
          break;
        }
        try {
          if (!parsed || typeof parsed !== 'object') throw Error('AI 未返回 JSON 对象');
          const now = new Date();
          const candidate = {
            ...parsed,
            schemaVersion: COMPANY_ANALYSIS_SCHEMA_VERSION,
            frameworkVersion: COMPANY_ANALYSIS_FRAMEWORK_VERSION,
            symbol,
            exchange: exchangeOfInfo(info),
            name,
            asOf,
            latestReportDate: latest?.reportDate || asOf,
            latestReportName: latest?.reportName || '最新财报快照',
            generatedAt: now.toISOString(),
            expiresAt: new Date(now.getTime() + COMPANY_ANALYSIS_TTL_DAYS * 24 * 60 * 60 * 1000).toISOString(),
            announcementKey: announcementKey || undefined,
            sources,
            disclaimer: '本报告由公开行情与财务数据整理，仅供研究企业经营，不构成证券买卖建议。数据会随时间变化，请以公司公告为准。',
          };
          checkCompanyAnalysis(candidate);
          return candidate;
        } catch (e) {
          lastError = e;
          messages.push(
            { role: 'assistant', content: raw || JSON.stringify(parsed || {}) },
            { role: 'user', content: `上次结果未通过校验：${String(e?.message || e)}。请按原结构修正，只输出完整 JSON；十个步骤不能缺，来源 id 只能用已给清单，数字只能来自资料区。` },
          );
        }
      }
      throw lastError || Error('分析生成失败，请重试');
    })();

    if (!body?.force) inflight.set(symbol, generate);
    try {
      const analysis = await generate;
      try { await putCachedCompanyAnalysis(analysis); } catch { /* 缓存失败不影响本次结果 */ }
      return json({ ok: true, cached: false, analysis, history: await listCachedCompanyAnalyses() });
    } finally {
      if (inflight.get(symbol) === generate) inflight.delete(symbol);
    }
  };

  try {
    return await withMembershipRoute(handler, () => ({ feature: 'company_research', chargeKey: body.chargeKey }))(request);
  } catch (e) {
    const message = String(e?.message || e || '');
    const network = /fetch|network|ECONN|ENOTFOUND|ETIMEDOUT|timeout|aborted/i.test(message);
    return json({ error: network ? '连接数据或 AI 服务失败，请稍后重试' : (message || '分析生成失败，请稍后重试') }, { status: 502 });
  }
}

export async function GET(request) {
  if (isComplianceModeEnabled()) return new Response(null, { status: 404 });
  const url = new URL(request.url);
  const symbol = url.searchParams.get('symbol');
  if (symbol) {
    if (!/^\d{6}$/.test(symbol)) return json({ error: '股票代码不正确' }, { status: 400 });
    const analysis = await getCachedCompanyAnalysis(symbol);
    if (!analysis) return json({ error: '暂无该公司的分析，请先提交分析' }, { status: 404 });
    return json({ ok: true, analysis, fresh: isFreshAnalysis(analysis), summary: analysisToSummary(analysis) });
  }
  return json({ ok: true, items: await listCachedCompanyAnalyses() });
}

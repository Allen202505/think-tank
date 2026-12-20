// 合规模式：资讯穿透。保留事实、时间线、影响链和验证问题，不做事件机会或个股推荐。
import { generateJson } from '../../../../lib/ai';
import { isMembershipEnabled } from '../../../../lib/membershipConfig';
import { SYSTEM_GUARD } from '../../../../lib/security';
import { fetchPublicText } from '../../../../lib/safeRemoteFetch.mjs';
import { getClientIp, guardFreeDaily, limitResponse, quotaResponse, rateLimit } from '../../../../lib/rateLimit';
import { isComplianceModeEnabled } from '../../../../lib/complianceMode';
import { COMPLIANCE_AI_RULES, detectDirectAdviceRequest } from '../../../../lib/compliancePolicy.mjs';
import {
  cleanResearchList,
  cleanResearchObjects,
  cleanResearchText,
  complianceJsonError,
  containsActionableAdvice,
  getResearchSnapshot,
} from '../../../../lib/complianceResearch';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const SCHEMA = `{
  "title": "事件标题",
  "summary": "中性摘要",
  "eventFacts": [{"claim":"原文确认的事实","status":"原文/待核验"}],
  "timeline": [{"date":"日期或未知","event":"事件节点"}],
  "transmissionChain": [{"layer":"传导层级","mechanism":"可能的影响机制","status":"原文/待核验"}],
  "uncertainties": ["关键不确定性"],
  "risks": ["风险点"],
  "verification": ["下一步需要核验的公开资料"],
  "dataGaps": ["当前数据缺口"],
  "followUps": ["可继续研究的问题1？","可继续研究的问题2？"]
}`;

function stripHtml(html) {
  return String(html || '')
    .replace(/<script\b[\s\S]*?<\/script>/gi, ' ')
    .replace(/<style\b[\s\S]*?<\/style>/gi, ' ')
    .replace(/<[^>]+>/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

async function resolveNewsInput(raw) {
  const value = cleanResearchText(raw, 9000);
  if (!value) return '';
  if (!/^https?:\/\/\S+$/i.test(value)) return value;
  try {
    const { text: html } = await fetchPublicText(value, {
      timeoutMs: 8000,
      maxBytes: 300000,
      headers: { 'User-Agent': 'Mozilla/5.0', Accept: 'text/html' },
    });
    const title = stripHtml((html.match(/<title[^>]*>([\s\S]*?)<\/title>/i) || [])[1] || '').slice(0, 180);
    const descMatch = html.match(/<meta[^>]+name=["']description["'][^>]+content=["']([^"']+)["']/i)
      || html.match(/<meta[^>]+content=["']([^"']+)["'][^>]+name=["']description["']/i);
    const desc = stripHtml(descMatch?.[1] || '').slice(0, 800);
    return [title, desc, stripHtml(html).slice(0, 7000)].filter(Boolean).join('\n').slice(0, 9000);
  } catch {
    return '';
  }
}

function normalizeResult(raw, hasCompany) {
  const source = raw && typeof raw === 'object' ? raw : {};
  return {
    title: cleanResearchText(source.title, 90) || '资讯穿透',
    summary: cleanResearchText(source.summary, 1400),
    dataStatus: hasCompany ? '已参考公开行情与财务数据快照' : '未识别到具体公司，基于新闻事实与通用框架整理',
    eventFacts: cleanResearchObjects(source.eventFacts, (item, clean, maxLen) => {
      const claim = clean(item.claim ?? item.fact ?? item, maxLen);
      if (!claim) return null;
      return { claim, status: clean(item.status, 30) || '待核验' };
    }, { maxItems: 8, maxLen: 600 }),
    timeline: cleanResearchObjects(source.timeline, (item, clean, maxLen) => {
      const event = clean(item.event ?? item.content ?? item, maxLen);
      if (!event) return null;
      return { date: clean(item.date, 40) || '未知', event };
    }, { maxItems: 8, maxLen: 520 }),
    transmissionChain: cleanResearchObjects(source.transmissionChain, (item, clean, maxLen) => {
      const mechanism = clean(item.mechanism ?? item.impact ?? item, maxLen);
      if (!mechanism) return null;
      return {
        layer: clean(item.layer, 80) || '影响环节',
        mechanism,
        status: clean(item.status, 30) || '待核验',
      };
    }, { maxItems: 8, maxLen: 600 }),
    uncertainties: cleanResearchList(source.uncertainties, { maxItems: 8, maxLen: 460 }),
    risks: cleanResearchList(source.risks, { maxItems: 8, maxLen: 460 }),
    verification: cleanResearchList(source.verification, { maxItems: 8, maxLen: 420 }),
    dataGaps: cleanResearchList(source.dataGaps, { maxItems: 8, maxLen: 360 }),
    followUps: cleanResearchList(source.followUps, { maxItems: 4, maxLen: 220 }),
  };
}

export async function POST(request) {
  if (isMembershipEnabled()) {
    return Response.json(
      { ok: false, code: 'LEGACY_ENDPOINT_DISABLED', error: '会员积分已启用，请使用新版研究入口（大师PK/巴菲特的早餐/基础面研究/供应链瓶颈分析）。' },
      { status: 410, headers: { 'Cache-Control': 'no-store' } },
    );
  }
  if (!isComplianceModeEnabled()) return complianceJsonError('合规模式未开启', 403, 'COMPLIANCE_MODE_DISABLED');
  const limited = rateLimit(`compliance-news:${getClientIp(request)}`, { limit: 10, windowMs: 60_000 });
  if (!limited.ok) return limitResponse(limited.retryAfter);

  let body;
  try { body = await request.json(); } catch { return complianceJsonError('请求格式错误', 400); }
  const quota = guardFreeDaily(request, body.aiConfig, { limit: 20 });
  if (!quota.ok) return quotaResponse(quota.retryAfter);

  const focus = cleanResearchText(body.focus, 400);
  if (focus) {
    const advice = detectDirectAdviceRequest(focus);
    if (advice.blocked) {
      return complianceJsonError(`${advice.reason}。请改为询问事件事实、影响链条、风险或待核验问题。`, 400, 'COMPLIANCE_QUERY_BLOCKED');
    }
  }

  const newsText = await resolveNewsInput(body.news);
  if (newsText.length < 20) {
    return complianceJsonError('请粘贴至少 20 字的新闻正文，或提供可访问的新闻链接', 400);
  }

  const { snapshot, hasCompany } = await getResearchSnapshot(newsText);
  const prompt = `你是「资讯穿透」研究助手。请把用户提供的新闻或链接内容拆解为可核验的事实、时间线、影响链、风险和待验证问题。

【硬性规则】
1. 只做事实梳理和机制分析，不提供买入/卖出/持有建议，不给目标价、买卖区间、仓位、止损止盈、收益预测或个股推荐。
2. 不输出“受益股”“机会候选池”“ recommend”式股票清单；如新闻提到某家公司，只能陈述原文或快照中出现的事实，不做投资判断。
3. 区分“原文确认”“模型推断”和“待核验”，不得编造数字、日期、来源或政策条款。
4. 不冒充任何机构、媒体或投资大师。
5. 没有信息时写“待核验”或“数据不足”，不要补造。
6. 只输出合法 JSON，不要 Markdown 代码块。

【输出结构】
${SCHEMA}`;

  const messages = [
    { role: 'system', content: SYSTEM_GUARD },
    { role: 'system', content: COMPLIANCE_AI_RULES },
    { role: 'system', content: prompt },
  ];
  if (snapshot) {
    messages.push(
      { role: 'user', content: snapshot },
      { role: 'assistant', content: '我已收到公开数据快照，将只基于快照中的事实分析，并列出数据缺口。' },
    );
  }
  messages.push({
    role: 'user',
    content: `待分析资讯：\n${newsText}${focus ? `\n\n重点关注：${focus}` : ''}`,
  });

  try {
    const { parsed } = await generateJson(messages, SCHEMA, 4200, false, body.aiConfig);
    if (!parsed || typeof parsed !== 'object') return complianceJsonError('模型未返回有效资讯整理结果，请稍后重试', 502);
    const result = normalizeResult(parsed, hasCompany);
    if (!result.summary && result.eventFacts.length === 0) return complianceJsonError('本次未形成有效资讯整理，请补充正文后重试', 502);
    if (containsActionableAdvice(result)) {
      return complianceJsonError('本次结果包含具体交易判断，合规模式已拦截。请改为询问事实、影响链或核验路径。', 422, 'COMPLIANCE_OUTPUT_BLOCKED');
    }
    return Response.json({ ok: true, result }, { headers: { 'Cache-Control': 'no-store' } });
  } catch (error) {
    const message = String(error?.message || '');
    if (/401|403|API Key/i.test(message)) return complianceJsonError('模型 API Key 无效或无权限，请检查 AI 设置', 400);
    if (/timeout|abort|fetch|network|ECONN|ENOTFOUND|ETIMEDOUT/i.test(message)) return complianceJsonError('连接模型服务失败，请稍后重试', 503);
    return complianceJsonError(message || '资讯穿透暂时不可用，请稍后重试', 502);
  }
}

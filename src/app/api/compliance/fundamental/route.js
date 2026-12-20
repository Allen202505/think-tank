// 合规模式：基础面研究。保留事实与财务分析框架，不使用选股评分、买卖价或大师人设。
import { generateJson } from '../../../../lib/ai';
import { isMembershipEnabled } from '../../../../lib/membershipConfig';
import { SYSTEM_GUARD } from '../../../../lib/security';
import { getClientIp, guardFreeDaily, limitResponse, quotaResponse, rateLimit } from '../../../../lib/rateLimit';
import { isComplianceModeEnabled } from '../../../../lib/complianceMode';
import { COMPLIANCE_AI_RULES, detectDirectAdviceRequest } from '../../../../lib/compliancePolicy.mjs';
import {
  cleanResearchList,
  cleanResearchObjects,
  cleanResearchText,
  complianceJsonError,
  containsActionableAdvice,
  getFundamentalSnapshot,
} from '../../../../lib/complianceResearch';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const SCHEMA = `{
  "stockName": "公司名称",
  "symbol": "股票代码",
  "summary": "中性的基础面摘要",
  "businessModel": "商业模式与收入来源",
  "financialHighlights": [{"metric":"指标名","value":"数值或—","trend":"变化描述","note":"口径或限制"}],
  "cashFlowAndBalance": ["现金流、应收、存货、负债与资本开支事实"],
  "moatAndCompetition": ["竞争优势、竞争格局和反证条件"],
  "industryAndCycle": ["行业阶段、供需与周期事实"],
  "governanceAndCapitalAllocation": ["治理、股东回报和资本配置事实"],
  "valuationContext": ["估值位置、历史分位和口径；不做贵/便宜或买卖判断"],
  "risks": ["主要风险与可能被证伪的逻辑"],
  "dataGaps": ["数据缺口"],
  "verification": ["下一步应核验的公告、财报附注或行业数据"],
  "followUps": ["可继续研究的问题1？","可继续研究的问题2？"]
}`;

function normalizeResult(raw, info, snapshot) {
  const source = raw && typeof raw === 'object' ? raw : {};
  return {
    stockName: cleanResearchText(source.stockName, 60) || info?.name || info?.symbol || '',
    symbol: cleanResearchText(source.symbol, 24) || info?.symbol || '',
    dataAsOf: new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Shanghai' }).format(new Date()),
    dataStatus: snapshot ? '已参考公开行情与财务数据快照' : '未获取到系统数据，以下为框架性整理，数字均待核验',
    summary: cleanResearchText(source.summary, 1400),
    businessModel: cleanResearchText(source.businessModel, 1600),
    financialHighlights: cleanResearchObjects(source.financialHighlights, (item, clean, maxLen) => {
      const metric = clean(item.metric, 60);
      if (!metric) return null;
      return {
        metric,
        value: clean(item.value, 120) || '—',
        trend: clean(item.trend, 180) || '待核验',
        note: clean(item.note, maxLen) || '口径待核验',
      };
    }, { maxItems: 10, maxLen: 360 }),
    cashFlowAndBalance: cleanResearchList(source.cashFlowAndBalance, { maxItems: 8, maxLen: 600 }),
    moatAndCompetition: cleanResearchList(source.moatAndCompetition, { maxItems: 8, maxLen: 600 }),
    industryAndCycle: cleanResearchList(source.industryAndCycle, { maxItems: 8, maxLen: 600 }),
    governanceAndCapitalAllocation: cleanResearchList(source.governanceAndCapitalAllocation, { maxItems: 8, maxLen: 600 }),
    valuationContext: cleanResearchList(source.valuationContext, { maxItems: 8, maxLen: 520 }),
    risks: cleanResearchList(source.risks, { maxItems: 8, maxLen: 520 }),
    dataGaps: cleanResearchList(source.dataGaps, { maxItems: 8, maxLen: 360 }),
    verification: cleanResearchList(source.verification, { maxItems: 8, maxLen: 420 }),
    followUps: cleanResearchList(source.followUps, { maxItems: 4, maxLen: 220 }),
    dataCard: cleanResearchText(snapshot, 6000),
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
  const limited = rateLimit(`compliance-fundamental:${getClientIp(request)}`, { limit: 10, windowMs: 60_000 });
  if (!limited.ok) return limitResponse(limited.retryAfter);

  let body;
  try { body = await request.json(); } catch { return complianceJsonError('请求格式错误', 400); }
  const quota = guardFreeDaily(request, body.aiConfig, { limit: 20 });
  if (!quota.ok) return quotaResponse(quota.retryAfter);

  const symbolInput = cleanResearchText(body.symbol, 60);
  const note = cleanResearchText(body.note, 800);
  if (!symbolInput) return complianceJsonError('请输入公司名称或股票代码', 400);
  if (note) {
    const advice = detectDirectAdviceRequest(note);
    if (advice.blocked) {
      return complianceJsonError(`${advice.reason}。请改为询问商业模式、财务数据、风险或待核验问题。`, 400, 'COMPLIANCE_QUERY_BLOCKED');
    }
  }

  const context = await getFundamentalSnapshot(symbolInput);
  if (!context.ok) return complianceJsonError(context.error || '未识别到该公司', 400);

  const prompt = `你是中性的「基础面研究」助手。请基于公开数据快照和公司公开资料，整理一份事实导向的基础面研究。

【硬性规则】
1. 只做基础面事实、财务数据、商业模式、竞争格局、治理与风险研究。
2. 严禁选股评分、综合打分、推荐评级、买卖或持有建议、目标价、买入价、重仓价、卖出价、上涨空间、收益预测或仓位建议。
3. 不要以任何投资大师、机构、寒武纪的鳄鱼或其他人物名义发言，不使用“大师会诊”结构。
4. 不编造数字、公告、市场份额或订单；没有数据就标注“数据不足”或“待核验”。
5. 区分“数据快照事实”“原文披露”“分析推断”和“待核验”。
6. 估值部分只描述 PE/PB 历史分位、同业口径和计算限制，不判断高估/低估，不给交易结论。
7. 只输出合法 JSON，不要 Markdown 代码块。

【输出结构】
${SCHEMA}`;

  const messages = [
    { role: 'system', content: SYSTEM_GUARD },
    { role: 'system', content: COMPLIANCE_AI_RULES },
    { role: 'system', content: prompt },
  ];
  if (context.snapshot) {
    messages.push(
      { role: 'user', content: context.snapshot },
      { role: 'assistant', content: '我已收到系统数据快照，将只使用快照中的数字，并把缺口标为待核验。' },
    );
  }
  messages.push({
    role: 'user',
    content: `请研究这家公司：${context.info.name || symbolInput}（${context.info.symbol || symbolInput}）${note ? `\n补充说明：${note}` : ''}`,
  });

  try {
    const { parsed } = await generateJson(messages, SCHEMA, 4600, false, body.aiConfig);
    if (!parsed || typeof parsed !== 'object') return complianceJsonError('模型未返回有效基础面研究，请稍后重试', 502);
    const result = normalizeResult(parsed, context.info, context.snapshot);
    if (!result.summary && !result.businessModel) return complianceJsonError('本次未形成有效基础面内容，请补充名称或代码后重试', 502);
    if (containsActionableAdvice(result)) {
      return complianceJsonError('本次结果包含投资评级或交易判断，合规模式已拦截。请改为询问财务事实与风险。', 422, 'COMPLIANCE_OUTPUT_BLOCKED');
    }
    return Response.json({ ok: true, result }, { headers: { 'Cache-Control': 'no-store' } });
  } catch (error) {
    const message = String(error?.message || '');
    if (/401|403|API Key/i.test(message)) return complianceJsonError('模型 API Key 无效或无权限，请检查 AI 设置', 400);
    if (/timeout|abort|fetch|network|ECONN|ENOTFOUND|ETIMEDOUT/i.test(message)) return complianceJsonError('连接模型服务失败，请稍后重试', 503);
    return complianceJsonError(message || '基础面研究暂时不可用，请稍后重试', 502);
  }
}

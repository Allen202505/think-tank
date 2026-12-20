// 合规模式：多视角投研。保留研究讨论，删除买卖裁决、目标价、仓位和收益预测。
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
  getResearchSnapshot,
} from '../../../../lib/complianceResearch';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const PERSPECTIVES = [
  { id: 'value', label: '价值视角' },
  { id: 'quality', label: '质量视角' },
  { id: 'risk', label: '风险视角' },
  { id: 'macro', label: '行业与宏观视角' },
];

const SCHEMA = `{
  "title": "研究标题",
  "summary": "中性的核心研究摘要",
  "facts": ["已从快照确认的事实"],
  "perspectives": [
    {"id":"value","label":"价值视角","observations":["事实或分析"],"uncertainties":["不确定项"],"questions":["待验证问题"]},
    {"id":"quality","label":"质量视角","observations":[],"uncertainties":[],"questions":[]},
    {"id":"risk","label":"风险视角","observations":[],"uncertainties":[],"questions":[]},
    {"id":"macro","label":"行业与宏观视角","observations":[],"uncertainties":[],"questions":[]}
  ],
  "disagreements": ["不同视角对同一事实的解释差异"],
  "verification": ["下一步应核验的公开资料或指标"],
  "dataGaps": ["当前数据缺口"],
  "followUps": ["可继续研究的问题1？","可继续研究的问题2？"]
}`;

function normalizeResult(raw, hasCompany) {
  const source = raw && typeof raw === 'object' ? raw : {};
  const rawPerspectives = Array.isArray(source.perspectives) ? source.perspectives : [];
  const perspectives = PERSPECTIVES.map((def, index) => {
    const item = rawPerspectives.find((p) => p && p.id === def.id) || rawPerspectives[index] || {};
    return {
      id: def.id,
      label: def.label,
      observations: cleanResearchList(item.observations, { maxItems: 5, maxLen: 520 }),
      uncertainties: cleanResearchList(item.uncertainties, { maxItems: 4, maxLen: 420 }),
      questions: cleanResearchList(item.questions, { maxItems: 4, maxLen: 360 }),
    };
  });
  return {
    title: cleanResearchText(source.title, 80) || '多视角投研',
    summary: cleanResearchText(source.summary, 1400),
    dataStatus: hasCompany ? '已参考公开行情与财务数据快照' : '未识别到具体公司，按通用研究框架整理',
    facts: cleanResearchList(source.facts, { maxItems: 8, maxLen: 520 }),
    perspectives,
    disagreements: cleanResearchList(source.disagreements, { maxItems: 6, maxLen: 520 }),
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
  const limited = rateLimit(`compliance-roundtable:${getClientIp(request)}`, { limit: 12, windowMs: 60_000 });
  if (!limited.ok) return limitResponse(limited.retryAfter);

  let body;
  try { body = await request.json(); } catch { return complianceJsonError('请求格式错误', 400); }
  const quota = guardFreeDaily(request, body.aiConfig, { limit: 20 });
  if (!quota.ok) return quotaResponse(quota.retryAfter);

  const question = cleanResearchText(body.question, 1000);
  if (question.length < 4) return complianceJsonError('请输入一个研究问题（至少 4 个字）', 400);
  const advice = detectDirectAdviceRequest(question);
  if (advice.blocked) {
    return complianceJsonError(`${advice.reason}。请改为询问商业模式、财务事实、行业变化或风险清单。`, 400, 'COMPLIANCE_QUERY_BLOCKED');
  }

  const { snapshot, hasCompany } = await getResearchSnapshot(question);
  const prompt = `你是「多视角投研」助手。请围绕用户问题，从价值、质量、风险、行业与宏观四个视角整理事实、分歧、风险和待验证问题。

【硬性规则】
1. 只做研究整理，不判断买入、卖出或持有；不给出目标价、买卖区间、仓位、止损止盈、收益预测、个股推荐或投资评级。
2. 不冒充任何投资大师、机构或真实人物。
3. 可以提及具体公司或证券，但只能陈述公开数据、事实和明确标注的推断，不得编造数字。
4. 不预测未来涨跌，不把“可能性”写成确定性判断。
5. 没有数据时明确写“数据不足”或“待核验”。
6. 每个视角至少给出 1 条观察、1 条不确定项和 1 条待验证问题。
7. 只输出合法 JSON，不要 Markdown 代码块，不要额外说明。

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
      { role: 'assistant', content: '我已收到公开数据快照，将只基于其中的事实进行分析，并把数据缺口列为待核验项。' },
    );
  }
  messages.push({ role: 'user', content: `研究问题：${question}` });

  try {
    const { parsed } = await generateJson(messages, SCHEMA, 4200, false, body.aiConfig);
    if (!parsed || typeof parsed !== 'object') return complianceJsonError('模型未返回有效研究结果，请稍后重试', 502);
    const result = normalizeResult(parsed, hasCompany);
    if (!result.summary && result.facts.length === 0) return complianceJsonError('本次未形成有效研究内容，请换个问法重试', 502);
    if (containsActionableAdvice(result)) {
      return complianceJsonError('本次结果包含具体交易判断，合规模式已拦截。请改为询问事实、风险或研究方法。', 422, 'COMPLIANCE_OUTPUT_BLOCKED');
    }
    return Response.json({ ok: true, result }, { headers: { 'Cache-Control': 'no-store' } });
  } catch (error) {
    const message = String(error?.message || '');
    if (/401|403|API Key/i.test(message)) return complianceJsonError('模型 API Key 无效或无权限，请检查 AI 设置', 400);
    if (/timeout|abort|fetch|network|ECONN|ENOTFOUND|ETIMEDOUT/i.test(message)) return complianceJsonError('连接模型服务失败，请稍后重试', 503);
    return complianceJsonError(message || '多视角投研暂时不可用，请稍后重试', 502);
  }
}

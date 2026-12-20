// 合规模式：产业链地图。保留产业结构、卡点假设与验证路径，不列上市公司或投资排序。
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
} from '../../../../lib/complianceResearch';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const SCHEMA = `{
  "title": "产业链研究标题",
  "summary": "中性摘要",
  "chain": [
    {
      "layer": "上游/中游/下游等层级",
      "nodes": ["环节或关键材料/设备/能力"],
      "role": "该环节的作用",
      "chokepointsToVerify": ["需要核验的供给约束假设"],
      "evidenceToVerify": ["应查公告、产能、客户认证、政策或行业数据"],
      "risks": ["误判风险或替代风险"]
    }
  ],
  "bottleneckQuestions": ["用于判断是否卡脖子的关键问题1？"],
  "verificationPlan": ["分步骤核验路径"],
  "dataGaps": ["当前缺少的数据"],
  "risks": ["框架性风险"],
  "followUps": ["可继续研究的问题1？","可继续研究的问题2？"]
}`;

function normalizeResult(raw, industry, focus) {
  const source = raw && typeof raw === 'object' ? raw : {};
  return {
    title: cleanResearchText(source.title, 90) || `${industry} · 产业链地图`,
    summary: cleanResearchText(source.summary, 1400),
    industry: cleanResearchText(industry, 60),
    focus: cleanResearchText(focus, 300),
    chain: cleanResearchObjects(source.chain, (item, clean, maxLen) => {
      const layer = clean(item.layer, 80);
      const nodes = cleanResearchList(item.nodes, { maxItems: 8, maxLen: 100 });
      if (!layer && nodes.length === 0) return null;
      return {
        layer: layer || '产业链环节',
        nodes,
        role: clean(item.role, 420) || '待核验',
        chokepointsToVerify: cleanResearchList(item.chokepointsToVerify, { maxItems: 6, maxLen: 420 }),
        evidenceToVerify: cleanResearchList(item.evidenceToVerify, { maxItems: 6, maxLen: 420 }),
        risks: cleanResearchList(item.risks, { maxItems: 5, maxLen: 360 }),
      };
    }, { maxItems: 8, maxLen: 480 }),
    bottleneckQuestions: cleanResearchList(source.bottleneckQuestions, { maxItems: 8, maxLen: 360 }),
    verificationPlan: cleanResearchList(source.verificationPlan, { maxItems: 8, maxLen: 420 }),
    dataGaps: cleanResearchList(source.dataGaps, { maxItems: 8, maxLen: 360 }),
    risks: cleanResearchList(source.risks, { maxItems: 8, maxLen: 420 }),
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
  const limited = rateLimit(`compliance-supply:${getClientIp(request)}`, { limit: 10, windowMs: 60_000 });
  if (!limited.ok) return limitResponse(limited.retryAfter);

  let body;
  try { body = await request.json(); } catch { return complianceJsonError('请求格式错误', 400); }
  const quota = guardFreeDaily(request, body.aiConfig, { limit: 20 });
  if (!quota.ok) return quotaResponse(quota.retryAfter);

  const industry = cleanResearchText(body.industry, 60);
  const focus = cleanResearchText(body.focus, 300);
  if (industry.length < 2) return complianceJsonError('请输入至少 2 个字的产业链、板块或行业名称', 400);
  for (const value of [industry, focus]) {
    if (!value) continue;
    const advice = detectDirectAdviceRequest(value);
    if (advice.blocked) {
      return complianceJsonError(`${advice.reason}。请改为询问产业链结构、卡点假设、证据或风险。`, 400, 'COMPLIANCE_QUERY_BLOCKED');
    }
  }

  const prompt = `你是中性的「产业链地图」研究助手。请围绕用户输入的产业、板块或产业链，梳理产业结构、关键环节、待验证的卡点假设和核验路径。

【硬性规则】
1. 只做产业链结构、公开知识框架、卡点假设和核验方法整理。
2. 严禁列出任何上市公司名称、股票代码、候选标的、投资排序或“真瓶颈/观察/排除”的选股结论。
3. 不给买入/卖出/持有建议、目标价、买卖区间、仓位、收益预测或组合建议。
4. 不冒充任何机构、投资大师或产业专家；明确区分公开常识、分析假设和待核验证据。
5. 技术、材料、产能、认证、政策等信息必须标注为“待核验”，不得编造具体数字或客户名称。
6. 只输出合法 JSON，不要 Markdown 代码块。

【输出结构】
${SCHEMA}`;

  const messages = [
    { role: 'system', content: SYSTEM_GUARD },
    { role: 'system', content: COMPLIANCE_AI_RULES },
    { role: 'system', content: prompt },
    { role: 'user', content: `产业链/板块：${industry}${focus ? `\n重点方向：${focus}` : ''}` },
  ];

  try {
    const { parsed } = await generateJson(messages, SCHEMA, 4200, false, body.aiConfig);
    if (!parsed || typeof parsed !== 'object') return complianceJsonError('模型未返回有效产业链研究，请稍后重试', 502);
    const result = normalizeResult(parsed, industry, focus);
    if (!result.summary && result.chain.length === 0) return complianceJsonError('本次未形成有效产业链内容，请换个名称重试', 502);
    if (containsActionableAdvice(result)) {
      return complianceJsonError('本次结果包含具体投资判断，合规模式已拦截。请改为询问产业结构、证据或风险。', 422, 'COMPLIANCE_OUTPUT_BLOCKED');
    }
    return Response.json({ ok: true, result }, { headers: { 'Cache-Control': 'no-store' } });
  } catch (error) {
    const message = String(error?.message || '');
    if (/401|403|API Key/i.test(message)) return complianceJsonError('模型 API Key 无效或无权限，请检查 AI 设置', 400);
    if (/timeout|abort|fetch|network|ECONN|ENOTFOUND|ETIMEDOUT/i.test(message)) return complianceJsonError('连接模型服务失败，请稍后重试', 503);
    return complianceJsonError(message || '产业链地图暂时不可用，请稍后重试', 502);
  }
}

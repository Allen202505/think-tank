// 合规模式专用投研助手：服务端固定提示词，只接受通用金融知识/财务事实/研究方法问题。
import { callChatCompletion, resolveAiConfig } from '../../../../lib/llm.js';
import { isMembershipEnabled } from '../../../../lib/membershipConfig';
import { getClientIp, guardFreeDaily, limitResponse, quotaResponse, rateLimit } from '../../../../lib/rateLimit';
import { isComplianceModeEnabled } from '../../../../lib/complianceMode';
import {
  buildComplianceAssistantMessages,
  detectBlockedInvestmentRequest,
  hasActionableInvestmentAdvice,
  shouldResolveSymbolsForCompliance,
} from '../../../../lib/compliancePolicy.mjs';
import { resolveSymbols } from '../../chat/marketData.js';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

function jsonError(error, status = 400, code = '') {
  return Response.json({ ok: false, error, ...(code ? { code } : {}) }, { status, headers: { 'Cache-Control': 'no-store' } });
}

export async function POST(request) {
  if (isMembershipEnabled()) {
    return Response.json(
      { ok: false, code: 'LEGACY_ENDPOINT_DISABLED', error: '会员积分已启用，请使用新版研究入口（大师PK/巴菲特的早餐/基础面研究/供应链瓶颈分析）。' },
      { status: 410, headers: { 'Cache-Control': 'no-store' } },
    );
  }
  if (!isComplianceModeEnabled()) {
    return jsonError('合规模式未开启，投研助手仅在合规模式下提供', 403, 'COMPLIANCE_MODE_DISABLED');
  }

  const limited = rateLimit(`compliance-assistant:${getClientIp(request)}`, { limit: 20, windowMs: 60_000 });
  if (!limited.ok) return limitResponse(limited.retryAfter);

  let body;
  try {
    body = await request.json();
  } catch {
    return jsonError('请求格式错误', 400);
  }

  const quota = guardFreeDaily(request, body.aiConfig, { limit: 20 });
  if (!quota.ok) return quotaResponse(quota.retryAfter);

  const question = String(body.question || '').trim();
  if (!question) return jsonError('请输入一个金融概念、财务指标或研究方法问题', 400);
  if (question.length > 800) return jsonError('问题请控制在 800 字以内', 400);

  const blocked = detectBlockedInvestmentRequest(question);
  if (blocked.blocked) {
    return jsonError(`${blocked.reason}。请改问通用金融知识、财报指标或研究方法。`, 400, 'COMPLIANCE_QUERY_BLOCKED');
  }

  if (shouldResolveSymbolsForCompliance(question)) {
    const symbols = await resolveSymbols(question).catch(() => []);
    if (Array.isArray(symbols) && symbols.length > 0) {
      return jsonError('合规模式不支持针对具体证券的问答。请改问通用财务指标、财报口径或研究方法。', 400, 'COMPLIANCE_QUERY_BLOCKED');
    }
  }

  const cfg = resolveAiConfig(body.aiConfig);
  if (!cfg.apiKey) return jsonError('未配置模型 API Key，请先在 AI 设置中填写', 400);

  try {
    const answer = String(await callChatCompletion(cfg, buildComplianceAssistantMessages(question), 1400) || '').trim();
    if (!answer) return jsonError('模型未返回有效内容，请稍后重试', 502);
    if (hasActionableInvestmentAdvice(answer)) {
      return jsonError('本次回答包含具体交易判断，合规模式已拦截。请改为询问财务指标、财报事实或研究方法。', 422, 'COMPLIANCE_OUTPUT_BLOCKED');
    }
    return Response.json(
      { ok: true, result: { answer, mode: 'compliance' } },
      { headers: { 'Cache-Control': 'no-store' } },
    );
  } catch (error) {
    const message = String(error?.message || '');
    if (/401|403|API Key/i.test(message)) return jsonError('模型 API Key 无效或无权限，请检查 AI 设置', 400);
    if (/timeout|abort|fetch|network|ECONN|ENOTFOUND|ETIMEDOUT/i.test(message)) return jsonError('连接模型服务失败，请稍后重试', 503);
    return jsonError(message || '投研助手暂时不可用，请稍后重试', 502);
  }
}

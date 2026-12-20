// 服务端合规模式开关。只有服务端读取环境变量，前端通过根布局注入布尔值。
import { parseComplianceFlag } from './compliancePolicy.mjs';

export function isComplianceModeEnabled() {
  return parseComplianceFlag(process.env.COMPLIANCE_MODE);
}

export function complianceBlockedResponse(feature = '该功能') {
  return Response.json(
    {
      ok: false,
      code: 'COMPLIANCE_MODE_BLOCKED',
      error: `当前为合规模式，${feature}暂未开放。请使用大师PK、巴菲特的早餐、基础面研究、芒格教你读财报、纳瓦尔知识学堂、供应链瓶颈分析、行业周期分析、自选股或指数脱水工具。`,
    },
    { status: 403, headers: { 'Cache-Control': 'no-store' } },
  );
}

export function complianceSkippedResponse(reason = '合规模式已开启') {
  return Response.json(
    { ok: true, skipped: true, reason },
    { status: 200, headers: { 'Cache-Control': 'no-store' } },
  );
}

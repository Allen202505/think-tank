// GET  /api/membership/orders       → 当前用户最近订单
// POST /api/membership/orders       → 创建会员/积分订单并发起支付（微信/支付宝/测试模式）
import { createCheckoutForRequest, getMembershipStatusForRequest } from '../../../../lib/membershipServer';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET(request) {
  return getMembershipStatusForRequest(request);
}

export async function POST(request) {
  let body = {};
  try { body = await request.json(); } catch {
    return Response.json({ ok: false, code: 'INVALID_BODY', error: '请求格式错误' }, { status: 400, headers: { 'Cache-Control': 'no-store' } });
  }
  return createCheckoutForRequest(request, body);
}

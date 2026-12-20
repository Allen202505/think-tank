// POST /api/sponsor/orders
// 纯赞助下单：无需登录；仅用于网站运行维护，不发放会员/积分/权益。
import { createSponsorCheckout } from '../../../../lib/sponsorServer';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function POST(request) {
  let body = {};
  try { body = await request.json(); } catch {
    return Response.json({ ok: false, code: 'INVALID_BODY', error: '请求格式错误' }, { status: 400, headers: { 'Cache-Control': 'no-store' } });
  }
  return createSponsorCheckout(request, body);
}

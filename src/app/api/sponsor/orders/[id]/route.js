// GET /api/sponsor/orders/[id] → 查询赞助订单支付状态（前端轮询）
import { getSponsorOrderForRequest } from '../../../../../lib/sponsorServer';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET(request, { params }) {
  const { id } = await params;
  return getSponsorOrderForRequest(request, id);
}

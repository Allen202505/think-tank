// GET /api/membership/orders/[id] → 查询订单支付状态（前端轮询）
import { getMembershipOrderForRequest } from '../../../../../lib/membershipServer';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET(request, { params }) {
  const { id } = await params;
  return getMembershipOrderForRequest(request, id);
}

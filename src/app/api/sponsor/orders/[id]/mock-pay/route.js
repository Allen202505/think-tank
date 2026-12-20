// POST /api/sponsor/orders/[id]/mock-pay
// 仅 MEMBERSHIP_TEST_MODE=1 时可用：模拟赞助支付成功，不产生真实扣款、不发会员/积分。
import { mockPaySponsorOrder } from '../../../../../../lib/sponsorServer';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function POST(request, { params }) {
  const { id } = await params;
  return mockPaySponsorOrder(request, id);
}

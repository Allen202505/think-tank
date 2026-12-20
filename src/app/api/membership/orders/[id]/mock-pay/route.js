// POST /api/membership/orders/[id]/mock-pay
// 仅 MEMBERSHIP_TEST_MODE=1 时可用：模拟扫码支付成功，方便测试环境跑通开通/积分到账流程。
import { mockPayOrderForRequest } from '../../../../../../lib/membershipServer';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function POST(request, { params }) {
  const { id } = await params;
  return mockPayOrderForRequest(request, id);
}

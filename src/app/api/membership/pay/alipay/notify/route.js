// POST /api/membership/pay/alipay/notify
// 支付宝异步通知：验签 → 校验金额/交易状态 → 幂等开通会员/积分。
import { handleAlipayNotification } from '../../../../../../lib/membershipServer';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function POST(request) {
  return handleAlipayNotification(request);
}

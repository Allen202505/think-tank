// POST /api/membership/pay/wechat/notify
// 微信支付 v3 支付结果通知：验签 → AES-256-GCM 解密 → 校验金额 → 幂等开通会员/积分。
import { handleWeChatNotification } from '../../../../../../lib/membershipServer';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function POST(request) {
  return handleWeChatNotification(request);
}

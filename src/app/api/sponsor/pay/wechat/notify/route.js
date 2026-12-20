// POST /api/sponsor/pay/wechat/notify
// 微信支付 v3 赞助回调：验签 → 解密 → 金额校验 → 幂等标记赞助订单已支付。
import { handleWeChatSponsorNotification } from '../../../../../../lib/sponsorServer';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function POST(request) {
  return handleWeChatSponsorNotification(request);
}

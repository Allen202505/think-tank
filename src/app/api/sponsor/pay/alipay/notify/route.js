// POST /api/sponsor/pay/alipay/notify
// 支付宝赞助异步通知：验签 → 金额/状态校验 → 幂等标记赞助订单已支付。
import { handleAlipaySponsorNotification } from '../../../../../../lib/sponsorServer';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function POST(request) {
  return handleAlipaySponsorNotification(request);
}

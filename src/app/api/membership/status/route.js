// GET /api/membership/status
// 返回当前登录用户的会员/积分/权益/套餐配置；未登录时只返回公开套餐配置。
import { getMembershipStatusForRequest } from '../../../../lib/membershipServer';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET(request) {
  return getMembershipStatusForRequest(request);
}

// GET  /api/membership/invite → 我的邀请码、邀请统计与规则
// POST /api/membership/invite → 填写好友邀请码（好友完成首次研究后双方到账）
import { applyInviteCodeForRequest, getInviteForRequest } from '../../../../lib/membershipServer';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET(request) {
  return getInviteForRequest(request);
}

export async function POST(request) {
  let body = {};
  try { body = await request.json(); } catch { body = {}; }
  return applyInviteCodeForRequest(request, body?.code);
}

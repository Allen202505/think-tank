import { handleMembershipCodes } from '../../../../lib/membershipServer';

export const runtime = 'nodejs';

export async function POST(request) {
  try {
    return await handleMembershipCodes(request);
  } catch {
    return Response.json({ ok: false, error: '兑换服务暂时不可用，请刷新记录后重试。' },
      { status: 503, headers: { 'Cache-Control': 'no-store' } });
  }
}

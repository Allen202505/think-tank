// GET /api/features/access → 当前登录账号的功能可见性（只返回布尔值，不返回白名单邮箱）
import { getFeatureAccessMapForRequest } from '../../../../lib/featureAccess.js';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET(request) {
  try {
    const access = await getFeatureAccessMapForRequest(request);
    return Response.json(
      { ok: true, ...access },
      { headers: { 'Cache-Control': 'no-store' } },
    );
  } catch {
    return Response.json(
      {
        ok: true,
        authenticated: false,
        features: { pool_levels: false, pool_cambrian: false, zen_short: false, master_league: false },
      },
      { headers: { 'Cache-Control': 'no-store' } },
    );
  }
}

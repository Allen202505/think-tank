import { isComplianceModeEnabled } from '../../../../lib/complianceMode';

export const dynamic = 'force-dynamic';
export const revalidate = 0;

export async function GET() {
  const enabled = isComplianceModeEnabled();
  return Response.json(
    { ok: true, enabled, mode: enabled ? 'compliance' : 'full' },
    { headers: { 'Cache-Control': 'no-store' } },
  );
}

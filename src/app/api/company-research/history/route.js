import { isComplianceModeEnabled } from '../../../../lib/complianceMode';
import { listCachedCompanyAnalyses } from '../../../../research/companyAnalysisStore.mjs';

export const dynamic = 'force-dynamic';

export async function GET(request) {
  if (isComplianceModeEnabled()) return new Response(null, { status: 404 });
  const limit = new URL(request.url).searchParams.get('limit');
  return Response.json(
    { ok: true, items: await listCachedCompanyAnalyses(limit) },
    { headers: { 'Cache-Control': 'no-store' } },
  );
}

import { isComplianceModeEnabled } from '../../../lib/complianceMode';
import { library } from '../../../research/source.mjs';
export const dynamic = 'force-dynamic';
export async function GET(request) {
  if (isComplianceModeEnabled()) return new Response(null, { status: 404 });
  const { status, ...data } = await library(new URL(request.url).searchParams.get('report'));
  return Response.json(data, {
    status,
    headers: { 'Cache-Control': 'no-store', 'X-Research-Via': data.via || 'error' },
  });
}

import { isComplianceModeEnabled } from '../../../lib/complianceMode';
export async function GET(request, { params }) {
  const { file } = await params;
  if (isComplianceModeEnabled() || !/^(index|\d{6}-\d{8})\.html$/.test(file))
    return new Response(null, { status: 404 });
  const id = file === 'index.html' ? '' : '&report=' + file.slice(0, -5);
  return new Response(null, {
    status: 307,
    headers: { Location: '/?tab=toolbox&tool=company-research' + id, 'Cache-Control': 'no-store' },
  });
}

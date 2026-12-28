import { isComplianceModeEnabled } from '../../../lib/complianceMode';
export async function GET(request, { params }) {
  const { file } = await params;
  if (isComplianceModeEnabled() || !/^(index|\d{6}-\d{8})\.html$/.test(file))
    return new Response(null, { status: 404 });
  const symbol = file === 'index.html' ? '' : '&symbol=' + file.slice(0, 6);
  return new Response(null, {
    status: 307,
    headers: { Location: '/?tab=toolbox&tool=company-research' + symbol, 'Cache-Control': 'no-store' },
  });
}

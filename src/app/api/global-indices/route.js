import { getClientIp, limitResponse, rateLimit } from '../../../lib/rateLimit';
import { buildGlobalIndicesReport, DEFAULT_GLOBAL_RANGE } from '../../../lib/globalIndices.mjs';

export const runtime = 'nodejs';
export const maxDuration = 60;

export async function POST(request) {
  const rl = rateLimit(`global-indices:${getClientIp(request)}`, { limit: 30, windowMs: 60000 });
  if (!rl.ok) return limitResponse(rl.retryAfter);

  let body;
  try {
    body = await request.json();
  } catch {
    return Response.json({ error: '请求参数格式错误' }, { status: 400 });
  }

  try {
    const report = await buildGlobalIndicesReport({
      range: String(body?.range || DEFAULT_GLOBAL_RANGE),
      startDate: String(body?.startDate || ''),
      endDate: String(body?.endDate || ''),
      force: Boolean(body?.force),
    });
    return Response.json(report, {
      headers: {
        'Cache-Control': 'no-store',
        'X-Data-Mode': 'global-indices-v1',
      },
    });
  } catch (error) {
    const message = String(error?.message || '');
    if (/日期|开始|结束|区间/.test(message)) {
      return Response.json({ error: message }, { status: 400 });
    }
    if (/行情|数据源|network|fetch|HTTP|timeout|abort/i.test(message)) {
      return Response.json({ error: '全球指数行情数据源暂时不可用，请稍后重试' }, { status: 503 });
    }
    return Response.json({ error: '全球指数对比计算失败，请稍后重试' }, { status: 500 });
  }
}

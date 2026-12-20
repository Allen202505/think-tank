// src/app/api/radar/source/route.js —— 跟踪大师动态：用户提供的原始网站链接
// GET /api/radar/source?url=<原始链接>&refresh=1
// 支持：雪球/知乎主页（走 RSSHub）；其他网站先尝试 RSS/Atom；
//       RSS 失败时再用 DeepSeek Fetch 抓取 Markdown；都不行则如实返回仅链接。

import { detectSourceByUrl, fetchSourcePosts, radarCacheClear, PLATFORM_LABELS } from '../../../../lib/radarFetch';
import { fetchPage } from '../../../../lib/radarSearch.mjs';
import { assertPublicHostname, normalizePublicHttpUrl } from '../../../../lib/safeRemoteFetch.mjs';
import { getClientIp, rateLimit, limitResponse } from '../../../../lib/rateLimit';

export async function GET(request) {
  const limited = rateLimit(`radar-source:${getClientIp(request)}`, { limit: 20, windowMs: 60000 });
  if (!limited.ok) return limitResponse(limited.retryAfter);
  const sp = request.nextUrl.searchParams;
  const url = (sp.get('url') || '').trim();
  const refresh = sp.get('refresh') === '1';
  if (!url) {
    return Response.json({ ok: false, error: '缺少 url 参数' }, { status: 400 });
  }
  const desc = detectSourceByUrl(url);
  if (!desc.ok) {
    return Response.json({ ok: false, error: '无法识别该链接，请粘贴 http(s) 开头的原始页面地址' }, { status: 400 });
  }
  const source = {
    platform: desc.platform,
    uid: desc.uid,
    type: desc.platform === 'xueqiu' ? 0 : undefined,
    profileUrl: desc.profileUrl || desc.rawUrl,
  };
  if (refresh) radarCacheClear(`radar:${source.platform}:${source.uid}`);
  const r = await fetchSourcePosts(source);

  // 自定义网页没有 RSS 时，用 DeepSeek Fetch 做正文兜底。
  // 先做公开 URL/DNS 校验，避免把内网地址交给外部抓取服务。
  if (!r.ok && !r.linkOnly && desc.platform === 'custom') {
    try {
      const publicUrl = normalizePublicHttpUrl(desc.rawUrl);
      await assertPublicHostname(new URL(publicUrl).hostname);
      const fetched = await fetchPage(publicUrl, { refresh });
      if (fetched.ok) {
        return Response.json({
          ok: true,
          fetchedAt: Date.now(),
          source: {
            platform: desc.platform,
            label: PLATFORM_LABELS[desc.platform] || '网页',
            profileUrl: source.profileUrl,
            rawUrl: desc.rawUrl,
          },
          fetchOk: true,
          linkOnly: false,
          error: '',
          mode: 'fetch',
          posts: [{
            id: `fetch-${Date.now()}`,
            url: desc.rawUrl,
            title: fetched.title || desc.rawUrl,
            text: fetched.content,
            images: [],
            publishedAt: 0,
            sourceType: 'media',
            evidenceLevel: 'C',
            contentSource: 'fetch',
          }],
        });
      }
      return Response.json({
        ok: true,
        fetchedAt: Date.now(),
        source: {
          platform: desc.platform,
          label: PLATFORM_LABELS[desc.platform] || '网页',
          profileUrl: source.profileUrl,
          rawUrl: desc.rawUrl,
        },
        fetchOk: false,
        linkOnly: true,
        error: fetched.error || r.error || '该页面暂无法提取正文',
        mode: 'fetch',
        posts: [],
      });
    } catch (e) {
      return Response.json({
        ok: true,
        fetchedAt: Date.now(),
        source: {
          platform: desc.platform,
          label: PLATFORM_LABELS[desc.platform] || '网页',
          profileUrl: source.profileUrl,
          rawUrl: desc.rawUrl,
        },
        fetchOk: false,
        linkOnly: true,
        error: String(e?.message || e).slice(0, 220),
        mode: 'fetch',
        posts: [],
      });
    }
  }

  return Response.json({
    ok: true,
    fetchedAt: Date.now(),
    source: {
      platform: desc.platform,
      label: PLATFORM_LABELS[desc.platform] || '网页',
      profileUrl: source.profileUrl,
      rawUrl: desc.rawUrl,
    },
    fetchOk: r.ok,
    linkOnly: !!r.linkOnly || ['xueqiu', 'zhihu', 'x'].includes(desc.platform),
    error: r.error || '',
    mode: 'rss',
    posts: r.posts,
  });
}

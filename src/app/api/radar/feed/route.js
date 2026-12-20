// src/app/api/radar/feed/route.js —— 跟踪大师动态：DeepSeek Search 优先，RSSHub 兜底
// GET /api/radar/feed?master=duanyongping,danbin&refresh=1&mode=search&analyze=1
// - 每位大师独立返回，不跨大师合并
// - mode=search：DeepSeek Search 发现公开原帖/报道，并用 AI 提炼可验证线索
// - mode=rss：只走旧的 RSSHub 通道，便于排障
// - 搜索无结果或失败时自动回退 RSSHub；仍失败则如实返回 linkOnly + 原始主页

import { RADAR_ACCOUNTS, PLATFORM_LABEL } from '../../../../data/radarAccounts';
import { fetchSourcePosts, radarCacheClear } from '../../../../lib/radarFetch';
import { searchMaster, analyzeMasterSignals } from '../../../../lib/radarSearch.mjs';
import { getClientIp, rateLimit, limitResponse } from '../../../../lib/rateLimit';
import { isComplianceModeEnabled } from '../../../../lib/complianceMode';

function primaryProfileUrl(account) {
  const source = (account.sources || []).find((s) => s.profileUrl);
  return source?.profileUrl || '';
}

function rssSourceResult(source, result) {
  const posts = (result.posts || []).map((post) => ({
    ...post,
    sourceType: 'original',
    evidenceLevel: 'A',
  }));
  return {
    platform: source.platform,
    label: PLATFORM_LABEL[source.platform] || source.platform,
    nick: source.nick || '',
    profileUrl: source.profileUrl || '',
    ok: !!result.ok,
    linkOnly: !!result.linkOnly || ['xueqiu', 'zhihu', 'x'].includes(source.platform),
    error: result.error || '',
    count: posts.length,
    posts,
    fallback: true,
  };
}

async function rssSourcesFor(account) {
  return Promise.all(
    (account.sources || []).map(async (source) => {
      const result = await fetchSourcePosts(source);
      return rssSourceResult(source, result);
    }),
  );
}

export async function GET(request) {
  const complianceMode = isComplianceModeEnabled();
  const ip = getClientIp(request);
  const limited = rateLimit(`radar-feed:${ip}`, { limit: 12, windowMs: 60000 });
  if (!limited.ok) return limitResponse(limited.retryAfter);

  const sp = request.nextUrl.searchParams;
  const ids = (sp.get('master') || '').split(',').map((s) => s.trim()).filter(Boolean);
  const refresh = sp.get('refresh') === '1';
  if (refresh) {
    // 强制刷新会绕过搜索/AI 缓存，单独限频，避免公开接口被反复触发付费调用。
    const refreshLimited = rateLimit(`radar-refresh:${ip}`, { limit: 2, windowMs: 5 * 60 * 1000 });
    if (!refreshLimited.ok) return limitResponse(refreshLimited.retryAfter);
  }
  const mode = sp.get('mode') === 'rss' ? 'rss' : 'search';
  const analyze = !complianceMode && sp.get('analyze') !== '0';
  let accounts = RADAR_ACCOUNTS;
  if (ids.length) accounts = RADAR_ACCOUNTS.filter((a) => ids.includes(a.id));

  const results = await Promise.all(
    accounts.map(async (account) => {
      if (refresh) {
        for (const source of account.sources || []) {
          radarCacheClear(`radar:${source.platform}:${source.uid}`);
        }
      }

      let sources = [];
      let usedMode = mode;
      if (mode === 'search') {
        const searchResult = await searchMaster(account, { refresh });
        sources.push({
          platform: 'deepseek',
          label: PLATFORM_LABEL.deepseek || 'DeepSeek 搜索',
          nick: '',
          profileUrl: primaryProfileUrl(account),
          ok: !!searchResult.ok,
          linkOnly: false,
          error: searchResult.errors?.[0]?.error || '',
          count: searchResult.posts?.length || 0,
          posts: searchResult.posts || [],
          queryCount: searchResult.queryCount || 0,
          resultCount: searchResult.resultCount || 0,
          errors: searchResult.errors || [],
        });
        if (!(searchResult.posts || []).length) {
          const fallback = await rssSourcesFor(account);
          sources.push(...fallback);
          usedMode = 'rss-fallback';
        }
      } else {
        sources = await rssSourcesFor(account);
      }

      const mergedPosts = sources.flatMap((source) => source.posts || []);
      const insights = analyze && mergedPosts.length > 0
        ? await analyzeMasterSignals(account, mergedPosts, { refresh })
        : null;

      return {
        accountId: account.id,
        ok: sources.some((source) => source.ok && source.count > 0),
        mode: usedMode,
        sources,
        insights,
      };
    }),
  );

  return Response.json({ ok: true, fetchedAt: Date.now(), mode, accounts: results });
}

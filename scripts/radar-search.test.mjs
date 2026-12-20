import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildSearchQueries,
  classifySearchResult,
  dedupePosts,
  isVerificationPage,
  normalizeSearchResults,
  parseInsightJson,
} from '../src/lib/radarSearch.mjs';

const account = {
  id: 'duanyongping',
  name: '段永平',
  searchAliases: ['段永平', '大道无形我有型'],
  searchFocus: ['腾讯', '茅台', '泡泡玛特'],
  sources: [{ platform: 'xueqiu', uid: '1247347556' }],
};

test('DeepSeek 查询计划包含别名、雪球 uid、关注主题和近 30 天日期', () => {
  const queries = buildSearchQueries(account, new Date('2026-10-19T00:00:00Z'));
  assert.equal(queries.length, 3);
  assert.match(queries[0], /段永平/);
  assert.match(queries[0], /大道无形我有型/);
  assert.match(queries[0], /after:2026-09-19/);
  assert.ok(queries.includes('site:xueqiu.com 1247347556'));
  assert.ok(queries.some((q) => q.includes('腾讯') && q.includes('茅台')));
});

test('搜索结果分类：本人雪球帖为 A 级原帖，雪球转述为 C 级，媒体为 B/C 级', () => {
  assert.deepEqual(
    classifySearchResult({ url: 'https://xueqiu.com/1247347556/411000001', authority: 2 }, account),
    { sourceType: 'original', evidenceLevel: 'A' },
  );
  assert.deepEqual(
    classifySearchResult({ url: 'https://xueqiu.com/7945385969/363171513', authority: 2 }, account),
    { sourceType: 'repost', evidenceLevel: 'C' },
  );
  assert.deepEqual(
    classifySearchResult({ url: 'https://www.stcn.com/article/detail/1.html', authority: 4 }, account),
    { sourceType: 'media', evidenceLevel: 'B' },
  );
});

test('搜索结果过滤旧闻、无关内容、WAF 页面并去重', () => {
  const now = Date.parse('2026-10-19T00:00:00Z');
  const raw = [
    {
      title: '段永平一口气点评了9家公司',
      url: 'https://www.stockstar.com/a/1.html',
      content: '段永平近期在雪球点评了腾讯、茅台等公司。',
      summary: '段永平点评多家公司',
      date: '2026-10-18T00:00:00+00:00',
      authority: 4,
      rerank_score: 2.2,
      site_name: '证券之星',
    },
    {
      title: '段永平一口气点评了9家公司',
      url: 'https://www.stockstar.com/a/1-copy.html',
      content: '重复转载：段永平近期点评多家公司。',
      date: '2026-10-18T00:00:00+00:00',
      authority: 2,
      rerank_score: 1.1,
      site_name: '转载站',
    },
    {
      title: '回复@网友：腾讯的生意模式',
      url: 'https://xueqiu.com/1247347556/411000001',
      content: '段永平回复：腾讯的生意模式很好。',
      date: '2026-10-17T00:00:00+00:00',
      authority: 2,
      rerank_score: 0.7,
      site_name: '雪球',
    },
    {
      title: '不觉得是泡沫！段永平又发声了',
      url: 'https://xueqiu.com/7945385969/363171513',
      content: '雪球用户整理段永平的发言。',
      date: '2026-10-16T00:00:00+00:00',
      authority: 2,
      rerank_score: 1.2,
      site_name: '雪球',
    },
    {
      title: '段永平的旧观点',
      url: 'https://example.com/old',
      content: '段永平十年前的观点。',
      date: '2025-01-01T00:00:00+00:00',
      authority: 4,
      rerank_score: 2.5,
    },
    {
      title: '其他公司新闻',
      url: 'https://example.com/unrelated',
      content: '这是一篇与跟踪对象无关的新闻。',
      date: '2026-10-18T00:00:00+00:00',
      authority: 3,
      rerank_score: 2.0,
    },
    {
      title: '段永平最新观点 - 配资广告',
      url: 'https://example.com/spam',
      content: '段永平最新观点，加微信免费领取。',
      date: '2026-10-18T00:00:00+00:00',
      authority: 3,
      rerank_score: 2.0,
    },
    {
      title: '滑动验证页面',
      url: 'https://xueqiu.com/1247347556/1',
      content: '请按住滑块，拖动到最右边。',
      date: '2026-10-18T00:00:00+00:00',
      authority: 2,
      rerank_score: 1.5,
    },
  ];
  const posts = normalizeSearchResults(raw, account, now);
  assert.equal(posts.length, 3);
  assert.equal(posts[0].sourceType, 'media');
  assert.equal(posts[0].evidenceLevel, 'B');
  assert.equal(posts[1].sourceType, 'original');
  assert.equal(posts[1].sourceUrl ?? posts[1].url, 'https://xueqiu.com/1247347556/411000001');
  assert.equal(posts[2].sourceType, 'repost');
  assert.equal(new Set(posts.map((post) => post.title)).size, posts.length);
});

test('正文开头与标题重复时去掉标题行，避免时间线重复展示', () => {
  const now = Date.parse('2026-10-19T00:00:00Z');
  const posts = normalizeSearchResults([{
    title: '段永平一口气点评了9家公司 ！-证券之星',
    url: 'https://www.stockstar.com/a/2.html',
    content: '# 段永平一口气点评了9家公司 ！\n\n来源：证券之星\n\n正文内容。',
    date: '2026-10-18T00:00:00+00:00',
    authority: 4,
    rerank_score: 2.0,
    site_name: '证券之星',
  }], account, now);
  assert.equal(posts.length, 1);
  assert.ok(posts[0].text.startsWith('来源：证券之星'));
});

test('去重时保留证据等级更高的版本', () => {
  const direct = { url: 'https://xueqiu.com/1247347556/1', title: '同一句话', evidenceLevel: 'A', rerankScore: 0.5, publishedAt: 1 };
  const media = { url: 'https://example.com/1', title: '同一句话', evidenceLevel: 'B', rerankScore: 2.5, publishedAt: 2 };
  const result = dedupePosts([media, direct]);
  assert.equal(result.length, 1);
  assert.equal(result[0].evidenceLevel, 'A');
});

test('识别雪球/知乎 WAF 验证页', () => {
  assert.equal(isVerificationPage('滑动验证页面', '请按住滑块，拖动到最右边'), true);
  assert.equal(isVerificationPage('正常文章', '这是正文'), false);
});

test('解析 AI 返回的 Markdown 围栏 JSON 与前后说明文字', () => {
  const parsed = parseInsightJson('说明\n```json\n{"summary":"摘要","signals":[{"evidenceId":1}]}\n```\n结束');
  assert.equal(parsed.summary, '摘要');
  assert.equal(parsed.signals[0].evidenceId, 1);
});

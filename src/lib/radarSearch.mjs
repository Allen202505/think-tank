// src/lib/radarSearch.mjs —— 跟踪大师动态：DeepSeek Search / Fetch 数据层
// 设计原则：
// 1) Search 负责“发现”，Fetch 只做可访问页面的正文补全；
// 2) 雪球/知乎等有 WAF 的站点，Fetch 返回滑块页时必须识别并丢弃，不能当正文；
// 3) 搜索结果是“公开线索”，必须带来源等级，不能把媒体转述伪装成大师原话；
// 4) 所有缓存都在服务端，刷新时显式清除，避免访问者刷新一次就重复付费。

import { callChatCompletion, resolveAiConfig } from './llm.js';

const DAY = 24 * 60 * 60 * 1000;
const SEARCH_TTL = 10 * 60 * 1000;
const INSIGHT_TTL = 30 * 60 * 1000;
const FETCH_TTL = 30 * 60 * 1000;
const MAX_RESULTS_PER_ACCOUNT = 24;
const MAX_EVIDENCE = 8;
const TRUSTED_MEDIA_HOSTS = new Set([
  'stcn.com', 'stockstar.com', 'eastmoney.com', 'jrj.com.cn', 'sina.com.cn', 'sina.cn',
  'sohu.com', '163.com', 'qq.com', 'ifeng.com', 'gelonghui.com', 'yicai.com',
  'caixin.com', 'ft.com', 'ftchinese.com', 'cnstock.com', '21jingji.com',
  'thepaper.cn', 'jiemian.com', 'toutiao.com', 'cls.cn', 'wallstreetcn.com',
  'hexun.com', 'cnfol.com', '10jqka.com.cn', 'xueqiu.com',
]);
const SPAM_PATTERN = /配资|启点优配|优配|加微信|加群|免费领取|荐股|炒股大赛|稳赚不赔/;

function isTrustedMediaHost(host) {
  return [...TRUSTED_MEDIA_HOSTS].some((domain) => host === domain || host.endsWith(`.${domain}`));
}
const blockedHosts = new Set([
  'xueqiu.com', 'www.xueqiu.com', 'ai.xueqiu.com',
  'zhihu.com', 'www.zhihu.com',
  'weibo.com', 'www.weibo.com', 'm.weibo.cn',
  'x.com', 'twitter.com',
]);

const cache = new Map();

export function radarSearchCacheClear(prefix = '') {
  for (const key of [...cache.keys()]) {
    if (!prefix || key.startsWith(prefix)) cache.delete(key);
  }
}

function cached(key, ttl, loader) {
  const hit = cache.get(key);
  if (hit && Date.now() - hit.at < (hit.error ? 60 * 1000 : ttl)) return hit.value;
  const p = Promise.resolve().then(loader);
  p.then(
    (value) => cache.set(key, { at: Date.now(), value: p, error: !!(value && value.ok === false) }),
    () => cache.set(key, { at: Date.now(), value: p, error: true }),
  );
  cache.set(key, { at: Date.now(), value: p });
  return p;
}

function searchConfig() {
  return {
    apiKey: process.env.DEEPSEEK_SEARCH_API_KEY || process.env.DEEPSEEK_API_KEY || '',
    baseUrl: (process.env.DEEPSEEK_SEARCH_BASE_URL || 'https://api.deepseek.com/v1').replace(/\/+$/, ''),
  };
}

function cleanText(value, max = 8000) {
  return String(value || '')
    .replace(/\\r\\n/g, '\n')
    .replace(/\\n/g, '\n')
    .replace(/\\t/g, ' ')
    .replace(/\\#/g, '#')
    .replace(/\\-/g, '-')
    .replace(/\\\./g, '.')
    .replace(/\\:/g, ':')
    .replace(/\\_/g, '_')
    .replace(/\u00a0/g, ' ')
    .replace(/[ \t]+/g, ' ')
    .replace(/ *\n */g, '\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim()
    .slice(0, max);
}

export function isVerificationPage(title = '', content = '') {
  const text = `${title}\n${content}`;
  return /滑动验证|访问验证|请按住滑块|CF_APP_WAF|cf-chl|Security Verification|Just a moment|Verify you are human/i.test(text);
}

function safeUrl(value) {
  try {
    return new URL(String(value || ''));
  } catch (e) {
    return null;
  }
}

function stripHash(url) {
  const u = safeUrl(url);
  if (!u) return String(url || '');
  u.hash = '';
  return u.href;
}

function canonicalKey(url) {
  const u = safeUrl(url);
  if (!u) return stripHash(url);
  const drop = new Set(['utm_source', 'utm_medium', 'utm_campaign', 'utm_term', 'utm_content', 'spm', 'scm', 'from', 'refer', 'refer_scene', 'wid', 'channelId', 'finpagefr']);
  for (const key of [...u.searchParams.keys()]) {
    if (drop.has(key) || /^utm_/i.test(key)) u.searchParams.delete(key);
  }
  u.hash = '';
  return `${u.hostname.replace(/^www\./, '')}${u.pathname}${u.search}`;
}

function titleKey(title) {
  return String(title || '')
    .toLowerCase()
    .replace(/[\s\-_—–|｜:：,，.。!！?？'"“”‘’()（）[\]【】]/g, '')
    .slice(0, 60);
}

function aliasList(account) {
  return [...new Set([account?.name, ...(account?.searchAliases || [])].filter(Boolean))];
}

function primaryIds(account, platform) {
  return new Set(
    (account?.sources || [])
      .filter((s) => s.platform === platform && s.uid)
      .map((s) => String(s.uid).toLowerCase()),
  );
}

export function buildSearchQueries(account, now = new Date()) {
  const from = new Date(now.getTime() - 30 * DAY).toISOString().slice(0, 10);
  const aliases = aliasList(account);
  const queries = [`${aliases.join(' ')} 最新 观点 发言 投资 after:${from}`];
  for (const source of account?.sources || []) {
    if (source.platform === 'xueqiu' && source.uid) queries.push(`site:xueqiu.com ${source.uid}`);
    else if (source.platform === 'zhihu' && source.uid) queries.push(`site:zhihu.com ${source.uid}`);
    else if (source.platform === 'x' && source.uid) queries.push(`site:x.com ${source.uid}`);
  }
  if (account?.searchFocus?.length) {
    queries.push(`${account.name} ${account.searchFocus.slice(0, 3).join(' ')} after:${from}`);
  }
  return [...new Set(queries)].slice(0, 3);
}

export function classifySearchResult(item, account) {
  const u = safeUrl(item?.url);
  if (!u) return { sourceType: 'media', evidenceLevel: 'C' };
  const host = u.hostname.replace(/^www\./, '').toLowerCase();
  const path = u.pathname;
  const xueqiuUid = (path.match(/^\/([A-Za-z0-9_]+)\//) || [])[1] || '';
  if (host.endsWith('xueqiu.com') && xueqiuUid && primaryIds(account, 'xueqiu').has(xueqiuUid.toLowerCase())) {
    return { sourceType: 'original', evidenceLevel: 'A' };
  }
  const zhihuUid = (path.match(/^\/people\/([^/]+)/) || [])[1] || '';
  if (host.endsWith('zhihu.com') && zhihuUid && primaryIds(account, 'zhihu').has(decodeURIComponent(zhihuUid).toLowerCase())) {
    return { sourceType: 'original', evidenceLevel: 'A' };
  }
  const xHandle = (path.match(/^\/([A-Za-z0-9_]{1,15})(?:\/|$)/) || [])[1] || '';
  if ((host === 'x.com' || host.endsWith('twitter.com')) && xHandle && primaryIds(account, 'x').has(xHandle.toLowerCase())) {
    return { sourceType: 'original', evidenceLevel: 'A' };
  }
  if (host.endsWith('xueqiu.com') || host.endsWith('zhihu.com') || host.endsWith('weibo.com') || host === 'x.com' || host.endsWith('twitter.com')) {
    return { sourceType: 'repost', evidenceLevel: 'C' };
  }
  const authority = Number(item?.authority) || 0;
  return { sourceType: 'media', evidenceLevel: authority >= 3 && isTrustedMediaHost(host) ? 'B' : 'C' };
}

function sourceRank(level) {
  if (level === 'A') return 3;
  if (level === 'B') return 2;
  return 1;
}

export function dedupePosts(posts = []) {
  const byKey = new Map();
  for (const post of posts) {
    if (!post || !post.url) continue;
    const key = canonicalKey(post.url);
    const tKey = titleKey(post.title);
    const existingKey = byKey.has(key) ? key : (tKey && byKey.has(`t:${tKey}`) ? `t:${tKey}` : '');
    if (!existingKey) {
      byKey.set(key, post);
      if (tKey) byKey.set(`t:${tKey}`, post);
      continue;
    }
    const existing = byKey.get(existingKey);
    const better = sourceRank(post.evidenceLevel) > sourceRank(existing.evidenceLevel)
      || (sourceRank(post.evidenceLevel) === sourceRank(existing.evidenceLevel) && (post.rerankScore || 0) > (existing.rerankScore || 0))
      || ((post.rerankScore || 0) === (existing.rerankScore || 0) && (post.publishedAt || 0) > (existing.publishedAt || 0));
    if (better) {
      for (const [k, v] of [...byKey.entries()]) {
        if (v === existing) byKey.delete(k);
      }
      byKey.set(key, post);
      if (tKey) byKey.set(`t:${tKey}`, post);
    }
  }
  return [...new Set(byKey.values())];
}

export function normalizeSearchResults(rawResults = [], account, now = Date.now()) {
  const cutoff = now - 60 * DAY;
  const aliases = aliasList(account);
  const posts = [];
  for (const item of rawResults) {
    if (!item || !item.url) continue;
    const title = cleanText(item.title, 300);
    const content = cleanText(item.content, 8000);
    const summary = cleanText(item.summary, 2400);
    const snippet = cleanText(item.snippet, 500);
    let text = content || summary || snippet || '';
    if (isVerificationPage(title, text)) continue;
    if (text && title) {
      const lines = text.split('\n');
      const firstLine = String(lines[0] || '').replace(/^#+\s*/, '').trim();
      const bareTitle = title.replace(/^#+\s*/, '').trim();
      if (firstLine && (firstLine === bareTitle || bareTitle.startsWith(firstLine) || firstLine.startsWith(bareTitle))) {
        text = lines.slice(1).join('\n').trim();
      }
    }
    const siteName = cleanText(item.site_name, 80);
    if (SPAM_PATTERN.test(`${title}\n${siteName}`)) continue;
    const publishedAt = Date.parse(item.date || '') || 0;
    if (publishedAt && publishedAt < cutoff) continue;
    const score = Number(item.rerank_score) || 0;
    if (!publishedAt && score < 1.2) continue;
    const { sourceType, evidenceLevel } = classifySearchResult(item, account);
    const direct = sourceType === 'original';
    const haystack = `${title}\n${summary}\n${text}`;
    const related = direct || aliases.some((alias) => haystack.includes(alias)) || haystack.includes(account.name);
    if (!related) continue;
    const authority = Number(item.authority) || 0;
    if (!direct) {
      if (score < 0.45) continue;
      if (authority < 2 && score < 1.0) continue;
      const strongSignal = (account.searchFocus || []).some((focus) => haystack.includes(focus))
        || /买入|卖出|加仓|减仓|持有|看多|看空|抄底|put|call|出手|发声|回应|点评|认为|表示|称/.test(`${title}\n${summary}`);
      if (score < 0.85 && !strongSignal) continue;
    }
    const u = safeUrl(item.url);
    posts.push({
      id: `ds-${canonicalKey(item.url)}`,
      url: u ? u.href : item.url,
      title,
      text,
      summary,
      snippet,
      publishedAt,
      date: item.date || '',
      siteName,
      siteIcon: item.site_icon || '',
      authority,
      rerankScore: score,
      sourceType,
      evidenceLevel,
      contentSource: content ? 'search' : (summary ? 'summary' : 'snippet'),
    });
  }
  return dedupePosts(posts)
    .sort((a, b) => (b.publishedAt || 0) - (a.publishedAt || 0) || (b.rerankScore || 0) - (a.rerankScore || 0))
    .slice(0, MAX_RESULTS_PER_ACCOUNT);
}

function errorMessage(res, data) {
  const msg = data?.error?.message || data?.error || '';
  if (msg) return String(msg).slice(0, 220);
  if (res.status === 401) return 'DeepSeek API Key 无效或无权限（401）';
  if (res.status === 402) return 'DeepSeek 账户余额不足（402）';
  if (res.status === 429) return 'DeepSeek 搜索请求过于频繁（429）';
  return `DeepSeek Search 请求失败（${res.status}）`;
}

async function postJson(url, body, { apiKey, timeoutMs = 30000, fetchImpl = fetch } = {}) {
  if (!apiKey) throw new Error('未配置 DEEPSEEK_API_KEY，无法使用 DeepSeek Search/Fetch');
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), timeoutMs);
  try {
    const res = await fetchImpl(url, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${apiKey}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(body),
      signal: ctrl.signal,
      cache: 'no-store',
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(errorMessage(res, data));
    return data;
  } finally {
    clearTimeout(timer);
  }
}

export async function searchWeb(query, options = {}) {
  const cfg = { ...searchConfig(), ...options };
  const url = `${cfg.baseUrl}/tools/search`;
  const data = await postJson(url, {
    query: String(query || '').slice(0, 128),
    count: Math.max(1, Math.min(50, Number(options.count) || 20)),
    need_content: true,
  }, cfg);
  return Array.isArray(data?.results) ? data.results : [];
}

export async function fetchPage(url, options = {}) {
  const cfg = { ...searchConfig(), ...options };
  const key = `radar:fetch:${canonicalKey(url)}`;
  if (options.refresh) cache.delete(key);
  return cached(key, FETCH_TTL, async () => {
    try {
      const data = await postJson(`${cfg.baseUrl}/tools/fetch`, { url }, cfg);
      const title = cleanText(data?.title, 300);
      const content = cleanText(data?.content, 16000);
      if (!content) return { ok: false, error: 'Fetch 未返回可用正文', blocked: false, title, content: '' };
      if (isVerificationPage(title, content)) {
        return { ok: false, error: '目标站点要求人机验证，Fetch 无法绕过', blocked: true, title, content: '' };
      }
      return { ok: true, error: '', blocked: false, title, content };
    } catch (e) {
      return { ok: false, error: String(e?.message || e).slice(0, 220), blocked: false, title: '', content: '' };
    }
  });
}

export async function enrichPostsWithFetch(posts = [], options = {}) {
  const limit = Math.max(0, Math.min(4, Number(options.limit) || 2));
  if (!limit) return posts;
  const candidates = posts
    .filter((post) => post.sourceType === 'media' && post.text.length < 500)
    .slice(0, limit);
  await Promise.all(candidates.map(async (post) => {
    const host = safeUrl(post.url)?.hostname.replace(/^www\./, '').toLowerCase() || '';
    if (blockedHosts.has(host)) return;
    const fetched = await fetchPage(post.url, options);
    if (fetched.ok && fetched.content.length > post.text.length) {
      post.text = fetched.content;
      post.contentSource = 'fetch';
      if (fetched.title && fetched.title.length > post.title.length) post.title = fetched.title;
    }
  }));
  return posts;
}

export async function searchMaster(account, options = {}) {
  const key = `radar:search:${account.id}`;
  if (options.refresh) cache.delete(key);
  return cached(key, SEARCH_TTL, async () => {
    const cfg = { ...searchConfig(), ...options };
    if (!cfg.apiKey) {
      return { ok: false, posts: [], errors: [{ query: '', error: '未配置 DEEPSEEK_API_KEY' }], queryCount: 0 };
    }
    const queries = buildSearchQueries(account, options.now ? new Date(options.now) : new Date());
    const settled = await Promise.allSettled(queries.map((query) => searchWeb(query, cfg)));
    const results = [];
    const errors = [];
    settled.forEach((item, index) => {
      if (item.status === 'fulfilled') results.push(...item.value);
      else errors.push({ query: queries[index], error: String(item.reason?.message || item.reason).slice(0, 220) });
    });
    const posts = normalizeSearchResults(results, account, options.now || Date.now());
    await enrichPostsWithFetch(posts, cfg);
    return {
      ok: posts.length > 0 || errors.length < queries.length,
      posts,
      errors,
      queryCount: queries.length,
      resultCount: results.length,
    };
  });
}

function findJsonObject(text) {
  const raw = String(text || '').trim().replace(/^```[a-zA-Z]*\s*/m, '').replace(/```\s*$/m, '').trim();
  const start = raw.indexOf('{');
  if (start < 0) return '';
  let depth = 0;
  let inStr = false;
  let esc = false;
  for (let i = start; i < raw.length; i += 1) {
    const ch = raw[i];
    if (inStr) {
      if (esc) esc = false;
      else if (ch === '\\') esc = true;
      else if (ch === '"') inStr = false;
      continue;
    }
    if (ch === '"') inStr = true;
    else if (ch === '{') depth += 1;
    else if (ch === '}') {
      depth -= 1;
      if (depth === 0) return raw.slice(start, i + 1);
    }
  }
  return '';
}

export function parseInsightJson(text) {
  const candidate = findJsonObject(text);
  if (!candidate) return null;
  const attempts = [
    candidate,
    candidate.replace(/,\s*([}\]])/g, '$1'),
    candidate.replace(/[“”]/g, '"').replace(/[‘’]/g, "'").replace(/：/g, ':').replace(/，/g, ','),
  ];
  for (const attempt of attempts) {
    try {
      const parsed = JSON.parse(attempt);
      if (parsed && typeof parsed === 'object') return parsed;
    } catch (e) { /* 继续尝试 */ }
  }
  return null;
}

function textInEvidence(value, evidence) {
  const needle = String(value || '').trim();
  if (!needle) return false;
  const hay = `${evidence.title}\n${evidence.text}`.replace(/\s+/g, '');
  const target = needle.replace(/\s+/g, '');
  return hay.includes(target) || hay.includes(target.slice(0, Math.min(18, target.length)));
}

function normalizeSignal(raw, evidenceById) {
  if (!raw || typeof raw !== 'object') return null;
  const evidence = evidenceById.get(Number(raw.evidenceId));
  if (!evidence) return null;
  const headline = cleanText(raw.headline, 120);
  const summary = cleanText(raw.summary, 500);
  if (!headline || !summary) return null;
  const actions = ['买入', '加仓', '减仓', '卖出', '持有', '关注', '评论', '期权操作', '未知'];
  let action = actions.includes(String(raw.action || '')) ? String(raw.action) : '未知';
  if (action === '未知') {
    const contextText = `${headline}\n${summary}`;
    if (/买入|加仓/.test(contextText)) action = '买入';
    else if (/减仓|卖出/.test(contextText)) action = '卖出';
    else if (/put|call|期权/i.test(contextText)) action = '期权操作';
  }
  const companies = Array.isArray(raw.companies) ? raw.companies.map((x) => cleanText(x, 40)).filter((x) => x && textInEvidence(x, evidence)).slice(0, 5) : [];
  const tickers = Array.isArray(raw.tickers) ? raw.tickers.map((x) => cleanText(x, 24)).filter((x) => x && textInEvidence(x, evidence)).slice(0, 5) : [];
  const quote = raw.quote && textInEvidence(raw.quote, evidence) ? cleanText(raw.quote, 240) : '';
  let opportunity = null;
  if (raw.opportunity && typeof raw.opportunity === 'object') {
    const thesis = cleanText(raw.opportunity.thesis, 500);
    if (thesis) {
      const risks = Array.isArray(raw.opportunity.risks)
        ? raw.opportunity.risks.map((x) => cleanText(x, 180)).filter(Boolean).slice(0, 3)
        : [];
      const horizon = ['短期', '中期', '长期', '未知'].includes(String(raw.opportunity.horizon)) ? String(raw.opportunity.horizon) : '未知';
      const confidence = ['高', '中', '低'].includes(String(raw.opportunity.confidence)) ? String(raw.opportunity.confidence) : '低';
      opportunity = {
        thesis,
        catalyst: cleanText(raw.opportunity.catalyst, 260),
        risks,
        horizon,
        confidence,
      };
    }
  }
  return {
    evidenceId: evidence.id,
    headline,
    action,
    companies,
    tickers,
    summary,
    quote,
    opportunity,
    evidenceLevel: evidence.evidenceLevel,
    sourceType: evidence.sourceType,
    sourceTitle: evidence.title,
    sourceUrl: evidence.url,
    publishedAt: evidence.publishedAt,
    date: evidence.date,
  };
}

export async function analyzeMasterSignals(account, posts = [], options = {}) {
  const byQuality = [...posts].sort((a, b) => sourceRank(b.evidenceLevel) - sourceRank(a.evidenceLevel) || (b.rerankScore || 0) - (a.rerankScore || 0));
  const byFreshness = [...posts].sort((a, b) => (b.publishedAt || 0) - (a.publishedAt || 0));
  const selected = dedupePosts([...byQuality.slice(0, 4), ...byFreshness.slice(0, 4)]).slice(0, MAX_EVIDENCE);
  const evidence = selected.map((post, index) => ({
    id: index + 1,
    date: post.date || (post.publishedAt ? new Date(post.publishedAt).toISOString() : ''),
    title: post.title,
    siteName: post.siteName,
    sourceType: post.sourceType,
    evidenceLevel: post.evidenceLevel,
    text: post.text.slice(0, 1800),
    url: post.url,
    publishedAt: post.publishedAt,
  }));
  if (!evidence.length) return { ok: true, summary: '', signals: [], generatedAt: Date.now() };
  const key = `radar:insight:${account.id}:${evidence.map((e) => `${e.id}:${canonicalKey(e.url)}`).join('|').slice(0, 900)}`;
  if (options.refresh) cache.delete(key);
  return cached(key, INSIGHT_TTL, async () => {
    const cfg = options.aiConfig || resolveAiConfig();
    if (!cfg.apiKey) return { ok: false, error: '未配置 AI Key，暂不能提炼机会', summary: '', signals: [], generatedAt: Date.now() };
    const messages = [
      {
        role: 'system',
        content: '你是严谨的中文投资研究助理。你只根据用户提供的公开资料提取“投资大师最新动态”和可验证的投资线索。禁止补造事实、持仓、交易、目标价或收益承诺。',
      },
      {
        role: 'user',
        content: [
          `今天是 ${new Date().toISOString().slice(0, 10)}。跟踪对象：${account.name}。`,
          '请阅读下列 evidence（每条都有 id、来源类型、证据等级和正文）。只输出一个 JSON 对象，不要 Markdown。',
          '硬性规则：',
          '1) 只能使用 evidence 中的信息；没有证据就返回空 signals，不要猜。',
          '2) evidence 的 sourceType=media 时，只能写成“据媒体报道/转述”，不能写成大师原话。',
          '3) quote 只有原文明确出现时才填写；否则填空字符串。',
          '4) 不得把媒体观点当成大师的真实持仓或交易；不确定就用“关注/评论/未知”。',
          '5) 每家公司/代码必须能在对应 evidence 正文中找到，否则不要写。',
          '6) opportunity 必须和 evidence 中的具体公司或主题直接相关；没有具体标的就填 null。',
          '7) 最多 3 条 signals，按对投资决策的重要性排序；每条 summary 不超过 60 字，opportunity 只写最关键的 3 个短字段。',
          '输出结构：',
          '{"summary":"近期最值得关注的1-3件事","signals":[{"evidenceId":1,"headline":"不超过40字","action":"买入|加仓|减仓|卖出|持有|关注|评论|期权操作|未知","companies":["公司名"],"tickers":["代码"],"summary":"事实摘要","quote":"可选原话","opportunity":{"thesis":"机会逻辑","catalyst":"催化剂","risks":["风险"],"horizon":"短期|中期|长期|未知","confidence":"高|中|低"}}]}',
          `evidence=${JSON.stringify(evidence.map(({ id, date, title, siteName, sourceType, evidenceLevel, text }) => ({ id, date, title, siteName, sourceType, evidenceLevel, text })))}`,
        ].join('\n'),
      },
    ];
    try {
      const responseFormat = /api\.deepseek\.com/i.test(String(cfg.baseUrl)) ? { response_format: { type: 'json_object' } } : {};
      const text = await callChatCompletion(cfg, messages, 2600, responseFormat);
      const parsed = parseInsightJson(text);
      const fallbackSummary = posts.slice(0, 3).map((post) => post.title).filter(Boolean).join('；');
      if (!parsed) {
        return {
          ok: false,
          error: 'AI 返回的 JSON 无法解析，请稍后重试',
          summary: fallbackSummary,
          signals: [],
          model: cfg.model,
          generatedAt: Date.now(),
        };
      }
      const evidenceById = new Map(evidence.map((e) => [e.id, e]));
      const signals = (Array.isArray(parsed.signals) ? parsed.signals : [])
        .map((signal) => normalizeSignal(signal, evidenceById))
        .filter(Boolean)
        .slice(0, 3);
      return {
        ok: true,
        summary: cleanText(parsed.summary, 500) || fallbackSummary,
        signals,
        model: cfg.model,
        generatedAt: Date.now(),
      };
    } catch (e) {
      return {
        ok: false,
        error: String(e?.message || e).slice(0, 220),
        summary: '',
        signals: [],
        generatedAt: Date.now(),
      };
    }
  });
}

export { searchConfig };

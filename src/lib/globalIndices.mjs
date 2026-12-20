// 全球主要指数涨幅对比计算层
//
// 口径：
//  - 每个指数以“开始日期当日或之前最近一个交易日”的收盘价为基准；
//  - 区间涨跌幅 = 截止日收盘 / 基准日收盘 - 1；
//  - 图表起点统一归一为 0%，跨市场交易日按自然日合并并对休市市场沿用最近收盘；
//  - 仅比较价格指数，不含现金分红，涨跌幅为各市场本币口径。

export const DEFAULT_GLOBAL_RANGE = 'ytd';
export const MAX_CHART_POINTS = 220;

export const GLOBAL_INDEX_RANGES = [
  { id: 'ytd', label: '今年来', ytd: true },
  { id: '6m', label: '近6个月', months: 6 },
  { id: '1y', label: '近1年', months: 12 },
  { id: '3y', label: '近3年', months: 36 },
  { id: '5y', label: '近5年', months: 60 },
  { id: 'custom', label: '自定义' },
];

export const GLOBAL_INDICES = [
  { id: 'sse', name: '上证指数', shortName: '上证', region: '中国', secid: '1.000001', tencentSymbol: 'sh000001', color: '#d94b4b' },
  { id: 'szse', name: '深证成指', shortName: '深证', region: '中国', secid: '0.399001', tencentSymbol: 'sz399001', color: '#e07a38' },
  { id: 'hsi', name: '恒生指数', shortName: '恒生', region: '中国香港', secid: '100.HSI', tencentSymbol: 'hkHSI', color: '#3d8f6d' },
  { id: 'nasdaq', name: '纳斯达克', shortName: '纳指', region: '美国', secid: '100.NDX', tencentSymbol: 'us.IXIC', color: '#2f7bd8' },
  { id: 'sp500', name: '标普500', shortName: '标普', region: '美国', secid: '100.SPX', tencentSymbol: 'us.INX', color: '#6b5bd6' },
  { id: 'dow', name: '道琼斯', shortName: '道指', region: '美国', secid: '100.DJIA', tencentSymbol: 'us.DJI', color: '#9c4db8' },
  { id: 'nikkei', name: '日经225', shortName: '日经', region: '日本', secid: '100.N225', color: '#c94c8a' },
  { id: 'dax', name: '德国DAX', shortName: 'DAX', region: '德国', secid: '100.GDAXI', tencentSymbol: 'ftDAX30', color: '#7a6a4f' },
  { id: 'ftse', name: '英国富时100', shortName: '富时', region: '英国', secid: '100.FTSE', tencentSymbol: 'ukUKX', color: '#1f8996' },
  { id: 'cac', name: '法国CAC40', shortName: 'CAC', region: '法国', secid: '100.FCHI', color: '#516a7d' },
  { id: 'kospi', name: '韩国KOSPI', shortName: 'KOSPI', region: '韩国', secid: '100.KS11', color: '#8b6b3f' },
];

const EASTMONEY_KLINE = 'https://push2his.eastmoney.com/api/qt/stock/kline/get';
const TENCENT_KLINE_FALLBACKS = [
  'https://proxy.finance.qq.com/ifzqgtimg/appstock/app/newfqkline/get',
  'https://web.ifzq.gtimg.cn/appstock/app/kline/kline',
];
const UA = 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36';
const HISTORY_CACHE = new Map();
const HISTORY_CACHE_TTL = 10 * 60 * 1000;

const positive = (value) => {
  const n = Number(value);
  return Number.isFinite(n) && n > 0 ? n : null;
};

const round = (value, digits = 2) => {
  if (value == null || !Number.isFinite(Number(value))) return null;
  const p = 10 ** digits;
  const result = Math.round(Number(value) * p) / p;
  return Object.is(result, -0) ? 0 : result;
};

function shanghaiParts(date = new Date()) {
  const shifted = new Date(date.getTime() + 8 * 60 * 60 * 1000);
  return {
    year: shifted.getUTCFullYear(),
    month: shifted.getUTCMonth(),
    day: shifted.getUTCDate(),
  };
}

export function shanghaiDateString(date = new Date()) {
  const { year, month, day } = shanghaiParts(date);
  return `${year}-${String(month + 1).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
}

function subtractDays(dateString, days) {
  const [year, month, day] = String(dateString).split('-').map(Number);
  const target = new Date(Date.UTC(year, month - 1, day));
  target.setUTCDate(target.getUTCDate() - Math.max(0, Number(days) || 0));
  return `${target.getUTCFullYear()}-${String(target.getUTCMonth() + 1).padStart(2, '0')}-${String(target.getUTCDate()).padStart(2, '0')}`;
}

function subtractMonths(dateString, months) {
  const [year, month, day] = String(dateString).split('-').map(Number);
  const target = new Date(Date.UTC(year, month - 1 - months, 1));
  const daysInTarget = new Date(Date.UTC(target.getUTCFullYear(), target.getUTCMonth() + 1, 0)).getUTCDate();
  target.setUTCDate(Math.min(day, daysInTarget));
  return `${target.getUTCFullYear()}-${String(target.getUTCMonth() + 1).padStart(2, '0')}-${String(target.getUTCDate()).padStart(2, '0')}`;
}

export function resolveGlobalRange({ range = DEFAULT_GLOBAL_RANGE, startDate = '', endDate = '', now = new Date() } = {}) {
  const option = GLOBAL_INDEX_RANGES.find((item) => item.id === range) || GLOBAL_INDEX_RANGES.find((item) => item.id === DEFAULT_GLOBAL_RANGE);
  const today = shanghaiDateString(now);
  let resolvedStart = '';
  let resolvedEnd = endDate || today;

  if (option.id === 'custom') {
    resolvedStart = String(startDate || '').trim();
    resolvedEnd = String(endDate || '').trim();
    if (!/^\d{4}-\d{2}-\d{2}$/.test(resolvedStart) || !/^\d{4}-\d{2}-\d{2}$/.test(resolvedEnd)) {
      throw new Error('自定义区间需要有效的开始和结束日期');
    }
    if (resolvedStart > resolvedEnd) throw new Error('开始日期不能晚于结束日期');
    if (resolvedEnd > today) throw new Error('结束日期不能晚于今天');
  } else if (option.ytd) {
    const { year } = shanghaiParts(now);
    resolvedStart = `${year}-01-01`;
  } else {
    resolvedEnd = endDate || today;
    resolvedStart = subtractMonths(resolvedEnd, option.months || 12);
  }

  return {
    id: option.id,
    label: option.label,
    startDate: resolvedStart,
    endDate: resolvedEnd,
  };
}

export function parseEastmoneyKline(payload) {
  const rows = payload?.data?.klines;
  if (!Array.isArray(rows)) return [];
  return rows.map((row) => {
    const parts = String(row || '').split(',');
    if (parts.length < 3) return null;
    const close = positive(parts[2]);
    if (!parts[0] || close == null) return null;
    return {
      date: parts[0],
      open: positive(parts[1]),
      close,
      high: positive(parts[3]),
      low: positive(parts[4]),
      volume: Number(parts[5]) || 0,
    };
  }).filter(Boolean);
}

export function parseTencentKline(payload, symbol) {
  const node = payload?.data?.[symbol];
  const rows = node?.day || node?.qfqday || [];
  return (Array.isArray(rows) ? rows : []).map((row) => {
    const close = positive(row?.[2]);
    if (!row?.[0] || close == null) return null;
    return {
      date: String(row[0]),
      open: positive(row[1]),
      close,
      high: positive(row[3]),
      low: positive(row[4]),
      volume: Number(row[5]) || 0,
    };
  }).filter(Boolean);
}

function normalizeBars(rows = []) {
  const byDate = new Map();
  for (const row of Array.isArray(rows) ? rows : []) {
    if (!row?.date || !(Number(row.close) > 0)) continue;
    byDate.set(String(row.date), {
      date: String(row.date),
      close: Number(row.close),
    });
  }
  return [...byDate.values()].sort((a, b) => a.date.localeCompare(b.date));
}

function filterBars(bars, startDate, endDate) {
  return bars.filter((bar) => (!startDate || bar.date >= startDate) && (!endDate || bar.date <= endDate));
}

function findBarAtOrBefore(bars, date) {
  let low = 0;
  let high = bars.length - 1;
  let answer = null;
  while (low <= high) {
    const middle = Math.floor((low + high) / 2);
    if (bars[middle].date <= date) {
      answer = bars[middle];
      low = middle + 1;
    } else {
      high = middle - 1;
    }
  }
  return answer;
}

function sampleIndexes(length, limit = MAX_CHART_POINTS) {
  if (length <= 0) return [];
  if (length <= limit) return Array.from({ length }, (_, index) => index);
  const indexes = [];
  for (let i = 0; i < limit; i += 1) {
    const index = Math.round((i * (length - 1)) / (limit - 1));
    if (!indexes.length || indexes[indexes.length - 1] !== index) indexes.push(index);
  }
  return indexes;
}

export function computeGlobalComparison({ resolved, histories = [] } = {}) {
  if (!resolved?.startDate || !resolved?.endDate) {
    throw new Error('指数对比需要有效的开始和结束日期');
  }

  const available = [];
  const unavailable = [];

  for (const history of histories) {
    const index = history?.index || {};
    const bars = normalizeBars(history?.bars || []);
    const baseBar = findBarAtOrBefore(bars, resolved.startDate);
    const endBar = findBarAtOrBefore(bars, resolved.endDate);
    if (!baseBar || !endBar) {
      unavailable.push({
        id: index.id || '',
        name: index.name || '未知指数',
        reason: history?.error || '基准日或截止日附近缺少行情',
      });
      continue;
    }
    const returnPct = round(((endBar.close / baseBar.close) - 1) * 100, 2);
    const points = [{ date: resolved.startDate, value: 0 }];
    for (const bar of bars) {
      if (bar.date <= resolved.startDate || bar.date > resolved.endDate) continue;
      points.push({
        date: bar.date,
        value: round(((bar.close / baseBar.close) - 1) * 100, 2),
      });
    }
    available.push({
      index,
      bars,
      source: history?.source || 'eastmoney',
      baseBar,
      endBar,
      returnPct,
      points,
    });
  }

  if (!available.length) {
    throw new Error('全球指数行情数据源暂时不可用');
  }

  const unionSet = new Set([resolved.startDate]);
  for (const item of available) {
    for (const bar of item.bars) {
      if (bar.date > resolved.startDate && bar.date <= resolved.endDate) unionSet.add(bar.date);
    }
  }
  const unionDates = [...unionSet].sort();
  const keep = sampleIndexes(unionDates.length);
  const chartDates = keep.map((index) => unionDates[index]);

  const ranked = [...available].sort((a, b) => b.returnPct - a.returnPct || String(a.index.id).localeCompare(String(b.index.id)));
  const rankById = new Map(ranked.map((item, index) => [item.index.id, index + 1]));

  const chartSeries = available.map((item) => {
    let pointer = -1;
    let latest = 0;
    const fullValues = unionDates.map((date) => {
      while (pointer + 1 < item.points.length && item.points[pointer + 1].date <= date) {
        pointer += 1;
        latest = item.points[pointer].value;
      }
      return round(latest, 2);
    });
    return {
      id: item.index.id,
      name: item.index.name,
      shortName: item.index.shortName || item.index.name,
      color: item.index.color,
      values: keep.map((index) => fullValues[index]),
    };
  });

  const indices = available.map((item) => ({
    id: item.index.id,
    name: item.index.name,
    shortName: item.index.shortName || item.index.name,
    region: item.index.region || '',
    color: item.index.color,
    returnPct: item.returnPct,
    rank: rankById.get(item.index.id) || 0,
    startClose: round(item.baseBar.close, 2),
    endClose: round(item.endBar.close, 2),
    baseDate: item.baseBar.date,
    endDate: item.endBar.date,
    source: item.source,
  })).sort((a, b) => a.rank - b.rank);

  const asOf = indices.reduce((latest, item) => (!latest || item.endDate > latest ? item.endDate : latest), '');
  const sourceLabels = [...new Set(available.map((item) => (item.source === 'tencent' ? '腾讯证券' : '东方财富')))];
  const tradingDays = unionDates.filter((date) => date > resolved.startDate).length;

  return {
    ok: true,
    schemaVersion: 1,
    range: {
      ...resolved,
      tradingDays,
      chartPoints: chartDates.length,
    },
    asOf,
    indices,
    unavailable,
    chart: {
      dates: chartDates,
      series: chartSeries,
    },
    dataQuality: {
      sources: sourceLabels,
      notes: [
        '区间涨幅 = 截止日收盘价 ÷ 基准日收盘价 - 1；基准日取开始日期当日或之前最近一个交易日。',
        '跨市场交易日按自然日合并，休市市场沿用最近收盘，因此走势图用于趋势比较；单指数收益按自身实际基准日与截止日收盘计算。',
        '各指数均为价格指数，不含现金分红；不同市场计价货币不同，涨跌幅为各市场本币口径。',
        '数据源优先东方财富全球指数日线；A 股、港股、美股、英国富时100与德国DAX在东财失败时自动降级腾讯证券。',
      ],
    },
  };
}

function cacheControl(maxAgeSeconds = 300) {
  return { 'Cache-Control': `public, max-age=0, s-maxage=${maxAgeSeconds}, stale-while-revalidate=60` };
}

async function fetchJson(url, timeoutMs = 10000) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const response = await fetch(url, {
      headers: {
        'User-Agent': UA,
        Accept: 'application/json, text/plain, */*',
        Referer: url.includes('qq.com') ? 'https://gu.qq.com/' : 'https://quote.eastmoney.com/',
      },
      signal: controller.signal,
      cache: 'no-store',
    });
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    return await response.json();
  } finally {
    clearTimeout(timer);
  }
}

async function mapLimit(items, limit, worker) {
  const results = new Array(items.length);
  let next = 0;
  async function run() {
    while (next < items.length) {
      const index = next;
      next += 1;
      results[index] = await worker(items[index], index);
    }
  }
  await Promise.all(Array.from({ length: Math.min(limit, items.length) }, run));
  return results;
}

export async function fetchGlobalIndexHistory(index, { startDate = '', endDate = '', force = false } = {}) {
  const cacheKey = `${index?.id}:${startDate}:${endDate}`;
  const cached = HISTORY_CACHE.get(cacheKey);
  if (!force && cached && Date.now() - cached.at < HISTORY_CACHE_TTL) return cached.value;

  let eastmoneyError = null;
  try {
    const params = new URLSearchParams({
      secid: index.secid,
      klt: '101',
      fqt: '1',
      lmt: '5000',
      end: String(endDate || '').replaceAll('-', '') || '20500101',
      fields1: 'f1,f2,f3,f4,f5,f6',
      fields2: 'f51,f52,f53,f54,f55,f56,f57,f58,f59,f60,f61',
    });
    if (startDate) params.set('beg', String(startDate).replaceAll('-', ''));
    const payload = await fetchJson(`${EASTMONEY_KLINE}?${params.toString()}`, 9000);
    const bars = filterBars(normalizeBars(parseEastmoneyKline(payload)), startDate, endDate);
    if (bars.length >= 2) {
      const value = { bars, source: 'eastmoney' };
      HISTORY_CACHE.set(cacheKey, { at: Date.now(), value });
      return value;
    }
    eastmoneyError = new Error('东方财富未返回有效历史行情');
  } catch (error) {
    eastmoneyError = error;
  }

  if (index?.tencentSymbol) {
    for (const endpoint of TENCENT_KLINE_FALLBACKS) {
      try {
        const payload = await fetchJson(`${endpoint}?param=${index.tencentSymbol},day,,,1300,qfq`, 10000);
        const bars = filterBars(normalizeBars(parseTencentKline(payload, index.tencentSymbol)), startDate, endDate);
        if (bars.length >= 2) {
          const value = { bars, source: 'tencent' };
          HISTORY_CACHE.set(cacheKey, { at: Date.now(), value });
          return value;
        }
      } catch (error) {
        eastmoneyError = error;
      }
    }
  }

  throw new Error(eastmoneyError?.message || '指数历史行情暂不可用');
}

export async function buildGlobalIndicesReport({
  range = DEFAULT_GLOBAL_RANGE,
  startDate = '',
  endDate = '',
  force = false,
  now = new Date(),
  fetchHistory = fetchGlobalIndexHistory,
} = {}) {
  const resolved = resolveGlobalRange({ range, startDate, endDate, now });
  const fetchStart = subtractDays(resolved.startDate, 21);

  const histories = await mapLimit(GLOBAL_INDICES, 6, async (index) => {
    try {
      const result = await fetchHistory(index, {
        startDate: fetchStart,
        endDate: resolved.endDate,
        force,
      });
      return {
        index,
        bars: Array.isArray(result) ? result : result?.bars || [],
        source: Array.isArray(result) ? 'eastmoney' : result?.source || 'eastmoney',
      };
    } catch (error) {
      return {
        index,
        bars: [],
        error: String(error?.message || '指数历史行情暂不可用'),
      };
    }
  });

  const report = computeGlobalComparison({ resolved, histories });
  return {
    ...report,
    updatedAt: new Date().toISOString(),
    meta: {
      maxChartPoints: MAX_CHART_POINTS,
      rangeOptions: GLOBAL_INDEX_RANGES,
    },
  };
}

export const __test__ = {
  round,
  subtractDays,
  subtractMonths,
  findBarAtOrBefore,
  normalizeBars,
  filterBars,
  sampleIndexes,
  cacheControl,
};

import test from 'node:test';
import assert from 'node:assert/strict';
import {
  GLOBAL_INDICES,
  MAX_CHART_POINTS,
  buildGlobalIndicesReport,
  computeGlobalComparison,
  fetchGlobalIndexHistory,
  parseEastmoneyKline,
  parseTencentKline,
  resolveGlobalRange,
} from '../src/lib/globalIndices.mjs';

test('全球指数区间支持今年来、近3年、近5年和自定义日期校验', () => {
  const now = new Date('2026-12-20T12:00:00+08:00');
  assert.deepEqual(resolveGlobalRange({ range: 'ytd', now }), {
    id: 'ytd', label: '今年来', startDate: '2026-01-01', endDate: '2026-12-20',
  });
  assert.equal(resolveGlobalRange({ range: '3y', now }).startDate, '2023-12-20');
  assert.equal(resolveGlobalRange({ range: '5y', now }).startDate, '2021-12-20');
  assert.throws(
    () => resolveGlobalRange({ range: 'custom', startDate: '2026-02-01', endDate: '2026-01-01', now }),
    /开始日期不能晚于结束日期/,
  );
  assert.throws(
    () => resolveGlobalRange({ range: 'custom', startDate: '2026-01-01', endDate: '2026-12-21', now }),
    /结束日期不能晚于今天/,
  );
});

test('区间收益使用开始日前最近交易日为基准，并按市场交易日前向填充', () => {
  const resolved = { id: 'ytd', label: '今年来', startDate: '2026-01-01', endDate: '2026-01-31' };
  const histories = [
    {
      index: { id: 'a', name: '指数A', shortName: 'A', region: '中国', color: '#f00' },
      source: 'eastmoney',
      bars: [
        { date: '2025-12-31', close: 100 },
        { date: '2026-01-02', close: 110 },
        { date: '2026-01-30', close: 130 },
      ],
    },
    {
      index: { id: 'b', name: '指数B', shortName: 'B', region: '美国', color: '#00f' },
      source: 'tencent',
      bars: [
        { date: '2025-12-31', close: 200 },
        { date: '2026-01-05', close: 180 },
        { date: '2026-01-30', close: 240 },
      ],
    },
    {
      index: { id: 'c', name: '无行情指数' },
      bars: [],
      error: '行情缺失',
    },
  ];

  const report = computeGlobalComparison({ resolved, histories });
  assert.equal(report.indices.length, 2);
  assert.equal(report.unavailable.length, 1);
  assert.equal(report.indices[0].id, 'a');
  assert.equal(report.indices[0].returnPct, 30);
  assert.equal(report.indices[0].baseDate, '2025-12-31');
  assert.equal(report.indices[0].rank, 1);
  assert.equal(report.indices[1].returnPct, 20);
  assert.deepEqual(report.chart.dates.slice(0, 3), ['2026-01-01', '2026-01-02', '2026-01-05']);
  assert.equal(report.chart.series[0].values[0], 0);
  assert.equal(report.chart.series[1].values[0], 0);
  assert.equal(report.chart.series[0].values.at(-1), 30);
  assert.equal(report.chart.series[1].values.at(-1), 20);
  assert.equal(report.chart.series[0].values[2], 10);
  assert.equal(report.chart.series[1].values[2], -10);
});

test('长区间走势会等距抽样并保留首尾日期', () => {
  const bars = [{ date: '2025-12-31', close: 100 }];
  let close = 100;
  const start = new Date(Date.UTC(2026, 0, 1));
  for (let i = 0; i < 320; i += 1) {
    const d = new Date(start.getTime() + i * 86400000);
    close += 0.2;
    bars.push({ date: d.toISOString().slice(0, 10), close });
  }
  const resolved = { id: '5y', label: '近5年', startDate: '2026-01-01', endDate: '2026-11-30' };
  const report = computeGlobalComparison({
    resolved,
    histories: [{ index: { id: 'long', name: '长周期', color: '#f00' }, bars }],
  });
  assert.equal(report.range.chartPoints, MAX_CHART_POINTS);
  assert.equal(report.chart.dates[0], '2026-01-01');
  assert.equal(report.chart.dates.at(-1), bars.at(-1).date);
});

test('报告构建对单指数失败降级，不阻断其他指数', async () => {
  const now = new Date('2026-12-20T12:00:00+08:00');
  const historiesByFetch = async (index) => {
    if (index.id === 'kospi') throw new Error('source down');
    return {
      source: index.tencentSymbol ? 'tencent' : 'eastmoney',
      bars: [
        { date: '2025-12-31', close: 100 },
        { date: '2026-12-18', close: index.id === 'nasdaq' ? 125 : 110 },
      ],
    };
  };
  const report = await buildGlobalIndicesReport({ range: 'ytd', now, fetchHistory: historiesByFetch });
  assert.equal(report.indices.length, GLOBAL_INDICES.length - 1);
  assert.deepEqual(report.unavailable.map((item) => item.id), ['kospi']);
  assert.equal(report.indices[0].id, 'nasdaq');
  assert.equal(report.indices[0].returnPct, 25);
  assert.ok(report.dataQuality.sources.includes('腾讯证券'));
  await assert.rejects(
    () => buildGlobalIndicesReport({ range: 'ytd', now, fetchHistory: async () => { throw new Error('all down'); } }),
    /全球指数行情数据源暂时不可用/,
  );
});

test('东财历史行情失败时，核心指数自动降级腾讯日线', async () => {
  const originalFetch = globalThis.fetch;
  const calls = [];
  globalThis.fetch = async (url) => {
    calls.push(String(url));
    if (String(url).includes('eastmoney.com')) throw new Error('eastmoney down');
    return new Response(JSON.stringify({
      data: {
        'us.IXIC': {
          day: [
            ['2025-12-31', '20000', '21000', '21100', '19900', '100'],
            ['2026-12-18', '24000', '25000', '25100', '23900', '100'],
          ],
        },
      },
    }), { status: 200, headers: { 'Content-Type': 'application/json' } });
  };
  try {
    const result = await fetchGlobalIndexHistory(
      { id: 'fallback-test', name: '纳斯达克', secid: '100.NDX', tencentSymbol: 'us.IXIC' },
      { startDate: '2025-12-01', endDate: '2026-12-20', force: true },
    );
    assert.equal(result.source, 'tencent');
    assert.equal(result.bars.length, 2);
    assert.ok(calls.some((url) => url.includes('eastmoney.com')));
    assert.ok(calls.some((url) => url.includes('proxy.finance.qq.com') || url.includes('gtimg.cn')));
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test('东财与腾讯指数日线解析保持日期、收盘价和无效行过滤', () => {
  const eastmoney = parseEastmoneyKline({
    data: { klines: ['2026-12-18,10595.32,10684.84,10712.59,10588.37,1600321488'] },
  });
  const tencent = parseTencentKline({
    data: { 'sh000001': { day: [['2026-12-18', '3625', '3619.74', '3641', '3603', '100']] } },
  }, 'sh000001');
  assert.equal(eastmoney[0].close, 10684.84);
  assert.equal(tencent[0].close, 3619.74);
  assert.equal(parseEastmoneyKline({ data: { klines: ['bad,row'] } }).length, 0);
});

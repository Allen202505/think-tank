import test from 'node:test';
import assert from 'node:assert/strict';
import { fishSnapshot, dewaterSnapshot, marketQuestion, sparkline } from '../src/lib/mobileMarket.mjs';

test('鱼池只取公开的最近交易日统计，零涨幅和零温度有效', () => {
  const day = { date: '2026-10-16', ret: 0, up: 0, down: 0 };
  const data = { short: { today: day }, temperature: { today: 0 }, levels: { private: true } };
  assert.deepEqual(fishSnapshot(data), { date: day.date, change: 0, up: 0, down: 0, score: 0 });
  assert.equal(fishSnapshot({ ...data, temperature: { today: 110 } }), null);
  assert.equal(fishSnapshot({ ...data, short: { today: { ...day, ret: null } } }), null);
});

test('上证脱水显示同除数点位及实际剔除项，缺失点位不补零', () => {
  const report = { asOf: '2026-10-16', official: { level: 3650 }, meta: { selectionLabels: ['银行', '石油'] },
    current: { dewater: { sameDivisorLevel: 3120 }, chart: { dewater: [3100, 3120] } } };
  assert.deepEqual(dewaterSnapshot(report), { date: report.asOf, point: 3120, official: 3650, removed: '银行、石油', line: '0.0,39.0 160.0,3.0' });
  assert.equal(dewaterSnapshot({ ...report, current: null }), null);
});

test('走势缺失时不绘制虚假曲线，平盘展示水平线', () => {
  assert.equal(sparkline([]), '');
  assert.equal(sparkline([1, null, 2]), '');
  assert.equal(sparkline([3, 3]), '0.0,21.0 160.0,21.0');
});

test('快捷问题只使用可见的行情，保留点差方向与零温度', () => {
  const index = { official: 3660.23, point: 2990.45, removed: '银行' };
  assert.equal(marketQuestion(index), '剔除银行，上证为何少669.78点？');
  assert.equal(marketQuestion({ ...index, official: 2500 }), '上证脱水后为2990.45点，怎么看？');
  assert.equal(marketQuestion(null, { score: 0 }), '鱼池温度0分，反映了什么？');
  assert.equal(marketQuestion(null, null), '');
});

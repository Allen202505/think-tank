import test from 'node:test';
import assert from 'node:assert/strict';
import { fishSnapshot, dewaterSnapshot, sparkline } from '../src/lib/mobileMarket.mjs';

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

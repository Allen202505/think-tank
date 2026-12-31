import test from 'node:test';
import assert from 'node:assert/strict';
import { CAMBRIAN_POOL_ID, filterVisiblePresetPools, normalizePoolFreezeCount, removeSymbolFromPool } from '../src/lib/stockPoolUi.mjs';

test('我的股票池可从池内移除单只股票且保留其他标的顺序', () => {
  const pool = { id: 'mine', name: '我的股票池', symbols: ['600519', '000858', '300750'] };
  const next = removeSymbolFromPool(pool, '000858');
  assert.deepEqual(next.symbols, ['600519', '300750']);
  assert.deepEqual(pool.symbols, ['600519', '000858', '300750']);
  assert.equal(removeSymbolFromPool(pool, '601318'), pool);
});

test('冻结列数量可配置并限制在 0-5 列', () => {
  assert.equal(normalizePoolFreezeCount('0'), 0);
  assert.equal(normalizePoolFreezeCount('3'), 3);
  assert.equal(normalizePoolFreezeCount(99), 5);
  assert.equal(normalizePoolFreezeCount(-2), 0);
  assert.equal(normalizePoolFreezeCount('bad'), 2);
});

test('寒武纪的鳄鱼预置池只对白名单可见，本地隐藏规则仍生效', () => {
  const pools = [
    { id: CAMBRIAN_POOL_ID, name: '寒武纪的鳄鱼' },
    { id: 'pool_buffett', name: '巴菲特' },
    { id: 'pool_linyuan', name: '林园' },
  ];
  assert.deepEqual(filterVisiblePresetPools(pools).map((p) => p.id), ['pool_buffett', 'pool_linyuan']);
  assert.deepEqual(
    filterVisiblePresetPools(pools, { canSeeCambrian: true }).map((p) => p.id),
    [CAMBRIAN_POOL_ID, 'pool_buffett', 'pool_linyuan'],
  );
  assert.deepEqual(
    filterVisiblePresetPools(pools, { canSeeCambrian: true, hiddenIds: ['pool_buffett'] }).map((p) => p.id),
    [CAMBRIAN_POOL_ID, 'pool_linyuan'],
  );
  assert.deepEqual(filterVisiblePresetPools([], { canSeeCambrian: true }), []);
});

import test from 'node:test';
import assert from 'node:assert/strict';
import { mobileCatalog, searchCatalog, shortcutsFor } from '../src/lib/mobileCatalog.mjs';
import { TOOLBOX_TAB_IDS } from '../src/lib/toolboxTabs.mjs';

const flags = { master_league: true, zen_short: true };
const full = mobileCatalog(k => k, false, flags);
const basic = mobileCatalog(k => k, false, {});
const safe = mobileCatalog(k => k, true, flags);

test('catalog exposes each authorized tool directly and hides restricted items before searching', () => {
  assert.deepEqual(full.filter(({id}) => TOOLBOX_TAB_IDS.includes(id)).map(x => x.id).sort(), [...TOOLBOX_TAB_IDS].sort());
  assert.ok(full.some(x => x.id === 'master-league'));
  for (const items of [basic, safe]) {
    assert.equal(items.some(x => ['toolbox','radar','zen','master-league'].includes(x.id)), false);
    assert.equal(searchCatalog(items, '缠论').length, 0);
  }
  assert.equal(safe.some(x => x.id === 'strategy-gallery'), false);
  assert.equal(safe.find(x => x.id === 'pools').name, 'tabsCompliancePools');
});

test('search uses names, tasks and case-insensitive space-separated terms', () => {
  for (const [query, id] of [['  pdf  财报 ', 'munger'], ['基本面','fundamental'], ['新闻','breakfast'], ['tabsNaval','naval']]) {
    assert.deepEqual(searchCatalog(basic, query).map(x => x.id), [id]);
  }
  assert.equal(searchCatalog(basic, '无此功能').length, 0);
  assert.deepEqual(searchCatalog(basic, ' '), basic);
});

test('saved IDs respect order, visibility, duplicates, empty choices and cap', () => {
  assert.deepEqual(shortcutsFor(safe, ['zen','ask','pools','deleted','pools','master-league','munger']), ['pools','munger']);
  assert.deepEqual(shortcutsFor(safe, []), []);
  assert.equal(shortcutsFor(safe, {}).length, 4);
});

test('adding 20 modules leaves shortcuts stable and the last module directly searchable', () => {
  const extra = Array.from({ length: 20 }, (_, i) => ({id: 'extra-' + i, name: '新工具' + i, group: '公司研究'}));
  const expanded = basic.concat(extra);
  assert.deepEqual(shortcutsFor(expanded), shortcutsFor(basic));
  assert.equal(shortcutsFor(expanded, expanded.map(item => item.id)).length, 4);
  assert.deepEqual(searchCatalog(expanded, '新工具19'), [extra[19]]);
});

test('公司深度调研只走常规目录及常用，合规模式不可用',()=>{
 const id='company-research';
 assert.deepEqual(searchCatalog(full,'深度调研').map(x=>x.id),[id]);
 assert.deepEqual(shortcutsFor(full,[id]),[id]);
 assert.ok(!safe.some(x=>x.id===id));
});

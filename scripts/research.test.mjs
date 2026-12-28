import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import sample from '../src/research/002408-20261228.json' with { type: 'json' };
import { library } from '../src/research/source.mjs';
import { checkDocument, checkCatalog, allowedUrl, keyOf } from '../src/research/schema.mjs';
import { legacy } from '../src/research/legacy.mjs';
import { isComplianceSafeToolboxTab } from '../src/lib/compliancePolicy.mjs';

const fail = async () => {
  throw Error('offline');
};
const id = keyOf(sample);
const copy = () => structuredClone(sample);
test('长文结构、七问、来源、附录与主题齐全，章节数量可变', () => {
  const d = copy();
  d.chapters.push({ ...d.chapters[0], id: 'another' });
  assert.equal(checkDocument(d, id).questions.length, 7);
  assert.equal(new Set(d.sources.map((x) => x.url + ' ' + x.locator)).size, d.sources.length);
});
test('不接收脚本、孤立引用、缺章、重复锚点、非法表格、版本错配', () => {
  for (const change of [
    (d) => (d.chapters[1].id = d.chapters[0].id),
    (d) => (d.questions[0].chapter = 'absent'),
    (d) => (d.metrics[0].refs = [999]),
    (d) => (d.sources[0].url = 'javascript:alert(1)'),
    (d) => (d.version = '20261101'),
    (d) => (d.chapters[0].blocks[0].text = '<script>'),
    (d) => d.chapters.pop(),
    (d) => d.chapters[0].blocks.find((b) => b.type === 'table').rows[0].pop(),
    (d) => d.chapters[0].blocks.find((b) => b.type === 'chart').values.push(5),
  ]) {
    const d = copy();
    change(d);
    assert.throws(() => checkDocument(d, id));
  }
  assert.throws(() => checkCatalog({ schemaVersion: 2, reports: [sample, sample] }));
  for (const v of [
    'http://static.cninfo.com.cn/a',
    'https://cninfo.com.cn.evil.com',
    'https://evil.com@szse.cn/a',
    'https://szse.cn:8080',
  ])
    assert.equal(allowedUrl(v), false);
});
test('功能箱单一入口，合规白名单保持关闭', () => {
  assert.equal(isComplianceSafeToolboxTab('company-research'), false);
  for (const file of ['FeatureHall', 'SidebarNav'])
    assert.doesNotMatch(
      readFileSync('src/components/' + file + '.js', 'utf8'),
      /company-research|公司深研|\/research\//,
    );
});
for (const code of ['002408', '601118', '000928'])
  test('双源断连仍提供原始底稿 ' + code, async () => {
    const { doc, previous } = await library(code + '-20261228', fail);
    assert.equal(doc.code, code);
    assert.equal(doc.questions.length, 7);
    assert.ok((previous || doc).tables.length);
    assert.ok(doc.sources.every((x) => allowedUrl(x.url)));
  });
const fresh = { ...sample, version: '20261229' };
const cat = JSON.stringify({ schemaVersion: 2, reports: [fresh, sample] });
test('主源失败后读取 GitHub 结构化目录且保留两版', async () => {
  const data = await library('', async (url) => {
    if (!url.startsWith('https://raw.githubusercontent.com/Allen202505/think-tank/research-feed/feed/'))
      throw Error();
    return url.endsWith('catalog.json') ? cat : JSON.stringify(fresh);
  });
  assert.equal(data.doc.version, '20261229');
  assert.equal(data.via, 'github');
  assert.equal(data.list.length, 2);
});
test('原站撤稿或版本不存在时不以副本、其他文章代替', async () => {
  assert.equal(
    (
      await library(id, async (url) =>
        url.includes('github') ? cat : JSON.stringify({ schemaVersion: 2, reports: [fresh] }),
      )
    ).status,
    404,
  );
  assert.equal((await library('../', fail)).status, 404);
  assert.equal((await library(keyOf(fresh), fail)).status, 503);
  assert.equal(
    (await library(keyOf(fresh), async (url) => (url.endsWith('catalog.json') ? cat : '{}'))).status,
    503,
  );
});
test('旧网页只提取纯文本和认可来源，镜像仍可读', async () => {
  const html =
    '<title>历史 · 测试 | 站</title><a href="/600000-20260101.html"><b>历史</b></a>版本 20260101<details><summary>一</summary><p>文本</p></details><a href="https://sse.com.cn/test">公告</a><a href="https://evil.net/">未知</a>';
  const data = await library('600000-20260101', async (url) => {
    if (!url.includes('github')) throw Error();
    return html;
  });
  assert.equal(data.via, 'github');
  assert.equal(data.doc.sources.length, 1);
  assert.equal(legacy(html, '600000-20260101').notes[0].answer, '文本');
});
test('收入桥、三季度毛利与现金复算', () => {
  const [sales, profit] = sample.appendices[0].blocks
    .filter((b) => b.type === 'table')
    .map((b) => b.rows.map((row) => row.slice(1).map((v) => Number(v.replaceAll(',', '')))));
  for (const col of [0, 1])
    assert.equal(
      sales
        .slice(0, 3)
        .reduce((a, r) => a + r[col], 0)
        .toFixed(2),
      sales[3][col].toFixed(2),
    );
  const delta = ([a, b]) => a - b;
  assert.equal(((100 * delta(sales[1])) / delta(sales[3])).toFixed(2) + '%', sample.metrics[0].value);
  const gross = delta(profit[0]) - delta(profit[1]);
  assert.equal(gross.toFixed(2), '291606931.80');
  assert.equal(((100 * gross) / delta(profit[0])).toFixed(2) + '%', sample.metrics[1].value);
  assert.equal((delta(profit[6]) / 1e8).toFixed(2), '1.07');
  assert.equal(((profit.slice(2, 6).reduce((a, b) => a + delta(b), 0) - gross) / 1e8).toFixed(2), '0.72');
});

test('历史吨毛利按化工收入、成本和销量复算', () => {
  const c = sample.chapters.find((x) => x.id === 'economics');
  const chart = c.blocks.find((b) => b.type === 'chart');
  const data = [
    [17499244038.09, 15804689364.67, 2997061],
    [16705330069.2, 15231887713.95, 2814946],
    [14694166957.39, 13998273241.19, 2882122],
  ];
  assert.deepEqual(
    chart.values,
    data.map(([r, c, v]) => Number(((r - c) / v).toFixed(2))),
  );
});

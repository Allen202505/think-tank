import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import sample from './fixtures/company-analysis-002408.json' with { type: 'json' };
import {
  checkCompanyAnalysis,
  isFreshAnalysis,
  analysisToSummary,
  COMPANY_ANALYSIS_SCHEMA_VERSION,
  ANALYSIS_STEP_BLUEPRINTS,
} from '../src/research/companyAnalysisSchema.mjs';
import { buildAnalysisSources, buildCompanyAnalysisMessages } from '../src/research/companyAnalysisPrompt.mjs';
import {
  getCachedCompanyAnalysis,
  putCachedCompanyAnalysis,
  listCachedCompanyAnalyses,
  removeCachedCompanyAnalysis,
} from '../src/research/companyAnalysisStore.mjs';

const copy = () => structuredClone(sample);

test('v3 生成样本通过十步结构、来源与图示校验', () => {
  const checked = checkCompanyAnalysis(copy());
  assert.equal(checked.steps.length, 10);
  assert.deepEqual(checked.steps.map((x) => x.id), ANALYSIS_STEP_BLUEPRINTS.map((x) => x.id));
  assert.ok(checked.steps.filter((x) => x.visual).length >= 7);
  assert.equal(checked.schemaVersion, COMPANY_ANALYSIS_SCHEMA_VERSION);
  assert.ok(checked.sources.every((x) => /^https:\/\//.test(x.url)));
});

test('v3 校验拒绝缺步骤、坏来源、坏图示与不足可视化', () => {
  for (const change of [
    (d) => d.steps.pop(),
    (d) => (d.steps[0].id = 'unknown'),
    (d) => (d.steps[0].refs = [999]),
    (d) => (d.metrics[0].refs = []),
    (d) => (d.sources[0].url = 'javascript:alert(1)'),
    (d) => (d.expiresAt = d.generatedAt),
    (d) => (d.steps[0].visual.type = 'pie'),
    (d) => (d.steps[0].details = [{ type: 'script', text: 'x' }]),
    (d) => (d.steps[0].conclusion = '<script>alert(1)</script>'),
    (d) => d.steps.slice(0, 4).forEach((s) => (s.visual = null)),
  ]) {
    const d = copy();
    change(d);
    assert.throws(() => checkCompanyAnalysis(d));
  }
});

test('v3 缓存有效期由 expiresAt 判断，不把过期值当新结果', () => {
  assert.equal(isFreshAnalysis(sample, Date.parse(sample.generatedAt) + 1000), true);
  assert.equal(isFreshAnalysis(sample, Date.parse(sample.expiresAt) + 1), false);
  assert.deepEqual(Object.keys(analysisToSummary(sample)).includes('conclusion'), true);
});

test('v3 来源清单有 4 个可点击入口，提示词带十步与引用约束', () => {
  const info = { symbol: '002408', name: '齐翔腾达', market: 'CN', secid: '0.002408' };
  const sources = buildAnalysisSources(info, { reportName: '2026三季报', reportDate: '2026-09-30' }, '2026-12-28');
  assert.deepEqual(sources.map((x) => x.id), [1, 2, 3, 4]);
  assert.ok(sources.every((x) => /^https:\/\//.test(x.url)));
  const messages = buildCompanyAnalysisMessages({
    info,
    snapshot: '营业总收入 240.3 亿元（同比 +31.94%）',
    latest: { reportName: '2026三季报', reportDate: '2026-09-30' },
    sources,
    asOf: '2026-12-28',
  });
  assert.ok(messages[1].content.includes('type'));
  assert.ok(messages[1].content.includes('outlook'));
  assert.ok(messages[1].content.includes('不能自行造 URL'));
  assert.ok(messages[1].content.includes('240.3 亿元'));
  assert.ok(messages[1].content.includes('[4] 巨潮资讯'));
});

test('v3 共享缓存按股票保存、列出、过期仍可回看并可移除', async () => {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'thinktank-company-research-'));
  const file = path.join(dir, 'cache.json');
  const a = copy();
  await putCachedCompanyAnalysis(a, file);
  assert.equal((await getCachedCompanyAnalysis('002408', file)).symbol, '002408');
  const list = await listCachedCompanyAnalyses(10, file);
  assert.equal(list.length, 1);
  assert.equal(list[0].name, '齐翔腾达');
  assert.equal(list[0].fresh, true);
  const expired = copy();
  expired.expiresAt = new Date(Date.parse(expired.generatedAt) - 1).toISOString();
  await putCachedCompanyAnalysis(expired, file);
  const expiredList = await listCachedCompanyAnalyses(10, file);
  assert.equal(expiredList[0].fresh, false);
  await removeCachedCompanyAnalysis('002408', file);
  assert.equal(await getCachedCompanyAnalysis('002408', file), null);
  await fs.rm(dir, { recursive: true, force: true });
});

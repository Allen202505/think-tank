// 公司深度调研 v3 的共享缓存。
// 生产环境使用容器内持久文件，跨请求/跨用户共享；同一只股票只保留最近一次结果。
// 若未来要跨容器共享，可把这份数据的读写替换为数据库表，调用方无需改。

import fs from 'node:fs/promises';
import path from 'node:path';
import { analysisToSummary, isFreshAnalysis } from './companyAnalysisSchema.mjs';

const STORE_VERSION = 1;
let queue = Promise.resolve();

export function analysisStoreFile() {
  return process.env.COMPANY_RESEARCH_CACHE_FILE || path.join(process.cwd(), '.data', 'company-research-cache.json');
}

async function readStore(file) {
  try {
    const value = JSON.parse(await fs.readFile(file, 'utf8'));
    if (!value || typeof value !== 'object' || !value.entries || typeof value.entries !== 'object') return { version: STORE_VERSION, entries: {} };
    return value;
  } catch {
    return { version: STORE_VERSION, entries: {} };
  }
}

async function writeStore(file, value) {
  await fs.mkdir(path.dirname(file), { recursive: true });
  const tmp = `${file}.${process.pid}.tmp`;
  await fs.writeFile(tmp, JSON.stringify(value, null, 2), 'utf8');
  await fs.rename(tmp, file);
}

export async function getCachedCompanyAnalysis(symbol, file = analysisStoreFile()) {
  if (!/^\d{6}$/.test(String(symbol || ''))) return null;
  const store = await readStore(file);
  const item = store.entries[String(symbol)];
  return item && typeof item === 'object' ? item : null;
}

export async function putCachedCompanyAnalysis(analysis, file = analysisStoreFile()) {
  if (!analysis?.symbol) throw Error('analysis symbol required');
  const run = queue.then(async () => {
    const store = await readStore(file);
    store.version = STORE_VERSION;
    store.entries[analysis.symbol] = analysis;
    // 最多保留 60 只股票，防止本地文件无限增长。
    const rows = Object.values(store.entries)
      .filter((x) => x && typeof x === 'object' && x.symbol)
      .sort((a, b) => String(b.generatedAt).localeCompare(String(a.generatedAt)));
    store.entries = Object.fromEntries(rows.slice(0, 60).map((x) => [x.symbol, x]));
    await writeStore(file, store);
    return analysis;
  });
  queue = run.catch(() => {});
  return run;
}

export async function listCachedCompanyAnalyses(limit = 24, file = analysisStoreFile()) {
  const store = await readStore(file);
  return Object.values(store.entries)
    .filter((x) => x && typeof x === 'object' && x.symbol)
    .sort((a, b) => String(b.generatedAt).localeCompare(String(a.generatedAt)))
    .slice(0, Math.max(1, Math.min(60, Number(limit) || 24)))
    .map((analysis) => ({
      ...analysisToSummary(analysis),
      fresh: isFreshAnalysis(analysis),
    }));
}

export async function removeCachedCompanyAnalysis(symbol, file = analysisStoreFile()) {
  return queue.then(async () => {
    const store = await readStore(file);
    delete store.entries[String(symbol)];
    await writeStore(file, store);
  });
}

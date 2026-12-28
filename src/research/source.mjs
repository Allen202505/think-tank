import archive from './archive.json' with { type: 'json' };
import sample from './002408-20261228.json' with { type: 'json' };
import { checkCatalog, checkDocument, keyOf, versionKey } from './schema.mjs';
import { legacy } from './legacy.mjs';

const origins = {
  site: 'https://dashi-research.woollyalbum256.chatgpt.site',
  github: 'https://raw.githubusercontent.com/Allen202505/think-tank/research-feed/feed',
};
const summary = ({ code, name, title, version }) => ({ code, name, title, version });
const entries = Object.values(archive).map(summary);
async function read(url) {
  const r = await fetch(url, {
    redirect: 'error',
    signal: AbortSignal.timeout(3200),
    next: { revalidate: 180 },
  });
  if (!r.ok) throw Error('unavailable');
  const body = await r.text();
  if (body.length > 1500000) throw Error('oversize');
  return body;
}
async function fromOrigin(via, read) {
  const base = origins[via];
  try {
    const list = checkCatalog(JSON.parse(await read(base + '/catalog.json')));
    return { list, via, structured: true };
  } catch {
    const html = await read(base + (via === 'site' ? '/' : '/index.html'));
    const list = Array.from(html.matchAll(/href="\/(\d{6})-(\d{8})\.html"><b>([^<>]+)<\/b>/g), (m) => ({
      code: m[1],
      version: m[2],
      name: m[3],
      title: m[3],
    }));
    if (!list.length) throw Error('catalogue');
    return { list, via, structured: false };
  }
}
export async function library(key, readFn = read) {
  if (key && !versionKey.test(key)) return { status: 404 };
  const results = await Promise.allSettled(Object.keys(origins).map((v) => fromOrigin(v, readFn)));
  const feeds = results
    .filter((r) => r.status === 'fulfilled')
    .map((r) => r.value)
    .sort((a, b) => Number(b.structured) - Number(a.structured));
  const records = new Map();
  // The first valid catalogue is authoritative. A stale mirror must not revive a withdrawal.
  if (feeds.length) for (const entry of feeds[0].list) records.set(keyOf(entry), entry);
  if (!feeds.length) for (const e of entries) records.set(keyOf(e), e);
  for (const e of entries)
    if (
      records.has(keyOf(e)) &&
      !feeds.some((f) => f.structured && f.list.some((x) => keyOf(x) === keyOf(e)))
    )
      records.set(keyOf(e), e);
  if (records.has(keyOf(sample))) records.set(keyOf(sample), summary(sample));
  const list = [...records.values()].sort(
    (a, b) =>
      b.version.localeCompare(a.version) || Number(b.code === sample.code) - Number(a.code === sample.code),
  );
  const id = key || keyOf(list[0]);
  if (!records.has(id)) return { status: feeds.length ? 404 : 503 };
  const result = (doc, via) => ({
    status: 200,
    list,
    doc,
    via,
    previous: !doc.legacy ? archive[id] : undefined,
  });
  if (id === keyOf(sample)) return result(checkDocument(sample, id), 'edition');
  for (const feed of feeds) {
    if (!feed.list.some((e) => keyOf(e) === id)) continue;
    try {
      const base = origins[feed.via];
      if (feed.structured) {
        const d = checkDocument(JSON.parse(await readFn(base + '/' + id + '.json')), id);
        if (d.name !== records.get(id).name || d.title !== records.get(id).title) throw Error('metadata');
        return result(d, feed.via);
      }
      if (feeds[0].structured && !archive[id]) continue;
      const html = await readFn(base + '/' + id + (feed.via === 'github' ? '.html' : ''));
      const doc = legacy(html, id);
      if (doc.name !== records.get(id).name) throw Error('name');
      if (archive[id] && doc.title === archive[id].title && doc.thesis === archive[id].thesis)
        return result({ ...doc, tables: archive[id].tables, formula: archive[id].formula }, feed.via);
      return result(doc, feed.via);
    } catch {
      /* try the other published copy */
    }
  }
  return archive[id] ? result(archive[id], 'archive') : { status: 503 };
}

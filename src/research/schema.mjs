export const requiredTopics = [
  'business',
  'industry',
  'position',
  'economics',
  'chain',
  'advantage',
  'drivers',
  'accounts',
  'value',
  'outlook',
];
export const versionKey = /^\d{6}-\d{8}$/;
export const keyOf = (d) => d.code + '-' + d.version;
const text = (v) => typeof v === 'string' && !!v.trim() && !/[<>\x00-\x08]/.test(v);
const list = (xs, fn) => Array.isArray(xs) && xs.length > 0 && xs.every(fn);
const date = (v) =>
  /^\d{4}-\d\d-\d\d$/.test(v) && Number.isFinite(Date.parse(v)) && new Date(v).toISOString().startsWith(v);
function requireValid(ok, field) {
  if (!ok) throw Error('Invalid research ' + field);
}
export function allowedUrl(value) {
  try {
    const u = new URL(value);
    return (
      text(value) &&
      u.protocol === 'https:' &&
      !u.username &&
      !u.password &&
      !u.port &&
      /(^|\.)(cninfo\.com\.cn|szse\.cn|sse\.com\.cn|bse\.cn|sina\.com\.cn|stats\.gov\.cn|gov\.cn|cnstock\.com|hkexnews\.hk|csrc\.gov\.cn)$/.test(
        u.hostname,
      )
    );
  } catch {
    return false;
  }
}
export function checkCatalog(x) {
  requireValid(
    x?.schemaVersion === 2 &&
      list(
        x.reports,
        (d) =>
          text(d.code) &&
          text(d.version) &&
          date(d.version.replace(/^(....)(..)(..)$/, '$1-$2-$3')) &&
          versionKey.test(keyOf(d)) &&
          text(d.name) &&
          text(d.title),
      ) &&
      new Set(x.reports.map(keyOf)).size === x.reports.length,
    'catalog',
  );
  return x.reports.map(({ name, title, code, version }) => ({ name, title, code, version }));
}
export function checkDocument(d, key) {
  requireValid(
    d?.schemaVersion === 2 &&
      keyOf(d) === key &&
      versionKey.test(key) &&
      d.ai === true &&
      ['name', 'title', 'period', 'sector', 'thesis', 'disclaimer', 'code', 'version'].every((k) =>
        text(d[k]),
      ) &&
      date(d.asOf) &&
      date(d.version.replace(/^(....)(..)(..)$/, '$1-$2-$3')) &&
      text(d.generatedAt) &&
      Number.isFinite(Date.parse(d.generatedAt)),
    'metadata',
  );
  requireValid(
    list(
      d.sources,
      (s) =>
        Number.isInteger(s.id) &&
        s.id > 0 &&
        allowedUrl(s.url) &&
        date(s.date) &&
        text(s.title) &&
        text(s.locator),
    ),
    'sources',
  );
  const refs = new Set(d.sources.map((s) => s.id));
  requireValid(refs.size === d.sources.length, 'duplicate source');
  const cited = (x) => list(x.refs, (n) => refs.has(n));
  requireValid(
    list(d.metrics, (x) => text(x.label) && text(x.value) && cited(x)),
    'metrics',
  );
  for (const k of ['risks', 'falsifiers', 'nextChecks']) requireValid(list(d[k], text), k);
  const types = {
    paragraph: (b) => text(b.text),
    heading: (b) => text(b.text),
    callout: (b) => text(b.text),
    source: (b) => text(b.text),
    list: (b) => list(b.items, text),
    table: (b) =>
      list(b.columns, text) &&
      list(b.rows, (r) => list(r, (v) => text(v) || Number.isFinite(v)) && r.length === b.columns.length),
    chart: (b) =>
      list(b.labels, text) &&
      list(b.values, Number.isFinite) &&
      b.labels.length === b.values.length &&
      text(b.unit),
  };
  const ids = new Set();
  for (const sections of [d.chapters, d.appendices]) {
    requireValid(
      list(sections, (c) => {
        if (
          !text(c.id) ||
          !/^([a-z][a-z0-9-]*)$/.test(c.id) ||
          ids.has(c.id) ||
          /^(sources|checks|ref-|note-)/.test(c.id)
        )
          return false;
        ids.add(c.id);
        return (
          text(c.title) &&
          ['第一档', '第二档', '第三档'].includes(c.grade) &&
          list(
            c.blocks,
            (b) =>
              text(b.type) &&
              (!('text' in b) || text(b.text)) &&
              Object.hasOwn(types, b.type) &&
              types[b.type](b) &&
              cited(b),
          )
        );
      }),
      'sections',
    );
  }
  requireValid(
    d.questions?.length === 7 &&
      list(
        d.questions,
        (q) => text(q.question) && text(q.answer) && cited(q) && d.chapters.some((c) => c.id === q.chapter),
      ),
    'questions',
  );
  const coverage = new Set(d.chapters.flatMap((c) => c.topics || []));
  for (const k of requiredTopics) requireValid(coverage.has(k), 'missing ' + k);
  requireValid(
    d.chapters.every((c) => Array.isArray(c.topics) && c.topics.every(text)),
    'topics',
  );
  requireValid(
    d.chapters.some((c) => c.blocks.some((b) => b.type === 'table')),
    'evidence table',
  );
  return d;
}

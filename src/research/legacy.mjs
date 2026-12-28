// Read only plain text cells and vetted source URLs. Never serve legacy markup.
import { allowedUrl } from './schema.mjs';
const plain = (s) =>
  (s || '')
    .replace(/<[^>]*>/g, ' ')
    .replaceAll('&amp;', '&')
    .replace(/\s+/g, ' ')
    .trim();
export function legacy(html, key) {
  const [code, version] = key.split('-');
  const [name, title] = plain(html.match(/<title>(.*?) \|/s)?.[1]).split(' · ');
  const sections = Array.from(html.matchAll(/<summary>(.*?)<\/summary>(.*?)<\/details>/gs), (m) => ({
    question: plain(m[1]),
    answer: plain(m[2]),
  }));
  const sources = Array.from(html.matchAll(/href="(https:[^"]+)"[^>]*>(.*?)<\/a>/gs), (m) => ({
    url: m[1].replaceAll('&amp;', '&'),
    title: plain(m[2]),
  }))
    .filter((x) => allowedUrl(x.url))
    .map((x, i) => ({ ...x, id: i + 1 }));
  if (
    !name ||
    !title ||
    !sections.length ||
    !sources.length ||
    !html.includes('版本 ' + version) ||
    !html.includes(code + '-' + version)
  )
    throw Error('legacy');
  const tables = Array.from(html.matchAll(/<table[^>]*>(.*?)<\/table>/gs), (m) => {
    const [columns, ...rows] = Array.from(m[1].matchAll(/<tr>(.*?)<\/tr>/gs), (r) =>
      Array.from(r[1].matchAll(/<t[dh][^>]*>(.*?)<\/t[dh]>/gs), (v) => plain(v[1])),
    );
    return { type: 'table', columns, rows };
  }).filter((t) => t.columns?.length);
  const [_, value, label] = html.match(/class="key"><strong>(.*?)<\/strong>(.*?)<\/div>/s) || [];
  return {
    name,
    title,
    code,
    version,
    legacy: true,
    period: plain(html.match(/<h1>.*?<\/h1><small>(.*?)　/s)?.[1]),
    thesis: plain(html.match(/<section>.*?<p>(.*?)<\/p>/s)?.[1]),
    metrics: [{ label: plain(label), value: plain(value) }],
    questions: sections.slice(3),
    notes: sections.slice(0, 3),
    tables,
    sources,
    disclaimer: plain(html.match(/<footer>(.*?)<\/footer>/s)?.[1]),
  };
}

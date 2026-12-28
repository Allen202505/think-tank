'use client';
import { useEffect, useState, useRef } from 'react';
import ModuleHero from './ModuleHero';
import { keyOf } from '../research/schema.mjs';
import s from './CompanyResearch.module.css';

const base = '/?tab=toolbox&tool=company-research';
const link = (id, full = false, anchor = '') =>
  base + '&report=' + id + (full ? '&view=full' : '') + (anchor ? '#' + anchor : '');
const legacyMap = [
  'mix',
  'checks',
  'sources',
  'economics',
  'chain',
  'industry',
  'advantage',
  'drivers',
  'accounts',
  'value',
];
const readLocation = () => {
  const params = new URLSearchParams(location.search);
  return {
    id: params.get('report') || '',
    full: params.get('view') === 'full',
    anchor: location.hash.slice(1),
  };
};
function Block({ b }) {
  if (b.type === 'heading') return <h4>{b.text}</h4>;
  if (b.type === 'list')
    return (
      <ul>
        {b.items.map((v, i) => (
          <li key={i}>{v}</li>
        ))}
      </ul>
    );
  if (b.type === 'table')
    return (
      <div className={s.table} tabIndex={0}>
        <table>
          <thead>
            <tr>
              {b.columns.map((v, i) => (
                <th key={i}>{v}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {b.rows.map((r, i) => (
              <tr key={i}>
                {r.map((v, j) => (
                  <td key={j}>{v}</td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    );
  if (b.type === 'chart') {
    const max = Math.max(1, ...b.values.map(Math.abs));
    return (
      <figure className={s.chart}>
        <figcaption>
          {b.text} · {b.unit}
        </figcaption>
        {b.labels.map((v, i) => (
          <div key={i}>
            <span>{v}</span>
            <i>
              <b style={{ width: (Math.abs(b.values[i]) * 100) / max + '%' }} />
            </i>
            <strong>{b.values[i]}</strong>
          </div>
        ))}
      </figure>
    );
  }
  return <p className={b.type === 'callout' ? s.callout : ''}>{b.text}</p>;
}
export default function CompanyResearch() {
  const [route, setRoute] = useState({ id: '', full: false, anchor: '' });
  const [result, setResult] = useState(null);
  const [query, setQuery] = useState('');
  const [fold, setFold] = useState([]);
  const [active, setActive] = useState('');
  const [progress, setProgress] = useState(0);
  const [menu, setMenu] = useState(false);
  const [message, setMessage] = useState('');
  const [other, setOther] = useState(null);
  const [ready, setReady] = useState(false);
  const comparison = useRef(0);
  const article = useRef(null);
  useEffect(() => {
    function sync() {
      setRoute(readLocation());
      setMenu(false);
      setFold([]);
      comparison.current++;
      setOther(null);
    }
    sync();
    setReady(true);
    window.addEventListener('popstate', sync);
    return () => window.removeEventListener('popstate', sync);
  }, []);
  useEffect(() => {
    if (!ready || (route.id && result?.doc && keyOf(result.doc) === route.id)) return;
    const controller = new AbortController();
    setResult(null);
    fetch('/api/company-research?report=' + encodeURIComponent(route.id), { signal: controller.signal })
      .then(async (r) => {
        if (!r.ok) throw Error(r.status === 404 ? '未收录这个版本' : '暂时无法读取此版本');
        return r.json();
      })
      .then((data) => {
        if (!controller.signal.aborted) setResult(data);
      })
      .catch((e) => {
        if (!controller.signal.aborted) setResult({ error: e.message });
      });
    return () => controller.abort();
  }, [ready, route.id]);
  const doc = result?.doc;
  const full = !!doc && !doc.legacy && (route.full || !!route.anchor);
  const id = doc && keyOf(doc);
  const anchor =
    full && /^note-\d+$/.test(route.anchor) ? legacyMap[Number(route.anchor.slice(5))] : route.anchor;
  useEffect(() => {
    if (!doc) return;
    const frame = requestAnimationFrame(() => {
      if (anchor) document.getElementById('cr-' + anchor)?.scrollIntoView({ block: 'start' });
      else if (route.full) window.scrollTo(0, 0);
    });
    return () => cancelAnimationFrame(frame);
  }, [doc, route]);
  useEffect(() => {
    if (!full) return;
    function track() {
      const el = article.current;
      if (!el) return;
      const top = el.getBoundingClientRect().top;
      const pct = Math.round(
        Math.max(0, Math.min(1, (128 - top) / Math.max(1, el.offsetHeight - innerHeight + 128))) * 100,
      );
      setProgress(pct);
      const items = Array.from(el.querySelectorAll('[data-section-id]'));
      const current =
        items.filter((n) => n.getBoundingClientRect().top <= (innerWidth <= 900 ? 217 : 155)).pop() ||
        items[0];
      if (current) setActive(current.dataset.sectionId);
    }
    track();
    window.addEventListener('scroll', track, true);
    window.addEventListener('resize', track);
    return () => {
      window.removeEventListener('scroll', track, true);
      window.removeEventListener('resize', track);
    };
  }, [full, doc, fold]);
  useEffect(() => {
    if (message === '链接已复制') {
      const t = setTimeout(() => setMessage(''), 2000);
      return () => clearTimeout(t);
    }
  }, [message]);
  function go(next, show = false, to = '') {
    history.pushState({ ...history.state, fromCatalog: false }, '', next ? link(next, show, to) : base);
    setMenu(false);
    setFold([]);
    setRoute(readLocation());
    setMessage('');
    if (next !== id) {
      comparison.current++;
      setOther(null);
      setQuery('');
    }
    if (!show && !to) window.scrollTo(0, 0);
  }
  if (!result)
    return (
      <div className={s.reader} role="status">
        正在读取研究目录…
      </div>
    );
  if (result.error)
    return (
      <div className={s.reader}>
        {result.error} ·{' '}
        <button onClick={() => (route.id ? go('') : location.reload())}>
          {route.id ? '返回目录' : '重新加载'}
        </button>
      </div>
    );
  const { list, via, previous } = result;
  const sections = full
    ? [
        ...doc.chapters,
        ...doc.appendices,
        { id: 'checks', title: '风险、反证与下一步' },
        { id: 'sources', title: '来源与原文定位' },
      ]
    : [];
  const versions = list.filter((x) => x.code === doc.code && keyOf(x) !== id);
  const filtered = list.filter((x) => (x.name + x.code + x.title).includes(query.trim()));
  const ai = doc.legacy ? '历史速览' : full ? '完整调研' : '七问速览';
  function jump(to) {
    go(id, !doc.legacy, to);
  }
  function refs(item) {
    return item.refs?.map((n) => (
      <button
        key={n}
        className={s.ref}
        title={doc.sources.find((x) => x.id === n)?.title}
        onClick={() => jump('ref-' + n)}
      >
        [{n}]
      </button>
    ));
  }
  async function copy(to = '', share = false) {
    const url = location.origin + link(id, full, to);
    if (share && navigator.share)
      try {
        await navigator.share({ title: doc.title, url });
        return;
      } catch (e) {
        if (e.name === 'AbortError') return;
      }
    try {
      await navigator.clipboard.writeText(url);
      setMessage('链接已复制');
    } catch {
      setMessage(url);
    }
  }
  function sources() {
    return doc.sources.map((x) => (
      <p key={x.id} id={'cr-ref-' + x.id}>
        <a href={x.url} target="_blank" rel="noopener noreferrer">
          [{x.id}] {x.title} ↗
        </a>
        <br />
        <small>
          {x.date} {x.locator}
        </small>
      </p>
    ));
  }
  return (
    <div className={s.reader}>
      <ModuleHero
        iconId="company-research"
        kicker="公司深度调研"
        title={doc.name + ' · ' + doc.code}
        description={[doc.sector, doc.period, '版本 ' + doc.version, 'AI 生成'].filter(Boolean).join('　/　')}
        actions={<button onClick={() => copy('', true)}>分享报告 ↗</button>}
      />
      <div className={s.controls}>
        <input
          type="search"
          aria-label="搜索公司或代码"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="搜索公司或代码"
          onKeyDown={(e) => {
            if (e.key === 'Enter' && !e.nativeEvent.isComposing && filtered.length) go(keyOf(filtered[0]));
          }}
        />
        <select
          aria-label="切换公司与版本"
          value={filtered.some((x) => keyOf(x) === id) ? id : ''}
          onChange={(e) => go(e.target.value)}
        >
          <option value="" disabled>
            {filtered.length ? '选择报告' : '暂无匹配报告'}
          </option>
          {filtered.map((x) => (
            <option key={keyOf(x)} value={keyOf(x)}>
              {x.name} · {x.version}
            </option>
          ))}
        </select>
        {query && filtered.length > 0 && <button onClick={() => go(keyOf(filtered[0]))}>打开首条</button>}
        <div className={s.switcher}>
          <button aria-pressed={!full} onClick={() => go(id)}>
            速览
          </button>
          {!doc.legacy && (
            <button aria-pressed={full} onClick={() => go(id, true)}>
              完整文档
            </button>
          )}
        </div>
      </div>
      {via === 'archive' && <p role="status">目录暂不可用，正在阅读本地存档。</p>}
      <div className={s.version}>
        {(versions.length > 0 || previous) && (
          <select
            aria-label="版本对照"
            value={other?.code ? keyOf(other) : ''}
            onChange={async (e) => {
              const value = e.target.value;
              const seq = ++comparison.current;
              if (value === id) {
                setOther(previous);
                return;
              }
              if (!value) {
                setOther(null);
                return;
              }
              try {
                const r = await fetch('/api/company-research?report=' + value);
                if (!r.ok) throw Error();
                const data = await r.json();
                if (seq === comparison.current) setOther(data.doc);
              } catch {
                if (seq === comparison.current) setOther({ error: true });
              }
            }}
          >
            <option value="">对照历史版本</option>
            {previous && <option value={id}>{doc.version} · 首版速览</option>}
            {versions.map((x) => (
              <option key={keyOf(x)} value={keyOf(x)}>
                {x.version}
              </option>
            ))}
          </select>
        )}
      </div>
      {other &&
        (other.error ? (
          <p>无法读取对照版本</p>
        ) : (
          <div className={s.compare}>
            {[doc, other].map((x, i) => (
              <div key={i}>
                <strong>
                  {x.version} · {x.legacy ? '首版速览' : '完整文档'}
                </strong>
                <p>{x.thesis}</p>
                <small>{x.metrics.map((m) => m.label + ' ' + m.value).join(' / ')}</small>
              </div>
            ))}
          </div>
        ))}
      {message && (
        <div className={s.notice} role="status">
          {message === '链接已复制' ? (
            message
          ) : (
            <input aria-label="手动复制链接" readOnly onFocus={(e) => e.target.select()} value={message} />
          )}
          <button onClick={() => setMessage('')}>关闭</button>
        </div>
      )}
      <div className={full ? s.layout : s.quick}>
        {full && (
          <nav className={s.toc} aria-label="调研目录">
            <button className={s.drawer} aria-expanded={menu} onClick={() => setMenu(!menu)}>
              章节目录 {menu ? '−' : '＋'}　{progress}%
            </button>
            <div className={menu ? s.shown : ''}>
              <strong>文档目录　{progress}%</strong>
              <progress max="100" value={progress} />
              {sections.map((c, i) => (
                <button
                  key={c.id}
                  aria-current={active === c.id ? 'location' : undefined}
                  onClick={() => jump(c.id)}
                >
                  {String(i + 1).padStart(2, '0')}　{c.title}
                </button>
              ))}
              <button onClick={() => setFold(fold.length ? [] : sections.map((c) => c.id))}>
                {fold.length ? '展开全部' : '收起全部'}
              </button>
              <button onClick={() => go(id)}>返回速览</button>
            </div>
          </nav>
        )}
        <article ref={article} className={s.article}>
          <small>
            {doc.name}　·　{ai}　/　{doc.asOf ? '数据截至 ' + doc.asOf : doc.period}
          </small>
          <h2>{doc.title}</h2>
          <p className={s.lead}>{doc.thesis}</p>
          <div className={s.metrics}>
            {doc.metrics.map((m) => (
              <div key={m.label}>
                <strong>{m.value}</strong>
                {m.label} {refs(m)}
              </div>
            ))}
          </div>
          {!full && (
            <>
              <div className={s.row}>
                <h3>七问速览</h3>
                {!doc.legacy && (
                  <button className={s.cta} onClick={() => go(id, true)}>
                    阅读完整文档 →
                  </button>
                )}
              </div>
              {doc.questions.map((q, i) => (
                <div className={s.question} key={i} id={'cr-note-' + (i + 3)}>
                  <button disabled={doc.legacy} onClick={() => jump(q.chapter)}>
                    {q.question}
                    {!doc.legacy && ' ↗'}
                  </button>
                  <div>
                    {q.answer} {refs(q)}
                  </div>
                </div>
              ))}
              {doc.legacy && (
                <>
                  {doc.notes.map((q, i) => (
                    <div key={i} id={'cr-note-' + i}>
                      <h3>{q.question}</h3>
                      <p>{q.answer}</p>
                    </div>
                  ))}
                  <p>{doc.formula}</p>
                  {doc.tables.map((b, i) => (
                    <Block key={i} b={b} />
                  ))}
                  {sources()}
                </>
              )}
            </>
          )}
          {sections.map((c, i) => (
            <section key={c.id} id={'cr-' + c.id} data-section-id={c.id}>
              <small>
                {String(i + 1).padStart(2, '0')}　{c.grade}
              </small>
              <div className={s.row}>
                <h3>
                  <button
                    aria-expanded={!fold.includes(c.id)}
                    onClick={() =>
                      setFold(fold.includes(c.id) ? fold.filter((v) => v !== c.id) : [...fold, c.id])
                    }
                  >
                    {c.title} {fold.includes(c.id) ? '＋' : '−'}
                  </button>
                </h3>
                <button onClick={() => copy(c.id)}>复制本节链接</button>
              </div>
              {!fold.includes(c.id) && (
                <>
                  {c.blocks?.map((b, j) => (
                    <div key={j} className={s.block}>
                      <Block b={b} />
                      {refs(b)}
                    </div>
                  ))}
                  {c.id === 'checks' &&
                    [
                      ['主要风险', doc.risks],
                      ['证伪信号', doc.falsifiers],
                      ['下一期验证', doc.nextChecks],
                    ].map(([title, items]) => (
                      <div key={title}>
                        <h4>{title}</h4>
                        <Block b={{ type: 'list', items }} />
                      </div>
                    ))}
                  {c.id === 'sources' && sources()}
                  {i < doc.chapters.length && (
                    <button onClick={() => jump(doc.appendices[0].id)}>查看附录与复算 →</button>
                  )}
                </>
              )}
            </section>
          ))}
          <footer>
            {doc.disclaimer} {doc.generatedAt && ' · 生成于 ' + doc.generatedAt}
          </footer>
        </article>
      </div>
    </div>
  );
}

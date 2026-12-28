'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import ModuleHero from './ModuleHero';
import Dice3D from './Dice3D';
import { ensureAiReady, consumeFree, getAiConfig } from '../lib/aiGate';
import { membershipFetch, newChargeKey } from '../lib/membershipClient';
import { ANALYSIS_STEP_BLUEPRINTS, isFreshAnalysis } from '../research/companyAnalysisSchema.mjs';
import s from './CompanyResearch.module.css';

const API = '/api/company-research/analyze';
const EXAMPLES = ['贵州茅台', '宁德时代', '中际旭创'];
const LOADING_STEPS = [
  '正在确认公司与最新定期报告…',
  '正在核对行情、估值和财务数据…',
  '正在按十步框架拆解经营问题…',
  '正在校验每个数字的出处…',
];

function fmtDateTime(value) {
  const date = new Date(value);
  if (!Number.isFinite(date.getTime())) return '';
  return new Intl.DateTimeFormat('zh-CN', {
    month: 'numeric',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  }).format(date);
}

function fmtDay(value) {
  const date = new Date(value);
  if (!Number.isFinite(date.getTime())) return '';
  return new Intl.DateTimeFormat('zh-CN', { month: 'numeric', day: 'numeric' }).format(date);
}

function fmtNumber(value) {
  if (!Number.isFinite(value)) return String(value ?? '');
  const abs = Math.abs(value);
  return abs >= 1000 ? value.toLocaleString('zh-CN', { maximumFractionDigits: 0 }) : value.toLocaleString('zh-CN', { maximumFractionDigits: 2 });
}

// 模型有时把「报告期、同比」一起塞进 value（如 240.3亿（2026三季报，同比+31.94%））。
// 展示时拆成主数字和小字说明，保持关键数字卡片的高度一致。
function splitMetricValue(value) {
  const raw = String(value || '').trim();
  const bracket = raw.match(/^(.{1,28}?)[（(]([^）)]+)[）)]\s*$/);
  if (bracket) return { lead: bracket[1].trim(), rest: bracket[2].trim() };
  const comma = raw.search(/[，,]/);
  if (comma > 0 && comma <= 28) return { lead: raw.slice(0, comma).trim(), rest: raw.slice(comma + 1).trim() };
  return { lead: raw, rest: '' };
}

function Refs({ ids, sources }) {
  return (
    <span className={s.refs}>
      {ids.map((id) => {
        const source = sources.find((x) => x.id === id);
        return (
          <a key={id} href={'#cr3-source-' + id} title={source?.title || '查看来源'}>
            [{id}]
          </a>
        );
      })}
    </span>
  );
}

function Visual({ visual }) {
  if (!visual) return null;
  const title = <figcaption className={s.visualTitle}>{visual.title}{visual.unit ? <small>{visual.unit}</small> : null}</figcaption>;
  const note = visual.note ? <p className={s.visualNote}>{visual.note}</p> : null;

  if (visual.type === 'bar') {
    const max = Math.max(1, ...visual.items.map((x) => Math.abs(Number(x.value) || 0)));
    return (
      <figure className={s.visual}>
        {title}
        <div className={s.barList}>
          {visual.items.map((item, i) => (
            <div className={s.barRow} key={i}>
              <span>{item.label}</span>
              <div className={s.barTrack}><i style={{ width: Math.max(2, (Math.abs(item.value) / max) * 100) + '%' }} /></div>
              <strong>{item.display || fmtNumber(item.value)}{!item.display && visual.unit ? ' ' + visual.unit : ''}</strong>
            </div>
          ))}
        </div>
        {note}
      </figure>
    );
  }

  if (visual.type === 'line') {
    const min = Math.min(...visual.values);
    const max = Math.max(...visual.values);
    const span = max - min || 1;
    const points = visual.values.map((v, i) => {
      const x = visual.values.length === 1 ? 50 : (i / (visual.values.length - 1)) * 100;
      const y = 36 - ((v - min) / span) * 30;
      return `${x.toFixed(2)},${y.toFixed(2)}`;
    }).join(' ');
    return (
      <figure className={s.visual}>
        {title}
        <div className={s.lineWrap} role="img" aria-label={`${visual.title}：${visual.labels.map((l, i) => l + ' ' + visual.values[i]).join('，')}`}>
          <svg viewBox="0 0 100 40" preserveAspectRatio="none" aria-hidden="true">
            <polyline points={points} fill="none" vectorEffect="non-scaling-stroke" />
            {visual.values.map((v, i) => {
              const x = visual.values.length === 1 ? 50 : (i / (visual.values.length - 1)) * 100;
              const y = 36 - ((v - min) / span) * 30;
              return <circle key={i} cx={x} cy={y} r="1.6" />;
            })}
          </svg>
          <div className={s.lineLabels}>
            <span>{visual.labels[0]}</span><span>{visual.labels[visual.labels.length - 1]}</span>
          </div>
          <div className={s.lineValues}><span>区间 {fmtNumber(min)}–{fmtNumber(max)}{visual.unit || ''}</span></div>
        </div>
        {note}
      </figure>
    );
  }

  if (visual.type === 'range') {
    const span = visual.high - visual.low || 1;
    const pct = Math.max(0, Math.min(100, ((visual.value - visual.low) / span) * 100));
    return (
      <figure className={s.visual}>
        {title}
        <div className={s.rangeWrap} role="img" aria-label={`${visual.title}：当前 ${visual.value}，区间 ${visual.low} 到 ${visual.high}`}>
          <div className={s.rangeTrack}>
            <span className={s.rangeMark} style={{ left: pct + '%' }} title={String(visual.value)} />
          </div>
          <div className={s.rangeScale}>
            <span>{fmtNumber(visual.low)}{visual.unit ? ' ' + visual.unit : ''}</span>
            <strong>{visual.label}：{fmtNumber(visual.value)}{visual.unit ? ' ' + visual.unit : ''}</strong>
            <span>{fmtNumber(visual.high)}{visual.unit ? ' ' + visual.unit : ''}</span>
          </div>
        </div>
        {note}
      </figure>
    );
  }

  if (visual.type === 'matrix') {
    return (
      <figure className={s.visual}>
        {title}
        <div className={s.matrixWrap}>
          <table>
            <thead><tr>{visual.columns.map((c, i) => <th key={i}>{c}</th>)}</tr></thead>
            <tbody>
              {visual.rows.map((row, i) => (
                <tr key={i}>{row.map((cell, j) => j === 0 ? <th key={j} scope="row">{cell}</th> : <td key={j}>{cell}</td>)}</tr>
              ))}
            </tbody>
          </table>
        </div>
        {note}
      </figure>
    );
  }

  if (visual.type === 'flow') {
    return (
      <figure className={s.visual}>
        {title}
        <div className={s.flowList}>
          {visual.nodes.map((node, i) => (
            <div className={s.flowNode} key={i}>
              <strong>{node.label}</strong>
              {node.note ? <small>{node.note}</small> : null}
              {i < visual.nodes.length - 1 ? <span aria-hidden="true">→</span> : null}
            </div>
          ))}
        </div>
        {note}
      </figure>
    );
  }

  return null;
}

function DetailBlock({ block }) {
  if (block.type === 'list') {
    return <ul className={s.detailList}>{block.items.map((x, i) => <li key={i}>{x}</li>)}</ul>;
  }
  if (block.type === 'table') {
    return (
      <div className={s.detailTableWrap}>
        <table className={s.detailTable}>
          <thead><tr>{block.columns.map((c, i) => <th key={i}>{c}</th>)}</tr></thead>
          <tbody>{block.rows.map((row, i) => <tr key={i}>{row.map((cell, j) => <td key={j}>{cell}</td>)}</tr>)}</tbody>
        </table>
      </div>
    );
  }
  if (block.type === 'callout') return <p className={s.detailCallout}>{block.text}</p>;
  return <p className={s.detailParagraph}>{block.text}</p>;
}

function Step({ step, index, sources }) {
  const meta = ANALYSIS_STEP_BLUEPRINTS[index];
  return (
    <section className={s.step} id={'cr3-step-' + step.id}>
      <div className={s.stepHead}>
        <span className={s.stepNo}>{String(index + 1).padStart(2, '0')}</span>
        <div className={s.stepHeading}>
          <h3>{meta.title}</h3>
          <p>{meta.question}</p>
        </div>
        <span className={s.grade}>{step.grade}</span>
      </div>
      <p className={s.stepConclusion}>{step.conclusion}</p>
      <div className={s.method}>
        <h4>怎么判断</h4>
        <ol>{step.method.map((x, i) => <li key={i}>{x}</li>)}</ol>
      </div>
      <Visual visual={step.visual} />
      <details className={s.details}>
        <summary>展开数据与依据</summary>
        <div className={s.detailBody}>
          {step.details.map((block, i) => <DetailBlock key={i} block={block} />)}
        </div>
      </details>
      {step.gap || step.falsifier ? (
        <div className={s.caveat}>
          {step.gap ? <p><b>待补：</b>{step.gap}</p> : null}
          {step.falsifier ? <p><b>证伪：</b>{step.falsifier}</p> : null}
        </div>
      ) : null}
      <div className={s.stepFoot}>依据：<Refs ids={step.refs} sources={sources} /></div>
    </section>
  );
}

function TailSections({ analysis }) {
  return (
    <section className={s.tailGrid}>
      <div>
        <h3>主要风险</h3>
        <ul>{analysis.risks.map((x, i) => <li key={i}>{x}</li>)}</ul>
      </div>
      <div>
        <h3>什么说明判断错了</h3>
        <ul>{analysis.falsifiers.map((x, i) => <li key={i}>{x}</li>)}</ul>
      </div>
      <div>
        <h3>下一期验证</h3>
        <ul>{analysis.nextChecks.map((x, i) => <li key={i}>{x}</li>)}</ul>
      </div>
    </section>
  );
}

function SourcesSection({ analysis }) {
  return (
    <section className={s.sources} aria-label="数据来源">
      <h3>数据来源</h3>
      <ol>
        {analysis.sources.map((source) => (
          <li key={source.id} id={'cr3-source-' + source.id}>
            <span className={s.sourceNo}>[{source.id}]</span>
            <a href={source.url} target="_blank" rel="noopener noreferrer">{source.title} ↗</a>
            <small>{[source.date, source.locator].filter(Boolean).join(' · ')}</small>
          </li>
        ))}
      </ol>
      <p className={s.disclaimer}>{analysis.disclaimer}</p>
    </section>
  );
}

function LongformView({ analysis }) {
  return (
    <div className={s.longDoc} aria-label="完整长文">
      <div className={s.longDocHead}>
        <strong>完整长文</strong>
        <span>{analysis.name} · {analysis.symbol} · {analysis.latestReportName} · 数据截至 {analysis.asOf}</span>
      </div>
      <nav className={s.longNav} aria-label="长文目录">
        {analysis.steps.map((step, i) => (
          <a key={step.id} href={'#cr3-step-' + step.id}>
            {String(i + 1).padStart(2, '0')} {ANALYSIS_STEP_BLUEPRINTS[i].title}
          </a>
        ))}
      </nav>
      {analysis.steps.map((step, i) => (
        <section className={s.longStep} id={'cr3-step-' + step.id} key={step.id}>
          <div className={s.longStepTitle}>
            <span>{String(i + 1).padStart(2, '0')}</span>
            <h3>{ANALYSIS_STEP_BLUEPRINTS[i].title}</h3>
            <small>{step.grade}</small>
          </div>
          <p className={s.longStepConclusion}>{step.conclusion}</p>
          <div className={s.method}>
            <h4>怎么判断</h4>
            <ol>{step.method.map((x, j) => <li key={j}>{x}</li>)}</ol>
          </div>
          <Visual visual={step.visual} />
          <div className={s.longDetailBody}>
            {step.details.map((block, j) => <DetailBlock key={j} block={block} />)}
          </div>
          {step.gap || step.falsifier ? (
            <div className={s.caveat}>
              {step.gap ? <p><b>待补：</b>{step.gap}</p> : null}
              {step.falsifier ? <p><b>证伪：</b>{step.falsifier}</p> : null}
            </div>
          ) : null}
          <div className={s.stepFoot}>依据：<Refs ids={step.refs} sources={analysis.sources} /></div>
        </section>
      ))}
      <TailSections analysis={analysis} />
      <SourcesSection analysis={analysis} />
    </div>
  );
}

function AnalysisView({ analysis, stale, cached, onRefresh, loading, longForm, onToggleLong }) {
  const fresh = isFreshAnalysis(analysis);
  const expired = stale || !fresh;
  return (
    <article className={s.report} id="cr3-report" aria-label="公司深度调研结果">
      <header className={s.reportHead}>
        <div className={s.eyebrow}>
          <span>{analysis.name} · {analysis.symbol}.{analysis.exchange}</span>
          <span>{analysis.latestReportName}</span>
          <span>数据截至 {analysis.asOf}</span>
        </div>
        <div className={s.titleRow}>
          <h2>{analysis.name} <small>{analysis.symbol}</small></h2>
          <span className={s.industry}>{analysis.industry}</span>
        </div>
        <div className={s.conclusionRow}>
          <p className={s.conclusion}>{analysis.conclusion}</p>
          <button type="button" className={s.longEntry} onClick={onToggleLong} aria-pressed={longForm}>
            {longForm ? '← 返回图解' : '查看完整长文 →'}
          </button>
        </div>
        <p className={s.summary}>{analysis.summary}</p>
        <dl className={s.tags}>
          <div><dt>公司类型</dt><dd>{analysis.companyType}</dd></div>
          <div><dt>核心变量</dt><dd>{analysis.coreVariable}</dd></div>
          <div><dt>周期位置</dt><dd>{analysis.cycleStage}</dd></div>
        </dl>
        <div className={s.metrics}>
          {analysis.metrics.map((metric, i) => {
            const parts = splitMetricValue(metric.value);
            return (
              <div key={i} className={s.metric}>
                <span className={s.metricLabel}>{metric.label}</span>
                <strong className={s.metricValue}>
                  {parts.lead}
                  {parts.rest ? <em>{parts.rest}</em> : null}
                </strong>
                {metric.note ? <small className={s.metricNote}>{metric.note}</small> : null}
                <Refs ids={metric.refs} sources={analysis.sources} />
              </div>
            );
          })}
        </div>
        <div className={s.provenance}>
          <span>{cached ? '复用已有分析' : '新生成分析'}，生成于 {fmtDateTime(analysis.generatedAt)}</span>
          <span>有效期至 {fmtDay(analysis.expiresAt)}</span>
          {expired ? <span className={s.expired}>结果已过期，数据可能不再适用</span> : null}
          <button type="button" className={s.refresh} onClick={onRefresh} disabled={loading}>
            {loading ? '重新分析中…' : '重新分析'}
          </button>
        </div>
      </header>

      {longForm ? (
        <LongformView analysis={analysis} />
      ) : (
        <>
          <nav className={s.stepNav} aria-label="十步分析目录">
            {analysis.steps.map((step, i) => (
              <a key={step.id} href={'#cr3-step-' + step.id}>
                <span>{String(i + 1).padStart(2, '0')}</span>{ANALYSIS_STEP_BLUEPRINTS[i].title}
              </a>
            ))}
          </nav>

          <div className={s.steps}>
            {analysis.steps.map((step, i) => <Step key={step.id} step={step} index={i} sources={analysis.sources} />)}
          </div>

          <TailSections analysis={analysis} />
          <SourcesSection analysis={analysis} />
        </>
      )}
    </article>
  );
}

export default function CompanyResearch() {
  const [query, setQuery] = useState('');
  const [loading, setLoading] = useState(false);
  const [loadStep, setLoadStep] = useState(0);
  const [analysis, setAnalysis] = useState(null);
  const [cached, setCached] = useState(false);
  const [stale, setStale] = useState(false);
  const [error, setError] = useState('');
  const [history, setHistory] = useState([]);
  const [historyExpanded, setHistoryExpanded] = useState(false);
  const [longForm, setLongForm] = useState(false);
  const busy = useRef(false);
  const booted = useRef(false);

  const show = useCallback((data, fromCache, list) => {
    setAnalysis(data.analysis);
    setCached(Boolean(fromCache));
    setStale(!isFreshAnalysis(data.analysis));
    setLongForm(false);
    setError('');
    if (list) setHistory(list);
    try {
      const url = new URL(window.location.href);
      url.searchParams.set('symbol', data.analysis.symbol);
      url.searchParams.delete('report');
      url.searchParams.delete('view');
      window.history.replaceState(window.history.state, '', url.toString());
    } catch { /* URL 更新失败不影响结果 */ }
  }, []);

  useEffect(() => {
    if (!loading) return undefined;
    const timer = setInterval(() => setLoadStep((n) => Math.min(n + 1, LOADING_STEPS.length - 1)), 8000);
    return () => clearInterval(timer);
  }, [loading]);

  useEffect(() => {
    if (booted.current) return undefined;
    booted.current = true;
    let live = true;
    (async () => {
      let list = [];
      try {
        const r = await fetch('/api/company-research/history');
        if (r.ok) {
          const data = await r.json();
          if (live) {
            list = data.items || [];
            setHistory(list);
          }
        }
      } catch { /* 历史失败不阻断 */ }

      const params = new URLSearchParams(window.location.search);
      const param = params.get('symbol') || String(params.get('report') || '').slice(0, 6);
      const first = /^\d{6}$/.test(param || '') ? param : list[0]?.symbol;
      if (!first) return;
      try {
        const r = await fetch(API + '?symbol=' + first);
        if (r.ok) {
          const data = await r.json();
          if (live) {
            setQuery(first);
            show(data, true);
          }
        } else if (/^\d{6}$/.test(param || '')) {
          if (live) setQuery(param);
        }
      } catch { /* 由用户点击开始分析 */ }
    })();
    return () => { live = false; };
  }, [show]);

  const run = useCallback(async (raw, force = false) => {
    if (busy.current) return;
    const value = String(raw ?? query).trim();
    if (!value) return;
    if (!ensureAiReady()) return;
    busy.current = true;
    setLoading(true);
    setError('');
    setLoadStep(0);
    const previous = analysis;
    try {
      const res = await membershipFetch(API, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          query: value,
          force,
          chargeKey: newChargeKey('company-research'),
          aiConfig: getAiConfig(),
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || data.error) throw new Error(data.error || '分析生成失败，请稍后重试');
      if (!data.cached) consumeFree();
      setQuery(value);
      show(data, data.cached, data.history);
      if (data.cached) setLoading(false);
    } catch (e) {
      setAnalysis(previous);
      setError(String(e?.message || e || '分析生成失败，请稍后重试'));
    } finally {
      busy.current = false;
      setLoading(false);
    }
  }, [analysis, query, show]);

  const openHistory = useCallback(async (item) => {
    if (busy.current) return;
    setHistoryExpanded(false);
    try {
      const r = await fetch(API + '?symbol=' + encodeURIComponent(item.symbol));
      if (r.ok) {
        const data = await r.json();
        setQuery(item.symbol);
        show(data, true);
        window.scrollTo({ top: 0, behavior: 'smooth' });
      } else {
        await run(item.symbol);
      }
    } catch { await run(item.symbol); }
  }, [run, show]);

  const toggleLongForm = useCallback(() => {
    setLongForm((value) => !value);
    requestAnimationFrame(() => document.getElementById('cr3-report')?.scrollIntoView({ block: 'start' }));
  }, []);

  return (
    <div className="mg-workspace">
      <ModuleHero
        iconId="company-research"
        kicker="COMPANY DEEP RESEARCH"
        title="公司深度调研"
        description="输入 A 股公司名称或代码，按十步框架拆解生意。先看判断、方法与图示；每一步的数据表、算式和原文依据点开再看。"
      />
      <div className="fnd-layout">
        <aside className={`fnd-history${historyExpanded ? ' expanded' : ''}`}>
          <button type="button" className="phone-history-toggle" aria-expanded={historyExpanded} onClick={() => setHistoryExpanded((v) => !v)}>
            历史分析 · {history.length} 条<span>{historyExpanded ? '收起 −' : '展开 ＋'}</span>
          </button>
          <div className="fnd-history-head">
            <span className="fnd-history-title">🕘 历史分析</span>
            <span className="fnd-history-count">{history.length} 条</span>
          </div>
          {!history.length ? (
            <div className="fnd-history-empty">同一只股票的有效分析，其他用户也能直接复用。完成一次分析后会出现在这里。</div>
          ) : (
            <div className="fnd-history-list">
              {history.map((item) => (
                <button
                  type="button"
                  className={`fnd-history-item${analysis?.symbol === item.symbol ? ' active' : ''}`}
                  key={item.symbol}
                  onClick={() => openHistory(item)}
                >
                  <span className="fnd-history-time">{fmtDateTime(item.generatedAt)}</span>
                  <span className="fnd-history-score">{item.fresh ? '复用中' : '已过期'}</span>
                  <span className="fnd-history-name">{item.name} · {item.symbol}</span>
                  <span className="fnd-history-note">{item.conclusion}</span>
                </button>
              ))}
            </div>
          )}
        </aside>

        <div className="fnd-main">
          <section className="mg-card cr-form-card">
            <div className="mg-card-label">输入 A 股公司名称或股票代码</div>
            <div className="cr-input-row">
              <input
                className="mg-input mg-input-line"
                aria-label="公司名称或股票代码"
                placeholder="例如：贵州茅台 / 600519 / 宁德时代"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                onKeyDown={(e) => { if (e.key === 'Enter' && !e.nativeEvent.isComposing) run(); }}
                disabled={loading}
              />
              <button type="button" className="mg-btn" onClick={() => run()} disabled={loading || !query.trim()}>
                {loading ? '分析中…' : '开始深度调研'}
              </button>
            </div>
            <p className={s.formHint}>按十步框架生成。同一只股票 7 天内直接复用已有结果，命中缓存不重复调用模型；遇到新财报会失效。</p>
            <div className={s.examples}>
              <span>试试</span>
              {EXAMPLES.map((x) => <button type="button" key={x} onClick={() => { setQuery(x); run(x); }} disabled={loading}>{x}</button>)}
            </div>
          </section>

          {error ? <div className="mg-error cr-error" role="alert">⚠ {error}</div> : null}

          {loading ? (
            <div className="mg-loading fnd-loading" role="status" aria-live="polite">
              <Dice3D size={54} spinning />
              <span>{LOADING_STEPS[loadStep]}</span>
              <span className="fnd-loading-hint">首次分析通常需要 1–2 分钟；已有分析会直接读取缓存。</span>
            </div>
          ) : null}

          {!loading && analysis ? (
            <AnalysisView
              analysis={analysis}
              stale={stale}
              cached={cached}
              loading={loading}
              onRefresh={() => run(analysis.symbol, true)}
              longForm={longForm}
              onToggleLong={toggleLongForm}
            />
          ) : null}

          {!loading && !analysis && !error ? (
            <div className={s.empty}>
              <b>十步框架</b>
              <p>公司分型 · 行业状态 · 竞争位次 · 单位经济 · 上下游 · 护城河 · 盈利变量 · 财务真实性 · 估值 · 跟踪与证伪</p>
              <small>每一步都只展开判断、方法和一张图；数据表和算式折叠，来源在文末可点。</small>
            </div>
          ) : null}
        </div>
      </div>
    </div>
  );
}

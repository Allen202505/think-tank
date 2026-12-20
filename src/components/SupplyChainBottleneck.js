'use client';

import { useCallback, useEffect, useState } from 'react';
import {
  AlertTriangle,
  BarChart3,
  BookOpen,
  Building2,
  CalendarClock,
  CircleDollarSign,
  Compass,
  Database,
  ExternalLink,
  Factory,
  GitBranch,
  Layers3,
  LoaderCircle,
  Route,
  Search,
  ShieldAlert,
  Sparkles,
  Target,
  TrendingDown,
  TrendingUp,
  UserRound,
  Workflow,
} from 'lucide-react';
import {
  CHOKE_EXAMPLES,
  CHOKE_EXCLUSION_RULES,
  CHOKE_FRAMEWORK_STEPS,
  CHOKE_MARKETS,
  SERENITY_PROFILE,
  SERENITY_SKILL,
} from '../data/supplyChainBottleneck';
import { consumeFree, ensureAiReady, getAiConfig } from '../lib/aiGate';
import { membershipFetch, newChargeKey } from '../lib/membershipClient';
import { readApiResponse } from '../lib/apiResponse.mjs';
import { readJsonCache, researchCacheTtlMs, writeJsonCache } from '../lib/browserCache.mjs';
import ModuleHero from './ModuleHero';
import RewardButton from './RewardButton';
import Dice3D from './Dice3D';
import { useComplianceMode } from './ComplianceModeProvider';
import styles from './SupplyChainBottleneck.module.css';

const LOADING_STEPS = [
  '正在读取板块行情与周期位置…',
  '正在沿产业链向上游追溯卡点…',
  '正在执行真瓶颈 / 伪概念排除规则…',
  '正在回填候选标的实时行情…',
  '正在整理证伪条件与催化日历…',
];

const COMPLIANCE_LOADING_STEPS = [
  '正在读取板块行情与周期位置…',
  '正在沿产业链向上游梳理关键环节…',
  '正在整理卡点假设与证据缺口…',
  '正在核对公开事实与反证风险…',
  '正在形成研究纪要与核验路径…',
];

const COMPLIANCE_FRAMEWORK_STEPS = [
  { id: 'cycle', label: '定位周期', question: '需求、技术还是供给在变化？', action: '先确认产业为什么现在发生变化，而不是先找公司。' },
  { id: 'map', label: '梳理链条', question: '从终端往上游，哪些环节最关键？', action: '按终端、集成、核心零部件、关键材料、资源逐层梳理。' },
  { id: 'hypothesis', label: '提出卡点假设', question: '哪些环节可能形成供给约束？', action: '从技术壁垒、扩产周期、自给率、集中度与政策风险提出待核验假设。' },
  { id: 'evidence', label: '证据筛查', question: '哪些是公开事实，哪些只是推断？', action: '区分已核验、待核验与未知数据，剔除缺乏证据的叙事。' },
  { id: 'risk', label: '反证与风险', question: '什么情况会推翻这个假设？', action: '同时整理替代路径、扩产超预期、需求不及预期等反证。' },
  { id: 'report', label: '形成研究纪要', question: '下一步该核验什么？', action: '输出产业链地图、待验证卡点、核验清单与数据缺口。' },
];

function formatPct(value) {
  const n = Number(value);
  if (!Number.isFinite(n)) return '—';
  return `${n > 0 ? '+' : ''}${n.toFixed(2)}%`;
}

function formatNumber(value, digits = 2) {
  const n = Number(value);
  return Number.isFinite(n) ? n.toFixed(digits) : '—';
}

function formatMarketCap(value, currency = '') {
  const n = Number(value);
  if (!Number.isFinite(n) || n <= 0) return '—';
  if (currency === 'USD') return `${(n / 1e9).toFixed(1)}B`;
  if (n >= 1e12) return `${(n / 1e12).toFixed(2)}万亿`;
  return `${(n / 1e8).toFixed(1)}亿`;
}

function formatTime(value) {
  if (!value) return '—';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '—';
  return date.toLocaleString('zh-CN', { month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit' });
}

function scoreTone(score) {
  if (score == null) return 'unknown';
  if (score >= 80) return 'strong';
  if (score >= 60) return 'medium';
  return 'weak';
}

function verdictTone(verdict) {
  if (/排除/.test(verdict)) return 'excluded';
  if (/真瓶颈/.test(verdict)) return 'strong';
  return 'watch';
}

function SectionTitle({ icon: Icon, step, title, desc }) {
  return (
    <div className={styles.sectionTitle}>
      <span className={styles.sectionIcon}><Icon size={18} /></span>
      <div>
        <div className={styles.eyebrow}>{step}</div>
        <h3>{title}</h3>
        {desc ? <p>{desc}</p> : null}
      </div>
    </div>
  );
}

function IntroCard({ icon: Icon, eyebrow, title, children, className = '' }) {
  return (
    <article className={`${styles.introCard} ${className}`}>
      <div className={styles.introHead}>
        <span className={styles.introIcon}><Icon size={19} /></span>
        <div>
          <div className={styles.eyebrow}>{eyebrow}</div>
          <h3>{title}</h3>
        </div>
      </div>
      {children}
    </article>
  );
}

function QuoteRow({ label, children, tone = '' }) {
  return (
    <div className={`${styles.quoteRow} ${tone ? styles[`quote_${tone}`] : ''}`}>
      <span>{label}</span>
      <strong>{children}</strong>
    </div>
  );
}

export default function SupplyChainBottleneck() {
  const { enabled: complianceMode } = useComplianceMode();
  const loadingSteps = complianceMode ? COMPLIANCE_LOADING_STEPS : LOADING_STEPS;
  const frameworkSteps = complianceMode ? COMPLIANCE_FRAMEWORK_STEPS : CHOKE_FRAMEWORK_STEPS;
  const [industry, setIndustry] = useState('AI 算力链');
  const [market, setMarket] = useState('auto');
  const [focus, setFocus] = useState('');
  const [loading, setLoading] = useState(false);
  const [loadStep, setLoadStep] = useState(0);
  const [error, setError] = useState('');
  const [result, setResult] = useState(null);
  const [meta, setMeta] = useState(null);

  useEffect(() => {
    if (!loading) {
      setLoadStep(0);
      return undefined;
    }
    const timer = setInterval(() => setLoadStep((current) => Math.min(current + 1, loadingSteps.length - 1)), 12000);
    return () => clearInterval(timer);
  }, [loading, loadingSteps.length]);

  const run = useCallback(async () => {
    const chain = industry.trim();
    if (loading || chain.length < 2) return;
    const cacheKey = `${chain}::${market}::${focus.trim()}`;
    const cacheName = complianceMode ? 'stock-choke-compliance' : 'stock-choke';
    const cached = readJsonCache(cacheName, cacheKey);
    if (cached?.value?.result) {
      setResult(cached.value.result);
      setMeta(cached.value.meta || null);
      setError('');
      return;
    }
    if (!ensureAiReady()) return;
    consumeFree('供应链瓶颈分析');
    setLoading(true);
    setError('');
    setResult(null);
    setMeta(null);
    try {
      const response = await membershipFetch('/api/stock-choke', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
        body: JSON.stringify({ industry: chain, market, focus: focus.trim(), chargeKey: newChargeKey('supply-chain'), aiConfig: getAiConfig() }),
      });
      const data = await readApiResponse(response);
      if (!response.ok || data.error) throw new Error(data.error || '分析失败，请稍后重试');
      setResult(data.result);
      setMeta(data.meta || null);
      writeJsonCache(cacheName, cacheKey, { result: data.result, meta: data.meta || null }, researchCacheTtlMs(1));
    } catch (e) {
      const message = String(e?.message || e || '分析失败，请稍后重试');
      setError(/failed to fetch|network|load|timed? ?out|econn|reset|terminated/i.test(message)
        ? '网络异常或连接超时，请稍后重试'
        : message);
    } finally {
      setLoading(false);
    }
  }, [focus, industry, loading, market, complianceMode]);

  const analysis = result;
  const sectorSnapshot = meta?.sectorSnapshot;
  const isComplianceResult = complianceMode || !!analysis?.compliance;
  const topChoke = isComplianceResult ? null : analysis?.supplyChain?.reduce((best, row) => (
    row.chokeScore != null && (!best || row.chokeScore > best.chokeScore) ? row : best
  ), null);

  return (
    <div className={styles.page}>
      <ModuleHero
        iconId="supply-chain"
        kicker={complianceMode ? 'SUPPLY CHAIN · RESEARCH EDITION' : 'SERENITY CHOKE POINT · SKILL v3.2.1'}
        title="供应链瓶颈分析"
        description={complianceMode
          ? '沿产业链梳理上游、中游、下游环节、卡点假设和核验路径；不列具体上市公司，不做真瓶颈排名、候选标的或组合建议。'
          : '沿产业链向上游追溯，寻找“一旦断货、整条产业就会降速”的关键节点，再用主营、估值、资本与产业证据筛掉伪概念。'}
      />

      <section className={styles.introGrid} aria-label="研究框架介绍">
        <IntroCard
          icon={BookOpen}
          eyebrow={complianceMode ? 'RESEARCH FRAMEWORK' : 'USED SKILL'}
          title={complianceMode ? '产业链瓶颈研究框架' : 'serenity-stock-choke'}
          className={styles.skillCard}
        >
          {complianceMode ? (
            <>
              <p className={styles.introBody}>
                本模块沿用公开的供应链瓶颈研究思路，沿产业链向上游梳理关键环节、卡点假设与核验路径；不涉及选股、候选标的或投资排序。
              </p>
              <div className={styles.metaPills}>
                <span>结构研究</span>
                <span>证据标注</span>
                <span>不列公司</span>
              </div>
              <ul className={styles.compactList}>
                <li>只整理产业结构、机制与公开事实</li>
                <li>所有卡点均标注为「待核验假设」</li>
                <li>不做评分、排名或交易判断</li>
              </ul>
            </>
          ) : (
            <>
              <p className={styles.introBody}>
                本模块接入 fadewalk 开源的 <strong>{SERENITY_SKILL.displayName}</strong>，复用其卡脖子选股、七条排除规则和跨市场信号设计。
              </p>
              <div className={styles.metaPills}>
                <span>v{SERENITY_SKILL.version}</span>
                <span>{SERENITY_SKILL.license}</span>
                <span>{SERENITY_SKILL.markets}</span>
              </div>
              <ul className={styles.compactList}>
                {SERENITY_SKILL.dataStrategy.map((item) => <li key={item}>{item}</li>)}
              </ul>
              <a className={styles.sourceLink} href={SERENITY_SKILL.sourceUrl} target="_blank" rel="noreferrer">
                查看 Skill 原仓库 <ExternalLink size={13} />
              </a>
            </>
          )}
        </IntroCard>

        {complianceMode ? (
          <IntroCard icon={ShieldAlert} eyebrow="RESEARCH BOUNDARY" title="合规研究边界">
            <blockquote className={styles.quote}>先问“产业为什么会卡住”，而不是“买哪家公司”。</blockquote>
            <p className={styles.introBody}>
              本模块只讨论产业链结构、公开机制、可能形成供给约束的环节以及待核验证据。不评价任何具体上市公司，不输出候选标的、真瓶颈排名、目标价、仓位或买卖建议。
            </p>
            <p className={styles.caveat}><AlertTriangle size={13} /> 技术、产能、认证与政策信息均需公开资料核验，模型输出不能替代独立调查。</p>
          </IntroCard>
        ) : (
          <IntroCard icon={UserRound} eyebrow="WHO IS SERENITY" title={`${SERENITY_PROFILE.name} ${SERENITY_PROFILE.handle}`}>
            <blockquote className={styles.quote}>{SERENITY_PROFILE.quote}</blockquote>
            <p className={styles.introBody}>{SERENITY_PROFILE.summary}</p>
            <p className={styles.caveat}><AlertTriangle size={13} /> {SERENITY_PROFILE.caveat}</p>
          </IntroCard>
        )}

        <IntroCard icon={Workflow} eyebrow="SIX-STEP FRAMEWORK" title={complianceMode ? '产业链研究六步法' : '卡脖子六步法'}>
          <ol className={styles.stepList}>
            {frameworkSteps.map((step, index) => (
              <li key={step.id}>
                <span>{String(index + 1).padStart(2, '0')}</span>
                <div>
                  <strong>{step.label}</strong>
                  <p>{step.question}</p>
                </div>
              </li>
            ))}
          </ol>
        </IntroCard>
      </section>

      {!complianceMode && (
        <aside className={styles.ruleStrip}>
          <ShieldAlert size={16} />
          <strong>七条排除规则：</strong>
          <span>{CHOKE_EXCLUSION_RULES.join(' · ')}</span>
        </aside>
      )}

      <section className={styles.inputCard}>
        <div className={styles.inputHeader}>
          <div>
            <div className={styles.eyebrow}>RESEARCH INPUT</div>
            <h3>输入产业链或板块</h3>
          </div>
          <span className={styles.methodBadge}><Database size={13} /> {complianceMode ? '只做结构研究 · 不列公司' : '候选行情自动回填'}</span>
        </div>

        <label className={styles.fieldLabel} htmlFor="choke-industry">产业链 / 板块</label>
        <div className={styles.searchRow}>
          <div className={styles.searchBox}>
            <Search size={17} />
            <input
              id="choke-industry"
              value={industry}
              maxLength={40}
              onChange={(event) => setIndustry(event.target.value)}
              onKeyDown={(event) => { if (event.key === 'Enter') run(); }}
              placeholder="例如：AI 算力链、CPO、半导体设备、电力"
            />
          </div>
          <button type="button" className={styles.runBtn} disabled={loading || industry.trim().length < 2} onClick={run}>
            {loading ? <LoaderCircle className={styles.spin} size={17} /> : <Sparkles size={17} />}
            {loading ? '分析中…' : '开始分析'}
          </button>
        </div>

        <div className={styles.exampleRow}>
          <span>常用：</span>
          {CHOKE_EXAMPLES.map((item) => (
            <button key={item} type="button" onClick={() => setIndustry(item)}>{item}</button>
          ))}
        </div>

        <div className={styles.marketRow}>
          <span>市场范围</span>
          <div className={styles.marketTabs} role="tablist" aria-label="市场范围">
            {CHOKE_MARKETS.map((item) => (
              <button
                key={item.id}
                type="button"
                role="tab"
                aria-selected={market === item.id}
                className={market === item.id ? styles.marketActive : ''}
                onClick={() => setMarket(item.id)}
              >
                {item.label}
              </button>
            ))}
          </div>
        </div>

        <label className={styles.fieldLabel} htmlFor="choke-focus">补充关注（可选）</label>
        <input
          id="choke-focus"
          className={styles.focusInput}
          value={focus}
          maxLength={300}
          onChange={(event) => setFocus(event.target.value)}
          placeholder="例如：重点关注 1.6T 光模块、高纯石英、出口管制与扩产周期"
        />

        <p className={styles.inputNote}>
          <AlertTriangle size={14} />
          {complianceMode
            ? '研究只梳理产业结构、卡点假设与公开证据；不列具体上市公司、不做标的排序，也不提供买卖建议、目标价或仓位判断。'
            : '分析会优先读取板块行情并回填候选公司最新价格、估值与市值；产能、订单、份额等产业证据仍需按报告中的数据缺口继续核验。'}
        </p>
      </section>

      {error ? <div className={styles.error} role="alert"><AlertTriangle size={16} /> {error}</div> : null}

      {loading ? (
        <section className={styles.loadingCard} aria-live="polite">
          <div className={styles.loadingIcon}><Dice3D size={40} spinning /></div>
          <strong>{loadingSteps[loadStep] || loadingSteps[0]}</strong>
          <p>{complianceMode ? '正在整理产业结构、卡点假设与核验路径，通常需要 20–60 秒。' : '正在执行完整六步法，通常需要 20–60 秒。'}</p>
          <div className={styles.loadingBar}><span /></div>
        </section>
      ) : null}

      {analysis ? (
        <div className={styles.results}>
          {sectorSnapshot ? (
            <section className={styles.snapshotBar}>
              <div className={styles.snapshotTitle}>
                <BarChart3 size={17} />
                <div>
                  <strong>{sectorSnapshot.available ? sectorSnapshot.name : '板块行情未回填'}</strong>
                  <span>{sectorSnapshot.available ? `${sectorSnapshot.code || ''} · ${sectorSnapshot.date || '最新交易日'}` : sectorSnapshot.reason}</span>
                </div>
              </div>
              {sectorSnapshot.available ? (
                <div className={styles.snapshotStats}>
                  <span>点位 <b>{formatNumber(sectorSnapshot.price)}</b></span>
                  <span>当日 <b className={Number(sectorSnapshot.changePct) >= 0 ? styles.up : styles.down}>{formatPct(sectorSnapshot.changePct)}</b></span>
                  <span>近5日 <b>{formatPct(sectorSnapshot.returns?.d5)}</b></span>
                  <span>近20日 <b>{formatPct(sectorSnapshot.returns?.d20)}</b></span>
                </div>
              ) : null}
            </section>
          ) : null}

          <section className={styles.summaryCard}>
            <div className={styles.summaryCopy}>
              <div className={styles.eyebrow}>{isComplianceResult ? 'SUPPLY CHAIN RESEARCH BRIEF' : 'CHOKE POINT BRIEF'}</div>
              <h3>{industry} · {analysis.summary.cycleType}</h3>
              <p>{analysis.summary.thesis}</p>
              <div className={styles.badgeRow}>
                <span>{analysis.summary.cycleStage}</span>
                <span>置信度 {analysis.summary.confidence}</span>
                {topChoke ? <span>最高瓶颈强度 {topChoke.chokeScore ?? '—'} / 100</span> : null}
              </div>
            </div>
            <div className={`${styles.verdictBox} ${styles[`verdict_${isComplianceResult ? 'watch' : analysis.summary.verdict.includes('明确') ? 'strong' : analysis.summary.verdict.includes('暂未') ? 'weak' : 'watch'}`]}`}>
              <Compass size={20} />
              <span>{isComplianceResult ? '研究定位' : '框架结论'}</span>
              <strong>{isComplianceResult ? '结构性假设 · 待核验' : analysis.summary.verdict}</strong>
              <small>{analysis.summary.dataBasis?.[0] || '结论会随产业证据更新'}</small>
            </div>
          </section>

          <section className={styles.section}>
            <SectionTitle
              icon={Route}
              step="STEP 01–02 · SUPPLY CHAIN MAP"
              title={isComplianceResult ? '产业链结构地图' : '供应链卡脖子地图'}
              desc={isComplianceResult ? '按上游到终端逐层展开；每个环节只提出待核验的卡点假设，不做瓶颈评分。' : '按上游材料到终端逐层展开；瓶颈强度是框架评分，不是涨跌预测。'}
            />
            {analysis.supplyChain.length ? (
              <div className={styles.chain}>
                {analysis.supplyChain.map((row, index) => (
                  <article key={`${row.layer}-${row.node}-${index}`} className={styles.chainNode}>
                    <div className={styles.chainIndex}>{String(index + 1).padStart(2, '0')}</div>
                    <div className={styles.chainBody}>
                      <div className={styles.chainHead}>
                        <span>{row.layer}</span>
                        <h4>{row.node}</h4>
                        {!isComplianceResult && <b className={styles[`score_${scoreTone(row.chokeScore)}`]}>{row.chokeScore ?? '—'} 分</b>}
                      </div>
                      <p>{row.role}</p>
                      <p className={styles.bottleneckText}><strong>{isComplianceResult ? '卡点假设（待核验）：' : '瓶颈判断：'}</strong>{row.bottleneck}</p>
                      <div className={styles.tagRow}>
                        {row.chokeReasons.map((reason) => <span key={reason}>{reason}</span>)}
                        <em>{row.dataStatus}</em>
                      </div>
                    </div>
                  </article>
                ))}
              </div>
            ) : <p className={styles.empty}>模型未返回可用的供应链层级。</p>}
          </section>

          <section className={styles.section}>
            <SectionTitle
              icon={Target}
              step={isComplianceResult ? 'STEP 03 · PRIORITY HYPOTHESES' : 'STEP 03 · CHOKE POINTS'}
              title={isComplianceResult ? '优先核验的关键环节' : '真正的卡点在哪里'}
              desc={isComplianceResult ? '只表示建议优先核验的研究顺序，不是投资排序，也不代表“真瓶颈”结论。' : '优先看不可替代、扩产慢、集中度高且能影响下游节奏的环节。'}
            />
            {analysis.chokePoints.length ? (
              <div className={styles.chokeGrid}>
                {analysis.chokePoints.map((point, pointIndex) => (
                  <article key={`${point.rank}-${point.node}`} className={styles.chokeCard}>
                    <div className={styles.rankSeal}>{isComplianceResult ? `0${pointIndex + 1}` : `#${point.rank}`}</div>
                    <h4>{point.node}</h4>
                    <p>{point.why}</p>
                    <dl className={styles.signalList}>
                      <div><dt>待核验壁垒</dt><dd>{point.barrier}</dd></div>
                      <div><dt>替代难度</dt><dd>{point.substitution}</dd></div>
                      <div><dt>核验指标</dt><dd>{point.watchMetric}</dd></div>
                    </dl>
                    {point.evidenceNeeded.length ? (
                      <div className={styles.evidenceBox}>
                        <span>待核验证据</span>
                        <div>{point.evidenceNeeded.map((item) => <em key={item}>{item}</em>)}</div>
                      </div>
                    ) : null}
                  </article>
                ))}
              </div>
            ) : <p className={styles.empty}>未生成卡点清单。</p>}
          </section>

          {isComplianceResult && (
            <section className={styles.section}>
              <SectionTitle
                icon={ShieldAlert}
                step="RESEARCH BOUNDARY"
                title="不列具体上市公司与候选标的"
                desc="合规模式只保留产业链结构、卡点假设、公开证据与风险检查；不输出候选公司、真瓶颈/排除结论、估值水位排序或机构关注度评分。"
              />
              <p className={styles.empty}>如需进一步研究，请改用具体的公开财报数据、产能公告或行业口径问题。</p>
            </section>
          )}

          {!isComplianceResult && (
          <section className={styles.section}>
            <SectionTitle
              icon={Building2}
              step="STEP 03–04 · CANDIDATE SIGNALS"
              title="候选标的四维信号卡"
              desc="卡脖子定位、估值水位、资本信号与机构关注度四项分开判断；行情已回填，产业结论仍需核验。"
            />
            {analysis.candidates.length ? (
              <div className={styles.candidateGrid}>
                {analysis.candidates.map((candidate, index) => (
                  <article key={`${candidate.name}-${candidate.symbol}-${index}`} className={styles.candidateCard}>
                    <div className={styles.candidateHead}>
                      <div>
                        <span className={styles.marketLabel}>{candidate.market}</span>
                        <h4>{candidate.name} <small>{candidate.symbol}</small></h4>
                        <p>{candidate.node} · {candidate.position}</p>
                      </div>
                      <span className={`${styles.verdictTag} ${styles[`tag_${verdictTone(candidate.verdict)}`]}`}>{candidate.verdict}</span>
                    </div>

                    <div className={styles.liveQuote}>
                      {candidate.quote ? (
                        <>
                          <QuoteRow label="价格" tone={Number(candidate.quote.changePct) >= 0 ? 'up' : 'down'}>
                            {formatNumber(candidate.quote.price, 2)} {candidate.quote.currency || ''}
                          </QuoteRow>
                          <QuoteRow label="涨跌" tone={Number(candidate.quote.changePct) >= 0 ? 'up' : 'down'}>{formatPct(candidate.quote.changePct)}</QuoteRow>
                          <QuoteRow label="PE / PB">{formatNumber(candidate.quote.pe, 2)} / {formatNumber(candidate.quote.pb, 2)}</QuoteRow>
                          <QuoteRow label="市值">{formatMarketCap(candidate.quote.marketCap, candidate.quote.currency)}</QuoteRow>
                          <p><Database size={12} /> {formatTime(candidate.quote.asOf)} · {candidate.dataStatus}</p>
                        </>
                      ) : (
                        <p><AlertTriangle size={12} /> {candidate.dataStatus}</p>
                      )}
                    </div>

                    <div className={styles.fourSignals}>
                      <div><span>卡脖子定位</span><p>{candidate.signals.chokePosition || '数据不足'}</p></div>
                      <div><span>估值水位</span><p>{candidate.signals.valuation}</p></div>
                      <div><span>资本信号</span><p>{candidate.signals.capital}</p></div>
                      <div><span>机构关注度</span><p>{candidate.signals.institution}</p></div>
                    </div>

                    {candidate.exclusionRule ? <p className={styles.exclusion}><ShieldAlert size={13} /> 排除规则：{candidate.exclusionRule}</p> : null}
                    {candidate.risks.length ? (
                      <ul className={styles.riskList}>
                        {candidate.risks.map((risk) => <li key={risk}>{risk}</li>)}
                      </ul>
                    ) : null}
                  </article>
                ))}
              </div>
            ) : <p className={styles.empty}>本轮未形成可展示的候选标的。</p>}
          </section>
          )}

          <section className={styles.section}>
            <SectionTitle
              icon={GitBranch}
              step={isComplianceResult ? 'STEP 05 · EVIDENCE & COUNTER-EVIDENCE' : 'STEP 05 · CROSS CHECK'}
              title={isComplianceResult ? '假设支持线索与反证' : '多空双向确认'}
              desc={isComplianceResult ? '同时检查支持卡点假设的公开线索与可能推翻假设的风险，避免单边叙事。' : '真瓶颈也必须同时检查反证、拥挤与资金位置，避免只讲单边故事。'}
            />
            <div className={styles.crossGrid}>
              <article className={`${styles.signalPanel} ${styles.bullPanel}`}>
                <div className={styles.panelHead}><TrendingUp size={17} /><strong>{isComplianceResult ? '支持卡点假设的线索' : '支持瓶颈逻辑'}</strong></div>
                {analysis.crossCheck.bull.length ? <ul>{analysis.crossCheck.bull.map((item) => <li key={item}>{item}</li>)}</ul> : <p className={styles.empty}>{isComplianceResult ? '未生成支持线索。' : '未生成做多证据。'}</p>}
              </article>
              <article className={`${styles.signalPanel} ${styles.bearPanel}`}>
                <div className={styles.panelHead}><TrendingDown size={17} /><strong>{isComplianceResult ? '反证与风险' : '反证与拥挤信号'}</strong></div>
                {analysis.crossCheck.bear.length ? <ul>{analysis.crossCheck.bear.map((item) => <li key={item}>{item}</li>)}</ul> : <p className={styles.empty}>{isComplianceResult ? '未生成反证。' : '未生成反证信号。'}</p>}
              </article>
            </div>
            {!isComplianceResult && (
              <article className={styles.capitalCard}>
                <div className={styles.panelHead}><CircleDollarSign size={17} /><strong>资金面与拥挤度</strong><span>{analysis.capital.crowding}</span></div>
                <p>{analysis.capital.summary}</p>
                {analysis.capital.watch.length ? <div className={styles.tagRow}>{analysis.capital.watch.map((item) => <span key={item}>{item}</span>)}</div> : null}
              </article>
            )}
          </section>

          <section className={styles.section}>
            <SectionTitle
              icon={CalendarClock}
              step="STEP 06 · VERIFICATION"
              title={isComplianceResult ? '后续核验节点与研究观察周期' : '催化日历、观察周期与组合约束'}
              desc={isComplianceResult ? '把卡点假设拆成可核验的公开事件与观察指标；不输出组合敞口、仓位或止损建议。' : '把判断拆成未来可验证的事件，同时限制同一瓶颈环节的重复敞口。'}
            />
            <div className={styles.verifyGrid}>
              <div className={styles.catalystCard}>
                <h4><CalendarClock size={15} /> {isComplianceResult ? '未来 90 天核验节点' : '未来 90 天催化'}</h4>
                {analysis.catalysts.length ? (
                  <div className={styles.catalystList}>
                    {analysis.catalysts.map((item, index) => (
                      <div key={`${item.date}-${item.event}-${index}`}>
                        <span>{item.date}</span>
                        <div><strong>{item.event}</strong><p>{item.verification}</p></div>
                      </div>
                    ))}
                  </div>
                ) : <p className={styles.empty}>{isComplianceResult ? '暂无明确核验节点。' : '暂无明确催化事件。'}</p>}
              </div>
              <div className={styles.horizonCard}>
                <h4><Layers3 size={15} /> 研究观察周期</h4>
                <div className={styles.horizonItem}><span>{isComplianceResult ? '短期核验' : '短线'}</span><p>{analysis.horizons.short}</p></div>
                <div className={styles.horizonItem}><span>{isComplianceResult ? '中期核验' : '中线'}</span><p>{analysis.horizons.medium}</p></div>
                <div className={styles.horizonItem}><span>{isComplianceResult ? '长期跟踪' : '长线'}</span><p>{analysis.horizons.long}</p></div>
                <div className={`${styles.horizonItem} ${styles.riskItem}`}><span>{isComplianceResult ? '研究复核' : '风控'}</span><p>{analysis.horizons.riskControl}</p></div>
              </div>
            </div>
            {!isComplianceResult && (
              <div className={styles.portfolioGrid}>
                <div><Factory size={15} /><span>组合敞口</span><p>{analysis.portfolio.exposureRule}</p></div>
                <div><ShieldAlert size={15} /><span>重新评估原则</span><p>{analysis.portfolio.stopRule}</p></div>
              </div>
            )}
          </section>

          <section className={styles.sourceSection}>
            <details open={analysis.dataGaps.length > 0}>
              <summary><AlertTriangle size={16} /><strong>关键数据缺口</strong><b>{analysis.dataGaps.length}</b></summary>
              <div className={styles.gapList}>
                {analysis.dataGaps.length ? analysis.dataGaps.map((item) => <span key={item}>{item}</span>) : <span>本轮未返回额外缺口。</span>}
              </div>
            </details>
            <details>
              <summary><Database size={16} /><strong>本轮数据口径</strong></summary>
              <div className={styles.sourceBody}>
                <p>{meta?.dataNote || '候选行情来自公开接口；供应链结论属于框架推演。'}</p>
                <p>{isComplianceResult
                  ? `生成时间：${formatTime(meta?.generatedAt)} · 合规研究版（不列具体上市公司）`
                  : `生成时间：${formatTime(meta?.generatedAt)} · Skill 版本：v${meta?.skill?.version || SERENITY_SKILL.version}`}</p>
                {!isComplianceResult && <a href={SERENITY_SKILL.sourceUrl} target="_blank" rel="noreferrer">serenity-stock-choke 原仓库 <ExternalLink size={12} /></a>}
              </div>
            </details>
            <p className={styles.disclaimer}>{analysis.disclaimer}</p>
          </section>
          <RewardButton />
        </div>
      ) : null}
    </div>
  );
}

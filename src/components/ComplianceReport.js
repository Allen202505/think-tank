'use client';

function Section({ title, subtitle, children, className = '' }) {
  return (
    <section className={`cr-section ${className}`.trim()}>
      {title ? <h3 className="cr-section-title">{title}</h3> : null}
      {subtitle ? <p className="cr-section-subtitle">{subtitle}</p> : null}
      {children}
    </section>
  );
}

function BulletList({ items = [], empty = '暂无可展示内容' }) {
  const list = Array.isArray(items) ? items.filter(Boolean) : [];
  if (!list.length) return <p className="cr-muted">{empty}</p>;
  return <ul className="cr-list">{list.map((item, index) => <li key={`${item}-${index}`}>{item}</li>)}</ul>;
}

function FollowUps({ items = [], onFollowUp }) {
  const list = Array.isArray(items) ? items.filter(Boolean) : [];
  if (!list.length) return null;
  return (
    <div className="cr-followups">
      {list.map((item, index) => (
        onFollowUp ? (
          <button key={`${item}-${index}`} type="button" className="cr-followup-chip" onClick={() => onFollowUp(item)}>
            {item}
          </button>
        ) : (
          <span key={`${item}-${index}`} className="cr-followup-chip cr-followup-static">{item}</span>
        )
      ))}
    </div>
  );
}

function RoundtableReport({ result, onFollowUp }) {
  const perspectives = Array.isArray(result.perspectives) ? result.perspectives : [];
  return (
    <>
      <Section className="cr-summary-card">
        <div className="cr-kicker">大师PK · 研究版</div>
        <h2 className="cr-title">{result.title || '大师PK研究'}</h2>
        <p className="cr-data-status">{result.dataStatus || '基于公开资料整理'}</p>
        <p className="cr-summary">{result.summary || '暂无摘要。'}</p>
      </Section>

      {result.facts?.length ? (
        <Section title="已确认事实" subtitle="来自公开数据快照或研究输入">
          <BulletList items={result.facts} />
        </Section>
      ) : null}

      <div className="cr-perspective-grid">
        {perspectives.map((item) => (
          <article key={item.id || item.label} className="cr-perspective-card">
            <h3>{item.label}</h3>
            <div className="cr-perspective-block">
              <b>观察</b>
              <BulletList items={item.observations} empty="暂无明确观察" />
            </div>
            <div className="cr-perspective-block">
              <b>不确定项</b>
              <BulletList items={item.uncertainties} empty="暂未识别" />
            </div>
            <div className="cr-perspective-block">
              <b>待验证问题</b>
              <BulletList items={item.questions} empty="暂未生成" />
            </div>
          </article>
        ))}
      </div>

      {result.disagreements?.length ? (
        <Section title="分歧与张力" subtitle="不同视角对同一事实的解释差异">
          <BulletList items={result.disagreements} />
        </Section>
      ) : null}

      <div className="cr-two-col">
        <Section title="下一步核验">
          <BulletList items={result.verification} empty="暂未生成核验路径" />
        </Section>
        <Section title="数据缺口">
          <BulletList items={result.dataGaps} empty="暂未识别数据缺口" />
        </Section>
      </div>

      {result.followUps?.length ? (
        <Section title="可继续研究">
          <FollowUps items={result.followUps} onFollowUp={onFollowUp} />
        </Section>
      ) : null}
    </>
  );
}

function NewsReport({ result, onFollowUp }) {
  const facts = Array.isArray(result.eventFacts) ? result.eventFacts : [];
  const timeline = Array.isArray(result.timeline) ? result.timeline : [];
  const chain = Array.isArray(result.transmissionChain) ? result.transmissionChain : [];
  return (
    <>
      <Section className="cr-summary-card">
        <div className="cr-kicker">巴菲特的早餐 · 研究版</div>
        <h2 className="cr-title">{result.title || '巴菲特的早餐研究'}</h2>
        <p className="cr-data-status">{result.dataStatus || '基于新闻事实整理'}</p>
        <p className="cr-summary">{result.summary || '暂无摘要。'}</p>
      </Section>

      <Section title="事件事实" subtitle="区分原文确认与待核验信息">
        {facts.length ? (
          <div className="cr-fact-list">
            {facts.map((fact, index) => (
              <div key={`${fact.claim}-${index}`} className="cr-fact-row">
                <span className="cr-status-chip">{fact.status || '待核验'}</span>
                <p>{fact.claim}</p>
              </div>
            ))}
          </div>
        ) : <p className="cr-muted">暂无可确认事实。</p>}
      </Section>

      {timeline.length ? (
        <Section title="事件时间线">
          <ol className="cr-timeline">
            {timeline.map((item, index) => (
              <li key={`${item.date}-${index}`}>
                <span>{item.date || '未知'}</span>
                <p>{item.event}</p>
              </li>
            ))}
          </ol>
        </Section>
      ) : null}

      <Section title="影响链条" subtitle="仅描述可能的影响机制，不代表确定结果">
        {chain.length ? (
          <div className="cr-chain-grid">
            {chain.map((item, index) => (
              <article key={`${item.layer}-${index}`} className="cr-chain-card">
                <div className="cr-chain-head">
                  <b>{item.layer || '影响环节'}</b>
                  <span className="cr-status-chip">{item.status || '待核验'}</span>
                </div>
                <p>{item.mechanism}</p>
              </article>
            ))}
          </div>
        ) : <p className="cr-muted">暂未生成影响链条。</p>}
      </Section>

      <div className="cr-two-col">
        <Section title="关键不确定性">
          <BulletList items={result.uncertainties} empty="暂未识别" />
        </Section>
        <Section title="风险点">
          <BulletList items={result.risks} empty="暂未识别" />
        </Section>
      </div>

      <div className="cr-two-col">
        <Section title="下一步核验">
          <BulletList items={result.verification} empty="暂未生成核验路径" />
        </Section>
        <Section title="数据缺口">
          <BulletList items={result.dataGaps} empty="暂未识别数据缺口" />
        </Section>
      </div>

      {result.followUps?.length ? (
        <Section title="可继续研究">
          <FollowUps items={result.followUps} onFollowUp={onFollowUp} />
        </Section>
      ) : null}
    </>
  );
}

function FundamentalReport({ result, onFollowUp }) {
  const highlights = Array.isArray(result.financialHighlights) ? result.financialHighlights : [];
  return (
    <>
      <Section className="cr-summary-card">
        <div className="cr-kicker">基础面研究</div>
        <h2 className="cr-title">{result.stockName || '基础面研究'}<span className="cr-symbol">{result.symbol ? ` · ${result.symbol}` : ''}</span></h2>
        <p className="cr-data-status">{result.dataStatus || '基于公开资料整理'}{result.dataAsOf ? ` · 数据整理日期 ${result.dataAsOf}` : ''}</p>
        <p className="cr-summary">{result.summary || '暂无摘要。'}</p>
      </Section>

      <Section title="商业模式与收入来源">
        <p className="cr-paragraph">{result.businessModel || '暂无内容。'}</p>
      </Section>

      <Section title="财务指标摘要" subtitle="只展示口径和变化，不做综合评分">
        {highlights.length ? (
          <div className="cr-metric-grid">
            {highlights.map((item, index) => (
              <article key={`${item.metric}-${index}`} className="cr-metric-card">
                <span>{item.metric}</span>
                <strong>{item.value || '—'}</strong>
                <p>{item.trend || '待核验'}</p>
                <small>{item.note || '口径待核验'}</small>
              </article>
            ))}
          </div>
        ) : <p className="cr-muted">暂无结构化财务指标。</p>}
      </Section>

      <div className="cr-two-col">
        <Section title="现金流与资产负债">
          <BulletList items={result.cashFlowAndBalance} empty="暂无数据" />
        </Section>
        <Section title="竞争优势与竞争格局">
          <BulletList items={result.moatAndCompetition} empty="暂无数据" />
        </Section>
      </div>

      <div className="cr-two-col">
        <Section title="行业与周期">
          <BulletList items={result.industryAndCycle} empty="暂无数据" />
        </Section>
        <Section title="治理与资本配置">
          <BulletList items={result.governanceAndCapitalAllocation} empty="暂无数据" />
        </Section>
      </div>

      <div className="cr-two-col">
        <Section title="估值位置" subtitle="历史分位与口径，不构成买卖判断">
          <BulletList items={result.valuationContext} empty="暂无估值数据" />
        </Section>
        <Section title="主要风险与反证">
          <BulletList items={result.risks} empty="暂无风险项" />
        </Section>
      </div>

      <div className="cr-two-col">
        <Section title="待核验事项">
          <BulletList items={result.verification} empty="暂无核验项" />
        </Section>
        <Section title="数据缺口">
          <BulletList items={result.dataGaps} empty="暂无数据缺口" />
        </Section>
      </div>

      {result.followUps?.length ? (
        <Section title="可继续研究">
          <FollowUps items={result.followUps} onFollowUp={onFollowUp} />
        </Section>
      ) : null}

      {result.dataCard ? (
        <details className="cr-data-details">
          <summary>查看系统数据快照（原始口径）</summary>
          <pre>{result.dataCard}</pre>
        </details>
      ) : null}
    </>
  );
}

function SupplyChainReport({ result, onFollowUp }) {
  const chain = Array.isArray(result.chain) ? result.chain : [];
  return (
    <>
      <Section className="cr-summary-card">
        <div className="cr-kicker">供应链瓶颈分析 · 研究版</div>
        <h2 className="cr-title">{result.title || '供应链瓶颈研究'}</h2>
        <p className="cr-data-status">产业结构与待核验路径 · 不列具体上市公司，不做投资排序</p>
        <p className="cr-summary">{result.summary || '暂无摘要。'}</p>
      </Section>

      <Section title="产业链层级" subtitle="环节、可能卡点假设与对应证据">
        {chain.length ? (
          <div className="cr-chain-stack">
            {chain.map((item, index) => (
              <article key={`${item.layer}-${index}`} className="cr-chain-layer">
                <div className="cr-chain-layer-head">
                  <span>{String(index + 1).padStart(2, '0')}</span>
                  <h4>{item.layer}</h4>
                </div>
                {item.nodes?.length ? (
                  <div className="cr-tag-list">
                    {item.nodes.map((node, nodeIndex) => <span key={`${node}-${nodeIndex}`}>{node}</span>)}
                  </div>
                ) : null}
                <p className="cr-paragraph">{item.role}</p>
                <div className="cr-chain-detail-grid">
                  <div><b>卡点假设</b><BulletList items={item.chokepointsToVerify} empty="暂无" /></div>
                  <div><b>需核验证据</b><BulletList items={item.evidenceToVerify} empty="暂无" /></div>
                  <div><b>误判与替代风险</b><BulletList items={item.risks} empty="暂无" /></div>
                </div>
              </article>
            ))}
          </div>
        ) : <p className="cr-muted">暂未生成产业链层级。</p>}
      </Section>

      <div className="cr-two-col">
        <Section title="关键判断问题">
          <BulletList items={result.bottleneckQuestions} empty="暂无问题" />
        </Section>
        <Section title="核验路径">
          <BulletList items={result.verificationPlan} empty="暂无核验路径" />
        </Section>
      </div>

      <div className="cr-two-col">
        <Section title="框架性风险">
          <BulletList items={result.risks} empty="暂无风险项" />
        </Section>
        <Section title="数据缺口">
          <BulletList items={result.dataGaps} empty="暂无数据缺口" />
        </Section>
      </div>

      {result.followUps?.length ? (
        <Section title="可继续研究">
          <FollowUps items={result.followUps} onFollowUp={onFollowUp} />
        </Section>
      ) : null}
    </>
  );
}

export default function ComplianceReport({ kind, result, onFollowUp }) {
  if (!result || typeof result !== 'object') return null;
  if (kind === 'roundtable') return <RoundtableReport result={result} onFollowUp={onFollowUp} />;
  if (kind === 'news') return <NewsReport result={result} onFollowUp={onFollowUp} />;
  if (kind === 'fundamental') return <FundamentalReport result={result} onFollowUp={onFollowUp} />;
  if (kind === 'supply') return <SupplyChainReport result={result} onFollowUp={onFollowUp} />;
  return null;
}

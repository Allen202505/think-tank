'use client';

import { useCallback, useState } from 'react';
import ModuleHero from './ModuleHero';
import ComplianceReport from './ComplianceReport';
import { consumeFree, ensureAiReady, getAiConfig } from '../lib/aiGate';

const EXAMPLES = [
  '分析贵州茅台的商业模式、现金流和主要风险',
  '从价值、质量、风险与行业视角拆解高股息策略的边界',
  '研究一家制造业公司的应收、存货和经营现金流关系',
];

export default function ComplianceRoundtable() {
  const [question, setQuestion] = useState('');
  const [result, setResult] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const submit = useCallback(async (override) => {
    const q = String(typeof override === 'string' ? override : question).trim();
    if (!q || loading) return;
    if (!ensureAiReady()) return;
    consumeFree();
    setQuestion(q);
    setError('');
    setResult(null);
    setLoading(true);
    try {
      const res = await fetch('/api/compliance/roundtable', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ question: q, aiConfig: getAiConfig() }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || data.ok === false) throw new Error(data.error || '研究整理失败，请稍后重试');
      setResult(data.result);
    } catch (e) {
      setError(e.message || '研究整理失败，请稍后重试');
    } finally {
      setLoading(false);
    }
  }, [question, loading]);

  const clear = () => {
    if (loading) return;
    setQuestion('');
    setResult(null);
    setError('');
  };

  return (
    <div className="mg-workspace-wrap compliance-workbench" data-testid="compliance-roundtable">
      <ModuleHero
        iconId="ask"
        kicker="MASTER PK · RESEARCH EDITION"
        title="大师PK"
        description="合规研究版：从价值、质量、风险和行业/宏观四个视角整理事实、分歧与待验证问题。不输出买卖裁决、目标价、仓位或收益预测。"
      />

      <section className="mg-card cr-form-card">
        <div className="mg-card-label">输入公司、行业或研究问题</div>
        <textarea
          className="mg-input cr-textarea"
          rows={4}
          value={question}
          onChange={(e) => setQuestion(e.target.value)}
          onKeyDown={(e) => { if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) { e.preventDefault(); submit(); } }}
          placeholder="例如：分析贵州茅台的商业模式、现金流和主要风险。不要问能不能买、目标价或仓位。"
          disabled={loading}
        />
        <div className="compliance-example-list">
          {EXAMPLES.map((item) => (
            <button key={item} type="button" className="compliance-example-chip" onClick={() => setQuestion(item)} disabled={loading}>{item}</button>
          ))}
        </div>
        <div className="mg-foot compliance-assistant-foot">
          <button type="button" className="mg-btn compliance-assistant-clear" onClick={clear} disabled={loading || (!question && !result && !error)}>清空</button>
          <button type="button" className="mg-btn" onClick={() => submit()} disabled={loading || !question.trim()}>
            {loading ? '正在研究…' : '开始研究'}
          </button>
        </div>
      </section>

      {error ? <div className="mg-error cr-error" role="alert">⚠ {error}</div> : null}
      {loading ? <div className="mg-loading cr-loading" role="status"><span>正在读取公开数据并整理多视角研究…</span></div> : null}
      {!loading && !result && !error ? (
        <div className="compliance-assistant-empty">大师PK研究结果会按“事实 → 四个视角 → 分歧 → 待验证问题”展示，不形成买卖裁决。</div>
      ) : null}
      {!loading && result ? (
        <div className="cr-report" aria-live="polite">
          <ComplianceReport kind="roundtable" result={result} onFollowUp={(text) => { setQuestion(text); window.scrollTo({ top: 0, behavior: 'smooth' }); }} />
        </div>
      ) : null}
    </div>
  );
}

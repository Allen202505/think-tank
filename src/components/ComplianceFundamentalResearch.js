'use client';

import { useCallback, useState } from 'react';
import ModuleHero from './ModuleHero';
import ComplianceReport from './ComplianceReport';
import { consumeFree, ensureAiReady, getAiConfig } from '../lib/aiGate';

export default function ComplianceFundamentalResearch() {
  const [symbol, setSymbol] = useState('');
  const [note, setNote] = useState('');
  const [result, setResult] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const submit = useCallback(async (overrideSymbol) => {
    const input = String(typeof overrideSymbol === 'string' ? overrideSymbol : symbol).trim();
    if (!input || loading) return;
    if (!ensureAiReady()) return;
    consumeFree();
    setSymbol(input);
    setError('');
    setResult(null);
    setLoading(true);
    try {
      const res = await fetch('/api/compliance/fundamental', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ symbol: input, note: note.trim(), aiConfig: getAiConfig() }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || data.ok === false) throw new Error(data.error || '基础面研究失败，请稍后重试');
      setResult(data.result);
    } catch (e) {
      setError(e.message || '基础面研究失败，请稍后重试');
    } finally {
      setLoading(false);
    }
  }, [symbol, note, loading]);

  const clear = () => {
    if (loading) return;
    setSymbol('');
    setNote('');
    setResult(null);
    setError('');
  };

  return (
    <div className="mg-workspace-wrap compliance-workbench" data-testid="compliance-fundamental">
      <ModuleHero
        iconId="fundamental"
        kicker="COMPANY · FUNDAMENTAL RESEARCH"
        title="基础面研究"
        description="围绕商业模式、财务数据、现金流、竞争格局、治理与风险做事实导向研究。不评分、不推荐、不给买卖价、目标价或上涨空间。"
      />

      <section className="mg-card cr-form-card">
        <div className="mg-card-label">输入公司名称或股票代码</div>
        <div className="cr-input-row">
          <input
            className="mg-input mg-input-line"
            value={symbol}
            onChange={(e) => setSymbol(e.target.value)}
            onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); submit(); } }}
            placeholder="例如：贵州茅台 / 600519 / 中盐化工"
            disabled={loading}
          />
          <button type="button" className="mg-btn" onClick={() => submit()} disabled={loading || !symbol.trim()}>
            {loading ? '正在研究…' : '开始研究'}
          </button>
        </div>
        <textarea
          className="mg-input"
          rows={3}
          value={note}
          onChange={(e) => setNote(e.target.value)}
          placeholder="补充关注点（可选）：例如现金流质量、应收账款、存货、资本开支、治理与分红。不要填写买卖判断或目标价要求。"
          disabled={loading}
        />
        <div className="mg-foot compliance-assistant-foot">
          <button type="button" className="mg-btn compliance-assistant-clear" onClick={clear} disabled={loading || (!symbol && !note && !result && !error)}>清空</button>
        </div>
      </section>

      {error ? <div className="mg-error cr-error" role="alert">⚠ {error}</div> : null}
      {loading ? <div className="mg-loading cr-loading" role="status"><span>正在读取公开行情与财务数据，整理基础面事实…</span></div> : null}
      {!loading && !result && !error ? (
        <div className="compliance-assistant-empty">输出包含商业模式、财务指标、现金流、竞争格局、治理、估值位置、风险和数据缺口。</div>
      ) : null}
      {!loading && result ? (
        <div className="cr-report" aria-live="polite">
          <ComplianceReport kind="fundamental" result={result} onFollowUp={(text) => { setNote(text); window.scrollTo({ top: 0, behavior: 'smooth' }); }} />
        </div>
      ) : null}
    </div>
  );
}

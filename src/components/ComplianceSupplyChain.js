'use client';

import { useCallback, useState } from 'react';
import ModuleHero from './ModuleHero';
import ComplianceReport from './ComplianceReport';
import { consumeFree, ensureAiReady, getAiConfig } from '../lib/aiGate';

const EXAMPLES = ['AI 算力链', '半导体设备', '电力设备与电网', '创新药产业链'];

export default function ComplianceSupplyChain() {
  const [industry, setIndustry] = useState('');
  const [focus, setFocus] = useState('');
  const [result, setResult] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const submit = useCallback(async (override) => {
    const input = String(typeof override === 'string' ? override : industry).trim();
    if (!input || loading) return;
    if (!ensureAiReady()) return;
    consumeFree();
    setIndustry(input);
    setError('');
    setResult(null);
    setLoading(true);
    try {
      const res = await fetch('/api/compliance/supply-chain', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ industry: input, focus: focus.trim(), aiConfig: getAiConfig() }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || data.ok === false) throw new Error(data.error || '产业链整理失败，请稍后重试');
      setResult(data.result);
    } catch (e) {
      setError(e.message || '产业链整理失败，请稍后重试');
    } finally {
      setLoading(false);
    }
  }, [industry, focus, loading]);

  const clear = () => {
    if (loading) return;
    setIndustry('');
    setFocus('');
    setResult(null);
    setError('');
  };

  return (
    <div className="mg-workspace-wrap compliance-workbench" data-testid="compliance-supply-chain">
      <ModuleHero
        iconId="supply-chain"
        kicker="SUPPLY CHAIN · RESEARCH EDITION"
        title="供应链瓶颈分析"
        description="合规研究版：梳理上游、中游、下游环节、可能的卡点假设和核验路径。不列具体上市公司，不做真瓶颈排名、候选标的或组合建议。"
      />

      <section className="mg-card cr-form-card">
        <div className="mg-card-label">输入产业链、板块或行业名称</div>
        <div className="cr-input-row">
          <input
            className="mg-input mg-input-line"
            value={industry}
            onChange={(e) => setIndustry(e.target.value)}
            onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); submit(); } }}
            placeholder="例如：AI 算力链 / 半导体设备 / 电力设备"
            disabled={loading}
          />
          <button type="button" className="mg-btn" onClick={() => submit()} disabled={loading || industry.trim().length < 2}>
            {loading ? '正在梳理…' : '生成地图'}
          </button>
        </div>
        <input
          className="mg-input mg-input-line"
          value={focus}
          onChange={(e) => setFocus(e.target.value)}
          placeholder="重点方向（可选）：例如上游材料、设备、认证壁垒、产能周期、政策约束"
          disabled={loading}
        />
        <div className="compliance-example-list">
          {EXAMPLES.map((item) => (
            <button key={item} type="button" className="compliance-example-chip" onClick={() => setIndustry(item)} disabled={loading}>{item}</button>
          ))}
        </div>
        <div className="mg-foot compliance-assistant-foot">
          <button type="button" className="mg-btn compliance-assistant-clear" onClick={clear} disabled={loading || (!industry && !focus && !result && !error)}>清空</button>
        </div>
      </section>

      {error ? <div className="mg-error cr-error" role="alert">⚠ {error}</div> : null}
      {loading ? <div className="mg-loading cr-loading" role="status"><span>正在整理产业链层级、卡点假设和待核验证据…</span></div> : null}
      {!loading && !result && !error ? (
        <div className="compliance-assistant-empty">输出包含产业链层级、环节作用、卡点假设、核验证据、误判风险与数据缺口。</div>
      ) : null}
      {!loading && result ? (
        <div className="cr-report" aria-live="polite">
          <ComplianceReport kind="supply" result={result} onFollowUp={(text) => { setFocus(text); window.scrollTo({ top: 0, behavior: 'smooth' }); }} />
        </div>
      ) : null}
    </div>
  );
}

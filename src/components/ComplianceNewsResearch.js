'use client';

import { useCallback, useState } from 'react';
import ModuleHero from './ModuleHero';
import ComplianceReport from './ComplianceReport';
import { consumeFree, ensureAiReady, getAiConfig } from '../lib/aiGate';

const EXAMPLES = [
  {
    label: '示例：产能政策',
    news: '某行业协会发布通知，提示部分上游材料短期供需可能发生变化，具体产能、价格和落地时间仍待官方数据确认。',
  },
  {
    label: '示例：公司公告',
    news: '某公司发布公告称拟扩大一条生产线，项目尚需履行审批程序，建设周期、资金来源和达产时间以正式公告为准。',
  },
];

export default function ComplianceNewsResearch() {
  const [news, setNews] = useState('');
  const [focus, setFocus] = useState('');
  const [result, setResult] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const submit = useCallback(async (override) => {
    const raw = typeof override === 'string' ? override : news;
    const text = String(raw || '').trim();
    if (!text || loading) return;
    if (!ensureAiReady()) return;
    consumeFree();
    setNews(text);
    setError('');
    setResult(null);
    setLoading(true);
    try {
      const res = await fetch('/api/compliance/news-research', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ news: text, focus: focus.trim(), aiConfig: getAiConfig() }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || data.ok === false) throw new Error(data.error || '资讯整理失败，请稍后重试');
      setResult(data.result);
    } catch (e) {
      setError(e.message || '资讯整理失败，请稍后重试');
    } finally {
      setLoading(false);
    }
  }, [news, focus, loading]);

  const clear = () => {
    if (loading) return;
    setNews('');
    setFocus('');
    setResult(null);
    setError('');
  };

  return (
    <div className="mg-workspace-wrap compliance-workbench" data-testid="compliance-news">
      <ModuleHero
        iconId="breakfast"
        kicker="BUFFETT'S BREAKFAST · RESEARCH EDITION"
        title="巴菲特的早餐"
        description="合规研究版：把新闻或公告拆成事实、时间线、影响链、风险和待验证问题。不输出受益股、机会候选、买点、止损或持仓周期。"
      />

      <section className="mg-card cr-form-card">
        <div className="mg-card-label">粘贴新闻正文，或输入一个新闻链接</div>
        <textarea
          className="mg-input cr-textarea"
          rows={6}
          value={news}
          onChange={(e) => setNews(e.target.value)}
          placeholder="粘贴新闻正文或公告内容；也可以只输入 http(s) 新闻链接。内容越完整，事实拆解越可靠。"
          disabled={loading}
        />
        <input
          className="mg-input mg-input-line"
          value={focus}
          onChange={(e) => setFocus(e.target.value)}
          placeholder="想重点看什么（可选）：例如事实核实、影响链条、风险与待验证问题"
          disabled={loading}
        />
        <div className="compliance-example-list">
          {EXAMPLES.map((item) => (
            <button key={item.label} type="button" className="compliance-example-chip" onClick={() => setNews(item.news)} disabled={loading}>{item.label}</button>
          ))}
        </div>
        <div className="mg-foot compliance-assistant-foot">
          <button type="button" className="mg-btn compliance-assistant-clear" onClick={clear} disabled={loading || (!news && !result && !error)}>清空</button>
          <button type="button" className="mg-btn" onClick={() => submit()} disabled={loading || !news.trim()}>
            {loading ? '正在拆解…' : '开始穿透'}
          </button>
        </div>
      </section>

      {error ? <div className="mg-error cr-error" role="alert">⚠ {error}</div> : null}
      {loading ? <div className="mg-loading cr-loading" role="status"><span>正在核对事实、梳理时间线并标记待验证项…</span></div> : null}
      {!loading && !result && !error ? (
        <div className="compliance-assistant-empty">输出包含事件事实、时间线、影响链条、不确定性、风险与核验路径。</div>
      ) : null}
      {!loading && result ? (
        <div className="cr-report" aria-live="polite">
          <ComplianceReport kind="news" result={result} onFollowUp={(text) => { setFocus(text); window.scrollTo({ top: 0, behavior: 'smooth' }); }} />
        </div>
      ) : null}
    </div>
  );
}

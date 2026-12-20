'use client';

import { useCallback, useState } from 'react';
import ModuleHero from './ModuleHero';
import { consumeFree, ensureAiReady, getAiConfig } from '../lib/aiGate';

export default function ComplianceResearchAssistant({ t }) {
  const [question, setQuestion] = useState('');
  const [answer, setAnswer] = useState('');
  const [lastQuestion, setLastQuestion] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const examples = t('complianceAssistantExamples');
  const exampleList = Array.isArray(examples) ? examples : [];

  const submit = useCallback(async (override) => {
    const raw = typeof override === 'string' ? override : question;
    const q = String(raw || '').trim();
    if (!q || loading) return;
    if (!ensureAiReady()) return;
    consumeFree();
    setQuestion(q);
    setLastQuestion(q);
    setAnswer('');
    setError('');
    setLoading(true);
    try {
      const res = await fetch('/api/compliance/assistant', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ question: q, aiConfig: getAiConfig() }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || data.ok === false) throw new Error(data.error || '整理失败，请稍后重试');
      const nextAnswer = String(data?.result?.answer || '').trim();
      if (!nextAnswer) throw new Error('本次未返回有效内容，请换个问法重试');
      setAnswer(nextAnswer);
    } catch (e) {
      setError(e.message || '整理失败，请稍后重试');
    } finally {
      setLoading(false);
    }
  }, [question, loading]);

  const clear = () => {
    if (loading) return;
    setQuestion('');
    setAnswer('');
    setLastQuestion('');
    setError('');
  };

  return (
    <div className="mg-workspace-wrap compliance-assistant" data-testid="compliance-assistant">
      <ModuleHero
        iconId="ask"
        kicker={t('complianceAssistantKicker')}
        title={t('complianceAssistantTitle')}
        description={t('complianceAssistantDesc')}
      />

      <section className="mg-card compliance-assistant-card">
        <div className="mg-card-label">{t('complianceAssistantScope')}</div>
        <textarea
          className="mg-input compliance-assistant-input"
          rows={4}
          value={question}
          onChange={(e) => setQuestion(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) {
              e.preventDefault();
              submit();
            }
          }}
          placeholder={t('complianceAssistantPlaceholder')}
          disabled={loading}
        />
        {exampleList.length > 0 && (
          <div className="compliance-example-list" aria-label="示例问题">
            {exampleList.map((item) => (
              <button
                key={item}
                type="button"
                className="compliance-example-chip"
                onClick={() => submit(item)}
                disabled={loading}
              >
                {item}
              </button>
            ))}
          </div>
        )}
        <div className="mg-foot compliance-assistant-foot">
          <button type="button" className="mg-btn compliance-assistant-clear" onClick={clear} disabled={loading || (!question && !answer && !error)}>
            {t('complianceAssistantClear')}
          </button>
          <button type="button" className="mg-btn" onClick={() => submit()} disabled={loading || !question.trim()}>
            {loading ? t('complianceAssistantLoading') : t('complianceAssistantSubmit')}
          </button>
        </div>
      </section>

      {error && <div className="mg-error compliance-assistant-error" role="alert">⚠ {error}</div>}

      {loading && (
        <div className="mg-loading compliance-assistant-loading" role="status">
          <span>{t('complianceAssistantLoading')}</span>
        </div>
      )}

      {!loading && answer && (
        <section className="mg-card compliance-answer-card" aria-live="polite" data-testid="compliance-assistant-answer">
          {lastQuestion && <div className="compliance-answer-question">Q：{lastQuestion}</div>}
          <div className="compliance-answer-body">{answer}</div>
        </section>
      )}

      {!loading && !answer && !error && (
        <div className="compliance-assistant-empty">{t('complianceAssistantEmpty')}</div>
      )}
    </div>
  );
}

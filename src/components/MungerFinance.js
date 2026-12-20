'use client';

import { useState, useCallback, useRef, useEffect } from 'react';
import { MasterAvatar } from './ui';
import { findMasterById } from '../lib/breakfast';
import { useDrawerResize } from '../lib/drawerResize';
import { ensureAiReady, consumeFree, getAiConfig } from '../lib/aiGate';
import { membershipFetch, newChargeKey } from '../lib/membershipClient';
import ModuleHero from './ModuleHero';
import Dice3D from './Dice3D';
import FinancialDiagnosisChecklist from './FinancialDiagnosisChecklist';
import RewardButton from './RewardButton';
import { readJsonCache, researchCacheTtlMs, writeJsonCache } from '../lib/browserCache.mjs';
import { useComplianceMode } from './ComplianceModeProvider';

function renderInline(text, keyBase) {
  const normalized = String(text || '').replace(/\*\*\*/g, '**');
  const parts = normalized.split(/\*\*([\s\S]+?)\*\*/g);
  return parts.map((p, i) => (i % 2 === 1 ? <strong key={`${keyBase}-${i}`}>{p}</strong> : String(p).replace(/\*\*/g, '')));
}

// 长段落按句末标点兜底断行（AI 忘记分段时的兜底，避免整段挤成一坨）
function breakSentences(line) {
  if (line.length <= 70 || !/[。！？]/.test(line)) return [line];
  const parts = line.split(/(?<=[。！？])\s*/).map((s) => s.trim()).filter(Boolean);
  return parts.length > 1 ? parts : [line];
}

// 内联：**加粗**
function inlineRich(seg) {
  const normalized = String(seg || '').replace(/\*\*\*/g, '**');
  const parts = normalized.split(/\*\*([\s\S]+?)\*\*/g);
  return parts.map((p, i) => (i % 2 === 1 ? <strong key={i}>{p}</strong> : String(p).replace(/\*\*/g, '')));
}
// 块级：保留换行/列表/【标题】，用于举手提问抽屉内的大师回复
function renderRich(text) {
  const lines = String(text || '').split('\n');
  const out = [];
  let list = [];
  const flush = () => { if (list.length) { out.push(<ul key={out.length} className="explain-list">{list}</ul>); list = []; } };
  for (const raw of lines) {
    const line = raw.trim();
    if (!line) { flush(); continue; }
    const marker = line.match(/^【(.+?)】$/);
    if (marker) { flush(); out.push(<div key={out.length} className="explain-inline-head">{marker[1]}</div>); continue; }
    if (/^[-*_]{3,}$/.test(line)) { flush(); out.push(<div key={out.length} className="markdown-hr" />); continue; }
    const bullet = line.match(/^[-*•]\s+(.*)/);
    if (bullet) { list.push(<li key={list.length}>{inlineRich(bullet[1])}</li>); continue; }
    flush();
    const numbered = line.match(/^\d+[.、)]\s+(.*)/);
    const text = numbered ? numbered[1] : line;
    const chunks = breakSentences(text);
    out.push(
      <p key={out.length} className="explain-text">
        {chunks.map((c, j) => (j === 0 ? inlineRich(c) : [<br key={`br-${j}`} />, inlineRich(c)]))}
      </p>
    );
  }
  flush();
  return out;
}

const MUNGER_STATE_KEY = 'thinktank_munger_state';

export default function MungerFinance() {
  const drawerResize = useDrawerResize();
  const { enabled: complianceMode } = useComplianceMode();
  const baseMunger = findMasterById('munger');
  const munger = complianceMode
    ? { ...baseMunger, id: 'compliance-finance', name: '财报事实助手', title: '财务报告阅读助手', style: '中立、事实导向' }
    : baseMunger;
  const stateKey = complianceMode ? 'thinktank_munger_compliance_state' : MUNGER_STATE_KEY;
  const cacheScope = complianceMode ? 'munger-compliance' : 'munger-link';
  const [link, setLink] = useState('');
  const [note, setNote] = useState('');
  const [fileData, setFileData] = useState(null); // { base64, name }
  const [reportTab, setReportTab] = useState('link'); // link | file
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [result, setResult] = useState(null);
  const [fileName, setFileName] = useState('');

  const fileRef = useRef(null);
  const hydratedRef = useRef(false); // 恢复完成后再允许保存，避免挂载时把待恢复数据覆盖成 null

  // ── 举手提问 · 与芒格单聊浮层（样式与大师PK 一致） ──
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [drawerMsgs, setDrawerMsgs] = useState([]);
  const [drawerInput, setDrawerInput] = useState('');
  const [drawerLoading, setDrawerLoading] = useState(false);
  const [drawerError, setDrawerError] = useState('');
  const drawerBodyRef = useRef(null);
  useEffect(() => {
    if (drawerBodyRef.current) drawerBodyRef.current.scrollTop = drawerBodyRef.current.scrollHeight;
  }, [drawerMsgs, drawerLoading]);

  const openDrawer = useCallback((initialQuestion) => {
    setDrawerOpen(true);
    setDrawerInput('');
    setDrawerError('');
    if (initialQuestion) sendDrawer(initialQuestion);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [drawerLoading, result]);

  // 财报结果变化时才重置会话；关闭再打开同一份财报则保留追问内容
  const drawerReportRef = useRef(null);
  useEffect(() => {
    if (drawerReportRef.current !== result?.content) {
      drawerReportRef.current = result?.content;
      setDrawerMsgs([]);
    }
  }, [result?.content]);

  // 财报结果持久化：刷新/重开页面后恢复最近一次解读（不清空浏览器就一直在）
  useEffect(() => {
    try {
      const raw = localStorage.getItem(stateKey);
      if (raw) {
        const s = JSON.parse(raw);
        if (s && s.result && typeof s.result === 'object') setResult(s.result);
        if (s && typeof s.note === 'string') setNote(s.note);
        if (s && typeof s.fileName === 'string') setFileName(s.fileName);
        if (s && (s.reportTab === 'link' || s.reportTab === 'file')) setReportTab(s.reportTab);
      }
    } catch (e) { /* 恢复失败不影响 */ }
    const t = setTimeout(() => { hydratedRef.current = true; }, 0);
    return () => clearTimeout(t);
  }, [stateKey]);
  useEffect(() => {
    if (!hydratedRef.current) return; // 待恢复完成后再保存
    try { localStorage.setItem(stateKey, JSON.stringify({ result, note, fileName, reportTab })); } catch (e) { /* ignore */ }
  }, [result, note, fileName, reportTab, stateKey]);

  const sendDrawer = useCallback(async (raw) => {
    const msg = String(raw || drawerInput || '').trim();
    if (!msg || drawerLoading || !result) return;
    if (!ensureAiReady()) return;
    setDrawerInput('');
    setDrawerError('');
    setDrawerMsgs((prev) => [...prev, { role: 'user', text: msg }]);
    setDrawerLoading(true);
    try {
      const res = await membershipFetch('/api/munger', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ mode: 'followup', question: msg, report: note, prevContent: result.content, diagnosis: result.diagnosis || null, chargeKey: newChargeKey('munger-followup'), aiConfig: getAiConfig() }),
      });
      const data = await res.json();
      if (!res.ok || data.error) throw new Error(data.error || '追问失败，请重试');
      setDrawerMsgs((prev) => [...prev, { role: 'master', text: data.result.content }]);
    } catch (e) {
      const msg = String((e && e.message) || e || '');
      setDrawerError(/failed to fetch|network|load|timed? ?out|econn|reset/i.test(msg) ? '网络异常或连接超时，请重试' : (msg || '追问失败，请重试'));
    } finally {
      setDrawerLoading(false);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [drawerInput, drawerLoading, result]);

  const closeDrawer = () => {
    setDrawerOpen(false);
    setDrawerInput('');
    setDrawerError('');
  };

  // 附件：文本类读进输入框确认；PDF 直接上传解析并解读
  const onFile = async (e) => {
    const file = e.target.files && e.target.files[0];
    e.target.value = '';
    if (!file) return;
    if (file.size > 8 * 1024 * 1024) { setError('附件过大，请控制在 8MB 以内'); return; }
    setFileName(file.name);
    setError('');
    const b64 = await new Promise((resolve, reject) => {
      const r = new FileReader();
      r.onload = () => resolve(String(r.result || '').split(',')[1] || '');
      r.onerror = reject;
      r.readAsDataURL(file);
    });
    setFileData({ base64: b64, name: file.name });
    setFileName(file.name);
    setLink(''); // 二选一：选了附件就清空链接
    setError('');
  };

  // 财报解读：财报链接 或 附件上传 + 补充说明（非必填）
  const runReport = useCallback(async () => {
    if (loading) return;
    if (!link.trim() && !fileData) return;
    const cacheKey = !fileData ? `${link.trim()}::${note.trim()}` : '';
    if (cacheKey) {
      const cached = readJsonCache(cacheScope, cacheKey);
      if (cached?.value?.result) {
        setResult(cached.value.result);
        setError('');
        return;
      }
    }
    if (!ensureAiReady()) return; // 免费次数用尽且未配置 Key → 弹设置
    consumeFree();
    setLoading(true);
    setError('');
    setResult(null);
    try {
      const payload = { mode: 'report', note: note.trim(), aiConfig: getAiConfig() };
      if (fileData) {
        payload.file = fileData.base64;
        payload.filename = fileData.name;
      } else {
        payload.link = link.trim();
      }
      payload.chargeKey = newChargeKey('munger-report');
      const res = await membershipFetch('/api/munger', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      const data = await res.json();
      if (!res.ok || data.error) throw new Error(data.error || '生成失败，请重试');
      setResult(data.result);
      if (cacheKey) writeJsonCache(cacheScope, cacheKey, { result: data.result }, researchCacheTtlMs(7));
    } catch (e) {
      setError(e.message || '生成失败，请重试');
    } finally {
      setLoading(false);
    }
  }, [loading, link, note, fileData, cacheScope]);

  return (
    <div className="mg-workspace">
      <ModuleHero
        iconId="munger"
        kicker={complianceMode ? 'REPORT · FACTUAL READING' : 'REPORT · FINANCIAL FORENSICS'}
        title="芒格教你读财报"
        description={complianceMode
          ? '合规事实解读版：上传财报或公告，提取关键财务数据、会计变化与待核验问题；不提供买卖建议、目标价或收益预测。'
          : '把财报链接或附件丢给芒格，他会像讲课一样深入浅出地拆给你听，看完还能「✋ 举手提问」继续追问。'}
      />

        <div className="mg-card">
          <div className="mg-card-label">{complianceMode ? '上传财报或公告，按事实结构整理' : '把一份财报丢给芒格，他会深入浅出地讲给你听'}</div>
          <div className="mg-mode" role="group" aria-label="上传方式">
            <button type="button" className={reportTab === 'link' ? 'active' : ''} onClick={() => setReportTab('link')}>财报链接</button>
            <button type="button" className={reportTab === 'file' ? 'active' : ''} onClick={() => setReportTab('file')}>附件上传</button>
          </div>
          {reportTab === 'link' ? (
            <input
              className="mg-input mg-input-line"
              value={link}
              onChange={(e) => { setLink(e.target.value); if (e.target.value.trim()) { setFileData(null); setFileName(''); } }}
              placeholder="https://…/半年报（支持 .pdf 链接）"
            />
          ) : (
            <div className="mg-upload-row">
              <button type="button" className="mg-upload" onClick={() => fileRef.current && fileRef.current.click()} disabled={loading}>
                📎 选择文件
              </button>
              {fileName && <span className="mg-file-name">{fileName}</span>}
              <input ref={fileRef} type="file" accept=".pdf,.txt,.csv,.md,.json" hidden onChange={onFile} />
            </div>
          )}
          <textarea
            className="mg-input"
            rows={3}
            value={note}
            onChange={(e) => setNote(e.target.value)}
            placeholder="补充说明（非必填）：例如这份财报的疑点、想重点看的指标…"
          />
          <div className="mg-foot">
            <button type="button" className="mg-btn" onClick={runReport} disabled={loading || (reportTab === 'link' ? !link.trim() : !fileData)}>
              {loading ? (complianceMode ? '正在整理…' : '芒格正在解读…') : (complianceMode ? '▶ 开始整理' : '▶ 开始解读')}
            </button>
          </div>
        </div>

      {error && <div className="mg-error">⚠ {error}</div>}

      {loading && (
        <div className="mg-loading">
          <Dice3D size={40} spinning />
          <span>{complianceMode ? '正在整理财报事实…' : '芒格正在读财报…'}</span>
        </div>
      )}

      {result && !loading && (
        <div className="mg-result">
          <div className="mg-speech">
              <div className="mg-speech-head">
                {!complianceMode && <MasterAvatar master={munger} size={40} />}
                <span className="mg-speech-name">{munger.name}</span>
                <span className="mg-speech-tag">{complianceMode ? '财报事实解读' : '财报解读'}</span>
              </div>
              <div className="mg-speech-body">{renderRich(result.content)}</div>
              {Array.isArray(result.followUps) && result.followUps.length > 0 && (
                <div className="mg-followups">
                  <div className="mg-fu-label">{complianceMode ? '继续核对财报事实：' : '想深挖？点击即可举手提问芒格：'}</div>
                  {result.followUps.map((f, fi) => (
                    <button key={fi} type="button" className="mg-fu-item" onClick={() => openDrawer(f)} title="点击举手提问芒格">
                      <span className="mg-fu-ask">＋</span> {f}
                    </button>
                  ))}
                </div>
              )}
              <div className="mg-ask-row">
                <button type="button" className="mg-btn mg-ask-btn" onClick={() => openDrawer()}>{complianceMode ? '✋ 继续提问' : '✋ 举手提问'}</button>
              </div>
          </div>
        </div>
      )}

      {result && !loading && (
        <>
          <FinancialDiagnosisChecklist
            diagnosis={result.diagnosis}
            dataCard={result.dataCard}
            onAsk={openDrawer}
          />
          <RewardButton />
        </>
      )}

      {/* 举手提问 · 与芒格单聊浮层（样式与大师PK 一致） */}
      {drawerOpen && (
        <div className="drawer-overlay" onClick={closeDrawer}>
          <aside className="explain-drawer chat-drawer" style={drawerResize.style} onClick={(e) => e.stopPropagation()}>
            <div className="drawer-resize-handle" {...drawerResize.handleProps} />
            <div className="chat-drawer-head">
              {!complianceMode && <MasterAvatar master={munger} size={38} />}
              <div className="chat-drawer-title-wrap">
                <div className="chat-drawer-title">{complianceMode ? `继续询问${munger.name}` : `与 ${munger.name} 单聊`}</div>
                <div className="chat-drawer-sub">{munger.title}</div>
              </div>
              <button type="button" className="modal-close drawer-close" onClick={closeDrawer} aria-label="关闭">✕</button>
            </div>
            <div className="chat-drawer-body" ref={drawerBodyRef}>
              {result && result.content && (
                <div className="chat-drawer-context">
                  <div className="chat-drawer-context-label">{complianceMode ? '当前正在核对的财报内容：' : `你在向 ${munger.name} 请教这份财报：`}</div>
                  <div className="chat-drawer-context-body">{renderRich(result.content)}</div>
                </div>
              )}
              {drawerMsgs.map((m, i) => (
                m.role === 'user' ? (
                  <div key={i} className="chat-msg chat-user">✋ {m.text}</div>
                ) : (
                  <div key={i} className="chat-msg chat-master">
                    <div className="chat-msg-head">{munger.name}</div>
                    <div className="speech-content">{renderRich(m.text)}</div>
                  </div>
                )
              ))}
              {drawerLoading && <div className="chat-drawer-loading">{munger.name} 正在思考…</div>}
              {drawerError && <div className="mg-error">{drawerError}</div>}
            </div>
            <div className="chat-drawer-foot">
              <textarea
                className="chat-drawer-input"
                rows={2}
                placeholder={complianceMode ? '询问财务数据或原文事实…' : `向 ${munger.name} 提问…`}
                value={drawerInput}
                onChange={(e) => setDrawerInput(e.target.value)}
                onKeyDown={(e) => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); sendDrawer(); } }}
              />
              <button type="button" className="btn-reply-send chat-drawer-send" onClick={() => sendDrawer()} disabled={drawerLoading || !drawerInput.trim()}>
                {drawerLoading ? '思考中…' : '发送'}
              </button>
            </div>
          </aside>
        </div>
      )}
    </div>
  );
}

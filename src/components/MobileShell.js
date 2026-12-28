'use client';

import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { ChevronLeft, History, Search, Settings2, UserRound, X } from 'lucide-react';
import { useComplianceMode } from './ComplianceModeProvider';
import MembershipEntry from './MembershipEntry';
import { useAuth } from '../lib/authProvider';
import MobileTrial from './MobileTrial';

export default function MobileShell({ tab, onSwitch, t, theme, onToggleTheme, historyDisabled, tool, onOpenHistory, home, setHome, items, onOpenAiSettings, onOpenAuth }) {
  const { enabled: complianceMode } = useComplianceMode();
  const { user } = useAuth();
  const brandTitle = complianceMode ? t('complianceMobileBrandTitle') : t('title');

  const panel = useRef(null);
  const [outline, setOutline] = useState([]);
  const openReader = () => {
    // Collect on demand so streamed sections and cached reports are both included.
    const targets = document.querySelectorAll([
      '.discussion-container .speech-name', '.discussion-container .verdict-title',
      '.bk-dialog .bk-step-title', '.bk-dialog .bk-turn-row-head .bk-turn-row-name',
      '.mg-result .explain-inline-head', '.mg-result .fnd-card-title', '.mg-forensic-head h3',
      '.nv-answer .explain-inline-head', '.mg-workspace-wrap section h3',
    ].join(','));
    setOutline(Array.from(targets)
      .filter(el => el.getClientRects().length && el.textContent.trim())
      .map(el => ({ label: el.textContent, block: el.closest('.speech-row, .bk-turn-row, .bk-step') || el })));
    panel.current.showModal();
  };
  const [size, setSize] = useState(17);
  const positions = useRef(new Map());
  const section = home ? 'home' : tab === 'toolbox' ? tool : tab;
  const current = items.find(item => item.id === section);

  // H5 owns scroll restoration per destination. Desktop keeps native behavior.
  useEffect(() => {
    const media = window.matchMedia('(max-width: 900px)');
    const initial = window.history.scrollRestoration;
    const sync = () => {
      window.history.scrollRestoration = media.matches ? 'manual' : initial;
      panel.current?.close();
    };
    sync();
    media.addEventListener('change', sync);
    return () => {
      window.history.scrollRestoration = initial;
      media.removeEventListener('change', sync);
    };
  }, []);

  useEffect(() => {
    const restore = () => {
      if (!window.matchMedia('(max-width: 900px)').matches) return;
      const params = new URLSearchParams(window.location.search);
      const tabId = params.get('tab');
      const id = tabId === 'toolbox' ? params.get('tool') || 'fundamental' : tabId;
      panel.current?.close();
      if (items.some(item => item.id === id)) onSwitch(id, 'restore');
      else setHome(true);
    };
    window.addEventListener('popstate', restore);
    return () => window.removeEventListener('popstate', restore);
  }, [items, onSwitch, setHome]);

  const back = () => {
    if (window.history.state?.fromCatalog) {
      window.history.back();
      return;
    }
    // A deep link may be the first history entry or come from another site.
    const url = new URL(window.location.href);
    for (const key of ['tab', 'tool', 'masters', 'report', 'view', 'symbol']) url.searchParams.delete(key);
    if (section === 'company-research') url.hash = '';
    window.history.replaceState({}, '', url);
    setHome(true);
  };
  useLayoutEffect(() => {
    const mobile = window.matchMedia('(max-width: 900px)');
    const remember = () => {
      if (mobile.matches) positions.current.set(section, window.scrollY);
    };
    if (mobile.matches) window.scrollTo(0, positions.current.get(section) || 0);
    window.addEventListener('scroll', remember, { passive: true });
    return () => window.removeEventListener('scroll', remember);
  }, [section]);

  useEffect(() => {
    try {
      const stored = Number(localStorage.getItem('thinktank_read_size'));
      if ([17, 19, 21].includes(stored)) setSize(stored);
    } catch { /* local storage is optional */ }
  }, []);
  useEffect(() => {
    document.documentElement.style.setProperty('--phone-size', size + 'px');
    return () => document.documentElement.style.removeProperty('--phone-size');
  }, [size]);

  const toTop = () => window.scrollTo({ top: 0, behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth' });

  return (
    <>
      <header className="mobile-header">
        {home || tab === 'ask' ? (
          <nav className="phone-channels" aria-label="核心频道">
            <img src="/favicon.png" alt={brandTitle} width="28" height="28" />
            <button type="button" aria-current={home ? 'page' : undefined} className={home ? '' : 'phone-back'}
              onClick={home ? toTop : back}>首页</button>
            <button type="button" aria-current={!home ? 'page' : undefined} className={home ? '' : 'phone-title'}
              data-feature={home ? 'ask' : undefined} data-section={home ? undefined : 'ask'}
              onClick={home ? () => onSwitch('ask', 'push') : toTop}>大师 PK</button>
          </nav>
        ) : (
          <>
            <button type="button" className="mobile-icon-btn phone-back" onClick={back} aria-label="返回首页"><ChevronLeft size={22} />首页</button>
            <button type="button" className="phone-title" onClick={toTop} title="回到顶部" data-section={section}>
              {current?.name}
            </button>
          </>
        )}
        <div className="mobile-header-actions">
          {home && <MembershipEntry variant="mobile" />}
          {home && <button type="button" className="mobile-icon-btn" aria-label="查找功能" onClick={() => {
            const input = document.getElementById('mobile-feature-search');
            input?.focus({ preventScroll: true });
            input?.scrollIntoView({ block: 'center' });
          }}><Search size={20} /></button>}
          {!home && tab === 'ask' && <button type="button" className="mobile-icon-btn" onClick={onOpenHistory} disabled={historyDisabled} aria-label="历史对话"><History size={21} /></button>}
          <button type="button" className="mobile-icon-btn phone-aa" aria-haspopup="dialog" onClick={openReader} aria-label="阅读与账户设置">Aa</button>
        </div>
      </header>
      <MobileTrial />
      <dialog className="phone-sheet phone-settings" ref={panel} onClose={() => setOutline([])} aria-label="阅读与账户设置"
        onClick={e => { if (e.target === e.currentTarget) panel.current.close(); }}>
        <div>
          <div className="phone-row">
            <h3>阅读设置</h3>
            <button type="button" aria-label="关闭" onClick={() => panel.current.close()}><X size={20} /></button>
          </div>
          <p>正文字号</p>
          <div className="phone-sizes">
            {[17, 19, 21].map((value, i) => (
              <button type="button" key={value} aria-pressed={value === size} style={{ fontSize: value }} onClick={() => {
                setSize(value);
                try { localStorage.setItem('thinktank_read_size', String(value)); } catch { /* session only */ }
              }}>{['标准', '大', '特大'][i]}</button>
            ))}
          </div>
          <button type="button" className="phone-setting" aria-label="切换主题" onClick={onToggleTheme}>
            切换主题<span>{theme === 'dark' ? '夜间' : theme === 'light' ? '暖纸' : '纯白'} · 点击切换</span>
          </button>
          {outline.length > 0 && (
            <nav className="phone-outline" aria-label="本页目录">
              <h4>本页目录</h4>
              {outline.map(({ label, block }, i) => (
                <button type="button" key={i} onClick={() => {
                  panel.current.close();
                  block.scrollIntoView({ block: 'start' });
                }}><span>{String(i + 1).padStart(2, '0')}</span>{label}</button>
              ))}
            </nav>
          )}
          <button type="button" className="phone-setting" onClick={() => { panel.current.close(); onOpenAiSettings(); }}><Settings2 size={18} />AI 设置</button>
          <button type="button" className="phone-setting" onClick={() => { panel.current.close(); onOpenAuth(); }}><UserRound size={18} />{user ? '我的账户' : '登录 / 注册'}</button>
        </div>
      </dialog>
    </>
  );
}

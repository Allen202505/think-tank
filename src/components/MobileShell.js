'use client';

import NavIcon from './Icons';
import { useComplianceMode } from './ComplianceModeProvider';
import { useFeatureAccess } from './FeatureAccessProvider';
import { isComplianceSafeTab } from '../lib/compliancePolicy.mjs';
import MembershipEntry from './MembershipEntry';

// 移动端壳层：顶部极简 header + 底部固定 Tab（桌面端隐藏）
// 默认进入大师PK；header 提供「功能大厅」入口；底部 Tab 一键切换 核心模块。
export default function MobileShell({ tab, onSwitch, t, theme, onToggleTheme, onOpenHistory, onOpenHall, onOpenAiSettings, onOpenAuth }) {
  const { enabled: complianceMode } = useComplianceMode();
  const { features } = useFeatureAccess();
  const allItems = [
    { id: 'ask', label: t('tabAskShort') },
    { id: 'master-league', label: t('tabLeagueShort') },
    { id: 'pools', label: t('tabPoolsShort') },
    { id: 'breakfast', label: t('tabBreakfastShort') },
    // 跟踪大师动态：继续隐藏
    // { id: 'radar', label: t('tabRadarShort') },
    { id: 'industry-cycle', label: t('tabIndustryCycleShort') },
    { id: 'index-dewater', label: t('tabIndexDewaterShort') },
    { id: 'toolbox', label: t('tabToolboxShort') },
  ];
  const complianceLabels = {
    ask: t('tabComplianceAssistantShort'),
    pools: t('tabCompliancePoolsShort'),
    breakfast: t('tabComplianceBreakfastShort'),
    'industry-cycle': t('tabComplianceIndustryCycleShort'),
    'index-dewater': t('tabIndexDewaterShort'),
    toolbox: t('tabsComplianceToolbox'),
  };
  const items = complianceMode
    ? allItems.filter((it) => isComplianceSafeTab(it.id)).map((it) => ({ ...it, label: complianceLabels[it.id] || it.label }))
    : allItems.filter((it) => it.id !== 'master-league' || features.master_league);
  const brandTitle = complianceMode ? t('complianceMobileBrandTitle') : t('title');

  return (
    <>
      {/* 顶部极简 header（仅移动端显示） */}
      <header className="mobile-header">
        <button type="button" className="mobile-brand" onClick={() => onSwitch('ask')} title={brandTitle}>
          {brandTitle}
        </button>
        <div className="mobile-header-actions">
          <button type="button" className="mobile-hall-btn" onClick={onOpenHall} aria-label={t('hallTabLabel')}>
            <svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <rect x="3" y="3" width="7" height="7" rx="1.5" />
              <rect x="14" y="3" width="7" height="7" rx="1.5" />
              <rect x="3" y="14" width="7" height="7" rx="1.5" />
              <rect x="14" y="14" width="7" height="7" rx="1.5" />
            </svg>
            {t('hallTabLabel')}
          </button>
          <MembershipEntry variant="mobile" />
          <button type="button" className="mobile-icon-btn" onClick={onOpenAiSettings} title="AI 设置（API Key / 模型）" aria-label="AI 设置">
            <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M12 2 14.4 5.6 18.6 6 17 9.8 18.6 13.6 14.4 14 12 17.6 9.6 14 5.4 13.6 7 9.8 5.4 6 9.6 5.6 12 2z" /><circle cx="12" cy="10" r="2" /></svg>
          </button>
          <button type="button" className="mobile-icon-btn" onClick={onOpenAuth} title="登录 / 注册（同步我的股票池）" aria-label="登录 / 注册">
            <svg viewBox="0 0 24 24" width="17" height="17" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M12 12a5 5 0 1 0 0-10 5 5 0 0 0 0 10z" /><path d="M4 21c0-4 4-6 8-6s8 2 8 6" /></svg>
          </button>
          <button type="button" className="mobile-icon-btn" onClick={onToggleTheme} title={theme === 'dark' ? '切换亮色' : theme === 'light' ? '切换纯白' : '切换暗色'} aria-label="切换主题">
            {theme === 'dark' ? (
              <svg viewBox="0 0 24 24" width="17" height="17" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="4" /><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4" /></svg>
            ) : theme === 'light' ? (
              <svg viewBox="0 0 24 24" width="17" height="17" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" aria-hidden="true"><circle cx="12" cy="12" r="6" /><path d="M12 2v2M12 20v2M2 12h2M20 12h2" /></svg>
            ) : (
              <svg viewBox="0 0 24 24" width="17" height="17" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M21 12.8A9 9 0 1 1 11.2 3a7 7 0 0 0 9.8 9.8z" /></svg>
            )}
          </button>
        </div>
      </header>

      {/* 底部固定 Tab（仅移动端显示） */}
      <nav className="mobile-tabs" aria-label="主导航">
        {items.map((it) => (
          <button
            key={it.id}
            type="button"
            className={`mobile-tab${tab === it.id ? ' active' : ''}`}
            onClick={() => onSwitch(it.id)}
            aria-pressed={tab === it.id}
          >
            <span className="mobile-tab-icon" aria-hidden="true"><NavIcon id={it.id} size={18} /></span>
            <span className="mobile-tab-label">{it.label}</span>
          </button>
        ))}
      </nav>
    </>
  );
}

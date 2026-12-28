'use client';

import NavIcon from './Icons';
import { useComplianceMode } from './ComplianceModeProvider';
import { useFeatureAccess } from './FeatureAccessProvider';
import { isComplianceSafeTab } from '../lib/compliancePolicy.mjs';

// 左侧极简纵向 Tab 导航：黑白线性图标，默认选中大师PK
export default function SidebarNav({ tab, onSwitch, t }) {
  const { enabled: complianceMode } = useComplianceMode();
  const { features } = useFeatureAccess();
  const allItems = [
    { id: 'ask', label: t('tabsAsk') },
    { id: 'master-league', label: t('tabsLeague') },
    { id: 'pools', label: t('tabsPools') },
    { id: 'breakfast', label: t('tabsBreakfast') },
    // 跟踪大师动态：继续隐藏
    // { id: 'radar', label: t('tabsRadar') },
    { id: 'industry-cycle', label: t('tabsIndustryCycle') },
    { id: 'index-dewater', label: t('tabsIndexDewater') },
    { id: 'toolbox', label: t('tabsToolbox') },
  ];
  const complianceLabels = {
    ask: t('tabsComplianceAssistant'),
    pools: t('tabsCompliancePools'),
    breakfast: t('tabsComplianceBreakfast'),
    'industry-cycle': t('tabsComplianceIndustryCycle'),
    'index-dewater': t('tabsIndexDewater'),
    toolbox: t('tabsComplianceToolbox'),
  };
  const items = complianceMode
    ? allItems.filter((it) => isComplianceSafeTab(it.id)).map((it) => ({ ...it, label: complianceLabels[it.id] || it.label }))
    : allItems.filter((it) => it.id !== 'master-league' || features.master_league);
  return (
    <nav className="vt-nav" aria-label="主导航">
      {items.map((it) => (
        <button
          key={it.id}
          type="button"
          className={`vt-item${tab === it.id ? ' active' : ''}`}
          onClick={() => onSwitch(it.id)}
          aria-pressed={tab === it.id}
        >
          <span className="vt-icon" aria-hidden="true">
            <NavIcon id={it.id} size={18} />
          </span>
          <span className="vt-label">{it.label}</span>
        </button>
      ))}
      {!complianceMode && (
        <a className="vt-item" href="/research/index.html" style={{textDecoration: 'none'}}>
          <span className="vt-icon" aria-hidden="true"><NavIcon id="naval" size={18} /></span>
          <span className="vt-label">{t('tabsResearch')}</span>
        </a>
      )}
    </nav>
  );
}

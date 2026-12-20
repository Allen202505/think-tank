'use client';

import NavIcon from './Icons';
import { useComplianceMode } from './ComplianceModeProvider';
import { useFeatureAccess } from './FeatureAccessProvider';
import { isComplianceSafeTab } from '../lib/compliancePolicy.mjs';

// 功能大厅（移动端）：全屏浮层，核心模块入口大卡，点卡片直达对应能力
export default function FeatureHall({ open, onClose, onSwitch, t }) {
  const { enabled: complianceMode } = useComplianceMode();
  const { features } = useFeatureAccess();
  if (!open) return null;

  const allCards = [
    { id: 'ask', name: t('tabsAsk'), desc: t('hallAskDesc') },
    { id: 'master-league', name: t('tabsLeague'), desc: t('hallLeagueDesc') },
    { id: 'pools', name: t('tabsPools'), desc: t('hallPoolsDesc') },
    { id: 'breakfast', name: t('tabsBreakfast'), desc: t('hallBreakfastDesc') },
    // 跟踪大师动态：继续隐藏
    // { id: 'radar', name: t('tabsRadar'), desc: t('hallRadarDesc') },
    { id: 'industry-cycle', name: t('tabsIndustryCycle'), desc: t('hallIndustryCycleDesc') },
    { id: 'index-dewater', name: t('tabsIndexDewater'), desc: t('hallIndexDewaterDesc') },
    { id: 'toolbox', name: t('tabsToolbox'), desc: t('hallToolboxDesc') },
  ];
  const complianceCards = {
    ask: { id: 'ask', name: t('tabsComplianceAssistant'), desc: t('hallComplianceAssistantDesc') },
    pools: { id: 'pools', name: t('tabsCompliancePools'), desc: t('hallCompliancePoolsDesc') },
    breakfast: { id: 'breakfast', name: t('tabsComplianceBreakfast'), desc: t('hallComplianceBreakfastDesc') },
    'industry-cycle': { id: 'industry-cycle', name: t('tabsComplianceIndustryCycle'), desc: t('hallComplianceIndustryCycleDesc') },
    'index-dewater': { id: 'index-dewater', name: t('tabsIndexDewater'), desc: t('hallIndexDewaterDesc') },
    toolbox: { id: 'toolbox', name: t('tabsComplianceToolbox'), desc: t('hallComplianceToolboxDesc') },
  };
  const cards = complianceMode
    ? allCards.filter((c) => isComplianceSafeTab(c.id)).map((c) => complianceCards[c.id] || c)
    : allCards.filter((c) => c.id !== 'master-league' || features.master_league);

  return (
    <div className="feature-hall" role="dialog" aria-modal="true" aria-label={t('hallTitle')}>
      <div className="feature-hall-head">
        <div>
          <div className="feature-hall-title">{t('hallTitle')}</div>
          <div className="feature-hall-desc">{t('hallDesc')}</div>
        </div>
        <button type="button" className="feature-hall-close" onClick={onClose} aria-label="关闭">✕</button>
      </div>
      <div className="feature-hall-grid">
        {cards.map((c) => (
          <button
            key={c.id}
            type="button"
            className="feature-hall-card"
            onClick={() => { onSwitch(c.id); onClose(); }}
          >
            <span className="feature-hall-card-icon" aria-hidden="true"><NavIcon id={c.id} size={26} /></span>
            <span className="feature-hall-card-name">{c.name}</span>
            <span className="feature-hall-card-desc">{c.desc}</span>
          </button>
        ))}
      </div>
    </div>
  );
}

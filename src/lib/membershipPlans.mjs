// 会员与积分方案的唯一配置源：前后端共用，避免价格/积分口径漂移。
// 基础规则：积分作为站内研究额度的计量单位，不单独售卖；免登录体验 10 次；年度会员 98 元/年含 1,200 积分。

export const WELCOME_POINTS = 0;
export const TRIAL_LIMIT = 10;
export const POINTS_PER_USE = 10;
export function usesLeft(points) { return Math.floor(Number(points || 0) / POINTS_PER_USE); }
export const INVITE_REWARD = { inviter: 30, invitee: 10 };
export const INVITE_MONTHLY_CAP = 10;
export const INVITE_MONTHLY_POINT_CAP = 300;
export const NAVAL_DAILY_FREE_LIMIT = 1;

export const MEMBERSHIP_PLANS = {
  annual: {
    id: 'annual',
    name: '年度研究会员',
    shortName: '年度会员',
    priceCents: 9800,
    priceLabel: '¥98 / 年',
    points: 1200,
    durationDays: 365,
    tag: '推荐',
    description: '98 元/年，含 120 次研究。',
    features: [
      '全年 120 次研究',
      '全部研究模块可用',
      '会员自带 API Key 不扣次数',
      '会员专属标识与有效期管理',
    ],
  },
};

export const FEATURE_COSTS = {
  strategy_extract: { points: POINTS_PER_USE, label: '策略提取' },
  pool_suggest: { points: POINTS_PER_USE, label: '自选股分析' },
  pool_review: { points: POINTS_PER_USE, label: '自选股复盘' },
  zen: { points: POINTS_PER_USE, label: '缠论分析' },
  virtual_master: { points: POINTS_PER_USE, label: '构建大师' },
  explain: { points: POINTS_PER_USE, label: '术语解读' },
  master_pk: { points: POINTS_PER_USE, label: '大师PK（一轮）' },
  master_pk_followup: { points: POINTS_PER_USE, label: '大师PK · 追问' },
  master_reply: { points: POINTS_PER_USE, label: '大师PK · 举手提问' },
  breakfast_quick: { points: POINTS_PER_USE, label: '巴菲特的早餐 · 快速' },
  breakfast_deep: { points: POINTS_PER_USE, label: '巴菲特的早餐 · 深度' },
  breakfast_followup: { points: POINTS_PER_USE, label: '巴菲特的早餐 · 追问' },
  fundamental: { points: POINTS_PER_USE, label: '基础面研究' },
  fundamental_followup: { points: POINTS_PER_USE, label: '基础面研究 · 追问' },
  company_research: { points: POINTS_PER_USE, label: '公司深度调研' },
  supply_chain: { points: POINTS_PER_USE, label: '供应链瓶颈分析' },
  industry_cycle: { points: POINTS_PER_USE, label: '行业周期分析' },
  munger_report: { points: POINTS_PER_USE, label: '芒格教你读财报' },
  munger_long_pdf: { points: POINTS_PER_USE, label: '芒格教你读财报 · 长文本' },
  munger_followup: { points: POINTS_PER_USE, label: '芒格教你读财报 · 追问' },
  naval_ask: { points: POINTS_PER_USE, label: '纳瓦尔知识问答', dailyFree: true },
  pool_import: { points: POINTS_PER_USE, label: '自选股智能导入' },
};

export const FREE_FEATURES = [
  { id: 'index_dewater', label: '上证指数脱水', note: '免费' },
  { id: 'pools', label: '我的自选股（行情统计）', note: '免费' },
  { id: 'naval_daily', label: '每日知识点', note: '免费' },
  { id: 'naval_ask_first', label: '纳瓦尔问答（每日首次）', note: '免费' },
];

export function getPlan(planId) {
  return Object.hasOwn(MEMBERSHIP_PLANS, planId) ? MEMBERSHIP_PLANS[planId] : null;
}

export function getPlanList() {
  return Object.values(MEMBERSHIP_PLANS);
}

export function getFeature(featureKey) {
  return FEATURE_COSTS[String(featureKey || '')] || null;
}

export function getFeatureLabel(featureKey) {
  return getFeature(featureKey)?.label || String(featureKey || '研究功能');
}

export function getFeatureCost(featureKey) {
  return getFeature(featureKey)?.points ?? 0;
}

export function formatPoints(points) {
  const n = Number(points || 0);
  return Number.isFinite(n) ? Math.max(0, Math.round(n)) : 0;
}

export function planDurationDays(planId) {
  return getPlan(planId)?.durationDays || 0;
}

export function researchOffers(enabled) {
  const base = { '@type': 'Offer', price: '0', priceCurrency: 'CNY' };
  if (!enabled) return base;
  const plan = MEMBERSHIP_PLANS.annual;
  return [
    { ...base, name: TRIAL_LIMIT + ' 次免费体验' },
    { ...base, name: plan.name, price: String(plan.priceCents / 100) },
  ];
}

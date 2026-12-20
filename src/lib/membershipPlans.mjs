// 会员与积分方案的唯一配置源：前后端共用，避免价格/积分口径漂移。
// 基础规则：积分作为站内研究额度的计量单位，不单独售卖；新用户 100 积分；年度会员 98 元/年含 1,200 积分。

export const WELCOME_POINTS = 100;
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
    description: '98 元/年，含 1,200 研究积分（约 100 积分/月）。',
    features: [
      '全年 1,200 研究积分（约 100 积分/月）',
      '全部研究模块可用',
      '会员使用自己的 API Key 时，研究不扣平台积分',
      '会员专属标识与有效期管理',
    ],
  },
};

export const FEATURE_COSTS = {
  master_pk: { points: 8, label: '大师PK（一轮）' },
  master_pk_followup: { points: 4, label: '大师PK · 追问' },
  master_reply: { points: 2, label: '大师PK · 举手提问' },
  breakfast_quick: { points: 10, label: '巴菲特的早餐 · 快速' },
  breakfast_deep: { points: 25, label: '巴菲特的早餐 · 深度' },
  breakfast_followup: { points: 3, label: '巴菲特的早餐 · 追问' },
  fundamental: { points: 10, label: '基础面研究' },
  fundamental_followup: { points: 2, label: '基础面研究 · 追问' },
  supply_chain: { points: 8, label: '供应链瓶颈分析' },
  industry_cycle: { points: 6, label: '行业周期分析' },
  munger_report: { points: 12, label: '芒格教你读财报' },
  munger_long_pdf: { points: 20, label: '芒格教你读财报 · 长文本' },
  munger_followup: { points: 3, label: '芒格教你读财报 · 追问' },
  naval_ask: { points: 3, label: '纳瓦尔知识问答', dailyFree: true },
  pool_import: { points: 3, label: '自选股智能导入' },
};

export const FREE_FEATURES = [
  { id: 'index_dewater', label: '上证指数脱水', note: '免费' },
  { id: 'pools', label: '我的自选股（行情统计）', note: '免费' },
  { id: 'naval_daily', label: '每日知识点', note: '免费' },
  { id: 'naval_ask_first', label: '纳瓦尔问答（每日首次）', note: '免费' },
];

export function getPlan(planId) {
  return MEMBERSHIP_PLANS[String(planId || '')] || null;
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

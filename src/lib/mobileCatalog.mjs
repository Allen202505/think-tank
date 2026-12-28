import { isComplianceSafeTab, isComplianceSafeToolboxTab } from './compliancePolicy.mjs';
import { isToolboxTab } from './toolboxTabs.mjs';

// H5 exposes destinations directly, including individual desktop toolbox panels.
const modules = [
  { id: 'ask', key: 'Ask', safeKey: 'Assistant', group: '讨论', short: '大师PK', desc: '同一个问题，听听不同的投资视角', tags: '提问 辩论 对话 圆桌 吵股 AI' },
  { id: 'breakfast', key: 'Breakfast', safeKey: 'Breakfast', group: '市场观察', short: '读新闻', desc: '读懂一条新闻的来龙去脉', tags: '资讯 事件 解读' },
  { id: 'industry-cycle', key: 'IndustryCycle', safeKey: 'IndustryCycle', group: '市场观察', short: '行业周期', desc: '从需求、库存和价格看行业变化', tags: '景气' },
  { id: 'index-dewater', key: 'IndexDewater', group: '市场观察', short: '指数脱水', desc: '剔除权重股，看清大盘表现', tags: '沪指 行情' },
  { id: 'zen', key: 'Zen', group: '市场观察', short: '缠论短线', desc: '用缠论拆解短线走势', access: 'zen_short' },
  { id: 'pools', key: 'Pools', safeKey: 'Pools', group: '公司研究', short: '股票池', safeShort: '自选股', desc: '跟踪自选股行情和公司动态', tags: '持仓 股票池' },
  { id: 'fundamental', key: 'Fundamental', safeKey: 'Fundamental', group: '公司研究', short: '基础面', desc: '研究公司的生意模式和经营质量', tags: '基本面 个股 护城河' },
  { id: 'munger', key: 'Munger', safeKey: 'Munger', group: '公司研究', short: '读财报', desc: '核对财务数据，读懂现金流与利润', tags: '年报 季报 PDF 报表' },
  { id: 'supply-chain', key: 'SupplyChain', safeKey: 'SupplyChain', group: '公司研究', short: '供应链', desc: '追踪产业链上下游的关键环节', tags: '卡脖子' },
  { id: 'company-research', key: 'Research', group: '公司研究', short: '深度调研', desc: '从七问速览读到完整文档和公告底稿', tags: '公司深研 公司深度调研 研究报告' },
  { id: 'naval', key: 'Naval', safeKey: 'Naval', group: '投资学习', short: '知识学堂', desc: '用日常例子理解投资概念', tags: '术语 科普' },
  { id: 'strategy-gallery', key: 'StrategyGallery', group: '投资学习', short: '选股策略', desc: '比较不同投资者的选股方法' },
  { id: 'master-league', key: 'League', group: '投资学习', short: '实盘联赛', desc: '查看参赛大师的持仓和排名', access: 'master_league' },
];

export function mobileCatalog(t, compliance, features) {
  return modules.filter(({ id, access }) => {
    if (compliance) return isToolboxTab(id) ? isComplianceSafeToolboxTab(id) : isComplianceSafeTab(id);
    return !access || features[access];
  }).map(item => ({
    ...item,
    name: t(compliance && item.safeKey ? 'tabsCompliance' + item.safeKey : 'tabs' + item.key),
    short: compliance && item.safeShort ? item.safeShort : item.short,
  }));
}

export function searchCatalog(items, query) {
  const words = query.trim().toLowerCase().split(/\s+/);
  return items.filter(({ name, short, group, desc, tags }) => {
    const text = [name, short, group, desc, tags].join(' ').toLowerCase();
    return words.every(word => text.includes(word));
  });
}

export const DEFAULT_SHORTCUTS = ['breakfast', 'pools', 'fundamental', 'munger'];
export const MAX_SHORTCUTS = 4;
export function shortcutsFor(items, saved) {
  const ids = Array.isArray(saved) ? saved : DEFAULT_SHORTCUTS;
  return [...new Set(ids)].filter(id => id !== 'ask' && items.some(item => item.id === id)).slice(0, MAX_SHORTCUTS);
}

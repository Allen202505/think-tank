'use client';

// 导航图标：统一使用 Lucide 开源线性图标（黑白单色，currentColor 跟随主题）
// id 与各模块 tab 对齐：ask / breakfast / munger / zen / pools / radar / naval
import {
  BookOpenText,
  Swords,         // 大师PK：对战/辩论
  Croissant,      // 巴菲特的早餐：面包
  FileText,       // 芒格财报：财报解读
  TrendingUp,     // 缠论：走势/短线
  Target,         // 大师的选股池：靶心
  Radar,          // 跟踪大师动态：雷达
  BookOpen,       // 纳瓦尔学堂：书
  Fish,           // 鱼大基础面研究：鱼
  Gauge,          // 行业周期分析：周期仪表盘
  Trophy,         // 大师实盘联赛：冠军榜
  BriefcaseBusiness, // 功能箱：多能力集合
  LibraryBig,    // 选股策略大赏：策略档案
  Network,       // 供应链瓶颈分析：节点网络
  Droplets,      // 上证指数脱水：剔除权重后的指数
} from 'lucide-react';

const MAP = {
  ask: Swords,
  breakfast: Croissant,
  munger: FileText,
  zen: TrendingUp,
  pools: Target,
  radar: Radar,
  naval: BookOpen,
  fundamental: Fish,
  'industry-cycle': Gauge,
  'index-dewater': Droplets,
  'master-league': Trophy,
  toolbox: BriefcaseBusiness,
  'strategy-gallery': LibraryBig,
  'supply-chain': Network,
  'company-research': BookOpenText,
};

export default function NavIcon({ id, size = 18, className = '' }) {
  const Cmp = MAP[id] || Radar;
  return <Cmp className={className} size={size} strokeWidth={1.8} aria-hidden="true" />;
}

// 合规模式的共享策略：前端导航过滤与服务端接口拦截共用，避免两端口径漂移。

export const COMPLIANCE_SAFE_TABS = ['ask', 'pools', 'breakfast', 'industry-cycle', 'index-dewater', 'toolbox'];
export const COMPLIANCE_SAFE_TOOLBOX_TABS = ['fundamental', 'munger', 'naval', 'supply-chain'];

export function parseComplianceFlag(value) {
  return ['1', 'true', 'on', 'yes', 'enabled'].includes(String(value ?? '').trim().toLowerCase());
}

export function isComplianceSafeTab(tab) {
  return COMPLIANCE_SAFE_TABS.includes(String(tab || ''));
}

export function isComplianceSafeToolboxTab(tab) {
  return COMPLIANCE_SAFE_TOOLBOX_TABS.includes(String(tab || ''));
}

const BLOCKED_REQUEST_RULES = [
  {
    re: /(?:^|[^0-9])(?:sh|sz|bj)?[03468]\d{5}(?:$|[^0-9])/i,
    reason: '合规模式不支持输入具体证券代码',
  },
  {
    re: /(?:能不能买|能不能卖|该不该买|该不该卖|值不值得买|值不值得卖|值不值得持有|要不要买|要不要卖|可以买吗|能买吗|能卖吗|适合买吗|买不买|卖不卖|值得投资吗|能持有吗)/,
    reason: '合规模式不提供具体买卖判断',
  },
  {
    re: /(?:目标价|买入区间|卖出区间|买点|卖点|上车点|下车点|止损位|止盈位|止损|止盈|加仓|减仓|清仓|建仓|抄底|逃顶|仓位建议|建议仓位|持仓建议|操作建议)/,
    reason: '合规模式不提供交易计划、目标价或仓位建议',
  },
  {
    re: /(?:推荐|精选).{0,8}(?:股票|个股|标的)|(?:有|给|选).{0,4}(?:股票|个股|标的).{0,4}(?:推荐|值得买)|哪只.{0,4}(?:股票|个股).{0,4}(?:能买|值得|会涨)/,
    reason: '合规模式不提供个股推荐',
  },
  {
    re: /(?:预测|预计|判断).{0,12}(?:涨|跌|收益|回报)|会涨吗|会跌吗|能涨到|能跌到|上涨空间|下跌空间|收益空间|盈利空间|翻倍/,
    reason: '合规模式不提供涨跌或收益预测',
  },
  {
    re: /(?:这只|该股|个股).{0,10}(?:怎么样|值得|能买|估值|走势)|(?:分析|评价|点评).{0,8}(?:这只|该股|个股|某只)?(?:股票|标的)/,
    reason: '合规模式不评价具体证券',
  },
];

export function detectBlockedInvestmentRequest(text = '') {
  const value = String(text || '').trim();
  if (!value) return { blocked: false, reason: '' };
  for (const rule of BLOCKED_REQUEST_RULES) {
    if (rule.re.test(value)) return { blocked: true, reason: rule.reason };
  }
  return { blocked: false, reason: '' };
}

// 研究类模块允许输入股票代码/公司名，但仍拦截“能不能买/目标价/仓位/涨跌预测”等直接交易诉求。
export function detectDirectAdviceRequest(text = '') {
  const value = String(text || '').trim();
  if (!value) return { blocked: false, reason: '' };
  for (const rule of BLOCKED_REQUEST_RULES.slice(1)) {
    if (rule.re.test(value)) return { blocked: true, reason: rule.reason };
  }
  return { blocked: false, reason: '' };
}

// 只有问题看起来在问具体公司/证券时才触发代码识别，避免普通概念问题额外请求行情搜索接口。
export function shouldResolveSymbolsForCompliance(text = '') {
  const value = String(text || '');
  return /(分析|研究|评价|点评|怎么样|怎么看|走势|估值|持有|能买|该买|值不值得|股价|财报|公告|公司)/.test(value);
}

const NEGATION_BEFORE_RE = /(?:不|勿|别|禁止|避免|不得|不能|无权|不提供|不给出|不构成|并非|不是|切勿|不要|没有)[^。！？\n]{0,14}$/;

const ACTIONABLE_ADVICE_RULES = [
  /(?:建议|推荐|可以|应该|应当|值得|适合|不妨)[^。！？\n]{0,10}(?:买入|卖出|加仓|减仓|持有|清仓|建仓|抄底|逃顶)/g,
  /(?:买入区间|卖出区间|止损位|止盈位|目标价)[^。！？\n]{0,8}\d+(?:\.\d+)?/g,
  /(?:预计|预测)[^。！？\n]{0,8}(?:上涨|下跌|涨幅|跌幅|收益率)[^。！？\n]{0,8}\d/g,
  /(?:该股|这只股票|该标的)[^。！？\n]{0,12}(?:目标价|买入区间|止损位|止盈位)/g,
  /(?:推荐|精选)[^。！？\n]{0,6}(?:股票|个股|标的)/g,
];

function isNegatedAt(text, index) {
  const start = Math.max(0, index - 28);
  return NEGATION_BEFORE_RE.test(text.slice(start, index));
}

export function hasActionableInvestmentAdvice(text = '') {
  const value = String(text || '');
  if (!value) return false;
  for (const re of ACTIONABLE_ADVICE_RULES) {
    re.lastIndex = 0;
    let match;
    while ((match = re.exec(value))) {
      if (!isNegatedAt(value, match.index)) return true;
      if (match.index === re.lastIndex) re.lastIndex += 1;
    }
  }
  return false;
}

export const COMPLIANCE_AI_RULES = `【合规模式强制规则｜优先级最高】
1. 只提供通用金融知识、财务概念、财报事实整理、数据计算与研究方法的解释。
2. 不评价任何具体证券是否值得买入、卖出或持有；不预测涨跌、收益或回报；不给出目标价、买卖区间、仓位、止损止盈或个股推荐。
3. 不以真实人物、投资大师或机构名义发言，不冒充本人，不制造背书。
4. 若用户要求具体证券判断或交易建议，直接说明当前模式无法提供，并引导改为询问通用概念、财报事实或数据口径。
5. 区分事实、计算和推断；引用数据时说明来源、日期和口径，不编造数据。
6. 输出保持中性、简洁，结尾不写煽动性交易话术。`;

export const COMPLIANCE_REFUSAL_MESSAGE = '我不能提供个股推荐、买卖判断、目标价、仓位或收益预测，也不能判断现在是不是买点。我可以改为帮你整理公开财务数据、商业模式、风险、分歧和需要核验的问题。';

const COMPLIANCE_ASSISTANT_PROMPT = `你是「投研助手」，一个中性的财经信息与投资知识助手。你的任务是帮助用户理解财务指标、财报口径、投资概念和研究方法，而不是替用户做投资决定。

回答要求：
- 先正面回答用户的问题，再用必要的定义、计算口径、例子和边界说明讲清楚。
- 可以使用通用行业或历史常识举例，但不要点名推荐具体上市公司、基金或证券。
- 不提供具体证券买卖、持有、仓位、目标价、止损止盈、涨跌预测或收益承诺。
- 如果问题超出范围，直接说明原因，并给出可以改问的合规方向，例如「某个财务指标怎么计算」「如何阅读这份财报的现金流」。
- 使用简体中文，纯文本分段，可用「一、二、三」或短横线；不要输出 #、** 等 Markdown 标记，避免空泛口号。`;

export function buildComplianceAssistantMessages(question) {
  return [
    { role: 'system', content: COMPLIANCE_ASSISTANT_PROMPT },
    { role: 'system', content: COMPLIANCE_AI_RULES },
    { role: 'user', content: String(question || '').trim() },
  ];
}

export function buildComplianceEducationPrompt(query, context = '') {
  const ctx = context ? `\n\n【对话上下文】\n${String(context).slice(0, 1200)}\n` : '';
  return `你是中性的金融知识讲解助手。请把用户提出的金融/财务概念讲清楚，不冒充任何真实人物，不评价具体证券，不提供买卖建议、目标价、仓位或涨跌预测。${ctx}

用户想了解：${query}

要求：
1. 先直接回答问题，再用直觉解释、机制/公式（如有）、一个通用例子和边界说明展开。
2. 如果问题涉及具体证券或交易决策，说明当前合规模式无法提供，并引导改为通用概念或财报事实问题。
3. 内容控制在 350-550 字，纯文本分段，不使用 Markdown 标记。
4. 只输出一个 JSON：{"content":"讲解正文","keyPoint":"一句话核心","formula":"核心计算公式（无则为空）","followUps":["完整问句1？","完整问句2？"]}`;
}

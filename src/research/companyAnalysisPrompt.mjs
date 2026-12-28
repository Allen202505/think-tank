// 生成「公司深度调研 v3」的输入资料、来源清单和提示词。
// 所有来源都由服务端根据行情/财务数据构造，模型只能引用这些 id，不能自行造 URL。

const CN_EXCHANGE = (info) => {
  const secid = String(info?.secid || '');
  if (secid.startsWith('1.')) return 'SH';
  if (/^(4|8|92)/.test(String(info?.symbol || ''))) return 'BJ';
  return 'SZ';
};

export function exchangeOf(info) {
  return CN_EXCHANGE(info);
}

export function exchangeSuffix(info) {
  return CN_EXCHANGE(info);
}

export function buildAnalysisSources(info, latest, asOf) {
  const exchange = CN_EXCHANGE(info);
  const symbol = String(info.symbol || '').replace(/\D/g, '').slice(0, 6);
  const quotePrefix = exchange === 'SH' ? 'sh' : exchange === 'BJ' ? 'bj' : 'sz';
  const quotePath = exchange === 'BJ' ? `bj/${symbol}` : `${quotePrefix}${symbol}`;
  const reportName = latest?.reportName || '最新定期报告';
  const reportDate = latest?.reportDate || asOf;
  return [
    {
      id: 1,
      kind: 'market',
      title: `${info.name || symbol}（${symbol}.${exchange}）行情与估值快照`,
      url: `https://quote.eastmoney.com/${quotePath}.html`,
      date: asOf,
      locator: '东方财富行情页：股价、市值、PE/PB、机构预测、估值分位；抓取当日的公开快照',
    },
    {
      id: 2,
      kind: 'financial',
      title: `${info.name || symbol} ${reportName}主要财务指标`,
      url: `https://data.eastmoney.com/bbsj/yjbb/${symbol}.html`,
      date: reportDate,
      locator: `东方财富财报数据：${reportName} 的营收、净利、毛利率、ROE、现金流等主要指标`,
    },
    {
      id: 3,
      kind: 'announcement',
      title: `${info.name || symbol}公告与定期报告`,
      url: `https://data.eastmoney.com/notices/stock/${symbol}.html`,
      date: asOf,
      locator: '东方财富公告列表；可按日期打开公司定期报告和临时公告原文',
    },
    {
      id: 4,
      kind: 'filing',
      title: `巨潮资讯 · ${info.name || symbol}公告检索`,
      url: `https://www.cninfo.com.cn/new/fulltextSearch?notautosubmit=&keyWord=${symbol}`,
      date: asOf,
      locator: '交易所指定信息披露平台；用证券代码检索公司公告原文',
    },
  ];
}

const visualExamples = `visual 可选 null，或以下五种之一（必须用真实数字）：
- bar:  {"type":"bar","title":"...","unit":"亿元","note":"可选","items":[{"label":"...","value":2.34,"display":"2.34 亿"}]}
- line: {"type":"line","title":"...","unit":"%","labels":["2023","2024","2025"],"values":[1.2,2.3,3.4]}
- range:{"type":"range","title":"...","unit":"元","low":3.9,"high":7.8,"value":3.85,"label":"当前价"}
- matrix:{"type":"matrix","title":"...","columns":["检查项","现状"],"rows":[["应收账款","..."]]}
- flow: {"type":"flow","title":"...","nodes":[{"label":"原油","note":"..."},{"label":"..."}]}`;

export function buildCompanyAnalysisMessages({ info, snapshot, latest, sources, asOf }) {
  const name = info.name || info.symbol;
  const skeleton = {
    industry: '...',
    conclusion: '一句话核心判断（≤60 字，可含一个关键数字）',
    summary: '2～3 句总结，说明为什么主线成立、最大的条件是什么（≤220 字）',
    companyType: '周期型 / 成长型 / 金融型 / 红利型 / 事件驱动型等',
    coreVariable: '最关键的驱动变量',
    cycleStage: '周期位置或阶段',
    metrics: [{ label: '指标名', value: '数字或区间', note: '一句口径说明', refs: [1] }],
    steps: [
      {
        id: 'type',
        conclusion: '先给判断，一句话说清这一步看到了什么',
        grade: '第二档',
        method: ['看什么 → 怎么比 → 得出什么', '看什么 → 怎么算 → 什么算通过'],
        refs: [1, 2],
        visual: {
          type: 'matrix',
          title: '...',
          columns: ['...', '...'],
          rows: [['...', '...']],
        },
        details: [
          { type: 'paragraph', text: '补充依据、口径或反证。' },
          { type: 'table', columns: ['项目', '数值'], rows: [['...', '...']] },
        ],
        gap: '还没有什么证据（可选）',
        falsifier: '什么信号说明这一步的判断错了（可选）',
      },
    ],
    risks: ['...'],
    falsifiers: ['...'],
    nextChecks: ['...'],
  };

  const system = [
    '你是上市公司的研究编辑。把给定资料整理成「公司深度调研 · 十步分析」JSON。',
    '只输出一个 JSON 对象，不要 Markdown 代码块，不要解释。',
    '所有数字、日期、名单和事实只能来自下面的资料区；资料区没有的精确数字不得编造。',
    '不能给出目标价、买卖点、仓位建议或收益承诺。',
    '不要反复写「不能/需要/待验证」；先给结论，再写成立条件。缺证据只在必要时指出。',
  ].join('\n');

  const ask = `请分析：${name}（${String(info.symbol || '')}.${exchangeOf(info)}），${latest?.reportName || '最新定期报告'}，数据截止 ${asOf}。

【资料区】
${snapshot}

【可引用来源（只能用这些 id，不能自行造 URL）】
${sources.map((s) => `[${s.id}] ${s.title}｜${s.locator}｜${s.url}`).join('\n')}

【输出结构】
${JSON.stringify(skeleton, null, 2)}

【十个步骤：id 与顺序必须固定，不可增删】
1 type      公司分型     它靠什么赚钱，是周期、成长、金融还是红利？
2 industry  行业状态     供给、需求、库存和价格走到了哪一步？
3 position  竞争位次     它在行业里排第几，份额的分母是什么？
4 economics 单位经济     一吨、一套或一个客户，能留下多少钱？
5 chain     上下游       谁掌握定价权，集中度和账期怎样？
6 moat      护城河       成本、牌照、渠道还是规模，凭什么挡住别人？
7 drivers   盈利变量     哪个变量一动，利润会先发生变化？
8 accounts  财务真实性   利润变成现金了吗，哪些项目需要排雷？
9 valuation 估值         该用什么尺子，现在的价格隐含了什么预期？
10 outlook  跟踪与证伪   接下来先看什么信号，什么情况说明判断错了？

【硬性规则】
1. steps 必须是上述 10 个 id，且顺序一致。每步 conclusion 不超过 120 字；method 写 2～4 条，每条是一个可复用的分析判据，例如「收入增量 ÷ 合并增量 → 看增长来自哪块业务」，不要写空泛的「持续跟踪」。
2. 每步都要有 refs（至少一个来源 id），对应这一步结论用到的依据。metrics 的每个对象也要有 refs。refs 里的 id 必须在来源清单中。
3. 至少 7 步要有可视化 visual。优先用 bar / line / range；没有可比数字时用 matrix（判据表）或 flow（产业链/传导链）。visual 的数据必须来自资料区，不能为了画图编数字。
4. details 用 1～4 个 block，只放展开后才需要看的表、口径、算法或反证。block 只允许 paragraph / list / table / callout。整步 details 控制在 400～900 字，不要把结论重复一遍。
5. grade 只能是「第一档」「第二档」「第三档」：第一档=公告直接披露；第二档=根据披露数据复算或解释；第三档=情景或推断。
6. conclusion、summary、companyType、coreVariable、cycleStage 必填。metrics 2～4 个最关键数字；value 只放短数字或区间（如「240.3亿」「4.92% / 0.18%」），报告期、同比和口径写进 note，不要把一整句话塞进 value。risks、falsifiers、nextChecks 各 2～4 条，具体到可验证的信号。
7. 数字口径要写清楚：金额单位、报告期、同比/环比、合并/分部。不能用「大幅增长」「比较稳定」代替数字；没有数字时写待验证。
8. ${visualExamples}
9. 不要输出 sources、schemaVersion、frameworkVersion、symbol、exchange、name、asOf、latestReportDate、latestReportName、generatedAt、expiresAt、disclaimer，这些由服务端补齐。不要输出任何 URL。`;

  return [
    { role: 'system', content: system },
    { role: 'user', content: ask },
  ];
}

export function buildCompanyAnalysisRepairMessage(error, skeleton) {
  return [
    { role: 'assistant', content: JSON.stringify(skeleton) },
    {
      role: 'user',
      content: `上次 JSON 未通过结构校验：${String(error?.message || error || '格式错误')}。请修正后只输出完整 JSON，不要解释。保持全部十个步骤、来源 id、数字依据不变；不要新增资料区没有的数字。`,
    },
  ];
}

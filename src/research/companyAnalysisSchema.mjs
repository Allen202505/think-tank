// 公司深度调研 v3：面向「十步分析」的结构化结果。
// 这里只定义数据形状与校验，不依赖浏览器或 Node API，前后端都可引用。

export const COMPANY_ANALYSIS_SCHEMA_VERSION = 3;
export const COMPANY_ANALYSIS_FRAMEWORK_VERSION = 'company-deep-research-v3';
export const COMPANY_ANALYSIS_TTL_DAYS = 7;

export const ANALYSIS_STEP_BLUEPRINTS = [
  {
    id: 'type',
    title: '公司分型',
    question: '它靠什么赚钱，是周期、成长、金融还是红利？',
  },
  {
    id: 'industry',
    title: '行业状态',
    question: '供给、需求、库存和价格走到了哪一步？',
  },
  {
    id: 'position',
    title: '竞争位次',
    question: '它在行业里排第几，份额的分母是什么？',
  },
  {
    id: 'economics',
    title: '单位经济',
    question: '一吨、一套或一个客户，能留下多少钱？',
  },
  {
    id: 'chain',
    title: '上下游',
    question: '谁掌握定价权，集中度和账期怎样？',
  },
  {
    id: 'moat',
    title: '护城河',
    question: '成本、牌照、渠道还是规模，凭什么挡住别人？',
  },
  {
    id: 'drivers',
    title: '盈利变量',
    question: '哪个变量一动，利润会先发生变化？',
  },
  {
    id: 'accounts',
    title: '财务真实性',
    question: '利润变成现金了吗，哪些项目需要排雷？',
  },
  {
    id: 'valuation',
    title: '估值',
    question: '该用什么尺子，现在的价格隐含了什么预期？',
  },
  {
    id: 'outlook',
    title: '跟踪与证伪',
    question: '接下来先看什么信号，什么情况说明判断错了？',
  },
];

export const ANALYSIS_STEP_IDS = ANALYSIS_STEP_BLUEPRINTS.map((x) => x.id);
export const ANALYSIS_GRADES = ['第一档', '第二档', '第三档'];
export const ANALYSIS_VISUAL_TYPES = ['bar', 'line', 'range', 'matrix', 'flow'];

// 文本最终由 React 作为纯文本渲染，绝不经 innerHTML 注入，因此不要把 <、> 当成危险字符。
// 模型很常用「> 80%」「毛利率 < 5%」这类比较符，之前会误伤整份报告。
const text = (value) => typeof value === 'string' && value.trim().length > 0;
const shortText = (value, max) => text(value) && value.trim().length <= max;
const listOfText = (value, min = 1, max = 8) =>
  Array.isArray(value) && value.length >= min && value.length <= max && value.every((x) => text(x));
const finite = (value) => typeof value === 'number' && Number.isFinite(value);
const date = (value) =>
  /^\d{4}-\d{2}-\d{2}$/.test(String(value || '')) && Number.isFinite(Date.parse(value));
const datetime = (value) => typeof value === 'string' && Number.isFinite(Date.parse(value));

function fail(field) {
  throw new Error('Invalid company analysis: ' + field);
}

function refsOf(value, sourceIds) {
  return (
    Array.isArray(value) &&
    value.length > 0 &&
    value.length <= 12 &&
    value.every((id) => Number.isInteger(id) && sourceIds.has(id))
  );
}

function checkBlock(block) {
  if (!block || typeof block !== 'object' || !text(block.type)) return false;
  switch (block.type) {
    case 'paragraph':
    case 'callout':
      return shortText(block.text, 1200);
    case 'list':
      return listOfText(block.items, 1, 10) && block.items.every((x) => x.length <= 300);
    case 'table': {
      if (!listOfText(block.columns, 2, 10)) return false;
      if (!Array.isArray(block.rows) || block.rows.length < 1 || block.rows.length > 30) return false;
      return block.rows.every(
        (row) =>
          Array.isArray(row) &&
          row.length === block.columns.length &&
          row.every((cell) => (text(cell) || finite(cell)) && String(cell).length <= 120),
      );
    }
    default:
      return false;
  }
}

function checkVisual(visual) {
  if (visual == null) return true;
  if (typeof visual !== 'object' || !ANALYSIS_VISUAL_TYPES.includes(visual.type)) return false;
  if (!shortText(visual.title, 120)) return false;
  if (visual.note != null && !shortText(visual.note, 300)) return false;
  if (visual.unit != null && !shortText(visual.unit, 30)) return false;

  if (visual.type === 'bar') {
    return (
      Array.isArray(visual.items) &&
      visual.items.length >= 1 &&
      visual.items.length <= 12 &&
      visual.items.every(
        (item) => shortText(item.label, 60) && finite(item.value) && (item.display == null || shortText(item.display, 40)),
      )
    );
  }
  if (visual.type === 'line') {
    return (
      listOfText(visual.labels, 2, 24) &&
      Array.isArray(visual.values) &&
      visual.values.length === visual.labels.length &&
      visual.values.every(finite)
    );
  }
  if (visual.type === 'range') {
    return (
      finite(visual.low) &&
      finite(visual.high) &&
      finite(visual.value) &&
      visual.low <= visual.high &&
      shortText(visual.label, 120)
    );
  }
  if (visual.type === 'matrix') {
    return (
      listOfText(visual.columns, 2, 8) &&
      Array.isArray(visual.rows) &&
      visual.rows.length >= 1 &&
      visual.rows.length <= 20 &&
      visual.rows.every(
        (row) =>
          Array.isArray(row) &&
          row.length === visual.columns.length &&
          row.every((cell) => shortText(cell, 300)),
      )
    );
  }
  if (visual.type === 'flow') {
    return (
      Array.isArray(visual.nodes) &&
      visual.nodes.length >= 2 &&
      visual.nodes.length <= 12 &&
      visual.nodes.every((node) => shortText(node.label, 60) && (node.note == null || shortText(node.note, 120)))
    );
  }
  return false;
}

export function checkCompanyAnalysis(value) {
  if (!value || typeof value !== 'object') fail('root');
  if (value.schemaVersion !== COMPANY_ANALYSIS_SCHEMA_VERSION) fail('schemaVersion');
  if (value.frameworkVersion !== COMPANY_ANALYSIS_FRAMEWORK_VERSION) fail('frameworkVersion');
  if (!/^\d{6}$/.test(String(value.symbol || ''))) fail('symbol');
  if (!['SH', 'SZ', 'BJ'].includes(value.exchange)) fail('exchange');
  if (!shortText(value.name, 40)) fail('name');
  if (!shortText(value.industry, 80)) fail('industry');
  if (!date(value.asOf)) fail('asOf');
  if (!date(value.latestReportDate)) fail('latestReportDate');
  if (!shortText(value.latestReportName, 40)) fail('latestReportName');
  if (!datetime(value.generatedAt)) fail('generatedAt');
  if (!datetime(value.expiresAt)) fail('expiresAt');
  if (Date.parse(value.expiresAt) <= Date.parse(value.generatedAt)) fail('expiresAt');
  if (!shortText(value.conclusion, 240)) fail('conclusion');
  if (!shortText(value.summary, 700)) fail('summary');
  if (!shortText(value.companyType, 60)) fail('companyType');
  if (!shortText(value.coreVariable, 120)) fail('coreVariable');
  if (!shortText(value.cycleStage, 120)) fail('cycleStage');
  if (!shortText(value.disclaimer, 400)) fail('disclaimer');

  if (!Array.isArray(value.sources) || value.sources.length < 1 || value.sources.length > 30) fail('sources');
  const sourceIds = new Set();
  for (const source of value.sources) {
    if (!Number.isInteger(source.id) || source.id <= 0 || sourceIds.has(source.id)) fail('source id');
    sourceIds.add(source.id);
    if (!shortText(source.title, 180)) fail('source title');
    if (!/^https:\/\//.test(String(source.url || ''))) fail('source url');
    if (source.date != null && !date(source.date)) fail('source date');
    if (source.locator != null && !shortText(source.locator, 240)) fail('source locator');
    if (source.kind != null && !shortText(source.kind, 40)) fail('source kind');
  }

  if (!Array.isArray(value.metrics) || value.metrics.length < 1 || value.metrics.length > 6) fail('metrics');
  for (const metric of value.metrics) {
    if (!shortText(metric.label, 60) || !shortText(metric.value, 50)) fail('metric');
    if (metric.note != null && !shortText(metric.note, 120)) fail('metric note');
    if (!refsOf(metric.refs, sourceIds)) fail('metric refs');
  }

  if (!Array.isArray(value.steps) || value.steps.length !== ANALYSIS_STEP_IDS.length) fail('steps');
  value.steps.forEach((step, i) => {
    if (step.id !== ANALYSIS_STEP_IDS[i]) fail('step id/order ' + i);
    if (!shortText(step.conclusion, 300)) fail('step conclusion ' + step.id);
    if (!listOfText(step.method, 2, 5)) fail('step method ' + step.id);
    if (step.method.some((x) => x.length > 220)) fail('step method length ' + step.id);
    if (!ANALYSIS_GRADES.includes(step.grade)) fail('step grade ' + step.id);
    if (!refsOf(step.refs, sourceIds)) fail('step refs ' + step.id);
    if (!checkVisual(step.visual)) fail('step visual ' + step.id);
    if (!Array.isArray(step.details) || step.details.length < 1 || step.details.length > 8) fail('step details ' + step.id);
    if (!step.details.every(checkBlock)) fail('step detail block ' + step.id);
    if (step.gap != null && !shortText(step.gap, 300)) fail('step gap ' + step.id);
    if (step.falsifier != null && !shortText(step.falsifier, 300)) fail('step falsifier ' + step.id);
  });
  if (value.steps.filter((step) => step.visual != null).length < 7) fail('too few visuals');

  if (!listOfText(value.risks, 1, 6)) fail('risks');
  if (!listOfText(value.falsifiers, 1, 6)) fail('falsifiers');
  if (!listOfText(value.nextChecks, 1, 8)) fail('nextChecks');

  return value;
}

export function isFreshAnalysis(analysis, now = Date.now()) {
  return Boolean(analysis?.expiresAt) && Date.parse(analysis.expiresAt) > now;
}

export function analysisToSummary(analysis) {
  return {
    symbol: analysis.symbol,
    exchange: analysis.exchange,
    name: analysis.name,
    industry: analysis.industry,
    conclusion: analysis.conclusion,
    asOf: analysis.asOf,
    latestReportDate: analysis.latestReportDate,
    latestReportName: analysis.latestReportName,
    generatedAt: analysis.generatedAt,
    expiresAt: analysis.expiresAt,
  };
}

import test from 'node:test';
import assert from 'node:assert/strict';
import {
  COMPLIANCE_AI_RULES,
  buildComplianceAssistantMessages,
  buildComplianceEducationPrompt,
  detectDirectAdviceRequest,
  detectBlockedInvestmentRequest,
  hasActionableInvestmentAdvice,
  isComplianceSafeTab,
  isComplianceSafeToolboxTab,
  parseComplianceFlag,
} from '../src/lib/compliancePolicy.mjs';
import { COMPLIANCE_FRAMEWORK_STEPS } from '../src/lib/framework.js';
import { isComplianceModeEnabled } from '../src/lib/complianceMode.js';
import { buildOneSpeechPrompt, buildVerdictOnlyPrompt } from '../src/lib/prompts.js';
import { buildComplianceStockChokeMessages, normalizeComplianceStockChokeResult } from '../src/lib/stockChoke.js';

test('合规开关解析：只接受明确的开启值', () => {
  for (const value of ['1', 'true', 'TRUE', 'on', 'yes', 'enabled']) {
    assert.equal(parseComplianceFlag(value), true, value);
  }
  for (const value of ['', '0', 'false', 'off', 'no', undefined, null]) {
    assert.equal(parseComplianceFlag(value), false, String(value));
  }
});

test('合规总开关只由服务端环境变量控制：默认关闭，可通过 COMPLIANCE_MODE 切换', () => {
  const previous = process.env.COMPLIANCE_MODE;
  try {
    delete process.env.COMPLIANCE_MODE;
    assert.equal(isComplianceModeEnabled(), false);
    process.env.COMPLIANCE_MODE = '1';
    assert.equal(isComplianceModeEnabled(), true);
    process.env.COMPLIANCE_MODE = '0';
    assert.equal(isComplianceModeEnabled(), false);
    process.env.COMPLIANCE_MODE = 'on';
    assert.equal(isComplianceModeEnabled(), true);
  } finally {
    if (previous === undefined) delete process.env.COMPLIANCE_MODE;
    else process.env.COMPLIANCE_MODE = previous;
  }
});

test('合规模式导航只开放安全模块', () => {
  assert.deepEqual(
    ['ask', 'pools', 'breakfast', 'industry-cycle', 'index-dewater', 'toolbox'].map(isComplianceSafeTab),
    [true, true, true, true, true, true],
  );
  for (const tab of ['master-league', 'radar', 'zen', 'strategy-gallery']) {
    assert.equal(isComplianceSafeTab(tab), false, tab);
  }
  assert.equal(isComplianceSafeToolboxTab('fundamental'), true);
  assert.equal(isComplianceSafeToolboxTab('munger'), true);
  assert.equal(isComplianceSafeToolboxTab('naval'), true);
  assert.equal(isComplianceSafeToolboxTab('supply-chain'), true);
  for (const tab of ['zen', 'strategy-gallery']) {
    assert.equal(isComplianceSafeToolboxTab(tab), false, tab);
  }
});

test('研究模块允许股票代码输入，但仍拦截直接买卖诉求', () => {
  assert.equal(detectDirectAdviceRequest('分析 600519 的现金流和商业模式').blocked, false);
  assert.equal(detectDirectAdviceRequest('帮我研究贵州茅台的供应链位置').blocked, false);
  assert.equal(detectDirectAdviceRequest('600519 现在能不能买').blocked, true);
  assert.equal(detectDirectAdviceRequest('给我一个目标价和仓位').blocked, true);
});

test('合规输入拦截：识别证券代码、买卖判断、目标价、推荐和预测', () => {
  const blocked = [
    '600519 现在能不能买？',
    '贵州茅台目标价是多少？',
    '推荐几只明天会涨的股票',
    '这只股票应该加仓还是减仓？',
    '帮我分析一下英伟达的买点',
    '预测一下它未来能涨到多少',
  ];
  for (const query of blocked) {
    assert.equal(detectBlockedInvestmentRequest(query).blocked, true, query);
  }

  const allowed = [
    '什么是自由现金流？',
    'ROE 和 ROIC 有什么区别？',
    '如何计算毛利率？',
    '怎样读懂经营活动现金流净额？',
    '安全边际是什么意思？',
  ];
  for (const query of allowed) {
    assert.equal(detectBlockedInvestmentRequest(query).blocked, false, query);
  }
});

test('合规输出检查：拦截直接交易建议，不误伤免责声明', () => {
  assert.equal(hasActionableInvestmentAdvice('建议买入该股，目标价 30 元。'), true);
  assert.equal(hasActionableInvestmentAdvice('可以考虑加仓，预计上涨 20%。'), true);
  assert.equal(hasActionableInvestmentAdvice('目标价 25 元，止损位 18 元。'), true);
  assert.equal(hasActionableInvestmentAdvice('本助手不提供目标价、买入建议或个股推荐。'), false);
  assert.equal(hasActionableInvestmentAdvice('不建议买入该股，也不提供交易判断。'), false);
  assert.equal(hasActionableInvestmentAdvice('目标价是分析师给出的预测价格，不代表交易指令。'), false);
});

test('合规助手提示词使用服务端固定规则', () => {
  const messages = buildComplianceAssistantMessages('什么是自由现金流？');
  assert.equal(messages.length, 3);
  assert.match(messages[0].content, /投研助手/);
  assert.match(messages[1].content, /不评价任何具体证券/);
  assert.equal(messages[2].content, '什么是自由现金流？');
  assert.match(COMPLIANCE_AI_RULES, /目标价|买卖区间|仓位/);
  assert.match(buildComplianceEducationPrompt('什么是 ROE？'), /不提供买卖建议/);
});

test('大师PK合规提示词保留风格但删除买卖裁决字段', () => {
  const investors = [
    { id: 'buffett', name: '巴菲特', title: '价值投资者', style: '价值投资', personality: '理性', quote: '安全边际' },
    { id: 'munger', name: '芒格', title: '多元思维', style: '质量投资', personality: '犀利', quote: '反过来想' },
  ];
  const speech = buildOneSpeechPrompt('分析一家公司的商业模式和风险', investors, [], 'munger', true);
  assert.match(speech, /AI 对公开方法论/);
  assert.match(speech, /不得给出买入、卖出、持有/);
  assert.doesNotMatch(speech, /"stance"|BULL|BEAR|看多|看空/);
  const verdict = buildVerdictOnlyPrompt('问题', '开场', '讨论', '散场', true);
  assert.match(verdict, /研究纪要/);
  assert.match(verdict, /verification/);
  assert.doesNotMatch(verdict, /bullCount|bearCount|valuationNote|trapWarning|看多|看空/);
});

test('巴菲特的早餐合规步骤使用研究型标题，不出现标的落地和操作节奏', () => {
  const titles = COMPLIANCE_FRAMEWORK_STEPS.map((step) => step.title);
  assert.ok(titles.includes('研究纪要'));
  assert.ok(titles.some((title) => /风险与反证/.test(title)));
  assert.ok(!titles.some((title) => /标的落地|操作节奏|核心结论/.test(title)));
});


test('合规版供应链提示词与归一化：不列公司、不出真瓶颈结论、不给交易建议', () => {
  const messages = buildComplianceStockChokeMessages({ industry: 'AI 算力链', market: 'CN', focus: '光模块' });
  assert.match(messages[0].content, /严禁列出任何上市公司名称、股票代码、候选标的/);
  assert.match(messages[0].content, /不输出任何评分、chokeScore/);
  const normalized = normalizeComplianceStockChokeResult({
    summary: { cycleType: '需求爆发', cycleStage: '待核验', verdict: '存在明确瓶颈候选', thesis: '测试摘要', confidence: '低' },
    supplyChain: [{ layer: '上游', node: '材料', role: '角色', chokeScore: 92, bottleneck: '待核验', chokeReasons: ['扩产周期'], dataStatus: '待核验' }],
    chokePoints: [{ rank: 1, node: '材料', why: '待核验', barrier: '待核验', substitution: '待核验', watchMetric: '待核验', evidenceNeeded: ['公告'] }],
    candidates: [{ name: '测试公司', symbol: '600000', verdict: '真瓶颈候选' }],
    crossCheck: { bull: ['需求增长待核验'], bear: ['替代风险'] },
    dataGaps: ['产能数据缺失'],
  });
  assert.equal(normalized.compliance, true);
  assert.deepEqual(normalized.candidates, []);
  assert.equal(normalized.summary.verdict, '结构性假设（待核验）');
  assert.equal(normalized.supplyChain[0].chokeScore, undefined);
  assert.equal(JSON.stringify(normalized).includes('测试公司'), false);
  assert.match(normalized.horizons.short, /核验的公开事件与数据/);
  assert.doesNotMatch(JSON.stringify(normalized), /小盘股|资金信号|真瓶颈候选/);
  assert.equal(hasActionableInvestmentAdvice('本报告不列具体上市公司，不提供买入建议、目标价或仓位判断。'), false);
});

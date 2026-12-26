// Optional Playwright smoke test for a local full-mode server. All data requests use fixtures.
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';

const { chromium } = createRequire(import.meta.url)('playwright');
const origin = 'http://localhost:' + Number(process.env.PORT || 3286);
const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH });
const errors = [];
const speech = '看一家企业的盈利质量，先把利润表和现金流量表放在一起。\n如果收入持续增长，应收账款却增长得更快，就需要核对回款周期、客户结构和信用政策。';
const record = {
  id: 1, ts: Date.now(), query: '为什么利润增长，现金流反而减少？', selected: ['buffett', 'munger'],
  rounds: [{ type: 'round', hostOpening: '今天从现金流和利润之间的差异谈起。',
    discussion: ['buffett', 'munger'].map(investorId => ({ investorId, content: speech, stance: 'NEUTRAL', keyPoint: '关注回款周期的变化。' })),
    verdict: { summary: '结合经营现金流和应收账款判断。' } }],
};

async function open(width) {
  const page = await browser.newPage({ viewport: { width, height: 844 }, isMobile: width < 901, hasTouch: width < 901, locale: 'zh-CN' });
  page.setDefaultTimeout(8000);
  page.on('pageerror', e => errors.push(e.message));
  await page.route('**/api/**', route => {
    const path = new URL(route.request().url()).pathname;
    if (path === '/api/features/access') return route.fulfill({ json: { features: {} } });
    if (path === '/api/chat') return route.fulfill({ json: { content: [{ text: JSON.stringify({
      discussion: [{ investorId: 'buffett', content: '继续核对回款。', stance: 'NEUTRAL' }],
    }) }] } });
    if (path === '/api/breakfast') return route.fulfill({ json: { result: { text: speech, summary: speech } } });
    if (path === '/api/fundamental') return route.fulfill({ json: { result: { stockName: '研究示例', research: speech } } });
    if (path === '/api/munger') return route.fulfill({ json: { result: { content: speech } } });
    return route.fulfill({ status: 503, json: { error: '本地离线测试' } });
  });
  await page.addInitScript(entry => localStorage.setItem('debate-history-v1', JSON.stringify([entry])), record);
  await page.goto(origin);
  await page.addStyleTag({ content: 'nextjs-portal{display:none}' });
  await page.locator(width <= 900 ? '.phone-catalog:visible' : '.question-input:visible').waitFor();
  return page;
}

async function checkPage(page) {
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth), 0, page.url());
  assert.doesNotMatch(await page.locator('body').innerText(), /分享给好友|分享链接|分享海报|复制链接|分享给朋友/);
}
async function capture(page, name) {
  if (process.env.H5_SCREENSHOTS) await page.screenshot({ path: process.env.H5_SCREENSHOTS + '/' + name + '.png' });
}

try {
  const quick = await open(390);
  await quick.locator('.quick-resume').click();
  await quick.waitForSelector('.speech-content');
  await quick.locator('.phone-back').click();
  await quick.locator('.quick-composer textarea').fill(record.query);
  await quick.locator('.quick-send').click();
  await quick.waitForSelector('.speech-content');
  assert.equal(await quick.evaluate(() => Number(localStorage.thinktank_free_quota || 0)), 0);
  await quick.locator('.phone-back').click();
  await quick.locator('.quick-composer textarea').fill('如何理解现金流？');
  await quick.locator('.quick-members').click();
  await quick.waitForSelector('.phone-picker[open]');
  await quick.locator('.phone-done').click();
  assert.equal(await quick.inputValue('.question-input'), '如何理解现金流？');
  await quick.locator('.phone-back').click();
  await quick.locator('.market-preview:has-text("鱼池指数"):has-text("重试")').waitFor();
  let fishRequest;
  await quick.route('**/api/pools', route => {
    const body = route.request().postDataJSON();
    if (body.poolId) {
      fishRequest = body.poolId;
      return route.fulfill({ status: 503, json: {error:'离线'} });
    }
    return route.fulfill({json: {ok:true, result: {
      short: {today: {date:'2026-01-09', ret:1.22, up:40, down:20}}, temperature:{today:64},
    }}});
  });
  await quick.locator('.market-preview:has-text("鱼池指数")').click();
  const detailLoaded = quick.waitForResponse(res => res.url().endsWith('/api/pools') && res.request().postDataJSON().poolId);
  await quick.locator('.market-preview:has-text("+1.22%")').click();
  await quick.waitForSelector('.sp-back');
  await detailLoaded;
  assert.equal(fishRequest, 'pool_cambrian');
  await quick.close();
  console.log('PASS quick composer, cached discussion, roster, quote retry and fish pool');

  const page = await open(390);
  const click = selector => page.locator(selector).first().click();
  const tab = async id => {
    if (await page.isVisible('.phone-back')) await click('.phone-back');
    await click('[data-feature="' + id + '"]');
    await page.waitForSelector('[data-section="' + id + '"]');
  };
  await page.waitForTimeout(500);
  await checkPage(page);
  assert.equal(await page.locator('.mobile-tab').count(), 0);
  assert.equal(await page.locator('[data-feature]').count(), 10);
  await capture(page, 'home');
  await tab('ask');
  await click('.phone-start .phone-row button');
  await capture(page, 'picker');
  await click('.phone-picker .mini-btn');
  await page.fill('.phone-picker input', '巴菲特');
  await click('.phone-picker .master-row');
  await click('.phone-done');
  assert.equal(await page.locator('.phone-roster button').count(), 1);
  await click('.phone-question');
  assert.equal(await page.inputValue('.question-input'), await page.locator('.phone-question').first().innerText());
  await page.locator('.question-input').blur();
  await click('.mobile-header [aria-label="历史对话"]');
  await click('.history-item');
  await page.waitForSelector('.speech-content');
  assert.equal(await page.locator('.speech-content').count(), 2);
  await checkPage(page);
  await capture(page, 'read');
  await click('.phone-aa');
  await click('.phone-sizes button:last-child');
  await click('.phone-setting');
  await capture(page, 'settings');
  await click('.phone-outline button:nth-of-type(2)');
  await page.waitForFunction(() => window.scrollY > 100);
  await page.evaluate(() => scrollTo(0, 0));
  await page.waitForFunction(() => document.documentElement.dataset.theme === 'dark');
  await page.reload();
  await page.addStyleTag({ content: 'nextjs-portal{display:none}' });
  await page.waitForSelector('.speech-content');
  await page.waitForFunction(() => getComputedStyle(document.querySelector('.speech-content')).fontSize === '21px');
  assert.equal(await page.locator('.speech-content').first().evaluate(el => getComputedStyle(el).fontSize), '21px');
  await checkPage(page);
  await capture(page, 'large');
  await page.evaluate(() => scrollTo(0, 350));
  await page.waitForTimeout(120);
  await tab('pools');
  await page.waitForSelector('.sp-pool');
  await click('.sp-pool');
  await page.waitForSelector('.sp-back');
  await checkPage(page);
  await click('.sp-back');
  await tab('ask');
  await page.waitForTimeout(200);
  assert.equal(await page.evaluate(() => scrollY), 350);
  await click('.phone-title');
  await page.waitForFunction(() => scrollY === 0);
  await page.fill('.followup-input', '还要看什么？');
  await click('.btn-followup');
  await page.waitForSelector('.speech-content:has-text("继续核对回款")');
  await page.waitForSelector('.phone-discussion button');
  await click('.phone-discussion button');
  await page.waitForSelector('.question-input');
  await click('.phone-back');
  await page.waitForSelector('.phone-catalog');
  await capture(page, 'hall');
  assert.doesNotMatch(await page.locator('body').innerText(), /赞助|打赏/);
  await click('.phone-support [title="扫码反馈问题或建议"]');
  await page.waitForSelector('a:has-text("新窗口打开")');
  await page.keyboard.press('Escape');

  await tab('breakfast');
  await click('.bk-news-row');
  await click('.bk-mode-switch button');
  await click('.bk-start-btn');
  await page.waitForSelector('.bk-quick-summary-text');
  await checkPage(page);
  await capture(page, 'news');
  await click('.bk-mobile-back');
  await page.waitForSelector('.bk-news-row');
  assert.equal(await page.isVisible('.bk-main-col'), false);
  await click('.phone-resume');
  await page.waitForSelector('.bk-turn-row-text');
  await page.close();
  console.log('PASS debate, history, font, theme, scroll, pools, hall, feedback, news');

  const tools = await open(390);
  let requests = 0;
  tools.on('request', req => { if (req.url().includes('/api/fundamental')) requests++; });
  await tools.locator('[data-feature=fundamental]').click();
  const field = tools.locator('.fnd-main input').first();
  for (const [symbol, count] of [['600519', 1], ['600519', 1], ['600328', 2], ['600000', 2]]) {
    await field.fill(symbol);
    await tools.locator('.fnd-main .mg-link-row .mg-btn').click();
    if (symbol === '600000') {
      await tools.waitForSelector('.trial-sheet[open]');
      await tools.locator('.trial-key').click();
      await tools.waitForSelector('.ai-settings-panel');
    } else await tools.waitForSelector('.mg-result');
    assert.equal(await tools.evaluate(() => Number(localStorage.thinktank_free_quota)), count);
    assert.equal(requests, count);
  }
  await tools.locator('.ai-settings-close').click();
  await tools.evaluate(() => localStorage.setItem('thinktank_ai_config', JSON.stringify({ apiKey: 'fixture' })));
  await tools.locator('.fnd-main .mg-link-row .mg-btn').click();
  await tools.waitForSelector('.mg-result');
  assert.equal(requests, 3);
  assert.equal(await tools.evaluate(() => Number(localStorage.thinktank_free_quota)), 2);
  await checkPage(tools);
  await tools.locator('.phone-history-toggle').click();
  await tools.locator('.fnd-history-item').last().click();
  assert.equal(await tools.isVisible('.fnd-history-list'), false);
  await tools.locator('.phone-back').click();
  await tools.locator('[data-feature=munger]').click();
  await tools.locator('#toolbox-panel-munger input.mg-input').first().fill('https://example.org/report.pdf');
  await tools.locator('#toolbox-panel-munger .mg-btn').first().click();
  await tools.waitForSelector('#toolbox-panel-munger .mg-result');
  await checkPage(tools);
  const reportField = tools.locator('#toolbox-panel-munger input.mg-input').first();
  await reportField.fill('https://example.org/report.pdf');
  let repeated = false;
  tools.on('request', req => { if (req.url().includes('/api/munger')) repeated = true; });
  await tools.locator('#toolbox-panel-munger .mg-btn').first().click();
  await tools.waitForTimeout(150);
  assert.equal(repeated, false);
  await tools.close();
  console.log('PASS quota, research, history, report');

  const hub = await open(390);
  await hub.locator('.catalog-common .phone-row button').click();
  await hub.locator('.catalog-editor button:has-text("巴菲特")').click();
  await hub.locator('.catalog-editor button:has-text("行业周期")').click();
  await capture(hub, 'editor');
  await hub.locator('.catalog-editor button:has-text("完成")').click();
  await hub.reload();
  await hub.waitForSelector('.catalog-shortcuts [data-feature=industry-cycle]');
  assert.equal(await hub.locator('.catalog-shortcuts button').count(), 4);
  const search = hub.getByRole('searchbox');
  await search.fill('找不到');
  await hub.waitForSelector('text=没有找到相关功能');
  await search.fill('年报');
  await capture(hub, 'search');
  await search.press('Enter');
  await hub.waitForSelector('[data-section=munger]');
  assert.ok(hub.url().includes('tab=toolbox&tool=munger'));
  await hub.goBack();
  await hub.waitForSelector('.phone-catalog');
  assert.equal(await search.inputValue(), '年报');
  await hub.goForward();
  await hub.waitForSelector('[data-section=munger]');
  await hub.locator('.phone-back').click();
  await hub.locator('[aria-label=清空搜索]').click();
  await hub.locator('[data-feature=industry-cycle]').click();
  await hub.waitForSelector('[data-section=industry-cycle]');
  await checkPage(hub);
  await hub.locator('.phone-back').click();
  await hub.locator('[data-feature=index-dewater]').click();
  await hub.waitForSelector('[data-section=index-dewater]');
  await checkPage(hub);
  await hub.goto(origin + '/?tab=naval');
  await hub.waitForSelector('[data-section=naval]');
  await hub.locator('.phone-back').click();
  await hub.waitForSelector('.phone-catalog');
  assert.equal(hub.url(), origin + '/');
  await hub.close();
  console.log('PASS shortcuts, search, back/forward and legacy link');

  const narrow = await open(320);
  const ids = await narrow.locator('[data-feature]').evaluateAll(nodes => nodes.map(n => n.dataset.feature));
  for (const id of ids) {
    await narrow.locator('[data-feature="' + id + '"]').click();
    const title = '[data-section="' + id + '"]';
    await narrow.waitForSelector(title);
    await narrow.reload();
    await narrow.waitForSelector(title);
    await narrow.waitForSelector('.module-loading:visible', { state: 'hidden' });
    await narrow.waitForTimeout(200);
    assert.equal(await narrow.isVisible('[id^=toolbox-tab-]:visible'), false);
    await checkPage(narrow);
    await capture(narrow, 'narrow-' + id);
    await narrow.locator('.phone-back').click();
    await narrow.waitForSelector('.phone-catalog');
  }
  await narrow.close();
  console.log('PASS 320px all public modules, reload and return');
  const desktop = await open(1440);
  await checkPage(desktop);
  assert.equal(await desktop.isVisible('.mobile-header'), false);
  assert.equal(await desktop.isVisible('.phone-catalog'), false);
  assert.deepEqual(await desktop.locator('.vt-label').allInnerTexts(), ['大师PK','大师的选股池','巴菲特的早餐','行业周期分析','上证指数脱水','功能箱']);
  await desktop.locator('.app-sidebar [title="扫码反馈问题或建议"]').click();
  await desktop.waitForSelector('[aria-label="问题反馈二维码"] img');
  await desktop.waitForSelector('[aria-label="问题反馈二维码"] a[target="_blank"]');
  await desktop.keyboard.press('Escape');
  await desktop.locator('.app-sidebar [title="扫码反馈问题或建议"]').click();
  await desktop.mouse.click(900, 300);
  assert.equal(await desktop.isVisible('[aria-label="问题反馈二维码"]'), false);
  await desktop.close();
  assert.deepEqual(errors, []);
  console.log('PASS desktop feedback, no page errors');
} finally {
  await browser.close();
}

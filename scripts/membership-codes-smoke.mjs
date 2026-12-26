// Run only against an isolated local test store. No external payment or email.
import { createRequire } from 'node:module';
import assert from 'node:assert/strict';
const { chromium } = createRequire(import.meta.url)('playwright');
const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH });
const origin = 'http://127.0.0.1:' + Number(process.env.PORT || 3465);
const errors = [];
async function login(width, name) {
  const page = await browser.newPage({ viewport: { width, height: 844 }, locale: 'zh-CN' });
  page.setDefaultTimeout(7000);
  page.on('pageerror', e => errors.push(e.message));
  await page.route('**/api/**', route => route.request().url().startsWith(origin + '/api/membership/')
    ? route.continue() : route.fulfill({ status: 503, json: {} }));
  await page.goto(origin);
  await page.getByRole('button', { name: '会员中心' }).click();
  await page.getByText('立即开通年度会员').click();
  await page.getByText('注册或登录后开通').click();
  await page.getByPlaceholder(/测试账号/).fill(name);
  await page.getByText('登录并继续').click();
  await page.waitForFunction(() => document.querySelector('img[alt="微信收款码"]')?.naturalWidth > 0);
  assert.equal(await page.getByAltText('添加会员客服微信').count(), 0);
  await page.getByText('支付宝支付', { exact: true }).click();
  await page.waitForFunction(() => document.querySelector('img[alt="支付宝收款码"]')?.naturalWidth > 0);
  await checkWidth(page);
  await page.getByText('已付款，添加微信领码').click();
  await page.getByText(/添加后发送付款成功截图/).waitFor();
  await page.waitForFunction(() => document.querySelector('img[alt="添加会员客服微信"]')?.naturalWidth > 0);
  return page;
}
async function checkWidth(page) {
  assert.ok(await page.getByRole('dialog').evaluate(el => el.scrollWidth <= el.clientWidth + 1));
}
try {
  const buyer = await login(390, 'buyer-' + Date.now());
  await checkWidth(buyer);
  assert.equal(await buyer.getByText('发码管理').count(), 0);
  assert.equal(await buyer.getByText(/会员编号/).count(), 0);
  const admin = await login(1440, 'admin');
  admin.on('dialog', d => d.accept());
  await admin.getByText('发码管理').click();
  assert.equal(await admin.getByLabel('会员编号').count(), 0);
  await admin.getByText('确认收款并生成兑换码').click();
  await admin.getByText('复制兑换码').waitFor();
  await checkWidth(admin);
  const code = await admin.locator('[role=dialog] code').innerText();
  await buyer.locator('#member-code').fill(code);
  await buyer.getByText('立即兑换').click();
  await buyer.getByText(/兑换成功/).waitFor();
  await buyer.getByRole('tab', { name: '我的订单' }).click();
  await buyer.getByText(/兑换码开通/).waitFor();
  await checkWidth(buyer);
  await admin.getByLabel('按兑换码尾号查询').fill(code.slice(-4));
  await admin.getByRole('dialog').getByText('查询', { exact: true }).click();
  await admin.getByRole('dialog').getByText(/已兑换/).waitFor();
  await buyer.reload();
  await buyer.getByRole('button', { name: '会员中心' }).click();
  await buyer.getByText(/有效期至/).waitFor();
  assert.deepEqual(errors, []);
  console.log('PASS 390px user + 1440px admin, issue, redeem, order, refresh');
} finally { await browser.close(); }

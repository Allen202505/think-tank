// Local production build, membership on, test mode off. Mock all remote APIs.
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';

const { chromium } = createRequire(import.meta.url)('playwright');
const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH });
const origin = 'http://127.0.0.1:' + Number(process.env.PORT || 3463);
try {
  const preview = process.env.MEMBERSHIP_PREVIEW === '1';
  for (const width of [390, 1440]) {
    for (const quick of preview ? [true] : [true, false]) {
    const page = await browser.newPage({ viewport: { width, height: 844 }, locale: 'zh-CN' });
    page.setDefaultTimeout(7000);
    const user = { id: 'test-user', email: 'tester@example.org', app_metadata: { provider: 'email' }, user_metadata: {} };
    const session = { access_token: 'fixture-session', token_type: 'bearer', expires_in: 3600, refresh_token: 'fixture-refresh', user };
    const orders = [];
    const errors = [];
    page.on('pageerror', e => errors.push(e.message));
    await page.route('**/api/**', route => {
      const req = route.request();
      const path = new URL(req.url()).pathname;
      const authorized = req.headers().authorization === 'Bearer ' + session.access_token;
      if (path.endsWith('/auth/v1/otp')) return route.fulfill({ json: {} });
      if (path.endsWith('/auth/v1/verify')) return route.fulfill({ json: session });
      if (path === '/api/membership/status') {
        return route.fulfill({ json: { ok: true, enabled: true, user: authorized ? user : null, trialRemaining: 0, providers: ['wechat'] } });
      }
      if (path === '/api/membership/orders') {
        orders.push({ authorized, ...req.postDataJSON() });
        return route.fulfill({ json: { ok: true, order: { id: 'fixture', status: 'pending' } } });
      }
      return route.fulfill({ status: 503, json: { error: '离线测试' } });
    });
    await page.goto(origin);
    await page.getByRole('button', { name: '会员中心' }).click();
    const shortcut = page.getByRole('button', { name: '注册 / 登录', exact: true });
    await shortcut.click();
    await page.locator('.auth-close').click();
    if (!quick) await page.getByText('立即开通年度会员').click();
    const trigger = quick ? shortcut : page.getByText('注册或登录后购买');
    assert.equal(await page.locator('.auth-overlay').count(), 0);
    await trigger.click();
    const email = page.locator('.auth-overlay input[type=email]');
    await email.click();
    await page.locator('.auth-close').click();
    assert.equal(orders.length, 0);
    await trigger.click();
    await email.fill(user.email);
    await page.locator('.auth-submit').click();
    await page.fill('#email-code', '123456');
    assert.equal(orders.length, 0);
    await page.locator('.auth-submit').click();
    if (quick) {
      await shortcut.waitFor({state:'hidden'});
      await page.getByText(preview ? '已登录' : '免费用户', {exact:true}).first().waitFor();
      assert.equal(orders.length, 0);
      assert.ok(await page.getByRole('dialog').evaluate(el => el.scrollWidth <= el.clientWidth + 1));
    } else {
      await page.getByText('请使用微信扫码支付').waitFor();
    assert.deepEqual(orders, [{ authorized: true, planId: 'annual', provider: 'wechat' }]);
    }
    assert.deepEqual(errors, []);
    await page.close();
    console.log('PASS', width, quick ? 'quick login without order' : 'checkout after authentication only');
    }
  }
} finally {
  await browser.close();
}

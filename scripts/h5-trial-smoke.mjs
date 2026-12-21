// Start the local full build with membership off. All network calls to Supabase, AI and invitations are mocked.
import { createRequire } from 'node:module';
import assert from 'node:assert/strict';

const { chromium } = createRequire(import.meta.url)('playwright');
const origin = 'http://localhost:' + Number(process.env.PORT || 3286);
const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH });
const errors = [];
let bound = false;
let binds = 0;
const ownerCode = 'A1B2C3D4';
function session(email) {
  const user = { id: email.split('@')[0], email, app_metadata: { provider:'email' }, user_metadata: {} };
  return { access_token: 'fixture-' + user.id, token_type: 'bearer', expires_in: 3600, refresh_token:'fixture-refresh', user };
}
async function account(page) {
  await page.locator('.phone-aa').click();
  await page.locator('.phone-settings[open] .phone-setting').last().click();
  await page.waitForSelector('.auth-panel');
}
async function login(page, email) {
  await page.locator('.auth-panel [type=email]').fill(email);
  await page.locator('.auth-submit').click();
  await page.waitForSelector('#email-code');
  assert.ok(await page.locator('.auth-show').isDisabled());
  await page.fill('#email-code','000000');
  await page.locator('.auth-submit').click();
  await page.waitForSelector('.auth-error');
  assert.match(await page.innerText('.auth-error'), /错误或已过期/);
  await page.fill('#email-code','123456');
  if (email.startsWith('guest')) await capture(page,'otp');
  await page.locator('.auth-submit').click();
}
async function open(width, link = origin) {
  const page = await browser.newPage({ viewport: {width, height:844}, isMobile:width<=900, hasTouch:width<=900, locale:'zh-CN' });
  page.setDefaultTimeout(9000);
  page.on('pageerror', e => errors.push(e.message));
  await page.route('**/api/**', route => {
    const path = new URL(route.request().url()).pathname;
    if (path.endsWith('/auth/v1/otp')) {
      assert.equal(route.request().postDataJSON().create_user, true);
      return route.fulfill({json:{}});
    }
    if (path.endsWith('/auth/v1/verify')) {
      const {email, token, type} = route.request().postDataJSON();
      assert.equal(type,'email');
      return token === '123456' ? route.fulfill({json:session(email)})
        : route.fulfill({status:403,json:{error_code:'otp_expired', msg:'expired'}});
    }
    if (path.endsWith('/auth/v1/token')) return route.fulfill({json:session('existing@example.org')});
    if (path.includes('/rest/v1/')) return route.fulfill({json:[]});
    if (path === '/api/account/invite') {
      const host = route.request().headers().authorization === 'Bearer fixture-host';
      if (route.request().method()==='GET') return route.fulfill({ json:{
        ok:true, code:host ? ownerCode : 'ABCD1111', invited:Number(host && bound), bound:!host && bound,
      }});
      binds++;
      assert.equal(route.request().postDataJSON().code,ownerCode);
      if(route.request().headers().authorization==='Bearer fixture-offline') return route.fulfill({status:503,json:{ok:false}});
      assert.equal(route.request().headers().authorization, 'Bearer fixture-guest');
      bound = true;
      return route.fulfill({json:{ok:true,status:'pending'}});
    }
    if (path === '/api/features/access') return route.fulfill({json:{features:{}}});
    if (path === '/api/fundamental') return route.fulfill({json:{result:{stockName:'样本',research:'样本正文'}}});
    return route.fulfill({status:503,json:{error:'offline'}});
  });
  await page.addInitScript(() => {
    Object.defineProperty(navigator, 'share', {value:async data => {
      window.shared = data;
      if (window.cancelShare) throw new DOMException('Cancelled', 'AbortError');
    }});
    Object.defineProperty(navigator, 'clipboard', {value:{writeText:async text=>{window.copied=text;}}});
  });
  await page.goto(link);
  await page.addStyleTag({content:'nextjs-portal{display:none}'});
  return page;
}
async function capture(page, name) {
  if (!process.env.H5_SCREENSHOTS) return;
  await page.waitForTimeout(350);
  await page.screenshot({path:process.env.H5_SCREENSHOTS + '/' + name + '.png'});
}
async function submit(page, symbol, expected) {
  await page.locator('.fnd-main input').first().fill(symbol);
  const received = expected === 'report' && page.waitForResponse(r=>r.url().endsWith('/api/fundamental'));
  await page.locator('.fnd-main .mg-link-row .mg-btn').click();
  if (received) await received;
  await page.waitForSelector({report:'.mg-result', offer:'.trial-sheet[open]', settings:'.ai-settings-panel'}[expected]);
}

try {
  const host = await open(390);
  await host.waitForSelector('.trial-remaining');
  await host.locator('.quick-idea button').first().click();
  assert.ok(await host.inputValue('.quick-composer textarea'));
  await host.locator('[data-feature=fundamental]').click();
  await submit(host,'600519','report');
  await submit(host,'600328','report');
  await host.waitForSelector('.trial-toast');
  await submit(host,'600000','offer');
  await host.getByText('登录后获取专属链接').click();
  await login(host,'host@example.org');
  await host.waitForSelector('.trial-ticket img');
  await capture(host,'trial');
  await host.evaluate(()=>{window.cancelShare=true});
  await host.locator('.trial-primary').click();
  await host.waitForSelector('text=已取消，仍可再次邀请。');
  await host.evaluate(()=>{window.cancelShare=false});
  await host.locator('.trial-primary').click();
  const payload = await host.evaluate(()=>window.shared);
  const url = new URL(payload.url);
  assert.equal(url.pathname,'/');
  assert.equal(url.search,'?invite=' + ownerCode);
  assert.equal(url.hash,'');
  assert.doesNotMatch(JSON.stringify(payload),/600519|600000|600328|aiConfig|apiKey|样本/);
  await host.locator('.trial-copy').click();
  assert.equal(await host.evaluate(()=>window.copied),payload.url);
  assert.equal(binds,0);
  const guest = await open(320,payload.url);
  await guest.waitForFunction(()=>!location.search);
  await guest.reload();
  await account(guest);
  assert.equal(binds,0);
  assert.match(await guest.innerText('.auth-invite summary'),/A1B2C3D4/);
  await login(guest,'guest@example.org');
  await guest.waitForSelector('text=已绑定好友邀请。');
  assert.equal(binds,1);
  await host.evaluate(()=>window.dispatchEvent(new Event('focus')));
  await host.waitForSelector('text=邀请已生效',{timeout:15000});
  await host.locator('.trial-primary').click();
  assert.equal(await host.locator('.fnd-main input').first().inputValue(),'600000');
  await submit(host,'600000','report');
  assert.equal(await host.evaluate(()=>localStorage.thinktank_h5_bonus_used),'1');
  await host.reload();
  await host.locator('.phone-back').click();
  await host.waitForSelector('text=奖励剩 1 次');
  await account(host);
  await host.waitForSelector('#account-link');
  assert.equal(await host.inputValue('#account-link'),payload.url);
  await capture(host,'account');
  await host.locator('.auth-close').click();
  await host.locator('[data-feature=fundamental]').click();
  await submit(host,'000858','report');
  await submit(host,'000001','settings');
  assert.deepEqual(await host.evaluate(()=>[localStorage.thinktank_free_quota,localStorage.thinktank_h5_bonus_used]),['2','2']);
  const pc = await open(1440);
  await pc.evaluate(()=>localStorage.thinktank_free_quota='2');
  await pc.locator('.question-input').fill('体验入口验证');
  await pc.locator('.btn-submit').click();
  await pc.waitForSelector('.ai-settings-panel');
  assert.equal(await pc.isVisible('.trial-sheet[open]'),false);
  const draft = await open(320);
  await draft.evaluate(() => { localStorage.thinktank_free_quota='2'; });
  await draft.locator('.quick-composer textarea').fill('讨论草稿');
  await draft.locator('.quick-send').click();
  await draft.waitForSelector('.trial-sheet[open]');
  await draft.locator('.trial-sheet .phone-row button').click();
  assert.equal(await draft.inputValue('.question-input'), '讨论草稿');
  const existing = await open(390,payload.url);
  await account(existing);
  await existing.getByText('密码登录').click();
  await existing.fill('.auth-panel [type=email]','existing@example.org');
  await existing.fill('#login-password','password-fixture');
  await existing.locator('.auth-submit').click();
  await existing.waitForSelector('.auth-panel',{state:'hidden'});
  assert.equal(binds,1);
  const offline = await open(390,payload.url);
  await account(offline);
  await login(offline,'offline@example.org');
  await offline.waitForSelector('.auth-note:has-text("暂未绑定")');
  assert.equal(await offline.innerText('.auth-email'),'offline@example.org');
  assert.deepEqual(errors,[]);
  console.log('PASS H5 invite, cancellation, copy, email OTP, signup attribution, password login, invite failure, quota +2, reload, exhaustion, desktop fallback');
} finally { await browser.close(); }

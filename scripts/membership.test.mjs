import test from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';

const tmpFile = path.join(os.tmpdir(), `thinktank-membership-${process.pid}-${Date.now()}.json`);
process.env.MEMBERSHIP_ENABLED = '1';
process.env.MEMBERSHIP_TEST_MODE = '1';
process.env.MEMBERSHIP_STORE = 'local';
process.env.MEMBERSHIP_STORE_FILE = tmpFile;

const store = await import('../src/lib/membershipStore.js');
const { withMembershipRoute, getMembershipStatusForRequest, createCheckoutForRequest, mockPayOrderForRequest, getMembershipOrderForRequest } = await import('../src/lib/membershipServer.js');
const { FEATURE_COSTS } = await import('../src/lib/membershipPlans.mjs');
const { verifyAlipayNotify, verifyWeChatNotify, decryptWeChatResource, alipaySignContent } = await import('../src/lib/paymentProviders.js');

const userA = { id: 'user-a', email: 'a@test.local' };
const userB = { id: 'user-b', email: 'b@test.local' };
const userC = { id: 'user-c', email: 'c@test.local' };

test.after(async () => {
  try { await fs.rm(tmpFile, { force: true }); } catch { /* ignore */ }
});

async function activate(user, points = 100) {
  const outTradeNo = crypto.randomUUID();
  await store.createMembershipOrder({ user, plan: { id: 'annual', priceCents: 9800, points: 1200 }, provider: 'wechat', outTradeNo });
  await store.completeMembershipOrder(outTradeNo, { provider: 'wechat', providerTradeNo: crypto.randomUUID() });
  if (points < 1200) await store.consumeMembershipPoints(user, { feature: 'fundamental', cost: 1200 - points, chargeKey: 'fixture' });
}

test('新用户不再额外领取注册送分，保留邀请码', async () => {
  const res = await store.ensureMembershipAccount(userA);
  assert.equal(res.ok, true);
  assert.equal(res.account.pointsBalance, 0);
  assert.equal(res.account.welcomeGranted, false);
  assert.match(res.account.inviteCode, /^[A-F0-9]{8}$/);
  const status = await store.getMembershipStatus(userA);
  assert.equal(status.ledger.length, 0);
});

test('功能扣点、同一 chargeKey 幂等、失败退款', async () => {
  await activate(userA);
  const cost = FEATURE_COSTS.master_pk.points;
  const first = await store.consumeMembershipPoints(userA, { feature: 'master_pk', cost, label: '大师PK', chargeKey: 'round-a' });
  assert.equal(first.ok, true);
  assert.equal(first.charged, true);
  assert.equal(first.balance, 100 - cost);
  const second = await store.consumeMembershipPoints(userA, { feature: 'master_pk', cost, label: '大师PK', chargeKey: 'round-a' });
  assert.equal(second.ok, true);
  assert.equal(second.alreadyCharged, true);
  assert.equal(second.balance, 100 - cost);
  const refund = await store.refundMembershipPoints(userA, first, '测试退款');
  assert.equal(refund.ok, true);
  assert.equal(refund.refunded, true);
  assert.equal(refund.balance, 100);
  const refundAgain = await store.refundMembershipPoints(userA, first, '重复退款');
  assert.equal(refundAgain.refunded, false);
  assert.equal(refundAgain.balance, 100);
});

test('每日首次纳瓦尔问答免费，第二次正常扣点', async () => {
  await activate(userB);
  const first = await store.consumeMembershipPoints(userB, { feature: 'naval_ask', cost: 3, label: '纳瓦尔知识问答', chargeKey: 'n1', dailyFree: true });
  assert.equal(first.ok, true);
  assert.equal(first.dailyFree, true);
  assert.equal(first.balance, 100);
  const second = await store.consumeMembershipPoints(userB, { feature: 'naval_ask', cost: 3, label: '纳瓦尔知识问答', chargeKey: 'n2', dailyFree: true });
  assert.equal(second.ok, true);
  assert.equal(second.charged, true);
  assert.equal(second.balance, 97);
});

test('邀请绑定与首次有效研究奖励：邀请人 +30、好友 +10', async () => {
  await store.ensureMembershipAccount(userA);
  await store.ensureMembershipAccount(userC);
  const statusA = await store.getMembershipStatus(userA);
  const code = statusA.referral.code;
  const applied = await store.applyInviteCode(userC, code);
  assert.equal(applied.ok, true);
  assert.equal(applied.status, 'pending');
  const reward = await store.completeInviteReferral(userC.id);
  assert.equal(reward.ok, true);
  assert.equal(reward.inviterReward, 30);
  assert.equal(reward.inviteeReward, 10);
  const afterA = await store.ensureMembershipAccount(userA);
  // userA 此时余额：100 + 30（前面扣点/退款已回到 100）
  assert.equal(afterA.account.pointsBalance, 130);
  const afterC = await store.ensureMembershipAccount(userC);
  assert.equal(afterC.account.pointsBalance, 10);
  const again = await store.completeInviteReferral(userC.id);
  assert.equal(again.status, 'none');
});

test('年度会员订单：幂等开通、续费顺延、积分到账；不再售卖单独积分包', async () => {
  const { getPlan, getPlanList } = await import('../src/lib/membershipPlans.mjs');
  assert.equal(getPlanList().length, 1);
  assert.equal(getPlan('topup_100'), null);

  const user = { id: 'user-order', email: 'order@test.local' };
  const out1 = 'TTORDERANNUAL1';
  const created = await store.createMembershipOrder({ user, plan: { id: 'annual', priceCents: 9800, points: 1200 }, provider: 'wechat', outTradeNo: out1 });
  assert.equal(created.ok, true);
  assert.equal(created.order.status, 'pending');
  const paid = await store.completeMembershipOrder(out1, { providerTradeNo: 'WX-TEST-1', provider: 'wechat' });
  assert.equal(paid.ok, true);
  assert.equal(paid.order.status, 'paid');
  assert.equal(paid.account.plan, 'annual');
  assert.equal(paid.account.pointsBalance, 1200);
  const expiry1 = new Date(paid.account.membershipExpiresAt).getTime();
  assert.ok(expiry1 > Date.now() + 360 * 86400000);
  const paidAgain = await store.completeMembershipOrder(out1, { providerTradeNo: 'WX-TEST-1', provider: 'wechat' });
  assert.equal(paidAgain.alreadyPaid, true);
  assert.equal(paidAgain.account.pointsBalance, 1200);

  // 同一年度会员续费：会员期从当前到期日顺延 365 天，积分再次到账
  const out2 = 'TTORDERANNUAL2';
  await store.createMembershipOrder({ user, plan: { id: 'annual', priceCents: 9800, points: 1200 }, provider: 'alipay', outTradeNo: out2 });
  const paid2 = await store.completeMembershipOrder(out2, { providerTradeNo: 'ALI-TEST-1', provider: 'alipay' });
  assert.equal(paid2.account.pointsBalance, 2400);
  const expiry2 = new Date(paid2.account.membershipExpiresAt).getTime();
  assert.ok(expiry2 > expiry1 + 364 * 86400000);

  // 年度会员使用自己的 API Key：不扣平台积分
  const byok = await store.consumeMembershipPoints(user, { feature: 'fundamental', cost: 10, label: '基础面研究', chargeKey: 'byok-test', byok: true });
  assert.equal(byok.ok, true);
  assert.equal(byok.freeByok, true);
  assert.equal(byok.balance, 2400);
});

test('路由包装：扣点成功追加 points；同一 chargeKey 不重复扣；失败自动退款；余额不足返回 402', async () => {
  await activate({ id: 'test:route-user' });
  await activate({ id: 'test:route-user-fail' });
  const handlerOk = async () => Response.json({ ok: true, result: { text: 'ok' } });
  const wrappedOk = withMembershipRoute(handlerOk, (body) => ({ feature: 'fundamental', chargeKey: body.chargeKey }));
  const request = new Request('http://test.local/api/test', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'x-tt-test-user': 'route-user' },
    body: JSON.stringify({ symbol: '贵州茅台', chargeKey: 'route-x1' }),
  });
  // 未登录访问：不强制登录、不扣积分（按浏览器计次）
  const resAnon = await wrappedOk(new Request('http://test.local/api/test', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ symbol: '贵州茅台', chargeKey: 'route-anon-1' }),
  }));
  assert.equal(resAnon.status, 200);
  const dataAnon = await resAnon.json();
  assert.equal(dataAnon.points, undefined);

  const res1 = await wrappedOk(request);
  assert.equal(res1.status, 200);
  const data1 = await res1.json();
  assert.equal(data1.points.charged, true);
  assert.equal(data1.points.balance, 90);
  const res2 = await wrappedOk(new Request('http://test.local/api/test', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'x-tt-test-user': 'route-user' },
    body: JSON.stringify({ symbol: '贵州茅台', chargeKey: 'route-x1' }),
  }));
  const data2 = await res2.json();
  assert.equal(data2.points.alreadyCharged, true);
  assert.equal(data2.points.balance, 90);

  const wrappedFail = withMembershipRoute(async () => Response.json({ error: 'boom' }, { status: 500 }), (body) => ({ feature: 'fundamental', chargeKey: body.chargeKey }));
  const res3 = await wrappedFail(new Request('http://test.local/api/test', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'x-tt-test-user': 'route-user-fail' },
    body: JSON.stringify({ symbol: '贵州茅台', chargeKey: 'route-fail' }),
  }));
  assert.equal(res3.status, 500);
  const afterFail = await store.ensureMembershipAccount({ id: 'test:route-user-fail', email: 'route-user-fail@test.local' });
  assert.equal(afterFail.account.pointsBalance, 100);

  const low = { id: 'test:route-low', email: 'route-low@test.local' };
  await activate(low);
  await store.consumeMembershipPoints(low, { feature: 'fundamental', cost: 100, label: '清空余额', chargeKey: 'drain-low' });
  const res4 = await wrappedOk(new Request('http://test.local/api/test', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'x-tt-test-user': 'route-low' },
    body: JSON.stringify({ symbol: '贵州茅台', chargeKey: 'route-low-1' }),
  }));
  assert.equal(res4.status, 402);
  const data4 = await res4.json();
  assert.equal(data4.code, 'INSUFFICIENT_POINTS');
  assert.equal(data4.required, 10);
  assert.equal(data4.balance, 0);
});

test('支付回调验签与解密：微信 v3 / 支付宝 RSA2', async () => {
  const { privateKey, publicKey } = crypto.generateKeyPairSync('rsa', { modulusLength: 2048 });
  const publicPem = publicKey.export({ type: 'spki', format: 'pem' });
  const privatePem = privateKey.export({ type: 'pkcs8', format: 'pem' });

  // 微信通知验签
  process.env.WECHAT_PAY_PLATFORM_CERT = publicPem;
  const body = JSON.stringify({ event_type: 'TRANSACTION.SUCCESS', resource: {} });
  const ts = String(Math.floor(Date.now() / 1000));
  const nonce = 'nonce-123';
  const msg = `${ts}\n${nonce}\n${body}\n`;
  const sig = crypto.sign('RSA-SHA256', Buffer.from(msg), privateKey).toString('base64');
  const headers = new Headers({ 'wechatpay-timestamp': ts, 'wechatpay-nonce': nonce, 'wechatpay-signature': sig });
  assert.equal(verifyWeChatNotify({ headers, rawBody: body }), true);
  assert.equal(verifyWeChatNotify({ headers, rawBody: body + ' ' }), false);

  // 微信资源 AES-256-GCM 解密
  const apiV3Key = '0123456789abcdef0123456789abcdef';
  process.env.WECHAT_PAY_API_V3_KEY = apiV3Key;
  const resourceNonce = 'abcdefghijkl';
  const associated = 'transaction';
  const cipher = crypto.createCipheriv('aes-256-gcm', Buffer.from(apiV3Key), Buffer.from(resourceNonce));
  cipher.setAAD(Buffer.from(associated));
  const enc = Buffer.concat([cipher.update(JSON.stringify({ out_trade_no: 'TT1', trade_state: 'SUCCESS' }), 'utf8'), cipher.final()]);
  const tag = cipher.getAuthTag();
  const ciphertext = Buffer.concat([enc, tag]).toString('base64');
  const decrypted = decryptWeChatResource({ ciphertext, nonce: resourceNonce, associated_data: associated });
  assert.equal(decrypted.out_trade_no, 'TT1');

  // 支付宝通知验签
  process.env.ALIPAY_PUBLIC_KEY = publicPem;
  const params = { app_id: '2021000000000000', out_trade_no: 'TT1', total_amount: '98.00', trade_status: 'TRADE_SUCCESS', sign_type: 'RSA2' };
  const content = alipaySignContent(params);
  params.sign = crypto.sign('RSA-SHA256', Buffer.from(content), privateKey).toString('base64');
  assert.equal(verifyAlipayNotify(params), true);
  assert.equal(verifyAlipayNotify({ ...params, total_amount: '0.01' }), false);
});

test('支付配置缺失时下单函数明确报错', async () => {
  const { createWeChatNativeOrder, createAlipayPrecreateOrder } = await import('../src/lib/paymentProviders.js');
  for (const k of ['WECHAT_PAY_APP_ID', 'WECHAT_PAY_MCH_ID', 'WECHAT_PAY_SERIAL_NO', 'WECHAT_PAY_PRIVATE_KEY']) delete process.env[k];
  for (const k of ['ALIPAY_APP_ID', 'ALIPAY_PRIVATE_KEY']) delete process.env[k];
  await assert.rejects(
    () => createWeChatNativeOrder({ outTradeNo: 'X', description: '测试', amountCents: 1, notifyUrl: 'https://example.com/notify' }),
    /支付配置缺失/,
  );
  await assert.rejects(
    () => createAlipayPrecreateOrder({ outTradeNo: 'X', subject: '测试', amountCents: 1, notifyUrl: 'https://example.com/notify' }),
    /支付配置缺失/,
  );
});


test('访客 10 次，登录、退出、BYOK 不重置，末轮多步只计一次，失败返还', async () => {
  const status = await getMembershipStatusForRequest(new Request('https://example.test/status'));
  assert.equal((await status.json()).trialRemaining, 10);
  assert.match(status.headers.get('set-cookie'), /HttpOnly/);
  const cookie = status.headers.get('set-cookie').split(';')[0];
  const request = (i, signedIn = false) => new Request('https://example.test/api/chat', {
    method: 'POST', headers: { cookie, ...(signedIn ? { 'x-tt-test-user': 'trial-login' } : {}) },
    body: JSON.stringify({ chargeKey: 'round-' + i, query: '问题' + i, aiConfig: { apiKey: 'user-key' } }),
  });
  let count = 0;
  const resolve = body => ({ feature: 'master_pk', chargeKey: body.chargeKey });
  const route = withMembershipRoute(async () => { count++; return Response.json({answer: 'ok'}); }, resolve);
  const fail = withMembershipRoute(async () => new Response(null, { status: 502 }), resolve);
  assert.equal((await fail(request(0))).headers.get('x-trial-remaining'), '10');
  for (let i = 1; i <= 10; i++) {
    const res = await route(request(i, i >= 5));
    assert.equal(res.status, 200);
    assert.equal(Number(res.headers.get('x-trial-remaining')), 10 - i);
  }
  assert.equal((await route(request(10))).status, 200);
  assert.equal((await route(request(11))).status, 402);
  assert.equal((await route(request(11, true))).status, 402);
  assert.equal(count, 11);
  assert.equal((await (await getMembershipStatusForRequest(request(12, true))).json()).trialRemaining, 0);
});

test('最后 1 次并发请求只放行一个新轮次', async () => {
  await Promise.all(Array.from({length: 9}, (_,i) => store.updateTrial('concurrent', String(i), 'reserve')));
  const last = await Promise.all(['a','b'].map(key => store.updateTrial('concurrent', key, 'reserve')));
  assert.equal(last.filter(r => r.ok).length, 1);
});

test('购买必须有账号，订单归属隔离，模拟付款重复确认不延长有效期', async () => {
  const req = id => new Request('https://example.test/orders', { headers: id ? { 'x-tt-test-user': id } : {} });
  const plan = { planId: 'annual', provider: 'wechat', price: 1 };
  assert.equal((await createCheckoutForRequest(req(), plan)).status, 401);
  const { order } = await (await createCheckoutForRequest(req('buyer'), plan)).json();
  assert.equal(order.amountCents, 9800);
  assert.equal(order.status, 'pending');
  assert.equal((await getMembershipOrderForRequest(req('other'), order.id)).status, 404);
  assert.equal((await mockPayOrderForRequest(req('other'), order.id)).status, 404);
  const result = await (await mockPayOrderForRequest(req('buyer'), order.id)).json();
  assert.equal(result.order.status, 'paid');
  assert.ok(result.order.paidAt && result.order.providerTradeNo);
  assert.equal(result.account.pointsBalance, 1200);
  const again = await (await mockPayOrderForRequest(req('buyer'), order.id)).json();
  assert.equal(again.account.membershipExpiresAt, result.account.membershipExpiresAt);
  assert.equal(again.alreadyPaid, true);
  const expired = JSON.parse(await fs.readFile(tmpFile));
  expired.accounts['test:buyer'].membershipExpiresAt = '2020-01-01T00:00:00Z';
  await fs.writeFile(tmpFile, JSON.stringify(expired));
  const after = await store.consumeMembershipPoints({id: 'test:buyer'}, {cost: 10, feature: 'master_pk', byok: true});
  assert.equal(after.code, 'INACTIVE');
  process.env.MEMBERSHIP_TEST_MODE = '0';
  try {
    assert.equal((await mockPayOrderForRequest(req('buyer'), order.id)).status, 403);
    assert.equal((await createCheckoutForRequest(req('buyer'), plan)).status, 401);
    assert.deepEqual((await (await getMembershipStatusForRequest(req())).json()).providers, []);
  } finally { process.env.MEMBERSHIP_TEST_MODE = '1'; }
});

test('微信人工发码：管理员权限、无编号、跨账号防重、作废和续费', async () => {
  const { handleMembershipCodes } = await import('../src/lib/membershipServer.js');
  const call = (id, action, body = {}) => handleMembershipCodes(new Request('http://localhost/api/membership/codes', {
    method: 'POST', headers: id ? { 'x-tt-test-user': id } : {}, body: JSON.stringify({ action, ...body }),
  }));
  const buyer = { id: 'test:redeemer' };
  const issue = () => call('admin', 'issue').then(r => r.json());
  const list = suffix => call('admin', 'list', { suffix }).then(r => r.json()).then(d => d.records);
  assert.equal((await call('', 'redeem')).status, 401);
  for (const action of ['list', 'issue', 'revoke']) {
    assert.equal((await call('redeemer', action)).status, 403);
  }
  const { code } = await issue();
  const [row] = await list();
  assert.equal(row.hash, undefined);
  assert.equal((await call('admin', 'revoke', { id: row.id })).status, 200);
  assert.equal((await call('redeemer', 'redeem', { code })).status, 409);
  const next = await issue();
  const spare = await issue();
  assert.ok(spare.ok && spare.id !== next.id);
  const [record] = await list(spare.code.slice(-4));
  assert.equal(record.id, spare.id);
  const results = await Promise.all(['redeemer', 'other-buyer'].map(id => call(id, 'redeem', next)));
  assert.deepEqual(results.map(r => r.status).sort(), [200, 409]);
  assert.equal((await call('other-buyer', 'redeem', next)).status, 409);
  assert.equal((await store.getMembershipStatus({ id: 'test:other-buyer' })).orders.length, 0);
  const first = await store.getMembershipStatus(buyer);
  assert.equal(first.account.pointsBalance, 1200);
  assert.equal(first.orders.length, 1);
  assert.equal(first.orders[0].provider, 'manual');
  assert.equal(first.orders[0].amountCents, 9800);
  assert.equal((await call('admin', 'revoke', { id: next.id })).status, 409);
  assert.equal((await call('redeemer', 'redeem', spare)).status, 200);
  const renewed = await store.getMembershipStatus(buyer);
  assert.equal(renewed.account.pointsBalance, 2400);
  assert.equal(Date.parse(renewed.account.membershipExpiresAt) - Date.parse(first.account.membershipExpiresAt), 365 * 86400000);
  assert.ok(!(await fs.readFile(tmpFile, 'utf8')).includes(next.code.replaceAll('-', '')));
});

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
const { withMembershipRoute } = await import('../src/lib/membershipServer.js');
const { FEATURE_COSTS } = await import('../src/lib/membershipPlans.mjs');
const { verifyAlipayNotify, verifyWeChatNotify, decryptWeChatResource, alipaySignContent } = await import('../src/lib/paymentProviders.js');

const userA = { id: 'user-a', email: 'a@test.local' };
const userB = { id: 'user-b', email: 'b@test.local' };
const userC = { id: 'user-c', email: 'c@test.local' };

test.after(async () => {
  try { await fs.rm(tmpFile, { force: true }); } catch { /* ignore */ }
});

test('新用户自动获得 100 积分和欢迎流水', async () => {
  const res = await store.ensureMembershipAccount(userA);
  assert.equal(res.ok, true);
  assert.equal(res.account.pointsBalance, 100);
  assert.equal(res.account.welcomeGranted, true);
  assert.match(res.account.inviteCode, /^[A-F0-9]{8}$/);
  const status = await store.getMembershipStatus(userA);
  assert.ok(status.ledger.some((x) => x.kind === 'welcome' && x.delta === 100));
});

test('功能扣点、同一 chargeKey 幂等、失败退款', async () => {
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
  assert.equal(afterC.account.pointsBalance, 110);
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
  assert.equal(paid.account.pointsBalance, 1300);
  const expiry1 = new Date(paid.account.membershipExpiresAt).getTime();
  assert.ok(expiry1 > Date.now() + 360 * 86400000);
  const paidAgain = await store.completeMembershipOrder(out1, { providerTradeNo: 'WX-TEST-1', provider: 'wechat' });
  assert.equal(paidAgain.alreadyPaid, true);
  assert.equal(paidAgain.account.pointsBalance, 1300);

  // 同一年度会员续费：会员期从当前到期日顺延 365 天，积分再次到账
  const out2 = 'TTORDERANNUAL2';
  await store.createMembershipOrder({ user, plan: { id: 'annual', priceCents: 9800, points: 1200 }, provider: 'alipay', outTradeNo: out2 });
  const paid2 = await store.completeMembershipOrder(out2, { providerTradeNo: 'ALI-TEST-1', provider: 'alipay' });
  assert.equal(paid2.account.pointsBalance, 2500);
  const expiry2 = new Date(paid2.account.membershipExpiresAt).getTime();
  assert.ok(expiry2 > expiry1 + 364 * 86400000);

  // 年度会员使用自己的 API Key：不扣平台积分
  const byok = await store.consumeMembershipPoints(user, { feature: 'fundamental', cost: 10, label: '基础面研究', chargeKey: 'byok-test', byok: true });
  assert.equal(byok.ok, true);
  assert.equal(byok.freeByok, true);
  assert.equal(byok.balance, 2500);
});

test('路由包装：扣点成功追加 points；同一 chargeKey 不重复扣；失败自动退款；余额不足返回 402', async () => {
  const handlerOk = async () => Response.json({ ok: true, result: { text: 'ok' } });
  const wrappedOk = withMembershipRoute(handlerOk, (body) => ({ feature: 'fundamental', chargeKey: body.chargeKey }));
  const request = new Request('http://test.local/api/test', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'x-tt-test-user': 'route-user' },
    body: JSON.stringify({ symbol: '贵州茅台', chargeKey: 'route-x1' }),
  });
  // 未登录访问：不强制登录、不扣积分（保留 2 次免费体验 + BYOK 路径）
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
  await store.ensureMembershipAccount(low);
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

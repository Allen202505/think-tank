import test from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';

const stamp = `${process.pid}-${Date.now()}`;
const sponsorFile = path.join(os.tmpdir(), `thinktank-sponsor-${stamp}.json`);
const membershipFile = path.join(os.tmpdir(), `thinktank-sponsor-membership-${stamp}.json`);

process.env.MEMBERSHIP_ENABLED = '1';
process.env.MEMBERSHIP_TEST_MODE = '1';
process.env.MEMBERSHIP_STORE = 'local';
process.env.MEMBERSHIP_STORE_FILE = membershipFile;
process.env.SPONSOR_STORE_FILE = sponsorFile;
for (const key of [
  'MEMBERSHIP_NOTIFY_BASE_URL',
  'NEXT_PUBLIC_SITE_URL',
  'WECHAT_PAY_APP_ID',
  'WECHAT_PAY_MCH_ID',
  'WECHAT_PAY_SERIAL_NO',
  'WECHAT_PAY_API_V3_KEY',
  'WECHAT_PAY_PRIVATE_KEY',
  'WECHAT_PAY_PLATFORM_CERT',
  'ALIPAY_APP_ID',
  'ALIPAY_PRIVATE_KEY',
  'ALIPAY_PUBLIC_KEY',
]) delete process.env[key];

const {
  SPONSOR_PRESETS,
  SPONSOR_MIN_YUAN,
  SPONSOR_MAX_YUAN,
  SPONSOR_PURPOSE,
  SPONSOR_THANKS,
  SPONSOR_DISCLOSURE,
  SPONSOR_PAYMENT_QR,
} = await import('../src/lib/sponsorPlans.mjs');
const { createSponsorOrder, getSponsorOrder } = await import('../src/lib/sponsorStore.js');
const {
  createSponsorCheckout,
  getSponsorOrderForRequest,
  mockPaySponsorOrder,
  handleWeChatSponsorNotification,
  handleAlipaySponsorNotification,
} = await import('../src/lib/sponsorServer.js');
const { ensureMembershipAccount, getMembershipStatus } = await import('../src/lib/membershipStore.js');
const { alipaySignContent } = await import('../src/lib/paymentProviders.js');

const sponsorUser = { id: 'test:sponsor-user', email: 'sponsor-user@test.local' };

function jsonRequest(url, body, headers = {}) {
  return new Request(`http://localhost${url}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', ...headers },
    body: JSON.stringify(body),
  });
}

function makeWeChatNotify(privateKey, apiV3Key, { outTradeNo, amountCents, tamperSignature = false }) {
  const payload = {
    out_trade_no: outTradeNo,
    trade_state: 'SUCCESS',
    transaction_id: `WX-${outTradeNo}`,
    amount: { total: amountCents, currency: 'CNY' },
  };
  const resourceNonce = 'abcdefghijkl';
  const associatedData = 'transaction';
  const cipher = crypto.createCipheriv('aes-256-gcm', Buffer.from(apiV3Key), Buffer.from(resourceNonce));
  cipher.setAAD(Buffer.from(associatedData));
  const encrypted = Buffer.concat([cipher.update(JSON.stringify(payload), 'utf8'), cipher.final()]);
  const ciphertext = Buffer.concat([encrypted, cipher.getAuthTag()]).toString('base64');
  const body = JSON.stringify({
    event_type: 'TRANSACTION.SUCCESS',
    resource: { ciphertext, nonce: resourceNonce, associated_data: associatedData },
  });
  const timestamp = String(Math.floor(Date.now() / 1000));
  const headerNonce = 'wx-notify-nonce';
  const signature = crypto.sign('RSA-SHA256', Buffer.from(`${timestamp}\n${headerNonce}\n${body}\n`), privateKey).toString('base64');
  return new Request('http://localhost/api/sponsor/pay/wechat/notify', {
    method: 'POST',
    headers: {
      'content-type': 'application/json',
      'wechatpay-timestamp': timestamp,
      'wechatpay-nonce': headerNonce,
      'wechatpay-signature': tamperSignature ? 'invalid-signature' : signature,
    },
    body,
  });
}

function makeAlipayNotify(privateKey, { outTradeNo, totalAmount, tamperSignature = false }) {
  const params = {
    app_id: '2021000000000000',
    out_trade_no: outTradeNo,
    total_amount: totalAmount,
    trade_status: 'TRADE_SUCCESS',
    sign_type: 'RSA2',
  };
  params.sign = crypto.sign('RSA-SHA256', Buffer.from(alipaySignContent(params)), privateKey).toString('base64');
  if (tamperSignature) params.sign = 'invalid-signature';
  return new Request('http://localhost/api/sponsor/pay/alipay/notify', {
    method: 'POST',
    headers: { 'content-type': 'application/x-www-form-urlencoded;charset=UTF-8' },
    body: new URLSearchParams(params),
  });
}

test.after(async () => {
  await Promise.all([
    fs.rm(sponsorFile, { force: true }).catch(() => {}),
    fs.rm(membershipFile, { force: true }).catch(() => {}),
  ]);
});

test('赞助配置：说明文案、参考金额与两张个人收款码资源', async () => {
  assert.deepEqual(SPONSOR_PRESETS, [10, 30, 50, 100]);
  assert.equal(SPONSOR_MIN_YUAN, 1);
  assert.equal(SPONSOR_MAX_YUAN, 500);
  assert.match(SPONSOR_PURPOSE, /服务器、域名、数据接口和日常运营维护/);
  assert.match(SPONSOR_PURPOSE, /覆盖持续运行成本/);
  assert.match(SPONSOR_THANKS, /感谢你的信任与支持/);
  assert.match(SPONSOR_THANKS, /使用、反馈和建议/);
  assert.match(SPONSOR_DISCLOSURE, /不提供会员、积分、专属内容或投资回报/);
  assert.equal(SPONSOR_PAYMENT_QR.wechat, '/sponsor-wechat.jpg');
  assert.equal(SPONSOR_PAYMENT_QR.alipay, '/sponsor-alipay.jpg');
  await fs.access(path.join(process.cwd(), 'public', 'sponsor-wechat.jpg'));
  await fs.access(path.join(process.cwd(), 'public', 'sponsor-alipay.jpg'));
});

test('赞助下单：无需登录，返回二维码；金额/渠道校验有效', async () => {
  const incognito = await createSponsorCheckout(jsonRequest('/api/sponsor/orders', { amountYuan: 10, provider: 'wechat' }), {
    amountYuan: 10,
    provider: 'wechat',
  });
  assert.equal(incognito.status, 200);
  const data = await incognito.json();
  assert.equal(data.ok, true);
  assert.equal(data.mock, true);
  assert.equal(data.amountCents, 1000);
  assert.equal(data.order.status, 'pending');
  assert.match(data.qrDataUrl, /^data:image\/png;base64,/);
  const stored = await getSponsorOrder(data.order.id);
  assert.equal(stored.ok, true);
  assert.equal(stored.order.userId, null);

  const alipay = await createSponsorCheckout(jsonRequest('/api/sponsor/orders', { amountYuan: 30, provider: 'alipay' }), {
    amountYuan: 30,
    provider: 'alipay',
  });
  assert.equal(alipay.status, 200);
  const alipayData = await alipay.json();
  assert.equal(alipayData.provider, 'alipay');
  assert.equal(alipayData.amountCents, 3000);

  for (const amountYuan of [1, 500]) {
    const boundaryBody = { amountYuan, provider: 'wechat' };
    const boundary = await createSponsorCheckout(jsonRequest('/api/sponsor/orders', boundaryBody), boundaryBody);
    assert.equal(boundary.status, 200);
    assert.equal((await boundary.json()).amountCents, amountYuan * 100);
  }

  for (const body of [
    { amountYuan: 0.99, provider: 'wechat' },
    { amountYuan: 500.01, provider: 'wechat' },
    { amountYuan: 10, provider: 'card' },
  ]) {
    const res = await createSponsorCheckout(jsonRequest('/api/sponsor/orders', body), body);
    assert.equal(res.status, 400);
    const error = await res.json();
    assert.equal(error.ok, false);
  }
});

test('模拟赞助支付：幂等确认，不改变会员身份、积分和流水', async () => {
  await ensureMembershipAccount(sponsorUser);
  const before = await getMembershipStatus(sponsorUser);
  assert.equal(before.account.pointsBalance, 100);
  assert.equal(before.account.isMember, false);
  const beforeLedgerCount = before.ledger.length;

  const created = await createSponsorCheckout(
    jsonRequest('/api/sponsor/orders', { amountYuan: 50, provider: 'wechat' }, { 'x-tt-test-user': 'sponsor-user' }),
    { amountYuan: 50, provider: 'wechat' },
  );
  assert.equal(created.status, 200);
  const checkout = await created.json();
  const stored = await getSponsorOrder(checkout.order.id);
  assert.equal(stored.order.userId, sponsorUser.id);

  const first = await mockPaySponsorOrder(new Request('http://localhost/mock', { method: 'POST' }), checkout.order.id);
  assert.equal(first.status, 200);
  const firstData = await first.json();
  assert.equal(firstData.ok, true);
  assert.equal(firstData.alreadyPaid, false);
  assert.equal(firstData.order.status, 'paid');

  const second = await mockPaySponsorOrder(new Request('http://localhost/mock', { method: 'POST' }), checkout.order.id);
  assert.equal(second.status, 200);
  const secondData = await second.json();
  assert.equal(secondData.alreadyPaid, true);
  assert.equal(secondData.order.status, 'paid');

  const polled = await getSponsorOrderForRequest(new Request('http://localhost/orders'), checkout.order.id);
  assert.equal(polled.status, 200);
  assert.equal((await polled.json()).order.status, 'paid');

  const after = await getMembershipStatus(sponsorUser);
  assert.equal(after.account.pointsBalance, before.account.pointsBalance);
  assert.equal(after.account.isMember, before.account.isMember);
  assert.equal(after.account.membershipExpiresAt, before.account.membershipExpiresAt);
  assert.equal(after.ledger.length, beforeLedgerCount);
  assert.equal(after.ledger.some((row) => String(row.kind).includes('sponsor')), false);
});

test('生产模式未配置支付参数时明确返回 503', async () => {
  process.env.MEMBERSHIP_TEST_MODE = '0';
  try {
    const body = { amountYuan: 10, provider: 'wechat' };
    const res = await createSponsorCheckout(jsonRequest('/api/sponsor/orders', body), body);
    assert.equal(res.status, 503);
    const data = await res.json();
    assert.equal(data.code, 'PAYMENT_NOT_CONFIGURED');

    const pending = await createSponsorOrder({ amountCents: 1000, provider: 'wechat', outTradeNo: 'SP-MOCK-DISABLED' });
    assert.equal(pending.ok, true);
    const mock = await mockPaySponsorOrder(new Request('http://localhost/mock', { method: 'POST' }), pending.order.id);
    assert.equal(mock.status, 403);
  } finally {
    process.env.MEMBERSHIP_TEST_MODE = '1';
  }
});

test('微信/支付宝赞助回调：验签、金额校验、幂等确认，且只改赞助订单', async () => {
  const { privateKey, publicKey } = crypto.generateKeyPairSync('rsa', { modulusLength: 2048 });
  const privatePem = privateKey.export({ type: 'pkcs8', format: 'pem' });
  const publicPem = publicKey.export({ type: 'spki', format: 'pem' });
  const apiV3Key = '0123456789abcdef0123456789abcdef';

  process.env.MEMBERSHIP_TEST_MODE = '0';
  process.env.WECHAT_PAY_PLATFORM_CERT = publicPem;
  process.env.WECHAT_PAY_API_V3_KEY = apiV3Key;
  process.env.ALIPAY_APP_ID = '2021000000000000';
  process.env.ALIPAY_PUBLIC_KEY = publicPem;

  try {
    const wxOrder = await createSponsorOrder({
      amountCents: 3000,
      provider: 'wechat',
      outTradeNo: 'SPWX-CALLBACK-1',
    });
    assert.equal(wxOrder.ok, true);

    const badSign = await handleWeChatSponsorNotification(makeWeChatNotify(privateKey, apiV3Key, {
      outTradeNo: 'SPWX-CALLBACK-1',
      amountCents: 3000,
      tamperSignature: true,
    }));
    assert.equal(badSign.status, 401);
    assert.equal((await getSponsorOrder('SPWX-CALLBACK-1')).order.status, 'pending');

    const wrongAmount = await handleWeChatSponsorNotification(makeWeChatNotify(privateKey, apiV3Key, {
      outTradeNo: 'SPWX-CALLBACK-1',
      amountCents: 100,
    }));
    assert.equal(wrongAmount.status, 400);
    assert.equal((await getSponsorOrder('SPWX-CALLBACK-1')).order.status, 'pending');

    const wxSuccess = await handleWeChatSponsorNotification(makeWeChatNotify(privateKey, apiV3Key, {
      outTradeNo: 'SPWX-CALLBACK-1',
      amountCents: 3000,
    }));
    assert.equal(wxSuccess.status, 200);
    assert.equal((await wxSuccess.json()).code, 'SUCCESS');
    assert.equal((await getSponsorOrder('SPWX-CALLBACK-1')).order.status, 'paid');

    const wxRepeat = await handleWeChatSponsorNotification(makeWeChatNotify(privateKey, apiV3Key, {
      outTradeNo: 'SPWX-CALLBACK-1',
      amountCents: 3000,
    }));
    assert.equal(wxRepeat.status, 200);

    const aliOrder = await createSponsorOrder({
      amountCents: 5000,
      provider: 'alipay',
      outTradeNo: 'SPALI-CALLBACK-1',
    });
    assert.equal(aliOrder.ok, true);

    const aliBadSign = await handleAlipaySponsorNotification(makeAlipayNotify(privateKey, {
      outTradeNo: 'SPALI-CALLBACK-1',
      totalAmount: '50.00',
      tamperSignature: true,
    }));
    assert.equal(aliBadSign.status, 401);
    assert.equal((await getSponsorOrder('SPALI-CALLBACK-1')).order.status, 'pending');

    const aliWrongAmount = await handleAlipaySponsorNotification(makeAlipayNotify(privateKey, {
      outTradeNo: 'SPALI-CALLBACK-1',
      totalAmount: '0.01',
    }));
    assert.equal(aliWrongAmount.status, 400);
    assert.equal((await getSponsorOrder('SPALI-CALLBACK-1')).order.status, 'pending');

    const aliSuccess = await handleAlipaySponsorNotification(makeAlipayNotify(privateKey, {
      outTradeNo: 'SPALI-CALLBACK-1',
      totalAmount: '50.00',
    }));
    assert.equal(aliSuccess.status, 200);
    assert.equal(await aliSuccess.text(), 'success');
    assert.equal((await getSponsorOrder('SPALI-CALLBACK-1')).order.status, 'paid');

    const aliRepeat = await handleAlipaySponsorNotification(makeAlipayNotify(privateKey, {
      outTradeNo: 'SPALI-CALLBACK-1',
      totalAmount: '50.00',
    }));
    assert.equal(aliRepeat.status, 200);
  } finally {
    process.env.MEMBERSHIP_TEST_MODE = '1';
    delete process.env.WECHAT_PAY_PLATFORM_CERT;
    delete process.env.WECHAT_PAY_API_V3_KEY;
    delete process.env.ALIPAY_APP_ID;
    delete process.env.ALIPAY_PUBLIC_KEY;
  }
});

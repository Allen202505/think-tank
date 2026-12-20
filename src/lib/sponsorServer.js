// 纯赞助服务端编排：下单、二维码、测试模拟支付、微信/支付宝异步通知。
// 注意：赞助只用于网站运行维护，不发放会员、积分或任何权益。
import { randomBytes } from 'node:crypto';
import {
  SPONSOR_MAX_YUAN,
  SPONSOR_MIN_YUAN,
} from './sponsorPlans.mjs';
import {
  getPaymentNotifyBaseUrl,
  isMembershipTestMode,
} from './membershipConfig.mjs';
import {
  alipayConfigured,
  createAlipayPrecreateOrder,
  createWeChatNativeOrder,
  decryptWeChatResource,
  verifyAlipayNotify,
  verifyWeChatNotify,
  wechatPayConfigured,
} from './paymentProviders.js';
import { getRequestUser } from './membershipServer.js';
import {
  completeSponsorOrder,
  createSponsorOrder,
  getSponsorOrder,
} from './sponsorStore.js';

function json(data, status = 200) {
  return Response.json(data, { status, headers: { 'Cache-Control': 'no-store' } });
}
function errorResponse(code, error, status = 400, extra = {}) {
  return json({ ok: false, code, error, ...extra }, status);
}
function publicOrder(order) {
  if (!order) return null;
  return {
    id: order.id,
    outTradeNo: order.outTradeNo,
    amountCents: order.amountCents,
    amountYuan: Number((Number(order.amountCents) / 100).toFixed(2)),
    provider: order.provider,
    status: order.status,
    paidAt: order.paidAt || null,
    createdAt: order.createdAt || null,
  };
}

export async function createSponsorCheckout(request, body = {}) {
  const amountYuan = Number(body?.amountYuan);
  if (!Number.isFinite(amountYuan) || amountYuan < SPONSOR_MIN_YUAN || amountYuan > SPONSOR_MAX_YUAN) {
    return errorResponse('INVALID_AMOUNT', `赞助金额需在 ${SPONSOR_MIN_YUAN}–${SPONSOR_MAX_YUAN} 元之间`, 400);
  }
  const amountCents = Math.round(amountYuan * 100);
  const provider = ['wechat', 'alipay'].includes(body?.provider) ? body.provider : '';
  if (!provider) return errorResponse('INVALID_PROVIDER', '请选择微信支付或支付宝', 400);

  const testMode = isMembershipTestMode();
  if (!testMode) {
    const notifyBase = getPaymentNotifyBaseUrl();
    if (!/^https:\/\//i.test(notifyBase)) {
      return errorResponse('PAYMENT_NOT_CONFIGURED', '请配置公网 HTTPS 的 MEMBERSHIP_NOTIFY_BASE_URL 或 NEXT_PUBLIC_SITE_URL', 503);
    }
    if (provider === 'wechat' && !wechatPayConfigured()) {
      return errorResponse('PAYMENT_NOT_CONFIGURED', '微信支付尚未配置，请设置 WECHAT_PAY_* 环境变量', 503);
    }
    if (provider === 'alipay' && !alipayConfigured()) {
      return errorResponse('PAYMENT_NOT_CONFIGURED', '支付宝尚未配置，请设置 ALIPAY_* 环境变量', 503);
    }
  }

  const user = await getRequestUser(request).catch(() => null);
  const outTradeNo = `SP${Date.now()}${randomBytes(3).toString('hex').toUpperCase()}`;
  const created = await createSponsorOrder({
    amountCents,
    provider,
    outTradeNo,
    userId: user?.id || null,
  });
  if (!created.ok) {
    return errorResponse(created.code || 'ORDER_CREATE_FAILED', created.error || '赞助订单创建失败', created.code === 'db_not_ready' ? 503 : 500);
  }

  try {
    let qrText = '';
    if (testMode) {
      qrText = `https://test.local/sponsor?out_trade_no=${outTradeNo}&amount=${amountYuan}&provider=${provider}`;
    } else {
      const notifyBase = getPaymentNotifyBaseUrl();
      if (provider === 'wechat') {
        const result = await createWeChatNativeOrder({
          outTradeNo,
          description: '赞助本站运行维护',
          amountCents,
          notifyUrl: `${notifyBase}/api/sponsor/pay/wechat/notify`,
        });
        qrText = result.codeUrl;
      } else {
        const result = await createAlipayPrecreateOrder({
          outTradeNo,
          subject: '赞助本站运行维护',
          amountCents,
          notifyUrl: `${notifyBase}/api/sponsor/pay/alipay/notify`,
        });
        qrText = result.qrCode;
      }
    }
    const QRCode = (await import('qrcode')).default;
    const qrDataUrl = await QRCode.toDataURL(qrText, { margin: 1, width: 280, errorCorrectionLevel: 'M' });
    return json({
      ok: true,
      mock: testMode,
      testMode,
      order: publicOrder(created.order),
      amountYuan,
      amountCents,
      provider,
      qrDataUrl,
      expiresAt: new Date(Date.now() + 15 * 60 * 1000).toISOString(),
    });
  } catch (e) {
    return errorResponse('PAYMENT_CREATE_FAILED', String(e?.message || '发起赞助支付失败，请稍后重试'), 502);
  }
}

export async function getSponsorOrderForRequest(request, id) {
  const found = await getSponsorOrder(String(id || ''));
  if (!found.ok) return errorResponse(found.code || 'NOT_FOUND', found.error || '订单不存在', 404);
  return json({ ok: true, order: publicOrder(found.order) });
}

export async function mockPaySponsorOrder(request, id) {
  if (!isMembershipTestMode()) return errorResponse('NOT_ALLOWED', '仅测试模式支持模拟支付', 403);
  const found = await getSponsorOrder(String(id || ''));
  if (!found.ok) return errorResponse(found.code || 'NOT_FOUND', found.error || '订单不存在', 404);
  if (found.order.status === 'paid') {
    return json({ ok: true, testMode: true, alreadyPaid: true, order: publicOrder(found.order) });
  }
  const done = await completeSponsorOrder(found.order.outTradeNo, {
    providerTradeNo: `MOCK-SPONSOR-${Date.now()}`,
    provider: found.order.provider,
  });
  if (!done.ok) return errorResponse(done.code || 'PAY_FAILED', done.error || '模拟赞助失败', 500);
  return json({ ok: true, testMode: true, alreadyPaid: !!done.alreadyPaid, order: publicOrder(done.order) });
}

function checkOrderProvider(order, provider, amountCents) {
  if (!order) return { ok: false, error: '订单不存在' };
  if (order.provider !== provider) return { ok: false, error: '支付渠道与订单不一致' };
  if (Number(order.amountCents) !== Number(amountCents)) return { ok: false, error: '支付金额与订单不一致' };
  return { ok: true };
}

export async function handleWeChatSponsorNotification(request) {
  if (isMembershipTestMode()) return json({ code: 'FAIL', message: '测试模式不接收真实微信回调' }, 400);
  try {
    const rawBody = await request.text();
    if (!verifyWeChatNotify({ headers: request.headers, rawBody })) {
      return json({ code: 'FAIL', message: '签名验证失败' }, 401);
    }
    const event = JSON.parse(rawBody || '{}');
    if (event.event_type !== 'TRANSACTION.SUCCESS') return json({ code: 'SUCCESS', message: '忽略非成功事件' });
    const payload = decryptWeChatResource(event.resource || {});
    if (String(payload.trade_state || '') !== 'SUCCESS') return json({ code: 'FAIL', message: '交易未成功' }, 400);
    const outTradeNo = String(payload.out_trade_no || '');
    const found = await getSponsorOrder(outTradeNo);
    if (!found.ok) return json({ code: 'FAIL', message: '订单不存在' }, 404);
    const check = checkOrderProvider(found.order, 'wechat', Number(payload?.amount?.total || 0));
    if (!check.ok) return json({ code: 'FAIL', message: check.error }, 400);
    const done = await completeSponsorOrder(outTradeNo, { providerTradeNo: payload.transaction_id || '', provider: 'wechat' });
    if (!done.ok) return json({ code: 'FAIL', message: done.error || '订单处理失败' }, 500);
    return json({ code: 'SUCCESS', message: '成功' });
  } catch (e) {
    console.error('[sponsor] wechat notify error:', e?.message || e);
    return json({ code: 'FAIL', message: '通知处理失败' }, 500);
  }
}

export async function handleAlipaySponsorNotification(request) {
  if (isMembershipTestMode()) return new Response('failure', { status: 400 });
  try {
    const form = await request.formData();
    const params = {};
    for (const [k, v] of form.entries()) params[k] = String(v);
    if (!verifyAlipayNotify(params)) return new Response('failure', { status: 401 });
    if (String(params.app_id || '') !== String(process.env.ALIPAY_APP_ID || '')) return new Response('failure', { status: 400 });
    if (!['TRADE_SUCCESS', 'TRADE_FINISHED'].includes(String(params.trade_status || ''))) return new Response('success', { status: 200 });
    const found = await getSponsorOrder(String(params.out_trade_no || ''));
    if (!found.ok) return new Response('failure', { status: 404 });
    const amountCents = Math.round(Number(params.total_amount || 0) * 100);
    const check = checkOrderProvider(found.order, 'alipay', amountCents);
    if (!check.ok) return new Response('failure', { status: 400 });
    const done = await completeSponsorOrder(found.order.outTradeNo, { providerTradeNo: params.trade_no || '', provider: 'alipay' });
    if (!done.ok) return new Response('failure', { status: 500 });
    return new Response('success', { status: 200 });
  } catch (e) {
    console.error('[sponsor] alipay notify error:', e?.message || e);
    return new Response('failure', { status: 500 });
  }
}

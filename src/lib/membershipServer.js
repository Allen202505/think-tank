// 会员服务的服务端编排：身份识别、积分扣减/退款、下单、回调、邀请。
import { randomBytes, createHash } from 'node:crypto';
import { createClient } from '@supabase/supabase-js';
import {
  FEATURE_COSTS,
  FREE_FEATURES,
  INVITE_REWARD,
  WELCOME_POINTS,
  TRIAL_LIMIT,
  getFeature,
  getPlan,
  getPlanList,
} from './membershipPlans.mjs';
import {
  isMembershipEnabled,
  isMembershipTestMode,
  getMembershipNotifyBaseUrl,
  getMembershipStoreMode,
} from './membershipConfig.mjs';
import {
  runCodeAction,
  ensureMembershipAccount,
  updateTrial,
  getMembershipStatus,
  consumeMembershipPoints,
  refundMembershipPoints,
  completeInviteReferral,
  createMembershipOrder,
  getMembershipOrder,
  getMembershipOrderByOutTradeNo,
  completeMembershipOrder,
  applyInviteCode,
} from './membershipStore.js';
import {
  alipayConfigured,
  createAlipayPrecreateOrder,
  createWeChatNativeOrder,
  decryptWeChatResource,
  verifyAlipayNotify,
  verifyWeChatNotify,
  wechatPayConfigured,
} from './paymentProviders.js';

import { markMeteredRequest } from './rateLimit.js';

const testUserRe = /^[A-Za-z0-9_-]{2,40}$/;

function json(data, status = 200) {
  return Response.json(data, { status, headers: { 'Cache-Control': 'no-store' } });
}

function errorResponse(code, error, status = 400, extra = {}) {
  return json({ ok: false, code, error, ...extra }, status);
}

function sanitizeTestUser(value) {
  const raw = String(value || '').trim();
  if (!testUserRe.test(raw)) return '';
  return raw;
}

let authClient = null;
function getAuthClient() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL || '';
  const anon = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || '';
  if (!url || !anon) return null;
  if (!authClient) {
    authClient = createClient(url, anon, { auth: { persistSession: false, autoRefreshToken: false } });
  }
  return authClient;
}

/**
 * 识别请求用户：
 * - 测试模式：x-tt-test-user（仅 MEMBERSHIP_TEST_MODE=1 生效）
 * - 生产模式：Authorization: Bearer <Supabase access token>
 */
export async function getRequestUser(request) {
  if (isMembershipTestMode()) {
    const testUser = sanitizeTestUser(request.headers.get('x-tt-test-user'));
    if (testUser) {
      return { id: `test:${testUser}`, email: `${testUser}@test.local`, test: true };
    }
  }
  const authz = String(request.headers.get('authorization') || '');
  const token = authz.startsWith('Bearer ') ? authz.slice(7).trim() : '';
  if (!token) return null;
  const client = getAuthClient();
  if (!client) return null;
  try {
    const { data, error } = await client.auth.getUser(token);
    if (error || !data?.user) return null;
    return { id: data.user.id, email: data.user.email || '', test: false };
  } catch {
    return null;
  }
}

function paymentChannels() {
  if (isMembershipTestMode()) return ['wechat', 'alipay'];
  if (codeAdmins().length || getMembershipStoreMode() !== 'supabase' || !/^https:\/\//i.test(getMembershipNotifyBaseUrl())) return [];
  const channels = [];
  if (wechatPayConfigured() && (process.env.WECHAT_PAY_PLATFORM_CERT || process.env.WECHAT_PAY_PLATFORM_PUBLIC_KEY)) channels.push('wechat');
  if (alipayConfigured()) channels.push('alipay');
  return channels;
}

const digest = value => createHash('sha256').update(value).digest('hex');

function browserTrial(request) {
  const current = request.headers.get('cookie')?.match(/(?:^|;\s*)tt_trial=([a-f0-9]{48})(?:;|$)/)?.[1];
  const id = current || randomBytes(24).toString('hex');
  const secure = request.url.startsWith('https:') || request.headers.get('x-forwarded-proto') === 'https';
  return {
    visitor: digest(id),
    send(response, remaining) {
      if (!current) response.headers.append('Set-Cookie', `tt_trial=${id}; Path=/; Max-Age=31536000; HttpOnly; SameSite=Lax${secure ? '; Secure' : ''}`);
      response.headers.set('Cache-Control', 'no-store');
      response.headers.set('X-Trial-Remaining', String(remaining));
      return response;
    },
  };
}

function trialUnavailable() {
  return errorResponse('TRIAL_UNAVAILABLE', '暂时无法读取体验次数，请稍后重试。', 503);
}

async function runTrial(request, handler, round) {
  const trial = browserTrial(request);
  const result = await updateTrial(trial.visitor, round, 'reserve');
  if (!result.ok) {
    if (result.remaining !== 0) return trialUnavailable();
    return trial.send(errorResponse('TRIAL_EXHAUSTED', '10 次免费体验已用完，开通年度会员可继续研究。', 402), 0);
  }
  // 同一轮圆桌、早餐包含多次模型调用。每日免费上限按轮次计，分钟限流照常生效。
  if (!result.charged) markMeteredRequest(request);
  const refundTrial = async () => {
    if (!result.charged) return;
    const refund = await updateTrial(trial.visitor, round, 'refund');
    if (refund.ok) result.remaining = refund.remaining;
    else console.error('[membership] trial refund failed', refund.code);
  };
  let response;
  try {
    response = await handler(request, refundTrial);
  } finally {
    if (!response?.ok) await refundTrial();
  }
  return trial.send(response, result.remaining);
}

export function membershipPublicConfig() {
  return {
    enabled: isMembershipEnabled(),
    testMode: isMembershipTestMode(),
    plans: getPlanList(),
    providers: paymentChannels(),
    manualCodes: codeAdmins().length > 0,
    trialLimit: TRIAL_LIMIT,
    featureCosts: FEATURE_COSTS,
    freeFeatures: FREE_FEATURES,
    welcomePoints: WELCOME_POINTS,
    inviteReward: INVITE_REWARD,
  };
}

export async function getMembershipStatusForRequest(request) {
  if (!isMembershipEnabled()) {
    return json({ ok: true, enabled: false });
  }
  const user = await getRequestUser(request);
  const config = membershipPublicConfig();
  const trial = browserTrial(request);
  const usage = await updateTrial(trial.visitor);
  if (!usage.ok) return trialUnavailable();
  config.trialRemaining = usage.remaining;
  if (!user) return trial.send(json({ ok: true, ...config, user: null }), usage.remaining);
  const status = await getMembershipStatus(user);
  if (!status.ok) {
    return errorResponse(status.code || 'db_error', status.error || '会员服务暂时不可用', status.code === 'db_not_ready' ? 503 : 500);
  }
  return trial.send(json({
    ok: true,
    ...config,
    user: { id: user.id, email: user.email, test: !!user.test },
    codeAdmin: codeAdmins().includes(user.id),
    paymentImages: config.manualCodes ? {
      wechat: process.env.MEMBERSHIP_WECHAT_QR || (config.testMode ? '/sponsor-wechat.jpg' : ''),
      alipay: process.env.MEMBERSHIP_ALIPAY_QR || (config.testMode ? '/sponsor-alipay.jpg' : ''),
    } : {},
    account: status.account,
    ledger: status.ledger,
    orders: status.orders,
    referral: status.referral,
  }), usage.remaining);
}

export async function requireRequestUser(request) {
  const user = await getRequestUser(request);
  if (!user) return { ok: false, response: errorResponse('LOGIN_REQUIRED', '请先注册或登录后下单', 401) };
  return { ok: true, user };
}

function makeChargeKey(prefix) {
  return `${prefix || 'charge'}:${Date.now().toString(36)}:${randomBytes(3).toString('hex')}`;
}

async function commitMembershipCharge(user, charge) {
  if (!charge?.charged || charge.alreadyCharged || charge.freeByok || charge.dailyFree) {
    return { inviteeReward: 0, inviterReward: 0, balance: charge?.balance ?? null };
  }
  try {
    const referral = await completeInviteReferral(user.id);
    if (referral?.ok && referral.inviteeReward > 0) {
      return {
        inviteeReward: referral.inviteeReward,
        inviterReward: referral.inviterReward || 0,
        balance: Number(charge.balance) + Number(referral.inviteeReward),
        referralStatus: referral.status,
      };
    }
  } catch (e) {
    // 邀请奖励失败不影响正常研究结果
    console.error('[membership] complete referral failed:', e?.message || e);
  }
  return { inviteeReward: 0, inviterReward: 0, balance: charge.balance };
}

async function attachPoints(response, points) {
  const contentType = response.headers.get('content-type') || '';
  if (!contentType.includes('application/json')) {
    response.headers.set('X-Member-Balance', String(points.balance));
    return response;
  }
  try {
    const data = await response.json();
    return json({ ...(data && typeof data === 'object' ? data : { data }), points }, response.status);
  } catch {
    return response;
  }
}

/**
 * 包裹 AI 路由：根据请求推导功能与积分，在调用处理器前扣点，失败自动退款；
 * 成功响应追加 points 字段，供前端即时更新余额。
 */
export function withMembershipRoute(handler, resolveCharge) {
  return async function wrapped(request) {
    if (!isMembershipEnabled()) return handler(request);

    let body = {};
    try { body = await request.clone().json(); } catch { body = {}; }
    let plan = null;
    try { plan = resolveCharge ? resolveCharge(body, request) : null; } catch { plan = null; }
    if (!plan || plan.skip) return handler(request);

    const featureKey = String(plan.feature || '');
    const feature = getFeature(featureKey);
    if (!feature) return handler(request);

    const auth = await getRequestUser(request);
    // 一轮多步共享同一个计费标识。不同工具和输入不能借同一标识抵扣。
    const input = featureKey === 'master_pk' ? [body.query, body.userQuery]
      : featureKey.startsWith('breakfast_') ? [body.news?.title, body.followUp]
      : { ...body, aiConfig: undefined };
    const chargeKey = digest(JSON.stringify([featureKey, plan.chargeKey || makeChargeKey(featureKey), input]));
    if (!auth) return runTrial(request, handler, chargeKey);

    const cost = plan.cost != null ? Number(plan.cost) : feature.points;
    const result = await consumeMembershipPoints(auth, {
      feature: featureKey,
      cost,
      label: plan.label || feature.label,
      chargeKey,
      byok: Boolean(String(body?.aiConfig?.apiKey || '').trim()),
      dailyFree: Boolean(feature.dailyFree),
    });
    if (!result.ok) {
      if (result.code === 'INACTIVE') return runTrial(request, handler, chargeKey);
      if (result.code === 'INSUFFICIENT_POINTS') {
        return errorResponse('INSUFFICIENT_POINTS', '本年度研究次数已用完，可续费或使用自己的 API Key。', 402, {
          required: result.required,
          balance: result.balance,
          feature: featureKey,
          featureLabel: feature.label,
          points: { balance: result.balance, required: result.required, feature: featureKey, featureLabel: feature.label },
        });
      }
      if (result.code === 'db_not_ready' || result.code === 'not_configured') {
        return errorResponse('MEMBERSHIP_UNAVAILABLE', result.error || '会员服务尚未初始化', 503);
      }
      return errorResponse('MEMBERSHIP_ERROR', '无法确认剩余次数，请稍后重试。', 500);
    }

    const charge = {
      ...result,
      userId: auth.id,
      feature: featureKey,
      label: plan.label || feature.label,
      chargeKey: result.chargeKey || chargeKey,
      cost: result.charged ? cost : 0,
      requestedCost: cost,
    };

    markMeteredRequest(request);
    let response;
    try {
      response = await handler(request, () =>
        refundMembershipPoints(auth, charge, '流式生成失败退回次数').catch(() => {}));
    } catch (e) {
      await refundMembershipPoints(auth, charge, '服务异常自动退回积分').catch(() => {});
      throw e;
    }

    if (!response.ok) {
      await refundMembershipPoints(auth, charge, `请求未成功（HTTP ${response.status}）`).catch(() => {});
      return response;
    }

    const committed = await commitMembershipCharge(auth, charge);
    const finalBalance = committed.balance != null ? committed.balance : charge.balance;
    return attachPoints(response, {
      balance: finalBalance,
      cost: charge.charged ? charge.requestedCost : 0,
      charged: !!charge.charged,
      alreadyCharged: !!charge.alreadyCharged,
      freeByok: !!charge.freeByok,
      dailyFree: !!charge.dailyFree,
      feature: featureKey,
      featureLabel: charge.label,
      member: !!charge.member,
      referralReward: committed.inviteeReward || 0,
    });
  };
}

export async function getMembershipOrderForRequest(request, orderId) {
  if (!isMembershipEnabled()) return errorResponse('MEMBERSHIP_DISABLED', '会员功能未开启', 404);
  const auth = await requireRequestUser(request);
  if (!auth.ok) return auth.response;
  const order = await getMembershipOrder(String(orderId || ''), auth.user.id);
  if (!order.ok) return errorResponse(order.code || 'NOT_FOUND', order.error || '订单不存在', 404);
  const status = await getMembershipStatus(auth.user, { ledgerLimit: 1, orderLimit: 1 });
  return json({
    ok: true,
    order: order.order,
    account: status.ok ? status.account : null,
    plans: getPlanList(),
  });
}

export async function createCheckoutForRequest(request, body) {
  if (!isMembershipEnabled()) return errorResponse('MEMBERSHIP_DISABLED', '会员功能未开启', 404);
  const auth = await requireRequestUser(request);
  if (!auth.ok) return auth.response;

  const plan = getPlan(body?.planId);
  if (!plan) return errorResponse('INVALID_PLAN', '套餐不存在', 400);
  const provider = ['wechat', 'alipay'].includes(body?.provider) ? body.provider : '';
  if (!provider) return errorResponse('INVALID_PROVIDER', '请选择微信支付或支付宝', 400);

  if (!paymentChannels().includes(provider)) {
    return errorResponse('PAYMENT_NOT_CONFIGURED', '当前支付方式暂未开放，未创建订单。', 503);
  }
  const outTradeNo = `TT${Date.now()}${randomBytes(3).toString('hex').toUpperCase()}`;
  const testMode = isMembershipTestMode();
  const order = await createMembershipOrder({
    user: auth.user,
    plan,
    provider,
    outTradeNo,
    payPayload: testMode ? { mock: true } : null,
  });
  if (!order.ok) {
    return errorResponse(order.code || 'ORDER_CREATE_FAILED', order.error || '订单创建失败', order.code === 'db_not_ready' ? 503 : 500);
  }

  let qrText = '';
  try {
    if (testMode) {
      qrText = `https://test.local/membership/pay?out_trade_no=${outTradeNo}&plan=${plan.id}&provider=${provider}`;
    } else {
      const notifyBase = getMembershipNotifyBaseUrl();
      if (!/^https:\/\//i.test(notifyBase)) {
        throw new Error('请配置公网 HTTPS 的 MEMBERSHIP_NOTIFY_BASE_URL 或 NEXT_PUBLIC_SITE_URL');
      }
      if (provider === 'wechat') {
        if (!wechatPayConfigured()) throw new Error('微信支付尚未配置，请设置 WECHAT_PAY_* 环境变量');
        const notifyUrl = `${notifyBase}/api/membership/pay/wechat/notify`;
        const result = await createWeChatNativeOrder({
          outTradeNo,
          description: plan.name,
          amountCents: plan.priceCents,
          notifyUrl,
        });
        qrText = result.codeUrl;
      } else {
        if (!alipayConfigured()) throw new Error('支付宝尚未配置，请设置 ALIPAY_* 环境变量');
        const notifyUrl = `${notifyBase}/api/membership/pay/alipay/notify`;
        const result = await createAlipayPrecreateOrder({
          outTradeNo,
          subject: plan.name,
          amountCents: plan.priceCents,
          notifyUrl,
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
      order: order.order,
      plan,
      qrDataUrl,
      qrText,
      expiresAt: new Date(Date.now() + 15 * 60 * 1000).toISOString(),
    });
  } catch (e) {
    return errorResponse('PAYMENT_CREATE_FAILED', String(e?.message || '发起支付失败，请稍后重试'), 502);
  }
}

function verifyOrderForProvider(order, { provider, amountCents }) {
  if (!order) return { ok: false, error: '订单不存在' };
  if (order.provider !== provider) return { ok: false, error: '支付渠道与订单不一致' };
  if (Number(order.amountCents) !== Number(amountCents)) return { ok: false, error: '支付金额与订单不一致' };
  return { ok: true };
}

export async function handleWeChatNotification(request) {
  if (!isMembershipEnabled()) return json({ code: 'FAIL', message: '会员功能未开启' }, 404);
  if (isMembershipTestMode()) return json({ code: 'FAIL', message: '测试模式不接收真实微信回调' }, 400);
  try {
    const rawBody = await request.text();
    if (!verifyWeChatNotify({ headers: request.headers, rawBody })) {
      return json({ code: 'FAIL', message: '签名验证失败' }, 401);
    }
    const event = JSON.parse(rawBody || '{}');
    if (event.event_type !== 'TRANSACTION.SUCCESS') return json({ code: 'SUCCESS', message: '忽略非成功事件' });
    const resource = event.resource || {};
    const payload = decryptWeChatResource(resource);
    if (!payload.transaction_id || payload.mchid !== process.env.WECHAT_PAY_MCH_ID ||
        payload.appid !== process.env.WECHAT_PAY_APP_ID || payload.amount?.currency !== 'CNY') {
      return json({ code: 'FAIL', message: '交易信息不匹配' }, 400);
    }
    if (String(payload.trade_state || '') !== 'SUCCESS') return json({ code: 'FAIL', message: '交易未成功' }, 400);
    const outTradeNo = String(payload.out_trade_no || '');
    const order = await getMembershipOrderByOutTradeNo(outTradeNo);
    if (!order.ok) return json({ code: 'FAIL', message: '订单不存在' }, 404);
    const check = verifyOrderForProvider(order.order, { provider: 'wechat', amountCents: Number(payload?.amount?.total || 0) });
    if (!check.ok) return json({ code: 'FAIL', message: check.error }, 400);
    const done = await completeMembershipOrder(outTradeNo, { providerTradeNo: payload.transaction_id || '', provider: 'wechat' });
    if (!done.ok) return json({ code: 'FAIL', message: done.error || '订单处理失败' }, 500);
    return json({ code: 'SUCCESS', message: '成功' });
  } catch (e) {
    console.error('[membership] wechat notify error:', e?.message || e);
    return json({ code: 'FAIL', message: '通知处理失败' }, 500);
  }
}

export async function handleAlipayNotification(request) {
  if (!isMembershipEnabled()) return new Response('failure', { status: 404 });
  if (isMembershipTestMode()) return new Response('failure', { status: 400 });
  try {
    const form = await request.formData();
    const params = {};
    for (const [k, v] of form.entries()) params[k] = String(v);
    if (!verifyAlipayNotify(params)) return new Response('failure', { status: 401 });
    if (String(params.app_id || '') !== String(process.env.ALIPAY_APP_ID || '')) return new Response('failure', { status: 400 });
    if (!['TRADE_SUCCESS', 'TRADE_FINISHED'].includes(String(params.trade_status || ''))) return new Response('success', { status: 200 });
    if (!params.trade_no) return new Response('failure', { status: 400 });
    const outTradeNo = String(params.out_trade_no || '');
    const order = await getMembershipOrderByOutTradeNo(outTradeNo);
    if (!order.ok) return new Response('failure', { status: 404 });
    const amountCents = Math.round(Number(params.total_amount || 0) * 100);
    const check = verifyOrderForProvider(order.order, { provider: 'alipay', amountCents });
    if (!check.ok) return new Response('failure', { status: 400 });
    const done = await completeMembershipOrder(outTradeNo, { providerTradeNo: params.trade_no || '', provider: 'alipay' });
    if (!done.ok) return new Response('failure', { status: 500 });
    return new Response('success', { status: 200 });
  } catch (e) {
    console.error('[membership] alipay notify error:', e?.message || e);
    return new Response('failure', { status: 500 });
  }
}

export async function mockPayOrderForRequest(request, orderId) {
  if (!isMembershipTestMode() || getMembershipStoreMode() !== 'local') return errorResponse('NOT_ALLOWED', '仅测试模式支持模拟支付', 403);
  const auth = await requireRequestUser(request);
  if (!auth.ok) return auth.response;
  const order = await getMembershipOrder(String(orderId || ''), auth.user.id);
  if (!order.ok) return errorResponse(order.code || 'NOT_FOUND', order.error || '订单不存在', 404);
  if (order.order.status === 'paid') {
    const status = await getMembershipStatus(auth.user, { ledgerLimit: 1, orderLimit: 1 });
    return json({ ok: true, alreadyPaid: true, order: order.order, account: status.ok ? status.account : null });
  }
  const done = await completeMembershipOrder(order.order.outTradeNo, {
    providerTradeNo: `MOCK-${Date.now()}`,
    provider: order.order.provider,
  });
  if (!done.ok) return errorResponse(done.code || 'PAY_FAILED', done.error || '模拟支付失败', 500);
  return json({ ok: true, testMode: true, alreadyPaid: !!done.alreadyPaid, order: done.order, account: done.account });
}

export async function applyInviteCodeForRequest(request, code) {
  if (!isMembershipEnabled()) return errorResponse('MEMBERSHIP_DISABLED', '会员功能未开启', 404);
  const auth = await requireRequestUser(request);
  if (!auth.ok) return auth.response;
  const result = await applyInviteCode(auth.user, code);
  if (!result.ok) return errorResponse(result.code || 'INVITE_FAILED', result.error || '邀请码绑定失败', 400);
  return json(result);
}

export async function getInviteForRequest(request) {
  if (!isMembershipEnabled()) return errorResponse('MEMBERSHIP_DISABLED', '会员功能未开启', 404);
  const auth = await requireRequestUser(request);
  if (!auth.ok) return auth.response;
  const status = await getMembershipStatus(auth.user, { ledgerLimit: 1, orderLimit: 1 });
  if (!status.ok) return errorResponse(status.code || 'db_error', status.error || '会员服务暂时不可用', status.code === 'db_not_ready' ? 503 : 500);
  return json({ ok: true, referral: status.referral, userId: auth.user.id });
}

export async function getStatusForRequestOnly(request) {
  const auth = await getRequestUser(request);
  if (!auth) return null;
  return auth;
}

export { ensureMembershipAccount };

// Only a local test identity can manage the simulated store. Never authorize by email.
function codeAdmins() {
  if (isMembershipTestMode()) return ['test:admin'];
  if (getMembershipStoreMode() !== 'supabase') return [];
  return (process.env.MEMBERSHIP_ADMIN_IDS || '').toLowerCase().split(/[\s,]+/)
    .filter(id => /^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/.test(id));
}

export async function handleMembershipCodes(request) {
  const admins = codeAdmins();
  if (!isMembershipEnabled() || !admins.length) return errorResponse('DISABLED', '兑换暂未开放', 404);
  const user = await getRequestUser(request);
  if (!user) return errorResponse('LOGIN_REQUIRED', '请先登录', 401);
  const body = await request.json().catch(() => null);
  const action = body?.action;
  if (action !== 'redeem' && !admins.includes(user.id)) return errorResponse('FORBIDDEN', '无管理权限', 403);
  const id = String(body?.id || '');
  let raw = '';
  if (action === 'redeem') {
    raw = String(body.code || '').replace(/[\s-]/g, '').toUpperCase();
    if (!/^[0-9A-F]{24}$/.test(raw)) return errorResponse('FORMAT', '请填写完整的 24 位会员兑换码');
  } else if (action === 'issue') {
    raw = randomBytes(12).toString('hex').toUpperCase();
  } else if (action === 'list') {
    const tail = String(body.suffix || '').trim().toUpperCase();
    if (tail && !/^[0-9A-F]{4}$/.test(tail)) return errorResponse('FORMAT', '请填写兑换码末四位');
    raw = tail;
  } else if (action !== 'revoke' || !/^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/.test(id)) {
    return errorResponse('INVALID', '操作无效');
  }
  const result = await runCodeAction({ action, user, id, hash: digest(raw), suffix: raw.slice(-4) });
  if (!result.ok) {
    const messages = {
      invalid: '兑换码无效、已使用或不属于当前账号，请核对后重试。',
      stale: '该码已兑换或已作废，请刷新记录。',
    };
    const message = messages[result.reason];
    return errorResponse(result.reason || 'STORE', message || '兑换服务暂不可用，请稍后核对记录。', message ? 409 : 503);
  }
  if (action === 'issue') result.code = raw.match(/.{4}/g).join('-');
  return json(result);
}

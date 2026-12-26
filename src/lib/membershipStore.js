// 会员/积分存储层：测试环境用本地 JSON 文件，生产环境用 Supabase service_role。
// 会员模拟账户走本地存储。真实邮箱账户的独立邀请服务使用 Supabase，会员测试模式禁用该接口。
import { randomBytes, randomUUID } from 'node:crypto';
import fs from 'node:fs/promises';
import path from 'node:path';
import { createClient } from '@supabase/supabase-js';
import {
  WELCOME_POINTS,
  TRIAL_LIMIT,
  INVITE_REWARD,
  INVITE_MONTHLY_CAP,
  getPlan,
} from './membershipPlans.mjs';
import { getMembershipStoreMode } from './membershipConfig.mjs';

const STORE_VERSION = 1;
const DEFAULT_FILE = path.join(process.cwd(), '.data', 'membership-store.json');
const localLocks = new Map();

function nowIso() { return new Date().toISOString(); }
function randomInviteCode() { return randomBytes(4).toString('hex').toUpperCase(); }

function shanghaiDateKey(d = new Date()) {
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Shanghai', year: 'numeric', month: '2-digit', day: '2-digit' }).format(d);
}
function shanghaiMonthKey(d = new Date()) {
  return shanghaiDateKey(d).slice(0, 7);
}

function isMembershipActive(account, now = Date.now()) {
  if (!account) return false;
  if (account.plan !== 'annual') return false;
  const exp = account.membershipExpiresAt ? new Date(account.membershipExpiresAt).getTime() : 0;
  return Number.isFinite(exp) && exp > now;
}

function publicAccount(account) {
  const active = isMembershipActive(account);
  const expMs = account?.membershipExpiresAt ? new Date(account.membershipExpiresAt).getTime() : 0;
  return {
    ...account,
    isMember: active,
    daysLeft: active ? Math.max(1, Math.ceil((expMs - Date.now()) / 86400000)) : 0,
  };
}

function dbClient() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL || '';
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY || '';
  if (!url || !key) return null;
  return createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } });
}

function isMissingDbObject(error) {
  const code = String(error?.code || '');
  const msg = String(error?.message || error || '');
  return ['42P01', 'PGRST205', 'PGRST202', '42883'].includes(code)
    || /membership_.*(does not exist|not found)|function .*membership_.* does not exist/i.test(msg);
}

function dbError(error) {
  if (isMissingDbObject(error)) {
    return { ok: false, code: 'db_not_ready', error: '会员数据库尚未初始化，请先执行 supabase/membership.sql 并在环境变量中启用会员存储。' };
  }
  return { ok: false, code: 'db_error', error: String(error?.message || '会员服务暂时不可用') };
}

// ───────────────────────── 本地 JSON 存储（测试/开发） ─────────────────────────

function storeFile() {
  return process.env.MEMBERSHIP_STORE_FILE || DEFAULT_FILE;
}

function emptyStore() {
  return { version: STORE_VERSION, codes: [], accounts: {}, ledger: [], orders: [], referrals: [] };
}

function normalizeStore(value) {
  const base = emptyStore();
  if (!value || typeof value !== 'object') return base;
  return {
    version: STORE_VERSION,
    codes: value.codes || [],
    trials: value.trials || {},
    accounts: value.accounts && typeof value.accounts === 'object' ? value.accounts : {},
    ledger: Array.isArray(value.ledger) ? value.ledger : [],
    orders: Array.isArray(value.orders) ? value.orders : [],
    referrals: Array.isArray(value.referrals) ? value.referrals : [],
  };
}

async function readLocalStore() {
  try {
    const raw = await fs.readFile(storeFile(), 'utf8');
    return normalizeStore(JSON.parse(raw));
  } catch (e) {
    if (e?.code === 'ENOENT') return emptyStore();
    throw e;
  }
}

async function writeLocalStore(data) {
  const file = storeFile();
  await fs.mkdir(path.dirname(file), { recursive: true });
  const tmp = `${file}.${process.pid}.${Date.now()}.tmp`;
  await fs.writeFile(tmp, JSON.stringify(data, null, 2), 'utf8');
  await fs.rename(tmp, file);
}

async function withLocalStore(fn) {
  const file = storeFile();
  const prev = localLocks.get(file) || Promise.resolve();
  let release;
  const current = new Promise((resolve) => { release = resolve; });
  localLocks.set(file, current);
  await prev;
  try {
    const data = await readLocalStore();
    const result = await fn(data);
    await writeLocalStore(data);
    return result;
  } finally {
    release();
    if (localLocks.get(file) === current) localLocks.delete(file);
  }
}

function ensureAccountInData(data, user) {
  const userId = String(user?.id || '').trim();
  if (!userId) throw new Error('缺少用户身份');
  const existing = data.accounts[userId];
  if (existing) {
    if (user.email && existing.email !== user.email) {
      existing.email = user.email;
      existing.updatedAt = nowIso();
    }
    return existing;
  }
  const used = new Set(Object.values(data.accounts).map((a) => a.inviteCode));
  let inviteCode = randomInviteCode();
  while (used.has(inviteCode)) inviteCode = randomInviteCode();
  const at = nowIso();
  const account = {
    userId,
    email: String(user.email || ''),
    plan: 'free',
    membershipExpiresAt: null,
    pointsBalance: WELCOME_POINTS,
    welcomeGranted: WELCOME_POINTS > 0,
    inviteCode,
    referredBy: null,
    referralRewarded: false,
    createdAt: at,
    updatedAt: at,
  };
  data.accounts[userId] = account;
  if (WELCOME_POINTS > 0) data.ledger.push({
    id: randomUUID(),
    userId,
    delta: WELCOME_POINTS,
    balanceAfter: WELCOME_POINTS,
    kind: 'welcome',
    feature: null,
    refId: `welcome:${userId}`,
    note: '新用户注册赠送',
    createdAt: at,
  });
  return account;
}

function addLedger(data, { userId, delta, balanceAfter, kind, feature = null, refId = null, note = '' }) {
  const row = {
    id: randomUUID(),
    userId,
    delta: Number(delta || 0),
    balanceAfter: Number(balanceAfter || 0),
    kind,
    feature,
    refId,
    note,
    createdAt: nowIso(),
  };
  data.ledger.push(row);
  return row;
}

function hasRefId(data, userId, refId) {
  if (!refId) return null;
  return data.ledger.find((row) => row.userId === userId && row.refId === refId) || null;
}

async function getAccountLocal(user) {
  return withLocalStore(async (data) => ({ ok: true, account: publicAccount(ensureAccountInData(data, user)) }));
}

async function getStatusLocal(user, { ledgerLimit = 50, orderLimit = 20 } = {}) {
  return withLocalStore(async (data) => {
    const account = ensureAccountInData(data, user);
    const ledger = data.ledger
      .filter((row) => row.userId === account.userId)
      .slice()
      .sort((a, b) => String(b.createdAt).localeCompare(String(a.createdAt)))
      .slice(0, ledgerLimit);
    const orders = data.orders
      .filter((row) => row.userId === account.userId)
      .slice()
      .sort((a, b) => String(b.createdAt).localeCompare(String(a.createdAt)))
      .slice(0, orderLimit);
    const referrals = data.referrals;
    const invited = referrals.filter((r) => r.inviterUserId === account.userId);
    const rewarded = invited.filter((r) => ['rewarded', 'rewarded_capped'].includes(r.status));
    const referral = {
      code: account.inviteCode,
      invitedCount: invited.length,
      rewardedCount: rewarded.length,
      pendingCount: invited.filter((r) => r.status === 'pending').length,
      monthlyCap: INVITE_MONTHLY_CAP,
      inviterReward: INVITE_REWARD.inviter,
      inviteeReward: INVITE_REWARD.invitee,
      referredBy: account.referredBy || null,
      referralRewarded: !!account.referralRewarded,
    };
    return { ok: true, account: publicAccount(account), ledger, orders, referral };
  });
}

async function applyInviteCodeLocal(user, rawCode) {
  const code = String(rawCode || '').trim().toUpperCase();
  if (!code) return { ok: false, code: 'INVALID_CODE', error: '请输入邀请码' };
  return withLocalStore(async (data) => {
    const account = ensureAccountInData(data, user);
    if (account.referredBy) return { ok: false, code: 'ALREADY_REFERRED', error: '你已经填写过邀请码' };
    const inviter = Object.values(data.accounts).find((a) => a.inviteCode === code);
    if (!inviter) return { ok: false, code: 'INVALID_CODE', error: '邀请码无效，请检查后重试' };
    if (inviter.userId === account.userId) return { ok: false, code: 'SELF_INVITE', error: '不能填写自己的邀请码' };
    if (data.referrals.some((r) => r.inviteeUserId === account.userId)) return { ok: false, code: 'ALREADY_REFERRED', error: '你已经绑定过邀请关系' };
    const at = nowIso();
    data.referrals.push({
      id: randomUUID(),
      inviterUserId: inviter.userId,
      inviteeUserId: account.userId,
      inviteCode: code,
      status: 'pending',
      createdAt: at,
      rewardedAt: null,
      inviterReward: 0,
      inviteeReward: 0,
    });
    account.referredBy = inviter.userId;
    account.updatedAt = at;
    return { ok: true, status: 'pending', message: '邀请码绑定成功，完成首次研究后双方积分到账', inviterReward: INVITE_REWARD.inviter, inviteeReward: INVITE_REWARD.invitee };
  });
}

function completeReferralInData(data, inviteeUserId) {
  const referral = data.referrals.find((r) => r.inviteeUserId === inviteeUserId && r.status === 'pending');
  if (!referral) return { status: 'none' };
  const inviter = data.accounts[referral.inviterUserId];
  const invitee = data.accounts[inviteeUserId];
  if (!inviter || !invitee) return { status: 'missing_account' };
  const month = shanghaiMonthKey();
  const rewardedThisMonth = data.referrals.filter((r) => r.inviterUserId === inviter.userId
    && ['rewarded', 'rewarded_capped'].includes(r.status)
    && r.rewardedAt
    && shanghaiMonthKey(new Date(r.rewardedAt)) === month).length;
  const at = nowIso();
  const inviterReward = rewardedThisMonth < INVITE_MONTHLY_CAP ? INVITE_REWARD.inviter : 0;
  const inviteeReward = INVITE_REWARD.invitee;
  if (inviterReward > 0) {
    inviter.pointsBalance += inviterReward;
    inviter.updatedAt = at;
    addLedger(data, { userId: inviter.userId, delta: inviterReward, balanceAfter: inviter.pointsBalance, kind: 'invite_bonus', feature: 'invite', refId: `invite-inviter:${inviteeUserId}`, note: '邀请好友奖励（好友完成首次研究）' });
  }
  if (inviteeReward > 0) {
    invitee.pointsBalance += inviteeReward;
    invitee.updatedAt = at;
    addLedger(data, { userId: invitee.userId, delta: inviteeReward, balanceAfter: invitee.pointsBalance, kind: 'invite_bonus', feature: 'invite', refId: `invite-invitee:${inviteeUserId}`, note: '填写邀请码奖励（完成首次研究）' });
  }
  referral.status = inviterReward > 0 ? 'rewarded' : 'rewarded_capped';
  referral.rewardedAt = at;
  referral.inviterReward = inviterReward;
  referral.inviteeReward = inviteeReward;
  invitee.referralRewarded = true;
  invitee.updatedAt = at;
  return { status: referral.status, inviterReward, inviteeReward, inviterUserId: inviter.userId };
}

async function completeReferralLocal(inviteeUserId) {
  return withLocalStore(async (data) => ({ ok: true, ...completeReferralInData(data, inviteeUserId) }));
}

async function consumePointsLocal(user, { feature, cost, label, chargeKey, byok = false, dailyFree = false }) {
  return withLocalStore(async (data) => {
    const account = ensureAccountInData(data, user);
    if (!isMembershipActive(account)) return { ok: false, code: 'INACTIVE' };
    if (byok) {
      return { ok: true, charged: false, freeByok: true, cost: 0, balance: account.pointsBalance, account: publicAccount(account), member: true, chargeKey: chargeKey || null };
    }
    const key = chargeKey || `${feature}:${randomUUID()}`;
    const existing = hasRefId(data, account.userId, key);
    if (existing && existing.kind === 'usage') {
      return { ok: true, charged: false, alreadyCharged: true, cost: Math.abs(existing.delta), balance: account.pointsBalance, account: publicAccount(account), member: isMembershipActive(account), chargeKey: key };
    }
    if (dailyFree) {
      const dailyKey = `naval-free:${shanghaiDateKey()}:${account.userId}`;
      if (!hasRefId(data, account.userId, dailyKey)) {
        addLedger(data, { userId: account.userId, delta: 0, balanceAfter: account.pointsBalance, kind: 'daily_free', feature, refId: dailyKey, note: '每日首次知识问答免费' });
        return { ok: true, charged: false, dailyFree: true, cost: 0, balance: account.pointsBalance, account: publicAccount(account), member: isMembershipActive(account), chargeKey: key };
      }
    }
    if (account.pointsBalance < cost) {
      return { ok: false, code: 'INSUFFICIENT_POINTS', required: cost, balance: account.pointsBalance, feature, label: label || feature };
    }
    const at = nowIso();
    account.pointsBalance -= cost;
    account.updatedAt = at;
    const ledger = addLedger(data, { userId: account.userId, delta: -cost, balanceAfter: account.pointsBalance, kind: 'usage', feature, refId: key, note: label || feature });
    return { ok: true, charged: true, alreadyCharged: false, cost, balance: account.pointsBalance, account: publicAccount(account), member: isMembershipActive(account), chargeKey: key, ledgerId: ledger.id };
  });
}

async function refundPointsLocal(user, charge, reason = '研究未成功完成') {
  if (!charge || !charge.charged || charge.alreadyCharged || charge.freeByok || !charge.cost) return { ok: true, refunded: false };
  const refundRef = `refund:${charge.chargeKey}`;
  return withLocalStore(async (data) => {
    const account = ensureAccountInData(data, user);
    if (hasRefId(data, account.userId, refundRef)) return { ok: true, refunded: false, alreadyRefunded: true, balance: account.pointsBalance };
    account.pointsBalance += charge.cost;
    account.updatedAt = nowIso();
    addLedger(data, { userId: account.userId, delta: charge.cost, balanceAfter: account.pointsBalance, kind: 'refund', feature: charge.feature || null, refId: refundRef, note: reason });
    return { ok: true, refunded: true, balance: account.pointsBalance, account: publicAccount(account) };
  });
}

function insertLocalOrder(data, { user, plan, provider, outTradeNo, payPayload = null }) {
  ensureAccountInData(data, user);
  const at = nowIso();
  const order = {
    id: randomUUID(),
    outTradeNo,
    userId: user.id,
    planId: plan.id,
    provider,
    amountCents: plan.priceCents,
    points: plan.points,
    status: 'pending',
    providerTradeNo: null,
    paidAt: null,
    payPayload,
    createdAt: at,
    updatedAt: at,
  };
  data.orders.push(order);
  return order;
}

async function createOrderLocal(input) {
  return withLocalStore(data => ({ ok: true, order: insertLocalOrder(data, input) }));
}

async function getOrderLocal(orderId, userId) {
  return withLocalStore(async (data) => {
    const order = data.orders.find((o) => (o.id === orderId || o.outTradeNo === orderId) && (!userId || o.userId === userId));
    if (!order) return { ok: false, code: 'NOT_FOUND', error: '订单不存在' };
    return { ok: true, order };
  });
}

async function getOrderByOutTradeNoLocal(outTradeNo) {
  return withLocalStore(async (data) => {
    const order = data.orders.find((o) => o.outTradeNo === outTradeNo);
    if (!order) return { ok: false, code: 'NOT_FOUND', error: '订单不存在' };
    return { ok: true, order };
  });
}

function applyOrderInData(data, order, { providerTradeNo = null, provider = null } = {}) {
  const plan = getPlan(order.planId);
  if (!plan) return { ok: false, code: 'ORDER_PLAN_INVALID', error: '订单套餐无效' };
  const account = data.accounts[order.userId];
  if (!account) return { ok: false, code: 'ACCOUNT_NOT_FOUND', error: '会员账户不存在' };
  if (order.status === 'paid') {
    return { ok: true, alreadyPaid: true, order, account: publicAccount(account) };
  }
  if (order.status !== 'pending') return { ok: false, code: 'ORDER_NOT_PENDING', error: '订单状态不可支付' };
  const at = nowIso();
  const now = new Date();
  if (plan.durationDays > 0) {
    if (!isMembershipActive(account)) account.pointsBalance = 0;
    const currentExpiry = account.membershipExpiresAt ? new Date(account.membershipExpiresAt) : null;
    const base = currentExpiry && currentExpiry.getTime() > now.getTime() ? currentExpiry : now;
    const next = new Date(base.getTime() + plan.durationDays * 86400000);
    account.plan = 'annual';
    account.membershipExpiresAt = next.toISOString();
  }
  account.pointsBalance += plan.points;
  account.updatedAt = at;
  addLedger(data, {
    userId: account.userId,
    delta: plan.points,
    balanceAfter: account.pointsBalance,
    kind: 'order',
    feature: plan.id,
    refId: `order:${order.outTradeNo}`,
    note: '年度会员开通/续费',
  });
  order.status = 'paid';
  order.providerTradeNo = providerTradeNo || order.providerTradeNo || null;
  if (provider) order.provider = provider;
  order.paidAt = at;
  order.updatedAt = at;
  return { ok: true, alreadyPaid: false, order, account: publicAccount(account) };
}

async function completeOrderLocal(outTradeNo, opts = {}) {
  return withLocalStore(async (data) => {
    const order = data.orders.find((o) => o.outTradeNo === outTradeNo || o.id === outTradeNo);
    if (!order) return { ok: false, code: 'NOT_FOUND', error: '订单不存在' };
    return applyOrderInData(data, order, opts);
  });
}

// ───────────────────────── Supabase 存储（生产） ─────────────────────────

function mapAccount(row) {
  if (!row) return null;
  return {
    userId: row.user_id,
    email: row.email || '',
    plan: row.plan || 'free',
    membershipExpiresAt: row.membership_expires_at || null,
    pointsBalance: Number(row.points_balance || 0),
    welcomeGranted: !!row.welcome_granted,
    inviteCode: row.invite_code || '',
    referredBy: row.referred_by || null,
    referralRewarded: !!row.referral_rewarded,
    createdAt: row.created_at || null,
    updatedAt: row.updated_at || null,
  };
}

function mapLedger(row) {
  return {
    id: row.id,
    userId: row.user_id,
    delta: Number(row.delta || 0),
    balanceAfter: Number(row.balance_after || 0),
    kind: row.kind || '',
    feature: row.feature || null,
    refId: row.ref_id || null,
    note: row.note || '',
    createdAt: row.created_at || null,
  };
}

function mapOrder(row) {
  if (!row) return null;
  return {
    id: row.id,
    outTradeNo: row.out_trade_no,
    userId: row.user_id,
    planId: row.plan_id,
    provider: row.provider,
    amountCents: Number(row.amount_cents || 0),
    points: Number(row.points || 0),
    status: row.status || 'pending',
    providerTradeNo: row.provider_trade_no || null,
    paidAt: row.paid_at || null,
    payPayload: row.pay_payload || null,
    createdAt: row.created_at || null,
    updatedAt: row.updated_at || null,
  };
}

function supabaseReady() {
  const client = dbClient();
  if (!client) return { ok: false, code: 'not_configured', error: '会员存储未配置（缺少 Supabase 服务端配置）' };
  return { ok: true, client };
}

async function ensureAccountSupabase(user) {
  const ready = supabaseReady();
  if (!ready.ok) return ready;
  const { client } = ready;
  const inviteCode = randomInviteCode();
  const { data, error } = await client.rpc('membership_ensure_account', {
    p_user_id: user.id,
    p_email: String(user.email || ''),
    p_welcome_points: WELCOME_POINTS,
    p_invite_code: inviteCode,
  });
  if (error) return dbError(error);
  const row = Array.isArray(data) ? data[0] : data;
  if (!row) return { ok: false, code: 'db_error', error: '会员账户初始化失败' };
  return { ok: true, account: publicAccount(mapAccount(row)) };
}

async function getStatusSupabase(user, { ledgerLimit = 50, orderLimit = 20 } = {}) {
  const ready = supabaseReady();
  if (!ready.ok) return ready;
  const ensured = await ensureAccountSupabase(user);
  if (!ensured.ok) return ensured;
  const { client } = ready;
  const [ledgerRes, ordersRes, referralsRes] = await Promise.all([
    client.from('membership_point_ledger').select('*').eq('user_id', user.id).order('created_at', { ascending: false }).limit(ledgerLimit),
    client.from('membership_orders').select('*').eq('user_id', user.id).order('created_at', { ascending: false }).limit(orderLimit),
    client.from('membership_referrals').select('*').eq('inviter_user_id', user.id),
  ]);
  if (ledgerRes.error) return dbError(ledgerRes.error);
  if (ordersRes.error) return dbError(ordersRes.error);
  if (referralsRes.error) return dbError(referralsRes.error);
  const invited = referralsRes.data || [];
  const rewarded = invited.filter((r) => ['rewarded', 'rewarded_capped'].includes(r.status));
  return {
    ok: true,
    account: ensured.account,
    ledger: (ledgerRes.data || []).map(mapLedger),
    orders: (ordersRes.data || []).map(mapOrder),
    referral: {
      code: ensured.account.inviteCode,
      invitedCount: invited.length,
      rewardedCount: rewarded.length,
      pendingCount: invited.filter((r) => r.status === 'pending').length,
      monthlyCap: INVITE_MONTHLY_CAP,
      inviterReward: INVITE_REWARD.inviter,
      inviteeReward: INVITE_REWARD.invitee,
      referredBy: ensured.account.referredBy || null,
      referralRewarded: !!ensured.account.referralRewarded,
    },
  };
}

async function getInviteInfoSupabase(user) {
  const status = await getStatusSupabase(user, { ledgerLimit: 1, orderLimit: 1 });
  if (!status.ok) return status;
  return { ok: true, referral: status.referral };
}

async function applyInviteCodeSupabase(user, rawCode) {
  const code = String(rawCode || '').trim().toUpperCase();
  if (!code) return { ok: false, code: 'INVALID_CODE', error: '请输入邀请码' };
  const ensured = await ensureAccountSupabase(user);
  if (!ensured.ok) return ensured;
  if (ensured.account.referredBy) return { ok: false, code: 'ALREADY_REFERRED', error: '你已经填写过邀请码' };
  const ready = supabaseReady();
  if (!ready.ok) return ready;
  const { client } = ready;
  const { data: inviterRow, error: inviterErr } = await client.from('membership_accounts').select('*').eq('invite_code', code).maybeSingle();
  if (inviterErr) return dbError(inviterErr);
  if (!inviterRow) return { ok: false, code: 'INVALID_CODE', error: '邀请码无效，请检查后重试' };
  if (inviterRow.user_id === user.id) return { ok: false, code: 'SELF_INVITE', error: '不能填写自己的邀请码' };
  const { error: insErr } = await client.from('membership_referrals').insert({
    inviter_user_id: inviterRow.user_id,
    invitee_user_id: user.id,
    invite_code: code,
    status: 'pending',
  });
  if (insErr) {
    if (String(insErr.code || '') === '23505') return { ok: false, code: 'ALREADY_REFERRED', error: '你已经绑定过邀请关系' };
    return dbError(insErr);
  }
  const { error: updErr } = await client.from('membership_accounts').update({ referred_by: inviterRow.user_id, updated_at: nowIso() }).eq('user_id', user.id);
  if (updErr) return dbError(updErr);
  return { ok: true, status: 'pending', message: '邀请码绑定成功，完成首次研究后双方积分到账', inviterReward: INVITE_REWARD.inviter, inviteeReward: INVITE_REWARD.invitee };
}

async function completeReferralSupabase(inviteeUserId) {
  const ready = supabaseReady();
  if (!ready.ok) return ready;
  const { data, error } = await ready.client.rpc('membership_complete_referral', { p_invitee_user_id: inviteeUserId });
  if (error) return dbError(error);
  const value = Array.isArray(data) ? data[0] : data;
  return { ok: true, ...(value || { status: 'none' }) };
}

async function consumePointsSupabase(user, { feature, cost, label, chargeKey, byok = false, dailyFree = false }) {
  const ready = supabaseReady();
  if (!ready.ok) return ready;
  const ensured = await ensureAccountSupabase(user);
  if (!ensured.ok) return ensured;
  const key = chargeKey || `${feature}:${randomUUID()}`;
  const { data, error } = await ready.client.rpc('membership_consume_points', {
    p_user_id: user.id,
    p_feature: feature,
    p_cost: cost,
    p_label: label || feature,
    p_ref_id: key,
    p_byok: !!byok,
    p_daily_free: !!dailyFree,
    p_daily_key: `naval-free:${shanghaiDateKey()}:${user.id}`,
  });
  if (error) return dbError(error);
  const value = Array.isArray(data) ? data[0] : (data || {});
  if (value.status === 'inactive') return { ok: false, code: 'INACTIVE' };
  if (value.status === 'insufficient') {
    return { ok: false, code: 'INSUFFICIENT_POINTS', required: cost, balance: Number(value.balance || 0), feature, label: label || feature };
  }
  const account = value.account ? publicAccount(mapAccount(value.account)) : ensured.account;
  if (value.status === 'ok' || value.status === 'already' || value.status === 'free_byok' || value.status === 'free_daily') {
    return {
      ok: true,
      charged: value.status === 'ok',
      alreadyCharged: value.status === 'already',
      freeByok: value.status === 'free_byok',
      dailyFree: value.status === 'free_daily',
      cost: value.status === 'ok' ? cost : 0,
      balance: Number(value.balance ?? account.pointsBalance ?? 0),
      account,
      member: isMembershipActive(account),
      chargeKey: key,
    };
  }
  return { ok: false, code: 'db_error', error: '积分扣减失败，请稍后重试' };
}

async function refundPointsSupabase(user, charge, reason = '研究未成功完成') {
  if (!charge || !charge.charged || charge.alreadyCharged || charge.freeByok || !charge.cost) return { ok: true, refunded: false };
  const ready = supabaseReady();
  if (!ready.ok) return ready;
  const { data, error } = await ready.client.rpc('membership_refund_points', {
    p_user_id: user.id,
    p_feature: charge.feature || null,
    p_amount: charge.cost,
    p_ref_id: `refund:${charge.chargeKey}`,
    p_reason: reason,
  });
  if (error) return dbError(error);
  const value = Array.isArray(data) ? data[0] : (data || {});
  return { ok: true, refunded: value.status === 'refunded', alreadyRefunded: value.status === 'already', balance: Number(value.balance || 0) };
}

async function createOrderSupabase({ user, plan, provider, outTradeNo, payPayload = null }) {
  const ready = supabaseReady();
  if (!ready.ok) return ready;
  const ensured = await ensureAccountSupabase(user);
  if (!ensured.ok) return ensured;
  const { data, error } = await ready.client.from('membership_orders').insert({
    user_id: user.id,
    out_trade_no: outTradeNo,
    plan_id: plan.id,
    provider,
    amount_cents: plan.priceCents,
    points: plan.points,
    status: 'pending',
    pay_payload: payPayload,
  }).select('*').single();
  if (error) return dbError(error);
  return { ok: true, order: mapOrder(data) };
}

async function getOrderSupabase(orderId, userId) {
  const ready = supabaseReady();
  if (!ready.ok) return ready;
  const field = /^[0-9a-f-]{36}$/i.test(orderId) ? 'id' : 'out_trade_no';
  let query = ready.client.from('membership_orders').select('*').eq(field, orderId);
  if (userId) query = query.eq('user_id', userId);
  const { data, error } = await query.maybeSingle();
  if (error) return dbError(error);
  if (!data) return { ok: false, code: 'NOT_FOUND', error: '订单不存在' };
  return { ok: true, order: mapOrder(data) };
}

async function getOrderByOutTradeNoSupabase(outTradeNo) {
  const ready = supabaseReady();
  if (!ready.ok) return ready;
  const { data, error } = await ready.client.from('membership_orders').select('*').eq('out_trade_no', outTradeNo).maybeSingle();
  if (error) return dbError(error);
  if (!data) return { ok: false, code: 'NOT_FOUND', error: '订单不存在' };
  return { ok: true, order: mapOrder(data) };
}

async function completeOrderSupabase(outTradeNo, { providerTradeNo = null, provider = null } = {}) {
  const ready = supabaseReady();
  if (!ready.ok) return ready;
  const { data, error } = await ready.client.rpc('membership_complete_order', {
    p_out_trade_no: outTradeNo,
    p_provider_trade_no: providerTradeNo,
    p_provider: provider,
  });
  if (error) return dbError(error);
  const value = Array.isArray(data) ? data[0] : (data || {});
  if (value.status === 'not_found') return { ok: false, code: 'NOT_FOUND', error: '订单不存在' };
  if (value.status === 'invalid') return { ok: false, code: 'ORDER_INVALID', error: value.message || '订单状态异常' };
  return {
    ok: true,
    alreadyPaid: value.status === 'already_paid',
    order: value.order ? mapOrder(value.order) : null,
    account: value.account ? publicAccount(mapAccount(value.account)) : null,
  };
}

// ───────────────────────── 统一导出（按环境选择后端） ─────────────────────────

export function membershipStoreBackend() {
  return getMembershipStoreMode();
}

function useLocal() {
  return membershipStoreBackend() === 'local';
}

export async function ensureMembershipAccount(user) {
  if (!user?.id) return { ok: false, code: 'LOGIN_REQUIRED', error: '请先登录' };
  return useLocal() ? getAccountLocal(user) : ensureAccountSupabase(user);
}

export async function getMembershipStatus(user, opts = {}) {
  if (!user?.id) return { ok: false, code: 'LOGIN_REQUIRED', error: '请先登录' };
  return useLocal() ? getStatusLocal(user, opts) : getStatusSupabase(user, opts);
}

export async function getInviteInfo(user) {
  if (!user?.id) return { ok: false, code: 'LOGIN_REQUIRED', error: '请先登录' };
  return useLocal() ? getStatusLocal(user, { ledgerLimit: 1, orderLimit: 1 }).then((r) => r.ok ? { ok: true, referral: r.referral } : r) : getInviteInfoSupabase(user);
}

export async function applyInviteCode(user, code) {
  if (!user?.id) return { ok: false, code: 'LOGIN_REQUIRED', error: '请先登录' };
  return useLocal() ? applyInviteCodeLocal(user, code) : applyInviteCodeSupabase(user, code);
}

export async function completeInviteReferral(inviteeUserId) {
  if (!inviteeUserId) return { ok: false, code: 'LOGIN_REQUIRED' };
  return useLocal() ? completeReferralLocal(inviteeUserId) : completeReferralSupabase(inviteeUserId);
}

export async function consumeMembershipPoints(user, opts) {
  if (!user?.id) return { ok: false, code: 'LOGIN_REQUIRED', error: '请先登录' };
  return useLocal() ? consumePointsLocal(user, opts) : consumePointsSupabase(user, opts);
}

export async function refundMembershipPoints(user, charge, reason) {
  if (!user?.id || !charge) return { ok: true, refunded: false };
  return useLocal() ? refundPointsLocal(user, charge, reason) : refundPointsSupabase(user, charge, reason);
}

export async function createMembershipOrder(input) {
  return useLocal() ? createOrderLocal(input) : createOrderSupabase(input);
}

export async function getMembershipOrder(orderId, userId) {
  return useLocal() ? getOrderLocal(orderId, userId) : getOrderSupabase(orderId, userId);
}

export async function getMembershipOrderByOutTradeNo(outTradeNo) {
  return useLocal() ? getOrderByOutTradeNoLocal(outTradeNo) : getOrderByOutTradeNoSupabase(outTradeNo);
}

export async function completeMembershipOrder(outTradeNo, opts = {}) {
  return useLocal() ? completeOrderLocal(outTradeNo, opts) : completeOrderSupabase(outTradeNo, opts);
}

// Account links work independently of the paid membership switch. Never mix test users
// from the local membership simulator with authenticated Supabase identities.
export async function getAccountInvitation(user) {
  const ready = supabaseReady();
  if (!ready.ok) return ready;
  const ensured = await ensureAccountSupabase(user);
  if (!ensured.ok) return ensured;
  const { count, error } = await ready.client.from('membership_referrals')
    .select('id', { head: true, count: 'exact' })
    .eq('inviter_user_id', user.id).neq('status', 'cancelled');
  if (error) return dbError(error);
  return {
    ok: true, code: ensured.account.inviteCode, invited: count,
    bound: Boolean(ensured.account.referredBy),
  };
}

export async function bindAccountInvitation(user, code) {
  return applyInviteCodeSupabase(user, code);
}


export async function updateTrial(visitor, round = '', action = 'read') {
  if (!useLocal()) {
    const ready = supabaseReady();
    if (!ready.ok) return ready;
    const { data, error } = await ready.client.rpc('membership_trial', {
      p_visitor: visitor, p_round: round, p_action: action, p_limit: TRIAL_LIMIT,
    });
    return error ? dbError(error) : data;
  }
  return withLocalStore((data) => {
    data.trials ||= {};
    const rounds = new Set(data.trials[visitor] || []);
    const charged = action === 'reserve' && !rounds.has(round);
    if (charged && rounds.size >= TRIAL_LIMIT) return { ok: false, remaining: 0 };
    if (charged) rounds.add(round);
    if (action === 'refund') rounds.delete(round);
    if (action !== 'read') data.trials[visitor] = [...rounds];
    return { ok: true, charged, remaining: TRIAL_LIMIT - rounds.size };
  });
}

// Caller verifies administrative access. Only the one-time issue response contains the full code.
export async function runCodeAction({ action, user, id, hash, suffix }) {
  const plan = getPlan('annual');
  if (!useLocal()) {
    const { client } = supabaseReady();
    if (!client) return { ok: false };
    const { data, error } = await client.rpc('membership_code_action', {
      p_action: action, p_actor: user.id, p_id: id || null,
      p_hash: hash, p_suffix: suffix, p_price: plan.priceCents, p_points: plan.points,
    });
    return error ? { ok: false } : data;
  }
  return withLocalStore(data => {
    if (action === 'list') {
      const records = data.codes.filter(row => !suffix || row.suffix === suffix)
        .slice(-50).reverse().map(({ id, issued, suffix, used, revoked }) => ({ id, issued, suffix, used, revoked }));
      return { ok: true, records };
    }
    if (action === 'issue') {
      const codeId = randomUUID();
      data.codes.push({ id: codeId, recipient: null, hash, suffix,
        issuer: user.id, issued: nowIso(), used: null, revoked: null });
      return { ok: true, id: codeId };
    }
    const row = data.codes.find(c => !c.used && !c.revoked && (action === 'revoke'
      ? c.id === id : c.hash === hash && (!c.recipient || c.recipient === user.id)));
    if (!row) return { ok: false, reason: action === 'revoke' ? 'stale' : 'invalid' };
    if (action === 'revoke') {
      row.revoked = nowIso();
      row.revoker = user.id;
      return { ok: true };
    }
    const order = insertLocalOrder(data, { user, plan, provider: 'manual', outTradeNo: 'WXCODE' + row.id });
    const paid = applyOrderInData(data, order, { providerTradeNo: row.id });
    if (!paid.ok) throw new Error('Redemption failed');
    row.recipient = user.id;
    row.used = order.paidAt;
    order.paidAt = row.issued;
    return { ok: true, expiresAt: paid.account.membershipExpiresAt };
  });
}

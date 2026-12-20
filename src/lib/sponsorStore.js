// 纯赞助订单存储：测试环境本地 JSON，生产环境 Supabase sponsor_orders。
// 赞助不涉及会员、积分或任何权益发放。
import { randomUUID } from 'node:crypto';
import fs from 'node:fs/promises';
import path from 'node:path';
import { createClient } from '@supabase/supabase-js';
import { getMembershipStoreMode } from './membershipConfig.mjs';

const DEFAULT_FILE = path.join(process.cwd(), '.data', 'sponsor-store.json');
let localLock = Promise.resolve();
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function nowIso() { return new Date().toISOString(); }
function storeFile() { return process.env.SPONSOR_STORE_FILE || DEFAULT_FILE; }
function emptyStore() { return { version: 1, orders: [] }; }
function normalizeStore(value) {
  if (!value || typeof value !== 'object') return emptyStore();
  return { version: 1, orders: Array.isArray(value.orders) ? value.orders : [] };
}
async function readLocal() {
  try {
    const raw = await fs.readFile(storeFile(), 'utf8');
    return normalizeStore(JSON.parse(raw));
  } catch (e) {
    if (e?.code === 'ENOENT') return emptyStore();
    throw e;
  }
}
async function writeLocal(data) {
  const file = storeFile();
  await fs.mkdir(path.dirname(file), { recursive: true });
  const tmp = `${file}.${process.pid}.${Date.now()}.tmp`;
  await fs.writeFile(tmp, JSON.stringify(data, null, 2), 'utf8');
  await fs.rename(tmp, file);
}
async function withLocal(fn) {
  const prev = localLock;
  let release;
  localLock = new Promise((resolve) => { release = resolve; });
  await prev;
  try {
    const data = await readLocal();
    const result = await fn(data);
    await writeLocal(data);
    return result;
  } finally {
    release();
  }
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
    || /sponsor_orders.*(does not exist|not found)|function .*sponsor_complete_order.* does not exist/i.test(msg);
}
function dbError(error) {
  if (isMissingDbObject(error)) {
    return { ok: false, code: 'db_not_ready', error: '赞助数据库尚未初始化，请先执行 supabase/sponsor.sql。' };
  }
  return { ok: false, code: 'db_error', error: String(error?.message || '赞助服务暂时不可用') };
}
function mapOrder(row) {
  if (!row) return null;
  return {
    id: row.id,
    outTradeNo: row.out_trade_no,
    userId: row.user_id || null,
    amountCents: Number(row.amount_cents || 0),
    provider: row.provider,
    status: row.status || 'pending',
    providerTradeNo: row.provider_trade_no || null,
    paidAt: row.paid_at || null,
    createdAt: row.created_at || null,
    updatedAt: row.updated_at || null,
  };
}
function useLocal() { return getMembershipStoreMode() === 'local'; }

export async function createSponsorOrder({ amountCents, provider, outTradeNo, userId = null }) {
  if (useLocal()) {
    return withLocal(async (data) => {
      const at = nowIso();
      const order = {
        id: randomUUID(),
        outTradeNo,
        userId: userId || null,
        amountCents: Number(amountCents),
        provider,
        status: 'pending',
        providerTradeNo: null,
        paidAt: null,
        createdAt: at,
        updatedAt: at,
      };
      data.orders.push(order);
      return { ok: true, order };
    });
  }
  const client = dbClient();
  if (!client) return { ok: false, code: 'not_configured', error: '赞助存储未配置' };
  const { data, error } = await client.from('sponsor_orders').insert({
    user_id: userId || null,
    out_trade_no: outTradeNo,
    provider,
    amount_cents: Number(amountCents),
    status: 'pending',
  }).select('*').single();
  if (error) return dbError(error);
  return { ok: true, order: mapOrder(data) };
}

export async function getSponsorOrder(idOrOutTradeNo) {
  const key = String(idOrOutTradeNo || '').trim();
  if (!key) return { ok: false, code: 'NOT_FOUND', error: '订单不存在' };
  if (useLocal()) {
    return withLocal(async (data) => {
      const order = data.orders.find((o) => o.id === key || o.outTradeNo === key);
      if (!order) return { ok: false, code: 'NOT_FOUND', error: '订单不存在' };
      return { ok: true, order };
    });
  }
  const client = dbClient();
  if (!client) return { ok: false, code: 'not_configured', error: '赞助存储未配置' };
  const query = client.from('sponsor_orders').select('*');
  const { data, error } = UUID_RE.test(key) ? await query.eq('id', key).maybeSingle() : await query.eq('out_trade_no', key).maybeSingle();
  if (error) return dbError(error);
  if (!data) return { ok: false, code: 'NOT_FOUND', error: '订单不存在' };
  return { ok: true, order: mapOrder(data) };
}

export async function completeSponsorOrder(outTradeNo, { providerTradeNo = null, provider = null } = {}) {
  const key = String(outTradeNo || '').trim();
  if (!key) return { ok: false, code: 'NOT_FOUND', error: '订单不存在' };
  if (useLocal()) {
    return withLocal(async (data) => {
      const order = data.orders.find((o) => o.outTradeNo === key || o.id === key);
      if (!order) return { ok: false, code: 'NOT_FOUND', error: '订单不存在' };
      if (order.status === 'paid') return { ok: true, alreadyPaid: true, order };
      if (order.status !== 'pending') return { ok: false, code: 'ORDER_INVALID', error: '订单状态异常' };
      const at = nowIso();
      order.status = 'paid';
      order.providerTradeNo = providerTradeNo || order.providerTradeNo || null;
      if (provider) order.provider = provider;
      order.paidAt = at;
      order.updatedAt = at;
      return { ok: true, alreadyPaid: false, order };
    });
  }
  const client = dbClient();
  if (!client) return { ok: false, code: 'not_configured', error: '赞助存储未配置' };
  const { data, error } = await client.rpc('sponsor_complete_order', {
    p_out_trade_no: key,
    p_provider_trade_no: providerTradeNo,
    p_provider: provider,
  });
  if (error) return dbError(error);
  const value = Array.isArray(data) ? data[0] : (data || {});
  if (value.status === 'not_found') return { ok: false, code: 'NOT_FOUND', error: '订单不存在' };
  if (value.status === 'invalid') return { ok: false, code: 'ORDER_INVALID', error: value.message || '订单状态异常' };
  return { ok: true, alreadyPaid: value.status === 'already_paid', order: mapOrder(value.order) };
}

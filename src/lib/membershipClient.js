'use client';

import { normalizeInviteCode, pendingCode } from './emailInvite.mjs';
import { getSupabase } from './supabaseClient';

export const TEST_USER_KEY = 'tt_test_user';
export const PENDING_INVITE_KEY = 'tt_pending_invite_code';

let clientTestMode = false;
export function setMembershipClientTestMode(value) {
  clientTestMode = Boolean(value);
}

export function getTestUser() {
  try { return String(localStorage.getItem(TEST_USER_KEY) || '').trim(); } catch { return ''; }
}

export function setTestUser(id) {
  try { localStorage.setItem(TEST_USER_KEY, String(id || '').trim()); } catch { /* ignore */ }
}

export function clearTestUser() {
  try { localStorage.removeItem(TEST_USER_KEY); } catch { /* ignore */ }
}

export function getPendingInviteCode() {
  try { return pendingCode(localStorage.getItem(PENDING_INVITE_KEY)); } catch { return ''; }
}

export function setPendingInviteCode(code) {
  try {
    const value = normalizeInviteCode(code);
    if (value) localStorage.setItem(PENDING_INVITE_KEY, JSON.stringify({ code: value, expires: Date.now() + 7 * 86400000 }));
    else localStorage.removeItem(PENDING_INVITE_KEY);
  } catch { /* ignore */ }
}

export function clearPendingInviteCode() {
  try { localStorage.removeItem(PENDING_INVITE_KEY); } catch { /* ignore */ }
}

export function newChargeKey(prefix = 'charge') {
  try {
    if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
      return `${prefix}:${crypto.randomUUID()}`;
    }
  } catch { /* ignore */ }
  return `${prefix}:${Date.now().toString(36)}:${Math.random().toString(36).slice(2, 10)}`;
}

async function getSupabaseAccessToken() {
  try {
    const sb = getSupabase();
    if (!sb) return '';
    const { data } = await sb.auth.getSession();
    return String(data?.session?.access_token || '');
  } catch {
    return '';
  }
}

export async function membershipAuthHeaders(base = {}) {
  const headers = new Headers(base || {});
  const token = await getSupabaseAccessToken();
  if (token) {
    headers.set('Authorization', `Bearer ${token}`);
  } else {
    const testUser = getTestUser();
    if (testUser) headers.set('x-tt-test-user', testUser);
  }
  return headers;
}

function dispatch(name, detail) {
  if (typeof window === 'undefined') return;
  try { window.dispatchEvent(new CustomEvent(name, { detail })); } catch { /* ignore */ }
}

/**
 * 带会员身份与积分处理的 fetch：
 * - 自动附带 Supabase Access Token（或测试账号 header）
 * - 401 打开登录弹窗
 * - 402 积分不足自动打开会员升级弹窗
 * - 成功响应的 points 字段会实时更新全局余额
 */
export async function membershipFetch(input, init = {}) {
  const headers = await membershipAuthHeaders(init?.headers);
  const nextInit = { ...init, headers };
  const res = await fetch(input, nextInit);

  if (res.headers.has('X-Member-Balance')) {
    dispatch('membership-points', { balance: Number(res.headers.get('X-Member-Balance')), member: true });
  }
  if (res.headers.has('X-Trial-Remaining') && !String(input).startsWith('/api/membership/')) {
    dispatch('membership-trial', Number(res.headers.get('X-Trial-Remaining')));
  }
  if (res.status === 401 && String(input).startsWith('/api/membership/')) {
    if (clientTestMode) dispatch('open-membership', { tab: 'overview', loginRequired: true });
    else dispatch('open-auth');
  } else if (res.status === 402) {
    let detail = null;
    try { detail = await res.clone().json(); } catch { detail = null; }
    dispatch('open-membership', { tab: 'buy', paywall: detail || {} });
  }

  if (res.ok && res.headers.get('content-type')?.includes('application/json')) {
    try {
      const data = await res.clone().json();
      if (data?.points && typeof data.points.balance === 'number') {
        dispatch('membership-points', data.points);
      }
      if (data?.points?.referralReward > 0) dispatch('membership-refresh');
    } catch { /* 流式或非 JSON 响应忽略 */ }
  }
  return res;
}

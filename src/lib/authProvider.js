// src/lib/authProvider.js —— 登录注册上下文（Supabase Auth）
// 邮箱验证码统一注册与登录，保留历史账号密码登录。
'use client';

import { createContext, useContext, useEffect, useState, useCallback } from 'react';
import { getSupabase, supabaseEnabled } from './supabaseClient';
import { clearPendingInviteCode, setPendingInviteCode } from './membershipClient';
import { normalizeInviteCode } from './emailInvite.mjs';
import { syncPoolsOnLogin } from './userPools';

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(supabaseEnabled);

  useEffect(() => {
    if (!supabaseEnabled) { setLoading(false); return; }
    const sb = getSupabase();
    if (!sb) { setLoading(false); return; }
    // Never await another Supabase operation while the auth callback holds its lock.
    const { data } = sb.auth.onAuthStateChange((event, session) => {
      setUser(session?.user || null);
      setLoading(false);
    });
    return () => data.subscription.unsubscribe();
  }, []);

  useEffect(() => {
    if (loading || !supabaseEnabled) return;
    const url = new URL(window.location.href);
    const code = normalizeInviteCode(url.searchParams.get('invite'));
    if (url.searchParams.has('invite')) {
      if (!user) setPendingInviteCode(code);
      url.searchParams.delete('invite');
      window.history.replaceState(window.history.state, '', url);
    }
    if (user?.id) syncPoolsOnLogin(user.id).catch(() => {});
  }, [loading, user?.id]);

  const signIn = useCallback(async (email, password) => {
    const sb = getSupabase();
    if (!sb) throw new Error('Supabase 未配置');
    const { error } = await sb.auth.signInWithPassword({ email, password });
    if (error) throw error;
    clearPendingInviteCode();
  }, []);

  const sendCode = useCallback(async email => {
    const sb = getSupabase();
    if (!sb) throw new Error('Supabase 未配置');
    const { error } = await sb.auth.signInWithOtp({ email, options: { shouldCreateUser: true } });
    if (error) throw error;
  }, []);

  const verifyCode = useCallback(async (email, token, inviteCode) => {
    const sb = getSupabase();
    if (!sb) throw new Error('Supabase 未配置');
    const { data, error } = await sb.auth.verifyOtp({ email, token, type: 'email' });
    if (error) throw error;
    if (!data?.session) throw new Error('登录失败');
    clearPendingInviteCode();
    const code = normalizeInviteCode(inviteCode);
    if (!code) return '';
    try {
      const response = await fetch('/api/account/invite', {
        method: 'POST', headers: {
          'Content-Type': 'application/json', Authorization: 'Bearer ' + data.session.access_token,
        }, body: JSON.stringify({ code }),
      });
      const result = await response.json();
      if (response.ok && result.ok) {
        window.dispatchEvent(new Event('membership-refresh'));
        return '已绑定好友邀请。';
      }
      if (result.code === 'NOT_NEW') return '你已登录。已有账号无需绑定邀请。';
      if (result.code === 'ALREADY_REFERRED') return '此账号已有邀请人。';
      if (result.code === 'INVALID_CODE' || result.code === 'SELF_INVITE') return '已登录，邀请码无效或属于自己。';
    } catch { /* An unavailable invite service must not undo a successful login. */ }
    return '已登录，邀请暂未绑定。请稍后重新打开邀请链接，用验证码登录重试。';
  }, []);

  const signOut = useCallback(async () => {
    // 乐观退出：先立刻清空 UI，不等 Supabase 网络请求，避免卡顿
    setUser(null);
    const sb = getSupabase();
    if (!sb) return;
    try { await sb.auth.signOut(); } catch (e) { /* ignore */ }
  }, []);

  return (
    <AuthContext.Provider value={{ user, loading, signIn, sendCode, verifyCode, signOut }}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  return useContext(AuthContext);
}

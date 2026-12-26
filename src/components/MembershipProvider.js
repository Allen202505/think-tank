'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useAuth } from '../lib/authProvider';
import { useMembershipConfig } from './ComplianceModeProvider';
import {
  clearTestUser,
  getTestUser,
  membershipFetch,
  setMembershipClientTestMode,
  setTestUser,
} from '../lib/membershipClient';
import { setMembershipGate } from '../lib/aiGate';
import {
  FEATURE_COSTS,
  FREE_FEATURES,
  INVITE_REWARD,
  MEMBERSHIP_PLANS,
  WELCOME_POINTS,
} from '../lib/membershipPlans.mjs';
import { MembershipContext } from './membershipContext';
import MembershipModal from './MembershipModal';

const FALLBACK = {
  plans: Object.values(MEMBERSHIP_PLANS),
  featureCosts: FEATURE_COSTS,
  freeFeatures: FREE_FEATURES,
  welcomePoints: WELCOME_POINTS,
  inviteReward: INVITE_REWARD,
};

export default function MembershipProvider({ children }) {
  const { user, loading: authLoading } = useAuth();
  const config = useMembershipConfig();
  const [status, setStatus] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [modalOpen, setModalOpen] = useState(false);
  const [modalTab, setModalTab] = useState('overview');
  const [paywall, setPaywall] = useState(null);
  const [testUser, setTestUserState] = useState('');
  const revision = useRef(0);

  const refreshStatus = useCallback(async () => {
    if (!config.enabled) {
      setStatus({ ok: true, enabled: false });
      return;
    }
    const requestId = ++revision.current;
    setLoading(true);
    setError('');
    try {
      const res = await membershipFetch('/api/membership/status');
      const data = await res.json().catch(() => ({}));
      if (!res.ok || data.ok === false) throw new Error(data.error || '会员状态加载失败');

      if (requestId === revision.current) setStatus(data);
    } catch (e) {
      if (requestId === revision.current) setError(e?.message || '会员状态加载失败');
    } finally {
      if (requestId === revision.current) setLoading(false);
    }
  }, [config.enabled]);

  useEffect(() => {
    setMembershipClientTestMode(config.enabled && config.testMode);
  }, [config.enabled, config.testMode]);

  // 初始化测试账号。真实邀请仅在邮箱验证码验证成功后绑定。
  useEffect(() => {
    if (typeof window === 'undefined') return;
    setTestUserState(getTestUser());
    const sync = () => setTestUserState(getTestUser());
    window.addEventListener('membership-test-user', sync);
    return () => window.removeEventListener('membership-test-user', sync);
  }, []);

  // 登录态变化 / 切换测试账号 / 开关变化时刷新会员状态
  useEffect(() => {
    setStatus(null);
    if (authLoading) return;
    refreshStatus();
  }, [authLoading, user?.id, testUser, config.enabled, refreshStatus]);

  // 全局事件：积分更新、会员刷新、打开会员弹窗
  useEffect(() => {
    const onTrial = ({ detail }) => {
      if (Number.isInteger(detail)) setStatus(prev => ({ ...prev, trialRemaining: detail }));
    };
    const onPoints = (event) => {
      const pts = event?.detail || {};
      if (typeof pts.balance !== 'number') return;
      setStatus((prev) => {
        if (!prev?.account) return prev;
        return {
          ...prev,
          account: {
            ...prev.account,
            pointsBalance: pts.balance,
            isMember: pts.member != null ? !!pts.member : prev.account.isMember,
          },
        };
      });
    };
    const onRefresh = () => { refreshStatus(); };
    const onOpen = (event) => {
      const detail = event?.detail || {};
      setPaywall(detail.paywall || (detail.loginRequired ? { loginRequired: true } : null));
      setModalTab(detail.tab || 'overview');
      setModalOpen(true);
      if (config.enabled) refreshStatus();
    };
    window.addEventListener('membership-trial', onTrial);
    window.addEventListener('membership-points', onPoints);
    window.addEventListener('membership-refresh', onRefresh);
    window.addEventListener('open-membership', onOpen);
    return () => {
      window.removeEventListener('membership-trial', onTrial);
      window.removeEventListener('membership-points', onPoints);
      window.removeEventListener('membership-refresh', onRefresh);
      window.removeEventListener('open-membership', onOpen);
    };
  }, [refreshStatus, config.enabled]);

  // 免费体验跟随当前浏览器，注册和退出均不重置。服务端复核每个计费请求。
  useEffect(() => {
    if (!config.enabled) return;
    setMembershipGate(() => {
      if (status?.account?.isMember || status?.trialRemaining !== 0) return true;
      setPaywall({ code: 'TRIAL_EXHAUSTED' });
      setModalTab('buy');
      setModalOpen(true);
      refreshStatus();
      return false;
    });
    return () => setMembershipGate(null);
  }, [config.enabled, status?.account?.isMember, status?.trialRemaining, refreshStatus]);

  const openMembership = useCallback((tab = 'overview', detail = null) => {
    setPaywall(detail?.paywall || detail || null);
    setModalTab(tab);
    setModalOpen(true);
    if (config.enabled) refreshStatus();
  }, [config.enabled, refreshStatus]);

  const closeMembership = useCallback(() => {
    setModalOpen(false);
    setPaywall(null);
  }, []);

  const loginTestUser = useCallback(async (customId = '') => {
    if (!config.testMode) return;
    const id = String(customId || getTestUser() || `tester-${Math.random().toString(36).slice(2, 6)}`).trim();
    setTestUser(id);
    setTestUserState(id);
    try { window.dispatchEvent(new CustomEvent('membership-test-user', { detail: id })); } catch { /* ignore */ }
    await refreshStatus();
  }, [config.testMode, refreshStatus]);

  const logoutTestUser = useCallback(async () => {
    clearTestUser();
    setTestUserState('');
    try { window.dispatchEvent(new CustomEvent('membership-test-user', { detail: '' })); } catch { /* ignore */ }
    await refreshStatus();
  }, [refreshStatus]);

  const applyInvite = useCallback(async (code) => {
    setError('');
    try {
      const res = await membershipFetch('/api/membership/invite', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ code: String(code || '').trim().toUpperCase() }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || data.ok === false) return { ok: false, error: data.error || '邀请码绑定失败' };
      await refreshStatus();
      return data;
    } catch (e) {
      return { ok: false, error: e?.message || '邀请码绑定失败' };
    }
  }, [refreshStatus]);

  const value = useMemo(() => {
    const s = status || {};
    return {
      enabled: config.enabled,
      preview: config.preview,
      testMode: config.testMode,
      status: s,
      user: config.preview ? user : s.user || null,
      account: s.account || null,
      plans: s.plans || FALLBACK.plans,
      featureCosts: s.featureCosts || FALLBACK.featureCosts,
      freeFeatures: s.freeFeatures || FALLBACK.freeFeatures,
      welcomePoints: s.welcomePoints ?? FALLBACK.welcomePoints,
      inviteReward: s.inviteReward || FALLBACK.inviteReward,
      loading,
      error,
      modalOpen,
      modalTab,
      paywall,
      testUser,
      refreshStatus,
      openMembership,
      closeMembership,
      setModalTab,
      setPaywall,
      loginTestUser,
      logoutTestUser,
      applyInvite,
    };
  }, [config.enabled, config.testMode, config.preview, user, status, loading, error, modalOpen, modalTab, paywall, testUser, refreshStatus, openMembership, closeMembership, loginTestUser, logoutTestUser, applyInvite]);

  return (
    <MembershipContext.Provider value={value}>
      {children}
      {(config.enabled || config.preview) && <MembershipModal />}
    </MembershipContext.Provider>
  );
}

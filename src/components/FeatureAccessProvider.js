'use client';

import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { getSupabase } from '../lib/supabaseClient';
import { membershipAuthHeaders } from '../lib/membershipClient';

const EMPTY_FEATURES = Object.freeze({
  pool_levels: false,
  pool_cambrian: false,
  zen_short: false,
  master_league: false,
});

const FeatureAccessContext = createContext({
  ready: false,
  features: EMPTY_FEATURES,
});

function normalizeFeatures(value) {
  return {
    pool_levels: Boolean(value?.pool_levels),
    pool_cambrian: Boolean(value?.pool_cambrian),
    zen_short: Boolean(value?.zen_short),
    master_league: Boolean(value?.master_league),
  };
}

export default function FeatureAccessProvider({ children }) {
  const [ready, setReady] = useState(false);
  const [features, setFeatures] = useState(EMPTY_FEATURES);
  const requestSeqRef = useRef(0);

  const run = useCallback(async (isAlive = () => true) => {
    const seq = ++requestSeqRef.current;
    try {
      const headers = await membershipAuthHeaders();
      const res = await fetch('/api/features/access', { headers, cache: 'no-store' });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || data?.ok === false) throw new Error(data?.error || '功能权限加载失败');
      if (isAlive() && seq === requestSeqRef.current) {
        setFeatures(normalizeFeatures(data?.features));
        setReady(true);
      }
    } catch {
      if (isAlive() && seq === requestSeqRef.current) {
        setFeatures(EMPTY_FEATURES);
        setReady(true);
      }
    }
  }, []);

  useEffect(() => {
    let alive = true;
    const isAlive = () => alive;
    run(isAlive);

    let subscription = null;
    try {
      const sb = getSupabase();
      if (sb?.auth?.onAuthStateChange) {
        const result = sb.auth.onAuthStateChange((event) => {
          if (event === 'SIGNED_OUT') {
            setFeatures(EMPTY_FEATURES);
          }
          if (event === 'INITIAL_SESSION' || event === 'SIGNED_IN' || event === 'SIGNED_OUT' || event === 'TOKEN_REFRESHED') {
            run(isAlive);
          }
        });
        subscription = result?.data?.subscription || null;
      }
    } catch { /* 无 Supabase 时保持未授权 */ }

    const onTestUser = () => run(isAlive);
    window.addEventListener('membership-test-user', onTestUser);
    return () => {
      alive = false;
      window.removeEventListener('membership-test-user', onTestUser);
      try { subscription?.unsubscribe?.(); } catch { /* ignore */ }
    };
  }, [run]);

  const value = useMemo(() => ({ ready, features }), [ready, features]);
  return (
    <FeatureAccessContext.Provider value={value}>
      {children}
    </FeatureAccessContext.Provider>
  );
}

export function useFeatureAccess() {
  return useContext(FeatureAccessContext);
}

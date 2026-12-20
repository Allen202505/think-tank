'use client';

import { createContext, useContext, useMemo } from 'react';

const ComplianceModeContext = createContext({ enabled: false, membershipEnabled: false, membershipTestMode: false });

export default function ComplianceModeProvider({ enabled = false, membershipEnabled = false, membershipTestMode = false, children }) {
  const value = useMemo(() => ({
    enabled: Boolean(enabled),
    membershipEnabled: Boolean(membershipEnabled),
    membershipTestMode: Boolean(membershipTestMode),
  }), [enabled, membershipEnabled, membershipTestMode]);
  return (
    <ComplianceModeContext.Provider value={value}>
      {children}
    </ComplianceModeContext.Provider>
  );
}

export function useComplianceMode() {
  return useContext(ComplianceModeContext);
}

export function useMembershipConfig() {
  const ctx = useContext(ComplianceModeContext);
  return {
    enabled: Boolean(ctx.membershipEnabled),
    testMode: Boolean(ctx.membershipTestMode),
  };
}

'use client';

import { createContext, useContext } from 'react';

export const MembershipContext = createContext(null);

const EMPTY = {
  enabled: false,
  testMode: false,
  status: null,
  user: null,
  account: null,
  plans: [],
  featureCosts: {},
  freeFeatures: [],
  welcomePoints: 100,
  inviteReward: { inviter: 30, invitee: 10 },
  loading: false,
  error: '',
  modalOpen: false,
  modalTab: 'overview',
  paywall: null,
  testUser: '',
  refreshStatus: async () => {},
  openMembership: () => {},
  closeMembership: () => {},
  setModalTab: () => {},
  loginTestUser: async () => {},
  logoutTestUser: async () => {},
  applyInvite: async () => ({ ok: false }),
};

export function useMembership() {
  return useContext(MembershipContext) || EMPTY;
}

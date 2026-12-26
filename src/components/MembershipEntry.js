'use client';

import { usesLeft } from '../lib/membershipPlans.mjs';
import { useMembership } from './membershipContext';
import styles from './Membership.module.css';

export default function MembershipEntry({ variant = 'sidebar' }) {
  const m = useMembership();
  if (!m.enabled && !m.preview) return null;
  const member = m.account?.isMember;
  const remaining = member ? usesLeft(m.account.pointsBalance) : m.status.trialRemaining;
  const hint = m.preview ? '查看年度会员方案' : remaining == null ? '查看年度会员权益'
    : member ? `研究剩余 ${remaining} 次`
    : remaining ? `免费体验剩 ${remaining} 次` : '体验已用完 · ¥98/年';
  const mobile = variant === 'mobile';
  return (
    <button type="button" className={mobile ? styles.entryMobile : styles.entrySidebar}
      onClick={() => m.openMembership('overview')} title={hint} aria-label="会员中心">
      <span className={mobile ? undefined : styles.entryIcon} aria-hidden="true">★</span>
      {mobile ? '会员' : (
        <span className={styles.entryText}>
          <strong>{member ? '年度会员' : '会员中心'}</strong>
          <small>{hint}</small>
        </span>
      )}
    </button>
  );
}

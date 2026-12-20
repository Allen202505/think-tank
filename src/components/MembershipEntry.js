'use client';

import { useMembership } from './membershipContext';
import styles from './Membership.module.css';

export default function MembershipEntry({ variant = 'sidebar' }) {
  const m = useMembership();
  if (!m.enabled) return null;
  const user = m.user;
  const account = m.account;
  const balance = Number(account?.pointsBalance || 0);
  const isMember = Boolean(account?.isMember);

  if (variant === 'mobile') {
    return (
      <button
        type="button"
        className={styles.entryMobile}
        onClick={() => m.openMembership('overview')}
        title={isMember ? `年度会员 · 剩余 ${balance} 积分` : (user ? `剩余 ${balance} 积分 · 开通年度会员` : '会员中心 · 查看会员权益与方案')}
        aria-label="会员中心与积分"
      >
        <span aria-hidden="true">★</span>
        <span>{!user ? '会员' : `${balance}分`}</span>
      </button>
    );
  }

  const title = !user ? '会员中心' : (isMember ? `会员 · ${balance} 积分` : `${balance} 积分`);
  const sub = !user ? '查看会员权益与方案' : (isMember ? '年度研究会员' : '开通会员 98 元/年');
  return (
    <button
      type="button"
      className={styles.entrySidebar}
      onClick={() => m.openMembership('overview')}
      title="打开会员中心：会员权益、开通、邀请与积分明细"
    >
      <span className={styles.entryIcon} aria-hidden="true">★</span>
      <span className={styles.entryText}>
        <strong>{title}</strong>
        <small>{sub}</small>
      </span>
    </button>
  );
}

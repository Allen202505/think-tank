'use client';

import { useSponsor } from './SponsorProvider';
import styles from './Sponsor.module.css';

export default function SponsorWidget({ variant = 'floating' }) {
  const { openSponsor } = useSponsor();

  if (variant === 'sidebar') {
    return (
      <button
        type="button"
        className={styles.sidebarEntry}
        onClick={() => openSponsor('sponsor')}
        title="赞助本站运行维护"
        aria-label="赞助本站运行维护"
      >
        <span className={styles.sidebarIcon} aria-hidden="true">♥</span>
        <span className={styles.sidebarText}>
          <strong>赞助本站</strong>
          <small>支持网站运营维护</small>
        </span>
      </button>
    );
  }

  return (
    <button
      type="button"
      className={styles.fab}
      onClick={() => openSponsor('sponsor')}
      title="赞助网站运行维护"
      aria-label="赞助网站运行维护"
    >
      <span className={styles.fabIcon} aria-hidden="true">♥</span>
      <span className={styles.fabLabel}>赞助维护</span>
    </button>
  );
}

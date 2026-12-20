'use client';

import { useSponsor } from './SponsorProvider';
import styles from './RewardButton.module.css';

export default function RewardButton({ label = '打赏支持', className = '' }) {
  const { openSponsor } = useSponsor();

  return (
    <div className={`${styles.row} ${className}`.trim()}>
      <button
        type="button"
        className={styles.button}
        onClick={() => openSponsor('reward')}
        aria-label="打赏支持本站"
        title="打赏支持本站运行维护"
      >
        <span className={styles.icon} aria-hidden="true">♥</span>
        <span>{label}</span>
      </button>
      <span className={styles.hint}>如果这个结果对你有帮助</span>
    </div>
  );
}

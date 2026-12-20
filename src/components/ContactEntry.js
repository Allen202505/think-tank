'use client';

import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import styles from './ContactEntry.module.css';

const DEFAULT_QR_SRC = '/my-qr.jpg';

export default function ContactEntry() {
  const [open, setOpen] = useState(false);
  const [imageError, setImageError] = useState(false);
  const qrSrc = process.env.NEXT_PUBLIC_QR_CODE_URL || DEFAULT_QR_SRC;

  useEffect(() => {
    if (!open) return undefined;
    const onKeyDown = (event) => {
      if (event.key === 'Escape') setOpen(false);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open]);

  const openPopover = () => {
    setImageError(false);
    setOpen(true);
  };

  return (
    <>
      <button
        type="button"
        className={styles.entry}
        onClick={openPopover}
        title="扫码反馈问题或建议"
        aria-haspopup="dialog"
        aria-expanded={open}
      >
        <span className={styles.icon} aria-hidden="true">
          <svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
            <path d="M21 11.5a8.38 8.38 0 0 1-.9 3.8 8.5 8.5 0 0 1-7.6 4.7 8.38 8.38 0 0 1-3.8-.9L3 21l1.9-5.7a8.38 8.38 0 0 1-.9-3.8 8.5 8.5 0 0 1 4.7-7.6 8.38 8.38 0 0 1 3.8-.9h.5a8.48 8.48 0 0 1 8 8v.5z" />
          </svg>
        </span>
        <span className={styles.text}>
          <strong>问题反馈</strong>
          <small>扫码反馈问题或建议</small>
        </span>
      </button>

      {open && typeof document !== 'undefined' && createPortal(
        <>
          <div className={styles.backdrop} onClick={() => setOpen(false)} />
          <div
            className={styles.popover}
            role="dialog"
            aria-modal="true"
            aria-label="问题反馈二维码"
            onClick={(event) => event.stopPropagation()}
          >
            <div className={styles.head}>
              <span className={styles.title}>问题反馈</span>
              <button type="button" className={styles.close} onClick={() => setOpen(false)} aria-label="关闭问题反馈二维码">✕</button>
            </div>
            {!imageError ? (
              <img
                className={styles.qrImg}
                src={qrSrc}
                alt="问题反馈微信二维码"
                onError={() => setImageError(true)}
              />
            ) : (
              <div className={styles.fallback}>
                <div>未找到微信二维码图片。</div>
                <div className={styles.fallbackHint}>请更新 public/my-qr.jpg，或设置 NEXT_PUBLIC_QR_CODE_URL。</div>
              </div>
            )}
            <div className={styles.hint}>微信扫码反馈问题或建议</div>
            <a className={styles.openLink} href={qrSrc} target="_blank" rel="noreferrer">新窗口打开</a>
          </div>
        </>,
        document.body,
      )}
    </>
  );
}

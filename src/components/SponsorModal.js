'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import {
  SPONSOR_DISCLOSURE,
  SPONSOR_PAYMENT_QR,
  SPONSOR_PRESETS,
  SPONSOR_PURPOSE,
  SPONSOR_THANKS,
  SPONSOR_MODES,
} from '../lib/sponsorPlans.mjs';
import styles from './Sponsor.module.css';

const PROVIDERS = [
  {
    id: 'wechat',
    label: '微信支付',
    scanLabel: '微信扫码赞助',
    scanHint: '打开微信扫一扫，识别后按你的意愿输入金额；金额随意，量力而行。',
  },
  {
    id: 'alipay',
    label: '支付宝',
    scanLabel: '支付宝扫码赞助',
    scanHint: '打开支付宝扫一扫，识别后按你的意愿输入金额；金额随意，量力而行。',
  },
];

export default function SponsorModal({ open, onClose, mode = 'sponsor' }) {
  const [provider, setProvider] = useState('wechat');
  const [imageError, setImageError] = useState(false);
  const panelRef = useRef(null);
  const selectedProvider = PROVIDERS.find((item) => item.id === provider) || PROVIDERS[0];
  const qrSrc = SPONSOR_PAYMENT_QR[provider] || SPONSOR_PAYMENT_QR.wechat;
  const copy = SPONSOR_MODES[mode] || SPONSOR_MODES.sponsor;

  useEffect(() => {
    if (!open) return;
    setProvider('wechat');
    setImageError(false);
  }, [open]);

  // 锁定底层页面滚动：弹窗打开时，滚轮/触摸只作用于弹窗面板。
  useEffect(() => {
    if (!open || typeof document === 'undefined') return undefined;
    const html = document.documentElement;
    const body = document.body;
    const scrollY = window.scrollY || window.pageYOffset || 0;
    const previous = {
      htmlOverflow: html.style.overflow,
      bodyOverflow: body.style.overflow,
      bodyPosition: body.style.position,
      bodyTop: body.style.top,
      bodyLeft: body.style.left,
      bodyRight: body.style.right,
      bodyWidth: body.style.width,
      bodyPaddingRight: body.style.paddingRight,
    };
    const scrollbarWidth = window.innerWidth - html.clientWidth;
    html.style.overflow = 'hidden';
    body.style.overflow = 'hidden';
    body.style.position = 'fixed';
    body.style.top = `-${scrollY}px`;
    body.style.left = '0';
    body.style.right = '0';
    body.style.width = '100%';
    if (scrollbarWidth > 0) body.style.paddingRight = `${scrollbarWidth}px`;
    return () => {
      html.style.overflow = previous.htmlOverflow;
      body.style.overflow = previous.bodyOverflow;
      body.style.position = previous.bodyPosition;
      body.style.top = previous.bodyTop;
      body.style.left = previous.bodyLeft;
      body.style.right = previous.bodyRight;
      body.style.width = previous.bodyWidth;
      body.style.paddingRight = previous.bodyPaddingRight;
      window.scrollTo(0, scrollY);
    };
  }, [open]);

  useEffect(() => {
    if (!open) return undefined;
    const onKey = (event) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        onClose();
      }
    };
    window.addEventListener('keydown', onKey);
    const focusTimer = window.setTimeout(() => panelRef.current?.focus(), 30);
    return () => {
      window.removeEventListener('keydown', onKey);
      window.clearTimeout(focusTimer);
    };
  }, [open, onClose]);

  const chooseProvider = useCallback((nextProvider) => {
    setProvider(nextProvider);
    setImageError(false);
  }, []);

  if (!open) return null;

  return (
    <div
      className={styles.overlay}
      onClick={(event) => { if (event.target === event.currentTarget) onClose(); }}
      role="presentation"
    >
      <section
        className={styles.panel}
        role="dialog"
        aria-modal="true"
        aria-labelledby="sponsorTitle"
        tabIndex={-1}
        ref={panelRef}
      >
        <div className={styles.head}>
          <div>
            <h2 className={styles.title} id="sponsorTitle">{copy.title}</h2>
            <p className={styles.subtitle}>{copy.subtitle}</p>
          </div>
          <button type="button" className={styles.closeBtn} onClick={onClose} aria-label="关闭赞助弹窗">✕</button>
        </div>

        <div className={styles.supportGrid}>
          <div className={styles.copyColumn}>
            <p className={styles.purpose}>{SPONSOR_PURPOSE}</p>
            <p className={styles.thanks}>{SPONSOR_THANKS}</p>

            <div className={styles.field}>
              <span className={styles.fieldLabel}>选择支付方式</span>
              <div className={styles.providers} role="group" aria-label="赞助支付方式">
                {PROVIDERS.map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    className={`${styles.providerBtn}${provider === item.id ? ` ${styles.providerBtnActive}` : ''}`}
                    onClick={() => chooseProvider(item.id)}
                    aria-pressed={provider === item.id}
                  >
                    {item.label}
                  </button>
                ))}
              </div>
            </div>

            <p className={styles.amountHint}>
              参考金额：{SPONSOR_PRESETS.map((value) => `¥${value}`).join(' / ')}；扫码后在付款页手动输入。
            </p>
          </div>

          <div className={styles.qrCard}>
            {!imageError ? (
              <img
                className={styles.qrImage}
                src={qrSrc}
                alt={`${selectedProvider.label}收款码`}
                onError={() => setImageError(true)}
              />
            ) : (
              <div className={styles.qrFallback}>收款码暂时无法加载，请稍后重试。</div>
            )}
            <div className={styles.qrTitle}>{selectedProvider.scanLabel}</div>
            <p className={styles.qrHint}>{selectedProvider.scanHint}</p>
          </div>
        </div>

        <p className={styles.disclosure}>{SPONSOR_DISCLOSURE}</p>
      </section>
    </div>
  );
}

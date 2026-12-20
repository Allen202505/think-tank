'use client';

export default function ComplianceBanner({ t }) {
  return (
    <div className="compliance-banner" role="status" data-testid="compliance-banner">
      <span className="compliance-banner-mark" aria-hidden="true">合规</span>
      <div className="compliance-banner-copy">
        <strong>{t('complianceBannerTitle')}</strong>
        <span className="compliance-banner-desc-desktop">{t('complianceBannerDesc')}</span>
        <span className="compliance-banner-desc-mobile">{t('complianceBannerDescMobile')}</span>
      </div>
    </div>
  );
}

import { library } from '../research/source.mjs';
import { isComplianceModeEnabled } from '../lib/complianceMode';

export const dynamic = 'force-dynamic';

export default async function sitemap() {
  const baseUrl = process.env.NEXT_PUBLIC_SITE_URL || 'https://yieldglide.com';
  const now = new Date();

  if (isComplianceModeEnabled()) {
    return [
      {
        url: baseUrl,
        lastModified: now,
        changeFrequency: 'daily',
        priority: 1,
      },
    ];
  }

  const { list = [] } = await library();
  const reader = baseUrl + '/?tab=toolbox&tool=company-research';
  return [
    { url: reader, changeFrequency: 'daily', priority: 0.8 },
    ...list.map((d) => ({ url: reader + '&report=' + d.code + '-' + d.version, priority: 0.7 })),
    {
      url: baseUrl,
      lastModified: now,
      changeFrequency: 'daily',
      priority: 1,
    },
    {
      url: `${baseUrl}/breakfast`,
      lastModified: now,
      changeFrequency: 'daily',
      priority: 0.8,
    },
  ];
}

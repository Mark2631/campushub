import type { MetadataRoute } from 'next';

const siteUrl = 'https://campustrader.co.ke';

export default function robots(): MetadataRoute.Robots {
  return {
    rules: [{ userAgent: '*', allow: '/', disallow: ['/admin', '/auth/callback', '/review/'] }],
    sitemap: `${siteUrl}/sitemap.xml`,
  };
}

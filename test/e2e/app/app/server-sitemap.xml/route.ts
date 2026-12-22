import { sitemapResponse } from 'next-auto-sitemap/server'

export async function GET() {
  const products = [{ slug: 'rocket', image: '/rocket.png' }]
  return sitemapResponse(
    products.map((p) => ({ loc: `/products/${p.slug}`, images: [p.image] })),
    { siteUrl: 'https://example.com' },
  )
}

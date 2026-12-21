import type { SitemapEntry } from './types.js'

export function escapeXml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;')
}

export function buildUrlset(entries: SitemapEntry[]): string {
  const hasAlternates = entries.some((e) => e.alternateRefs?.length)
  const ns = [
    'xmlns="http://www.sitemaps.org/schemas/sitemap/0.9"',
    hasAlternates ? 'xmlns:xhtml="http://www.w3.org/1999/xhtml"' : '',
  ]
    .filter(Boolean)
    .join(' ')

  const body = entries
    .map((e) => {
      const parts = [`<loc>${escapeXml(e.loc)}</loc>`]
      if (e.lastmod) parts.push(`<lastmod>${escapeXml(e.lastmod)}</lastmod>`)
      if (e.changefreq) parts.push(`<changefreq>${e.changefreq}</changefreq>`)
      if (e.priority !== undefined) parts.push(`<priority>${e.priority.toFixed(1)}</priority>`)
      for (const alt of e.alternateRefs ?? []) {
        parts.push(
          `<xhtml:link rel="alternate" hreflang="${escapeXml(alt.hreflang)}" href="${escapeXml(alt.href)}"/>`,
        )
      }
      return `<url>${parts.join('')}</url>`
    })
    .join('\n')

  return `<?xml version="1.0" encoding="UTF-8"?>\n<urlset ${ns}>\n${body}\n</urlset>\n`
}

export function buildIndex(sitemapUrls: string[], lastmod?: string): string {
  const body = sitemapUrls
    .map(
      (loc) =>
        `<sitemap><loc>${escapeXml(loc)}</loc>${lastmod ? `<lastmod>${escapeXml(lastmod)}</lastmod>` : ''}</sitemap>`,
    )
    .join('\n')
  return `<?xml version="1.0" encoding="UTF-8"?>\n<sitemapindex xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${body}\n</sitemapindex>\n`
}

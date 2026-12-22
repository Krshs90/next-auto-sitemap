import type { SitemapEntry, SitemapImage } from './types.js'

export function escapeXml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;')
}

const tag = (name: string, value: string | number | undefined) =>
  value === undefined || value === '' ? '' : `<${name}>${escapeXml(String(value))}</${name}>`

/** Turns a path into an absolute URL. Absolute URLs are returned as they are. */
export type UrlResolver = (pathOrUrl: string) => string

const keep: UrlResolver = (u) => u

function imageXml(image: string | SitemapImage, url: UrlResolver): string {
  const img = typeof image === 'string' ? { loc: image } : image
  return `<image:image>${tag('image:loc', url(img.loc))}${tag('image:title', img.title)}${tag('image:caption', img.caption)}</image:image>`
}

function entryXml(e: SitemapEntry, url: UrlResolver): string {
  const parts = [tag('loc', url(e.loc))]
  if (e.lastmod) parts.push(tag('lastmod', e.lastmod))
  if (e.changefreq) parts.push(tag('changefreq', e.changefreq))
  if (e.priority !== undefined) parts.push(`<priority>${e.priority.toFixed(1)}</priority>`)
  for (const alt of e.alternateRefs ?? []) {
    parts.push(`<xhtml:link rel="alternate" hreflang="${escapeXml(alt.hreflang)}" href="${escapeXml(url(alt.href))}"/>`)
  }
  for (const image of e.images ?? []) parts.push(imageXml(image, url))
  for (const v of e.videos ?? []) {
    parts.push(
      '<video:video>' +
        tag('video:thumbnail_loc', url(v.thumbnailLoc)) +
        tag('video:title', v.title) +
        tag('video:description', v.description) +
        tag('video:content_loc', v.contentLoc && url(v.contentLoc)) +
        tag('video:player_loc', v.playerLoc && url(v.playerLoc)) +
        tag('video:duration', v.duration) +
        tag('video:expiration_date', v.expirationDate) +
        tag('video:rating', v.rating) +
        tag('video:view_count', v.viewCount) +
        tag('video:publication_date', v.publicationDate) +
        (v.familyFriendly === undefined ? '' : tag('video:family_friendly', v.familyFriendly ? 'yes' : 'no')) +
        (v.tags ?? []).map((t) => tag('video:tag', t)).join('') +
        '</video:video>',
    )
  }
  if (e.news) {
    parts.push(
      '<news:news><news:publication>' +
        tag('news:name', e.news.publicationName) +
        tag('news:language', e.news.publicationLanguage) +
        '</news:publication>' +
        tag('news:publication_date', e.news.date) +
        tag('news:title', e.news.title) +
        '</news:news>',
    )
  }
  return `<url>${parts.join('')}</url>`
}

/**
 * Builds a <urlset> sitemap. Only the XML namespaces the entries use are declared.
 * Pass `url` to turn paths into absolute URLs.
 */
export function buildUrlset(entries: SitemapEntry[], url: UrlResolver = keep): string {
  const ns = ['xmlns="http://www.sitemaps.org/schemas/sitemap/0.9"']
  if (entries.some((e) => e.news)) ns.push('xmlns:news="http://www.google.com/schemas/sitemap-news/0.9"')
  if (entries.some((e) => e.alternateRefs?.length)) ns.push('xmlns:xhtml="http://www.w3.org/1999/xhtml"')
  if (entries.some((e) => e.images?.length)) ns.push('xmlns:image="http://www.google.com/schemas/sitemap-image/1.1"')
  if (entries.some((e) => e.videos?.length)) ns.push('xmlns:video="http://www.google.com/schemas/sitemap-video/1.1"')

  const body = entries.map((e) => entryXml(e, url)).join('\n')
  return `<?xml version="1.0" encoding="UTF-8"?>\n<urlset ${ns.join(' ')}>\n${body}\n</urlset>\n`
}

export interface SitemapIndexItem {
  loc: string
  lastmod?: string
}

export function buildIndex(sitemaps: Array<string | SitemapIndexItem>, lastmod?: string, url: UrlResolver = keep): string {
  const body = sitemaps
    .map((s) => {
      const item = typeof s === 'string' ? { loc: s, lastmod } : { lastmod, ...s }
      return `<sitemap>${tag('loc', url(item.loc))}${item.lastmod ? tag('lastmod', item.lastmod) : ''}</sitemap>`
    })
    .join('\n')
  return `<?xml version="1.0" encoding="UTF-8"?>\n<sitemapindex xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${body}\n</sitemapindex>\n`
}

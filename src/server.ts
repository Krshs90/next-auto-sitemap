/**
 * Sitemaps built at request time, for pages the build can't know about (CMS posts, products, user pages).
 * Use them from an App Router route handler or a Pages Router API route. No Node.js APIs, so they also run
 * on the Edge runtime and in Middleware.
 *
 * @example
 * // app/server-sitemap.xml/route.ts
 * import { sitemapResponse } from 'next-auto-sitemap/server'
 *
 * export async function GET() {
 *   const posts = await getPosts()
 *   return sitemapResponse(posts.map((p) => ({ loc: `/blog/${p.slug}`, lastmod: p.updatedAt })))
 * }
 */
import type { SitemapEntry } from './types.js'
import { buildIndex, buildUrlset, type SitemapIndexItem, type UrlResolver } from './xml.js'

export type { SitemapEntry, SitemapImage, SitemapNews, SitemapVideo, AlternateRef, Changefreq } from './types.js'
export type { SitemapIndexItem } from './xml.js'

export interface ServerSitemapOptions {
  /**
   * Added in front of paths that start with `/`. Default: the SITE_URL environment variable.
   * Absolute URLs are left as they are.
   */
  siteUrl?: string
  /** Extra response headers, e.g. { 'Cache-Control': 's-maxage=3600' }. */
  headers?: Record<string, string>
}

function resolver(siteUrl?: string): UrlResolver {
  const env = (globalThis as { process?: { env?: Record<string, string | undefined> } }).process?.env
  const base = (siteUrl ?? env?.SITE_URL ?? '').trim().replace(/\/+$/, '')
  return (loc) => {
    if (/^https?:\/\//i.test(loc)) return loc
    if (!base) {
      throw new Error(
        `"${loc}" is a path, so next-auto-sitemap needs your site URL. Pass { siteUrl } or set the SITE_URL environment variable.`,
      )
    }
    return `${base}${loc.startsWith('/') ? loc : `/${loc}`}`
  }
}

function xmlResponse(body: string, headers?: Record<string, string>): Response {
  // application/xml, the same type hosts use for the static .xml files, so every sitemap of a site matches.
  const h = new Headers(headers)
  h.set('Content-Type', 'application/xml; charset=utf-8')
  return new Response(body, { status: 200, headers: h })
}

/** The sitemap XML for these entries, as a string. */
export function toSitemapXml(entries: SitemapEntry[], options: ServerSitemapOptions = {}): string {
  return buildUrlset(entries, resolver(options.siteUrl))
}

/** A sitemap index XML that points to other sitemaps, as a string. */
export function toSitemapIndexXml(
  sitemaps: Array<string | SitemapIndexItem>,
  options: ServerSitemapOptions = {},
): string {
  return buildIndex(sitemaps, undefined, resolver(options.siteUrl))
}

/** A Response with the sitemap XML for these entries. Return it from a route handler. */
export function sitemapResponse(entries: SitemapEntry[], options: ServerSitemapOptions = {}): Response {
  return xmlResponse(toSitemapXml(entries, options), options.headers)
}

/** A Response with a sitemap index that points to other sitemaps. Return it from a route handler. */
export function sitemapIndexResponse(
  sitemaps: Array<string | SitemapIndexItem>,
  options: ServerSitemapOptions = {},
): Response {
  return xmlResponse(toSitemapIndexXml(sitemaps, options), options.headers)
}

/**
 * Splits a long list into pages of `size` (default 50,000, the most one sitemap may hold).
 * Handy with a `[page]` route: serve `chunk(entries)[page]` and list every page in an index.
 */
export function chunk<T>(items: T[], size = 50000): T[][] {
  const out: T[][] = []
  for (let i = 0; i < items.length; i += size) out.push(items.slice(i, i + size))
  return out
}

import { existsSync, readFileSync } from 'node:fs'
import { basename, join, resolve } from 'node:path'
import { discoverRoutes } from './discover.js'
import type { ResolvedConfig } from './types.js'

export type CheckIssueKind =
  | 'status'
  | 'redirect'
  | 'noindex-meta'
  | 'noindex-header'
  | 'error'
  | 'sitemap-error'

export interface CheckIssue {
  url: string
  kind: CheckIssueKind
  detail: string
  status?: number
  location?: string
}

export interface CheckOptions {
  cwd?: string
  /** Path to a local sitemap file or an http(s) sitemap URL. */
  sitemap?: string
  /** Rewrite URLs matching siteUrl to this origin (for checking a local `next start`). */
  baseUrl?: string
  /** Max concurrent requests. Default 8. */
  concurrency?: number
  /** Per-request timeout in milliseconds. Default 10000. */
  timeoutMs?: number
  /** Custom fetch implementation (defaults to global fetch). */
  fetchImpl?: typeof fetch
  /** Config (used for outDir, sitemapBaseFileName, siteUrl, additionalSitemaps, sourceDir). */
  config?: Pick<ResolvedConfig, 'siteUrl' | 'outDir' | 'sitemapBaseFileName' | 'additionalSitemaps'> &
    Partial<Pick<ResolvedConfig, 'sourceDir'>>
}

export interface CheckResult {
  checked: number
  sitemaps: string[]
  issues: CheckIssue[]
}

const ENTITY_MAP: Record<string, string> = {
  amp: '&',
  lt: '<',
  gt: '>',
  quot: '"',
  apos: "'",
}

function unescapeXml(value: string): string {
  return value.replace(/&(#x[0-9a-f]+|#[0-9]+|amp|lt|gt|quot|apos);/gi, (match, entity: string) => {
    const lower = entity.toLowerCase()
    if (lower in ENTITY_MAP) return ENTITY_MAP[lower]
    if (lower.startsWith('#x')) return String.fromCodePoint(Number.parseInt(lower.slice(2), 16))
    if (lower.startsWith('#')) return String.fromCodePoint(Number.parseInt(lower.slice(1), 10))
    return match
  })
}

function extractBlockLocs(xml: string, blockTag: string): string[] {
  const blockRe = new RegExp(`<${blockTag}\\b[^>]*>([\\s\\S]*?)<\\/${blockTag}>`, 'gi')
  const locRe = /<loc\b[^>]*>([\s\S]*?)<\/loc>/i
  const locs: string[] = []
  let match: RegExpExecArray | null
  while ((match = blockRe.exec(xml)) !== null) {
    const locMatch = locRe.exec(match[1])
    if (locMatch) {
      const url = unescapeXml(locMatch[1].trim())
      if (url) locs.push(url)
    }
  }
  return locs
}

/** Extract sitemap URLs (if index) or page URLs (if urlset) from XML. */
export function extractSitemapLocs(xml: string): { isIndex: boolean; locs: string[] } {
  if (/<sitemapindex\b/i.test(xml)) {
    return { isIndex: true, locs: extractBlockLocs(xml, 'sitemap') }
  }
  return { isIndex: false, locs: extractBlockLocs(xml, 'url') }
}

function getAttr(tag: string, name: string): string | undefined {
  const re = new RegExp(`\\b${name}\\s*=\\s*(?:"([^"]*)"|'([^']*)'|([^\\s"'=<>` + '`]+))', 'i')
  const match = re.exec(tag)
  if (!match) return undefined
  return unescapeXml(match[1] ?? match[2] ?? match[3] ?? '')
}

/** Returns true when HTML contains a robots/googlebot meta tag with `noindex`. */
export function hasNoindexMeta(html: string): boolean {
  const metaRe = /<meta\b[^>]*>/gi
  let match: RegExpExecArray | null
  while ((match = metaRe.exec(html)) !== null) {
    const tag = match[0]
    const name = getAttr(tag, 'name')?.trim().toLowerCase()
    if (name !== 'robots' && name !== 'googlebot') continue
    const content = getAttr(tag, 'content') ?? ''
    if (/\bnoindex\b/i.test(content)) return true
  }
  return false
}

/** Returns true when an X-Robots-Tag header contains `noindex`. */
export function hasNoindexHeader(headerValue: string | null): boolean {
  return headerValue !== null && /\bnoindex\b/i.test(headerValue)
}

function isHttpUrl(value: string): boolean {
  return /^https?:\/\//i.test(value)
}

function normalizeBaseUrl(baseUrl?: string): string | undefined {
  if (!baseUrl) return undefined
  const trimmed = baseUrl.trim().replace(/\/+$/, '')
  if (!isHttpUrl(trimmed)) {
    throw new Error(`baseUrl must start with http:// or https:// (got "${baseUrl}").`)
  }
  return trimmed
}

function rewriteOrigin(url: string, siteUrl: string | undefined, baseUrl: string | undefined): string {
  if (!baseUrl) return url
  if (!isHttpUrl(url)) return `${baseUrl}${url.startsWith('/') ? url : `/${url}`}`
  if (!siteUrl) return url
  try {
    const target = new URL(url)
    const site = new URL(siteUrl)
    if (target.origin === site.origin) {
      const base = new URL(baseUrl)
      return `${base.origin}${target.pathname}${target.search}${target.hash}`
    }
  } catch {
    return url
  }
  return url
}

async function runPool<T>(items: T[], concurrency: number, worker: (item: T) => Promise<void>): Promise<void> {
  let index = 0
  const workers = Array.from({ length: Math.min(concurrency, items.length) }, async () => {
    while (index < items.length) {
      const current = items[index++]
      await worker(current)
    }
  })
  await Promise.all(workers)
}

function resolveBasePath(cwd: string, sourceDir?: string): string {
  if (!sourceDir) return ''
  try {
    const raw = discoverRoutes(resolve(cwd, sourceDir)).basePath
    if (!raw || raw === '/') return ''
    const withLeading = raw.startsWith('/') ? raw : `/${raw}`
    return withLeading.replace(/\/+$/, '')
  } catch {
    return ''
  }
}

export async function checkSitemap(options: CheckOptions = {}): Promise<CheckResult> {
  const cwd = options.cwd ?? process.cwd()
  const config = options.config
  const baseUrl = normalizeBaseUrl(options.baseUrl)
  const concurrency = options.concurrency ?? 8
  const timeoutMs = options.timeoutMs ?? 10000
  const fetchFn = options.fetchImpl ?? fetch

  if (!Number.isInteger(concurrency) || concurrency < 1) {
    throw new Error(`concurrency must be a positive integer (got ${concurrency}).`)
  }

  const outDir = config ? resolve(cwd, config.outDir) : resolve(cwd, 'public')
  const baseName = config?.sitemapBaseFileName ?? 'sitemap'
  const basePath = config ? resolveBasePath(cwd, config.sourceDir) : ''
  const entrySitemap = options.sitemap
    ? isHttpUrl(options.sitemap)
      ? options.sitemap
      : resolve(cwd, options.sitemap)
    : join(outDir, `${baseName}.xml`)

  const queue: string[] = [entrySitemap]
  const fallbackAdditionalSitemaps: string[] = []
  for (const extra of config?.additionalSitemaps ?? []) {
    const normalizedPath = extra.startsWith('/') ? extra : `/${extra}`
    if (isHttpUrl(extra)) {
      fallbackAdditionalSitemaps.push(extra)
    } else if (config?.siteUrl) {
      fallbackAdditionalSitemaps.push(`${config.siteUrl}${basePath}${normalizedPath}`)
    } else if (baseUrl) {
      fallbackAdditionalSitemaps.push(`${baseUrl}${basePath}${normalizedPath}`)
    }
  }

  const seenSitemaps = new Set<string>()
  const pageUrls = new Set<string>()
  const issues: CheckIssue[] = []
  const visitedSitemaps: string[] = []

  const readSitemapXml = async (source: string): Promise<string | null> => {
    if (!isHttpUrl(source)) {
      if (!existsSync(source)) {
        issues.push({ url: source, kind: 'sitemap-error', detail: 'Sitemap file not found' })
        return null
      }
      return readFileSync(source, 'utf8')
    }

    // If a child sitemap generated into outDir exists on disk, read it directly
    // so checking a local file before starting a server (or with --base-url) works cleanly.
    if (config?.siteUrl) {
      try {
        const parsed = new URL(source)
        const site = new URL(config.siteUrl)
        if (parsed.origin === site.origin) {
          const candidate = join(outDir, basename(parsed.pathname))
          if (existsSync(candidate) && parsed.pathname === `${basePath}/${basename(parsed.pathname)}`) {
            return readFileSync(candidate, 'utf8')
          }
        }
      } catch {
        // Fall through to network fetch.
      }
    }

    const requestUrl = rewriteOrigin(source, config?.siteUrl, baseUrl)
    try {
      const response = await fetchFn(requestUrl, {
        redirect: 'manual',
        signal: AbortSignal.timeout(timeoutMs),
      })
      if (response.status !== 200) {
        await response.body?.cancel()
        issues.push({
          url: source,
          kind: 'sitemap-error',
          status: response.status,
          detail: `Sitemap returned HTTP ${response.status}`,
        })
        return null
      }
      return await response.text()
    } catch (error) {
      issues.push({
        url: source,
        kind: 'sitemap-error',
        detail: error instanceof Error ? error.message : String(error),
      })
      return null
    }
  }

  let processedEntry = false
  while (queue.length > 0) {
    const current = queue.shift()!
    if (seenSitemaps.has(current)) continue
    seenSitemaps.add(current)
    visitedSitemaps.push(current)

    const xml = await readSitemapXml(current)
    if (xml !== null) {
      const { isIndex, locs } = extractSitemapLocs(xml)
      if (isIndex) {
        for (const loc of locs) {
          if (!seenSitemaps.has(loc)) queue.push(loc)
        }
      } else {
        for (const loc of locs) pageUrls.add(loc)
      }
    }
    if (!processedEntry) {
      processedEntry = true
      for (const extra of fallbackAdditionalSitemaps) {
        if (!seenSitemaps.has(extra) && !queue.includes(extra)) queue.push(extra)
      }
    }
  }

  const urls = [...pageUrls]
  await runPool(urls, concurrency, async (url) => {
    const requestUrl = rewriteOrigin(url, config?.siteUrl, baseUrl)
    try {
      const response = await fetchFn(requestUrl, {
        redirect: 'manual',
        signal: AbortSignal.timeout(timeoutMs),
      })

      if (response.status >= 300 && response.status < 400) {
        const location = response.headers.get('location') ?? undefined
        await response.body?.cancel()
        issues.push({
          url,
          kind: 'redirect',
          status: response.status,
          location,
          detail: location ? `HTTP ${response.status} redirect to ${location}` : `HTTP ${response.status} redirect`,
        })
        return
      }

      if (response.status !== 200) {
        await response.body?.cancel()
        issues.push({
          url,
          kind: 'status',
          status: response.status,
          detail: `HTTP ${response.status}`,
        })
        return
      }

      const robotsHeader = response.headers.get('x-robots-tag')
      if (hasNoindexHeader(robotsHeader)) {
        issues.push({
          url,
          kind: 'noindex-header',
          status: 200,
          detail: `X-Robots-Tag: ${robotsHeader}`,
        })
      }

      const contentType = response.headers.get('content-type') ?? ''
      if (!contentType || /html/i.test(contentType)) {
        const html = await response.text()
        if (hasNoindexMeta(html)) {
          issues.push({
            url,
            kind: 'noindex-meta',
            status: 200,
            detail: 'Contains <meta name="robots" content="noindex">',
          })
        }
      } else {
        await response.body?.cancel()
      }
    } catch (error) {
      issues.push({
        url,
        kind: 'error',
        detail: error instanceof Error ? error.message : String(error),
      })
    }
  })

  return { checked: urls.length, sitemaps: visitedSitemaps, issues }
}

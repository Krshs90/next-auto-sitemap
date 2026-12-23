import { execFile } from 'node:child_process'
import { createServer, type IncomingMessage, type ServerResponse } from 'node:http'
import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { promisify } from 'node:util'
import { afterEach, beforeAll, describe, expect, it } from 'vitest'
import { checkSitemap, extractSitemapLocs, hasNoindexHeader, hasNoindexMeta } from '../src/check.js'
import { resolveConfig } from '../src/config.js'
import { buildIndex, buildUrlset } from '../src/xml.js'

const servers: ReturnType<typeof createServer>[] = []

async function startServer(handler: (req: IncomingMessage, res: ServerResponse) => void) {
  const server = createServer(handler)
  servers.push(server)
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve))
  const address = server.address()
  if (!address || typeof address === 'string') throw new Error('Expected TCP address')
  return `http://127.0.0.1:${address.port}`
}

afterEach(async () => {
  await Promise.all(
    servers.splice(0).map((s) => new Promise<void>((resolve) => s.close(() => resolve()))),
  )
})

describe('check helpers', () => {
  it('extracts page URLs from urlset without mistaking image/video locs for pages', () => {
    const xml = buildUrlset([
      {
        loc: 'https://example.com/a?x=1&y=2',
        images: ['https://cdn.example.com/img.png'],
        videos: [
          {
            title: 'Demo',
            description: 'Desc',
            thumbnailLoc: 'https://cdn.example.com/thumb.jpg',
            contentLoc: 'https://cdn.example.com/video.mp4',
          },
        ],
      },
    ])
    expect(extractSitemapLocs(xml)).toEqual({ isIndex: false, locs: ['https://example.com/a?x=1&y=2'] })
  })

  it('detects noindex in meta tags and X-Robots-Tag headers without false positives', () => {
    expect(hasNoindexMeta('<meta name="robots" content="noindex, follow">')).toBe(true)
    expect(hasNoindexMeta("<meta content='NOINDEX' name='googlebot' />")).toBe(true)
    expect(hasNoindexMeta('<meta name="robots" content="index, follow">')).toBe(false)
    expect(hasNoindexMeta('<meta name="description" content="not noindex">')).toBe(false)

    expect(hasNoindexHeader('noindex')).toBe(true)
    expect(hasNoindexHeader('googlebot: noindex, nofollow')).toBe(true)
    expect(hasNoindexHeader('index, follow')).toBe(false)
    expect(hasNoindexHeader(null)).toBe(false)
  })
})

describe('checkSitemap', () => {
  it('reports non-200, redirects, meta noindex, header noindex, and follows sitemap index + additionalSitemaps', async () => {
    let inFlight = 0
    let maxInFlight = 0
    let baseUrl = ''

    baseUrl = await startServer((req, res) => {
      const path = (req.url ?? '/').split('?')[0]
      if (path === '/sitemap-extra.xml') {
        res.writeHead(200, { 'Content-Type': 'application/xml' })
        res.end(buildUrlset([`${baseUrl}/extra-ok`, `${baseUrl}/extra-404`].map((loc) => ({ loc }))))
        return
      }

      inFlight++
      maxInFlight = Math.max(maxInFlight, inFlight)
      setTimeout(() => {
        inFlight--
        if (path === '/ok' || path === '/extra-ok') {
          res.writeHead(200, { 'Content-Type': 'text/html' })
          res.end('<html><head><meta name="robots" content="index, follow"></head><body>ok</body></html>')
        } else if (path === '/missing' || path === '/extra-404') {
          res.writeHead(404, { 'Content-Type': 'text/html' })
          res.end('not found')
        } else if (path === '/redirect') {
          res.writeHead(302, { Location: `${baseUrl}/ok` })
          res.end()
        } else if (path === '/meta-noindex') {
          res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' })
          res.end('<html><head><meta name="robots" content="noindex, nofollow"></head></html>')
        } else if (path === '/header-noindex') {
          res.writeHead(200, { 'Content-Type': 'text/plain', 'X-Robots-Tag': 'noindex' })
          res.end('ok')
        } else {
          res.writeHead(500)
          res.end('boom')
        }
      }, 15)
    })

    const cwd = mkdtempSync(join(tmpdir(), 'nas-check-'))
    const pub = join(cwd, 'public')
    mkdirSync(pub, { recursive: true })
    writeFileSync(
      join(pub, 'sitemap-0.xml'),
      buildUrlset(
        ['/ok', '/missing', '/redirect', '/meta-noindex', '/header-noindex'].map((p) => ({
          loc: `https://prod.example${p}`,
        })),
      ),
    )
    writeFileSync(
      join(pub, 'sitemap.xml'),
      buildIndex(['https://prod.example/sitemap-0.xml']),
    )

    const config = resolveConfig({
      siteUrl: 'https://prod.example',
      additionalSitemaps: ['/sitemap-extra.xml'],
    })

    const result = await checkSitemap({ cwd, config, baseUrl, concurrency: 2 })
    expect(result.checked).toBe(7)
    expect(maxInFlight).toBeLessThanOrEqual(2)
    expect(result.issues.map((i) => ({ url: i.url, kind: i.kind, status: i.status }))).toEqual(
      expect.arrayContaining([
        { url: 'https://prod.example/missing', kind: 'status', status: 404 },
        { url: 'https://prod.example/redirect', kind: 'redirect', status: 302 },
        { url: 'https://prod.example/meta-noindex', kind: 'noindex-meta', status: 200 },
        { url: 'https://prod.example/header-noindex', kind: 'noindex-header', status: 200 },
        { url: `${baseUrl}/extra-404`, kind: 'status', status: 404 },
      ]),
    )
    expect(result.issues).toHaveLength(5)
  })

  it('passes cleanly when every URL returns 200 without redirect or noindex', async () => {
    const baseUrl = await startServer((req, res) => {
      if (req.url === '/sitemap.xml') {
        res.writeHead(200, { 'Content-Type': 'application/xml' })
        res.end(buildUrlset([{ loc: `${baseUrl}/` }, { loc: `${baseUrl}/about` }]))
        return
      }
      res.writeHead(200, { 'Content-Type': 'text/html' })
      res.end('<html><head><title>OK</title></head><body>hi</body></html>')
    })

    const result = await checkSitemap({ sitemap: `${baseUrl}/sitemap.xml` })
    expect(result.checked).toBe(2)
    expect(result.issues).toEqual([])
  })

  it('reports a sitemap-error when an additional sitemap fails to load', async () => {
    const baseUrl = await startServer((_req, res) => {
      res.writeHead(404)
      res.end()
    })
    const cwd = mkdtempSync(join(tmpdir(), 'nas-check-err-'))
    mkdirSync(join(cwd, 'public'), { recursive: true })
    writeFileSync(join(cwd, 'public/sitemap.xml'), buildUrlset([]))
    const config = resolveConfig({
      siteUrl: baseUrl,
      additionalSitemaps: ['/missing-sitemap.xml'],
    })
    const result = await checkSitemap({ cwd, config })
    expect(result.issues).toHaveLength(1)
    expect(result.issues[0].kind).toBe('sitemap-error')
  })

  it('uses basePath from the Next.js build for local child sitemaps and additionalSitemaps without duplicates', async () => {
    const requested: string[] = []
    const baseUrl = await startServer((req, res) => {
      const path = (req.url ?? '/').split('?')[0]
      requested.push(path)
      if (path === '/docs/server-sitemap.xml') {
        res.writeHead(200, { 'Content-Type': 'application/xml' })
        res.end(buildUrlset([{ loc: 'https://prod.example/docs/dynamic' }]))
        return
      }
      if (path === '/docs/' || path === '/docs/dynamic') {
        res.writeHead(200, { 'Content-Type': 'text/html' })
        res.end('<html><body>ok</body></html>')
        return
      }
      res.writeHead(404)
      res.end('not found')
    })

    const cwd = mkdtempSync(join(tmpdir(), 'nas-check-basepath-'))
    const nextDir = join(cwd, '.next')
    const pub = join(cwd, 'public')
    mkdirSync(join(nextDir, 'server'), { recursive: true })
    mkdirSync(pub, { recursive: true })
    writeFileSync(join(nextDir, 'prerender-manifest.json'), JSON.stringify({ routes: {} }))
    writeFileSync(join(nextDir, 'routes-manifest.json'), JSON.stringify({ basePath: '/docs', staticRoutes: [] }))
    writeFileSync(join(nextDir, 'app-path-routes-manifest.json'), JSON.stringify({}))
    writeFileSync(join(nextDir, 'server', 'pages-manifest.json'), JSON.stringify({}))

    writeFileSync(
      join(pub, 'sitemap-0.xml'),
      buildUrlset([{ loc: 'https://prod.example/docs/' }]),
    )
    writeFileSync(
      join(pub, 'sitemap.xml'),
      buildIndex([
        'https://prod.example/docs/sitemap-0.xml',
        'https://prod.example/docs/server-sitemap.xml',
      ]),
    )

    const config = resolveConfig({
      siteUrl: 'https://prod.example',
      additionalSitemaps: ['/server-sitemap.xml'],
    })

    const result = await checkSitemap({ cwd, config, baseUrl })
    expect(result.issues).toEqual([])
    expect(result.checked).toBe(2)
    expect(result.sitemaps).toEqual([
      join(pub, 'sitemap.xml'),
      'https://prod.example/docs/sitemap-0.xml',
      'https://prod.example/docs/server-sitemap.xml',
    ])
    expect(requested.filter((p) => p.includes('sitemap'))).toEqual(['/docs/server-sitemap.xml'])
  })

  beforeAll(async () => {
    const execFileAsync = promisify(execFile)
    const tscBin = resolve(process.cwd(), 'node_modules/typescript/bin/tsc')
    await execFileAsync(process.execPath, [tscBin, '-p', 'tsconfig.build.json'], {
      cwd: process.cwd(),
      encoding: 'utf8',
    })
  }, 30_000)

  it('CLI check exits with code 1 when a sitemap contains a 404 URL', async () => {
    const baseUrl = await startServer((req, res) => {
      if (req.url === '/ok') {
        res.writeHead(200, { 'Content-Type': 'text/html' })
        res.end('<html><body>ok</body></html>')
        return
      }
      res.writeHead(404, { 'Content-Type': 'text/html' })
      res.end('not found')
    })

    const cwd = mkdtempSync(join(tmpdir(), 'nas-check-cli-'))
    const sitemapPath = join(cwd, 'sitemap.xml')
    writeFileSync(sitemapPath, buildUrlset([{ loc: `${baseUrl}/ok` }, { loc: `${baseUrl}/missing` }]))

    const cliPath = resolve(process.cwd(), 'dist/cli.js')
    const execFileAsync = promisify(execFile)
    let exitCode = 0
    let stderr = ''
    try {
      await execFileAsync(process.execPath, [cliPath, 'check', '--sitemap', sitemapPath], {
        cwd,
        encoding: 'utf8',
      })
    } catch (error) {
      const err = error as { code?: number; stderr?: string }
      exitCode = err.code ?? 0
      stderr = err.stderr ?? ''
    }
    expect(exitCode).toBe(1)
    expect(stderr).toContain('/missing')
    expect(stderr).toContain('HTTP 404')
  })
})

import { existsSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { CONFIG_FILES } from './config.js'

export interface InitResult {
  changes: string[]
  notes: string[]
}

const CONFIG_TEMPLATE = `import { defineConfig } from 'next-auto-sitemap'

export default defineConfig({
  siteUrl: process.env.SITE_URL || 'https://example.com',
  generateRobotsTxt: true,
  // exclude: ['/admin/*'],
  // additionalPaths: async () => ['/users/1', '/users/2'],
  // additionalSitemaps: ['/server-sitemap.xml'],
  // llmsTxt: true,
})
`

/**
 * Sets up next-auto-sitemap in a project: adds the postbuild script (replacing next-sitemap if it's there)
 * and creates a config file when there is none. Safe to run twice.
 */
export function init(cwd: string, siteUrl?: string): InitResult {
  const changes: string[] = []
  const notes: string[] = []
  const pkgFile = join(cwd, 'package.json')
  if (!existsSync(pkgFile)) throw new Error('No package.json here. Run this in your Next.js project folder.')

  const raw = readFileSync(pkgFile, 'utf8')
  const indent = raw.match(/^[ \t]+(?=")/m)?.[0] ?? '  '
  const pkg = JSON.parse(raw) as {
    scripts?: Record<string, string>
    dependencies?: Record<string, string>
    devDependencies?: Record<string, string>
  }
  pkg.scripts ??= {}

  const usesNextSitemap = (s: string) => /(^|[\s;&|(])next-sitemap(?=$|[\s;&|)])/.test(s)
  let replaced = false
  for (const [name, script] of Object.entries(pkg.scripts)) {
    if (usesNextSitemap(script)) {
      pkg.scripts[name] = script.replace(/(^|[\s;&|(])next-sitemap(?=$|[\s;&|)])/g, '$1next-auto-sitemap')
      changes.push(`Replaced next-sitemap with next-auto-sitemap in the "${name}" script`)
      replaced = true
    }
  }

  const alreadyRuns = Object.values(pkg.scripts).some((s) => /(^|[\s;&|(])next-auto-sitemap(?=$|[\s;&|)])/.test(s))
  if (!alreadyRuns) {
    const post = pkg.scripts.postbuild
    pkg.scripts.postbuild = post ? `${post} && next-auto-sitemap` : 'next-auto-sitemap'
    changes.push(`Added next-auto-sitemap to the "postbuild" script`)
  } else if (!replaced) {
    notes.push('next-auto-sitemap already runs from your scripts.')
  }

  if (pkg.dependencies?.['next-sitemap'] || pkg.devDependencies?.['next-sitemap']) {
    notes.push('You can remove the old package now: npm rm next-sitemap')
  }

  if (changes.length) writeFileSync(pkgFile, JSON.stringify(pkg, null, indent) + (raw.endsWith('\n') ? '\n' : ''))

  const existing = CONFIG_FILES.find((f) => existsSync(join(cwd, f)))
  if (existing) {
    notes.push(`Using your existing ${existing}.`)
  } else {
    // TypeScript projects get a typed config; it loads on any supported Node.js version.
    const file = existsSync(join(cwd, 'tsconfig.json')) ? 'next-auto-sitemap.config.ts' : 'next-auto-sitemap.config.mjs'
    const body = siteUrl
      ? CONFIG_TEMPLATE.replace("process.env.SITE_URL || 'https://example.com'", `process.env.SITE_URL || ${JSON.stringify(siteUrl)}`)
      : CONFIG_TEMPLATE
    writeFileSync(join(cwd, file), body)
    changes.push(`Created ${file}${siteUrl ? '' : ' (set siteUrl to your domain)'}`)
  }

  return { changes, notes }
}

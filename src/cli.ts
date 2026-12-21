#!/usr/bin/env node
import { relative } from 'node:path'
import { parseArgs } from 'node:util'
import { findConfigFile, loadConfigFile, resolveConfig } from './config.js'
import { generateSitemap } from './generate.js'
import type { SitemapConfig } from './types.js'

const HELP = `next-auto-sitemap: sitemap.xml and robots.txt from your Next.js build

Usage
  next-auto-sitemap [options]      run after \`next build\`

Options
  -c, --config <file>   config file (default: next-auto-sitemap.config.js or next-sitemap.config.js)
  --site-url <url>      site URL, overrides the config and SITE_URL
  --dry-run             print the URLs, write nothing
  -q, --quiet           only print warnings and errors
  -h, --help            show this help
`

async function main() {
  const { values } = parseArgs({
    options: {
      config: { type: 'string', short: 'c' },
      'site-url': { type: 'string' },
      'dry-run': { type: 'boolean', default: false },
      quiet: { type: 'boolean', short: 'q', default: false },
      help: { type: 'boolean', short: 'h', default: false },
    },
  })
  if (values.help) {
    process.stdout.write(HELP)
    return
  }

  const cwd = process.cwd()
  const file = findConfigFile(cwd, values.config)
  const userConfig: SitemapConfig = file ? await loadConfigFile(file) : {}
  if (values['site-url']) userConfig.siteUrl = values['site-url']
  const config = resolveConfig(userConfig)

  const result = await generateSitemap(config, { cwd, dryRun: values['dry-run'] })

  for (const warning of result.warnings) console.warn(`⚠ ${warning}`)

  if (values['dry-run']) {
    for (const entry of result.entries) console.log(entry.loc)
    console.log(`\n${result.entries.length} URLs (dry run, nothing written)`)
    return
  }
  if (!values.quiet) {
    const where = result.outDirs.map((d) => relative(cwd, d) || '.').join(', ')
    console.log(
      `✓ ${result.entries.length} URLs → ${Object.keys(result.files).join(', ')} in ${where}`,
    )
  }
}

main().catch((error: unknown) => {
  console.error(`✗ ${error instanceof Error ? error.message : String(error)}`)
  process.exit(1)
})

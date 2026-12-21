import { existsSync } from 'node:fs'
import { resolve } from 'node:path'
import { pathToFileURL } from 'node:url'
import type { ResolvedConfig, SitemapConfig } from './types.js'

export const CONFIG_FILES = [
  'next-auto-sitemap.config.js',
  'next-auto-sitemap.config.mjs',
  'next-auto-sitemap.config.cjs',
  // next-sitemap configs work as they are
  'next-sitemap.config.js',
  'next-sitemap.config.mjs',
  'next-sitemap.config.cjs',
]

export function findConfigFile(cwd: string, explicit?: string): string | undefined {
  if (explicit) {
    const file = resolve(cwd, explicit)
    if (!existsSync(file)) throw new Error(`Config file not found: ${explicit}`)
    return file
  }
  return CONFIG_FILES.map((f) => resolve(cwd, f)).find((f) => existsSync(f))
}

export async function loadConfigFile(file: string): Promise<SitemapConfig> {
  const mod = await import(pathToFileURL(file).href)
  const config = mod.default ?? mod
  return (typeof config === 'function' ? await config() : config) as SitemapConfig
}

export function resolveConfig(config: SitemapConfig, env: NodeJS.ProcessEnv = process.env): ResolvedConfig {
  const siteUrl = (config.siteUrl ?? env.SITE_URL ?? '').trim().replace(/\/+$/, '')
  if (!siteUrl) {
    throw new Error('siteUrl is missing. Set it in your config file or the SITE_URL environment variable.')
  }
  if (!/^https?:\/\//.test(siteUrl)) {
    throw new Error(`siteUrl must start with http:// or https:// (got "${siteUrl}").`)
  }
  return {
    siteUrl,
    changefreq: config.changefreq ?? 'daily',
    priority: config.priority ?? 0.7,
    autoLastmod: config.autoLastmod ?? true,
    sitemapSize: Math.min(config.sitemapSize ?? 5000, 50000),
    generateIndexSitemap: config.generateIndexSitemap ?? true,
    sitemapBaseFileName: config.sitemapBaseFileName ?? 'sitemap',
    generateRobotsTxt: config.generateRobotsTxt ?? false,
    robotsTxtOptions: config.robotsTxtOptions ?? {},
    exclude: config.exclude ?? [],
    outDir: config.outDir ?? 'public',
    sourceDir: config.sourceDir ?? '.next',
    trailingSlash: config.trailingSlash,
    alternateRefs: config.alternateRefs ?? [],
    transform: config.transform,
    additionalPaths: config.additionalPaths,
    autoOutDirs: config.autoOutDirs ?? true,
  }
}

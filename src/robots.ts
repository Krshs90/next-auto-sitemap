import type { ResolvedConfig, RobotsPolicy } from './types.js'

const toArray = (v?: string | string[]): string[] => (v === undefined ? [] : Array.isArray(v) ? v : [v])

export async function buildRobotsTxt(config: ResolvedConfig, sitemapUrls: string[]): Promise<string> {
  const policies: RobotsPolicy[] = config.robotsTxtOptions.policies?.length
    ? config.robotsTxtOptions.policies
    : [{ userAgent: '*', allow: '/' }]

  const lines: string[] = []
  for (const policy of policies) {
    lines.push(`User-agent: ${policy.userAgent}`)
    for (const allow of toArray(policy.allow)) lines.push(`Allow: ${allow}`)
    for (const disallow of toArray(policy.disallow)) lines.push(`Disallow: ${disallow}`)
    if (policy.crawlDelay !== undefined) lines.push(`Crawl-delay: ${policy.crawlDelay}`)
    lines.push('')
  }

  const sitemaps = [...sitemapUrls, ...(config.robotsTxtOptions.additionalSitemaps ?? [])]
  for (const url of new Set(sitemaps)) lines.push(`Sitemap: ${url}`)

  let text = lines.join('\n').trimEnd() + '\n'
  if (config.robotsTxtOptions.transformRobotsTxt) {
    text = await config.robotsTxtOptions.transformRobotsTxt(config, text)
  }
  return text
}

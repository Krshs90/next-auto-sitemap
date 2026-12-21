export type Changefreq =
  | 'always'
  | 'hourly'
  | 'daily'
  | 'weekly'
  | 'monthly'
  | 'yearly'
  | 'never'

export interface AlternateRef {
  href: string
  hreflang: string
}

export interface SitemapEntry {
  /** Absolute URL, or a path that starts with `/` (siteUrl is added for you). */
  loc: string
  lastmod?: string
  changefreq?: Changefreq
  priority?: number
  alternateRefs?: AlternateRef[]
}

export interface RobotsPolicy {
  userAgent: string
  allow?: string | string[]
  disallow?: string | string[]
  crawlDelay?: number
}

export interface RobotsTxtOptions {
  policies?: RobotsPolicy[]
  /** Extra sitemap URLs to list in robots.txt. */
  additionalSitemaps?: string[]
  /** Also list every sitemap-N.xml file, not only the index. Default false. */
  includeNonIndexSitemaps?: boolean
  /** Text appended at the end of robots.txt. */
  transformRobotsTxt?: (config: ResolvedConfig, robotsTxt: string) => string | Promise<string>
}

export interface SitemapConfig {
  /** Public URL of the site, e.g. https://example.com. Falls back to the SITE_URL env var. */
  siteUrl?: string
  /** Default changefreq for every URL. Default 'daily'. */
  changefreq?: Changefreq
  /** Default priority for every URL. Default 0.7. */
  priority?: number
  /** Set lastmod to the build time. Default true. */
  autoLastmod?: boolean
  /** Max URLs per sitemap file before splitting. Default 5000 (the protocol allows 50000). */
  sitemapSize?: number
  /** Write sitemap.xml as an index that points to sitemap-0.xml, sitemap-1.xml... Default true. */
  generateIndexSitemap?: boolean
  /** Base name of the sitemap files. Default 'sitemap'. */
  sitemapBaseFileName?: string
  /** Write robots.txt. Default false. */
  generateRobotsTxt?: boolean
  robotsTxtOptions?: RobotsTxtOptions
  /** Paths to leave out. `*` matches anything, e.g. '/admin/*'. Functions get the path. */
  exclude?: Array<string | ((path: string) => boolean)>
  /** Where to write the files. Default 'public'. More folders are added automatically (see docs). */
  outDir?: string
  /** Next.js build folder. Default '.next' (or distDir from your Next config). */
  sourceDir?: string
  /** Add a trailing slash to every URL. Default: the trailingSlash from your Next config. */
  trailingSlash?: boolean
  /** hreflang alternates added to every URL. `href` is prefixed to the path. */
  alternateRefs?: AlternateRef[]
  /** Change or drop (return null) any entry. */
  transform?: (
    config: ResolvedConfig,
    path: string,
  ) => SitemapEntry | null | undefined | Promise<SitemapEntry | null | undefined>
  /** Paths the build cannot know about, e.g. dynamic pages with no generateStaticParams. */
  additionalPaths?: (
    config: ResolvedConfig,
  ) => Array<SitemapEntry | string> | Promise<Array<SitemapEntry | string>>
  /** Also write into the deploy output folders that are found (Vercel, static export). Default true. */
  autoOutDirs?: boolean
}

export interface ResolvedConfig extends Required<
  Pick<
    SitemapConfig,
    | 'changefreq'
    | 'priority'
    | 'autoLastmod'
    | 'sitemapSize'
    | 'generateIndexSitemap'
    | 'sitemapBaseFileName'
    | 'generateRobotsTxt'
    | 'outDir'
    | 'sourceDir'
    | 'autoOutDirs'
  >
> {
  siteUrl: string
  robotsTxtOptions: RobotsTxtOptions
  exclude: Array<string | ((path: string) => boolean)>
  trailingSlash: boolean | undefined
  alternateRefs: AlternateRef[]
  transform?: SitemapConfig['transform']
  additionalPaths?: SitemapConfig['additionalPaths']
}

/** Typed helper for your config file. */
export function defineConfig(config: SitemapConfig): SitemapConfig {
  return config
}

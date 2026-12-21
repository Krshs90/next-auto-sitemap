# next-auto-sitemap

Sitemap and `robots.txt` for Next.js 15 and 16, generated from your build output.

It finds every page on its own: App Router and Pages Router, route groups, pages from `generateStaticParams` / `getStaticPaths`, i18n locales and `basePath`. It reads your existing `next-sitemap.config.js` as it is, so switching takes one line.

```bash
npm i -D next-auto-sitemap
```

```jsonc
// package.json
{
  "scripts": {
    "build": "next build",
    "postbuild": "next-auto-sitemap"
  }
}
```

That's it. After `npm run build` you get `public/sitemap.xml`, `public/sitemap-0.xml` and, if you want it, `public/robots.txt`.

## Why another sitemap package?

[`next-sitemap`](https://github.com/iamvishnusankar/next-sitemap) is used by a huge number of projects, but it hasn't had a release since September 2023, and newer Next.js versions have moved on:

- On Next.js 16 with Vercel, sitemaps written to `public/` after the build no longer reach the deployed site ([#1048](https://github.com/iamvishnusankar/next-sitemap/issues/1048)). `next-auto-sitemap` also writes into the deploy output folders it finds (see [Deploying](#deploying)).
- Metadata routes end up in the sitemap as if they were pages. On a Next.js 16.5 build with `app/icon.tsx` and `app/robots.ts`, `next-sitemap` 4.2.3 listed `/icon` and `/robots.txt` as URLs, and wrote a `public/robots.txt` that clashes with the app's own. `next-auto-sitemap` leaves out route handlers and metadata routes (`icon`, `apple-icon`, `opengraph-image`, `twitter-image`, `robots.txt`, `sitemap.xml`, `manifest`), and won't write a `robots.txt` when your app already serves one.
- Dynamic routes that weren't prerendered (no `generateStaticParams`) are silently missing. `next-auto-sitemap` tells you which ones, so you can add them with `additionalPaths`.

```
$ next-auto-sitemap
⚠ These dynamic routes have no prerendered pages, so their URLs are unknown at build time: /users/[id].
  Add generateStaticParams, or return their URLs from additionalPaths in your config.
✓ 7 URLs → sitemap-0.xml, sitemap.xml in public
```

## Switching from next-sitemap

1. `npm rm next-sitemap && npm i -D next-auto-sitemap`
2. In `package.json`, replace `next-sitemap` with `next-auto-sitemap` in your `postbuild` script.

Your `next-sitemap.config.js` keeps working. These options are supported: `siteUrl`, `changefreq`, `priority`, `autoLastmod`, `sitemapSize`, `generateIndexSitemap`, `sitemapBaseFileName`, `generateRobotsTxt`, `robotsTxtOptions` (`policies`, `additionalSitemaps`, `includeNonIndexSitemaps`, `transformRobotsTxt`), `exclude`, `outDir`, `sourceDir`, `trailingSlash`, `alternateRefs`, `transform`, `additionalPaths`.

## Config

Create `next-auto-sitemap.config.js` (or `.mjs`), or keep `next-sitemap.config.js`:

```js
// next-auto-sitemap.config.mjs
import { defineConfig } from 'next-auto-sitemap'

export default defineConfig({
  siteUrl: process.env.SITE_URL || 'https://example.com',
  generateRobotsTxt: true,
  exclude: ['/admin/*', '/account'],

  // Pages the build can't know about, e.g. /users/[id] with no generateStaticParams
  additionalPaths: async () => {
    const users = await fetch('https://api.example.com/users').then((r) => r.json())
    return users.map((u) => `/users/${u.id}`)
  },

  // Change or drop entries
  transform: async (config, path) => {
    if (path.startsWith('/drafts')) return null
    return { loc: path, priority: path === '/' ? 1 : config.priority, changefreq: config.changefreq }
  },
})
```

| Option | Default | |
| --- | --- | --- |
| `siteUrl` | `SITE_URL` env | Public URL of the site. Required. |
| `changefreq` | `'daily'` | Default for every URL. |
| `priority` | `0.7` | Default for every URL. |
| `autoLastmod` | `true` | Set `lastmod` to the build time. |
| `exclude` | `[]` | Paths to leave out. `*` matches anything. Functions get the path. |
| `additionalPaths` | | `(config) => Array<string \| entry>` for URLs the build can't see. |
| `transform` | | `(config, path) => entry \| null` to change or drop an entry. |
| `sitemapSize` | `5000` | URLs per file before splitting (max 50,000). |
| `generateIndexSitemap` | `true` | `sitemap.xml` is an index pointing to `sitemap-0.xml`, `sitemap-1.xml`... |
| `sitemapBaseFileName` | `'sitemap'` | |
| `generateRobotsTxt` | `false` | Skipped, with a warning, if your app has `app/robots.ts`. |
| `robotsTxtOptions` | | `policies`, `additionalSitemaps`, `includeNonIndexSitemaps`, `transformRobotsTxt`. |
| `alternateRefs` | `[]` | hreflang links added to every URL, e.g. `{ href: 'https://example.com/de', hreflang: 'de' }`. |
| `trailingSlash` | from `next.config` | |
| `outDir` | `'public'` | |
| `sourceDir` | `'.next'` | Set it if you changed `distDir`. |
| `autoOutDirs` | `true` | Also write into deploy output folders that exist (below). |

`basePath`, `trailingSlash` and `i18n` are read from your build, so there's nothing to repeat.

## Deploying

The files always go to `outDir` (`public/` by default). With `autoOutDirs` on, they're also written to:

- `out/` when you use `output: 'export'`, because `next build` copies `public/` into `out/` before `postbuild` runs.
- `.vercel/output/static`, and `/vercel/output/static` on Vercel's build machines, when those folders exist. People on Next.js 16 report that files added to `public/` after `next build` don't reach their Vercel deployment ([#1048](https://github.com/iamvishnusankar/next-sitemap/issues/1048)), so the files go there too.

With `output: 'standalone'` in Docker, copy `public/` into the image after the build step, as the Next.js Docker example already does.

## CLI

```
next-auto-sitemap [options]

  -c, --config <file>   config file
  --site-url <url>      overrides the config and SITE_URL
  --dry-run             print the URLs, write nothing
  -q, --quiet           only print warnings and errors
```

## Programmatic use

```ts
import { generateSitemap, resolveConfig } from 'next-auto-sitemap'

const result = await generateSitemap(resolveConfig({ siteUrl: 'https://example.com' }), { dryRun: true })
console.log(result.entries.map((e) => e.loc))
```

## How it works

`next build` writes manifests to `.next/` that describe every route: `app-path-routes-manifest.json` (App Router pages and route handlers), `server/pages-manifest.json` (Pages Router), `prerender-manifest.json` (every prerendered path, including `generateStaticParams` output) and `routes-manifest.json` / `required-server-files.json` (`basePath`, `trailingSlash`, `i18n`). `next-auto-sitemap` combines them: prerendered paths of real pages, plus static pages that render on demand (for example, pages that read `cookies()`), minus route handlers, metadata routes and internal pages.

Tested against real builds of Next.js 15.5 and 16.5 (App Router, Pages Router and i18n).

## License

MIT

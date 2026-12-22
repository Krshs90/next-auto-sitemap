# Changelog

## 0.2.0

- New `next-auto-sitemap init` command: adds the postbuild script and a config, or switches a project from next-sitemap in place.
- Warns when `siteUrl` points at localhost.
- Finds every Vercel Build Output API v3 folder (`.vercel/output`, `.vercel/build-output`, `.next/output`, `/vercel/output`) by its `config.json`, and writes under `basePath` there.

## 0.1.0

- First release: sitemap index, split sitemaps and robots.txt from the Next.js build output.
- App Router and Pages Router, route groups, `generateStaticParams` / `getStaticPaths`, i18n, `basePath`, `trailingSlash`.
- Leaves out route handlers, metadata routes and internal pages; warns about dynamic routes it can't expand.
- Reads `next-sitemap.config.js` as it is.
- Also writes into `out/` (static export) and the Vercel build output folder when they exist.

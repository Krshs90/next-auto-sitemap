#!/usr/bin/env bash
# Builds a real Next.js app with the given version and checks what next-auto-sitemap writes.
# Usage: scripts/e2e.sh 16.5.3
set -euo pipefail
VERSION="${1:?next version}"
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
WORK="$(mktemp -d)"
cp -r "$ROOT/test/e2e/app/." "$WORK/"
TARBALL="$(cd "$ROOT" && npm pack --silent --pack-destination "$WORK" | tail -1)"
cd "$WORK"
cat > package.json <<JSON
{ "name": "e2e", "private": true,
  "dependencies": { "next": "$VERSION", "react": "^19", "react-dom": "^19", "next-auto-sitemap": "file:./$TARBALL" },
  "devDependencies": { "typescript": "^5", "@types/react": "^19", "@types/node": "^22" } }
JSON
npm install --no-audit --no-fund --legacy-peer-deps --silent
npx next build > build.log 2>&1 || { cat build.log; exit 1; }

# 1. Every page, and nothing else
SITE_URL=https://example.com npx next-auto-sitemap --dry-run --quiet 2>/dev/null | grep '^https://' > actual.txt
diff -u "$WORK/expected.txt" actual.txt
echo "✓ next@$VERSION: $(wc -l < actual.txt) URLs match"

# 2. TypeScript config and llms.txt with titles from the HTML
cat > next-auto-sitemap.config.ts <<'TS'
import { defineConfig } from 'next-auto-sitemap'
export default defineConfig({ siteUrl: 'https://example.com', llmsTxt: true, additionalSitemaps: ['/server-sitemap.xml'] })
TS
npx next-auto-sitemap --quiet 2>/dev/null
grep -qF -- '- [Post hello-world](https://example.com/blog/hello-world): All about hello-world.' public/llms.txt
grep -qF '<loc>https://example.com/server-sitemap.xml</loc>' public/sitemap.xml
echo "✓ next@$VERSION: TypeScript config, llms.txt and additionalSitemaps"

# 3. next-auto-sitemap/server inside a real route handler
PORT=3123
npx next start -p "$PORT" > start.log 2>&1 &
SERVER=$!
trap 'kill $SERVER 2>/dev/null || true' EXIT
for _ in $(seq 1 60); do curl -fsS -o /dev/null "http://localhost:$PORT/server-sitemap.xml" 2>/dev/null && break; sleep 1; done
curl -fsS -D headers.txt "http://localhost:$PORT/server-sitemap.xml" > server-sitemap.xml
grep -qF '<loc>https://example.com/products/rocket</loc><image:image><image:loc>https://example.com/rocket.png</image:loc></image:image>' server-sitemap.xml
[ "$(grep -ci '^content-type:' headers.txt)" = "1" ] && grep -qi '^content-type: application/xml' headers.txt
echo "✓ next@$VERSION: server sitemap route"

#!/usr/bin/env bash
# Builds a real Next.js app with the given version and checks the URLs next-auto-sitemap finds.
# Usage: scripts/e2e.sh 16.5.3
set -euo pipefail
VERSION="${1:?next version}"
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
WORK="$(mktemp -d)"
cp -r "$ROOT/test/e2e/app/." "$WORK/"
cd "$WORK"
cat > package.json <<JSON
{ "name": "e2e", "private": true, "dependencies": { "next": "$VERSION", "react": "^19", "react-dom": "^19" },
  "devDependencies": { "typescript": "^5", "@types/react": "^19", "@types/node": "^22" } }
JSON
npm install --no-audit --no-fund --legacy-peer-deps --silent
npx next build > build.log 2>&1 || { cat build.log; exit 1; }
SITE_URL=https://example.com node "$ROOT/dist/cli.js" --dry-run --quiet 2>/dev/null | grep '^https://' > actual.txt
diff -u "$WORK/expected.txt" actual.txt
echo "✓ next@$VERSION: $(wc -l < actual.txt) URLs match"

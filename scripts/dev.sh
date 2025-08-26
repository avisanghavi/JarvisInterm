#!/usr/bin/env bash
set -euo pipefail

echo "🚀 Starting Jarvis development environment..."

# 1) build TS refs in watch mode where needed
echo "📦 Starting TypeScript watchers..."
pnpm -w --parallel --filter "@jarvis/*" run typecheck &

# 2) start Vite for the overlay renderer
echo "⚡ Starting Vite dev server..."
(cd apps/overlay && pnpm exec vite) &

# 3) start Electron main process, wait for Vite to be ready
echo "🔄 Waiting for Vite to start..."
sleep 1
echo "🖥️  Starting Electron main process..."
(cd apps/overlay && pnpm exec tsx src/main/app.ts)

# Wait for all background processes
wait 
#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")"
if ! command -v node >/dev/null 2>&1 || ! command -v npm >/dev/null 2>&1; then
  echo "Node.js and npm are required. Install them from https://nodejs.org and run this launcher again."
  exit 1
fi
if [ ! -d node_modules ]; then
  npm install
fi
PORT="$(node scripts/free-port.mjs 5173)"
URL="http://127.0.0.1:${PORT}"
echo "Starting CEO-Zero at ${URL}"
if command -v open >/dev/null 2>&1; then
  (sleep 1; open "${URL}" >/dev/null 2>&1 || true) &
elif command -v xdg-open >/dev/null 2>&1; then
  (sleep 1; xdg-open "${URL}" >/dev/null 2>&1 || true) &
fi
npm run dev -- --host 127.0.0.1 --port "${PORT}" --strictPort

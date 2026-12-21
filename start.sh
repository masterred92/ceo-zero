#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")"
if ! command -v npm >/dev/null 2>&1; then
  echo "Node.js and npm are required. Install them from https://nodejs.org and run this launcher again."
  exit 1
fi
if [ ! -d node_modules ]; then
  npm install
fi
echo "Starting CEO-Zero at http://127.0.0.1:5173"
npm run dev

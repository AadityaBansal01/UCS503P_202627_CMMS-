#!/usr/bin/env bash
set -e

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"

echo "Starting MongoDB (if not already running)..."
if ! pgrep -x "mongod" > /dev/null; then
  mongod --config /opt/homebrew/etc/mongod.conf --fork || true
fi

echo "Starting CMMS Backend API on http://localhost:5000 ..."
cd "$ROOT_DIR/code/mentorship-backend"
npm start &
BACKEND_PID=$!

echo "Starting CMMS Frontend Client on http://localhost:5173 ..."
cd "$ROOT_DIR/code/mentorship-frontend"
npm run dev &
FRONTEND_PID=$!

trap "kill $BACKEND_PID $FRONTEND_PID 2>/dev/null || true" EXIT
wait

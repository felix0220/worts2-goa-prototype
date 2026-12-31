#!/bin/bash
set -eu
cd "$(dirname "$0")"
export PATH="/usr/local/bin:/opt/homebrew/bin:$PATH"
if ! command -v node >/dev/null || ! node -e 'process.exit(Number(process.versions.node.split(".")[0]) < 24 ? 1 : 0)'; then
  echo 'This study needs Node.js 24 or newer.'
  exit 1
fi
if curl -fsS --max-time 2 http://127.0.0.1:8932/api/team 2>/dev/null | grep -q '"studyOrigin"'; then
  echo 'The study is already running. Open http://127.0.0.1:8932/'
  open http://127.0.0.1:8932/
  exit 0
fi
echo 'Keep this window open. Press Control-C to stop the study.'
(
  for attempt in {1..40}; do
    if curl -fsS --max-time 1 http://127.0.0.1:8932/api/team 2>/dev/null | grep -q '"studyOrigin"'; then
      open http://127.0.0.1:8932/
      break
    fi
    sleep 0.25
  done
) &
exec node server.mjs

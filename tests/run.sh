#!/bin/sh
# Starts the Worker on a fresh local database, runs the API tests and the browser flow, then stops it.
# Usage: tests/run.sh <chromium path> [screenshot dir]
cd "$(dirname "$0")/.." || exit 1
# Local stand-in values for the test run; a real .dev.vars of your own is left alone.
[ -f .dev.vars ] || cp tests/local.vars .dev.vars
export WRANGLER_WRITE_LOGS=false
# Stops the local dev server by its process ids: on this macOS listing processes by name can fail (sysmond).
stop() {
  for p in $(ps -axo pid=,command= | grep "wrangler dev --local --port 8799" | grep -v grep | awk '{print $1}') $(lsof -ti tcp:8799 2>/dev/null); do kill "$p" 2>/dev/null; done
  sleep 1
}
fresh() {
  stop; rm -rf .wrangler/state
  npx wrangler d1 migrations apply aiohub --local >/dev/null 2>&1
  # TEST_WHERE: where a request came from is read from made-up test headers, never this machine's real location.
  # It also opens the routes only these tests ask (worker/api.ts) and lets NOTICE_VIA be read; a real site never sets it.
  # NOTICE_VIA: the address a hub calls when Home changes is never called; the call goes to the tests' stand-in instead.
  # FLIXPATROL_API: the streaming charts For you reads are a stand-in's too, never the public ones.
  (npx wrangler dev --local --port 8799 --var TEST_WHERE:1 --var SITE_ORIGIN:http://127.0.0.1:8799 --var NOTICE_VIA:http://127.0.0.1:8798/notice --var FLIXPATROL_API:http://127.0.0.1:8798/flix "$@" > /tmp/aiohub-dev.log 2>&1 &)
  for i in $(seq 1 60); do curl -s -o /dev/null http://localhost:8799/api/open && return; sleep 0.5; done
}
# The made-up hub behind the preview (/?sample): `tests/run.sh sample` records it again into src/sample/recorded.json, and
# `tests/run.sh sample --check` only says whether the checked-in one still matches what the Worker answers (scripts/record-sample.mjs).
sample() {
  fresh
  node scripts/record-sample.mjs "$@" 2>&1 | grep -E "^(sample:|✖)|Error"
}
if [ "$1" = "sample" ]; then shift; sample "$@"; stop; exit; fi
npx vite build >/dev/null 2>&1
fresh; node --test tests/api.test.mjs 2>&1 | grep -E "^ℹ (tests|pass|fail)|✖"
fresh; node tests/browser.mjs "$@" 2>&1 | tail -14
# Each person's own AIOMetadata setup, and everything that rests on it: their rows, For you, Trakt and MDBList sync.
# RECS_HOUR: the Recommended rows are worked out only in runs the tests date late in the day, so the other runs stay as they were.
fresh --var RECS_HOUR:23; node --test tests/aiom.test.mjs 2>&1 | grep -E "^ℹ (tests|pass|fail)|✖" | sed "s/^/aiom: /"
# The preview's recorded answers still have the shape the Worker gives today.
sample --check
stop

#!/bin/sh
# Builds the site and the public site (with its docs), then runs the four test parts side by side: the API tests, the browser flow,
# the AIOMetadata tests and the check of the preview's recorded answers. Each part has a Worker of its own on a fresh local database,
# its own stand-in servers and its own ports, so none can disturb another. Each part's summary is printed as it finishes; its whole
# output is kept (LOGS, below).
# Usage: tests/run.sh <chromium path> [screenshot dir] [--only <part>[,<part>…] [test name pattern…]]
#   --only: only those parts (api, browser, aiom, sample). With patterns, the api and aiom parts run only the tests whose names
#   match one of them (node --test-name-pattern), and the few at the start that the others rest on. The browser path is needed
#   only when the browser part runs. The whole run, with no --only, is the one that goes before a deploy.
cd "$(dirname "$0")/.." || exit 1
# Local stand-in values for the test run; a real .dev.vars of your own is left alone.
[ -f .dev.vars ] || cp tests/local.vars .dev.vars
export WRANGLER_WRITE_LOGS=false
# Each part's whole output (NAME.log) and its Worker's (NAME-dev.log), kept until that part runs again.
# AIOHUB_TEST_LOGS and AIOHUB_PORT_OFFSET let two runs go at once (two checkouts side by side): each its own logs and ports.
LOGS=${AIOHUB_TEST_LOGS:-/tmp/aiohub-test}; mkdir -p "$LOGS"
OFF=${AIOHUB_PORT_OFFSET:-0}
# Each part's ports: its Worker, its stand-ins, its Worker's inspector.
ports() {
  case $1 in api) set -- 8799 8798 9231;; browser) set -- 8801 8800 9232;; aiom) set -- 8803 8802 9233;; sample) set -- 8805 8804 9234;; aiom2) set -- 8807 8806 9235;; aiom3) set -- 8809 8808 9236;; aiom4) set -- 8811 8810 9237;; esac
  echo $(( $1 + OFF )) $(( $2 + OFF )) $(( $3 + OFF ))
}
# Stops this checkout's local dev server on a port, by its process ids: on this macOS listing processes by name can fail (sysmond).
# Only this checkout's (ours, below): another run's Worker on the port is never stopped (two runs that once moved to the same port
# each stopped the other's: claim, below).
stop() {
  for p in $(ps -axo pid=,command= | grep "wrangler dev tests/entry.ts --local --port $1 " | grep -v grep | awk '{print $1}') $(lsof -ti "tcp:$1" -sTCP:LISTEN 2>/dev/null); do ours "$p" && kill "$p" 2>/dev/null; done
  sleep 1
}
# A part claims its ports before it takes them, in a folder every run on this machine shares: one link a port, naming the run's
# process id, made whole or not at all (ln -s), so two runs never take the same ports, nor two parts of one. A port free at one look
# was no promise: on 30 Dec two checkouts' browser parts, each moved off its own ports by the other's Worker, both moved to 9121 at the
# same moment; one Worker could not start and the other's tests then ran against it ("setup code", a hub that was not theirs), and
# each one's stop took down the other's Worker. A claim whose run has gone is taken over; a part lets its claims go when it is done
# (run, below), and the run all of its own when it ends (lock, below).
CLAIMS=/tmp/aiohub-ports
claim() {
  mkdir -p "$CLAIMS"; _mine=''
  for _port in "$@"; do
    _by=$(readlink "$CLAIMS/$_port" 2>/dev/null)
    if [ -n "$_by" ] && ! kill -0 "$_by" 2>/dev/null; then rm -f "$CLAIMS/$_port"; fi
    ln -s "$$" "$CLAIMS/$_port" 2>/dev/null && { _mine="$_mine $_port"; continue; }
    _by=$(readlink "$CLAIMS/$_port" 2>/dev/null)
    if [ "$_by" = "$$" ]; then _claimed="port $_port is another part's of this run"; else _claimed="port $_port is claimed by another run (pid $_by)"; fi
    # shellcheck disable=SC2086
    release $_mine; return 1
  done
}
release() { for _port in "$@"; do [ "$(readlink "$CLAIMS/$_port" 2>/dev/null)" = "$$" ] && rm -f "$CLAIMS/$_port"; done; return 0; }
releaseAll() { for _link in "$CLAIMS"/*; do [ "$(readlink "$_link" 2>/dev/null)" = "$$" ] && rm -f "$_link"; done; return 0; }
# Before a part starts, free makes its ports free. This checkout's own suite runs one at a time (lock, below), so a process of
# the suite from this checkout holding one is left from an earlier run: it is stopped, with the suite's processes that started it
# (npm exec, wrangler, workerd). Anything else holding one (another program, or another checkout's run) is left alone and the part
# moves its ports up by twenties until all three are free: the parts' ports lie within twenty of each other, so moved ports
# never meet another part's. What was done is said in the part's summary (NAME.note).
HERE=$(pwd -P)
held() { lsof -nP -iTCP:"$1" -sTCP:LISTEN -t 2>/dev/null | sort -u; }
# A process's command line, whole (cmd), and in brief for a message (what).
cmd() { ps -o command= -p "$1" 2>/dev/null; }
what() { cmd "$1" | sed -E 's#^[^ ]*/##' | cut -c1-100; }
# Whether a process is this suite's, from this checkout: its Worker (wrangler dev tests/entry.ts, and the workerd it runs) or a
# part's own node (tests/*.mjs, scripts/record-sample.mjs), at work in this folder.
ours() {
  cmd "$1" | grep -qE 'workerd serve|wrangler(-dist/cli\.js)? dev tests/entry\.ts|node .*(tests/[a-z0-9]+(\.test)?\.mjs|scripts/record-sample\.mjs)' &&
    [ "$(lsof -a -p "$1" -d cwd -Fn 2>/dev/null | sed -n 's/^n//p')" = "$HERE" ]
}
# stale PID [signal]: that process and the suite's processes above it that started it.
stale() {
  _all='' _at=$1
  while [ -n "$_at" ] && [ "$_at" != 1 ] && ours "$_at"; do _all="$_at $_all"; _at=$(ps -o ppid= -p "$_at" | tr -d ' '); done
  # shellcheck disable=SC2086
  kill ${2:+"-$2"} $_all 2>/dev/null
}
free() {
  _note="$LOGS/$1.note" _round=0 _moves=0
  while :; do
    _foreign='' _stale=''
    # shellcheck disable=SC2046
    if ! claim $(ports "$1"); then _foreign=$_claimed
    else for _port in $(ports "$1"); do for _pid in $(held "$_port"); do
      if ours "$_pid"; then case " $_stale " in *" $_pid "*) continue;; esac; _stale="$_stale $_pid"; [ "$_round" = 0 ] && echo "stopped a process left from an earlier run on port $_port (pid $_pid: $(what "$_pid"))" >> "$_note"
      else _foreign="port $_port is held by pid $_pid ($(what "$_pid"))"; fi
    done; done; fi
    if [ -n "$_foreign" ]; then
      # shellcheck disable=SC2046
      release $(ports "$1"); _moves=$((_moves + 1)); [ "$_moves" -gt 9 ] && { echo "$_foreign, and no free ports were found above it" | tee -a "$_note"; return 1; }
      OFF=$((OFF + 20)); echo "$_foreign: moved to ports $(ports "$1" | sed 's/ /, /g')" >> "$_note"; _round=0; continue
    fi
    [ -z "$_stale" ] && return 0
    _round=$((_round + 1)); [ "$_round" -gt 10 ] && { echo "could not stop what holds its ports:$_stale" | tee -a "$_note"; return 1; }
    for _pid in $_stale; do stale "$_pid" "$([ "$_round" -gt 5 ] && echo KILL)"; done; sleep 1
  done
}
# The Worker's outside addresses that point at the stand-ins (in .dev.vars, at 127.0.0.1:8798), moved to this part's stand-ins.
standins() {
  sed -n "s/^\([A-Za-z_][A-Za-z0-9_]*\)=\(.*127\.0\.0\.1:\)8798\(.*\)$/--var \1:\2$1\3/p" .dev.vars
}
# The empty database with every migration applied, made once for a set of migrations (migrate, below) and copied for each part.
migrated() { echo ".wrangler/test/migrated-$(cat wrangler.jsonc migrations/*.sql | shasum | cut -c1-12)"; }
migrate() {
  [ -d "$(migrated)" ] && return
  rm -rf .wrangler/test/migrated-*; npx wrangler d1 migrations apply aiohub --local --persist-to "$(migrated).new" >/dev/null 2>&1 && mv "$(migrated).new" "$(migrated)" || { echo 'The migrations did not apply.'; exit 1; }
}
# start NAME [wrangler dev options…]: a fresh local database for the part (under .wrangler/test), and its Worker on it.
start() {
  name=$1; shift; free "$name" || return 1
  set -- $(ports "$name") "$@"; port=$1 up=$2 inspector=$3; shift 3
  state=.wrangler/test/$name
  rm -rf "$state"
  cp -R "$(migrated)" "$state" || return 1
  # tests/entry.ts: the Worker with the one route the tests use to reach this database (only there, never in a deploy).
  # TEST_WHERE: where a request came from is read from made-up test headers, never this machine's real location.
  # It also opens the routes only these tests ask (worker/api.ts) and lets NOTICE_VIA be read; a real site never sets it.
  # NOTICE_VIA: the address a hub calls when Home changes is never called; the call goes to the tests' stand-in instead.
  # NOTIFY_VIA: nor is the address a hub's notifications go to (worker/failover.ts): each goes to the stand-in, under the address's host.
  # FLIXPATROL_API: the streaming charts For you reads are a stand-in's too, never the public ones.
  # MDBLIST_SITE: so is MDBList's site, whose public lists say which titles the ready-made rows hold (worker/suggest.ts).
  # LETTERBOXD_SHORT: so are Letterboxd's short links (boxd.it), followed to a list's page (worker/linkrows.ts).
  # WIKIPEDIA, TMDB_FILES: so are Wikipedia's suggestions and TMDB's export files, which search asks (worker/search.ts).
  # TEST_SHIFT (AIOHUB_TEST_SHIFT, days): the run as if made that much later (tests/entry.ts, tests/local.mjs); unset, as made now.
  # INTRODB_API: so is IntroDB, which films' skip markers are asked of (worker/skips.ts), whatever an older .dev.vars says.
  # UPTIME_API: so is the uptime tracker the AIOMetadata server picker shows (worker/uptime.ts): the real one is never asked.
  # SERVERS_VIA: so is each public AIOMetadata server it lists, asked whether player apps are on there (worker/uptime.ts).
  # AVATARS_VIA: so is every avatar pack host the Picture sheet reads a manifest from (worker/api.ts, the avatars route).
  # ADDONS_VIA: so is every addon host a stream source's manifest is read from (worker/api.ts, addon-name).
  # STYLES_VIA: so is every host a hub's TV look is fetched from (worker/api.ts, setTvLook).
  # LEAVE_AFTER: how long a tick of an episode with nothing playing waits for the next one to open (worker/front.ts, leftTick), shorter.
  # shellcheck disable=SC2046
  (npx wrangler dev tests/entry.ts --local --port "$port" --inspector-port "$inspector" --persist-to "$state" --var TEST_WHERE:1 --var PUSH_AFTER:400 --var LEAVE_AFTER:500 --var "SITE_ORIGIN:http://127.0.0.1:$port" \
    --var "NOTICE_VIA:http://127.0.0.1:$up/notice" --var "NOTIFY_VIA:http://127.0.0.1:$up/notify" --var "FLIXPATROL_API:http://127.0.0.1:$up/flix" --var "INTRODB_API:http://127.0.0.1:$up/introdb" --var "MOMENTS:off" --var "SERVICES:off" --var "WIKIDATA:http://127.0.0.1:$up/wikidata" --var "WIKIPEDIA:http://127.0.0.1:$up/wikipedia" --var "TMDB_FILES:http://127.0.0.1:$up/tmdbfiles" --var "PAGEVIEWS:http://127.0.0.1:$up/wikimedia" --var "MDBLIST_SITE:http://127.0.0.1:$up/mdbsite" --var "LETTERBOXD_SHORT:http://127.0.0.1:$up/boxd" --var "UPTIME_API:http://127.0.0.1:$up/uptime" --var "SERVERS_VIA:http://127.0.0.1:$up/servers" --var "AVATARS_VIA:http://127.0.0.1:$up/avatars" --var "ADDONS_VIA:http://127.0.0.1:$up/addons" --var "STYLES_VIA:http://127.0.0.1:$up/styles" ${AIOHUB_TEST_SHIFT:+--var "TEST_SHIFT:$AIOHUB_TEST_SHIFT"} $(standins "$up") "$@" > "$LOGS/$name-dev.log" 2>&1 &)
  # Where the part's tests find its Worker and put its stand-ins (tests/local.mjs), and where its Worker's output is kept.
  export AIOHUB_PORT="$port" AIOHUB_STANDIN="$up" AIOHUB_LOG="$LOGS/$name-dev.log"
  for i in $(seq 1 120); do curl -s -o /dev/null "http://localhost:$port/api/open" && return; sleep 0.5; done
  echo "$name: its Worker did not start (see $LOGS/$name-dev.log)"; return 1
}
# With --only and patterns: the tests at the start of the api and aiom parts that the rest rest on, always run too.
# (The hub, its people and their sign-ins. A test that leans on a later one too, say Trakt connected for Ada in aiom, needs that one
# named as well.)
SETUP_api='^(the servers are read|nothing is readable|sign-up needs|a write from another site|the manager builds a hub|sign-in details load|a debrid key goes in|the hub has a name|the TMDB key is checked|an invited person (joins|is held)|two passwords)'
SETUP_aiom='^(a hub with two people|each person gets their own AIOMetadata setup|a change at the hub reaches everyone|the stream label reaches AIOStreams|an app signs in through the hub|an app signed in before|a person copies what they watched here)'
nodetest() {
  if [ -z "$PATTERN" ]; then node --test "tests/$1.test.mjs"; return; fi
  eval "setup=\$SETUP_$1"; node --test --test-name-pattern="$setup|$PATTERN" "tests/$1.test.mjs"
}
# Each part: its Worker, then its tests. The whole output goes to its log.
part_api() {
  start api && nodetest api
}
part_browser() {
  # shellcheck disable=SC2086
  start browser && node tests/browser.mjs "$CHROMIUM" $SHOTS
}
# Each person's own AIOMetadata setup, and everything that rests on it: their rows, For you, Trakt and MDBList sync.
# RECS_HOUR: the Recommended rows are worked out only in runs the tests date late in the day, so the other runs stay as they were.
part_aiom() {
  start aiom --var RECS_HOUR:23 || return 1
  if [ -n "$PATTERN" ] || [ -z "$SPLIT" ]; then nodetest aiom; return; fi
  node --test --test-name-pattern="$(piece 1)" tests/aiom.test.mjs
}
# A whole run splits the aiom tests in four (they run one after another, and mostly wait), each piece on a Worker of its own. Each
# piece but the first runs after the setup tests and the few that put in place what it rests on (AIOM_NEEDS).
# AIOM_STARTS names the first test of each piece but the first; a test that comes to rest on another earlier one goes in AIOM_NEEDS.
piece() { node tests/shard.mjs tests/aiom.test.mjs "$1" '^two places are compared and copied across' '^the Watchlist switch is offered' '^one rule for whose accounts and sync'; }
AIOM_NEEDS='^(Trakt is connected one way, to the hub|back from Trakt|with Trakt connected to the hub)'
part_more() { start "$1" --var RECS_HOUR:23 && node --test --test-name-pattern="$SETUP_aiom|$AIOM_NEEDS|$(piece "$2")" tests/aiom.test.mjs; }
part_aiom2() { part_more aiom2 2; }
part_aiom3() { part_more aiom3 3; }
part_aiom4() { part_more aiom4 4; }
# The made-up hub behind the preview (/?sample): `tests/run.sh sample` records it again into src/sample/recorded.json, and
# `tests/run.sh sample --check` (the sample part of a run) only says whether the checked-in one still matches what the Worker
# answers (scripts/record-sample.mjs).
part_sample() {
  start sample && node scripts/record-sample.mjs "$@"
}
# What a part says when it is done: its counts and failures, or the end of what it printed.
summary() {
  case $1 in
    api|aiom*) grep -E "^ℹ (tests|pass|fail|skipped)|✖" "$LOGS/$1.log" | grep -v "^ℹ skipped 0$";;
    browser) if [ "$2" = 0 ]; then tail -1 "$LOGS/$1.log"; else tail -14 "$LOGS/$1.log"; fi;;
    sample) grep -E "^(sample:|✖)|Error|did not start" "$LOGS/$1.log" | sed 's/^sample: //';;
  esac
}
# Why a part that failed failed through no fault of its own, if it did: a port was in use, or its Worker went away (its own port
# refuses a connection now, though the Worker had started). That is asked of the port itself: a dead Worker reads in a part's
# output as a refused connection (curl, node) or only as a timeout (the browser). Nothing when any assertion failed: that is a
# real failure, never run again. flaky NAME PORT, before its Worker is stopped.
flaky() {
  grep -qE 'AssertionError|ERR_ASSERTION' "$LOGS/$1.log" && return
  if grep -qiE 'EADDRINUSE|address already in use' "$LOGS/$1.log" "$LOGS/$1-dev.log" 2>/dev/null; then echo "a port was in use"; return; fi
  grep -q 'its Worker did not start' "$LOGS/$1.log" && return
  curl -s -o /dev/null --max-time 5 "http://localhost:$2/api/open" || echo "its Worker went away (connection refused on port $2)"
}
# run NAME [options…]: one part, its Worker stopped, then its summary in one piece, each line under the part's name, and its time.
# A part that failed only because its Worker went away or a port was in use runs once more, and says so; its first output is kept
# as NAME.first.log (and NAME-dev.first.log).
run() {
  name=$1; shift; began=$(date +%s); again=''; rm -f "$LOGS/$name.note" "$LOGS/$name.first.log" "$LOGS/$name-dev.first.log"
  while :; do
    "part_$name" "$@" > "$LOGS/$name.log" 2>&1; status=$?
    port=$(ports "$name" | cut -d' ' -f1); why=''
    [ "$status" = 0 ] || [ -n "$again" ] || why=$(flaky "$name" "$port")
    stop "$port"
    # shellcheck disable=SC2046
    release $(ports "$name")
    [ -n "$why" ] || break
    again=1; echo "failed because $why: running it again (first output in $LOGS/$name.first.log)" >> "$LOGS/$name.note"
    mv "$LOGS/$name.log" "$LOGS/$name.first.log"; mv "$LOGS/$name-dev.log" "$LOGS/$name-dev.first.log" 2>/dev/null
  done
  echo "$status" > "$LOGS/$name.status"
  took=$(( $(date +%s) - began ))
  if [ "$status" = 0 ]; then end="done in $took s"; else end="FAILED in $took s (exit $status; whole output in $LOGS/$name.log)"; fi
  printf '%s\n' "$({ cat "$LOGS/$name.note" 2>/dev/null; summary "$name" "$status"; } | sed "s/^/$name: /"; echo "$name: $end")"
}
# One run of the suite at a time in this checkout: the parts' databases are under .wrangler/test whatever the ports, and a second
# run would take the first's ports for stale ones. A run that finds another going waits for it (up to 20 minutes); a lock left by
# one that was killed is taken over. (Two checkouts side by side each have their own.)
LOCK=.wrangler/test/run.lock
lock() {
  mkdir -p .wrangler/test; _said='' _empty=0
  for _i in $(seq 1 240); do
    if mkdir "$LOCK" 2>/dev/null; then echo $$ > "$LOCK/pid"; trap 'rm -rf "$LOCK"; releaseAll' EXIT; trap 'exit 130' INT TERM HUP; return 0; fi
    _pid=$(cat "$LOCK/pid" 2>/dev/null)
    if [ -z "$_pid" ]; then _empty=$((_empty + 1)); [ "$_empty" -gt 3 ] && rm -rf "$LOCK"; sleep 1; continue; fi
    if cmd "$_pid" | grep -q 'tests/run\.sh'; then
      [ -n "$_said" ] || { echo "Another run of the tests is going in this checkout (pid $_pid): waiting for it to finish."; _said=1; }
      sleep 5
    else rm -rf "$LOCK"; fi
  done
  echo "Another run of the tests (pid $_pid) is still going in this checkout after 20 minutes. Stop it, or wait."; exit 1
}
# Recorded as if at 19:xx UTC (the minutes as they are), whenever it is run: the pictures' zone (scripts/shots.mjs, two hours ahead)
# reads it about 9 PM, and the day's picks 7:00 AM. A check, or a shift given, is left as it is.
if [ "$1" = "sample" ]; then shift
  case " $* " in *" --check "*) ;; *) [ -n "$AIOHUB_TEST_SHIFT" ] || export AIOHUB_TEST_SHIFT="$(node -e 'console.log(((19 - new Date().getUTCHours() + 24) % 24) / 24)')";; esac
  lock; migrate; run sample "$@"; exit "$(cat "$LOGS/sample.status")"; fi
# The arguments: the browser, a screenshot folder, then --only with its parts and patterns.
CHROMIUM='' SHOTS='' PARTS='api browser aiom sample' PATTERN=''
case $1 in --only) ;; *) CHROMIUM=$1; shift;; esac
case $1 in --only|'') ;; *) SHOTS=$1; shift;; esac
if [ "$1" = "--only" ]; then
  PARTS=$(echo "$2" | tr ',' ' '); shift 2
  for pattern in "$@"; do PATTERN="${PATTERN:+$PATTERN|}$pattern"; done
fi
# Split the aiom part in four when it runs whole (no patterns); AIOHUB_SPLIT=0 keeps it in one piece.
SPLIT=''
case " $PARTS " in *" aiom "*) [ -z "$PATTERN" ] && [ "${AIOHUB_SPLIT:-1}" != 0 ] && SPLIT=1 && PARTS="$(printf '%s\n' $PARTS | grep -v '^aiom[234]$' | tr '\n' ' ') aiom2 aiom3 aiom4";; esac
for name in $PARTS; do
  case $name in api|browser|aiom|aiom[234]|sample) ;; *) echo "No part called $name: the parts are api, browser, aiom and sample."; exit 2;; esac
  if [ "$name" = browser ] && [ -z "$CHROMIUM" ]; then echo "The browser part needs a Chromium binary: tests/run.sh <chromium path> …"; exit 2; fi
done
lock; began=$(date +%s)
migrate
npx vite build >/dev/null 2>&1 || { echo "The site did not build (npx vite build)."; exit 1; }
# The public site with the docs (npm run build:site; scripts/site.mjs): it fails on any page, picture, anchor or /go/ address a link
# in it names that is not there, so a docs change that breaks the site fails the run.
site=$(npm run build:site 2>&1) || { printf '%s\n' "$site" | grep -vE '^(> |$)' | tail -20; echo "The public site did not build (npm run build:site)."; exit 1; }
for name in $PARTS; do
  rm -f "$LOGS/$name.status"
  if [ "$name" = sample ]; then run sample --check & else run "$name" & fi
done
wait
failed=''
for name in $PARTS; do [ "$(cat "$LOGS/$name.status" 2>/dev/null)" = 0 ] || failed="$failed $name"; done
if [ -z "$failed" ]; then echo "all done in $(( $(date +%s) - began )) s"; else echo "failed:$failed (after $(( $(date +%s) - began )) s)"; exit 1; fi

#!/bin/sh
# Start with the corresponding local faculty snapshot installed.
set -eu
wave=${3:-wave6}
case "$wave" in wave6|wave7) ;; *) exit 2 ;; esac
case "$1"  in before|after) ;; *) exit 2 ;; esac
cmp server/faculty/us-departments.json.gz "output/benchmark/$wave/$1/us-departments.json.gz"
shasum -a 256 -c output/benchmark/$wave/fixture.sha256
dir=output/benchmark/$wave/$1
export PORT=$2 APP_ENV=test PRECOMPUTE_ON_STARTUP=false NODE_ENV=production PERSISTENCE_DRIVER=file MENTORFIT_DATA_ROOT=.cache/check-$wave-$1
export APP_URL=http://127.0.0.1:$PORT PUBLIC_APP_URL=http://127.0.0.1:$PORT
node --import tsx server.ts >.cache/$wave-$1.log 2>&1 &
pid=$!
trap 'kill "$pid" 2>/dev/null || true' EXIT
sleep 3
node tools/evaluation/run-us.mjs "$dir" "--$wave" --second-page
node tools/evaluation/score-us.mjs "$dir"
node --import tsx tools/evaluation/diagnose-us.ts "$dir"
node --import tsx tools/evaluation/lookup-us.ts "$dir"

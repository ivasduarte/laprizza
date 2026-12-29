#!/usr/bin/env bash
# Runs the .http test flows against a temporary stack, so they neither depend on the shared
# database nor fill it: MongoDB in Docker, the back end and the AI service on their own ports.
# Everything is removed at the end, also after a failure or Ctrl+C. dev.sh can stay running.
#
#   ./run-flows.sh                                   all the flows
#   ./run-flows.sh orders preparation-execution      only the flows whose file starts like this
#   npm run test:flows                               the same, from backend
#
# Run it with Git Bash, Linux or macOS, from any folder. The full output is in
# backend/test-flows-output.txt. The exit code is 0 only when every request succeeded.
# Other ports: FLOWS_API_PORT (3100) and FLOWS_AI_PORT (5100).

set -m # each service gets its own process group, so it can be stopped with its children

ROOT=$(CDPATH= cd -- "$(dirname -- "${BASH_SOURCE[0]}")" && pwd) || exit 1
BACKEND="$ROOT/backend"
OUTPUT="$BACKEND/test-flows-output.txt"
API_PORT=${FLOWS_API_PORT:-3100}
AI_PORT=${FLOWS_AI_PORT:-5100}
MONGO_NAME="laprizza-flows-mongo-$$"
MONGO_IMAGE=mongo:7.0
PIDS=()
WORK=

fail() {
  echo "$1" >&2
  exit 1
}

missing=0
need() { # need <what is missing> <how to fix it> <test...>
  local what=$1 fix=$2
  shift 2
  "$@" > /dev/null 2>&1 && return
  echo "Missing: $what. $fix" >&2
  missing=1
}
is_open() { (exec 3<> "/dev/tcp/127.0.0.1/$1") 2> /dev/null; }
is_free() { ! is_open "$1"; }

need "node" "Install Node.js 22 or later." command -v node
need "curl" "Install curl." command -v curl
need "swipl" "Install SWI-Prolog 9 or later and add it to the PATH." command -v swipl
need "Docker" "Start Docker." docker info
need "backend/.env" "Copy backend/.env.example and adjust it." test -f "$BACKEND/.env"
need "backend/node_modules" "Run npm ci in backend." test -d "$BACKEND/node_modules"
need "Mailpit on port 8025" "Run docker compose up -d mailpit." is_open 8025
need "free port $API_PORT" "Stop what uses it or set FLOWS_API_PORT." is_free "$API_PORT"
need "free port $AI_PORT" "Stop what uses it or set FLOWS_AI_PORT." is_free "$AI_PORT"
[ "$missing" -eq 0 ] || exit 1

FLOWS=()
if [ $# -eq 0 ]; then
  FLOWS=("$BACKEND"/test-flows/*.http)
else
  for name in "$@"; do
    found=0
    for file in "$BACKEND/test-flows/$name"*.http; do
      [ -f "$file" ] || continue
      FLOWS+=("$file")
      found=1
    done
    [ "$found" -eq 1 ] || fail "No flow starts with \"$name\" in backend/test-flows."
  done
fi

stop_tree() {
  local pid=$1
  if [ -r "/proc/$pid/winpid" ]; then
    # Git Bash: signals do not reach the children of a Windows program.
    taskkill //F //T //PID "$(cat "/proc/$pid/winpid")" > /dev/null 2>&1
  fi
  kill -TERM -- "-$pid" 2> /dev/null || kill -TERM "$pid" 2> /dev/null
}

cleanup() {
  trap - EXIT
  trap '' INT TERM HUP
  for pid in ${PIDS[@]+"${PIDS[@]}"}; do stop_tree "$pid"; done
  wait 2> /dev/null
  docker rm -f -v "$MONGO_NAME" > /dev/null 2>&1
  [ -z "$WORK" ] || rm -rf "$WORK"
}
trap cleanup EXIT
trap 'exit 130' INT
trap 'exit 143' TERM HUP

wait_for() { # wait_for <name> <log> <test...>
  local name=$1 log=$2
  shift 2
  for _ in $(seq 60); do
    "$@" > /dev/null 2>&1 && return
    sleep 0.5
  done
  [ -f "$log" ] && tail -n 20 "$log" >&2
  fail "$name did not start."
}
step() { # step <what> <command...>: runs it in backend, silent unless it fails
  local what=$1
  shift
  (cd "$BACKEND" && "$@") > "$WORK/step.log" 2>&1 && return
  tail -n 20 "$WORK/step.log" >&2
  fail "$what failed."
}
random_key() { node -e 'console.log(require("node:crypto").randomBytes(32).toString("hex"))'; }

WORK=$(mktemp -d) || exit 1

echo "Starting MongoDB, the back end (port $API_PORT) and the AI service (port $AI_PORT)..."
docker run -d --rm --name "$MONGO_NAME" -p 127.0.0.1::27017 "$MONGO_IMAGE" > "$WORK/step.log" 2>&1 || {
  cat "$WORK/step.log" >&2
  fail "MongoDB did not start."
}
MONGO_PORT=$(docker port "$MONGO_NAME" 27017/tcp | head -n 1)
MONGO_PORT=${MONGO_PORT##*:}
[ -n "$MONGO_PORT" ] || fail "MongoDB has no port."
wait_for "MongoDB" "" docker exec "$MONGO_NAME" mongosh --quiet --eval 'db.runCommand({ ping: 1 })'

# These win over backend/.env: nothing here may reach the shared database, cache or folder.
export MONGODB_URI="mongodb://127.0.0.1:$MONGO_PORT/flows" MONGODB_DB_NAME=flows
export REDIS_URL= NODE_ENV=development PORT="$API_PORT" RATE_LIMIT_ENABLED=false
export SHARED_DIR="$WORK/shared-data"
export AI_PORT AI_SERVICE_URL="http://127.0.0.1:$AI_PORT" AI_BACKEND_URL="http://127.0.0.1:$API_PORT/api/v1"
export SMTP_HOST=localhost SMTP_PORT=1025
# The passwords that the flows log in with.
flow_value() { sed -n "s/^@$2 *= *//p" "$BACKEND/test-flows/$1-test-flow.http" | tr -d '\r' | head -n 1; }
SEED_MANAGER_PASSWORD=$(flow_value planning managerPassword)
SEED_DEV_PASSWORD=$(flow_value orders devPassword)
[ -n "$SEED_MANAGER_PASSWORD" ] && [ -n "$SEED_DEV_PASSWORD" ] || fail "The flows have no passwords."
AI_SERVICE_KEY=$(random_key)
export SEED_MANAGER_PASSWORD SEED_DEV_PASSWORD AI_SERVICE_KEY

mkdir -p "$SHARED_DIR" "$WORK/run/test-flows"
[ ! -d "$ROOT/shared-data" ] || cp -R "$ROOT/shared-data/." "$SHARED_DIR/"
cp "$BACKEND/package.json" "$WORK/run/"
for file in "${FLOWS[@]}"; do
  sed -e "s/localhost:3000/localhost:$API_PORT/g" -e "s/localhost:5000/localhost:$AI_PORT/g" \
    "$file" > "$WORK/run/test-flows/$(basename "$file")"
done

step "Migrations" node --env-file=.env node_modules/migrate-mongo/bin/migrate-mongo.js up
(cd "$BACKEND" && exec node --env-file=.env src/index.js) < /dev/null > "$WORK/api.log" 2>&1 &
PIDS+=("$!")
(cd "$ROOT/ai-scheduling" && exec swipl server.pl) < /dev/null > "$WORK/ai.log" 2>&1 &
PIDS+=("$!")
wait_for "The back end" "$WORK/api.log" curl -sf "http://localhost:$API_PORT/api/v2/health"
wait_for "The AI service" "$WORK/ai.log" is_open "$AI_PORT"
# After the back end, which creates the component types that the menu needs.
step "Seed of the users" node --env-file=.env scripts/seed-dev-users.js --confirm
step "Seed of the menu" node --env-file=.env scripts/seed-ai01-demo.js --confirm

echo "Running ${#FLOWS[@]} flow file(s)..."
(cd "$WORK/run" && exec node "$BACKEND/node_modules/httpyac/bin/httpyac.js" send --all -o short "test-flows/*.http") \
  < /dev/null > "$OUTPUT" 2>&1 &
PIDS+=("$!")
wait "$!"

# httpyac writes the name of a file after its first request, so a request is shown when it ends.
awk 'function show() { if (failures != "") print flow " " title "\n" failures; failures = "" }
     /^=== .* ===/ { show(); title = $0 }
     /^-+ .*\.http/ { n = split($0, path, /[\/\\]/); flow = path[n]; sub(/\.http.*/, ".http", flow) }
     /^✖/ { failures = failures (failures == "" ? "" : "\n") "  " substr($0, 1, 240) }
     END { show() }' "$OUTPUT"
summary=$(grep -E '^[0-9]+ requests processed' "$OUTPUT" | tail -n 1)
echo "${summary:-The flows did not finish.} Full output: backend/test-flows-output.txt"
[[ "$summary" =~ ^([0-9]+)\ requests\ processed\ \(([0-9]+)\ succeeded\)$ ]] &&
  [ "${BASH_REMATCH[1]}" = "${BASH_REMATCH[2]}" ] && [ "${BASH_REMATCH[1]}" != 0 ]

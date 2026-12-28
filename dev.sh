#!/usr/bin/env bash
# Starts the AI service, the back end and the front end together, in one terminal.
#
#   ./dev.sh          back end with "npm run dev"
#   ./dev-flows.sh    back end with "npm run dev:flows" (to run the .http test flows)
#
# Run it with Git Bash, Linux or macOS, from any folder. Ctrl+C stops the three. If one of them
# ends, the others are stopped too, so nothing keeps running unnoticed.

set -m # each service gets its own process group, so it can be stopped with its children

ROOT=$(CDPATH= cd -- "$(dirname -- "${BASH_SOURCE[0]}")" && pwd) || exit 1
BACKEND_SCRIPT=${1:-dev}
NAMES=()
PIDS=()

case "$BACKEND_SCRIPT" in
  dev | dev:flows) ;;
  *)
    echo "Usage: ./dev.sh [dev|dev:flows]" >&2
    exit 2
    ;;
esac

missing=0
need() { # need <what is missing> <how to fix it> <test...>
  local what=$1 fix=$2
  shift 2
  "$@" > /dev/null 2>&1 && return
  echo "Missing: $what. $fix" >&2
  missing=1
}
need "npm" "Install Node.js 22 or later." command -v npm
need "swipl" "Install SWI-Prolog 9 or later and add it to the PATH." command -v swipl
need "backend/.env" "Copy backend/.env.example and adjust it." test -f "$ROOT/backend/.env"
need "backend/node_modules" "Run npm ci in backend." test -d "$ROOT/backend/node_modules"
need "frontend/node_modules" "Run npm ci in frontend." test -d "$ROOT/frontend/node_modules"
[ "$missing" -eq 0 ] || exit 1

prefix() { # prefix <name> <colour>: marks each line with its service
  local line
  while IFS= read -r line || [ -n "$line" ]; do
    printf '\033[%sm%-9s|\033[0m %s\n' "$2" "$1" "$line"
  done
}

start() { # start <name> <colour> <folder> <command...>
  local name=$1 colour=$2 folder=$3
  shift 3
  (cd "$ROOT/$folder" && exec "$@") < /dev/null > >(trap '' INT; prefix "$name" "$colour") 2>&1 &
  NAMES+=("$name")
  PIDS+=("$!")
}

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
  trap '' INT TERM
  echo
  echo "Stopping..."
  for pid in "${PIDS[@]}"; do stop_tree "$pid"; done
  wait 2> /dev/null
}
trap cleanup EXIT
trap 'exit 130' INT
trap 'exit 143' TERM HUP

start ai 35 ai-scheduling ./start-server.sh
start backend 36 backend npm run "$BACKEND_SCRIPT"
start frontend 32 frontend npm run dev

echo "Starting the AI service, the back end ($BACKEND_SCRIPT) and the front end. Ctrl+C stops all."

while true; do
  for i in "${!PIDS[@]}"; do
    if ! kill -0 "${PIDS[$i]}" 2> /dev/null; then
      wait "${PIDS[$i]}"
      echo "The service \"${NAMES[$i]}\" ended (exit code $?). See its messages above." >&2
      exit 1
    fi
  done
  sleep 1
done

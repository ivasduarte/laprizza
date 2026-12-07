#!/usr/bin/env bash
# SYS13 - Backup diário de uma base de dados MongoDB para a cloud.
#
# Uso:
#   laprizza-db-backup.sh [--config FICHEIRO] [--force-new]
#
# Fluxo: mongodump (archive gzip) -> validação local -> cifra com age ->
#        envio com rclone -> verificação do conteúdo remoto -> envio do .sha256.
# Só o .sha256 remoto marca a cópia como validada.
#
# Códigos de saída:
#   0  backup novo validado, ou cópia do dia já validada (outcome=already_present)
#   1  falha (o evento outcome=failure fica no journal)
#   64 erro de utilização ou configuração

set -Eeuo pipefail
umask 077

readonly DEFAULT_CONFIG=/etc/laprizza-backup/backup.conf
readonly EXT=archive.gz.age

CONFIG_FILE="$DEFAULT_CONFIG"
RUN_DIR=""
BACKUP_NAME=""
RCLONE=()
FORCE_NEW=0
RUN_ID=""
STEP="init"
STARTED_EPOCH=$(date +%s)

# Valores lidos da configuração
DB_NAME=""
MONGO_CONFIG=""
AGE_RECIPIENTS_FILE=""
RCLONE_CONFIG_FILE=""
RCLONE_REMOTE=""
WORK_DIR=""
BACKUP_TZ="Europe/Lisbon"
LOG_TAG="laprizza-db-backup"
DUMP_TIMEOUT="3600"
UPLOAD_TIMEOUT="3600"

usage() {
  echo "Uso: $0 [--config FICHEIRO] [--force-new]" >&2
  exit 64
}

# Registo no journald/syslog com severidade; também no terminal quando interativo.
log() {
  local level="$1"; shift
  local msg="run_id=${RUN_ID:-none} db=${DB_NAME:-unknown} $*"
  logger -t "$LOG_TAG" -p "user.${level}" -- "$msg" 2>/dev/null || true
  if [[ -t 2 ]]; then
    printf '%s %-7s %s\n' "$(date --iso-8601=seconds)" "$level" "$msg" >&2
  fi
}

die_config() {
  log err "event=config_error outcome=failure reason=\"$*\""
  exit 64
}

on_error() {
  local rc=$?
  local duration=$(( $(date +%s) - STARTED_EPOCH ))
  log err "event=end outcome=failure step=${STEP} exit_code=${rc} duration_s=${duration}"
  exit 1
}

cleanup() {
  if [[ -n "${RUN_DIR:-}" && -d "$RUN_DIR" ]]; then
    rm -rf -- "$RUN_DIR"
  fi
}

# Lê KEY=VALUE sem fazer source (o ficheiro nunca é executado).
load_config() {
  [[ -r "$CONFIG_FILE" ]] || die_config "configuração ilegível: $CONFIG_FILE"
  local line key value
  while IFS= read -r line || [[ -n "$line" ]]; do
    [[ "$line" =~ ^[[:space:]]*(#|$) ]] && continue
    if [[ ! "$line" =~ ^([A-Z_]+)=(.*)$ ]]; then
      die_config "linha inválida em $CONFIG_FILE: $line"
    fi
    key="${BASH_REMATCH[1]}"
    value="${BASH_REMATCH[2]}"
    value="${value%\"}"; value="${value#\"}"
    case "$key" in
      DB_NAME) DB_NAME="$value" ;;
      MONGO_CONFIG) MONGO_CONFIG="$value" ;;
      AGE_RECIPIENTS_FILE) AGE_RECIPIENTS_FILE="$value" ;;
      RCLONE_CONFIG_FILE) RCLONE_CONFIG_FILE="$value" ;;
      RCLONE_REMOTE) RCLONE_REMOTE="${value%/}" ;;
      WORK_DIR) WORK_DIR="$value" ;;
      BACKUP_TZ) BACKUP_TZ="$value" ;;
      LOG_TAG) LOG_TAG="$value" ;;
      DUMP_TIMEOUT) DUMP_TIMEOUT="$value" ;;
      UPLOAD_TIMEOUT) UPLOAD_TIMEOUT="$value" ;;
      *) die_config "chave desconhecida: $key" ;;
    esac
  done < "$CONFIG_FILE"

  [[ "$DB_NAME" =~ ^[A-Za-z0-9_-]{1,64}$ ]] || die_config "DB_NAME inválido"
  [[ -r "$MONGO_CONFIG" ]] || die_config "MONGO_CONFIG ilegível"
  [[ -s "$AGE_RECIPIENTS_FILE" ]] || die_config "AGE_RECIPIENTS_FILE vazio ou ilegível"
  [[ -r "$RCLONE_CONFIG_FILE" ]] || die_config "RCLONE_CONFIG_FILE ilegível"
  [[ "$RCLONE_REMOTE" =~ ^[A-Za-z0-9_-]+:[A-Za-z0-9._/-]+$ ]] || die_config "RCLONE_REMOTE inválido (esperado remote:caminho)"
  [[ "$WORK_DIR" == /* && -d "$WORK_DIR" && -w "$WORK_DIR" ]] || die_config "WORK_DIR inexistente ou sem escrita"
  [[ "$DUMP_TIMEOUT" =~ ^[0-9]+$ && "$UPLOAD_TIMEOUT" =~ ^[0-9]+$ ]] || die_config "timeouts inválidos"
  [[ -e "/usr/share/zoneinfo/$BACKUP_TZ" ]] || die_config "BACKUP_TZ desconhecido: $BACKUP_TZ"
}

require_tools() {
  local tool
  for tool in mongodump mongorestore age rclone sha256sum gzip flock logger timeout; do
    command -v "$tool" >/dev/null 2>&1 || die_config "ferramenta em falta: $tool"
  done
}

# Devolve 0 se o ficheiro existe no remoto, 1 se não existe, 2 se a listagem falhou.
remote_exists() {
  local out="$RUN_DIR/lsf.out"
  if ! "${RCLONE[@]}" lsf --files-only --include "$1" "$RCLONE_REMOTE/" > "$out"; then
    return 2
  fi
  [[ -s "$out" ]]
}

# Escolhe o nome do ficheiro. Uma cópia validada (com .sha256) nunca é substituída.
# Deixa BACKUP_NAME vazio quando a cópia do dia já está validada e não há --force-new.
choose_name() {
  local day="$1" base candidate n rc
  base="${DB_NAME}_${day}"
  BACKUP_NAME=""

  rc=0; remote_exists "${base}.${EXT}.sha256" || rc=$?
  case $rc in
    0) ;;  # já existe uma cópia validada
    1)
      rc=0; remote_exists "${base}.${EXT}" || rc=$?
      case $rc in
        0) log warning "event=unvalidated_copy_found name=${base}.${EXT} action=replace" ;;
        1) ;;
        *) log err "event=remote_list_failed"; return 1 ;;
      esac
      BACKUP_NAME="${base}.${EXT}"
      return 0
      ;;
    *) log err "event=remote_list_failed"; return 1 ;;
  esac

  [[ $FORCE_NEW -eq 1 ]] || return 0

  for n in $(seq 2 99); do
    candidate="${base}-${n}"
    rc=0; remote_exists "${candidate}.${EXT}.sha256" || rc=$?
    case $rc in
      0) continue ;;
      1) BACKUP_NAME="${candidate}.${EXT}"; return 0 ;;
      *) log err "event=remote_list_failed"; return 1 ;;
    esac
  done
  log err "event=name_exhausted base=${base}"
  return 1
}

main() {
  while [[ $# -gt 0 ]]; do
    case "$1" in
      --config) [[ $# -ge 2 ]] || usage; CONFIG_FILE="$2"; shift 2 ;;
      --force-new) FORCE_NEW=1; shift ;;
      -h|--help) usage ;;
      *) usage ;;
    esac
  done

  load_config
  require_tools
  RCLONE=(rclone --config "$RCLONE_CONFIG_FILE" --retries 3 --low-level-retries 10)

  RUN_ID="$(date -u +%Y%m%dT%H%M%SZ)-$(od -An -N4 -tx4 /dev/urandom | tr -d ' ')"

  exec 9>"$WORK_DIR/.lock"
  if ! flock -n 9; then
    log err "event=locked outcome=failure reason=\"outro backup em curso\""
    exit 1
  fi

  trap on_error ERR
  trap cleanup EXIT

  local day
  day=$(TZ="$BACKUP_TZ" date +%Y%m%d)
  log info "event=start day=${day} remote=${RCLONE_REMOTE} force_new=${FORCE_NEW}"

  RUN_DIR=$(mktemp -d "$WORK_DIR/run.XXXXXX")

  STEP="check_remote"
  choose_name "$day"
  if [[ -z "$BACKUP_NAME" ]]; then
    log info "event=end outcome=already_present name=${DB_NAME}_${day}.${EXT} location=${RCLONE_REMOTE} duration_s=$(( $(date +%s) - STARTED_EPOCH ))"
    exit 0
  fi
  local plain="$RUN_DIR/dump.archive.gz"
  local enc="$RUN_DIR/$BACKUP_NAME"
  local sum="$RUN_DIR/$BACKUP_NAME.sha256"

  STEP="dump"
  timeout "$DUMP_TIMEOUT" mongodump --config="$MONGO_CONFIG" --db="$DB_NAME" \
    --archive="$plain" --gzip --quiet
  [[ -s "$plain" ]] || { log err "event=dump_empty"; false; }

  STEP="validate_local"
  gzip -t "$plain"
  timeout "$DUMP_TIMEOUT" mongorestore --config="$MONGO_CONFIG" --archive="$plain" \
    --gzip --dryRun --nsInclude="${DB_NAME}.*" --quiet

  STEP="encrypt"
  age --encrypt -R "$AGE_RECIPIENTS_FILE" -o "$enc" "$plain"
  rm -f -- "$plain"
  local bytes
  bytes=$(stat -c %s "$enc")

  STEP="checksum"
  ( cd "$RUN_DIR" && sha256sum -- "$BACKUP_NAME" > "$BACKUP_NAME.sha256" )

  STEP="upload"
  timeout "$UPLOAD_TIMEOUT" "${RCLONE[@]}" copyto "$enc" "$RCLONE_REMOTE/$BACKUP_NAME"

  STEP="verify_remote"
  timeout "$UPLOAD_TIMEOUT" "${RCLONE[@]}" check --one-way --download \
    --include "$BACKUP_NAME" "$RUN_DIR" "$RCLONE_REMOTE"

  STEP="mark_validated"
  "${RCLONE[@]}" copyto --immutable "$sum" "$RCLONE_REMOTE/$BACKUP_NAME.sha256"

  STEP="done"
  local sha
  sha=$(cut -d' ' -f1 "$sum")
  log info "event=end outcome=success name=${BACKUP_NAME} location=${RCLONE_REMOTE}/${BACKUP_NAME} bytes=${bytes} sha256=${sha} duration_s=$(( $(date +%s) - STARTED_EPOCH ))"
}

main "$@"
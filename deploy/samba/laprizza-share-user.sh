#!/usr/bin/env bash
# LaPrizza – SYS17: contas da partilha SMB.
#   laprizza-share-user add <user> reader|admin    cria/ativa a conta e pede a password SMB
#   laprizza-share-user role <user> reader|admin   muda o papel e termina as sessões abertas
#   laprizza-share-user revoke <user>              retira o acesso e termina as sessões abertas
#   laprizza-share-user unlock <user>              desbloqueia após demasiadas passwords erradas
#   laprizza-share-user list
# Uma sessão SMB guarda os grupos com que foi aberta: sem a terminar, a mudança não teria efeito.
set -Eeuo pipefail
READERS=lp-share-read
ADMINS=lp-share-admin
MIN_LENGTH=12

die() { echo "ERRO: $*" >&2; exit 1; }
usage() { grep '^#   ' "$0" | sed 's/^#   //' >&2; exit 2; }
log() { logger -t laprizza-share-user -p auth.notice -- "$* by=${SUDO_USER:-root}" || true; echo "$*"; }

require_name() { [[ "${1:-}" =~ ^[a-z][a-z0-9_-]{0,30}$ ]] || die "nome de utilizador inválido"; }
require_account() { pdbedit -L -u "$1" >/dev/null 2>&1 || die "$1 não tem conta SMB"; }
in_group() { id -nG "$1" | tr ' ' '\n' | grep -qx "$2"; }

set_role() {
  local user="$1" target other
  case "$2" in
    reader) target=$READERS other=$ADMINS ;;
    admin)  target=$ADMINS other=$READERS ;;
    *) usage ;;
  esac
  if in_group "$user" "$other"; then gpasswd -d "$user" "$other" >/dev/null; fi
  usermod -aG "$target" "$user"
}

# "-c []" retira a marca de bloqueio (também retiraria a de conta desativada); "-z" limpa as falhas.
unlock_account() { pdbedit -c '[]' -u "$1" >/dev/null 2>&1 && pdbedit -z -u "$1" >/dev/null 2>&1; }

# O root não está sujeito à política do pdbedit, por isso o mínimo é verificado aqui.
set_password() {
  local first second
  read -rsp "Password SMB para $1 (mínimo $MIN_LENGTH caracteres): " first; echo
  read -rsp "Repetir: " second; echo
  [[ "$first" == "$second" ]] || die "as passwords não coincidem"
  [[ ${#first} -ge $MIN_LENGTH ]] || die "password demasiado curta"
  printf '%s\n%s\n' "$first" "$first" | smbpasswd -s -a "$1" >/dev/null
}

session_pids() { smbstatus -p -u "$1" 2>/dev/null | awk '$1 ~ /^[0-9]+$/ { print $1 }' | sort -u; }

end_sessions() {
  local pid
  for pid in $(session_pids "$1"); do
    smbcontrol "$pid" shutdown || true
  done
  for _ in 1 2 3 4 5; do
    [[ -z "$(session_pids "$1")" ]] && return 0
    sleep 1
  done
  die "ainda há sessões abertas de $1 (ver: smbstatus -u $1)"
}

[[ $EUID -eq 0 ]] || die "correr com sudo"
case "${1:-}" in
  add)
    [[ $# -eq 3 && "$3" =~ ^(reader|admin)$ ]] || usage
    require_name "$2"
    # Quem já tem conta Linux (administradores, SYS05) usa a mesma; a password SMB é separada.
    if id "$2" >/dev/null 2>&1; then
      [[ "$(id -u "$2")" -ge 1000 ]] || die "$2 é uma conta de sistema"
    else
      useradd --no-create-home --shell /usr/sbin/nologin "$2"
    fi
    set_password "$2"
    smbpasswd -e "$2" >/dev/null
    unlock_account "$2"
    set_role "$2" "$3"
    end_sessions "$2"
    log "ADD user=$2 role=$3"
    ;;
  role)
    [[ $# -eq 3 ]] || usage
    require_name "$2"; require_account "$2"
    set_role "$2" "$3"
    end_sessions "$2"
    log "ROLE user=$2 role=$3"
    ;;
  revoke)
    [[ $# -eq 2 ]] || usage
    require_name "$2"; require_account "$2"
    smbpasswd -d "$2" >/dev/null
    for group in $READERS $ADMINS; do
      if in_group "$2" "$group"; then gpasswd -d "$2" "$group" >/dev/null; fi
    done
    end_sessions "$2"
    log "REVOKE user=$2"
    ;;
  unlock)
    [[ $# -eq 2 ]] || usage
    require_name "$2"; require_account "$2"
    in_group "$2" $READERS || in_group "$2" $ADMINS || die "$2 foi revogado: usar add"
    unlock_account "$2"
    log "UNLOCK user=$2"
    ;;
  list)
    printf '%-20s %-8s %s\n' USER ROLE SMB
    pdbedit -L -w | while IFS=: read -r user _ _ _ flags _; do
      role=none
      if in_group "$user" $READERS; then role=reader; fi
      if in_group "$user" $ADMINS; then role=admin; fi
      state=active
      [[ "$flags" == *D* ]] && state=disabled
      [[ "$flags" == *L* ]] && state=locked
      printf '%-20s %-8s %s\n' "$user" "$role" "$state"
    done
    ;;
  *) usage ;;
esac

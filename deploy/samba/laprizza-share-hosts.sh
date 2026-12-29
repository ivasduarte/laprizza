#!/usr/bin/env bash
# LaPrizza – SYS17: gera o "hosts allow" do Samba a partir da allowlist da SYS03.
# Lê só a última configuração válida (já validada pelo laprizza-allowlist-apply.sh), por isso um
# ficheiro inválido na SYS03 também não altera o Samba.
# Corre como root, chamado pelo laprizza-share-hosts.service quando a allowlist muda.
set -Eeuo pipefail
LAST_VALID="${LAST_VALID:-/var/lib/laprizza/allowlist/last-valid.conf}"
HOSTS_INCLUDE="${HOSTS_INCLUDE:-/etc/samba/laprizza-hosts.conf}"
RELOAD_CMD="${RELOAD_CMD:-smbcontrol smbd reload-config}"

log() { logger -t laprizza-share-hosts -p "auth.$1" -- "$2" || true; echo "$2" >&2; }

entries="$(grep -vE '^[[:space:]]*(#|$)' "$LAST_VALID" 2>/dev/null | tr '\n' ' ' || true)"
if [[ -z "${entries// /}" ]]; then
  log err "REJECTED: sem redes em $LAST_VALID; mantida a configuração anterior"
  exit 1
fi

tmp="$(mktemp)"; trap 'rm -f "$tmp"' EXIT
{
  echo "# Gerado da SYS03 – NÃO EDITAR. Alterar com: sudo laprizza-allowlist-edit"
  echo "hosts allow = 127.0.0.1 ::1 ${entries% }"
} >"$tmp"

if cmp -s "$tmp" "$HOSTS_INCLUDE"; then
  log info "UNCHANGED: ${entries% }"
  exit 0
fi
install -m 644 "$tmp" "$HOSTS_INCLUDE"
# Na instalação o smbd pode ainda não estar a correr: lê o ficheiro ao arrancar.
$RELOAD_CMD || log warning "smbd não recarregou; aplica-se no próximo arranque"
log info "APPLIED: ${entries% }"

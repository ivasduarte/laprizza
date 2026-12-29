#!/usr/bin/env bash
# =============================================================================
# LaPrizza – instalação da SYS17 na VM de staging (como root, a partir do repositório):
#   sudo ./deploy/samba/install.sh
# É idempotente. Não cria contas: usar depois "sudo laprizza-share-user add <user> reader|admin".
# =============================================================================
set -Eeuo pipefail
trap 'echo "ERRO na linha $LINENO: $BASH_COMMAND" >&2' ERR
HERE="$(cd "$(dirname "$0")" && pwd)"
SHARED_DIR=/srv/laprizza-shared

[[ $EUID -eq 0 ]] || { echo "Correr com sudo." >&2; exit 1; }
id deploy >/dev/null || { echo "Falta o utilizador deploy (SYS01)." >&2; exit 1; }
[[ -d "$SHARED_DIR" ]] || { echo "Falta $SHARED_DIR (SYS04)." >&2; exit 1; }
[[ -s /var/lib/laprizza/allowlist/last-valid.conf ]] || { echo "Falta a allowlist da SYS03." >&2; exit 1; }
[[ -f /opt/laprizza/current/src/domain/shared-resources/shared-resources.domain.js ]] \
  || { echo "Falta a versão publicada do back end (SYS01)." >&2; exit 1; }

echo "1/6 Pacotes"
command -v smbd >/dev/null && command -v smbclient >/dev/null \
  || { apt-get update; DEBIAN_FRONTEND=noninteractive apt-get install -y samba smbclient; }

echo "2/6 Grupos, scripts e quarentena"
getent group lp-share-read >/dev/null || groupadd --system lp-share-read
getent group lp-share-admin >/dev/null || groupadd --system lp-share-admin
install -d -m 755 /opt/laprizza/bin
install -d -m 755 /var/lib/laprizza
install -d -m 700 -o deploy -g deploy /var/lib/laprizza/share-quarantine
install -m 755 "$HERE/laprizza-share-hosts.sh" "$HERE/laprizza-share-guard.mjs" /opt/laprizza/bin/
install -m 755 "$HERE/laprizza-share-user.sh" /usr/local/sbin/laprizza-share-user

echo "3/6 Configuração do Samba"
testparm -s "$HERE/smb.conf" >/dev/null 2>&1 || { echo "smb.conf inválido (testparm)." >&2; exit 1; }
[[ -f /etc/samba/smb.conf.before-sys17 || ! -f /etc/samba/smb.conf ]] \
  || cp -p /etc/samba/smb.conf /etc/samba/smb.conf.before-sys17
install -m 644 "$HERE/smb.conf" /etc/samba/smb.conf
/opt/laprizza/bin/laprizza-share-hosts.sh

echo "4/6 Política de passwords: mínimo de 12 caracteres; 5 falhas bloqueiam 30 minutos"
pdbedit -P "min password length" -C 12 >/dev/null
pdbedit -P "bad lockout attempt" -C 5 >/dev/null
pdbedit -P "lockout duration" -C 30 >/dev/null
pdbedit -P "reset count minutes" -C 30 >/dev/null

echo "5/6 Registos (90 dias)"
install -m 644 "$HERE/rsyslog-laprizza-share.conf" /etc/rsyslog.d/30-laprizza-share.conf
install -m 644 "$HERE/logrotate-laprizza-share" /etc/logrotate.d/laprizza-share
rsyslogd -N1 >/dev/null 2>&1 || { echo "Configuração do rsyslog inválida." >&2; exit 1; }
systemctl restart rsyslog

echo "6/6 Serviços"
install -m 644 "$HERE"/laprizza-share-{guard,hosts}.service "$HERE/laprizza-share-hosts.path" /etc/systemd/system/
systemctl daemon-reload
systemctl disable --now nmbd >/dev/null 2>&1 || true   # NetBIOS não é usado
systemctl enable smbd laprizza-share-guard.service laprizza-share-hosts.path
systemctl restart smbd laprizza-share-guard.service laprizza-share-hosts.path

echo
echo "Instalado. Contas: sudo laprizza-share-user add <user> reader|admin"

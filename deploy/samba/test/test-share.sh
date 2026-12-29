#!/usr/bin/env bash
# Testes de aceitação da SYS17 contra a partilha instalada (precisa de smbclient e da VPN):
#   READER_AUTH=~/reader.auth ADMIN_AUTH=~/admin.auth bash deploy/samba/test/test-share.sh [host]
# Cada ficheiro .auth (modo 600, fora do repositório) tem duas linhas:
#   username = <user>
#   password = <password SMB>
set -uo pipefail
HOST="${1:-10.9.22.22}"
SHARE="//$HOST/laprizza"
: "${READER_AUTH:?indicar o ficheiro do leitor}" "${ADMIN_AUTH:?indicar o ficheiro do administrador}"
PASS=0; FAIL=0
T="$(mktemp -d)"; trap 'rm -rf "$T"' EXIT
ID="sys17-$$"
echo "teste SYS17" >"$T/ok.txt"
echo "password: exemplo" >"$T/bad.txt"

smb() { smbclient "$SHARE" -A "$1" -c "$2" 2>&1; }
check() { # descrição, padrão esperado, saída
  if grep -qE "$2" <<<"$3"; then PASS=$((PASS+1)); echo "ok   - $1"
  else FAIL=$((FAIL+1)); echo "FAIL - $1"; sed 's/^/       /' <<<"$3"; fi
}

check "anonymous access is denied"      'ACCESS_DENIED|LOGON_FAILURE' "$(smbclient "$SHARE" -N -c ls 2>&1)"
check "admin creates a file"            'putting file'  "$(smb "$ADMIN_AUTH" "put $T/ok.txt $ID.txt")"
check "reader lists the share"          "$ID.txt"       "$(smb "$READER_AUTH" ls)"
check "reader downloads a file"         'getting file'  "$(smb "$READER_AUTH" "get $ID.txt $T/copy.txt")"
check "downloaded content is the same"  same            "$(cmp -s "$T/ok.txt" "$T/copy.txt" && echo same)"
check "reader cannot create"            'ACCESS_DENIED' "$(smb "$READER_AUTH" "put $T/ok.txt $ID-r.txt")"
check "reader cannot replace"           'ACCESS_DENIED' "$(smb "$READER_AUTH" "put $T/ok.txt $ID.txt")"
check "reader cannot rename"            'ACCESS_DENIED' "$(smb "$READER_AUTH" "rename $ID.txt $ID-r.txt")"
check "reader cannot delete"            'ACCESS_DENIED' "$(smb "$READER_AUTH" "del $ID.txt")"
check "vetoed type is refused"          'NT_STATUS_'    "$(smb "$ADMIN_AUTH" "put $T/ok.txt $ID.csv")"
smb "$ADMIN_AUTH" "put $T/bad.txt $ID-bad.txt" >/dev/null
sleep 12
check "restricted content is removed"   'NO_SUCH_FILE|NOT_FOUND' "$(smb "$READER_AUTH" "ls $ID-bad.txt")"
check "valid file stays"                "$ID.txt"       "$(smb "$READER_AUTH" ls)"
check "admin deletes a file"            'NO_SUCH_FILE|NOT_FOUND' "$(smb "$ADMIN_AUTH" "del $ID.txt; ls $ID.txt")"

echo; echo "$PASS passed, $FAIL failed"
[[ $FAIL -eq 0 ]]

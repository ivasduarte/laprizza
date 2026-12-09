# ASIST - Sprint 3 Report

LaPrizza - LEI-ISEP 5th Semester Integrative Project 2026/27 - Team 1, class 3DI.

## Contents

- [SYS13 – Scheduled Cloud Database Backups](#sys13--scheduled-cloud-database-backups)
- [SYS16 – Key-Based Administrative SSH Access](#sys16--key-based-administrative-ssh-access)

---

## SYS13 – Scheduled Cloud Database Backups

Done by: 1241229

Requirement: automated cloud backups of every authoritative database, run by a scheduler such as cron or a systemd timer; base file name `<db-name>_yyyymmdd` with a documented extension, and same-day reruns must not silently destroy a validated retained copy; start, end, location and outcome logged with timestamps; cloud credentials outside version control and restricted access to the encrypted copies; configuration/identity material included or its separate recovery documented; transfer success validated (Sprint 3 User Stories v1.0, p. 25).

The backup runs on the production VM (`vs944`) and copies the production database `laprizza_prod` to Backblaze B2. It cannot run on the database server (`10.9.22.16`), which is a DEI template without SSH. `laprizza_prod` is the only authoritative database: staging (`laprizza`) holds test data that the migrations and seeds recreate, and the Prolog service keeps no state.

### Overview

```mermaid
flowchart LR
    timer["laprizza-db-backup.timer<br/>(vs944)"] --> script["laprizza-db-backup.sh"]
    script -- "mongodump (read-only user)" --> db[("MongoDB 10.9.22.16<br/>laprizza_prod")]
    script -- "encrypted copy + checksum" --> b2[("Backblaze B2 (EU)<br/>laprizza-backups/prod/")]
    script -- "events" --> log["journal"]
```

### Location

| Item | Value |
|---|---|
| VM | `vs944` (production) |
| Database | `laprizza_prod` on `10.9.22.16:27017` |
| Script | `/usr/local/bin/laprizza-db-backup.sh` (`root:root`, `755`); repository `deploy/backup/laprizza-db-backup.sh` |
| Service / timer | `/etc/systemd/system/laprizza-db-backup.service`, `laprizza-db-backup.timer` |
| Runs as | system user `laprizza-backup` (no login shell) |
| Configuration | `/etc/laprizza-backup/` (`root:laprizza-backup`, `750`; files `640`); examples in `deploy/backup/*.example` |
| Temporary files | `/var/lib/laprizza-backup` (`700`, removed at the end of each run) |
| Cloud | Backblaze B2, region EU Central, bucket `laprizza-backups`, folder `prod/` |

Installing it (once, on the VM):

```bash
sudo apt-get install -y mongodb-database-tools age rclone
sudo useradd --system --no-create-home --shell /usr/sbin/nologin laprizza-backup
sudo install -m 755 deploy/backup/laprizza-db-backup.sh /usr/local/bin/
sudo install -m 644 deploy/backup/laprizza-db-backup.{service,timer} /etc/systemd/system/
sudo install -d -m 750 -o root -g laprizza-backup /etc/laprizza-backup
# backup.conf, mongo.yaml, rclone.conf, age-recipients.txt: 640 root:laprizza-backup, from the *.example files
sudo systemctl daemon-reload
sudo systemctl enable --now laprizza-db-backup.timer
```

### Schedule and file naming

| Item | Value |
|---|---|
| Schedule | Daily at 03:30 (`OnCalendar=*-*-* 03:30:00`), `Persistent=true`: a run missed while the VM was off runs at the next boot |
| File | `<db-name>_yyyymmdd.archive.gz.age`, e.g. `laprizza_prod_20261205.archive.gz.age` (date in `Europe/Lisbon`) |
| Extension | `.archive.gz.age`: MongoDB archive (`mongodump --archive`), gzip-compressed, encrypted with `age` |
| Checksum | `<file>.sha256`, uploaded only after the copy is validated. A copy with its `.sha256` is a **validated copy** |
| Same-day rerun | The day's validated copy is found and the run stops with `outcome=already_present`: nothing is uploaded or replaced |
| Extra copy on purpose | `laprizza-db-backup.sh --force-new` → `<db-name>_yyyymmdd-2.archive.gz.age`, `-3`, … |
| Manual run | `sudo systemctl start laprizza-db-backup.service` |

### Permissions

| Actor | MongoDB | Cloud (`laprizza-backups/prod/`) | Encrypted copies |
|---|---|---|---|
| `laprizza-backup` (the service) | `laprizza_backup_prod` (defined in `laprizza_prod`): `read` on `laprizza_prod` only | B2 key limited to `prod/`: `listBuckets`, `listFiles`, `readFiles`, `writeFiles`; **no `deleteFiles`** | Encrypts with the `age` public keys; cannot decrypt |
| Team administrators (2) | – | B2 console / master key | Decrypt with their `age` private key (team password manager) |
| Other VM accounts | – | Cannot read `/etc/laprizza-backup` | – |

- Credentials are outside version control: the MongoDB password is in `/etc/laprizza-backup/mongo.yaml` (read with `--config`, never on the command line) and the B2 key in `/etc/laprizza-backup/rclone.conf` (Backblaze B2 through its S3 interface). The repository has only the `*.example` files.
- The bucket is private and has default encryption. Copies are encrypted with `age` before leaving the VM, so neither the provider nor someone with access to the VM or the B2 key can read them.
- The bucket keeps all versions and the key has no `deleteFiles`, so the VM cannot destroy any copy: an upload with an existing name creates a new version, a delete only adds a hide marker, and deleting any version is refused (`AccessDenied`, 403).

### Configuration and identity material

The application users, roles and settings are stored in `laprizza_prod`, so every dump includes them. The rest is recovered separately:

| Material | Kept in | Recovery |
|---|---|---|
| Code, nginx, systemd units | Git repository | Deploy scripts (SYS01) |
| `/opt/laprizza/.env`, `deploy.conf` | Team secrets | Recreate from the `.example` files and the secrets |
| MongoDB users | `laprizza_prod_app` in the `admin` database, `laprizza_backup_prod` in `laprizza_prod` (`10.9.22.16`) | `laprizza_prod_app`: `createUser` as in `production-environment.md` §2; `laprizza_backup_prod`: created with `laprizza_prod_app` (`dbOwner` on `laprizza_prod`), role `read` on `laprizza_prod` |
| `/etc/laprizza-backup/*` | Team secrets | Reinstall from `deploy/backup/*.example` |
| `age` private keys | Team password manager (two members) | Required to decrypt any backup |
| Backblaze B2 master key | Team secrets | Recreate the VM key |

### Transfer validation

1. Before upload: `gzip -t` and `mongorestore --dryRun` on the archive.
2. Encryption with `age`; upload with `rclone copyto`.
3. `rclone check --download` compares the cloud copy with the local file byte by byte.
4. Only if step 3 passes is `<file>.sha256` uploaded. Otherwise the run ends with `outcome=failure step=verify_remote` and the copy stays unvalidated (the next run replaces it).

### Audit

Each run writes `key=value` lines to the journal with the tag `laprizza-db-backup`; the journal adds the timestamp and the severity:

```
run_id=20261205T033012Z-1a2b3c4d db=laprizza_prod event=start day=20261205 remote=laprizza-b2:laprizza-backups/prod force_new=0
run_id=20261205T033012Z-1a2b3c4d db=laprizza_prod event=end outcome=success name=laprizza_prod_20261205.archive.gz.age location=laprizza-b2:laprizza-backups/prod/laprizza_prod_20261205.archive.gz.age bytes=… sha256=… duration_s=…
```

| Field | Values |
|---|---|
| `event` | `start`, `end`, `unvalidated_copy_found`, `remote_list_failed`, `locked`, `config_error` |
| `outcome` | `success`, `already_present`, `failure` |
| `step` (on failure) | `check_remote`, `dump`, `validate_local`, `encrypt`, `checksum`, `upload`, `verify_remote`, `mark_validated` |
| `location` | Cloud path of the copy |
| Severity | `info` (success), `warning` (unvalidated copy replaced), `err` (failure) |

- Passwords, keys and the database contents are never logged.

```bash
journalctl -t laprizza-db-backup --since today       # every run
journalctl -t laprizza-db-backup -p err              # failures only
```

### Tests

| Test | What it covers |
|---|---|
| First run | Dump, validation, encryption, upload, transfer check, `.sha256`, log of start/end/location/outcome |
| Same-day rerun | `already_present`; the validated copy is not replaced |
| `--force-new` | Extra copy `_yyyymmdd-2`; the first one is kept |
| Wrong MongoDB password | `outcome=failure step=dump`, severity `err`, nothing uploaded |
| Invalid B2 key | `outcome=failure step=check_remote` |
| Delete with the VM key | A plain delete only hides the files; deleting any version is refused (`AccessDenied`, 403) and every version remains |
| Download, checksum and decrypt on a laptop | The copy is intact and can be decrypted only with an `age` private key |

### Evidence

Screenshots in `docs/sys-admin/sprint-3/img/sys13/`.

| # | Acceptance criterion | Evidence | How to obtain it |
|---|---|---|---|
| 1 | Restricted access to the encrypted copies (cloud) | Figures 1a, 1b | B2 console, **Buckets**: `laprizza-backups` Private, encryption enabled, "Keep all versions", endpoint `s3.eu-central-003`; on the administrator laptop: `b2 key list --long` (key `laprizza-backup-prod` limited to `prod/`, without `deleteFiles`) |
| 2 | Cloud credentials outside version control; restricted access (VM and database) | Figure 2 | On `vs944`: `sudo ls -la /etc/laprizza-backup` (`root laprizza-backup`, `750`/`640`); `sudo -u deploy git -C /opt/laprizza/repo ls-tree --name-only origin/main deploy/backup/` (only the script, units and `*.example`); `connectionStatus` of `laprizza_backup_prod` with `authSource=laprizza_prod` (only `read` on `laprizza_prod`) |
| 3 | Authoritative database backed up; start, end, location and outcome logged; file name `<db-name>_yyyymmdd` with documented extension | Figure 3 | `sudo systemctl start laprizza-db-backup.service`; `sudo journalctl -t laprizza-db-backup -n 2 -o short-iso` (`event=start`, `event=end outcome=success` with name, location, bytes, sha256); `rclone lsl` of `prod/` (`laprizza_prod_<date>.archive.gz.age` and `.sha256`) |
| 4 | Scheduler | Figure 4 | `systemctl list-timers laprizza-db-backup.timer` and `systemctl cat laprizza-db-backup.timer` (`OnCalendar`, `Persistent=true`) |
| 5 | Same-day rerun does not destroy the validated copy | Figure 5 | Start the service again → `outcome=already_present`; run the script with `--force-new` → new `_<date>-2` copy; `rclone lsl` shows the first copy unchanged |
| 6 | Outcome logged on failure | Figure 6 | Wrong password in `mongo.yaml` and run with `--force-new` (the day's validated copy already existed, so a normal run stops before the dump); invalid secret in `rclone.conf` and start the service (both restored afterwards); `sudo journalctl -t laprizza-db-backup -p err -o short-iso` → `outcome=failure step=dump`, `event=remote_list_failed` and `outcome=failure step=check_remote` |
| 7 | Restricted access to the encrypted copies (the VM cannot delete) | Figure 7 | With the VM key: `rclone delete --s3-versions laprizza-b2:laprizza-backups/prod` → `AccessDenied: not entitled` (403) for every version; `rclone lsl --s3-versions` afterwards lists every copy |
| 8 | Transfer validated; copy recoverable | Figure 8 | On an administrator PC, after downloading the latest copy and its `.sha256` from the B2 console: `sha256sum -c` → OK; `age -d -i <private key> <file> \| gzip -t` → `DECIFRA OK` |

**Figure 1a – Restricted access to the encrypted copies (cloud)**

![Figure 1a](img/sys13/01-b2-bucket.png)

**Figure 1b – Restricted access to the encrypted copies (cloud)**

![Figure 1b](img/sys13/01-cloud-access.png)

**Figure 2 – Cloud credentials outside version control; restricted access (VM and database)**

![Figure 2](img/sys13/02-vm-credentials.png)

**Figure 3 – Authoritative database backed up; start, end, location and outcome logged; file name `<db-name>_yyyymmdd` with documented extension**

![Figure 3](img/sys13/03-first-run.png)

**Figure 4 – Scheduler**

![Figure 4](img/sys13/04-timer.png)

**Figure 5 – Same-day rerun does not destroy the validated copy**

![Figure 5](img/sys13/05-same-day-rerun.png)

**Figure 6 – Outcome logged on failure**

![Figure 6](img/sys13/06-failures.png)

**Figure 7 – Restricted access to the encrypted copies (the VM cannot delete)**

![Figure 7](img/sys13/07-delete-denied.png)

**Figure 8 – Transfer validated; copy recoverable**

![Figure 8](img/sys13/08-decrypt.png)

### Traceability

| Acceptance criterion | Where |
|---|---|
| Scheduler; every authoritative database | Location, Schedule and file naming; evidence 3 and 4 |
| `<db-name>_yyyymmdd` with documented extension; same-day reruns do not destroy a validated copy | Schedule and file naming; evidence 3 and 5 |
| Log start, end, location and outcome with timestamps | Audit; evidence 3 and 6 |
| Cloud credentials outside version control; restricted access to encrypted copies | Permissions; evidence 1, 2 and 7 |
| Configuration/identity material or its separate recovery | Configuration and identity material |
| Validate transfer success | Transfer validation; evidence 3 and 8 |

### Known limitations

| Limitation | Impact | Mitigation |
|---|---|---|
| The database server is shared with staging | A server failure stops production; the backup protects the data, not the availability | Restore into a new server (SYS09, SYS18) |
| The VM key can hide files (a delete through the S3 interface adds a hide marker) | Hidden copies disappear from normal listings, although every version is kept | Remove the hide marker in the B2 console; the next scheduled run uploads a new visible copy |
| Copies accumulate until the retention policy exists | Cloud storage grows by one file per day | SYS14 (7 daily, 4 weekly, 12 monthly), with a separate key that can delete |
| A failure is visible only in the journal | Nobody is warned at the time | SYS15 alerts read the `err` events |
| Losing both `age` private keys makes every copy unreadable | No recovery possible | Two holders; checked during the SYS09 exercise |

### Related

- [SYS08 - Backup Strategy and Recovery Validation](../backup-strategy/backup-strategy.md): daily backup of the shared folder and `.env`.
- [Production environment](../production-environment.md): `vs944`, the database server and its users.
- SYS14 (retention), SYS15 (alerts) and SYS18 (restore validation) use these copies and log events.

---

## SYS16 – Key-Based Administrative SSH Access

Done by: 1241229

Requirement: SSH password and keyboard-interactive password authentication disabled, with individually authorized public keys or SSH certificates required; the change reconciled with the Sprint 2 login windows, failure monitoring and MFA, so that MFA after a failed attempt uses a separate non-password factor instead of the account password; permitted and denied access tested from a separate session before the working administrative session is closed; recovery access and key revocation documented; institutional network restrictions and administrative audit evidence retained (Sprint 3 User Stories v1.0, pp. 26–27).

It applies to the staging back-end VM `laprizza-backend` (`vs534`, `10.9.22.22`), the VM with the SYS05 login window, failure monitoring and MFA ([ssh-security.md](../sprint-2/ssh-security.md)) and the SYS02 SSH network rule. Before SYS16, sshd accepted the account password through keyboard-interactive (PAM), and a key was optional.

### Overview

```mermaid
flowchart TD
    A["SSH attempt"] --> B{"Source in 10.8.0.0/16 or 10.9.0.0/16<br/>and user in ssh-admins?"}
    B -- no --> X["Denied"]
    B -- yes --> C{"Key in ~/.ssh/authorized_keys<br/>and not in /etc/ssh/revoked_keys?"}
    C -- no --> X
    C -- yes --> D{"TOTP code valid?"}
    D -- no --> F["pam_faillock counts the failure<br/>4th consecutive: e-mail + ssh-alerts.log"] --> X
    D -- yes --> E{"pam_time: 08:00-22:00?"}
    E -- no --> X
    E -- yes --> OK["Session opened; failure count cleared"]
```

### Location

| Item | Value |
|---|---|
| VM | `laprizza-backend` (`vs534`, `10.9.22.22`), staging, Ubuntu 24.04, OpenSSH 9.6p1 |
| SSH daemon | `/etc/ssh/sshd_config.d/10-sys05.conf` (two lines added); `99-laprizza.conf` (SYS02) unchanged |
| PAM | `/etc/pam.d/sshd` (`auth` phase changed) |
| Authorized keys | `~/.ssh/authorized_keys` of each administrator, one key per device |
| Revoked keys | `/etc/ssh/revoked_keys` (`root:root`, `644`) |
| Failure count and alert | `pam_faillock` and `/usr/local/sbin/ssh-alert.sh` (SYS05, unchanged) |
| Previous configuration | `/root/sys16-backup/` (`sshd_config.d` and `/etc/pam.d/sshd` before SYS16) |

Configured by hand on the VM, with a second SSH session open: sshd first, then PAM, so PAM is never the only factor.

### SSH configuration

Added to `/etc/ssh/sshd_config.d/10-sys05.conf`:

```conf
AuthenticationMethods publickey,keyboard-interactive:pam
RevokedKeys /etc/ssh/revoked_keys
```

Effective configuration (`sudo sshd -T`): `passwordauthentication no`, `kbdinteractiveauthentication yes`, `authenticationmethods publickey,keyboard-interactive:pam`, `permitrootlogin no`, `allowgroups ssh-admins`, `allowusers *@10.8.0.0/16 *@10.9.0.0/16`.

- Every login starts with an individually authorized key. `keyboard-interactive` is only the second step and only asks for the TOTP code.
- `/etc/ssh/revoked_keys` must exist: sshd refuses every key if the file is missing.

PAM `auth` phase (`/etc/pam.d/sshd`, `@include common-auth` stays commented):

```conf
auth [success=3 default=ignore] pam_google_authenticator.so
auth [default=ignore]           pam_faillock.so authfail
auth optional                   pam_exec.so quiet /usr/local/sbin/ssh-alert.sh
auth requisite                  pam_deny.so
auth [default=ignore]           pam_faillock.so authsucc
auth required                   pam_permit.so
```

- `pam_unix` (the account password) was replaced by `pam_google_authenticator`: the account password is never accepted over SSH.

### Reconciliation with SYS05

| Control | SYS05 (Sprint 2) | SYS16 |
|---|---|---|
| Password over SSH | Validated by PAM through keyboard-interactive | Never asked |
| Key | Optional | Mandatory first step |
| MFA | TOTP after a failed password | TOTP on every login, after the key: a separate non-password factor, so also after a failed attempt |
| Login window 08:00–22:00 | `pam_time`, account phase | Unchanged; applies to every login |
| Failure monitoring | `pam_faillock` counted wrong passwords | `pam_faillock` counts wrong TOTP codes; refused keys are logged by sshd (`Failed publickey`, with the fingerprint) |
| Alert after more than 3 consecutive failures | `ssh-alert.sh`: e-mail + `ssh-alerts.log` | Unchanged |
| Counter reset | Valid TOTP (`authsucc`) | Valid TOTP (`authsucc`) |

- `ssh-no-failures.sh` is no longer called (TOTP is always required).

### Keys and revocation

- Each administrator has their own account (SYS05) and their own keys in `~/.ssh/authorized_keys`, one per device. Logins are attributable by the key fingerprint in the log (`Partial publickey for <user> … SHA256:…`).
- Adding a key: `sudo nano /home/<user>/.ssh/authorized_keys` (one line per key, comment `<user>@<device>`).
- Revoking a key:
  1. Remove its line from `/home/<user>/.ssh/authorized_keys`.
  2. Add the same line to `/etc/ssh/revoked_keys` (`sudo nano /etc/ssh/revoked_keys`), so it is refused even if added again.
  3. If the device was lost or compromised, end open sessions: `sudo pkill -KILL -u <user>`.
- Administrator leaving the team: revoke their keys, `sudo gpasswd -d <user> ssh-admins`, `sudo usermod -L -e 1 <user>`.
- Check the fingerprints: `sudo ssh-keygen -lf /home/<user>/.ssh/authorized_keys`.

### Recovery access

| Situation | Recovery |
|---|---|
| An administrator lost their key | Another administrator adds the new key to their `authorized_keys` |
| An administrator lost their TOTP phone | Another administrator enrols them again (`google-authenticator` as that user) |
| No administrator can log in over SSH | DEI console of the VM ([ADR-0038](../../adr/0038-ssh-restricted-to-approved-networks-with-allowusers.md)) with the account password, which still works locally (only SSH stopped accepting it); then restore the previous configuration |
| Any change to sshd or PAM | Keep a second session open; `sudo sshd -t` before `sudo systemctl reload ssh` |

Restoring the SYS05 configuration (from an open session or the console):

```bash
sudo cp -a /root/sys16-backup/sshd_config.d/10-sys05.conf /etc/ssh/sshd_config.d/
sudo cp -a /root/sys16-backup/sshd /etc/pam.d/sshd
sudo sshd -t && sudo systemctl reload ssh
```

### Audit

| Record | Where | Content | Retention |
|---|---|---|---|
| Logins and refusals | `/var/log/auth.log`, `journalctl -u ssh` | User, source address, method and key fingerprint (`Partial publickey`, `Accepted keyboard-interactive/pam`, `Failed publickey`), `revoked by file`, `not allowed because not listed in AllowUsers` | 90 days (SYS05) |
| Failure counts | `/var/lib/faillock` | Consecutive TOTP failures per user | 24 h or reset (SYS05) |
| Alerts | `/var/log/ssh-alerts.log` and e-mail | Timestamp, user, address, number of failures | 90 days (SYS05) |
| Administrative actions | `/var/log/auth.log` (`sudo`) | Who edited the key files and the configuration | 90 days |

- The institutional network restriction is unchanged: `99-laprizza.conf` keeps `AllowUsers *@10.8.0.0/16 *@10.9.0.0/16` (SYS02), so SSH is only reachable from the ISEP VPN and the DEI network.

### Tests

| Test | What it covers |
|---|---|
| Key + valid TOTP | Session opens; fingerprint in the log |
| Password only (`PubkeyAuthentication=no`) | `Permission denied (publickey)`: no password method offered |
| Unregistered key | Refused (`Failed publickey`) |
| Valid key, wrong TOTP | Refused and counted by `pam_faillock` |
| Four wrong TOTP codes | One line in `ssh-alerts.log` and one e-mail; valid TOTP afterwards clears the count |
| Login outside the window | Refused by `pam_time` even with key and TOTP (`Connection closed`) |
| Revoked key | Refused (`revoked by file /etc/ssh/revoked_keys`) |
| Source outside the approved networks | Refused by `AllowUsers` (SYS02) |

### Evidence

Screenshots in `docs/sys-admin/sprint-3/img/sys16/`. Client commands run from a PC on the ISEP VPN (`10.8.185.166`).

| # | Acceptance criterion | Evidence | How to obtain it |
|---|---|---|---|
| 1 | Password and keyboard-interactive password authentication disabled | Figure 1 | On the VM: `sudo sshd -T \| grep -Ei '^(passwordauthentication\|kbdinteractiveauthentication\|authenticationmethods\|revokedkeys\|permitrootlogin\|allowgroups\|allowusers) '` (`passwordauthentication no`, `authenticationmethods publickey,keyboard-interactive:pam`); `sudo grep -nE '^(auth\|# ?@include common-auth)' /etc/pam.d/sshd` (no `pam_unix`, `common-auth` commented) |
| 2 | Password refused | Figure 2 | `ssh -o PubkeyAuthentication=no -o PreferredAuthentications=password,keyboard-interactive diogo@10.9.22.22` → `Permission denied (publickey).` without a password prompt |
| 3 | Individually authorized keys | Figure 3 | `getent group ssh-admins` (`iva`, `joao`, `goncalo`, `diogo`); `sudo ssh-keygen -lf /home/<user>/.ssh/authorized_keys` for each administrator (one key per device, e.g. `diogo@laprizza`, `diogo-desktop@laprizza`) |
| 4 | Permitted access tested from a separate session before closing the working session | Figure 4 | Working session left open (left); in a second terminal (right) `ssh diogo@10.9.22.22` → `Verification code:` → session, `hostname; whoami`; in the working session `sudo journalctl -u ssh -n 8 -o short-iso` → `Partial publickey for diogo … SHA256:32Ke3SIL…` and `Accepted keyboard-interactive/pam for diogo` |
| 5 | Denied access: unauthorized key | Figure 5 | `ssh-keygen -t ed25519 -f sys16-test`; `ssh -i sys16-test -o IdentitiesOnly=yes diogo@10.9.22.22` → `Permission denied (publickey)`; `sudo journalctl -u ssh -n 3 -o short-iso --no-pager` → `Failed publickey for diogo … SHA256:tmc+oNj2…` (same fingerprint as the generated key) |
| 6 | Login window retained | Figure 6 | `/etc/security/time.conf` temporarily set to `Al0800-0900`; `ssh diogo@10.9.22.22` with the registered key and a valid code → `Connection closed by 10.9.22.22 port 22`; `sudo journalctl -u ssh -n 6 -o short-iso --no-pager` → `Partial publickey`, `Accepted google_authenticator`, then `error: PAM: User account has expired for diogo` (`pam_time`); window restored to `Al0800-2200` |
| 7 | Key revocation | Figure 7 | `sys16-test.pub` added to `/home/diogo/.ssh/authorized_keys` and used to log in; then removed from it and added to `/etc/ssh/revoked_keys`; `ssh -i sys16-test -o IdentitiesOnly=yes diogo@10.9.22.22` → `Permission denied (publickey)`; `sudo journalctl -u ssh -n 5 -o short-iso --no-pager \| grep -i revoked` → `Authentication key ED25519 SHA256:tmc+oNj2… revoked by file /etc/ssh/revoked_keys` |
| 8 | Institutional network restriction retained | Figure 8 | On the VM: `ssh diogo@127.0.0.1` (not an approved network) → `Permission denied (publickey)`; `sudo journalctl -u ssh -n 3 -o short-iso --no-pager` → `User diogo from 127.0.0.1 not allowed because not listed in AllowUsers` |
| 9 | Administrative audit evidence | Figure 9 | `sudo journalctl -u ssh --since today -o short-iso --no-pager \| grep -E 'Partial publickey\|Accepted keyboard\|Failed publickey\|revoked' \| tail -n 15` (user, address and key fingerprint of every attempt); `ls -l /var/log/auth.log /var/log/ssh-alerts.log` (`syslog adm 640`, `root root 600`) |
| 10 | Failure monitoring and alert retained (MFA failures with a non-password factor) | Figure 10 | With the registered key, six wrong TOTP codes in two connections; `sudo journalctl -u ssh --since "18:12" --until "18:14" -o short-iso --no-pager \| grep "Failed keyboard-interactive"` (six failures); `sudo tail -1 /var/log/ssh-alerts.log` → `user=diogo from=10.8.185.166 service=sshd falhas_consecutivas=4` (one alert, on the 4th failure); after a login with a valid code, `sudo faillock --user diogo` is empty (count cleared) |

**Figure 1 – Password and keyboard-interactive password authentication disabled**

![Figure 1](img/sys16/01-sshd-config.png)

**Figure 2 – Password refused**

![Figure 2](img/sys16/02-password-denied.png)

**Figure 3 – Individually authorized keys**

![Figure 3](img/sys16/03-authorized-keys.png)

**Figure 4 – Permitted access tested from a separate session before closing the working session**

![Figure 4](img/sys16/04-key-login-second-session.png)

**Figure 5 – Denied access: unauthorized key**

![Figure 5](img/sys16/05-unauthorized-key-denied.png)

**Figure 6 – Login window retained**

![Figure 6](img/sys16/06-login-window.png)

**Figure 7 – Key revocation**

![Figure 7](img/sys16/07-revocation.png)

**Figure 8 – Institutional network restriction retained**

![Figure 8](img/sys16/08-network-restriction.png)

**Figure 9 – Administrative audit evidence**

![Figure 9](img/sys16/09-audit.png)

**Figure 10 – Failure monitoring and alert retained (MFA failures with a non-password factor)**

![Figure 10](img/sys16/10-totp-failures-alert.png)

### Traceability

| Acceptance criterion | Where |
|---|---|
| Password and keyboard-interactive password authentication disabled; individually authorized keys | SSH configuration, Keys and revocation; evidence 1, 2 and 3 |
| Reconciled with login windows, failure monitoring and MFA; MFA with a non-password factor | Reconciliation with SYS05, Tests; evidence 1, 4, 6 and 10 |
| Permitted and denied access tested from a separate session before closing the working session | Tests; evidence 4 and 5 |
| Recovery access and key revocation documented | Recovery access, Keys and revocation; evidence 7 |
| Institutional network restrictions and administrative audit evidence retained | Audit; evidence 8 and 9 |

### Known limitations

| Limitation | Impact | Mitigation |
|---|---|---|
| TOTP is asked on every login | One more step for the administrators | Stronger than asking only after a failure; needed by the AC only after a failure |
| Every administrator must have TOTP enrolled (`~/.google_authenticator`) | An administrator without it cannot log in over SSH | Enrol every member of `ssh-admins` (`sudo -u <user> google-authenticator -t -d -f -r 3 -R 30 -w 3`) and check with `sudo sh -c 'ls -l /home/*/.google_authenticator'` (the glob must run as root: the home folders are not readable by other administrators); a lost phone is handled in Recovery access |
| Refused keys are logged but not counted by `pam_faillock` (sshd refuses them before PAM) | They do not trigger the e-mail alert | A key cannot be guessed; the refusals are in `auth.log` with the fingerprint and address |
| Users can edit their own `~/.ssh/authorized_keys` | An administrator could add a key without the others knowing | Only `ssh-admins` members can log in; the key fingerprint of every login is logged |
| Only `laprizza-backend` has SYS05 | The production VM `vs944` is not covered | Its external SSH mapping is to be disabled; administration only through the VPN ([production environment](../sprint-2/production-environment.md)) |
| The account password still exists | Usable at the DEI console and for `sudo`, never over SSH | Required for recovery access |

### Related

- [SYS05 – Controlled Linux Remote Shell Access](../sprint-2/ssh-security.md): login window, TOTP, alert and log retention.
- [SYS02 – Institutional Network Access Restriction](../sprint-2/network-access-restriction/network-access-restriction.md) and [ADR-0038](../../adr/0038-ssh-restricted-to-approved-networks-with-allowusers.md): approved networks and DEI console.

# ASIST - Sprint 3 Report

LaPrizza - LEI-ISEP 5th Semester Integrative Project 2026/27 - Team 1, class 3DI.

## Contents

- [SYS13 – Scheduled Cloud Database Backups](#sys13--scheduled-cloud-database-backups)
- [SYS16 – Key-Based Administrative SSH Access](#sys16--key-based-administrative-ssh-access)
- [SYS17 – Authenticated SMB or NFS Resource Sharing](#sys17--authenticated-smb-or-nfs-resource-sharing)

---

## SYS13 – Scheduled Cloud Database Backups

Done by: 1241229

Requirement:

- Back up every authoritative database automatically, with a scheduler such as cron or a systemd timer.
- Name each copy `<db-name>_yyyymmdd`, with a documented extension.
- A second run on the same day must not silently destroy a copy that was already validated.
- Log the start, end, location and outcome of each run, with timestamps.
- Keep the cloud credentials out of version control and restrict access to the encrypted copies.
- Include the configuration/identity material needed for recovery, or document how it is recovered separately.
- Check that each transfer succeeded.

**What was done.** Every night, the production VM `vs944` copies the production database (`laprizza_prod`), encrypts the copy and sends it to a private cloud bucket in Backblaze B2. The backup runs on `vs944` because the database server (`10.9.22.16`) is a DEI template without SSH, so nothing can be installed or scheduled on it.

`laprizza_prod` is the only authoritative database. The staging database (`laprizza`) only holds test data that the migrations and seeds can recreate, and the Prolog service stores no data.

### Overview

```mermaid
flowchart LR
    timer["laprizza-db-backup.timer<br/>(vs944, 03:30)"] --> script["laprizza-db-backup.sh"]
    script -- "1. copy (read-only user)" --> db[("MongoDB 10.9.22.16<br/>laprizza_prod")]
    script -- "2. encrypted copy + checksum" --> b2[("Backblaze B2 (EU)<br/>laprizza-backups/prod/")]
    script -- "3. start, end, outcome" --> log["journal"]
```

What happens in each run:

1. The timer starts the backup script at 03:30.
2. The script checks the cloud. If today's copy is already there and validated, it stops without changing anything.
3. It copies the database to a file with `mongodump` and checks that the file can be read back.
4. It encrypts the file with `age`. Only two team members can decrypt it, each with their own private key.
5. It uploads the encrypted file to the cloud.
6. It downloads the uploaded file and compares it with the local one, byte by byte.
7. If they match, it uploads a checksum file (`.sha256`). From then on, the copy counts as **validated**.
8. It writes the result to the system log (journal) and deletes its temporary files.

### Location

| Item | Value |
|---|---|
| VM where the backup runs | `vs944` (production) |
| Database copied | `laprizza_prod` on `10.9.22.16:27017` |
| Script | `/usr/local/bin/laprizza-db-backup.sh` (source in the repository: `deploy/backup/`) |
| Schedule | systemd timer `laprizza-db-backup.timer`, which starts `laprizza-db-backup.service` |
| Runs as | `laprizza-backup`, a system user created only for the backup (it cannot log in) |
| Configuration | `/etc/laprizza-backup/` (only root can change it; only the backup user can read it) |
| Temporary files | `/var/lib/laprizza-backup` (only the backup user can open it; emptied after each run) |
| Cloud | Backblaze B2, region EU Central, private bucket `laprizza-backups`, folder `prod/` |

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

- **When:** every day at 03:30. If the VM is off at that time, the backup runs as soon as it starts again (`Persistent=true`).
- **File name:** `laprizza_prod_yyyymmdd.archive.gz.age`, for example `laprizza_prod_20261207.archive.gz.age`. The date uses the Lisbon timezone.
- **Extension `.archive.gz.age`:** a MongoDB archive (`.archive`), compressed with gzip (`.gz`) and encrypted with age (`.age`).
- **Checksum file:** `laprizza_prod_yyyymmdd.archive.gz.age.sha256`. It is uploaded only after the transfer is confirmed, so a copy with this file is a validated copy.
- **Second run on the same day:** the script sees that the day's validated copy exists and stops with `outcome=already_present`. Nothing is uploaded or replaced.
- **Extra copy on purpose:** running the script with `--force-new` creates `laprizza_prod_yyyymmdd-2.archive.gz.age` (then `-3`, …) and keeps the first one.
- **Manual run:** `sudo systemctl start laprizza-db-backup.service`.

### Permissions

**Database.** The backup connects with its own MongoDB user, `laprizza_backup_prod`, which can only read `laprizza_prod`. It cannot change any data or see other databases.

**Cloud.** The VM uses a Backblaze key that only works in the `prod/` folder of the bucket. It can list, read and upload files, but it cannot delete them. The bucket keeps every version of every file. If someone with access to the VM tries to delete a copy, B2 only hides it, and deleting any stored version is refused (`AccessDenied`, 403).

**Encrypted copies.** The VM has only the two `age` **public** keys, which can encrypt but not decrypt. The two private keys stay with two team members, outside the VM. Neither Backblaze nor someone with access to the VM can read a copy.

**Credentials.** The MongoDB password and the Backblaze key are only in `/etc/laprizza-backup/` on the VM. That folder belongs to root, and only the backup user can read it. The repository only has example files (`*.example`) without real values.

| Who | Database | Cloud | Copies |
|---|---|---|---|
| Backup service (`laprizza-backup`) | Read `laprizza_prod` only | List, read and upload in `prod/`; no delete | Encrypt only |
| Two team administrators | – | Backblaze console | Decrypt with their own private key |
| Other VM accounts | – | Cannot read the key | – |

### Configuration and identity material

The application users, roles and settings are stored inside `laprizza_prod`, so every backup already includes them. Everything else is recovered as follows:

| Material | Where it is kept | How to recover it |
|---|---|---|
| Code, nginx and systemd units | Git repository | Deploy scripts (SYS01) |
| `/opt/laprizza/.env` and `deploy.conf` | Team secrets | Recreate from the `.example` files and the secrets |
| Application MongoDB user (`laprizza_prod_app`) | `admin` database of `10.9.22.16` | `createUser` as in [production-environment.md](../sprint-2/production-environment.md) §2 (needs the MongoDB administrator account) |
| Backup MongoDB user (`laprizza_backup_prod`) | `laprizza_prod` database | Created again with `laprizza_prod_app`, with role `read` on `laprizza_prod` |
| `/etc/laprizza-backup/*` | Team secrets | Reinstall from `deploy/backup/*.example` |
| `age` private keys | Two team members | Needed to decrypt any copy |
| Backblaze master key | Team secrets | Used to create a new key for the VM |

### Transfer validation

The script checks each copy three times:

1. **Before the upload:** it checks that the archive is a valid gzip file (`gzip -t`) and that MongoDB can read it (`mongorestore --dryRun`).
2. **After the upload:** it downloads the uploaded file and compares it with the local file, byte by byte (`rclone check --download`).
3. **Only if both checks pass**, it uploads the `.sha256` file. If the comparison fails, the run ends with `outcome=failure step=verify_remote`, the copy stays unvalidated, and the next run replaces it.

### Audit

Every run writes its events to the system log (journal), under the name `laprizza-db-backup`. The journal adds the date, time and severity of each line. Example of a successful run:

```
event=start day=20261207 remote=laprizza-b2:laprizza-backups/prod
event=end outcome=success name=laprizza_prod_20261207.archive.gz.age location=laprizza-b2:laprizza-backups/prod/laprizza_prod_20261207.archive.gz.age bytes=24383 sha256=… duration_s=7
```

How to read a line:

- `event=start` / `event=end`: the start and the end of the run.
- `outcome`: the result: `success`, `already_present` (today's copy already existed) or `failure`.
- `step`: on a failure, where it stopped, e.g. `dump` (database copy) or `check_remote` (cloud).
- `location`: where the copy was stored.
- Severity: failures are logged as errors (`err`), so they can be listed on their own.

Passwords, keys and database contents are never written to the log.

```bash
journalctl -t laprizza-db-backup --since today       # every run today
journalctl -t laprizza-db-backup -p err              # failures only
```

### Tests

| Test | Expected result |
|---|---|
| First run | A new encrypted copy and its `.sha256` in the cloud; start, end, location and outcome in the log |
| Second run on the same day | `already_present`; the validated copy is not touched |
| Run with `--force-new` | A second copy `_yyyymmdd-2`; the first one is kept |
| Wrong MongoDB password | `outcome=failure step=dump`, logged as an error; nothing uploaded |
| Invalid Backblaze key | `outcome=failure step=check_remote`, logged as an error |
| Delete with the VM key | Deleting any stored version is refused (403); every copy is still there |
| Download, check and decrypt on a team member's PC | The checksum matches and the copy can be decrypted with a private key |

### Evidence

Screenshots in `docs/sys-admin/sprint-3/img/sys13/`.

| # | Acceptance criterion | Evidence | How to obtain it |
|---|---|---|---|
| 1 | Restricted access to the encrypted copies (cloud) | Figures 1a, 1b | Backblaze console, **Buckets**: the bucket is Private, encrypted, keeps all versions and is in `eu-central`. On a PC: `b2 key list --long` shows the VM key limited to `prod/`, without `deleteFiles` |
| 2 | Credentials outside version control; restricted access on the VM and the database | Figure 2 | On `vs944`: `sudo ls -la /etc/laprizza-backup` (owner root, group `laprizza-backup`); the repository file list for `deploy/backup/` (only the script, the units and `*.example`); the roles of `laprizza_backup_prod` (only `read` on `laprizza_prod`) |
| 3 | Database backed up; start, end, location and outcome logged; file name and extension | Figure 3 | `sudo systemctl start laprizza-db-backup.service`, then the last two log lines (`event=start`, `event=end outcome=success`) and the cloud file list (`laprizza_prod_20261207.archive.gz.age` and its `.sha256`) |
| 4 | Scheduler | Figure 4 | `systemctl list-timers laprizza-db-backup.timer` (next run at 03:30) and `systemctl cat laprizza-db-backup.timer` (`OnCalendar`, `Persistent=true`) |
| 5 | A same-day run does not destroy the validated copy | Figure 5 | A second run ends with `outcome=already_present`; a run with `--force-new` creates `-2`; the cloud list shows the first copy unchanged |
| 6 | Outcome logged on failure | Figure 6 | A wrong MongoDB password and an invalid Backblaze key (both restored afterwards); `sudo journalctl -t laprizza-db-backup -p err` lists only the two failures (`step=dump`, `step=check_remote`) |
| 7 | Restricted access to the encrypted copies (the VM cannot delete) | Figure 7 | With the VM key, `rclone delete --s3-versions` on `prod/` is refused with `AccessDenied` (403) for every version; the list afterwards still shows every copy |
| 8 | Transfer validated; copy recoverable | Figure 8 | On a team member's PC, after downloading a copy and its `.sha256`: `sha256sum -c` → OK; `age -d` with the private key, then `gzip -t` → OK |

The failure in Figure 6 for the MongoDB password was run with `--force-new`: the day's validated copy already existed, so a normal run would have stopped before connecting to the database.

**Figure 1a – The cloud bucket is private, encrypted and keeps all versions**

![Figure 1a](img/sys13/01-b2-bucket.png)

**Figure 1b – The VM key only works in `prod/` and cannot delete**

![Figure 1b](img/sys13/01-cloud-access.png)

**Figure 2 – Credentials only on the VM; the backup user can only read the database**

![Figure 2](img/sys13/02-vm-credentials.png)

**Figure 3 – First backup: log of the run and the copy in the cloud**

![Figure 3](img/sys13/03-first-run.png)

**Figure 4 – Daily schedule at 03:30**

![Figure 4](img/sys13/04-timer.png)

**Figure 5 – A second run on the same day keeps the validated copy**

![Figure 5](img/sys13/05-same-day-rerun.png)

**Figure 6 – Failures are logged as errors**

![Figure 6](img/sys13/06-failures.png)

**Figure 7 – The VM key cannot delete any stored copy**

![Figure 7](img/sys13/07-delete-denied.png)

**Figure 8 – A downloaded copy matches its checksum and can be decrypted**

![Figure 8](img/sys13/08-decrypt.png)

### Traceability

| Acceptance criterion | Where |
|---|---|
| Scheduler; every authoritative database | Overview, Location, Schedule and file naming; evidence 3 and 4 |
| `<db-name>_yyyymmdd` with a documented extension; a same-day run does not destroy a validated copy | Schedule and file naming; evidence 3 and 5 |
| Start, end, location and outcome logged with timestamps | Audit; evidence 3 and 6 |
| Credentials outside version control; restricted access to the encrypted copies | Permissions; evidence 1, 2 and 7 |
| Configuration/identity material or its separate recovery | Configuration and identity material |
| Transfer success validated | Transfer validation; evidence 3 and 8 |

### Known limitations

| Limitation | Impact | Mitigation |
|---|---|---|
| Staging and production share the same database server | If that server fails, production stops; the backup protects the data, not the availability | Restore into a new server (SYS09, SYS18) |
| The VM key can hide files (a delete adds a "hidden" marker) | A hidden copy disappears from normal listings, although every version is still stored | Remove the marker in the Backblaze console; the next run also uploads a new visible copy |
| Copies are never deleted until a retention policy exists | Cloud storage grows by one file per day | SYS14 (7 daily, 4 weekly, 12 monthly), with a separate key that can delete |
| A failure is only visible in the log | Nobody is warned when it happens | SYS15 alerts read the error lines |
| If both private keys are lost, no copy can be decrypted | No recovery possible | Two holders; checked during the SYS09 exercise |

### Related

- [SYS08 - Backup Strategy and Recovery Validation](../sprint-2/backup-strategy/backup-strategy.md): daily backup of the shared folder and `.env`.
- [Production environment](../sprint-2/production-environment.md): `vs944`, the database server and its users.
- SYS14 (retention), SYS15 (alerts) and SYS18 (restore validation) use these copies and the log lines.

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
- Administrator leaving the team: revoke their keys, `sudo gpasswd -d <user> ssh-admins`, `sudo usermod -L -e 1 <user>`, and `sudo laprizza-share-user revoke <user>` if they have an account on the network share ([SYS17](#withdrawing-permissions)).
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

---

## SYS17 – Authenticated SMB or NFS Resource Sharing

Done by: 1241234

Requirement: the shared-resource capability of Sprint 2 (SYS04) implemented with SMB/CIFS or an authenticated NFS configuration, with Linux and Windows connection instructions; authenticated read access and administrator-only write access demonstrated, including denied writes and permission withdrawal; identity mapping, network boundary and access logs documented; backups, credentials and restricted customer data not exposed through the share (Sprint 3 User Stories v1.0, p. 27).

**What was done.** The folder of SYS04 (`/srv/laprizza-shared`, staging back-end VM) is now also an SMB3 share, `\\10.9.22.22\laprizza`, for the team. The website keeps working on the same files. SMB was chosen over NFS because it authenticates each person and has a native Windows client ([ADR-0074](../../adr/0074-shared-folder-over-smb-with-validation-after-the-write.md)).

### Overview

```mermaid
flowchart LR
    team["Team member<br/>(Windows / Linux, ISEP VPN)"] -- "SMB3 encrypted, TCP 445" --> smbd
    web["Website users"] -- "REST API (SYS04)" --> api["laprizza-api"]
    subgraph VM["laprizza-backend (10.9.22.22)"]
        smbd["smbd<br/>network, account, role"] --> dir["/srv/laprizza-shared<br/>deploy:deploy 750"]
        api --> dir
        guard["laprizza-share-guard<br/>same rules as the API"] --> dir
        guard -- "rejected files" --> q["/var/lib/laprizza/share-quarantine"]
        allow["Allowlist (SYS03)"] -- "hosts allow" --> smbd
        smbd --> logs["laprizza-share.log<br/>laprizza-smbd.log"]
    end
```

### Location

| Item | Value |
|---|---|
| VM | `laprizza-backend` (`vs534`, `10.9.22.22`), staging, Ubuntu 24.04, Samba 4.19.5 |
| Share | `\\10.9.22.22\laprizza` → `/srv/laprizza-shared` (`deploy:deploy`, `750`, unchanged from SYS04) |
| Configuration | `/etc/samba/smb.conf` (source in the repository: `deploy/samba/`) |
| Approved networks | `/etc/samba/laprizza-hosts.conf`, generated from the SYS03 allowlist |
| Accounts | `sudo laprizza-share-user` (`add`, `role`, `revoke`, `unlock`, `list`) |
| Content check | `laprizza-share-guard.service`, runs as `deploy` |
| Quarantine | `/var/lib/laprizza/share-quarantine` (`deploy`, `700`), outside the share; emptied after 7 days |

Production (`vs944`) does not have the share: it is public, and no public port is mapped to SMB.

Installing it (once, on the VM, from the repository):

```bash
sudo bash deploy/samba/install.sh
sudo laprizza-share-user add <user> reader   # or admin; asks for the SMB password
```

The previous configuration is kept in `/etc/samba/smb.conf.before-sys17`.

### Permissions

| Actor | Read | Create, replace, rename, delete |
|---|---|---|
| No account, wrong password or disabled account | No | No |
| Member of `lp-share-read` | Yes | No (`ACCESS_DENIED`) |
| Member of `lp-share-admin` | Yes | Yes |

- `read only = yes` applies to everyone and `write list = @lp-share-admin` is the only exception.
- `lp-share-admin` is separate from `ssh-admins` (SYS05): administering the VM does not give write access to the share by itself.
- On disk, every operation is done as `deploy` (`force user`), the same user as the API. The folder keeps its owner and mode, so the API (SYS04) and the restore procedure (SYS08) work as before, and other VM accounts still cannot open the folder directly.

### Identity mapping

| Level | Identity | Where it comes from |
|---|---|---|
| Person | One team member | Individual accounts, never shared (SYS05) |
| SMB account | `<user>`, with its own password | Samba password database; at least 12 characters |
| Linux account | The same `<user>` | Existing account of an administrator, or a new one without shell or home (`nologin`) |
| Role | `reader` or `admin` | Group `lp-share-read` or `lp-share-admin` |
| File owner | `deploy` | `force user`; the logs keep the real user |

- The SMB password is separate from the Linux password and is never accepted over SSH (SYS16).
- Website accounts are not SMB accounts. Registered website users read the same files on the **Shared Resources** page (SYS04). A website role gives no access to the share, and an SMB account gives no website role.
- Five wrong passwords lock the SMB account for 30 minutes; `sudo laprizza-share-user unlock <user>` ends the lock earlier.

### Withdrawing permissions

An open SMB session keeps the groups it started with, so changing the groups is not enough. The command changes the account **and** ends its open sessions:

```bash
sudo laprizza-share-user role <user> reader   # an administrator becomes a reader
sudo laprizza-share-user revoke <user>        # no access: account disabled, groups removed
```

The next connection is refused (`NT_STATUS_ACCOUNT_DISABLED`). When someone leaves the team, this is done in addition to the SSH procedure of [SYS16](#keys-and-revocation): locking the Linux account does not disable the SMB password.

### Network boundary

- Only TCP 445 is used. NetBIOS (137–139) is off, and SMB1 and SMB2 are refused.
- Only the networks approved in SYS02 can connect: the ISEP VPN (`10.8.0.0/16`) and the DEI network (`10.9.0.0/16`).
- The list is not written by hand. When the SYS03 allowlist changes, `laprizza-share-hosts.path` generates the `hosts allow` line of Samba from the last valid list. If the generated file is missing, only the VM itself can connect.
- A client from another network is refused before the login (`Connection denied from …`).
- Every session is encrypted (`smb encrypt = required`).

### Restricted content

Backups, credentials and customer data must not be placed in the share (SYS04). Backups are in `/var/backups` and in the cloud (SYS13), and secrets are in `/opt/laprizza/.env` and `/etc/laprizza-backup`, all outside the shared folder. Links to files outside the folder are not followed.

A file copied over SMB does not pass through the API, so it is checked in two steps:

1. **When it is written:** Samba refuses names that are hidden or end in `.bson`, `.csv`, `.sql`, `.sh`, `.env`, `.key`, `.pem`, `.gz` or `.zip`.
2. **About 5 to 7 seconds after the copy ends:** `laprizza-share-guard` applies the rules of the API (`shared-resources.domain.js`: name, type, size up to 10 MB, restricted terms, content signature). A rejected file is moved to the quarantine and recorded.

The service loads the rules from the published back-end version, so the website and the share always use the same ones.

### Connecting from Windows

With the ISEP VPN on, in PowerShell:

```powershell
Test-NetConnection 10.9.22.22 -Port 445
net use L: \\10.9.22.22\laprizza /user:LAPRIZZA-BE\<user> *    # asks for the SMB password
dir L:\
net use L: /delete
```

In the File Explorer: **This PC → Map network drive**, folder `\\10.9.22.22\laprizza`, **Connect using different credentials**, user `LAPRIZZA-BE\<user>`. Windows accepts one user per server at a time: disconnect before connecting as someone else.

### Connecting from Linux

With the ISEP VPN on:

```bash
sudo apt-get install -y smbclient cifs-utils

# Without mounting
smbclient //10.9.22.22/laprizza -U <user>

# Mounted as a folder
sudo mkdir -p /mnt/laprizza
sudo mount -t cifs //10.9.22.22/laprizza /mnt/laprizza -o username=<user>,vers=3.1.1,seal,uid=$(id -u),gid=$(id -g)
sudo umount /mnt/laprizza
```

Changing the SMB password (Linux): `smbpasswd -r 10.9.22.22 -U <user>`.

Copy finished files into the share instead of editing them there: the temporary files that Office creates while editing would be quarantined. Text files must be UTF-8.

### Audit

| Record | Where | Content | Retention |
|---|---|---|---|
| Operations | `/var/log/laprizza-share.log` (`syslog:adm`, `640`) | `user\|address\|share\|operation\|result\|…\|file`: connect, open, create, rename, delete, allowed and denied | 90 days |
| Logins | `/var/log/samba/laprizza-smbd.log` (folder readable only by `root` and `adm`) | User, address and result (`NT_STATUS_OK`, `NT_STATUS_WRONG_PASSWORD`, …); refused networks | 90 days |
| Rejected files | `journalctl -u laprizza-share-guard` | File, reason and name in the quarantine | 90 days (SYS04) |
| Account changes | `journalctl -t laprizza-share-user` | Account, role and administrator who changed it | 90 days (SYS04) |
| Allowlist applied to Samba | `journalctl -t laprizza-share-hosts` | Networks applied or rejected | 90 days (SYS04) |

```bash
sudo tail -f /var/log/laprizza-share.log
sudo grep 'create_file|fail' /var/log/laprizza-share.log              # denied writes, among other failures
sudo grep -E 'status \[NT_STATUS_[^O]|Connection denied' /var/log/samba/laprizza-smbd.log
```

A write denied to a reader is recorded as `create_file|fail (No such file or directory)`: Samba refuses it before touching the disk, so the text in brackets is not the reason. The client receives `ACCESS_DENIED`. Passwords and file contents are never written to the logs.

### Tests

| Test | What it covers |
|---|---|
| `deploy/samba/test/test-share.sh` | 13 checks against the installed share: anonymous access, reading, denied create, replace, rename and delete, administrator writes, refused types and quarantine |
| `deploy/samba/test/laprizza-share-guard.test.mjs` (`node --test`) | 11 checks of the content rules: valid files kept, rejected files, copies in progress, quarantine retention |
| Manual (evidence 8 and 9) | Withdrawal with an open session; refused network |

### Evidence

Screenshots in `docs/sys-admin/sprint-3/img/sys17/`. `sys17-test` is a temporary reader account, removed at the end. The Windows commands of evidence 6, 7 and 11 run in the Command Prompt (`cmd`): in PowerShell 5.1, `>` writes UTF-16 text, which the content check refuses.

| # | Acceptance criterion | Evidence | How to obtain it |
|---|---|---|---|
| 1 | SMB share configured on the SYS04 folder | Figure 1 | On the VM: `testparm -s --section-name=laprizza 2>/dev/null`; `ls -ld /srv/laprizza-shared`; `systemctl is-active smbd laprizza-share-guard laprizza-share-hosts.path` |
| 2 | Identity mapping | Figure 2 | On the VM: `sudo laprizza-share-user list`; `getent group lp-share-read lp-share-admin`; `getent passwd sys17-test` (`nologin`) |
| 3 | Authentication required | Figure 3 | From Linux: `smbclient //10.9.22.22/laprizza -N -c ls` → `NT_STATUS_ACCESS_DENIED`; with a wrong password → `NT_STATUS_LOGON_FAILURE` |
| 4 | Authenticated read, Windows instructions | Figure 4 | As `sys17-test`: `net use L: …`, `dir L:\` and `type L:\<file>.txt` |
| 5 | Authenticated read, Linux instructions | Figure 5 | As `sys17-test`: `mount -t cifs …`, `ls -l /mnt/laprizza`, `cat /mnt/laprizza/<file>.txt` |
| 6 | Denied writes for a reader | Figure 6 | As `sys17-test`: `echo x > L:\novo.txt` and `del L:\<file>.txt` → access denied; `dir L:\` shows the folder unchanged |
| 7 | Administrator writes | Figures 7a, 7b | As an `admin` account: `echo teste > L:\sys17.txt`, `ren L:\sys17.txt sys17-b.txt`, `del L:\sys17-b.txt`, with `dir L:\` between them |
| 8 | Permission withdrawal | Figure 8 | `L:` open as `sys17-test`; on the VM `sudo smbstatus -p`, `sudo laprizza-share-user revoke sys17-test` and `list`; then `dir L:\` fails and `net use` is refused (`System error 1331`, account disabled) |
| 9 | Network boundary | Figure 9 | `cat /etc/samba/laprizza-hosts.conf`; `10.9.0.0/16` removed with `sudo laprizza-allowlist-edit`; on the VM `smbclient //10.9.22.22/laprizza -U <user> -c ls` (source `10.9.22.22`) is refused; `sudo grep 'Connection denied' /var/log/samba/laprizza-smbd.log \| tail -2`; range added back |
| 10 | Access logs | Figure 10 | `sudo grep -E 'novo\.txt\|manual-operacoes\.txt\|sys17\.txt\|sys17-b\.txt' /var/log/laprizza-share.log \| tail -n 20` (the operations of evidence 6 and 7: `sys17-test` denied, `goncalo` allowed); `sudo grep WRONG_PASSWORD /var/log/samba/laprizza-smbd.log \| tail -1`; `sudo ls -l` of both files |
| 11 | Restricted content not exposed | Figures 11a, 11b | As `admin`: `echo x > L:\dados.csv` is refused (Windows shows `The system cannot find the file specified`); `echo password: x > L:\notas.txt` disappears after a few seconds; `sudo journalctl -u laprizza-share-guard -n 3 --no-pager`; `sudo ls -l /var/lib/laprizza/share-quarantine` |
| 12 | Repeatable acceptance tests | Figure 12 | `READER_AUTH=… ADMIN_AUTH=… bash deploy/samba/test/test-share.sh` → `13 passed, 0 failed` |

**Figure 1 – Share configuration, folder permissions and services**

![Figure 1](img/sys17/01-share-config.png)

**Figure 2 – Accounts, roles and groups**

![Figure 2](img/sys17/02-identity-mapping.png)

**Figure 3 – Access without valid credentials refused**

![Figure 3](img/sys17/03-unauthenticated-denied.png)

**Figure 4 – Reader on Windows**

![Figure 4](img/sys17/04-windows-read.png)

**Figure 5 – Reader on Linux**

![Figure 5](img/sys17/05-linux-read.png)

**Figure 6 – Writes denied to the reader**

![Figure 6](img/sys17/06-reader-write-denied.png)

**Figure 7a – Administrator creates and renames a file**

![Figure 7a](img/sys17/07a-admin-write.png)

**Figure 7b – Administrator deletes the file**

![Figure 7b](img/sys17/07b-admin-write.png)

**Figure 8 – Access withdrawn with a session open**

![Figure 8](img/sys17/08-permission-withdrawal.png)

**Figure 9 – Network that is not approved refused**

![Figure 9](img/sys17/09-network-boundary.png)

**Figure 10 – Access logs**

![Figure 10](img/sys17/10-access-logs.png)

**Figure 11a – A refused type and a file with restricted text, before and after the check**

![Figure 11a](img/sys17/11a-restricted-content.png)

**Figure 11b – The rejected file in the log and in the quarantine**

![Figure 11b](img/sys17/11b-restricted-content.png)

**Figure 12 – Acceptance tests**

![Figure 12](img/sys17/12-acceptance-tests.png)

### Traceability

| Acceptance criterion | Where |
|---|---|
| SYS04 capability with SMB/CIFS or authenticated NFS; Linux and Windows instructions | Location, Connecting from Windows, Connecting from Linux; evidence 1, 4 and 5 |
| Authenticated read; administrator-only write; denied writes; permission withdrawal | Permissions, Withdrawing permissions; evidence 3 to 8 and 12 |
| Identity mapping, network boundary and access logs | Identity mapping, Network boundary, Audit; evidence 2, 9 and 10 |
| No backups, credentials or restricted customer data | Restricted content; evidence 11 |

### Known limitations

| Limitation | Impact | Mitigation |
|---|---|---|
| The content of a file is checked after the copy, not before | A restricted file can be read for a few seconds | Only administrators write; dangerous types are refused at once; every open is logged |
| The check cannot read inside PDF, image and Office files (same as SYS04) | Customer data in a PDF with a neutral name is accepted | Only administrators write, and each write is logged with the author |
| The quarantine record does not name the author | Two logs are needed to find who wrote the file | Search the file name in `laprizza-share.log` |
| The reader/administrator rule is enforced only by Samba, because all operations run as `deploy` | A mistake in `smb.conf` could give write access | `test-share.sh` after every change |
| SMB accounts are separate from website accounts | Disabling a website account does not disable the SMB one | Both are part of the procedure when someone leaves the team |
| Anyone on the approved networks can lock an account with wrong passwords | The person waits 30 minutes | `laprizza-share-user unlock`; the attempts are logged with the address |
| `10.9.0.0/16` includes every DEI virtual server (SYS02) | Other teams' VMs reach the login | Individual accounts, lockout; narrow the list with SYS03 |

### Related

- [SYS04 – Shared Resource Folder](../sprint-2/shared-resources/shared-resources.md): the folder, the API and the content rules.
- [SYS03 – Configurable Allowed Endpoints](../sprint-2/allowed-endpoints/allowed-endpoints.md): the list of approved networks.
- [SYS08 – Backup Strategy](../sprint-2/backup-strategy/backup-strategy.md): daily backup of the shared folder.
- [ADR-0074](../../adr/0074-shared-folder-over-smb-with-validation-after-the-write.md): SMB instead of NFS, and validation after the write.

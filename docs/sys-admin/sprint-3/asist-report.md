# ASIST - Sprint 3 Report

LaPrizza - LEI-ISEP 5th Semester Integrative Project 2026/27 - Team 1, class 3DI.

## Contents

- [SYS13 – Scheduled Cloud Database Backups](#sys13--scheduled-cloud-database-backups)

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
| 1 | Restricted access to the encrypted copies (cloud) | ![bucket](img/sys13/01-b2-bucket.png) ![keys](img/sys13/01-cloud-access.png) | B2 console, **Buckets**: `laprizza-backups` Private, encryption enabled, "Keep all versions", endpoint `s3.eu-central-003`; on the administrator laptop: `b2 key list --long` (key `laprizza-backup-prod` limited to `prod/`, without `deleteFiles`) |
| 2 | Cloud credentials outside version control; restricted access (VM and database) | ![vm](img/sys13/02-vm-credentials.png) | On `vs944`: `sudo ls -la /etc/laprizza-backup` (`root laprizza-backup`, `750`/`640`); `sudo -u deploy git -C /opt/laprizza/repo ls-tree --name-only origin/main deploy/backup/` (only the script, units and `*.example`); `connectionStatus` of `laprizza_backup_prod` with `authSource=laprizza_prod` (only `read` on `laprizza_prod`) |
| 3 | Authoritative database backed up; start, end, location and outcome logged; file name `<db-name>_yyyymmdd` with documented extension | ![run](img/sys13/03-first-run.png) | `sudo systemctl start laprizza-db-backup.service`; `sudo journalctl -t laprizza-db-backup -n 2 -o short-iso` (`event=start`, `event=end outcome=success` with name, location, bytes, sha256); `rclone lsl` of `prod/` (`laprizza_prod_<date>.archive.gz.age` and `.sha256`) |
| 4 | Scheduler | ![timer](img/sys13/04-timer.png) | `systemctl list-timers laprizza-db-backup.timer` and `systemctl cat laprizza-db-backup.timer` (`OnCalendar`, `Persistent=true`) |
| 5 | Same-day rerun does not destroy the validated copy | ![rerun](img/sys13/05-same-day-rerun.png) | Start the service again → `outcome=already_present`; run the script with `--force-new` → new `_<date>-2` copy; `rclone lsl` shows the first copy unchanged |
| 6 | Outcome logged on failure | ![failures](img/sys13/06-failures.png) | Wrong password in `mongo.yaml` and run with `--force-new` (the day's validated copy already existed, so a normal run stops before the dump); invalid secret in `rclone.conf` and start the service (both restored afterwards); `sudo journalctl -t laprizza-db-backup -p err -o short-iso` → `outcome=failure step=dump`, `event=remote_list_failed` and `outcome=failure step=check_remote` |
| 7 | Restricted access to the encrypted copies (the VM cannot delete) | ![delete](img/sys13/07-delete-denied.png) | With the VM key: `rclone delete --s3-versions laprizza-b2:laprizza-backups/prod` → `AccessDenied: not entitled` (403) for every version; `rclone lsl --s3-versions` afterwards lists every copy |
| 8 | Transfer validated; copy recoverable | ![decrypt](img/sys13/08-decrypt.png) | On an administrator PC, after downloading the latest copy and its `.sha256` from the B2 console: `sha256sum -c` → OK; `age -d -i <private key> <file> \| gzip -t` → `DECIFRA OK` |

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

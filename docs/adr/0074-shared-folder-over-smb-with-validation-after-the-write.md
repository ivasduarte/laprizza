# Shared Folder over SMB with Validation after the Write

- Status: accepted
- Deciders: Development Team
- Date: 2026-12-29

Technical Story: [SYS17] Authenticated SMB or NFS Resource Sharing

## Context and Problem Statement

SYS04 delivered the shared folder (`/srv/laprizza-shared`) only through the REST API, the single place where permissions, content rules and auditing were applied. SYS17 requires the same capability as a network share, over SMB/CIFS or an authenticated NFS, with administrator-only writes and clients on Linux and Windows. A network share writes to the folder without passing through the API. Which protocol should be used, and how do the SYS04 content rules keep applying?

## Decision Drivers

- Authenticate each person, not the client machine.
- Native clients on Windows and Linux.
- Work inside the unprivileged LXD container of the DEI.
- Keep the folder `deploy:deploy 750`, used by the API (SYS04) and by the restore procedure (SYS08).
- One set of content rules for the website and the share.

## Considered Options

- SMB on the SYS04 folder, with validation after the write
- SMB on the SYS04 folder, read-only
- SMB on a separate folder
- NFSv4 with Kerberos

## Decision Outcome

Chosen option: "SMB on the SYS04 folder, with validation after the write", because it is the only one that meets the administrator write criterion of SYS17 on the SYS04 resources, without a second copy of the files or a Kerberos server.

- Samba decides who reads (`lp-share-read`, `lp-share-admin`) and who writes (`lp-share-admin`), and does every disk operation as `deploy` (`force user`).
- Samba refuses dangerous file types at once (`veto files`).
- `laprizza-share-guard` checks each file with `shared-resources.domain.js`, loaded from the published back end, and moves rejected files to a quarantine outside the share.
- The approved networks come from the SYS03 allowlist.

### Positive Consequences

- The website and the share show the same files and apply the same rules.
- The owner and mode of the folder do not change.
- Users are authenticated individually and sessions are encrypted.

### Negative Consequences

- A rejected file is visible for a few seconds, until it is checked.
- The API is no longer the only writer: access is recorded in two places (the API journal and the Samba logs).
- The reader/administrator rule depends only on Samba, because the file system sees `deploy`.
- SMB accounts are managed separately from website accounts.

## Pros and Cons of the Options

### SMB with validation after the write

- Good, because it meets every criterion on the existing folder.
- Bad, because the validation is not immediate.

### SMB read-only

- Good, because the API stays the only writer.
- Bad, because administrators could not write over the share, which SYS17 requires to be demonstrated.

### SMB on a separate folder

- Good, because the SYS04 folder is not affected.
- Bad, because there would be two sets of documents, and the new one would have no content rules.

### NFSv4 with Kerberos

- Good, because it is native on Linux.
- Bad, because without Kerberos NFS trusts the user id sent by the client, a Kerberos server is one more critical service, the kernel NFS server depends on the container host, and Windows support is limited.

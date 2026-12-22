# Disposable custody restart and restore drill

Run from a clean Linux checkout as an unprivileged user. Supply an approved
PostgreSQL 16 binary directory containing initdb, postgres, pg_ctl, psql,
pg_dump and pg_restore. Use the isolated pg@8.16.3 module directory from
the custody CI setup. Do not supply a database URL or production credentials.

```sh
STARTAK_PG_BIN="$PG_BIN" NODE_PATH="$PG_MODULE_DIR" node tools/custody-restart-drill.cjs --disposable-local
```

This opt-in test uses two new clusters under a private temporary directory.
It disables TCP and uses the private Unix socket only. It does not modify
any pre-existing cluster. The SQL migration runs as the temporary database
administrator. The original adapter reads and appends as a separate role.
The drill reports aggregate results only after closing the database and
removing its own temporary directory.

Two tenants share case and evidence references. Competing appends to one
ledger must yield a single winner. The program verifies both ledgers and
runs the original review handler against the first ledger before and after
a real server stop/start and again after a dump into a fresh cluster.
At each stage the review must hold without the witness and match locally
when the signed response returns. The signed inventory covers one reference
in the first tenant and binds the dump digest. This test does not restore
document contents or exercise a remote witness.

## Witness recovery boundary

A separate local Node process generates an ephemeral witness identity. It
stores the synthetic checkpoint and an encrypted PKCS#8 signing key in a
private file outside the database. The parent pins the snapshot digest and
public key. The parent keeps the random test passphrase in memory and
passes it over private IPC. No key material is included in the report.

At each of the three database stages the drill waits for the witness
process to exit, confirms the review stays on hold, then starts a fresh
process with only the backup path, digest and passphrase. The child must
recover the original identity and sign a new challenge against the stored
checkpoint. The drill also checks an absent backup and a different tenant
scope. The first-stage timer excludes the missing-backup test.

All records and authorities are synthetic. Both processes run under the
same local OS account. The parent, reviewer, issuer registry and recovery
passphrase remain available during the test. This does not establish
managed key recovery, a separate identity provider, machine-loss recovery,
an independent witness service or production readiness. Timings include
local assertions and are not recovery objectives. No result authorizes release.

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

Three local Node processes have distinct roles:

1. The drill runs the review handler. It pins the initial public registration
   and checks it on every recovery. Its IPC interface has no operation for
   obtaining the signing key or recovery passphrase.
2. The disposable custodian generates a random test passphrase, retains the
   snapshot digest, starts the witness and passes recovery inputs directly
   to it over a private child channel.
3. The witness generates an ephemeral signing identity and writes a synthetic
   checkpoint and an encrypted PKCS#8 signing key outside the database. On
   restart it reads that file, then signs a fresh challenge. No key material
   is included in the report.

At each database stage the custodian waits for the witness to exit. The
review must hold until a new process recovers the pinned identity and
confirms the checkpoint. The drill also checks an absent backup, a different
tenant and an unknown signer. Finally the custodian exits. A new recovery
request must fail and the review must stay on hold even though the database
is still available. No replacement authority is created.

All records and authorities are synthetic. The processes share an OS
account. This tests process separation, not independent administrative
control. The custodian remains alive during the three recoveries. Its own
exit discards the test recovery secret. The test cannot establish durable
managed key recovery, external identity, host-loss resilience or production
readiness. Timings include local assertions and are not recovery objectives.
No result authorizes release.

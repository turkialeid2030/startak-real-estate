'use strict';
// Existing disposable PostgreSQL service only; synthetic identity and records.
// No production DB, credentials, user data, or external identity service.
const assert = require('node:assert/strict');
const {Pool} = require('pg');
const {generateCanonicalWorkspacePostgresMigration} = require('../src/storage/postgres-canonical-workspace-migration');
const {main: runHttpAcceptance} = require('../tests/runtime/run_authenticated_workspace_http_e2e_v1');
const database = 'startak_custody_ci';
const role = 'canonical_workspace_ci_runtime';
if (process.env.STARTAK_CUSTODY_DISPOSABLE_CI !== 'true' ||
    process.env.PGHOST !== '127.0.0.1' || process.env.PGDATABASE !== database ||
    process.env.PGUSER !== 'postgres' || !/^\d+$/.test(process.env.PGPORT || '') ||
    !process.env.STARTAK_CUSTODY_SERVICE_ID) throw Error('DISPOSABLE_CI_DATABASE_REQUIRED');
const config = {host:'127.0.0.1',port:Number(process.env.PGPORT),database,connectionTimeoutMillis:5000,statement_timeout:10000};
const admin = new Pool({...config,user:'postgres',max:1});
let runtime;
async function main() {
  const identity = (await admin.query('SELECT current_database() AS db,current_user AS role')).rows[0];
  assert.equal(identity.db,database);assert.equal(identity.role,'postgres');
  assert.equal((await admin.query("SELECT to_regclass('public.canonical_workspaces') AS existing")).rows[0].existing,null);
  await admin.query('CREATE ROLE canonical_workspace_ci_runtime LOGIN NOSUPERUSER NOBYPASSRLS NOCREATEDB NOCREATEROLE NOINHERIT');
  await admin.query('GRANT USAGE ON SCHEMA public TO canonical_workspace_ci_runtime');
  const migration = generateCanonicalWorkspacePostgresMigration({runtimeRole:role});
  await admin.query(migration.schemaSql);
  await admin.query(migration.rlsMigration.sql);
  const rls = (await admin.query("SELECT relrowsecurity,relforcerowsecurity FROM pg_class WHERE oid='public.canonical_workspaces'::regclass")).rows[0];
  assert.equal(rls.relrowsecurity,true);assert.equal(rls.relforcerowsecurity,true);
  runtime = new Pool({...config,user:role,max:5});
  const roleFlags = (await runtime.query("SELECT current_user AS role,rolsuper,rolbypassrls FROM pg_roles WHERE rolname=current_user")).rows[0];
  assert.equal(roleFlags.role,role);assert.equal(roleFlags.rolsuper,false);assert.equal(roleFlags.rolbypassrls,false);
  const checks = await runHttpAcceptance({postgresPool:runtime});
  // Includes B16 verified-role attribution and unchanged-record assertion.
  assert.equal(checks,29);
  assert.equal((await runtime.query('SELECT count(*)::int AS n FROM public.canonical_workspaces')).rows[0].n,0);
  await runtime.end(); runtime=null;
  runtime=new Pool({...config,user:role,max:1});
  const rows=(await admin.query("SELECT tenant_id,workspace_id,version::int AS version,payload->>'ownerActorId' AS owner FROM public.canonical_workspaces ORDER BY tenant_id,workspace_id")).rows;
  assert.deepEqual(rows,[
    {tenant_id:'tenant-a',workspace_id:'WS-ADMIN',version:1,owner:'admin-a'},
    {tenant_id:'tenant-a',workspace_id:'WS-E2E-001',version:1,owner:'owner-a'},
    {tenant_id:'tenant-b',workspace_id:'WS-E2E-001',version:1,owner:'owner-b'},
  ]);
  const client=await runtime.connect();
  try {
    await client.query('BEGIN');
    await client.query("SELECT set_config('app.tenant_id',$1,true)",['tenant-b']);
    const visible=(await client.query("SELECT tenant_id,workspace_id,payload->>'ownerActorId' AS owner FROM public.canonical_workspaces")).rows;
    assert.deepEqual(visible,[{tenant_id:'tenant-b',workspace_id:'WS-E2E-001',owner:'owner-b'}]);
    await client.query('COMMIT');
    assert.equal((await client.query('SELECT count(*)::int AS n FROM public.canonical_workspaces')).rows[0].n,0);
  } catch(e) { await client.query('ROLLBACK');throw e; } finally { client.release(); }
  console.log('CANONICAL_WORKSPACE_POSTGRES_LIVE_RESULT=PASS http_checks='+checks+' persisted_rows=3 real_database=true synthetic_identity=true production=false');
}
main().catch(e=>{console.error('CANONICAL_WORKSPACE_POSTGRES_LIVE_RESULT=FAIL',e.message);process.exitCode=1;}).finally(async()=>{if(runtime)await runtime.end();await admin.end();});

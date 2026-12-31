'use strict';

const { requireVerifiedIdentityContext } = require('../security/verified-identity-context');
const { createSecurityAuditEvent } = require('../security/authorization-audit');
const {assertPlainJson}=require('../validation/plain-json-boundary');

const PERSISTENCE_STATUS = Object.freeze({
  STORED: 'STORED',
  NOT_FOUND: 'NOT_FOUND',
});

function requiredString(value, field) {
  if (typeof value !== 'string' || value.trim() === '') throw new TypeError(`${field} must be a non-empty string`);
  return value.trim();
}

function deepFreeze(value) {
  if (!value || typeof value !== 'object' || Object.isFrozen(value)) return value;
  Object.freeze(value);
  for (const child of Object.values(value)) deepFreeze(child);
  return value;
}

function fail(code, message = code) {
  const error = new Error(message);
  error.code = code;
  throw error;
}

function storageKey(namespace, tenantId, workspaceId) {
  return `${namespace}:${encodeURIComponent(tenantId)}:${encodeURIComponent(workspaceId)}`;
}

// A case must not claim a different project or case identifier inside its
// executable payload. Legacy payloads can omit these optional inner fields,
// but any declared identity must match the authenticated outer workspace.
function assertExecutableCaseIdentity(workspace, persisted = false) {
  const executableCase = workspace && workspace.executableCase;
  if (!executableCase || typeof executableCase !== 'object' || Array.isArray(executableCase)) return;
  for (const field of ['projectId', 'caseId']) {
    if (Object.prototype.hasOwnProperty.call(executableCase, field)
      && executableCase[field] !== workspace[field]) {
      fail(persisted ? 'WORKSPACE_PERSISTENCE_CORRUPT_RECORD' : 'WORKSPACE_RESOURCE_IDENTITY_MISMATCH');
    }
  }
}

// Reserve professional and production authority to signed external governance.
// Callers of persistence can otherwise bypass the runtime's authority guard;
// any stored record asserting a forbidden authority is quarantined on read.
function assertWorkspaceAuthorityBoundary(workspace, persisted = false) {
  const authority = workspace && workspace.authority;
  const reserved = [
    'professionalReportExternalIssuanceAuthorized',
    'releaseAuthorized',
    'mergeAuthorized',
    'deploymentAuthorized',
    'transactionAuthorized',
  ];
  if (!authority || typeof authority !== 'object' || Array.isArray(authority)
    || reserved.some((field) => authority[field] !== false)) {
    fail(persisted
      ? 'WORKSPACE_PERSISTENCE_CORRUPT_RECORD'
      : 'WORKSPACE_AUTHORITY_INVARIANT_VIOLATION');
  }
}

function parseEnvelope(raw, { tenantId, workspaceId }) {
  let parsed;
  try {
    parsed = JSON.parse(raw);
    assertPlainJson(parsed,{maxNodes:350000});
  } catch (_) {
    fail('WORKSPACE_PERSISTENCE_CORRUPT_RECORD');
  }
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) fail('WORKSPACE_PERSISTENCE_CORRUPT_RECORD');
  if (parsed.schemaVersion !== 1 || !Number.isInteger(parsed.version) || parsed.version < 1) fail('WORKSPACE_PERSISTENCE_CORRUPT_RECORD');
  if (parsed.tenantId !== tenantId || parsed.workspaceId !== workspaceId) fail('WORKSPACE_PERSISTENCE_SCOPE_VIOLATION');
  if (!parsed.workspace || typeof parsed.workspace !== 'object' || Array.isArray(parsed.workspace)
    || parsed.workspace.workspaceId !== workspaceId
    || parsed.workspace.schemaVersion !== 1
    || typeof parsed.workspace.projectId !== 'string' || !parsed.workspace.projectId.trim()
    || typeof parsed.workspace.caseId !== 'string' || !parsed.workspace.caseId.trim()
    || !parsed.workspace.executableCase || typeof parsed.workspace.executableCase !== 'object'
    || Array.isArray(parsed.workspace.executableCase)) fail('WORKSPACE_PERSISTENCE_CORRUPT_RECORD');
  // A legacy/current payload may omit workspace.tenantId, but it must never
  // contradict the authoritative tenant of its storage envelope when present.
  if (Object.prototype.hasOwnProperty.call(parsed.workspace, 'tenantId')
    && parsed.workspace.tenantId !== tenantId) fail('WORKSPACE_PERSISTENCE_CORRUPT_RECORD');
  assertExecutableCaseIdentity(parsed.workspace, true);
  assertWorkspaceAuthorityBoundary(parsed.workspace, true);
  if (!Array.isArray(parsed.history)) fail('WORKSPACE_PERSISTENCE_CORRUPT_RECORD');
  return parsed;
}

// Workspaces are private to their originating verified actor, including against
// tenant administrators absent explicit record grants. An older envelope without an attested
// owner is quarantined from all identities until a separately
// approved migration establishes ownership. Do not infer ownership from the
// mutable updatedBy audit field or an arbitrary workspace payload.
async function requireWorkspaceRecordAccess(envelope, identity, action, trustedRecordGrantResolver) {
  const owner = envelope.ownerActorId;
  if (typeof owner !== 'string' || !owner.trim()) {
    fail('WORKSPACE_RECORD_ACCESS_DENIED');
  }
  if (owner === identity.actorId) return;
  // An explicitly bound human review grant may authorize one actor to READ
  // one named workspace. Never infer a grant from shared tenant membership,
  // IC_MEMBER role alone, report content or user-provided workspace fields.
  // Defense in depth: a reviewer assignment can NEVER authorize mutation,
  // even if a trusted resolver erroneously returns allowed=true for WRITE.
  // Only the verified owner can write.
  if (action === 'READ' && typeof trustedRecordGrantResolver === 'function') {
    // The resolver must attest the exact, server-verified target tuple in
    // its return value. A stale grant from another record or a bare "allow"
    // is not an authorization, even when generated by trusted server wiring.
    const grantScope = Object.freeze({
      tenantId: identity.tenantId,
      workspaceId: envelope.workspaceId,
      projectId: envelope.workspace.projectId,
      caseId: envelope.workspace.caseId,
      ownerActorId: owner,
      actorId: identity.actorId,
      roles: Object.freeze([...identity.roles]),
      action,
    });
    let grant;
    try {
      grant = await trustedRecordGrantResolver(grantScope);
      // The resolver is trusted wiring, but its result still has to be a
      // detached data record, not executable getters or a custom prototype.
      assertPlainJson(grant);
      grant = structuredClone(grant);
    } catch (_) {
      fail('WORKSPACE_RECORD_ACCESS_DENIED');
    }
    const scopeFields = [
      'tenantId', 'workspaceId', 'projectId',
      'caseId', 'ownerActorId', 'actorId', 'action',
    ];
    if (grant && grant.allowed === true
      && typeof grant.grantRef === 'string' && grant.grantRef.trim()
      && scopeFields.every((field) => (
        typeof grantScope[field] === 'string'
        && grantScope[field].trim()
        && grant[field] === grantScope[field]
      ))) return;
  }
  fail('WORKSPACE_RECORD_ACCESS_DENIED');
}

/**
 * Creates the durable-workspace persistence boundary used by authenticated runtime code.
 *
 * Preferred providers expose getScoped()/compareAndSetScoped() so tenant/workspace scope
 * is passed as structured values originating from verified identity rather than re-parsed
 * from a storage key. Generic get()/compareAndSet() remains supported for local/test
 * adapters, but browser/host key-value providers do not silently qualify as durable
 * production persistence.
 */
function createCanonicalWorkspacePersistence({
  storageProvider,
  namespace = 'startak:canonical-workspace:v1',
  now = () => new Date().toISOString(),
  // Only trusted server-side wiring may inject a record-specific, action-bound
  // grant resolver; HTTP payloads, JWT roles, and workspace content never can.
  trustedRecordGrantResolver = null,
} = {}) {
  const hasScopedGet = Boolean(storageProvider && typeof storageProvider.getScoped === 'function');
  const hasGenericGet = Boolean(storageProvider && typeof storageProvider.get === 'function');
  if (!hasScopedGet && !hasGenericGet) throw new TypeError('storageProvider.get or storageProvider.getScoped is required');
  if (trustedRecordGrantResolver !== null && typeof trustedRecordGrantResolver !== 'function') {
    throw new TypeError('trustedRecordGrantResolver must be a function or null');
  }
  const normalizedNamespace = requiredString(namespace, 'namespace');

  const hasScopedCompareAndSet = typeof storageProvider.compareAndSetScoped === 'function';
  const hasGenericCompareAndSet = typeof storageProvider.compareAndSet === 'function';
  const hasAtomicCompareAndSet = hasScopedCompareAndSet || hasGenericCompareAndSet;
  const providerName = typeof storageProvider.providerName === 'function'
    ? storageProvider.providerName()
    : 'UnknownStorageProvider';

  async function providerGet({ key, tenantId, workspaceId }) {
    if (hasScopedGet) {
      return storageProvider.getScoped({
        namespace: normalizedNamespace,
        key,
        tenantId,
        workspaceId,
      });
    }
    return storageProvider.get(key);
  }

  async function providerCompareAndSet({
    key,
    tenantId,
    workspaceId,
    expectedRaw,
    nextRaw,
    expectedVersion,
    nextVersion,
  }) {
    if (hasScopedCompareAndSet) {
      return storageProvider.compareAndSetScoped({
        namespace: normalizedNamespace,
        key,
        tenantId,
        workspaceId,
        expectedRaw,
        nextRaw,
        expectedVersion,
        nextVersion,
      });
    }
    return storageProvider.compareAndSet(key, expectedRaw, nextRaw);
  }

  async function load({ identityContext, workspaceId } = {}) {
    const identity = requireVerifiedIdentityContext(identityContext);
    if (!identity.roles.some(role => ['VIEWER','ANALYST','IC_MEMBER','ADMIN'].includes(role))) fail('ROLE_NOT_AUTHORIZED');
    const normalizedWorkspaceId = requiredString(workspaceId, 'workspaceId');
    const key = storageKey(normalizedNamespace, identity.tenantId, normalizedWorkspaceId);
    const raw = await providerGet({
      key,
      tenantId: identity.tenantId,
      workspaceId: normalizedWorkspaceId,
    });
    if (raw == null) return null;
    const envelope = parseEnvelope(String(raw), {
      tenantId: identity.tenantId,
      workspaceId: normalizedWorkspaceId,
    });
    await requireWorkspaceRecordAccess(envelope, identity, 'READ', trustedRecordGrantResolver);
    return deepFreeze(envelope);
  }

  async function save({
    identityContext,
    workspace,
    expectedVersion,
    operationId,
    occurredAt,
  } = {}) {
    const identity = requireVerifiedIdentityContext(identityContext);
    if (!identity.roles.some(role => ['ANALYST','ADMIN'].includes(role))) fail('ROLE_NOT_AUTHORIZED');
    if (!workspace || typeof workspace !== 'object' || Array.isArray(workspace)) throw new TypeError('workspace is required');
    // Validate and persist the same detached JSON snapshot. A caller can
    // otherwise mutate the original object while providerGet is awaited,
    // changing tenant, project, attribution or authority after validation.
    try {
      assertPlainJson(workspace,{maxNodes:350000});
      workspace = structuredClone(workspace);
    } catch (_) {
      fail('INVALID_CANONICAL_WORKSPACE');
    }
    if (!workspace || typeof workspace !== 'object' || Array.isArray(workspace)) {
      fail('INVALID_CANONICAL_WORKSPACE');
    }
    const workspaceId = requiredString(workspace.workspaceId, 'workspace.workspaceId');
    const projectId = requiredString(workspace.projectId, 'workspace.projectId');
    const caseId = requiredString(workspace.caseId, 'workspace.caseId');
    // Reject noncanonical resource identifiers rather than persisting a record
    // whose payload and storage key disagree or whose project identity is ambiguous.
    if (workspace.workspaceId !== workspaceId || workspace.projectId !== projectId
      || workspace.caseId !== caseId) {
      fail('WORKSPACE_RESOURCE_IDENTITY_MISMATCH');
    }
    // Direct internal callers must not bypass schema and actor attribution
    // checks that the higher-level runtime already performs.
    if (workspace.schemaVersion !== 1) fail('UNSUPPORTED_WORKSPACE_SCHEMA');
    if (!workspace.executableCase || typeof workspace.executableCase !== 'object'
      || Array.isArray(workspace.executableCase)) fail('INVALID_CANONICAL_WORKSPACE');
    const declaredActorId = workspace.attribution?.actorId;
    if (declaredActorId != null
      && (typeof declaredActorId !== 'string' || !declaredActorId.trim()
        || declaredActorId.trim() !== identity.actorId)) {
      fail('WORKSPACE_ATTRIBUTION_MISMATCH');
    }
    // Direct callers of persistence must obey the verified tenant contract,
    // even when they bypass the normal runtime and HTTP validation layers.
    if (Object.prototype.hasOwnProperty.call(workspace, 'tenantId')
      && workspace.tenantId !== identity.tenantId) {
      fail('WORKSPACE_TENANT_SCOPE_MISMATCH');
    }
    assertExecutableCaseIdentity(workspace);
    assertWorkspaceAuthorityBoundary(workspace);
    const opId = requiredString(operationId, 'operationId');
    if (!Number.isInteger(expectedVersion) || expectedVersion < 0) throw new TypeError('expectedVersion must be an integer >= 0');
    if (!hasAtomicCompareAndSet) fail('ATOMIC_PERSISTENCE_REQUIRED');

    const key = storageKey(normalizedNamespace, identity.tenantId, workspaceId);
    const currentRawValue = await providerGet({
      key,
      tenantId: identity.tenantId,
      workspaceId,
    });
    const currentRaw = currentRawValue == null ? null : String(currentRawValue);
    const current = currentRaw == null
      ? null
      : parseEnvelope(currentRaw, { tenantId: identity.tenantId, workspaceId });
    const currentVersion = current ? current.version : 0;

    // Authorize the individual object before exposing its version or
    // attempting a write; tenant-match plus role alone is not sufficient.
    if (current) await requireWorkspaceRecordAccess(current, identity, 'WRITE', trustedRecordGrantResolver);
    // A caller-supplied role is descriptive, not an authorization source.
    // Preserve object-access masking before validating this attribution.
    // Missing/null roles remain compatible with legacy workspace snapshots.
    const declaredRole = workspace.attribution?.actorRole;
    if (declaredRole != null &&
      (typeof declaredRole !== 'string' || !identity.roles.includes(declaredRole))) {
      fail('WORKSPACE_ATTRIBUTION_MISMATCH');
    }
    if (expectedVersion !== currentVersion) fail('WORKSPACE_VERSION_CONFLICT');
    if (current && (
      current.workspace.projectId !== workspace.projectId
      || current.workspace.caseId !== workspace.caseId
    )) fail('WORKSPACE_RESOURCE_IDENTITY_MISMATCH');

    const timestamp = requiredString(occurredAt || now(), 'occurredAt');
    const auditEvent = createSecurityAuditEvent({
      eventId: opId,
      occurredAt: timestamp,
      identity,
      action: 'SAVE_WORKSPACE',
      resourceType: 'CANONICAL_WORKSPACE',
      resourceId: workspaceId,
      decision: 'ALLOW',
      reason: 'VERIFIED_IDENTITY_AUTHORIZED_PERSISTENCE',
      metadata: {
        provider: providerName,
        previousVersion: currentVersion,
        nextVersion: currentVersion + 1,
      },
    });

    const next = {
      schemaVersion: 1,
      tenantId: identity.tenantId,
      workspaceId,
      version: currentVersion + 1,
      updatedAt: timestamp,
      updatedBy: identity.actorId,
      // Never take record ownership from caller-supplied workspace attributes.
      // Existing records preserve original ownership; legacy ownerless records stay
      // quarantined pending independently authorized backfill.
      ownerActorId: current ? (current.ownerActorId || null) : identity.actorId,
      workspace,
      history: [...(current ? current.history : []), auditEvent],
      authority: {
        productionPersistenceValidated: false,
        externalDatabaseDeploymentRequired: true,
        transactionAuthorized: false,
      },
    };
    const nextRaw = JSON.stringify(next);
    const stored = await providerCompareAndSet({
      key,
      tenantId: identity.tenantId,
      workspaceId,
      expectedRaw: currentRaw,
      nextRaw,
      expectedVersion: currentVersion,
      nextVersion: currentVersion + 1,
    });
    if (stored !== true) fail('WORKSPACE_CONCURRENT_WRITE_CONFLICT');

    return deepFreeze(JSON.parse(nextRaw));
  }

  return Object.freeze({
    load,
    save,
    providerName,
    capabilities: Object.freeze({
      atomicCompareAndSet: hasAtomicCompareAndSet,
      tenantKeyIsolation: true,
      structuredTenantScope: hasScopedGet && hasScopedCompareAndSet,
      productionPersistenceValidated: false,
      externalDatabaseDeploymentRequired: true,
    }),
    semantics: 'This runtime enforces tenant and per-record ownership; a separately injected trusted server-side resolver can grant exact-workspace/actor/action review access. A common role/tenant or caller-declared grant never suffices. ADMIN has no blanket record access; unowned legacy records are quarantined. This does not prove deployment of a grant registry, IdP, RLS, backups or production authorization.',
  });
}

module.exports = {
  PERSISTENCE_STATUS,
  createCanonicalWorkspacePersistence,
};
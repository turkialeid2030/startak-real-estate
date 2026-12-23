'use strict';

// Display provenance only. Never treat a conversion as verification of inputs.
const origins = ['DEMO', 'NEW', 'CONVERTED_DEMO', 'SAVED'];
function workspaceOrigin(record) {
  if (Object.hasOwn(record, 'workspaceOrigin') && !origins.includes(record.workspaceOrigin)) {
    throw new TypeError('INVALID_WORKSPACE_ORIGIN');
  }
  if (record.provenance?.kind === 'DEMO' || record.provenance?.isDemo === true) return 'DEMO';
  return record.workspaceOrigin ?? 'SAVED';
}

function originForCopy(origin, confirmed = false) {
  if (!origins.includes(origin)) throw new TypeError('INVALID_WORKSPACE_ORIGIN');
  if (origin !== 'DEMO') return origin;
  if (confirmed === false) return 'DEMO';
  if (confirmed !== true) throw new TypeError('DEMO_REAL_DEAL_CONFIRMATION_REQUIRED');
  return 'CONVERTED_DEMO';
}

module.exports = { workspaceOrigin, originForCopy };

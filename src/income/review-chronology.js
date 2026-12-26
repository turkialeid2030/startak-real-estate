'use strict';
const {strictCalendarDateMs} = require('../validation/strict-calendar-instant');

// Early policies overloaded reviewedAt. Do not silently reinterpret those
// records. A separate effective date and its source opt into the common rule.
// All fields are included in the existing policy hash in both engines.
function reviewChronology(policy, asOfDate) {
  if (!Object.hasOwn(policy, 'policyEffectiveAt') && !Object.hasOwn(policy, 'policyEvidenceRef')) return null;
  const blockers = [];
  const asOf = strictCalendarDateMs(asOfDate);
  const effective = strictCalendarDateMs(policy.policyEffectiveAt);
  const reviewed = strictCalendarDateMs(policy.reviewedAt);
  if (!Number.isFinite(asOf)) blockers.push('C11_POLICY_AS_OF_INVALID');
  if (!Object.hasOwn(policy, 'policyEffectiveAt') || !Number.isFinite(effective)) {
    blockers.push('C11_POLICY_EFFECTIVE_AT_INVALID');
  } else if (effective > asOf) blockers.push('C11_POLICY_NOT_YET_EFFECTIVE');
  if (!Object.hasOwn(policy, 'policyEvidenceRef') ||
      typeof policy.policyEvidenceRef !== 'string' || !policy.policyEvidenceRef.trim()) {
    blockers.push('C11_POLICY_EFFECTIVE_EVIDENCE_REQUIRED');
  }
  if (!Object.hasOwn(policy, 'reviewedAt') || !Number.isFinite(reviewed)) {
    blockers.push('C11_POLICY_REVIEWED_AT_INVALID');
  } else if (reviewed < asOf) blockers.push('C11_POLICY_REVIEW_BEFORE_AS_OF');
  return blockers;
}
module.exports = {reviewChronology};

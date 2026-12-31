'use strict';

// Structural qualification only. The evidence custodian must inspect
// original reports and attest the legal-entity match, auditor and dates.
// A hash preserves document integrity; it never proves signature authenticity.
const token = v => typeof v==='string' && /^[a-f0-9]{64}$/.test(v);
const date = v => typeof v==='string' && /^\d{4}-\d{2}-\d{2}$/.test(v) &&
  Number.isFinite(Date.parse(v)) && new Date(v).toISOString().slice(0,10)===v;
const OPINIONS = new Set(['UNMODIFIED','QUALIFIED','ADVERSE','DISCLAIMER']);
const keys = ['entityHash','periodEnd','issuedOn','statementHash','auditorReportHash','auditorIdHash','reviewerHash','opinionCode','scope'];

function qualifyAuditedEvidence(record) {
  const rows=record?.auditEvidence;
  const facts=record?.input?.facts;
  if (!Array.isArray(rows)||rows.length!==3||!Array.isArray(facts)||
      !Array.isArray(record.documentHashes)||!token(record.tenantHash)||
      !date(record.observedThrough)) return false;
  if(rows.some(r=>!r||typeof r!=='object'||Array.isArray(r)||
    Object.keys(r).length!==keys.length||!keys.every(k=>Object.hasOwn(r,k))||
    r.entityHash!==record.tenantHash||r.scope!=='STANDALONE_LEGAL_ENTITY'||
    !date(r.periodEnd)||!date(r.issuedOn)||r.issuedOn<r.periodEnd||
    r.issuedOn>record.observedThrough||!OPINIONS.has(r.opinionCode)||
    ![r.statementHash,r.auditorReportHash,r.auditorIdHash,r.reviewerHash].every(token)||
    !record.documentHashes.includes(r.statementHash)||!record.documentHashes.includes(r.auditorReportHash))) return false;
  const ordered=[...rows].sort((a,b)=>a.periodEnd.localeCompare(b.periodEnd));
  if(new Set(rows.map(r=>r.statementHash)).size!==3 ||
    new Set(rows.map(r=>r.auditorReportHash)).size!==3) return false;
  // Require three distinct consecutive fiscal years. A changed year-end or
  // shortened/extended accounting period needs a separately approved protocol.
  for(let i=1;i<ordered.length;i++){
    const days=(Date.parse(ordered[i].periodEnd)-Date.parse(ordered[i-1].periodEnd))/86400000;
    if(days<350||days>380||Number(ordered[i].periodEnd.slice(0,4))!==Number(ordered[i-1].periodEnd.slice(0,4))+1) return false;
  }
  const latest=ordered[2];
  const annual=facts.filter(f=>f?.key==='annualStatementSAR'&&f.status==='VERIFIED');
  const three=facts.filter(f=>f?.key==='auditedFinancialStatements3Y'&&f.status==='VERIFIED');
  return annual.length===1 && annual[0].sourceRef===latest.statementHash &&
    annual[0].value?.periodEnd===latest.periodEnd &&
    three.length===1 && [latest.statementHash,latest.auditorReportHash].includes(three[0].sourceRef);
}
module.exports={qualifyAuditedEvidence};

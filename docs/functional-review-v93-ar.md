# مراجعة V9.3 للوحدات المتبقية في V9.2

المرجع هو d9c8d4605703bc5f7e85d5e61d73593b52da64fe. راجعت ملفات قائمة المرحلة السابقة على ذلك الإصدار. الأعمدة تصف الشيفرة والغرض من الربط. علامة الاستدعاء أو وجود الملف لا تثبت التشغيل الحي. العدد في العمود الأخير يخص أسطر المرجع دون الأسطر الفارغة الختامية.

- ربط الحسابات يستعمل محددات المبنى والأرض وتعريفات معايير القرار وحقول التمويل دون استبدال المحركات.
- التوافق والدراسات يحتاجان مراجعة المستهلك الحالي قبل تغيير استيراد أو افتراض قديم.
- مراجعات الذكاء الاصطناعي محكومة بمصدر الحزمة والصلاحيات والتقييم المستقل. لا تمرر حزم المضيف الموثوق من المتصفح.
- بيانات المصادر والامتثال تحتاج إثبات الحقوق وتاريخ السريان. الاختبارات لا تمنح حقوق استخدام.
- التحقق التشغيلي يحتاج بيئة وتفويضًا مناسبين. تبقى مهام الاستعادة والاختبار التشغيلي وقرار الإنتاج خارج ملف العقار.
- احتُفظ بقيود لوحات التقرير والمراجعة الثلاث. ملفا التجميع يعيدان تصدير وحدات أخرى. ملف التخزين لتعريف واجهة البرمجة.

## الوحدات الـ84

| الملف | التصنيف | مثال من الشيفرة | الأسطر |
|---|---|---|---:|
| `src/ai/ai-report-review-handoff.js` | وكلاء ونماذج | `evaluateAiReportReviewAccess` | 50 |
| `src/ai/finance-specialist-review.js` | وكلاء ونماذج | `reviewFinanceCase` | 35 |
| `src/ai/governed-generative-intelligence.js` | وكلاء ونماذج | `verifyProfileIntegrity` | 456 |
| `src/ai/governed-live-provider-gateway.js` | وكلاء ونماذج | `verifyGroundingManifest` | 564 |
| `src/ai/lifecycle-review.js` | وكلاء ونماذج | `reviewLifecycle` | 22 |
| `src/ai/proof-grounded-ai-runtime.js` | وكلاء ونماذج | `evaluateProofGroundedProviderReadiness` | 93 |
| `src/ai/provider-production-readiness.js` | وكلاء ونماذج | `verifyProductionProviderConfiguration` | 230 |
| `src/ai/spatial-review.js` | وكلاء ونماذج | `reviewSpatialCase` | 21 |
| `src/ai/specialist-binding.js` | وكلاء ونماذج | `nativeBinding` | 61 |
| `src/ai/specialist-evidence.js` | وكلاء ونماذج | `retrieveForReview` | 45 |
| `src/ai/specialist-handoff.js` | وكلاء ونماذج | `narrativeTask` | 81 |
| `src/assumptions/migration-comparison.js` | توافق ودراسات | `buildAssumptionMigrationComparison` | 52 |
| `src/compliance/pdpl-engineering-controls.js` | مصادر وامتثال | `evaluatePdplEngineeringControls` | 102 |
| `src/compliance/regulatory-closure-evidence.js` | مصادر وامتثال | `buildRegulatoryClosureEvidence` | 206 |
| `src/compliance/saudi-regulatory-privacy-source-baseline.js` | مصادر وامتثال | `assessSaudiRegulatoryPrivacyBaseline` | 206 |
| `src/compliance/saudi-regulatory-source-registry.js` | مصادر وامتثال | `evaluateSaudiRegulatoryRegistry` | 159 |
| `src/contracts/criterion-result.js` | ربط الحسابات | `CRITERION_RESULT_FIELDS` | 10 |
| `src/contracts/financing-result.js` | ربط الحسابات | `FINANCING_RESULT_FIELDS` | 64 |
| `src/cost/index.js` | توافق ودراسات | `./cost-approach-inputs` | 7 |
| `src/esg/index.js` | توافق ودراسات | `./esg-evidence` | 7 |
| `src/hbu/index.js` | توافق ودراسات | `./hbu-workflow` | 7 |
| `src/i18n/index.js` | توافق ودراسات | `getLocale` | 20 |
| `src/income/index.js` | توافق ودراسات | `./professional-income-forecast` | 10 |
| `src/inspection/index.js` | توافق ودراسات | `./inspection-lifecycle` | 9 |
| `src/integration-governance/adapter-permission-policy.js` | مصادر وامتثال | `evaluateAdapterPermission` | 138 |
| `src/integration-governance/adapters/google-drive-document-ingestion.js` | مصادر وامتثال | `buildGoogleDriveDocumentIngestion` | 140 |
| `src/integration-governance/audit-event.js` | مصادر وامتثال | `createIntegrationAuditEvent` | 125 |
| `src/integration-governance/canonical-source-metadata.js` | مصادر وامتثال | `createCanonicalSourceMetadata` | 147 |
| `src/integration-governance/spreadsheet/controlled-export.js` | مصادر وامتثال | `buildControlledSpreadsheetExport` | 298 |
| `src/integration-governance/spreadsheet/governed-csv-import.js` | مصادر وامتثال | `buildGovernedCsvSpreadsheetImport` | 105 |
| `src/integration-governance/spreadsheet/parsers/csv-literal-parser.js` | مصادر وامتثال | `parseCsvRows` | 284 |
| `src/land/index.js` | توافق ودراسات | `./land-valuation-inputs` | 7 |
| `src/migrations/legacy-saved-deal-adapter.js` | توافق ودراسات | `buildAssumptionGovernanceDomainOutputs` | 96 |
| `src/modules/studies/existing-building/index.js` | ربط الحسابات | `../../../contracts/study-type` | 38 |
| `src/modules/studies/land-development/index.js` | ربط الحسابات | `../../../contracts/study-type` | 22 |
| `src/observability/governed-operational-telemetry.js` | تحقق تشغيلي | `verifyTelemetryEvent` | 65 |
| `src/pilot-readiness/index.js` | تحقق تشغيلي | `evaluateControlledPilotReadiness` | 45 |
| `src/pilot/controlled-pilot-readiness-v2.js` | تحقق تشغيلي | `buildControlledPilotReadinessV2` | 143 |
| `src/pilot/pilot-execution-evidence-pack.js` | تحقق تشغيلي | `buildPilotExecutionEvidencePack` | 202 |
| `src/planning/index.js` | توافق ودراسات | `./planning-evidence` | 10 |
| `src/portfolio/index.js` | توافق ودراسات | `./portfolio-concentration` | 5 |
| `src/production-readiness/controlled-production-activation.js` | تحقق تشغيلي | `buildControlledProductionActivation` | 325 |
| `src/production-readiness/human-go-live-decision.js` | تحقق تشغيلي | `recordHumanGoLiveDecision` | 176 |
| `src/production-readiness/institutional-go-live-gate.js` | تحقق تشغيلي | `buildInstitutionalGoLiveGate` | 228 |
| `src/production-readiness/post-deployment-human-review.js` | تحقق تشغيلي | `normalizeMonitoringConditions` | 218 |
| `src/production-readiness/post-production-deployment-evidence.js` | تحقق تشغيلي | `buildPostProductionDeploymentEvidence` | 286 |
| `src/production-readiness/post-rollback-human-review.js` | تحقق تشغيلي | `recordPostRollbackHumanReview` | 211 |
| `src/production-readiness/production-deployment-evidence.js` | تحقق تشغيلي | `buildProductionDeploymentEvidence` | 207 |
| `src/production-readiness/production-follow-up-action-closure-decision.js` | تحقق تشغيلي | `recordProductionFollowUpActionClosureDecision` | 207 |
| `src/production-readiness/production-follow-up-action-closure.js` | تحقق تشغيلي | `buildProductionFollowUpActionClosureEvidence` | 201 |
| `src/production-readiness/production-readiness-audit.js` | تحقق تشغيلي | `buildProductionReadinessAudit` | 121 |
| `src/production-readiness/production-rollback-execution-evidence.js` | تحقق تشغيلي | `buildProductionRollbackExecutionEvidence` | 274 |
| `src/production-readiness/production-service-continuity-decision.js` | تحقق تشغيلي | `recordProductionServiceContinuityDecision` | 204 |
| `src/production-readiness/production-service-continuity.js` | تحقق تشغيلي | `buildProductionServiceContinuityEvidence` | 287 |
| `src/property/index.js` | توافق ودراسات | `./property-evidence-bridge` | 9 |
| `src/qualification/controlled-backup-restore-qualification.js` | تحقق تشغيلي | `verifyCompletedBackupRestoreQualification` | 475 |
| `src/qualification/controlled-dr-failover-qualification.js` | تحقق تشغيلي | `createControlledDrFailoverQualification` | 559 |
| `src/qualification/controlled-observability-incident-qualification.js` | تحقق تشغيلي | `verifyCompletedObservabilityQualification` | 455 |
| `src/qualification/controlled-staging-api-security-qualification.js` | تحقق تشغيلي | `verifyCompletedStagingApiSecurityQualification` | 416 |
| `src/qualification/controlled-staging-postgres-qualification.js` | تحقق تشغيلي | `verifyCompletedStagingPostgresQualification` | 358 |
| `src/qualification/final-engineering-release-candidate.js` | تحقق تشغيلي | `verifyFinalEngineeringReleaseCandidate` | 236 |
| `src/qualification/independent-release-qualification.js` | تحقق تشغيلي | `verifyCanonicalReleaseEvidence` | 337 |
| `src/qualification/independent-security-uat-evidence-gate.js` | تحقق تشغيلي | `verifyCompletedSecurityUatBundle` | 494 |
| `src/qualification/performance-resilience-qualification.js` | تحقق تشغيلي | `verifyPerformanceSlo` | 597 |
| `src/qualification/productization-release-candidate-evidence-bundle.js` | تحقق تشغيلي | `buildProductizationReleaseCandidateEvidenceBundle` | 338 |
| `src/regulatory-intelligence/index.js` | مصادر وامتثال | `evaluateRegulatoryContext` | 132 |
| `src/runtime/production-qualification-service.js` | تحقق تشغيلي | `evaluateProductionQualification` | 285 |
| `src/security/postgres-runtime-rls-probe.js` | تحقق تشغيلي | `runPostgresRuntimeRlsProbe` | 428 |
| `src/security/production-security-review-evidence.js` | تحقق تشغيلي | `buildProductionSecurityReviewEvidence` | 188 |
| `src/security/security-qualification-evidence.js` | تحقق تشغيلي | `verifySecurityQualificationEvidence` | 429 |
| `src/source-ingestion/manual-reference-ingestion.js` | مصادر وامتثال | `createManualReferenceRecord` | 133 |
| `src/source-ingestion/reference-evidence-lineage.js` | مصادر وامتثال | `linkReferenceSnapshotToEvidence` | 179 |
| `src/source-ingestion/reference-synchronization.js` | مصادر وامتثال | `assessRefreshDue` | 134 |
| `src/source-intelligence/activation-readiness.js` | مصادر وامتثال | `assessSourceActivation` | 49 |
| `src/source-intelligence/governed-non-api-acquisition.js` | مصادر وامتثال | `buildGovernedNonApiAcquisitionPlan` | 453 |
| `src/source-intelligence/governed-source-bridge.js` | مصادر وامتثال | `evaluateGovernedSourceBridge` | 46 |
| `src/source-intelligence/governed-source-operational-readiness.js` | مصادر وامتثال | `verifySourceOperationalRecord` | 129 |
| `src/source-intelligence/structured-source-replay.js` | مصادر وامتثال | `structuredSourceSchemaHash` | 82 |
| `src/sources/official-source-data-rights-readiness.js` | مصادر وامتثال | `verifyRequiredSourceUniverse` | 301 |
| `src/sources/saudi-official-source-catalog.js` | مصادر وامتثال | `validateSourceObservation` | 135 |
| `src/standards/external-source-verification.js` | مصادر وامتثال | `assessExternalStandardsSourceBatch` | 204 |
| `src/standards/standard-rule-engine.js` | مصادر وامتثال | `evaluateRuleProductionEligibility` | 156 |
| `src/storage/controlled-postgres-migration-runner.js` | تحقق تشغيلي | `runControlledCanonicalWorkspaceMigration` | 336 |
| `src/uncertainty/index.js` | توافق ودراسات | `./monte-carlo-governance` | 6 |

## الملفات الستة الأخرى

| الملف | التصنيف | مثال من الشيفرة | الأسطر |
|---|---|---|---:|
| `src/components/GovernedReportExportPanel.jsx` | واجهة مقيّدة | `reasonText` | 112 |
| `src/components/GuidedDecisionStatusPanel.jsx` | واجهة مقيّدة | `../decision-governance/guided-ui-status` | 90 |
| `src/components/IntegratedCaseReviewPanel.jsx` | واجهة مقيّدة | `statusLabel` | 212 |
| `src/development/index.js` | إعادة تصدير | `./development-property` | 9 |
| `src/server/index.js` | إعادة تصدير | `./canonical-workspace-http-api` | 6 |
| `src/storage/storage-provider.js` | تعريف تخزين | `StorageProvider` | 5 |

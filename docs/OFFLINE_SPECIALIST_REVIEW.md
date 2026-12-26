# Specialist review for STARTAK Real Estate

The shared candidate module owns twelve research IDs, four runtime profiles and their task mapping.
The gateway rejects research-only IDs in this registry. The production adapter still requires its
explicit protocol, endpoint, policy, identity, quota and cost controls. This change issues no credentials,
alters no billing settings and makes no new model calls. An exact ID in documentation does not
establish account entitlement, current price, permitted processing location or benchmark results.

## Local use

In project review, open offline model response review and select a specialty before entering rows.
This filters the synthetic task comparison. The screen identifies its reference engine. It does
not execute a case or send documents. Pair selection uses matched cases, class coverage, configured
bounds and total pair cost. A second provider does not constitute an independent professional review.
The programmatic pairForReview option maxLatencyMs requires measured latencyMs on each eligible run.
No retry, live dispatch, purchasing or acceptance follows.

For native calculations, from the repository root run

```sh
node tools/specialist-review.cjs < local-input.json
```

Keep input outside source control. Use a JSON object with unique keys from src/ai/specialists.js.
Each value is the original single-argument packet for the named engine. No implicit conversion
between portfolios, legal scopes, dates or subjects is performed. Input is limited to 2 MiB.
The command returns only statuses and counts. Read nativeStatus even if state is ENGINE_RETURNED.
HOLD and invalid packets stay held. Missing tasks are never inferred. Inspect the underlying
engine directly in a trusted process for validation errors. The review function in
src/ai/specialist-review.js returns native results in memory and must not be logged or exposed
as a network endpoint. The audit wrapper provides the standard digest function. The risk wrapper
binds two positive triangular marginals, stabilizedNoiSar and marketCapRate (fraction), to
direct capitalization, with a maximum of 10,000 iterations. See tests/ai/run_specialist_review.js.

The retrieval function in src/ai/specialist-evidence.js expects a C22 request, a pre-authorized
public text collection and an independently supplied scope with tenantId, requestHashSha256, permittedHashes, caseId, propertyRef,
specialistId and asOf. The caller must establish rights and tenant isolation before loading records.
Only exact content matches within the validity window return citations. Local word matches do not
establish truth, title, valuation or legal rights. The module has no vector service or live generation.

## Optional valuation experiment

Use Python 3.12 in an isolated Linux CPU environment with tools/requirements-offline-valuation.txt
and Node on PATH. The optional stack is separate from application installation. Run

```sh
python tests/valuation/test_offline_valuation_research.py
python tools/offline-valuation-research.py < synthetic-cohort.json
```

The test defines the schema. Supply only synthetic data. Use distinct properties, at least 60
training observations and 30 to 500 holdout observations for a single city, asset type and right.
The cutoff precedes all holdout executions. The trend uses at least six historical months including
the prior month. The location model is a log-linear coordinate baseline. The hedonic model uses
age and area. SHAP summarizes absolute log-price contributions from XGBoost only. The other fits
are LightGBM, CatBoost and monthly trend. The existing matched-cohort calculator handles all metrics.
Its CSV panel accepts these six prediction IDs alongside the original five identifiers, retaining
the five-file limit. No calibration, causal effect, ranking or market accuracy is certified.
Independent licensed data, origin and timestamp verification, spatial holdouts and professional
review remain necessary before any external claim.

## Checks

Run node tests/ai/run_specialist_review.js, node tests/ai/run_model_evaluation.js,
node tests/ai/offline-coverage.test.js and node tests/valuation/challenger-benchmark-research.test.js.
Run tests/e2e/run_project_review.js against a local preview for both languages and both widths.
Synthetic runs are excluded from external evidence.

## Review handoff and imagery

The host must bind the request digest and tenant ID independently of the submitted packet.
Each document carries tenantId, caseId, propertyRef, specialistId and text.
The offline validateHandoff function checks the six C22 task classes and the ordered analyst,
challenger and synthesizer outputs against current citations, valid financial state and the
native role guard. It never generates text or makes a model call. Accepted syntax and citation
membership do not prove semantic agreement. Human verification remains mandatory.

The optional screenLocalChange function accepts two co-registered 8-bit grayscale arrays with
the same tenant, case, property, grid, band, method and dimensions. Supply an intersection mask
of usable pixels, threshold and dated scope. The caller is responsible for rights, alignment,
cloud and shadow masking, radiometric comparability and provenance. A difference in brightness
can reflect lighting or season. It cannot establish building work, floor area or a valuation.
It is deliberately excluded from automatic C20 evidence creation. See the synthetic examples
in tests/ai/run_specialist_review.js.

## Replaying a native result before human review

Use the Node functions in src/ai/specialist-handoff.js for engine-backed reviews.
The host authorizes one scope (tenantId, caseId, projectId, propertyRef, specialistId,
contextVersionId, asOf, permittedHashes). It supplies a context with nativePacket,
documents, query, decisionQuality, dossier and financialModelStatus, plus the original
C22 template and evidence references. Use immutable JSON snapshots, including an
explicit createdAt on portfolio packets. For a portfolio use its portfolioId in
propertyRef. The market engine checks case identity only. Simulation inputs do not
contain native subject identifiers. In those cases the host must verify attribution
before calling this API.

1. Call prepareNativeRequest(scope, context, template). Reject preparation errors.
   This runs the native engine and binds its packet, result, query, review context
   and scope to one digest inside the C22 request. Only specific reviewable engine
   statuses can proceed. No numeric narrative is authorized.
2. Store request.requestHashSha256 in the trusted session separately from the
   submitted responses. Use it as evidenceHash on all three qualitative outputs.
3. Call validateNativeHandoff(trustedSession, {...context, request, outputs}) with
   the current host context. The engine runs again. Require nativeReplayed === true
   and OFFLINE_HUMAN_REVIEW_REQUIRED before showing a human the review queue.
   ABSTAIN requires investigation or fresh preparation. Never retry via a less
   restrictive path. A digest binds contents but cannot verify a person's identity.
4. The older validateHandoff supports citation-only tests. Such results indicate
   nativeReplayed === false. A supplied packet or output digest always triggers
   the replay checks. No path grants approval, provider access or a transaction.

The synthetic examples in tests/ai/run_specialist_review.js cover a reproducible
simulation and changes to the underlying packet, evidence, scope and dossier.

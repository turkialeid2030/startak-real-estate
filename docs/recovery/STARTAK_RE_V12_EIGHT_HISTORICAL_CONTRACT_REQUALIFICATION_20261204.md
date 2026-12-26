# V12.0 historical contract requalification — 2026-12-04

Exact source candidate: `b663715de8c7232c81773da41b6f7d7005a40399`. Local isolated archive verified 1,704 tracked source/test/characterization blobs against Git. Existing modern recovery suites and related consumers ran with a bounded pool of three workers: 13/13 passed. Result register SHA-256: `5d20d7c9a429570d852874f41774e67afab82c4f09c44b5c6e4a337ff20d10d3`.

## Historical fixture replay and corrected synthetic inputs

| PR / scope | Verified old rejection / mismatch | Requalified synthetic path |
|---|---|---|
| #491 C10 | Explicit market scope absent | Explicit case-specific market context/geography/asset; two classifications including liquidity 5, no transaction authority |
| #493 C11 | Original lease records absent; policy review after as-of | Original three synthetic lease records and review at cutoff; rent SAR 1,050,000, occupied 1,000 sqm, vacant 200 sqm, tenant concentration; rejects late review and missing records |
| #514 C19 | Explicit context absent | Explicit case and market scope; adjusted 950 and unchanged 1,200 SAR/sqm, no transaction authority |
| #516 C20 | Explicit scope absent; different provider/capability in each observation | Same synthetic series provider/capability per signal; population +150 (+15%), travel -7 minutes (-20%); rejects missing scope |
| #518 C21 | Explicit scope absent | Scoped listing/amenity review, asking price 2,000 SAR/sqm and utility score 72; zero executed-transaction evidence; no transaction authority |
| #476 C2S | Explicit case and evidence scope absent | Scoped synthetic official evidence classification READY; decisionReady and transactionAuthorized false |
| #471 C3 | Historical asserted method results lack canonical packets and scope | Explicitly rejects original unreproducible inputs; scoped but missing packets still held. Modern canonical arithmetic and source rebuilding tests independently PASS. No end-to-end full governed reconciliation positive case established by this replay. |
| #477 C3I/C2S | Selection before market binding | Corrected synthetic binding precedes selection; canonical whole-property input and calculation PASS, transactionAuthorized false. Full three-approach C3I reconciliation and independent source provenance still not established. |

The new regression is a **scoped fixture replay** derived from the historical fixture prefixes; it does not replace their complete original assertions. Synthetic dates/providers were changed solely to construct valid test data for current contracts; no real evidence was backdated or reclassified. No source/business logic changed, no acceptance rule lowered. Initial test authoring syntax failure (unfinished helper) corrected; subsequent C20 provider-only adjustment was insufficient and failed; both provider and capability now consistently represent the same synthetic signal. Final run printed eight PASS markers, exit 0. New test Git blob `e44b7c381a7997c9f925d5314e397945f2ce367f`, SHA-256 `27989CECC951FD92BC0850BCDD8EBE94BF087EE71D3E8E59CC921F305F3DA1BA`. Final run log SHA-256 `335BBCC863A5A793D3C51E4C3B039EAA68F48893D2D580D2241F410A41821B41`. Test is eligible for existing architecture regression discovery. Historical original tests and nine-failure register remain available; do not claim complete historical parity, independent data rights, professional approval, or production readiness. All originating PRs remain subject to full scope disposition; security and external authorization gates remain HOLD.

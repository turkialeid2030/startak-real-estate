# Historical regression replay — V12.0, 2026-12-04

Scope: STARTAK RE historical tests absent from the integration candidate `36827de3801bc8c0f96cb1c70fcf2e45d94d653b`. All ten recovered test blobs matched the historical register and were run in an isolated source archive. One passed; nine failed. The failures are not accepted as waived, retired, or fixed. The same nine failed with the same observed statuses/errors when the only two source changes since predecessor `7c2c032b7a0827dc0a198668702faa9227ff457d` were temporarily replaced with predecessor blobs, then restored and hash-verified. This differential rules out the latest empty-required-evidence correction as the cause of those observed failures; it does not establish complete historical parity or whether each earlier divergence is intentional.

| Historical PR | Test scope | Observed result | Required disposition |
|---|---|---|---|
| #471 | C3 sandbox valuation reconciliation draft | PASS | Restore byte-identical test, rerun mandatory canonical qualification |
| #471 | C3 governed valuation reconciliation foundation | HOLD_EVIDENCE vs expected READY | Verify exact evidence contract, valid positive case and negative paths |
| #476 | C2S provenance registry | HOLD_EVIDENCE vs READY | Validate lineage/digest policy and legitimate evidence promotion |
| #477 | C3I/C2S reconciliation | HOLD_SELECTION vs expected canonical calculation readiness | Verify selection and evidence binding contract |
| #491 | C10 market interpretation/liquidity | HOLD_EVIDENCE_BINDING vs expected professional review readiness | Confirm current evidence binding contract and qualified positive path |
| #493 | C11 income asset intelligence | HOLD_UPSTREAM_EVIDENCE vs expected professional review readiness | Confirm current upstream lease/evidence contract |
| #514 | C19 policy-shock comparable impact | HOLD_CONTEXT vs expected professional review readiness | Establish valid modern context and legacy requirement disposition |
| #516 | C20 urban growth/accessibility | HOLD_CONTEXT vs expected professional review readiness | Establish valid modern context and legacy requirement disposition |
| #518 | C21 listing transparency/amenity/utility | HOLD_CONTEXT vs expected professional review readiness | Establish valid modern context and legacy requirement disposition |
| #613 | Market comparable decision gate v2 | TypeError reading status of undefined | Trace interface/schema change; prove equivalent behavior or repair |

Original replay result register SHA-256: `0E27EC26456886E9ECF04EE2FEC6383953534BD579226E523BB81A34BD4D2A52`. Predecessor differential register SHA-256: `16FE78103F04F851646BEB54F1530586D2F6051CCC35985E5A6B0A956A6BBF19`. Logs and original test blobs retained locally; no failing tests removed from an existing mandatory suite. Restore the passing C3 sandbox test exactly as historical blob `e6981cb70aeb6943407dea3f5ac2fa8ef76c0d6d`, alongside previously prepared C74 recovery; no change to financial or authority logic. All nine unresolved historical test obligations remain open in their originating PRs and master #622 / #835. Do not downgrade gates or rewrite assertions solely to make old tests pass. Synthetic results confer no professional or production authorization.

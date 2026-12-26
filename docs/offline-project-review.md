# Offline project review

Use Node 22 or later in the repository root. The commands return JSON and make no provider calls. Use synthetic data only. No command grants production authority or alters saved studies.

## Monthly contract reconciliation

Run this example in a POSIX shell.

```sh
node tools/research-review.mjs contracts <<'JSON'
{"openingCash":10000,"openingDebt":0,"contracts":[{"id":"A","price":20000}],"months":[{"month":"2027-01","activity":[{"id":"A","earned":5000,"billed":4000,"retain":400,"received":3600,"cost":1500}]}]}
JSON
```

Amounts are nonnegative integer halalas. Opening equity is opening cash less opening debt. Projects start with no prior receivables or contract balances. Enter consecutive months with one aggregate activity record per active contract. Optional monthly fields are draw, principal and interest. Optional activity fields default to zero. Use release for amounts retained in earlier periods. Bill advances before recording payment. Enter independently reviewed incremental earnings. The ledger does not infer progress. Direct costs and interest are paid immediately. An unfunded deficit halts the projection.

The example closes with cash of 12100, receivables of 400, contract assets of 1000 and equity of 13500. This simplified project schedule omits taxes, depreciation, inventory, foreign exchange and other general ledger entries.

## Model evaluation

Run `node tools/research-review.mjs matrix` to reconcile exact identifiers across the research catalog and server profiles by task and data class. A profile is a configuration entry. It does not verify availability, authorization, or pricing with a vendor.

```sh
node tools/research-review.mjs score <<'JSON'
{"modelId":"gpt-6-astra","task":"FINANCIAL_CHALLENGE","dataClass":"PUBLIC_SYNTHETIC","referenceId":"example","cases":[{"id":"a","expected":"ABSTAIN"}],"outputs":[{"id":"a","answer":"ABSTAIN","confidence":0.9,"costMicros":10}]}
JSON
```

Supply independently prepared labels SUPPORTED, CONTRADICTED or ABSTAIN. Confidence is the stated probability that the selected answer is correct. The binary Brier score averages squared confidence error against actual correctness. Cost per observation is supplied in USD micros. Shortlist takes a JSON object with runs (an array of score inputs), maxCostMicros per run, minimumAccuracy and maximumBrier. It requires identical case labels, reference ID and task for comparison. An answer when abstention was required excludes the run. Self-reported labels and costs cannot establish actual model quality. Research rankings never select a live provider.

## Advanced owner workspace

Open the advanced owner view. Contracts and monthly cash flows uses SAR with up to two decimals. It accepts Western or Arabic-Indic digits. The price and identifier apply to all months. Enter movements separately for each month, including zero for no activity. Limits are 12 contracts and 60 contiguous months. The display recalculates all periods and suppresses results on invalid entries.

Use the encrypted file section to download a validated draft. Reopening it requires the same case reference and passphrase of at least 12 characters. The file holds only the inputs. There is no automatic sync or password recovery. A linked case supplies its reference. Changing the linked case clears inputs. A reference scopes a draft but does not establish identity, ownership or professional review.

Offline model response review accepts up to 100 labelled synthetic observations. Choose a research ID and a listed task, then enter the expected answer, reported answer, confidence percentage and cost in USD micros. Changing the ID or task clears the comparison. No model is contacted. These observations do not qualify a provider or update a financial result.

Run the browser test against the built preview with STARTAK_E2E_URL set to the origin and node tests/e2e/run_project_review.js. It covers Arabic and English on narrow and wide screens and checks a local file round trip.

## Advanced research snapshots and benchmark comparison

In the advanced view, enter a study reference, period and evidence or method reference. The review is separate from deal economics. Each captured report freezes a copy of the normalized calculation in memory. Edits invalidate the download. The JSON is unencrypted, editable after download, and does not attest source authenticity or approval. Use synthetic data only.

- Terminal value uses the next annual free cash flow divided by WACC less perpetual growth. Enter signed SAR and annual percentages with up to two decimals. Growth must exceed −100% and be strictly below WACC. Round once to the nearest halala, ties away from zero.
- Concentration uses pre-aggregated revenue per customer and spend per supplier. The two groups have separate denominators. The Herfindahl index sums squared fractional shares. Zero totals have no defined shares or index.
- Risk uses scores from 0 to 100 with larger scores indicating greater risk. Weights must sum to exactly 100%. The report includes the input reasons and weighted contributions.

Pin an offline model result to keep the task and ordered reference labels fixed. Supply answers for other research IDs using the same underlying samples in the same order. The tool cannot verify that ordering independently. Set total cost per run in USD micros, minimum accuracy in percent and maximum confidence Brier score from 0 to 1. The list excludes runs that answered when abstention was required. Clearing pinned results unlocks editing. No provider is contacted and no model permission changes.

## Local recovery and report exchange

Tab autosave is opt-in for valid contract ledgers only. Set the case reference and passphrase, enable autosave and wait for confirmation. Changes are debounced for 750 ms. An invalid edit leaves the last successful copy intact. The encrypted copy uses one session-storage slot per tab, shared between studies in that tab. Overwriting an existing slot requires confirmation. The passphrase is held in memory while autosave is active. Reloading stops autosave. Re-enter the original reference and passphrase and select Restore tab copy to recover. Stop autosave to release the in-memory credential. Delete the copy explicitly on shared devices. Browser session restoration can preserve session storage. Keep a separate encrypted file for durable storage.

Captured research snapshots can be exported as JSON, a bilingual Excel workbook or printable HTML. Open the downloaded HTML and choose Print to save a PDF. Excel cells are literal text to retain the displayed precision and identifiers. Files are unencrypted research drafts. The last ten dispatch attempts are shown for the current snapshot. A successful dispatch does not establish that a browser saved a file. Changes invalidate the snapshot and attempt list.

The comparison details show per-run exclusions, calibration summaries and answer disagreements for the common key. Confidence groups use 20 percentage point intervals, with the upper endpoint included only for the last interval. No live calls or provider authorizations are made.

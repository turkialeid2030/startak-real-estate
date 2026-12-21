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

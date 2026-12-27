# Twiggy Genie · Round 2 evaluator review

> Historical review. The [27 December deployment checks](docs/testing.md#verification-and-measured-results) supersede the earlier live status below.

26 December 2026 · Provisional local project score **88/100**, including **0 live bonus points credited**. This is a review against the supplied brief and [traceability matrix](TRACEABILITY.md). It does not predict placement, hidden-test performance, eligibility or the separately weighted walkthrough.

| Area | Credit | Evidence and deductions |
|---|---:|---|
| Auth and data | 10/10 | Authentication, owner isolation, persistent profiles and deterministic seed. All six files byte-identical to the supplied archive. Read-only SQLite comparison found zero differences across 120 restaurants, 3,000 dishes and 40 intents. Integrity check passed. |
| Commerce | 14/15 | Verified filtering, cart revision checks, price calculation, ETA, simulated placement, tracking and cancellation. Group restrictions are temporary search filters and do not carry over to later cart edits. |
| MCP | 19/20 | Local Inspector discovered eight tools and returned R001 with 25 dishes starting at D0001. Local smoke covered restart and retained order. Current public transport and external evaluator compatibility remain unverified. |
| Agent | 16/20 | Chat connects through the MCP SDK. Quantity edits, substitutions, refusals, confirmations, live tracking and trace are exercised. Deterministic grammar, limited free-form combinations and a five-restaurant candidate search limit reduce coverage. |
| Guardrails | 14/15 | Tested ownership, replay, concurrency, stale approvals, injection handling, spending limits and high-value checks. No measured violations across supplied intents. Physical speech and multilingual interpretation remain risk areas. |
| Evaluations | 8/10 | 22/25 and 35/40. All five strict misses have zero local inventory matches. Some intents repeat patterns. See [independent controls](evidence/feasibility.md). |
| Engineering | 7/10 | Type checking, lint, 50 unit/integration tests, smoke and Inspector passed. Production npm audit reported zero known vulnerabilities at check time. Browser speech fallback relies on external downloads. Deployment drift and durable storage remain unresolved. |
| Bonus | +0 | Live proof is missing for the current build. Candidate features include streamed tool progress, past-order recall, SSE, Cart Rescue, group planning and the safety log. Do not award unverified points. |

## Release risks in priority order

1. **History.** Local Git contains two distinct author dates, December 25 and 26. It does not demonstrate the five-day condition. Preserve actual history. Confirm eligibility and deadline with the organizers. Code edits cannot repair elapsed time.
2. **Deployment.** The documented Render health endpoint returned ok. The public homepage lacked both current controls, plan-feast and ask-genie. Local changes include untracked front-end modules. Verify a complete checkout before a permitted release. No push or deployment was performed. Confirm public visibility and unlock timing separately.
3. **Persistence.** Earlier documentation describes an ephemeral free instance. The checked-in Render blueprint requests a paid disk. Neither proves the active service has durable storage or will remain available through January 31. Verify the actual provider configuration and restart behavior.
4. **Voice.** Browser tests inject recognition events against a synthetic capture device. They do not measure recognition quality. On a real phone with HTTPS, check microphone permission, speech accuracy, stopping capture, spoken feedback and offline failure. Browser recognition may use a remote service. The optional local fallback downloads code and an English model. Use synthetic test data only.
5. **Walkthrough.** Rehearse [the demonstration](WALKTHROUGH.md) with the deployed version. Show an inventory miss, a separate successful high-value order, the two approvals, cancellation, a Cart Rescue proposal and the tool trace. Never count control orders as supplied successes.

## Changes in this review

- Guarded voice confirmation, invalidated stale recognition callbacks and released microphone streams on chat dismissal, tab hiding and recording startup failures. Added a synthetic capture regression scenario to the Chrome suite.
- Changed unqualified allergy assurances to catalog-specific wording. Typical recipe ingredients and illustrative photographs are not part of the supplied JSON. Catalog labels cannot establish cross-contact safety.
- Corrected deployment and voice feature documentation. The original dataset, scorer and backend contract are unchanged.

## Reproduction

From the repository with Node 24.13 and the documented browser and Inspector prerequisites, run npm scripts lint, typecheck, test, smoke, inspector, browser, eval and feasibility. The audit routed the evaluation report to an ignored temporary file to preserve the previous evidence. The scored logic is unchanged. The score is a judgment, not a formula based solely on test counts.

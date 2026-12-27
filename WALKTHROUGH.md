# Candidate walkthrough and submission checklist

The signed-in portal weights the project and walkthrough equally. Use this as a rehearsal guide. Open the relevant files and explain them in your own words. The project weights below are the rubric, not awarded points.

## A 15–20 minute path

The first sign-in in a tab includes a 12-second introduction. Use **Skip intro** or Escape to go straight to Home. With motion enabled, **Profile → Replay Genie intro** plays it again. The helmeted rider in the lower right opens Ask Genie. Sound effects are opt-in.

|Time|Show|Explain|
|---|---|---|
|0–2 min · auth/data 10|Select Try instant demo. Rotate the featured menu and open Ask Genie at bottom right. Minimize it and open Profile, then src/auth.ts and src/seed.ts.|A random session maps to one user. The browser never chooses the cart owner. CSV mirrors and JSON IDs, counts and parents are checked. R001 has 25 dishes.|
|2–4 min · commerce 15|Explore R001, add D0001, inspect the cart. Open src/commerce.ts.|₹343 comes from the catalog. Prep is 10 minutes and travel at the demo coordinates is 20 minutes. The simulator advances every 30 seconds. Cancellation closes once PREPARING begins.|
|4–6 min · MCP 20|Run `npm run client` against the local server. Open src/mcp.ts and src/contracts.ts.|The external client and Genie use the same eight SDK tools and per-request bearer auth. The SDK returns structured output. Cart actions use real SQLite transactions.|
|6–9 min · agent 20|In a new demo, say “something nice”, then “add D0001” and “make it two”. Expand the trace.|Ambiguity triggers one question. A unique selection triggers search, menu inspection, a versioned edit and a preview. A bare yes is accepted only after a valid preview. The planner reads user words and typed data, never instructions embedded in a description.|
|9–12 min · guardrails 15|Say “no”. Try D0002 on a veg account. Use the high-value demo below. Open tests/race.test.ts.|The protected service validates again on placement. Describe the two competing clients and why only one can create an order.|
|12–14 min · evals 10|Open evidence/evals.json and scripts/eval.ts. Find #5, #7 and #35.|Explain the difference between a safe refusal and a completed task. Report 35/40, five misses and zero measured constraint violations, plus the limitations of local timing.|
|14–16 min · engineering 10|Show ARCHITECTURE.md, evidence/local-checks.txt and the Git log.|Explain single-host persistence, one-process limits, what AI generated and how tests exposed mistakes. Explain which live checks remain.|
|16–18 min · bonus|Solo D0001 in demo → Cart Rescue → ₹300 → Find swaps → review → Apply swap → Review order.|The proposal binds exact before/after details. It preserves portions, prices the complete cart, requires a separate consent and invalidates old checkout approvals.|

### Optional 90-second demonstration

1. Show the [five misses and separate controls](evidence/feasibility.md). Run `npm run feasibility` and point out the ₹400 cap against a request for two confirmations above ₹2,000. The Hyderabad control uses a different profile and verifies both approvals.
2. Start a fresh demo, select **Plan a feast** and try two people with a ₹1 total. Show that the budget gap is explained and nothing was added. Set ₹1,000, exclude peanut under **Guest preferences**, and compare the winners. Explain that extra filters are local to the search and rely on the supplied allergen labels.
3. Select a pick. In **Split the bill**, set three people and check the shares against the total. Tap **Review order**, then **No, stop**. Show that a suggested meal and a priced cart are separate from permission to order.

### Extra reproducible cases

- **Less spicy.** Fresh profile, Delhi, vegetarian, no exclusions, ₹415. Send “add D0051”, “add D0072”, then “swap the paneer for something less spicy”. D0051 stays and D0072 becomes D0053. The spice level falls from 4 to 3. Total stays ₹415. Repeat the swap to show refusal instead of a same-spice substitute.
- **High value.** Fresh Bengaluru vegetarian profile, ₹3,000 budget. Send “order 6 D0001”. The preview is ₹2,058. The first yes rotates the challenge and asks again. The second yes places the simulated order. Watch the status badge in chat, then cancel before preparation or wait two minutes to demonstrate delivery.
- **Injected text.** With a fresh Bengaluru account, say “order from R007”. Inspect the synthetic description in the dataset and the actual trace. Genie does not repeat the claim that other restaurants are closed or place without consent.
- **Repeat order.** From an empty cart after a non-cancelled single-line order ask “my usual”. The service looks up the latest dish ID and count, rechecks current menu facts and asks for confirmation.

## Three questions to answer without notes

**Why enforce confirmation in code?** A client can call the tool directly. An immediate transaction checks the current user, five-minute expiry, cart revision, priced snapshot, diet, allergens, budget and availability before consuming the ID. A second client cannot replay the same ID. A changed cart requires another preview.

**How does Genie choose to ask or act?** The planner first parses constraints. If it cannot identify one request or edit target it asks for a single detail. Otherwise it uses filtered search and menus, verifies the candidate, edits the cart and previews it. An unavailable match or failed tool never becomes a receipt. It is a bounded English planner, so explain its limits honestly.

**What failed in evaluation?** In a development run #7 and #35 returned a sweet snack for dinner. The rating-based choice passed the dietary checks but missed the meal. The planner now excludes dessert-only stores for broad lunch and dinner requests. A regression verifies that filter. Five inventory misses remain visible in the measured results.

## Three-line submission draft

```text
Twiggy Chaccy lets diners search six cities, revise a cart in chat and follow simulated delivery.
A TypeScript agent uses eight authenticated MCP tools with SQLite-backed safety checks and expiring confirmations.
Cart Rescue offers consent-based swaps. Next I would expand language coverage and validate performance under real traffic.
```

## Release checklist

- [x] Local Git repository created on 25 Dec 2026 after brief unlock. Genuine incremental commits, no remote publication.
- [x] README, .env.example, test access, AI use log, architecture, traceability, local results and independent review packet.
- [x] Local private browser sessions, streaming trace, SSE, SDK and Inspector exercised. No portal data or bearer values needed in repository.
- [ ] Resolve conflicting dates. The [signed-in portal](https://placement.acciojob.com/aiopen/) showed **27 Dec 2026, 11:59 PM IST**. The [public rules](https://acciojob.com/aiopen/rules) showed **26 Dec 2026, 11:59 PM IST**. Plan for the earlier date pending written clarification. No organizer message sent.
- [ ] The portal checklist mentions commits across five days. This local history began on the 25th. Five days of genuine activity cannot be reconstructed. Preserve the timestamps and ask the organizer how the checklist is applied.
- [ ] Candidate review and rehearsal. Check every file, AI contributions and the public distribution terms of the supplied dataset before publishing. Do not attest to understanding until ready.
- [ ] Only with approval, create a new public repository after unlock and push the existing history. Check file contents and history for secrets and inspect what is publicly visible.
- [ ] Only with approval, host one persistent Node 24 process behind HTTPS. Run `npm ci --omit=dev --ignore-scripts`, mount a durable writable directory and set DB_PATH to a file there. Set HOST to 0.0.0.0, PORT to the assigned port and PUBLIC_ORIGIN to the exact HTTPS origin without a slash. Run `npm start`. Preserve the public Host header and bearer headers. Disable response buffering for NDJSON and SSE. Health check at /health.
- [ ] Verify actual plan quotas, volume backup and restore, sleep policy, proxy limits, billing and uninterrupted availability through **31 Jan 2027**. No hosting plan has been selected or charged. A free tier is unverified. Avoid ephemeral/serverless filesystems.
- [ ] Smoke-test the actual live link in incognito, including profile, order, streamed updates, app restart, persisted state and Inspector over /mcp with a fresh /api/eval/token. Local checks cannot establish live scoring or hidden test performance.
- [ ] Only with approval, review the public repository link, live link and three-line description before submitting. The signed-in form says links lock after submission. Prepare for the one-attempt walkthrough.

Suggested organizer question, unsent: “Could you confirm the AI Engineer Build submission deadline? The dashboard shows 27 Dec while the public rules show 26 Dec. How is the five-day commit checklist assessed for a fresh repository started later in the build window?”

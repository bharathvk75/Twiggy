# Candidate walkthrough and submission checklist

The signed-in portal weights the project and walkthrough equally. Use this as a rehearsal guide. Open the relevant files and explain them in your own words. The project weights below are the rubric, not awarded points.

## Where is the database?

“The supplied menu lives in [database/dataset/](database/dataset/). [The seed script](database/seed.ts) checks the JSON against the CSV files and loads SQLite. The app stores accounts, carts and orders in the same local database, `database/twiggy.db`.”

1. Open [restaurants.json](database/dataset/restaurants.json) and [dishes.json](database/dataset/dishes.json). Show how the first dish, D0001, refers to restaurant R001. [intents.json](database/dataset/intents.json) holds the 40 evaluation cases.
2. Show the file path in the editor. SQLite is a binary file excluded from Git. On a fresh checkout, `npm run seed` creates it. Run `npm run db:check` to verify the path and counts. It also prints recent order details, so use a demo database when sharing your screen.
3. Trace “add D0001” from [the UI](frontend/app.js) through [Express](backend/server.ts), [Genie](backend/agent.ts), [MCP](backend/mcp.ts) and [the cart logic](backend/commerce.ts).

An explicit `DB_PATH` takes priority. Older checkouts with only a root-level `twiggy.db` keep using it. The Docker default is `/data/twiggy.db`.

## A 15–20 minute path

The silent intro plays once per tab before the landing page. Watch it or choose **Skip intro**. **Meet Genie** explains the demo. After sign-in, the same rider opens **Ask Genie**. Use **Profile → Replay Genie intro** to watch it again. Reduced motion skips playback. Refresh or choose **Exit demo** to leave a guest session.

|Time|Show|Explain|
|---|---|---|
|0–2 min · auth/data 10|Select Try instant demo. Rotate the featured menu and open Ask Genie at bottom right. Minimize it and open Profile, then backend/auth.ts and database/seed.ts.|A random session maps to one user. The browser never chooses the cart owner. CSV mirrors and JSON IDs, counts and parents are checked. R001 has 25 dishes.|
|2–4 min · commerce 15|Explore R001, add D0001, inspect the cart. Open backend/commerce.ts.|₹343 comes from the catalog. Prep is 10 minutes and travel at the demo coordinates is 20 minutes. The simulator advances every 30 seconds. Cancellation closes once PREPARING begins.|
|4–6 min · MCP 20|Run `npm run client` against the local server. Open backend/mcp.ts and backend/contracts.ts.|The external client and Genie use the same eight SDK tools and per-request bearer auth. The SDK returns structured output. Cart actions use real SQLite transactions.|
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

## What I built

I built Twiggy Genie to help diners find meals across six Indian cities and change their cart by chat or voice.<br>
Eight authenticated MCP tools handle the order, from checking a menu to tracking or cancelling a simulated delivery.<br>
Cart Rescue suggests a cheaper swap, and the group planner compares shared meals and splits the bill.

## Release checklist

- [x] GitHub lists [Twiggy](https://github.com/bharathvk75/Twiggy) as public. It was created on 25 December 2026 at 10:53 IST, after the [21 December unlock](https://acciojob.com/aiopen/rules).
- [x] Gitleaks 8.30.1 reported no findings across the 53 commits through bc1d8be and its tracked snapshot. This is a detection check, not a guarantee.
- [x] README, environment example, test access, AI usage log, architecture, tool contract and sample results are linked from the repository.
- [x] The [public demo](https://twiggy-ep7b.onrender.com/) opened in fresh Chrome sessions. The live SDK client exercised all eight tools. See the [release checks](docs/testing.md#verification-and-measured-results).
- [ ] Verify the deadline in the candidate dashboard. The [event page](https://acciojob.com/aiopen) spans 21–27 December for the build and walkthrough. The [rules](https://acciojob.com/aiopen/rules) list 26 December at 11:59 PM for submission. The first local commit was on 25 December, so the history does not span five days.
- [ ] Check service availability through 31 January. The live database is ephemeral. Use a mounted volume for persistence and verify it across a restart before relying on retained data.
- [ ] Rehearse the walkthrough in your own words. Explain which code AI helped write, how each tool is authorized and why the five inventory misses remain. Review the supplied dataset terms before making any distribution attestation.

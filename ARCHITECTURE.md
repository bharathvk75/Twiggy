# How Twiggy Genie works

```mermaid
flowchart TD
  B["Browser · HTML, CSS, JavaScript"] -->|HttpOnly session| H[Express API]
  H -->|POST /api/chat| A[Genie planner]
  A -->|official SDK client over loopback| M[POST /mcp]
  E[External MCP client] -->|bearer| M
  E -->|POST /api/eval/token| H
  M -->|validate and authorize| C[Commerce service]
  H -->|Menu, cart and rescue| C
  C --> D[(SQLite)]
  H -->|auth, profile, order memory| D
  V[Validated v1 JSON and CSV] --> D
  H -->|NDJSON chat and SSE status| B
```

One Node.js process runs Express, the Genie planner and the MCP server. The browser and external clients share a catalog, users and commerce rules. Genie opens an official SDK client per turn and uses a fixed loopback URL constructed from the listening port. A request header cannot redirect its bearer. The browser does not hold a model key or an MCP bearer in JavaScript. Order history supplies the optional “my usual” hint. Every purchase action, including a repeat, goes back through MCP.

## Follow one order through the code

1. [The browser](frontend/app.js) sends a message to [Express](backend/server.ts). Speech goes through an editable transcript first. The browser never calculates a binding quote.
2. [The agent](backend/agent.ts) uses [the meal parser](backend/planner.ts) to resolve the request and calls [the MCP server](backend/mcp.ts). [Zod schemas](backend/contracts.ts) define the eight tool inputs and outputs.
3. [Commerce](backend/commerce.ts) checks the account and cart revision, calculates the total and issues an expiring preview. An edit invalidates the old confirmation.
4. When the diner confirms, the server rechecks the quote and stores the order. The browser follows order changes over a server-sent event stream.

The browser uses native JavaScript modules, CSS and Canvas. [The intro](frontend/intro.js) and [rider](frontend/rider.js) share the same drawing code with the chat button. On the first visit the rider lands on Meet Genie, which opens the demo guide. An existing session goes to the signed-in menu. Starting a demo or signing in never triggers a second intro.

[Ribbon geometry](frontend/ribbon.js) maps the folded T onto the road and draws the light trails on either side of the rider. The film uses elapsed time, so a slower screen can skip frames without changing the timing. Minimizing chat cancels the initial cart refresh if it is still pending. That cancellation signal never reaches order or cart writes.

## Storage on Render

The demo uses a local SQLite file on an ephemeral filesystem. Startup restores the supplied menu from the seed files. Accounts, orders and carts can disappear when the instance stops.

For durable storage, the smallest change is to mount a persistent disk and set `DB_PATH` to a file on that disk. A hosted PostgreSQL database is another option, but it requires adapting the queries and transactions, migrating the data and retesting checkout.

## State and identity

Each `POST /api/demo` creates an isolated guest. The browser keeps a random guest selector only in page memory. A separate HttpOnly cookie authenticates that guest. Refresh discards the selector and attempts logout, so the next page only restores a registered login. Leaving a demo does not erase historical order records from SQLite.

|Table|Key and purpose|
|---|---|
|restaurants, dishes|Immutable source IDs. The dish parent is a foreign key. Typed catalog attributes live in JSON, validated on seed and read. Catalog updates revoke affected previews.|
|intents|Original numbered fixtures. The runtime planner never looks up expected answers.|
|users, sessions|UUID, optional unique normalized email, random salt and scrypt verifier, profile JSON. Fresh evaluator users lack password login. Session stores only a token digest, owner FK and absolute expiry.|
|carts, lines|One owner key per cart, monotonic version. Lines link owner and dish with quantity 1–50. Authenticated identity supplies the owner. The cart owner key is not a users FK, so service entry points must enforce identity.|
|approvals|At most one challenge per owner. Unique random ID, fingerprint, expiry and second-consent flag.|
|orders|Order ID, owner FK to cart, purchased snapshot, creation time and cancellation flag. Current status is derived from elapsed time.|
|proposals|User-bound five-minute swap proposals. Store goals and a digest of the offered change, profile, constraints and original cart. A cart revision or profile update revokes proposals.|

<details>
<summary>How Genie handles a request, from parsing to tracking</summary>


1. Validate the session, body, allowed origin and host. The flat eval profile needs no address. Omitted coordinates use the configured centre of the selected city. Address text is a label, never geocoded.
2. Read English food terms, quantities, exclusions and limits only from the user's message. A vague meal or multiple possible edit targets produces one question. An unsupported restriction or unavailable choice produces a refusal. The deterministic planner handles a bounded vocabulary. It never matches an intent number or runs instructions in catalog strings.
3. Read the cart, search eligible restaurants and inspect up to five menus. Recheck individual items. Prefer the existing restaurant on swaps. A less-spicy replacement must have a strictly lower spice level. Tighter spoken constraints survive clarification, while saved profile limits are enforced on every write. Explicit IDs, eligible options and clarification avoid guessing at missing inventory.
4. Apply one version-checked edit. Request a preview, render quantities, total and ETA, then wait. The tool trace streams during execution. Text is emitted in chunks only once the validated result is known. The UI waits for the final frame before enabling consent.
5. Only a standalone affirmative “yes” advances checkout. Browser tabs submit the displayed challenge and a random tab ID. A tab or session switch clears pending conversational context. Simultaneous chat turns on one user return conflict. The optional plain JSON chat client without a tab header must avoid automatic retries of a yes.
6. A failed tool never becomes an order receipt. On a network timeout check order history before retrying. Cancellation is available while PLACED or ACCEPTED. A two-second SSE poll of owner-scoped history emits changed status snapshots and revalidates the session each time.

</details>

## Why checkout lives in code

A prompt cannot protect the database from stale tabs, direct clients or races. Preview first checks the server's current catalog. It hashes the complete profile and quoted cart including version and prices, then records a random challenge for five minutes. Cart updates, profile changes, a new preview or catalog changes revoke old approvals. Placement uses an immediate SQLite transaction. It checks owner, ID, time, fresh quote, open status, city, allergens, diet, budget and fingerprint. Above ₹2,000 the first explicit confirmation returns a **different** challenge. Its expiry is unchanged. Only the next confirmation commits. A replay of the first ID cannot authorize the second step. Order insertion, cart emptying, version increment and approval consumption commit together. The service can enforce consent fields and sequencing. A third-party MCP assistant is responsible for actually asking its user.

Cart Rescue is a separate HTTP feature so discovery stays at eight tools. It considers one replaced line at a time, includes unchanged lines in the budget and ETA, and keeps portions constant. A single-line cart may move restaurants. Other lines require the same restaurant. Rank same-restaurant offers first, then lower totals and ETAs. Return at most three. Applying requires an explicit consent flag and a matching proposal recomputed inside a write transaction. The swap consumes prior approvals and never places an order. Search-specific Rescue targets apply to that offer. Save long-term restrictions in the profile.

## Trade-offs and operating limits

- SQLite WAL plus synchronous short transactions simplifies races on one persistent instance. An in-memory session-context cache tracks up to 2,000 conversations for 30 minutes. Reload, restart, tab switch or logout may lose conversation context. Accounts, orders and carts survive a restart only when the database file survives it. The public demo reported ephemeral storage on 27 December 2026. For horizontal scaling, move transactions to a shared database and coordinate chat state, limits and events.
- Travel uses great-circle kilometres at 25 km/h rounded up, plus each dish's prep minutes. Same-store dishes prepare concurrently, so cart ETA is the maximum. Search advertises the cheapest price and fastest ETA among qualifying dishes, which can refer to different dishes. Delivery is simulated independently, advancing one stage every 30 seconds. No payment, real dispatch, live traffic or ingredient verification.
- One-day random sessions, password hashing with scrypt, parameterized SQL, body limits, fixed-window throttles, CSP and same-origin browser access are implemented. The optional browser transcription fallback loads Transformers.js from jsDelivr and downloads Whisper model files from Hugging Face. Production must terminate TLS, preserve Host and Authorization, suppress credential/body logging, allow streaming, and protect the database volume. Authentication has no recovery, verification or MFA. Eval and demo accounts accumulate. Plan retention and monitoring before public use. Proxy IPs may share rate buckets. A single busy process or slow storage can stall all users.
- The agent is a local rule-based tool planner. An LLM is suggested by the brief, with no provider mandated. This choice keeps costs predictable and prevents free-form tool output from driving execution. It limits paraphrase coverage and multilingual understanding. No medical safety claim is made. Unknown or incomplete food metadata cannot establish real-world allergen safety.

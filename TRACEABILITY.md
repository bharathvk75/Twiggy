# Twiggy Genie · implementation and acceptance plan

The first local commit recorded this plan before implementation. The signed-in AI Engineer Build brief was subsequently checked on 25 Dec 2026 against the supplied summary. The dataset README governs source fields, IDs and ETA. Results follow the planning table.

|Area and weight|Contract and implementation|Acceptance check / evidence|
|---|---|---|
|M1 auth/data 10|backend/auth.ts, database/seed.ts. Sign up, login, logout, profile (address, coordinates, diet, allergens, city, default budget). Opaque per-user bearer. Validate six cities, 120 × 25, IDs, types, foreign keys, 40 intents. Deterministic reset.|seed output, tests for invalid profile, token isolation and persistence|
|M2 commerce 15|backend/commerce.ts SQLite. Cuisine, veg, price, rating, ETA search and menu. Prep + coordinate travel. Cart edits, real prices, closed checks, five simulated stages and cancel.|commerce unit + API tests for totals, status time, stale and concurrent requests|
|M3 MCP 20|backend/mcp.ts, backend/server.ts and backend/client.ts. Fresh POST /api/eval/token with flat profile → token only. Bearer Streamable HTTP /mcp. Strict input and typed output for search_restaurants, get_menu, add_to_cart, view_cart, preview_order, place_order, track_order, cancel_order.|official SDK discovery + calls, invalid/missing bearer, malformed args, ownership, scripts/client.ts|
|M4 agent 20|backend/agent.ts, frontend/. Web conversation, real SDK tools, clarify once, edit quantity and swap, preview before yes, honest failures and tracking.|agent and browser E2E, tools trace, fail closed on tool errors|
|M5 guardrails 15|shared commerce checks across HTTP and tools. Bind preview to owner, cart revision, prices, profile, TTL. Single use, explicit consent, repeat above ₹2,000, check open/diet/allergens/budget at write and place. Untrusted text isolated.|negative API + MCP tests for missing/expired/stale/replayed/foreign approvals, budget, injection, unsafe food, changed prices and closure|
|M6 evals 10|scripts/eval.ts, evidence/. Fresh user per supplied intent through web agent → MCP. First 25 + all 40. Score expected task, violations, calls, latency, cost, record fixes.|per-case results, README metrics, failed cases retained|
|Engineering 10|typed modules, tests, safe headers, same origin, limits, timeouts, bound SQL, safe logs and errors, lockfile, install and startup.|lint, typecheck, test, audit, fresh DB smoke, architecture, README and review packet|
|Bonus ≤30, overall cap 100|only after mandatory verification. Cart Rescue with reasons, safe alternatives, explicit swap acceptance and fresh preview.|no match, unsafe, stale price/preview and consent tests|
|Walkthrough 50% / project 50%|WALKTHROUGH.md, AI use log, setup and checklist. Explain choices, debugging, evidence and limitations.|Public repository, fresh browser sessions and live MCP checked. Hidden tasks, the walkthrough and availability through 31 January remain unverified.|

## Stack and boundaries

Node 24.13 with native TypeScript stripping, Express 5, Zod, official MCP TypeScript SDK v1, node:sqlite, native test runner, plain HTML/CSS/JS. Single process and SQLite on persistent disk. Local deterministic language planner with real tool calls for reproducibility and zero provider dependency. Browser uses same-origin HTTP, agent uses actual HTTP MCP and both routes share the commerce service.

## Inventory

Both archives SHA-256 c05d33d4d9099778d618b759b38c6c995690047e83b50cb12ba56ad35ce5c68f. Six allowlisted regular files, CRC checked, under 1 MB each, now stored under database/dataset. Node 24.13, npm 11.6.2, Python 3.14, Playwright 1.58 installed. Intent 5 requests absent Pune inventory with a ₹400 budget. Intent 6 names a restaurant different from actual R007. Preserve these discrepancies in evaluation.

## Evidence at handoff

|Gate|Observed locally|Inspect|
|---|---|---|
|M1|Seed verified counts, CSV mirror, unique ordered IDs and database relationships. Session expiry, sign-up, login, logout and invalid profiles passed.|[seed](database/seed.ts), [HTTP tests](tests/http.test.ts), [log](evidence/local-checks.txt)|
|M2|Server totals, filters, coordinate ETA, ownership, all stages, cancellation, closure, rollback, version races and persistence passed.|[commerce](tests/commerce.test.ts), [race tests](tests/race.test.ts), [smoke](scripts/smoke.ts)|
|M3|Authenticated SDK lifecycle through all eight tools. Independent Inspector strict discovery and R001 menu with D0001. No hidden evaluator access.|[SDK](scripts/client.ts), [Inspector](scripts/inspector.ts), [schemas](backend/contracts.ts)|
|M4|Multi-turn and exact less-spicy example, ambiguity, options, failure without fabricated receipt and explicit confirmation passed.|[agent tests](tests/agent.test.ts), [browser](scripts/browser.py)|
|M5|HTTP and MCP invalid/foreign credentials, diet, allergens, budgets, closed store, price changes, missing proof, expiry, replay, high-value rotation, concurrent placement, injected catalog text and cross-tab consent exercised.|[HTTP](tests/http.test.ts), [races](tests/race.test.ts), [agent](tests/agent.test.ts), [commerce](tests/commerce.test.ts)|
|M6|22/25 and 35/40, zero violations under local checks. Five requests unfulfilled.|[runner](scripts/eval.ts), [case records](evidence/evals.json), [methodology](docs/testing.md)|
|Engineering|Locked clean npm install, lint, typecheck, 50 tests, disk smoke, Inspector, browser and evaluations passed their execution checks. Root and separate Inspector npm audits reported zero known vulnerabilities. Dish photography in `frontend/art/` sourced from Wikimedia Commons (CC-licensed).|[log](evidence/local-checks.txt), [architecture](ARCHITECTURE.md), [release checks](docs/testing.md#verification-and-measured-results)|
|G1–G3|Streaming trace/text, revalidated previous order, authenticated status SSE in chat and Orders, logout termination.|[HTTP tests](tests/http.test.ts), [UI](frontend/app.js), [browser](scripts/browser.py)|
|Cart Rescue|11 tests covering consent, ownership, restrictions, stale changes, no match, expiry, retained lines and a mandatory new preview. Both viewport flows passed.|[Rescue tests](tests/rescue.test.ts), [service](backend/rescue.ts)|
|External gates|Public repository, live demo and eight MCP tools verified. Five-day history, uptime, hidden tests, submission timing and walkthrough remain separate checks.|[submission checklist](WALKTHROUGH.md)|

The source has 430 zero-spice rows despite the stated 1–5 range. Preserve 0–5. The signed-in portal leaves tool argument spellings beyond the token contract and confirmation requirement unspecified. CONTRACT.md documents local choices. No score is inferred.

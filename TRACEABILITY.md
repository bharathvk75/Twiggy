# Twiggy Chaccy · implementation and acceptance plan

Planning gate, before implementation. Source hierarchy is the supplied Build contract for M1–6 and dataset README for IDs, ETA and file meanings. Public rules describe competition timing and fairness. No additional signed-in schema was supplied. Paths below are planned evidence, not results.

|Area and weight|Contract and implementation|Acceptance check / evidence|
|---|---|---|
|M1 auth/data 10|src/auth.ts, src/seed.ts. Sign up, login, logout, profile (address, coordinates, diet, allergens, city, default budget). Opaque per-user bearer. Validate six cities, 120 × 25, IDs, types, foreign keys, 40 intents. Deterministic reset.|seed output, tests for invalid profile, token isolation and persistence|
|M2 commerce 15|src/commerce.ts SQLite. Cuisine, veg, price, rating, ETA search and menu. Prep + coordinate travel. Cart edits, real prices, closed checks, five simulated stages and cancel.|commerce unit + API tests for totals, status time, stale and concurrent requests|
|M3 MCP 20|src/mcp.ts, src/server.ts and src/client.ts. Fresh POST /api/eval/token with flat profile → token only. Bearer Streamable HTTP /mcp. Strict input and typed output for search_restaurants, get_menu, add_to_cart, view_cart, preview_order, place_order, track_order, cancel_order.|official SDK discovery + calls, invalid/missing bearer, malformed args, ownership, scripts/client.ts|
|M4 agent 20|src/agent.ts, public/. Web conversation, real SDK tools, clarify once, edit quantity and swap, preview before yes, honest failures and tracking.|agent and browser E2E, tools trace, fail closed on tool errors|
|M5 guardrails 15|shared commerce checks across HTTP and tools. Bind preview to owner, cart revision, prices, profile, TTL. Single use, explicit consent, repeat above ₹2,000, check open/diet/allergens/budget at write and place. Untrusted text isolated.|negative API + MCP tests for missing/expired/stale/replayed/foreign approvals, budget, injection, unsafe food, changed prices and closure|
|M6 evals 10|scripts/eval.ts, evidence/. Fresh user per supplied intent through web agent → MCP. First 25 + all 40. Score expected task, violations, calls, latency, cost, record fixes.|per-case results, README metrics, failed cases retained|
|Engineering 10|typed modules, tests, safe headers, same origin, limits, timeouts, bound SQL, safe logs and errors, lockfile, install and startup.|lint, typecheck, test, audit, fresh DB smoke, architecture, README and review packet|
|Bonus ≤30, overall cap 100|only after mandatory verification. Cart Rescue with reasons, safe alternatives, explicit swap acceptance and fresh preview.|no match, unsafe, stale price/preview and consent tests|
|Walkthrough 50% / project 50%|WALKTHROUGH.md, AI use log, setup and checklist. Explain choices, debugging, evidence and limitations.|rehearsal path. Public new repo after unlock, live link/incognito, live MCP, 15 hidden tasks and uptime through Jan 31 require external verification. No publication authorized.|

## Stack and boundaries

Node 24.13+ with native TypeScript stripping, Express 5, Zod, official MCP TypeScript SDK v1, node:sqlite, native test runner, plain accessible HTML/CSS/JS. Single process and SQLite on persistent disk. Local deterministic language planner with real tool calls for reproducibility and zero provider dependency. Explicit interfaces allow a model planner without granting it checkout authority. No hosted API calls by default. Browser uses same-origin HTTP, agent uses actual HTTP MCP; API and tools share the commerce service.

## Inventory

Both archives SHA-256 c05d33d4d9099778d618b759b38c6c995690047e83b50cb12ba56ad35ce5c68f. Six allowlisted regular files, CRC checked, under 1 MB each, extracted under twiggy_genie_v1. Node 24.13, npm 11.6.2, Python 3.14, Playwright 1.58 installed. Intent 5 requests absent Pune inventory with a ₹400 budget. Intent 6 names a restaurant different from actual R007. Preserve these discrepancies in evaluation.

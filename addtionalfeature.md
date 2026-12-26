# Twiggy Genie — Additional & Bonus Features

This file tracks all features built **beyond the core mandatory contract** (M1–M6), plus prioritized ideas for future iterations. Every implemented feature preserves the **exact 8-tool MCP contract** (`search_restaurants`, `get_menu`, `add_to_cart`, `view_cart`, `preview_order`, `place_order`, `track_order`, `cancel_order`) and enforces safety in SQLite server code.

---

## Implemented features and verification limits

### 1. Cart Rescue (UI Panel + Conversational Chat)
- **What it does:** Explains why a cart cannot meet budget, ETA, diet, allergen, or availability limits and suggests up to 3 safe single-line replacements from open restaurants in the user's city. Preserves unchanged lines and portion counts.
- **Where:** `src/rescue.ts`, `POST /api/rescue`, `POST /api/rescue/apply`, `public/app.js`, and chat phrases (`"make it cheaper"`, `"cheaper option"`, `"rescue my cart"`, optional `"under ₹N"`).
- **Safety:** Requires explicit consent (`consent: true`), recomputes SHA-256 digest inside `BEGIN IMMEDIATE`, rejects stale/repriced/expired proposals (`409 STALE_SWAP`), and revokes any prior checkout preview so a fresh preview + `yes` is always mandatory.
- **Tests:** 11 dedicated tests in `tests/rescue.test.ts` + chat rescue test in `tests/http.test.ts`.

### 2. Owner-Scoped Safety & Action Audit Log
- **What it does:** Shows each user an immutable timeline of server-enforced actions: `TOOL_BLOCKED`, `PREVIEW_ISSUED`, `HIGH_VALUE_STEP_UP`, `ORDER_PLACED`, `ORDER_CANCELLED`, `RESCUE_SWAP_APPLIED`, `PROFILE_UPDATED`, and `CHAT_DECLINED`.
- **Where:** `src/audit.ts`, `GET /api/audit`, collapsible **Safety & action log** panel under **Orders** in `public/index.html` / `public/app.js`.
- **Safety:** Strictly owner-scoped (`WHERE owner=?`), stores structured summaries only (no passwords, tokens, or raw secrets).
- **Tests:** Cross-user isolation & blocked-action test in `tests/http.test.ts`; verified live on Render (`d2e5903`).

### 3. Hinglish Natural-Language Ordering
- **What it does:** Normalizes common Hinglish words and Hindi quantities before planning (`ek`–`das`, `bina`→`without`, `moongfali`→`peanut`, `doodh`→`dairy`, `anda`→`egg`, `kaju`/`badam`→`tree_nut`, `teekha`→`spicy`, `kam mirchi`→`less spicy`, `meetha`→`dessert`, `sasta`→`cheaper`, `mera usual`→`my usual`).
- **Where:** `src/planner.ts` (`hinglishMap` in `normalize()`).
- **Safety:** Unknown exclusions (`"bina sesame"`) still fail closed. Explicit English **`yes`** remains the only confirmation word allowed to call `place_order`.
- **Tests:** `tests/http.test.ts` + verified live in browser (`"ek dosa bina moongfali"`).

### 4. Voice Ordering (Speech In & Out)
- **Voice input** uses browser recognition with a downloadable English speech model fallback. Voice requests enable spoken responses where synthesis is available. Typed requests turn them off.
- **Where:** `public/index.html`, `public/app.js`, `public/app.css`, `Permissions-Policy: microphone=(self)` in `src/server.ts`.
- **Consent** requires an explicit action for every transcript, including a recognized yes. Closing the panel stops capture. Chrome tests use a synthetic microphone and injected recognition results. Physical microphone accuracy and model download remain unverified.

### 5. Time-of-Day IST Meal Suggestions
- **What it does:** Returns context-aware prompt chips based on current `Asia/Kolkata` hour (`morning`, `lunch`, `evening`, `dinner`).
- **Where:** `GET /api/suggestions` in `src/server.ts`, rendered dynamically in `public/app.js`.
- **Tests:** Auth + slot + prompt test in `tests/http.test.ts`; verified live on Render (`lunch`, 4 prompts).

### 6. Streaming Tool Trace, Past-Order Memory & Live SSE Status (G1–G3)
- **G1:** Live NDJSON tool-call trace streamed during MCP execution (`POST /api/chat` with `Accept: application/x-ndjson`).
- **G2:** `"my usual"` / `"mera usual"` reuses only `dish_id` + `quantity` from the latest non-cancelled single-line order and revalidates current price, diet, allergens, and availability via MCP.
- **G3:** `GET /api/orders/events` pushes owner-scoped status transitions (`PLACED → ACCEPTED → PREPARING → OUT_FOR_DELIVERY → DELIVERED`) over SSE and terminates on logout.

### 7. Additional Conversational UX Improvements
- `"make the paneer less spicy"` / `"make <item> milder"` paraphrase support for atomic less-spicy swaps.
- `"reset budget"` / `"clear limits"` clears temporary chat budget/ETA caps without relaxing saved profile `budget`, `diet`, or `allergens`.

---

### 8. Group dining and bill splitting
Home → Plan a feast compares current menus for up to ten people. Split the bill distributes every rupee. Guest preferences apply only to the planner. See [local verification](AUDIT.md).

## Strong Next Ideas (Not Yet Implemented)

1. **Group Orders (Explicitly mentioned in brief bonus):**
   - Create a shareable read/add link with a short-lived invite token so friends can add dishes to one shared cart, with the host reviewing and doing final `preview_order` + `yes` (+ 2nd `yes` above ₹2,000).
2. **Weather-Aware Suggestions:**
   - Combine `Asia/Kolkata` time-of-day with city weather (e.g., hot/rainy/cool) using a cached free forecast or deterministic mock mode with safe fallbacks.
3. **Optional LLM Tool-Calling Adapter (Pluggable, Off by Default):**
   - Add an optional `LLM_API_KEY` env-gated planner (e.g., Gemini / Groq / OpenRouter) for open-ended paraphrases, **while keeping the deterministic planner as fallback and all SQLite guardrails mandatory**. Never commit API keys to Git.
4. **Durable Database Migration (for Vercel Free or Zero-Sleep Persistence):**
   - Optional Postgres (Neon/Supabase) or LibSQL/Turso adapter so orders/users survive container restarts on free serverless tiers through **Jan 31, 2027**.
5. **Cross-Session Order Analytics & Reorder Card:**
   - Show spending summary by cuisine/diet, average ETA, and one-click safe reorder buttons that always re-verify current prices/allergens through MCP.

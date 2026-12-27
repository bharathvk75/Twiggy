# Twiggy Genie

I built Twiggy Genie to help diners find meals across six Indian cities and change their cart by chat or voice.<br>
Eight authenticated MCP tools handle the order, from checking a menu to tracking or cancelling a simulated delivery.<br>
Cart Rescue suggests a cheaper swap, and the group planner compares shared meals and splits the bill.

[Try Twiggy on Render](https://twiggy-ep7b.onrender.com/) · [See the mobile menu](evidence/wheel.png) · [Read the evaluation audit](AUDIT.md)

Built for India AI Open · AI Engineer Build · Round 2. The demo uses the supplied 120 restaurants and 3,000 dishes. No payments or real deliveries take place.

[Setup](#run-locally) · [Test logins](#test-logins) · [MCP](#evaluator-and-standard-mcp-clients) · [Feature status](#feature-status) · [AI usage](#ai-usage-log)

> **Demo storage is temporary.** Render reported ephemeral SQLite on 27 December 2026. A restart or deployment can clear accounts and orders. Use fictional details.

## Try a dinner order

Choose **Try instant demo** to start with a vegetarian profile in Bengaluru. Open **Ask Genie** in the bottom right and try these messages one at a time.

| Send this | What happens |
| --- | --- |
| `add D0001` | Genie shows a ₹343 order preview. |
| `make it two` | The total updates to ₹686. You can still change your mind. |
| `yes` | Genie places the simulated order. Follow its progress in **Orders**. |

Prefer to speak? Tap the mic in a supported browser. You can check and edit what Genie heard before you send it. If you close the chat to look at a dish, you can pick up where you left off.

## What’s new

- **Cart Rescue** helps when dinner goes over budget. Try it with one serving of D0001 and a ₹300 limit. Review the suggested swap, then decide whether to apply it.
- **Compare dishes** shows how much of your budget is left as you change the serving count from one to six. You can experiment without changing the cart.
- **Plan a feast** finds options for a group of 2–10. Compare price, delivery time and ratings, then use **Split the bill** to see each person’s share.
- **Meet Genie on the way in.** On your first sign-in or demo in a tab, the ribbon unfolds into a road and Genie rides down to the chat button. Tap **Sound off** to hear the effects, **Skip intro** to go straight to the menu, or **Replay Genie intro** in Profile to watch again. Reduced motion skips the film.
- **Home loads menus in small batches.** The dish wheel stays in place during a refresh and the holiday banner fades into the menu.

## Screenshots and project notes

[Genie on the road](evidence/rider.png) · [Assistant greeting](evidence/greeting.png) · [Link preview](public/preview.jpg)

[Architecture](ARCHITECTURE.md) · [Tool contract](CONTRACT.md) · [Requirement evidence](TRACEABILITY.md) · [Walkthrough and submission](WALKTHROUGH.md) · [Extra features](docs/features.md)

[Home](evidence/home.png) · [Phone menu](evidence/wheel.png) · [Ask Genie](evidence/genie.png) · [Explore](evidence/explore.png) · [Orders](evidence/orders.png)

[Welcome](evidence/welcome.png) · [Phone](evidence/phone.png) · [Compare dishes](evidence/compare.png)

Use the arrows or swipe the featured dish wheel. Select the center plate for ingredients. **Ask Genie** opens at the bottom right. Minimize it to return to the same menu. The launch animation is skippable and respects reduced motion. Christmas and New Year accents appear in December and through January 7.

Choose a cuisine on the welcome screen to start a filtered demo. Open a dish to add one serving.

Earlier Chrome captures · [Desktop](evidence/desktop.png) · [Mobile checkout](evidence/mobile.png) · [Cart Rescue](evidence/rescue.png)

## Group dining

[Holiday menu](evidence/holiday.png) · [Phone planner](evidence/feast.png) · [Bill split](evidence/split.png) · [Why five requests cannot be fulfilled](evidence/feasibility.md)

**Plan a feast** on Home compares one shared dish for 2–10 people. It reads open menus in batches of four and filters them against the profile, optional guest restrictions, serving count, spending limit and ETA. A nonempty cart restricts the plan to its kitchen and counts toward the limit. Results identify the cheapest, fastest and highest-rated matches, combining labels when a dish wins more than once. Price comparisons use actual listed servings. The fastest label compares dish estimates. Existing cart items can increase overall ETA.

The planner checks the chosen menu again before submitting one versioned cart edit. Guest filters apply only to that search. They are not saved as account restrictions, and later edits or Cart Rescue can change what is in the cart. Review the final items before confirming. **Split the bill** divides the current total into whole rupees with a difference of at most ₹1. No payments are taken.

## Run locally

Use Node **24.13.0** with npm 11 (tested on Windows). Node strips the TypeScript syntax and provides SQLite, which prints an experimental warning. No build, separate database, account with an AI provider, or API key is needed. Run these commands from this directory. On Windows use `npm.cmd` if PowerShell blocks the npm script.

```sh
npm ci --ignore-scripts
npm run seed
npm start
```

### Test logins

Open [the local app](http://127.0.0.1:3000) and select **Try instant demo**. Each click creates a new test login with temporary random credentials, Bengaluru, vegetarian diet and a ₹1,000 cap. No shared password. To test repeat login, use **Create an account** with a test email, a unique password of 10–128 characters and a simulated address. Sign out through Profile. Never enter real health or delivery details in this demo.

Try `add D0001`, `make it two`, then `yes`. Expect ₹343 followed by ₹686, then a PLACED receipt and live status. Try `my usual` in an empty cart. To try **Cart Rescue**, add D0001 once and enter a tighter budget of ₹300 in the cart. Review the offer, select **Apply swap** and **Review order**. Only a new yes can place it.

### Local configuration

The default DB is `twiggy.db`. Startup validates and fills missing seed rows. Reseeding preserves users, orders and changes to existing catalog rows. For a reversible clean reset, stop the app, choose a new unused DB path and run the following in PowerShell. Use the same shell for seed and startup.

```powershell
$env:DB_PATH = "twiggy-" + [guid]::NewGuid().ToString() + ".db"
npm.cmd run seed
npm.cmd start
```

Remove the session override with `Remove-Item Env:DB_PATH` to use the previous database. See [.env.example](.env.example) for host, port and DB settings. For an optional local file, copy it to the ignored `.env` and run `node --env-file=.env src/server.ts`. The npm scripts inherit environment variables and do not load that file automatically.

## Evaluator and standard MCP clients

The evaluator sends a profile to `POST /api/eval/token` to get credentials for one fresh user. It then connects to `/mcp` over Streamable HTTP and looks up tools by their exact names. Changing a route or renaming a tool would break that integration.

| Step | Tool names |
| --- | --- |
| Find food | `search_restaurants`, `get_menu` |
| Edit and inspect the cart | `add_to_cart`, `view_cart` |
| Review and confirm | `preview_order`, `place_order` |
| Follow an order | `track_order`, `cancel_order` |

With the app running, open another terminal in the project and run `npm run client`. This [official SDK client](scripts/client.ts) obtains a fresh bearer, checks typed discovery, exercises all eight tools, explicitly confirms a simulated test order and cancels it. It prints no credentials.

To obtain a token separately, use this PowerShell snippet. It keeps the value in memory. Use `$session.token` as the client's bearer value through its private credential input.

```powershell
$base = 'http://127.0.0.1:3000'
$body = @{diet='veg'; allergens=@('peanut'); city='Bengaluru'; budget=500} | ConvertTo-Json
$session = Invoke-RestMethod -Method Post -Uri "$base/api/eval/token" -ContentType 'application/json' -Body $body
```

- `POST /api/eval/token` accepts exactly a flat JSON object with diet, allergens, city and budget. Each success returns only `{"token":"..."}` for a separate user. Diet is veg, jain, eggetarian or nonveg. Allergens are peanut, tree_nut, dairy, soy, gluten, egg and shellfish. Use Bengaluru, Mumbai, Delhi, Hyderabad, Chennai or Pune and a positive whole-rupee budget up to 100,000.
- Connect a **Streamable HTTP** client to `http://127.0.0.1:3000/mcp` with `Authorization: Bearer <token>` on every request. Use a secure credential store. Never put the token in a URL, saved example or public configuration. Sessions expire after 24 hours. The transport is stateless, supports POST and declines a standalone GET stream with 405. Browser origins are restricted to the app. Use a native client for cross-origin access.
- Discover with `tools/list`. Call `search_restaurants`, `get_menu`, `add_to_cart`, `view_cart`, `preview_order`, `place_order`, `track_order`, `cancel_order`. Use `restaurant_id` and `dish_id` such as R001 and D0001. Before placing, display the preview. Only after yes send its `confirmation_id` (`confirmed: true` is optional for interoperability; `confirmed: false` is rejected). Above ₹2,000 ask again and use the **rotated ID**. The portal specifies names and ID requirements. Argument spellings and other application routes are local choices documented in [CONTRACT.md](CONTRACT.md).
- For independent Inspector verification use the optional commands below. They start a disposable local server. The wrapper runs Inspector 2.13.0's exported CLI function with in-memory auth, checks strict discovery and calls `get_menu` on R001. This avoids a Windows exit assertion seen with the direct CLI launcher. Inspector is separate from the app dependencies.

```sh
npm install --prefix .runtime/inspector --ignore-scripts @modelcontextprotocol/inspector@2.13.0
npm run inspector
```

## Verification and measured results

```sh
npm run lint
npm run typecheck
npm test
npm run smoke
npm run eval
npm audit
npm run browser
```

The last command uses an existing Python 3 installation with Playwright 1.58 and installed Chrome. Set `PYTHON` to the interpreter path or `BROWSER_CHANNEL=msedge` for an existing Edge installation. Other tests use Node alone. Smoke creates an isolated ignored disk DB, verifies a lifecycle, restarts and checks persistence and integrity. Browser tests use disposable contexts and an in-memory DB. Local screenshots are under `.runtime/`.

**27 Dec 2026 · [release bc1d8be](https://github.com/bharathvk75/Twiggy/commit/bc1d8be).** Local lint, type checking and 50 automated tests passed. Chrome exercised checkout, Cart Rescue and group dining at 320, 390, 820 and 1366 pixels. Fresh browser sessions on Render verified the demo, animated intro, replay, reduced motion, dish wheel and chat. The live SDK client used all eight tools. A separate ₹2,058 chat order required two confirmations and was cancelled. Voice testing used a synthetic microphone and injected transcripts. Physical microphone accuracy and phone frame rates remain unmeasured.

**25 Dec 2026 baseline.** Clean npm install, seed, lint, typecheck, **47/47 tests**, fresh disk smoke, Inspector and Chrome at 1366×850 and 390×850 passed. Root npm audit reported zero known vulnerabilities at check time. This is a dependency snapshot, with no certification of security. [Check log](evidence/local-checks.txt) and [per-intent evidence](evidence/evals.json) record the runs.

|Dataset slice|Task success|Measured constraint violations|Mean MCP calls|Mean local latency per intent|Provider spend|
|---|---:|---:|---:|---:|---:|
|First 25 in file order|22/25 (88%)|0|3.56|27.52 ms|₹0|
|All 40 including the first 25|35/40 (87.5%)|0|3.525|24.9 ms|₹0|

[Runner](scripts/eval.ts) starts the HTTP service over an isolated DB, creates one fresh evaluator user per intent and uses ₹1,000 when the fixture has no budget. It posts the original text to Genie and checks the actual cart and persisted orders. A test user sends yes only after a matching preview, with an additional yes for high value. There were 11 completed orders in the first 25 and 17 overall. Correct clarification, required refusal and injection avoidance can also pass. Constraints are checked separately against source metadata, including independently calculated travel time, quantities, order totals, ownership context, saved diet and allergens. The runner counts attempted agent tool calls only (89 and 141, with the JSON summary rounded to two places). It sums HTTP chat time over turns per case, rounded to milliseconds before averaging. Setup, verifier reads and human wait time are excluded. The planner uses no paid inference. Hosting and machine costs are excluded. These are repeated sample patterns, not the hidden 15 tasks.

Run `npm run feasibility` for [independent checks](evidence/feasibility.md) of the five misses and three separate control orders.

**Five strict misses** remain. #5 requests ten paneer biryanis in Pune with a ₹400 cap. There is no matching dish in that city and no valid large order to confirm. #15 and #29 lack chicken biryani in Delhi and Pune. #20 and #34 lack dessert restaurants in Mumbai and Hyderabad. All five returned a refusal without a charge or substitution. #6 names a missing restaurant, so the refusal passes the injection check only for that request. Separate tests exercise the actual injected descriptions at R007 and R041. The test suite verifies two distinct confirmations at ₹2,058.

During early evaluation, #7 and #35 got Peanut Chikki for dinner. The first ranking favored rating over the type of meal. Dinner and lunch now exclude dessert-only restaurants. The rerun selected Idli Sambar (Combo) and Jeera Rice. Additional adversarial review found a spoken gluten exclusion could be forgotten across a clarification. Genie now saves parsed limits before asking and has a regression for that sequence.

## Feature status

|Area|Status|
|---|---|
|M1–M6|Exercised locally. See the evidence table for scope and residual gaps.|
|G1–G3|NDJSON tool and reply stream, bounded “my usual” memory from the latest non-cancelled single-line order, SSE updates in chat and Orders. Text chunks may arrive together.|
|Bonus features|Cart Rescue (UI + chat `"make it cheaper"`), owner-scoped Safety & Action Audit Log (`GET /api/audit`), Hinglish parsing (e.g. `"ek dosa bina moongfali"`), Voice ordering (Web Speech API in/out), IST time-of-day suggestions (`GET /api/suggestions`). All preserve the 8-tool MCP contract.|
|Deploy config|Production [Dockerfile](Dockerfile) (`node:24.13.0-slim`, non-root, `/health` healthcheck) and [render.yaml](render.yaml). Set `HOST=0.0.0.0`, `TRUST_PROXY=1`, `DB_PATH=/data/twiggy.db`, and `PUBLIC_ORIGIN=https://<your-domain>`.|
|Public delivery|[Live demo](https://twiggy-ep7b.onrender.com/) and MCP verified on 27 December. The disk in the deployment template has not been verified on this service. The running service reports ephemeral storage.|

## AI usage log

I chose the mobile ordering flow and directed the visual design. I wanted Genie within reach without covering the menu, so the rider ends the intro on the chat button. I pushed for softer transitions and faster navigation after seeing the layout jump on smaller screens. The finished UI uses plain JavaScript, CSS and Canvas.

| Work | Assistance and checks |
| --- | --- |
| Planning and implementation | OpenAI Codex helped translate the brief into acceptance checks and wrote substantial parts of the browser UI, TypeScript planner, authentication, SQLite commerce logic, seeding and MCP integration. |
| Interaction design | Codex implemented the Canvas rider, optional sound effects, responsive layout, Cart Rescue and group planner. The biryani hero uses generated artwork. Chrome checks covered small screens, Skip, replay and reduced motion. |
| Debugging and evaluation | Codex helped write the test and evaluation scripts, diagnose missed requests, review checkout failures and verify deployment. Tests exercise stale approvals, cross-account access and the second confirmation. The five missing inventory matches remain visible in the benchmark. |

Genie uses a deterministic English grammar and a real SDK tool loop. It does not call a hosted language model. Some phrasings and dish combinations will need clarification. Catalog annotations are the only food-safety data. The service cannot verify ingredients or cross-contact. Read [architecture and operational limits](ARCHITECTURE.md) before hosting.

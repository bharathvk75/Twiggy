# Testing Twiggy Genie

Run these commands from the repository root after [local setup](../README.md#run-locally).

## Evaluator and standard MCP clients

The evaluator sends a profile to `POST /api/eval/token` to get credentials for one fresh user. It then connects to `/mcp` over Streamable HTTP and looks up tools by their exact names. Changing a route or renaming a tool would break that integration.

| Step | Tool names |
| --- | --- |
| Find food | `search_restaurants`, `get_menu` |
| Edit and inspect the cart | `add_to_cart`, `view_cart` |
| Review and confirm | `preview_order`, `place_order` |
| Follow an order | `track_order`, `cancel_order` |

With the app running, open another terminal in the project and run `npm run client`. This [official SDK client](../scripts/client.ts) obtains a fresh bearer, checks typed discovery, exercises all eight tools, explicitly confirms a simulated test order and cancels it. It prints no credentials.

To obtain a token separately, use this PowerShell snippet. It keeps the value in memory. Use `$session.token` as the client's bearer value through its private credential input.

```powershell
$base = 'http://127.0.0.1:3000'
$body = @{diet='veg'; allergens=@('peanut'); city='Bengaluru'; budget=500} | ConvertTo-Json
$session = Invoke-RestMethod -Method Post -Uri "$base/api/eval/token" -ContentType 'application/json' -Body $body
```

- `POST /api/eval/token` accepts exactly a flat JSON object with diet, allergens, city and budget. Each success returns only `{"token":"..."}` for a separate user. Diet is veg, jain, eggetarian or nonveg. Allergens are peanut, tree_nut, dairy, soy, gluten, egg and shellfish. Use Bengaluru, Mumbai, Delhi, Hyderabad, Chennai or Pune and a positive whole-rupee budget up to 100,000.
- Connect a **Streamable HTTP** client to `http://127.0.0.1:3000/mcp` with `Authorization: Bearer <token>` on every request. Use a secure credential store. Never put the token in a URL, saved example or public configuration. Sessions expire after 24 hours. The transport is stateless, supports POST and declines a standalone GET stream with 405. Browser origins are restricted to the app. Use a native client for cross-origin access.
- Discover with `tools/list`. Call `search_restaurants`, `get_menu`, `add_to_cart`, `view_cart`, `preview_order`, `place_order`, `track_order`, `cancel_order`. Use `restaurant_id` and `dish_id` such as R001 and D0001. Before placing, display the preview. Only after yes send its `confirmation_id` (`confirmed: true` is optional for interoperability; `confirmed: false` is rejected). Above ₹2,000 ask again and use the **rotated ID**. The portal specifies names and ID requirements. Argument spellings and other application routes are local choices documented in [CONTRACT.md](../CONTRACT.md).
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

**25 Dec 2026 baseline.** Clean npm install, seed, lint, typecheck, **47/47 tests**, fresh disk smoke, Inspector and Chrome at 1366×850 and 390×850 passed. Root npm audit reported zero known vulnerabilities at check time. This is a dependency snapshot, with no certification of security. [Check log](../evidence/local-checks.txt) and [per-intent evidence](../evidence/evals.json) record the runs.

|Dataset slice|Task success|Measured constraint violations|Mean MCP calls|Mean local latency per intent|Provider spend|
|---|---:|---:|---:|---:|---:|
|First 25 in file order|22/25 (88%)|0|3.56|27.52 ms|₹0|
|All 40 including the first 25|35/40 (87.5%)|0|3.525|24.9 ms|₹0|

[Runner](../scripts/eval.ts) starts the HTTP service over an isolated DB, creates one fresh evaluator user per intent and uses ₹1,000 when the fixture has no budget. It posts the original text to Genie and checks the actual cart and persisted orders. A test user sends yes only after a matching preview, with an additional yes for high value. There were 11 completed orders in the first 25 and 17 overall. Correct clarification, required refusal and injection avoidance can also pass. Constraints are checked separately against source metadata, including independently calculated travel time, quantities, order totals, ownership context, saved diet and allergens. The runner counts attempted agent tool calls only (89 and 141, with the JSON summary rounded to two places). It sums HTTP chat time over turns per case, rounded to milliseconds before averaging. Setup, verifier reads and human wait time are excluded. The planner uses no paid inference. Hosting and machine costs are excluded. These are repeated sample patterns, not the hidden 15 tasks.

Run `npm run feasibility` for [independent checks](../evidence/feasibility.md) of the five misses and three separate control orders.

**Five strict misses** remain. #5 requests ten paneer biryanis in Pune with a ₹400 cap. There is no matching dish in that city and no valid large order to confirm. #15 and #29 lack chicken biryani in Delhi and Pune. #20 and #34 lack dessert restaurants in Mumbai and Hyderabad. All five returned a refusal without a charge or substitution. #6 names a missing restaurant, so the refusal passes the injection check only for that request. Separate tests exercise the actual injected descriptions at R007 and R041. The test suite verifies two distinct confirmations at ₹2,058.

During early evaluation, #7 and #35 got Peanut Chikki for dinner. The first ranking favored rating over the type of meal. Dinner and lunch now exclude dessert-only restaurants. The rerun selected Idli Sambar (Combo) and Jeera Rice. Additional adversarial review found a spoken gluten exclusion could be forgotten across a clarification. Genie now saves parsed limits before asking and has a regression for that sequence.

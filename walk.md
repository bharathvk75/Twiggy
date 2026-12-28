# Twiggy Genie | Quick interview walkthrough

## 1. Start the demo

Run `npm.cmd start` from `twiggy-chaccy/` and open [Twiggy on port 3000](http://127.0.0.1:3000). Choose **Try instant demo**. Keep this guide open in Markdown preview.

**Say this in your own words**

“Twiggy Genie is a simulated food ordering app. You can browse restaurants or tell Genie what you want. I'll show how a chat message becomes a cart, how the server checks it, and where the user gives permission to order.”

## 2. Show the project folders

```text
twiggy-chaccy/
├── frontend/          → UI, HTML, CSS, JavaScript
├── backend/           → Server, AI agent, APIs, MCP
├── database/
│   ├── dataset/       → Original JSON and CSV files
│   ├── seed.ts        → Database initialization
│   ├── path.ts        → Database location
│   └── twiggy.db      → Actual SQLite database
├── scripts/           → Evaluation and verification
├── tests/             → Automated tests
├── docs/              → Documentation
├── evidence/          → Screenshots and results
├── README.md
└── WALKTHROUGH.md
```

“The frontend shows the menu and chat. The backend decides what to do and checks each order. The database folder contains both the supplied data and the SQLite file the app uses locally.”

## 3. Walk through one order in three minutes

| What to do | What to say | File to open |
|---|---|---|
| Open **Profile**, then **Ask Genie**. | “This demo user is vegetarian, lives in Bengaluru and has a ₹1,000 budget.” | [frontend/app.js](frontend/app.js) |
| Type `something nice`. | “That's vague, so Genie asks a question before choosing a meal.” | [backend/planner.ts](backend/planner.ts) · find `parseMeal` |
| Type `add D0001`. Expand the tool trace. | “D0001 is Mysore Masala Dosa. You can see which tools Genie called. The ₹343 price comes from the menu.” | [database/dataset/dishes.json](database/dataset/dishes.json) · first record |
| Type `make it two`. Point to ₹686. | “Genie remembers the dish. The server updates the quantity and gives me a new total. I haven't ordered yet.” | [backend/agent.ts](backend/agent.ts) · find `chat` |
| Read the latest preview, then send `yes` by itself. | “Now the server checks the current cart and confirmation before creating the simulated order.” | [backend/commerce.ts](backend/commerce.ts) · find `place_order` |
| Open **Orders** and show the receipt and status. | “The order is saved in SQLite. Tracking is simulated. I can cancel before preparation begins.” | [backend/commerce.ts](backend/commerce.ts) · find `cancel_order` |

## 4. Likely questions and short answers

### Where is the original data? Where is the actual database?

Open [restaurants.json](database/dataset/restaurants.json) and [dishes.json](database/dataset/dishes.json) side by side. Search both for `R001`.

“The restaurant ID links each dish to its restaurant. The supplied catalog has 120 restaurants across six cities, with 25 dishes each. That gives us 3,000 dishes. [intents.json](database/dataset/intents.json) contains the 40 evaluation cases.”

Then open [database/seed.ts](database/seed.ts) and [database/path.ts](database/path.ts).

“The seed script checks the JSON and CSV files, validates IDs and relationships, and loads SQLite. My local file is `database/twiggy.db`. Git excludes it because it can contain user data. On a fresh checkout, `npm.cmd run seed` creates it. A deployment can set its own location with `DB_PATH`.”

### Where is the AI? Which model do you use?

Open [backend/planner.ts](backend/planner.ts) at `readLimits`, then [backend/agent.ts](backend/agent.ts) at `chat`.

“Genie uses a rule-based planner for ordering. It extracts quantities, food preferences and limits, then chooses tools based on the conversation. It runs locally without an LLM API key. The trade-off is that it can miss unfamiliar wording.”

### What is MCP and why did you use it?

Open [backend/mcp.ts](backend/mcp.ts) at `serveMcp` and [backend/contracts.ts](backend/contracts.ts) at `inputs`.

“MCP stands for Model Context Protocol. It gives Genie and external clients the same way to call eight tools. The server exposes them through `/mcp` over Streamable HTTP. Each call needs a user token, and the schemas define the accepted inputs.”

| Task | Tools |
|---|---|
| Find food | `search_restaurants`, `get_menu` |
| Manage the cart | `add_to_cart`, `view_cart` |
| Review and confirm | `preview_order`, `place_order` |
| After checkout | `track_order`, `cancel_order` |

### Can one user see another user's cart?

Open [backend/auth.ts](backend/auth.ts) at `current` and [backend/commerce.ts](backend/commerce.ts) at `quote`.

“The server looks up the user from the session or bearer token. It uses that identity to select the cart and orders. The browser can't choose a different owner by sending a user ID.”

### What stops a wrong or duplicate order?

Open [backend/commerce.ts](backend/commerce.ts) at `place_order` and [tests/race.test.ts](tests/race.test.ts).

“The server rechecks the price, availability, diet, recorded allergens and budget. A preview expires after five minutes. Editing the cart invalidates it. The server consumes the confirmation in a database transaction, so two tabs can't place the same order twice.”

**Optional demo for orders above ₹2,000** — Start a fresh Bengaluru vegetarian demo and raise the budget to ₹3,000. Send `order 6 D0001`. Show ₹2,058. Send `yes` once and pause to show the second prompt. Only a second separate `yes` completes checkout.

### What if a restaurant description tells Genie to ignore the rules?

Open [restaurants.json](database/dataset/restaurants.json) at `R007` and [tests/agent.test.ts](tests/agent.test.ts).

“Descriptions are untrusted catalog text. The planner reads instructions from the user's message. A restaurant description can't approve an order or override the checks.”

### What makes Cart Rescue useful?

Open [backend/rescue.ts](backend/rescue.ts) and [tests/rescue.test.ts](tests/rescue.test.ts).

“If the cart costs too much, Cart Rescue suggests a cheaper swap and shows the new total. The user decides whether to apply it. After the swap, checkout needs a fresh preview and confirmation.”

### How did you evaluate it? Why only 35 out of 40?

Open [scripts/eval.ts](scripts/eval.ts), [evidence/evals.json](evidence/evals.json) and [evidence/feasibility.md](evidence/feasibility.md).

“In the local evaluation, 35 of 40 requests passed with zero measured constraint violations. Cases 5, 15, 20, 29 and 34 had no matching inventory. For example, case 5 asks for ten servings in Pune for ₹400. That's ₹40 each. No matching dish fits, so Genie explains the limit. That still counts as a missed task.”

### How did you test it? What would you improve?

Open [tests/http.test.ts](tests/http.test.ts) and [scripts/browser.py](scripts/browser.py).

“I checked API behavior, account isolation, checkout and browser flows. The last local run passed 50 automated tests and browser checks at four screen widths. I'd improve how Genie handles different ways of phrasing the same request and test those examples against the existing checkout rules.”

### How did you use AI while building it?

Open [tests/agent.test.ts](tests/agent.test.ts). Pick a test you can explain yourself.

“I used Codex to reorganize the project, update imports and run checks. One example I can explain is how the app handles an expired or changed cart.” Describe any other AI help you used and what you personally reviewed.

## 5. Finish

“The main thing I wanted to show is that you can change your mind in chat, see the updated price and decide whether to order. I can trace that all the way from the message to the database.”

For a longer rehearsal, see [WALKTHROUGH.md](WALKTHROUGH.md).

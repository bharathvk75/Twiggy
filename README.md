# Twiggy Genie

I built Twiggy to make ordering dinner feel like texting a friend. Pick a dish, change your mind and check the total before you say yes.

**[Try the live demo](https://twiggy-ep7b.onrender.com/)** · [Architecture](ARCHITECTURE.md) · [Testing and MCP](docs/testing.md)

![Twiggy landing page with sign-in and instant demo](evidence/welcome.png)

## Project map

| Folder | What to open |
|---|---|
| [frontend/](frontend/) | Start with [index.html](frontend/index.html) for the page and [app.js](frontend/app.js) for interactions. |
| [backend/](backend/) | [server.ts](backend/server.ts) handles HTTP requests. [agent.ts](backend/agent.ts) coordinates Genie and [commerce.ts](backend/commerce.ts) checks orders. |
| [database/](database/) | [dataset/](database/dataset/) holds the supplied files. [seed.ts](database/seed.ts) validates and loads them into local SQLite at `database/twiggy.db`. |
| [scripts/](scripts/) and [tests/](tests/) | Run checks and inspect the evaluation logic. |
| [docs/](docs/) and [evidence/](evidence/) | Read feature notes and inspect saved results. |

See the [project structure and security checklist](walk.md) or the [full walkthrough](WALKTHROUGH.md).

## Try it

Watch the intro or press **Skip intro**. Choose **Try instant demo** for a fresh vegetarian profile in Bengaluru with a ₹1,000 budget. No password needed. Open **Ask Genie** and send `add D0001`, then `make it two`. Check the new total and type `yes` to place a simulated order.

**Exit demo** or refresh to return to the welcome page. Each demo starts fresh. To keep your cart across visits, create an account with a test email, a unique 10–128 character password and a fictional address. All orders are simulated. No payments or real deliveries take place.

> **Demo storage** — Twiggy uses SQLite. The free Render instance can lose accounts, carts and orders when it sleeps, restarts or redeploys. The menu reloads from the supplied dataset.

## Run locally

Use Node.js 24.13 and npm 11. Run these commands from the project folder.

```sh
npm ci --ignore-scripts
npm run seed
npm start
```

Open [localhost on port 3000](http://127.0.0.1:3000). The defaults work without API keys. To change the port or database path, copy [.env.example](.env.example) to `.env` and start with `node --env-file=.env backend/server.ts` instead of `npm start`.

## How it works

- **Frontend** — HTML, CSS and JavaScript in [frontend](frontend/). Canvas draws Genie and the animated ribbon.
- **Backend** — [Express and TypeScript](backend/server.ts) serve the app. SQLite stores the menu, profiles, carts and orders.
- **Genie** — The [planner](backend/planner.ts) interprets requests and the [agent](backend/agent.ts) calls eight [MCP tools](CONTRACT.md). The server checks prices, diet, allergens and budget before checkout.

## Screenshots

| Intro | Home | Ask Genie |
| --- | --- | --- |
| ![Genie riding the scooter](evidence/rider.png) | ![Featured dish wheel](evidence/wheel.png) | ![Chat and order review](evidence/chat-preview.png) |

| Compare dishes | Cart Rescue | Plan a feast |
| --- | --- | --- |
| ![Comparing servings](evidence/compare.png) | ![Lower-cost swaps](evidence/cart-rescue.png) | ![Group meal options](evidence/feast.png) |

[Desktop home](evidence/home.png) · [Phone](evidence/phone.png) · [Explore](evidence/explore.png) · [Split the bill](evidence/split.png) · [Track an order](evidence/orders.png)

## Project status

The ordering flow works in the browser and through MCP. Speech recognition depends on browser support. The [local evaluation](docs/testing.md#verification-and-measured-results) passed 35 of 40 requests with zero measured constraint violations. The [five remaining requests](evidence/feasibility.md) had no matching inventory.

## AI usage log

I chose the ordering flow and directed the mobile design, animation and revisions. OpenAI Codex helped write substantial parts of the UI, server, MCP integration and automated tests. I used it to debug checkout and check the deployment. The biryani hero artwork was AI-generated. Genie itself uses rules and tools and runs without a hosted language model.

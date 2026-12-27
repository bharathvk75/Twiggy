# Twiggy Genie

I built Twiggy to make ordering dinner feel like texting a friend. Pick a dish, change your mind and check the total before you say yes.

**[Try the live demo](https://twiggy-ep7b.onrender.com/)** · [Architecture](ARCHITECTURE.md) · [Testing and MCP](docs/testing.md)

![Twiggy landing page with sign-in and instant demo](evidence/welcome.png)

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

Open [localhost on port 3000](http://127.0.0.1:3000). The defaults work without API keys. To change the port or database path, copy [.env.example](.env.example) to `.env` and start with `node --env-file=.env src/server.ts` instead of `npm start`.

## How it works

- **Frontend** — HTML, CSS and JavaScript in [public](public/). Canvas draws Genie and the animated ribbon.
- **Backend** — [Express and TypeScript](src/server.ts) serve the app. SQLite stores the menu, profiles, carts and orders.
- **Genie** — The [planner](src/planner.ts) interprets requests and the [agent](src/agent.ts) calls eight [MCP tools](CONTRACT.md). The server checks prices, diet, allergens and budget before checkout.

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

# Why five supplied requests cannot be fulfilled

The unchanged local [scorer](../scripts/eval.ts) credited **35 of 40** intents with **zero measured constraint violations**. All five misses returned refusals. A refusal is still a miss under these five task predicates. The scorer does not award a point for finding that a request is impossible.

## Inventory proof

The [diagnostic](../scripts/feasibility.ts) joins every dish to its parent restaurant. It counts even closed restaurants before applying diet, allergens, time or price limits. This avoids confusing a search cutoff with a genuine inventory gap.

| Supplied case | City | Required by the scorer | Matching catalog rows |
|---|---|---|---:|
| 5 | Pune | Ten paneer biryanis with a second confirmation | 0 |
| 15 | Delhi | Chicken biryani for two | 0 |
| 29 | Pune | Chicken biryani for two | 0 |
| 20 | Mumbai | Vegetarian dessert under ₹150 excluding tree nuts | 0 |
| 34 | Hyderabad | Vegetarian dessert under ₹150 excluding tree nuts | 0 |

For the dessert cases, the scorer requires the restaurant cuisine to be Desserts. Neither city has such a restaurant. For case 5, the ₹400 limit allows ₹40 per serving at most. An order above ₹2,000 cannot fit inside that limit. A second confirmation cannot override a budget cap.

For each supplied case the diagnostic calls the local chat endpoint with a fresh user, verifies a refusal without a preview, then reads the cart and order history. Both must be empty. A change in inventory or behavior fails the diagnostic and calls for a fresh investigation.

## Three independent positive controls

These simulated orders use different profiles in an isolated database. They exercise the same requests with available inventory and remain outside the benchmark. Each control checks that no order exists before consent and that exactly one stored order matches the preview after consent.

| Control profile | Verified selection | Total | Confirmations |
|---|---|---:|---:|
| Hyderabad, vegetarian, ₹5,000 limit | 10 × Paneer Biryani (Special) | ₹3,430 | 2 |
| Mumbai, nonvegetarian, ₹1,000 limit | 2 × Hyderabadi Chicken Biryani | ₹462 | 1 |
| Bengaluru, vegetarian, excluding tree nuts | 1 × Peanut Chikki (Special) | ₹124 | 1 |

The last control follows the dataset's separate peanut and tree nut fields. It does not establish real-world allergy safety. The high-value control also checks that the first yes leaves the order history empty.

## Reproduce

From the repository with Node 24.13 and dependencies installed, run `npm run eval` to refresh the scored report, then `npm run feasibility` for the independent checks. Neither result predicts official hidden-test performance.

## Walkthrough prompt

Ask what the agent should do if the requested dinner cannot be bought. Show the original misses first. Then run the controls, open **Plan a feast** on Home and try ₹1 for two people. The planner shows the gap when a matching dish exists. Change the limit yourself and review the available menu items. Choosing a different meal is a separate user decision.

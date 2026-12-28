# Twiggy Genie

## Project structure

```text
twiggy-chaccy/
├── frontend/   index.html · app.js · app.css
├── backend/
│   ├── server.ts · auth.ts · audit.ts
│   ├── agent.ts · planner.ts
│   ├── mcp.ts · client.ts · contracts.ts
│   └── commerce.ts · rescue.ts
├── database/
│   ├── dataset/   restaurants.json · dishes.json · intents.json
│   └── seed.ts · path.ts · twiggy.db
├── scripts/    eval.ts · db-check.ts · smoke.ts
├── tests/      http.test.ts · race.test.ts
├── docs/
├── evidence/
├── .gitignore · .env.example
└── README.md · walk.md · WALKTHROUGH.md
```

## 8 MCP tools

- `search_restaurants` · `get_menu`
- `add_to_cart` · `view_cart`
- `preview_order` · `place_order`
- `track_order` · `cancel_order`

## 18 security checks

1. API key leak prevention
2. Secret redaction
3. Frontend credential protection
4. Git history secret scanning
5. Log sanitization
6. Least privilege
7. Server-side authentication
8. Authorization and ownership
9. Bearer token validation
10. Input and output validation
11. SQL injection prevention
12. Origin and CORS checks
13. HTTP security headers
14. Safe error handling
15. Request and tool timeouts
16. Rate limiting
17. Dependency vulnerability scanning
18. Local security testing

## AI and checkout safeguards

- Prompt injection protection · Untrusted tool outputs
- Tool failure handling · Order verification
- Server pricing · Availability · Diet · Allergens · Budget
- Fresh previews · Explicit consent · Replay prevention
- Double confirmation above ₹2,000

## Full forms

- **AI** — Artificial Intelligence
- **API** — Application Programming Interface
- **MCP** — Model Context Protocol
- **SQL** — Structured Query Language
- **HTTP** — Hypertext Transfer Protocol
- **CORS** — Cross-Origin Resource Sharing

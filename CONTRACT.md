# Local integration contract

See [Zod schemas](backend/contracts.ts) for the exact wire types. The portal mandates tool names, transport, per-user bearer, fresh flat evaluation profile and a valid confirmation ID. Locally chosen fields include confirmed, quantity, mode, expected_version and the second challenge.

Only /api/eval/token, /mcp and the eight tool names have fixed wire names in the supplied brief. Additional choices below are local. TypeScript .ts imports, no build step. All objects use snake_case.

Profile = {city,diet,allergens:string[],budget:number,address:string,lat:number,lng:number}. Diet as brief. backend/contracts.ts (root owner) exports Profile, Dish, Restaurant, Cart, Order, Preview, ToolName, ToolResult, CallTool, Reply, Failure (new Failure(code:string,message:string,status=400)). Dish = dataset + eta_minutes:number. Restaurant = dataset + eta_minutes:number + min_price:number. Cart = {items:Array<Dish & {quantity:number}>,total:number,version:number,eta_minutes:number,issues:string[]}. Order = {order_id:string,status:string,cart:Cart,created_at:number}. Preview = {cart:Cart,confirmation_id:string,expires_at:number,requires_second_yes:boolean}. Timestamps in epoch ms.

backend/commerce.ts exports initCommerce(db:DatabaseSync):void and commerce(db:DatabaseSync, user:string, profile:Profile, name:ToolName, args:Record<string,unknown>, now?:number): ToolResult (sync). Tables restaurants(id TEXT PRIMARY KEY,data TEXT JSON), dishes(id TEXT PRIMARY KEY, restaurant_id TEXT,data TEXT JSON) populated by database/seed.ts; auth passes current profile from DB. No transaction outside commerce. Errors throw Failure. No user-supplied IDs except tool args below. All calls atomic.

- search_restaurants({cuisine?,veg?:boolean,max_price?,min_rating?,max_eta_minutes?,query?,min_spice?,diet?,exclude_allergens?:string[]}) → {restaurants:Restaurant[]}. City from profile; only open and compatible; query case-insensitive substring of dish or restaurant name.
- get_menu({restaurant_id}) → {restaurant:Restaurant,dishes:Dish[]} full menu incl unsafe for browsing, enforce on writes.
- add_to_cart({dish_id,quantity?=1,mode?:'add'|'set'|'swap',replace_dish_id?,expected_version?}) → {cart:Cart}. set zero removes. swap atomic, single restaurant cart. Profile budget hard cap.
- view_cart({}) → {cart:Cart}
- preview_order({}) → Preview
- place_order({confirmation_id,confirmed?:true}) → {order:Order} or {needs_second_yes:true,confirmation_id:string} on first consent above 2000; ask again and repeat with the newly rotated ID. The optional confirmed field accepts only true. Never submit a confirmation ID without explicit approval.
- track_order({order_id}), cancel_order({order_id}) → {order:Order}
- ToolResult is the union of these results. CallTool = (name:ToolName,args:Record<string,unknown>)=>Promise<ToolResult> throwing Failure.
- backend/agent.ts exports async chat(user:string,profile:Profile,message:string,call:CallTool,history?:()=>Order[]):Promise<Reply>. Reply = {text:string,kind:'ask'|'refuse'|'preview'|'confirm_again'|'order'|'cart'|'options'|'error',cart?:Cart,order?:Order,preview?:Preview,options?:Dish[]}. Server adds trace:string[], rejects concurrent chat per user and resets context on profile edit.
- POST /api/signup {email,password,city,diet,allergens,budget,address,lat?,lng?}, /api/login {email,password} → {profile} + HttpOnly cookie. /api/logout POST {}. GET /api/profile → Profile, PUT same flat fields except credentials → Profile. POST /api/chat {message} → Reply + trace. POST /api/tools/<name> same args/results. GET /api/orders → {orders:Order[]}. All protected routes support bearer. Errors {error:{code,message}}. No secrets to JS.
- Browser chat adds X-Genie-Chat with a tab UUID and passes confirmation_id with yes. Accept application/x-ndjson streams tool, text and done records. GET /api/orders/events streams an SSE array of owner-scoped {order_id,status} updates. GET /health returns {ok:true}.
- POST /api/rescue {budget?,max_eta_minutes?} returns {reasons,message,suggestions}. A suggestion contains proposal_id, before, after, restaurant, total and eta_minutes. POST /api/rescue/apply {proposal_id,consent:true} returns {cart}. Both routes are protected. Neither is an extra MCP tool.

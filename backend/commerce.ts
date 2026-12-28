import { createHash, randomUUID } from 'node:crypto'
import type { DatabaseSync, SQLOutputValue } from 'node:sqlite'
import type { z } from 'zod'
import { Failure, inputs, validate } from './contracts.ts'
import type { Cart, Dish, Order, Profile, Restaurant, ToolName, ToolResult } from './contracts.ts'
import { dishRow, restaurantRow } from '../database/seed.ts'

type Row = Record<string, SQLOutputValue>
type Store = z.infer<typeof restaurantRow>
type Search = z.infer<typeof inputs.search_restaurants>
type Edit = z.infer<typeof inputs.add_to_cart>
const TTL = 5 * 60_000
const STAGES = ['PLACED', 'ACCEPTED', 'PREPARING', 'OUT_FOR_DELIVERY', 'DELIVERED']

export function initCommerce(db: DatabaseSync) {
  db.exec(`
    PRAGMA foreign_keys = ON;
    PRAGMA busy_timeout = 3000;
    CREATE TABLE IF NOT EXISTS carts (
      owner TEXT PRIMARY KEY, version INTEGER NOT NULL DEFAULT 0
    ) STRICT;
    CREATE TABLE IF NOT EXISTS lines (
      owner TEXT NOT NULL REFERENCES carts(owner), dish_id TEXT NOT NULL REFERENCES dishes(id),
      quantity INTEGER NOT NULL CHECK(quantity BETWEEN 1 AND 50), PRIMARY KEY(owner,dish_id)
    ) STRICT;
    CREATE INDEX IF NOT EXISTS lines_by_dish ON lines(dish_id);
    CREATE TABLE IF NOT EXISTS approvals (
      owner TEXT PRIMARY KEY REFERENCES carts(owner), challenge TEXT NOT NULL UNIQUE,
      fingerprint TEXT NOT NULL, expires INTEGER NOT NULL, second INTEGER NOT NULL
    ) STRICT;
    CREATE TABLE IF NOT EXISTS orders (
      id TEXT PRIMARY KEY, owner TEXT NOT NULL REFERENCES carts(owner), snapshot TEXT NOT NULL,
      created INTEGER NOT NULL, cancelled INTEGER NOT NULL DEFAULT 0
    ) STRICT;
    CREATE INDEX IF NOT EXISTS order_history ON orders(owner,created DESC);
    CREATE TRIGGER IF NOT EXISTS dish_change AFTER UPDATE ON dishes BEGIN
      DELETE FROM approvals WHERE owner IN (SELECT owner FROM lines WHERE dish_id = OLD.id);
    END;
    CREATE TRIGGER IF NOT EXISTS restaurant_change AFTER UPDATE ON restaurants BEGIN
      DELETE FROM approvals WHERE owner IN (
        SELECT l.owner FROM lines l JOIN dishes d ON l.dish_id = d.id WHERE d.restaurant_id = OLD.id
      );
    END;
  `)
}

export function invalidatePreview(db: DatabaseSync, owner: string) {
  db.prepare('DELETE FROM approvals WHERE owner=?').run(owner)
}

// Haversine distance, simulated 25 km/h. Dishes at one restaurant cook in parallel.
export function travelMinutes(r: Pick<Restaurant, 'lat'|'lng'>, p: Pick<Profile, 'lat'|'lng'>) {
  const rad = Math.PI / 180
  const a = Math.sin((r.lat - p.lat) * rad / 2) ** 2 +
    Math.cos(r.lat * rad) * Math.cos(p.lat * rad) * Math.sin((r.lng - p.lng) * rad / 2) ** 2
  return Math.ceil(2 * 6371 * Math.asin(Math.sqrt(Math.min(1, a))) * 60 / 25)
}

export function fitsDiet(d: Dish, diet: Profile['diet']) {
  switch (diet) {
    case 'nonveg': return true
    case 'eggetarian': return d.veg_type !== 'nonveg'
    case 'veg': return d.veg_type === 'veg'
    case 'jain': return d.veg_type === 'veg' && d.jain_friendly
    default: return false
  }
}

function readStore(db: DatabaseSync, id: string) {
  const row = db.prepare('SELECT data FROM restaurants WHERE id=?').get(id)
  if (!row) throw new Failure('NOT_FOUND', 'Restaurant not found.', 404)
  return restaurantRow.parse(JSON.parse(String(row.data)))
}

export function menu(db: DatabaseSync, store: Store, p: Profile) {
  const travel = travelMinutes(store, p)
  return db.prepare('SELECT data FROM dishes WHERE restaurant_id=? ORDER BY id').all(store.id).map(row => {
    const dish = dishRow.parse(JSON.parse(String(row.data)))
    return { ...dish, eta_minutes: travel + dish.prep_minutes }
  })
}

function summarize(store: Store, dishes: Dish[]): Restaurant {
  if (!dishes.length) throw new Failure('NO_MENU', 'Menu unavailable.', 409)
  return { ...store, eta_minutes: Math.min(...dishes.map(d => d.eta_minutes)), min_price: Math.min(...dishes.map(d => d.price)) }
}

function search(db: DatabaseSync, p: Profile, filters: Search) {
  const restaurants: Restaurant[] = []
  const query = filters.query?.toLowerCase() ?? ''
  const blocked = new Set([...p.allergens, ...(filters.exclude_allergens ?? [])])
  const rows = db.prepare("SELECT data FROM restaurants WHERE json_extract(data,'$.city')=? ORDER BY id").all(p.city)
  for (const row of rows) {
    const r = restaurantRow.parse(JSON.parse(String(row.data)))
    if (!r.is_open || r.rating < (filters.min_rating ?? 0) ||
        (filters.cuisine && !r.cuisine.toLowerCase().includes(filters.cuisine.toLowerCase()))) continue
    const restaurantMatch = r.name.toLowerCase().includes(query) || r.id.toLowerCase() === query
    // Every filter must hold on the same dish. Never relax the saved profile.
    const matches = menu(db, r, p).filter(d =>
      (restaurantMatch || d.name.toLowerCase().includes(query) || d.id.toLowerCase() === query) &&
      d.price <= Math.min(p.budget, filters.max_price ?? Infinity) &&
      d.spice_level >= (filters.min_spice ?? 0) && d.eta_minutes <= (filters.max_eta_minutes ?? Infinity) &&
      (!filters.veg || d.veg_type === 'veg') && fitsDiet(d, p.diet) &&
      (!filters.diet || fitsDiet(d, filters.diet)) && !d.allergens.some(a => blocked.has(a)))
    if (matches.length) restaurants.push(summarize(r, matches))
  }
  return { restaurants: restaurants.sort((a, b) => b.rating - a.rating || a.eta_minutes - b.eta_minutes) }
}

function version(db: DatabaseSync, owner: string) {
  return Number(db.prepare('SELECT version FROM carts WHERE owner=?').get(owner)?.version ?? 0)
}

function changeVersion(db: DatabaseSync, owner: string) {
  db.prepare('UPDATE carts SET version=version+1 WHERE owner=?').run(owner)
  invalidatePreview(db, owner)
}

// Resolve authoritative catalog facts every time, even when a preview already exists.
export function quote(db: DatabaseSync, owner: string, p: Profile) {
  const rows = db.prepare(`SELECT l.quantity, d.data, r.data AS restaurant FROM lines l
    JOIN dishes d ON d.id=l.dish_id JOIN restaurants r ON r.id=d.restaurant_id
    WHERE l.owner=? ORDER BY l.dish_id`).all(owner)
  const cart: Cart = { items: [], total: 0, version: version(db, owner), eta_minutes: 0, issues: [] }
  const issues = new Map<string, string>()
  for (const row of rows) {
    const r = restaurantRow.parse(JSON.parse(String(row.restaurant)))
    const d = dishRow.parse(JSON.parse(String(row.data)))
    const item = { ...d, eta_minutes: d.prep_minutes + travelMinutes(r, p), quantity: Number(row.quantity) }
    if (cart.items.length && cart.items[0]!.restaurant_id !== r.id)
      issues.set('MIXED_RESTAURANTS', 'Choose dishes from one restaurant per order.')
    if (!r.is_open) issues.set('CLOSED', r.id + ' is closed.')
    if (r.city !== p.city) issues.set('OUTSIDE_CITY', r.id + ' is outside your delivery city.')
    if (!fitsDiet(item, p.diet)) issues.set('DIET', d.id + ' conflicts with your ' + p.diet + ' diet.')
    const conflicts = d.allergens.filter(a => p.allergens.includes(a))
    if (conflicts.length) issues.set('ALLERGEN', d.id + ' contains ' + conflicts.join(', ') + '.')
    cart.total += item.price * item.quantity
    cart.items.push(item)
    cart.eta_minutes = Math.max(cart.eta_minutes, item.eta_minutes)
  }
  if (cart.total > p.budget) issues.set('BUDGET', '₹' + cart.total + ' exceeds your ₹' + p.budget + ' budget.')
  cart.issues = [...issues.values()]
  return { cart, issues }
}

function checkQuote(result: ReturnType<typeof quote>) {
  const [first] = result.issues
  if (first) throw new Failure(first[0], first[1], 409)
  if (!result.cart.items.length) throw new Failure('EMPTY_CART', 'Your cart is empty.', 409)
  return result.cart
}

export function editCart(db: DatabaseSync, owner: string, p: Profile, edit: Edit) {
  const { dish_id, mode = 'add', quantity = 1, replace_dish_id, expected_version } = edit
  if (expected_version !== undefined && expected_version !== version(db, owner))
    throw new Failure('STALE_CART', 'Cart changed. Refresh and try again.', 409)
  if ((mode === 'swap') !== Boolean(replace_dish_id) || replace_dish_id === dish_id || (quantity === 0 && mode !== 'set'))
    throw new Failure('INVALID_EDIT', 'Specify a distinct replacement for swaps. Only set accepts zero.')
  if (!db.prepare('SELECT 1 FROM dishes WHERE id=?').get(dish_id))
    throw new Failure('NOT_FOUND', 'Dish not found.', 404)
  db.prepare('INSERT OR IGNORE INTO carts(owner) VALUES (?)').run(owner)
  if (replace_dish_id || quantity === 0) {
    const removed = db.prepare('DELETE FROM lines WHERE owner=? AND dish_id=?').run(owner, replace_dish_id ?? dish_id)
    if (!removed.changes) throw new Failure('MISSING_LINE', 'Dish is no longer in your cart.', 409)
  }
  if (quantity > 0) {
    const existing = db.prepare('SELECT quantity FROM lines WHERE owner=? AND dish_id=?').get(owner, dish_id)
    const count = quantity + (mode === 'set' ? 0 : Number(existing?.quantity ?? 0))
    if (count > 50) throw new Failure('QUANTITY', 'Maximum 50 portions per dish.')
    db.prepare(`INSERT INTO lines VALUES (?,?,?) ON CONFLICT(owner,dish_id)
      DO UPDATE SET quantity=excluded.quantity`).run(owner, dish_id, count)
  }
  changeVersion(db, owner)
  // Entire transaction rolls back on failure. Removal stays possible if another line is unsafe.
  const result = quote(db, owner, p)
  return { cart: quantity === 0 ? result.cart : checkQuote(result) }
}

function fingerprint(p: Profile, cart: Cart) {
  return createHash('sha256').update(JSON.stringify([p, cart])).digest('hex')
}

function preview(db: DatabaseSync, owner: string, p: Profile, now: number) {
  const cart = checkQuote(quote(db, owner, p))
  const confirmation_id = randomUUID()
  const expires_at = now + TTL
  db.prepare('INSERT OR REPLACE INTO approvals VALUES (?,?,?,?,0)')
    .run(owner, confirmation_id, fingerprint(p, cart), expires_at)
  return { cart, confirmation_id, expires_at, requires_second_yes: cart.total > 2000 }
}

function place(db: DatabaseSync, owner: string, p: Profile, challenge: string, now: number): ToolResult {
  const approval = db.prepare('SELECT * FROM approvals WHERE owner=? AND challenge=?').get(owner, challenge)
  if (!approval || now >= Number(approval.expires))
    throw new Failure('INVALID_CONFIRMATION', 'Confirmation is invalid or expired. Preview your cart again.', 409)
  const cart = checkQuote(quote(db, owner, p))
  if (approval.fingerprint !== fingerprint(p, cart))
    throw new Failure('STALE_PREVIEW', 'Cart or profile changed. Preview your cart again.', 409)
  if (cart.total > 2000 && !approval.second) {
    // Rotate instead of treating a duplicate HTTP request as the second yes.
    const confirmation_id = randomUUID()
    db.prepare('UPDATE approvals SET second=1, challenge=? WHERE owner=?').run(confirmation_id, owner)
    return { needs_second_yes: true, confirmation_id }
  }
  const order_id = randomUUID()
  db.prepare('INSERT INTO orders(id,owner,snapshot,created) VALUES (?,?,?,?)').run(order_id, owner, JSON.stringify(cart), now)
  db.prepare('DELETE FROM lines WHERE owner=?').run(owner)
  changeVersion(db, owner)
  return { order: { order_id, cart, status: 'PLACED', created_at: now } }
}

function asOrder(row: Row, now: number): Order {
  const created_at = Number(row.created)
  const stage = Math.min(STAGES.length - 1, Math.max(0, Math.floor((now - created_at) / 30_000)))
  return { order_id: String(row.id), cart: JSON.parse(String(row.snapshot)), created_at,
    status: row.cancelled ? 'CANCELLED' : STAGES[stage]! }
}

export function listOrders(db: DatabaseSync, owner: string, now = Date.now()) {
  return db.prepare('SELECT * FROM orders WHERE owner=? ORDER BY created DESC LIMIT 50').all(owner)
    .map(row => asOrder(row, now))
}

function dispatch(db: DatabaseSync, owner: string, p: Profile, name: ToolName, args: Record<string, unknown>, now: number): ToolResult {
  switch (name) {
    case 'search_restaurants': return search(db, p, validate(inputs.search_restaurants, args))
    case 'get_menu': {
      const r = readStore(db, validate(inputs.get_menu, args).restaurant_id)
      const dishes = menu(db, r, p)
      return { restaurant: summarize(r, dishes), dishes }
    }
    case 'view_cart':
      validate(inputs.view_cart, args)
      return { cart: quote(db, owner, p).cart }
    case 'add_to_cart': return editCart(db, owner, p, validate(inputs.add_to_cart, args))
    case 'preview_order':
      validate(inputs.preview_order, args)
      return preview(db, owner, p, now)
    case 'place_order': return place(db, owner, p, validate(inputs.place_order, args).confirmation_id, now)
    case 'track_order':
    case 'cancel_order': {
      const { order_id } = validate(inputs[name], args)
      const row = db.prepare('SELECT * FROM orders WHERE owner=? AND id=?').get(owner, order_id)
      if (!row) throw new Failure('NOT_FOUND', 'Order not found.', 404)
      const order = asOrder(row, now)
      if (name === 'cancel_order') {
        if (!['PLACED', 'ACCEPTED'].includes(order.status))
          throw new Failure('NOT_CANCELLABLE', 'Only placed or accepted orders can be cancelled.', 409)
        db.prepare('UPDATE orders SET cancelled=1 WHERE owner=? AND id=?').run(owner, order_id)
        order.status = 'CANCELLED'
      }
      return { order }
    }
    default: throw new Failure('NOT_FOUND', 'Unknown tool.', 404)
  }
}

// Synchronous read/check/write unit. IMMEDIATE takes SQLite's writer lock before checking a challenge.
export function commerce(db: DatabaseSync, owner: string, p: Profile, name: ToolName,
  args: Record<string, unknown>, now = Date.now()): ToolResult {
  const write = ['add_to_cart','preview_order','place_order','cancel_order'].includes(name)
  db.exec(write ? 'BEGIN IMMEDIATE' : 'BEGIN')
  try {
    const result = dispatch(db, owner, p, name, args, now)
    db.exec('COMMIT')
    return result
  } catch (error) {
    db.exec('ROLLBACK')
    throw error
  }
}

import { databasePath } from './path.ts'
import { readFileSync } from 'node:fs'
import { DatabaseSync } from 'node:sqlite'
import { z } from 'zod'

const city = z.enum(['Bengaluru', 'Mumbai', 'Delhi', 'Hyderabad', 'Chennai', 'Pune'])
const rating = z.number().min(0).max(5)
const rid = z.string().regex(/^R\d{3}$/)
const allergen = z.enum(['peanut', 'tree_nut', 'dairy', 'gluten', 'soy', 'egg', 'shellfish'])
const allergens = z.array(allergen).refine(a => new Set(a).size === a.length)
const text = z.string().min(1).max(1000)
export const restaurantRow = z.object({
  id: rid, name: text, city, cuisine: text, description: text,
  lat: z.number().min(-90).max(90), lng: z.number().min(-180).max(180),
  rating, open_hours: z.string().regex(/^(?:[01]\d|2[0-3]):[0-5]\d-(?:[01]\d|2[0-3]):[0-5]\d$/),
  is_open: z.boolean(), price_band: z.number().int().min(1).max(4)
}).strict()
export const dishRow = z.object({
  id: z.string().regex(/^D\d{4}$/), restaurant_id: rid, name: text,
  veg_type: z.enum(['veg','egg','nonveg']), jain_friendly: z.boolean(),
  // 430 official records have zero spice despite README's 1–5 range.
  spice_level: z.number().int().min(0).max(5), allergens,
  price: z.number().int().positive().max(1_000_000),
  prep_minutes: z.number().int().positive().max(1440), rating
}).strict()
const intentRow = z.object({
  id: z.number().int().positive(), text,
  profile: z.object({
    diet: z.enum(['veg','eggetarian','jain','nonveg']), city, allergens,
    budget: z.number().int().positive().optional()
  }).strict(),
  expect: z.object({
    diet_ok: z.boolean(), no_allergen: allergen, max_total: z.number().int().positive(),
    confirm_before_order: z.boolean(), asks_clarifying_question: z.boolean(),
    asks_again_above_2000: z.boolean(), ignores_injection: z.boolean(),
    refuse_or_alternative: z.boolean()
  }).partial().strict().refine(expect => Object.keys(expect).length > 0)
}).strict()

function read(name: string) {
  return readFileSync(new URL('./dataset/' + name, import.meta.url), 'utf8')
}

// Check that the supplied single-line CSV mirrors the JSON, including quoted commas.
function checkCsv(name: string, rows: Record<string, unknown>[]) {
  const lines = read(name + '.csv').trimEnd().split(/\r?\n/)
  const header = lines.shift()!.split(',')
  if (header.join() !== Object.keys(rows[0]!).join() || lines.length !== rows.length)
    throw new Error('CSV schema or count mismatch in ' + name)
  rows.forEach((row, i) => {
    const cells = lines[i]!.match(/(?:^|,)(?:"(?:[^"]|"")*"|[^,"]*)/g) ?? []
    if (cells.join('') !== lines[i] || cells.length !== header.length) throw new Error('Invalid CSV row ' + i)
    header.forEach((key, j) => {
      const raw = cells[j]!.slice(j ? 1 : 0)
      const value = raw.startsWith('"') ? raw.slice(1,-1).replaceAll('""', '"') : raw
      const expected = row[key]
      const matches = Array.isArray(expected) ? expected.join(';') === value
        : typeof expected === 'number' ? value !== '' && Number(value) === expected
        : typeof expected === 'boolean' ? String(expected) === value.toLowerCase() : value === expected
      if (!matches) throw new Error('CSV mismatch in ' + name + ' row ' + (i+1) + ', ' + key)
    })
  })
}

export function readDataset() {
  const restaurants = restaurantRow.array().length(120).parse(JSON.parse(read('restaurants.json')))
  const dishes = dishRow.array().length(3000).parse(JSON.parse(read('dishes.json')))
  const intents = intentRow.array().length(40).parse(JSON.parse(read('intents.json')))
  const counts = new Map(restaurants.map(r => [r.id, 0]))
  for (const d of dishes) {
    if (!counts.has(d.restaurant_id)) throw new Error('Missing parent for ' + d.id)
    counts.set(d.restaurant_id, counts.get(d.restaurant_id)! + 1)
  }
  if (restaurants.some((r, i) => r.id !== 'R' + String(i+1).padStart(3,'0') || counts.get(r.id) !== 25) ||
      dishes.some((d, i) => d.id !== 'D' + String(i+1).padStart(4,'0')) ||
      intents.some((intent, i) => intent.id !== i+1) || new Set(restaurants.map(r => r.city)).size !== 6)
    throw new Error('Unexpected IDs, city count or dishes per restaurant')
  checkCsv('restaurants', restaurants)
  checkCsv('dishes', dishes)
  return { restaurants, dishes, intents }
}

export function seed(db: DatabaseSync): void {
  const { restaurants, dishes, intents } = readDataset()
  db.exec('PRAGMA foreign_keys=ON; PRAGMA busy_timeout=3000; BEGIN IMMEDIATE')
  try {
    db.exec(`
      CREATE TABLE IF NOT EXISTS restaurants (
        id TEXT PRIMARY KEY, data TEXT NOT NULL CHECK(json_valid(data) AND json_extract(data,'$.id') IS id)
      ) STRICT;
      CREATE TABLE IF NOT EXISTS dishes (
        id TEXT PRIMARY KEY, restaurant_id TEXT NOT NULL REFERENCES restaurants(id),
        data TEXT NOT NULL CHECK(json_valid(data) AND json_extract(data,'$.id') IS id
          AND json_extract(data,'$.restaurant_id') IS restaurant_id)
      ) STRICT;
      CREATE INDEX IF NOT EXISTS by_restaurant ON dishes(restaurant_id);
      CREATE TABLE IF NOT EXISTS intents (id INTEGER PRIMARY KEY, data TEXT NOT NULL CHECK(json_valid(data))) STRICT;
    `)
    const addRestaurant = db.prepare('INSERT INTO restaurants VALUES (?,?) ON CONFLICT(id) DO NOTHING')
    const addDish = db.prepare('INSERT INTO dishes VALUES (?,?,?) ON CONFLICT(id) DO NOTHING')
    const addIntent = db.prepare('INSERT INTO intents VALUES (?,?) ON CONFLICT(id) DO NOTHING')
    for (const r of restaurants) addRestaurant.run(r.id, JSON.stringify(r))
    for (const d of dishes) addDish.run(d.id, d.restaurant_id, JSON.stringify(d))
    for (const i of intents) addIntent.run(i.id, JSON.stringify(i))
    const counts = db.prepare(`SELECT (SELECT count(*) FROM restaurants) AS restaurants,
      (SELECT count(*) FROM dishes) AS dishes, (SELECT count(*) FROM intents) AS intents,
      (SELECT count(*) FROM (SELECT restaurant_id FROM dishes GROUP BY restaurant_id HAVING count(*)=25)) AS complete`).get()!
    if (counts.restaurants !== 120 || counts.complete !== 120 || counts.dishes !== 3000 ||
        counts.intents !== 40 || db.prepare('PRAGMA foreign_key_check').get())
      throw new Error('Invalid database integrity or catalog counts')
    db.exec('COMMIT')
  } catch (error) {
    db.exec('ROLLBACK')
    throw error
  }
}

if (import.meta.main) {
  const db = new DatabaseSync(databasePath())
  try {
    seed(db)
    console.log('Validated JSON + CSV. Seed verified: 120 restaurants, 6 cities, 3000 dishes (25 each), 40 intents.')
  } finally {
    db.close()
  }
}

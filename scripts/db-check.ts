import { databasePath } from '../database/path.ts'
import { DatabaseSync } from 'node:sqlite'
import { statSync } from 'node:fs'

const dbPath = databasePath()
const sizeBytes = statSync(dbPath).size
const db = new DatabaseSync(dbPath, { readOnly: true })

const tables = [
  'restaurants', 'dishes', 'intents',
  'users', 'sessions', 'carts', 'lines',
  'approvals', 'orders', 'audit_events', 'proposals',
] as const

const existing = new Set(
  (db.prepare("SELECT name FROM sqlite_master WHERE type='table'").all() as { name: string }[]).map(r => r.name)
)

const counts: Record<string, number | string> = {}
for (const table of tables) {
  if (!existing.has(table)) {
    counts[table] = 'not initialized'
    continue
  }
  const row = db.prepare(`SELECT COUNT(*) AS count FROM ${table}`).get() as { count: number } | undefined
  counts[table] = Number(row?.count ?? 0)
}

const recentOrders = existing.has('orders')
  ? (db.prepare(
      "SELECT id, cancelled, created, json_extract(snapshot, '$.total') AS total FROM orders ORDER BY created DESC LIMIT 5"
    ).all() as { id: string; cancelled: number; created: number; total: number }[])
  : []

console.log(JSON.stringify({
  dbPath,
  ephemeral: dbPath.startsWith('/tmp'),
  sizeKB: Math.round((sizeBytes / 1024) * 10) / 10,
  counts,
  recentOrders: recentOrders.map(o => ({
    id: o.id,
    cancelled: Boolean(o.cancelled),
    total: o.total,
    created: new Date(o.created).toISOString(),
  })),
}, null, 2))

db.close()

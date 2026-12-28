import { existsSync } from 'node:fs'

export function databasePath() {
  if (process.env.DB_PATH != null) return process.env.DB_PATH
  const current = 'database/twiggy.db'
  // Existing checkouts may still have their original SQLite file at the root.
  return !existsSync(current) && existsSync('twiggy.db') ? 'twiggy.db' : current
}

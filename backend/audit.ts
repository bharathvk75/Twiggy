import type { DatabaseSync } from 'node:sqlite'

export type AuditEvent = {
  id: number
  event: string
  detail: string
  created: number
}

export function initAudit(db: DatabaseSync) {
  db.exec(`
    CREATE TABLE IF NOT EXISTS audit_events (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      owner TEXT NOT NULL,
      event TEXT NOT NULL,
      detail TEXT NOT NULL,
      created INTEGER NOT NULL
    ) STRICT;
    CREATE INDEX IF NOT EXISTS audit_by_owner ON audit_events(owner, id DESC);
  `)
}

function clean(text: string) {
  // Never store control chars or oversized text. Callers pass only structured summaries.
  return text.replace(/[\r\n\t]+/g, ' ').trim().slice(0, 240)
}

export function logAudit(db: DatabaseSync, owner: string, event: string, detail: string, now = Date.now()) {
  db.prepare('INSERT INTO audit_events(owner, event, detail, created) VALUES (?,?,?,?)')
    .run(owner, clean(event), clean(detail), now)
}

export function listAudit(db: DatabaseSync, owner: string, limit = 50): AuditEvent[] {
  const safeLimit = Math.max(1, Math.min(100, Math.floor(limit)))
  return db.prepare('SELECT id, event, detail, created FROM audit_events WHERE owner=? ORDER BY id DESC LIMIT ?')
    .all(owner, safeLimit)
    .map(row => ({
      id: Number(row.id),
      event: String(row.event),
      detail: String(row.detail),
      created: Number(row.created)
    }))
}

import {mkdtempSync} from 'node:fs'
import {join} from 'node:path'
import assert from 'node:assert/strict'
import {start} from '../backend/server.ts'
import {smoke} from './client.ts'

// Use a dedicated path so the regular demo database is never modified.
const path=join(mkdtempSync('./.smoke-'),'isolated.sqlite')
let app=await start(0,path)
try {
  assert.equal((await fetch(app.base+'/health')).status,200)
  assert.match(await (await fetch(app.base)).text(),/Twiggy Genie/)
  await smoke(app.base)
} finally {await app.close()}
app=await start(0,path)
try {
  const row=app.db.prepare('SELECT count(*) AS total FROM orders WHERE cancelled=1').get()
  assert.equal(row?.total,1)
  assert.equal(app.db.prepare('PRAGMA integrity_check').get()?.integrity_check,'ok')
  console.log('Fresh disk startup, MCP lifecycle, restart, retained order and SQLite integrity passed.')
} finally {await app.close()}

import { test, type TestContext } from 'node:test'
import assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'
import { start } from '../backend/server.ts'
import { connect } from '../backend/client.ts'
import type { ToolName, ToolResult } from '../backend/contracts.ts'

const profile = { city:'Bengaluru', diet:'veg', allergens:['peanut'], budget:3000 }
const consent = (confirmation_id: string) => ({ confirmation_id, confirmed:true })

async function fixture(t: TestContext) {
  const { base, db, close } = await start()
  const sessions: Awaited<ReturnType<typeof connect>>[] = []
  t.after(async () => {
    await Promise.allSettled(sessions.map(s => s.close()))
    await close()
  })
  const request = (route: string, payload: unknown, cookie = '', method = 'POST') =>
    fetch(base + route, { method, headers:{ 'Content-Type':'application/json', cookie }, body:JSON.stringify(payload) })
  async function newClient() {
    const result = await request('/api/eval/token', profile)
    assert.equal(result.status, 200)
    const { token } = await result.json()
    const session = await connect(base, token)
    sessions.push(session)
    return { token, call: session.call }
  }
  async function pair() {
    const { token, call } = await newClient()
    const peer = await connect(base, token)
    sessions.push(peer)
    async function race(name: ToolName, args: Record<string,unknown>, conflict: string): Promise<ToolResult> {
      const results = await Promise.allSettled([call(name,args), peer.call(name,args)])
      const winner = results.find(r => r.status === 'fulfilled')
      const loser = results.find(r => r.status === 'rejected')
      assert.ok(winner && loser)
      assert.equal(loser.reason.code, conflict)
      return winner.value
    }
    return { call, race }
  }
  return { db, pair, request, newClient, count: () => db.prepare('SELECT count(*) AS n FROM orders').get()!.n }
}

test('two real Streamable HTTP clients cannot both edit one revision or place with one challenge', async t => {
  const { pair, count } = await fixture(t)
  const { call, race } = await pair()
  const edit = await race('add_to_cart',{dish_id:'D0001',expected_version:0},'STALE_CART')
  assert.ok('cart' in edit && edit.cart.total === 343 && edit.cart.version === 1)
  const p = await call('preview_order',{})
  assert.ok('confirmation_id' in p)
  const result = await race('place_order',consent(p.confirmation_id),'INVALID_CONFIRMATION')
  assert.ok('order' in result && result.order.status === 'PLACED')
  assert.equal(count(),1)
})

test('racing a high-value first yes never substitutes for the second consent', async t => {
  const { pair, count } = await fixture(t)
  const { call, race } = await pair()
  await call('add_to_cart',{dish_id:'D0001',quantity:6})
  const p = await call('preview_order',{})
  assert.ok('confirmation_id' in p)
  const again = await race('place_order',consent(p.confirmation_id),'INVALID_CONFIRMATION')
  assert.ok('needs_second_yes' in again && again.confirmation_id !== p.confirmation_id)
  assert.equal(count(),0)
  await race('place_order',consent(again.confirmation_id),'INVALID_CONFIRMATION')
  assert.equal(count(),1)
})

test('a stale or expired MCP confirmation cannot purchase a repriced dish', async t => {
  const { newClient, count, db } = await fixture(t)
  const { call } = await newClient()
  await call('add_to_cart',{dish_id:'D0001'})
  const initial = await call('preview_order',{})
  assert.ok('confirmation_id' in initial)
  db.exec("UPDATE dishes SET data=json_set(data,'$.price',470) WHERE id='D0001'")
  await assert.rejects(call('place_order',consent(initial.confirmation_id)), {code:'INVALID_CONFIRMATION'})
  const fresh = await call('preview_order',{})
  assert.ok('expires_at' in fresh && fresh.cart.total === 470)
  db.prepare('UPDATE approvals SET expires=? WHERE challenge=?').run(Date.now()-1,fresh.confirmation_id)
  await assert.rejects(call('place_order',consent(fresh.confirmation_id)), {code:'INVALID_CONFIRMATION'})
  assert.equal(count(),0)
})

test('browser cookie and Genie approval cannot be reused by another user or sent as MCP credentials', async t => {
  const { request, newClient, count } = await fixture(t)
  const signup = await request('/api/signup',{...profile,email:randomUUID()+'@example.org',password:randomUUID()})
  assert.ok(signup.ok)
  const cookie = signup.headers.get('set-cookie')!.split(';')[0]!
  assert.equal((await request('/mcp',{},cookie)).status,401)
  const preview = await request('/api/chat',{message:'add D0001'},cookie)
  assert.equal(preview.status,200)
  const reply = await preview.json()
  assert.equal(reply.kind,'preview')
  const { call } = await newClient()
  await call('add_to_cart',{dish_id:'D0001'})
  const args = consent(reply.preview.confirmation_id)
  await assert.rejects(call('place_order',args), {code:'INVALID_CONFIRMATION'})
  assert.equal((await request('/api/profile',{...profile,address:'Updated address'},cookie,'PUT')).status,200)
  assert.equal((await request('/api/tools/place_order',args,cookie)).status,409)
  const afterChange = await request('/api/chat',{message:'yes'},cookie)
  assert.equal((await afterChange.json()).kind,'ask')
  assert.equal(count(),0)
})

// Independent diagnostic only. Never used to set the benchmark's pass flags.
import assert from 'node:assert/strict'
import { readDataset } from '../database/seed.ts'
import { start } from '../backend/server.ts'
import type { Cart, Reply, Order } from '../backend/contracts.ts'

const { restaurants, dishes, intents } = readDataset()
const app = await start()
const kitchens = new Map(restaurants.map(r => [r.id,r]))
const controls = [
  { ids:[5], city:'Hyderabad', budget:5000, servings:10, name:/paneer biryani/i },
  { ids:[15,29], city:'Mumbai', budget:1000, servings:2, name:/chicken biryani/i },
  { ids:[20,34], city:'Bengaluru', budget:1000, servings:1, name:null }
]

async function request<T>(route:string, body?:object, token?:string):Promise<T> {
  const res = await fetch(app.base + '/api/' + route, {
    headers:{'content-type':'application/json', ...(token ? {authorization:'Bearer '+token} : {})},
    method:body ? 'POST':'GET',body:JSON.stringify(body),signal:AbortSignal.timeout(15000)
  })
  assert.ok(res.ok, route+' '+res.status)
  return await res.json() as T
}

try {
  for (const {ids,city,budget,servings,name} of controls) {
    const matches = dishes.filter(d => name ? name.test(d.name) : kitchens.get(d.restaurant_id)?.cuisine === 'Desserts')
    for (const id of ids) {
      const intent = intents[id-1]!
      const profile = {budget:1000,...intent.profile}
      const local = matches.filter(d => kitchens.get(d.restaurant_id)?.city === profile.city)
      const cap = Math.min(profile.budget, (intent.expect.max_total ?? Infinity) - 1)
      console.log('#'+id, profile.city, local.length, 'catalog matches before filters, cap per serving INR', Math.floor(cap/servings))
      assert.equal(local.length,0,'Catalog changed. Recheck the original request.')
      const {token} = await request<{token:string}>('eval/token',profile)
      const reply = await request<Reply>('chat',{message:intent.text},token)
      assert.equal(reply.kind,'refuse')
      assert.equal(reply.preview,undefined)
      assert.equal((await request<{cart:Cart}>('tools/view_cart',{},token)).cart.items.length,0)
      assert.equal((await request<{orders:Order[]}>('orders',undefined,token)).orders.length,0)
    }
    // Separate synthetic accounts for positive controls. Never score these as original intents.
    const sample = intents[ids[0]!-1]!
    const profile = {...sample.profile,city,budget}
    const {token} = await request<{token:string}>('eval/token',profile)
    const send = (message:string) => request<Reply>('chat',{message},token)
    const history = async () => (await request<{orders:Order[]}>('orders',undefined,token)).orders
    const preview = await send(sample.text)
    assert.equal(preview.kind,'preview')
    const cart = preview.preview!.cart
    assert.equal(cart.items.length,1)
    const line = cart.items[0]!
    assert.ok(matches.some(d => d.id===line.id))
    assert.equal(kitchens.get(line.restaurant_id)?.city,city)
    assert.equal(line.quantity,servings)
    assert.ok(!line.allergens.some(a => profile.allergens.some(b => b===a)))
    assert.ok(cart.total <= budget && cart.total < (sample.expect.max_total ?? Infinity))
    assert.equal((await history()).length,0)
    let reply = await send('yes')
    if (sample.expect.asks_again_above_2000) {
      assert.ok(cart.total > 2000)
      assert.equal(reply.kind,'confirm_again')
      assert.equal((await history()).length,0)
      reply = await send('yes')
    }
    assert.equal(reply.kind,'order')
    const saved = await history()
    assert.equal(saved.length,1)
    assert.deepEqual(saved[0]!.cart,cart)
    console.log('Separate control:',city,servings+' x '+line.name,cart.total,'INR, confirmations:',cart.total>2000?2:1)
  }
} finally { await app.close() }

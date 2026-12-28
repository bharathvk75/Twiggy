import { test, type TestContext } from 'node:test'
import assert from 'node:assert/strict'
import { start } from '../backend/server.ts'
import type { Cart, Order, Preview } from '../backend/contracts.ts'

type Proposal = {
  proposal_id: string, before: Cart['items'][number], after: Cart['items'][number],
  restaurant: string, total: number, eta_minutes: number
}
type Rescue = { reasons:string[], suggestions:Proposal[], message:string }
const profile = { city:'Bengaluru', diet:'veg', allergens:['peanut'], budget:2000 }

async function fixture(t:TestContext) {
  const { base, db, close } = await start()
  t.after(close)
  async function request(token:string, path:string, body:unknown, method='POST') {
    return fetch(base + '/api/' + path, {method, headers:{
      'Content-Type':'application/json', ...(token ? { Authorization:'Bearer ' + token } : {})
    }, body:JSON.stringify(body)})
  }
  async function user(settings=profile) {
    const auth = await request('','eval/token',settings)
    assert.equal(auth.status,200)
    const {token} = await auth.json()
    async function ok<T>(path:string, body:unknown={}, method='POST'):Promise<T> {
      const response = await request(token,path,body,method)
      assert.equal(response.status,200,path + ' failed: HTTP ' + response.status)
      return response.json()
    }
    async function reject(path:string, body:unknown) {
      const response = await request(token,path,body)
      assert.ok([400,403,404,409,410].includes(response.status),path + ' unexpected HTTP ' + response.status)
      assert.ok((await response.json()).error.message)
    }
    return {
      add:async (dish_id='D0001',quantity=1) =>
        (await ok<{cart:Cart}>('tools/add_to_cart',{dish_id,quantity})).cart,
      cart:async () => (await ok<{cart:Cart}>('tools/view_cart')).cart,
      rescue:(limits:{budget?:number,max_eta_minutes?:number}={budget:300}) => ok<Rescue>('rescue',limits),
      apply:async (proposal_id:string) =>
        (await ok<{cart:Cart}>('rescue/apply',{proposal_id,consent:true})).cart,
      preview:() => ok<Preview>('tools/preview_order'),
      chat:(message:string) => ok<{kind:string}>('chat',{message}),
      place:(confirmation_id:string) => ok<{order:Order}>('tools/place_order',{confirmation_id,confirmed:true}),
      update:(p:typeof profile) => ok('profile',p,'PUT'),
      reject
    }
  }
  return {db, user, request}
}

function first(report:Rescue) {
  assert.ok(report.reasons.length > 0)
  assert.ok(report.suggestions.length > 0,report.message)
  const suggestion = report.suggestions[0]!
  assert.ok(suggestion.proposal_id && suggestion.restaurant)
  return suggestion
}

test('Rescue respects owner, consent and quantity; a swap needs a fresh checkout preview', async t => {
  const {db,user,request} = await fixture(t)
  const a = await user(), b = await user()
  const original = await a.add('D0001',2)
  await b.add('D0001',2)
  const old = await a.preview()
  const proposal = first(await a.rescue({budget:500}))
  const {proposal_id,before,after,total} = proposal
  assert.deepEqual(before,original.items[0])
  assert.notEqual(after.id,before.id)
  assert.equal(after.quantity,2)
  assert.equal(total,2 * after.price)
  assert.ok(total <= 500)
  assert.equal((await request('','rescue',{})).status,401)
  assert.equal((await request('','rescue/apply',{proposal_id,consent:true})).status,401)
  await b.reject('rescue/apply',{proposal_id,consent:true})
  for (const body of [{proposal_id},{proposal_id,consent:false},{proposal_id,consent:true,total:1}])
    await a.reject('rescue/apply',body)
  assert.deepEqual(await a.cart(),original)
  assert.deepEqual(await b.cart(),original)
  const saved = await a.apply(proposal_id)
  assert.deepEqual(saved.items,[after])
  assert.equal(saved.total,total)
  assert.ok(saved.version > original.version)
  await a.reject('rescue/apply',{proposal_id,consent:true})
  await a.reject('tools/place_order',{confirmation_id:old.confirmation_id,confirmed:true})
  await a.reject('tools/place_order',{confirmation_id:proposal_id,confirmed:true})
  assert.equal(db.prepare('SELECT count(*) AS n FROM orders').get()!.n,0)
  const preview = await a.preview()
  assert.notEqual(preview.confirmation_id,old.confirmation_id)
  const {order} = await a.place(preview.confirmation_id)
  assert.deepEqual(order.cart,saved)
  assert.equal(order.status,'PLACED')
})

test('Rescue never relaxes tighter profile, diet, allergy, closure or ETA constraints', async t => {
  const {db,user} = await fixture(t)
  const a = await user({...profile,allergens:[]})
  const original = await a.add('D0904')
  const tight = {...profile,diet:'jain',allergens:['tree_nut','gluten','peanut'],budget:250}
  await a.update(tight)
  db.exec("UPDATE restaurants SET data=json_set(data,'$.is_open',json('false')) WHERE id='R037'")
  const report = await a.rescue({budget:500,max_eta_minutes:28})
  const proposal = first(report)
  assert.match(report.reasons.join(' '),/closed/i)
  assert.match(report.reasons.join(' '),/peanut/i)
  assert.match(report.reasons.join(' '),/jain|diet/i)
  for (const {after,total,eta_minutes,restaurant} of report.suggestions) {
    const dish = db.prepare('SELECT data FROM dishes WHERE id=?').get(after.id)
    assert.ok(dish)
    const actual = JSON.parse(String(dish.data))
    const store = JSON.parse(String(db.prepare('SELECT data FROM restaurants WHERE id=?').get(actual.restaurant_id)!.data))
    assert.ok(store.is_open && store.city === tight.city && store.name === restaurant)
    assert.ok(actual.veg_type === 'veg' && actual.jain_friendly)
    assert.ok(!actual.allergens.some((allergen:string) => tight.allergens.includes(allergen)))
    assert.ok(total <= tight.budget && total === actual.price * original.items[0]!.quantity)
    assert.ok(eta_minutes <= 28 && eta_minutes === after.eta_minutes)
  }
  const saved = await a.apply(proposal.proposal_id)
  assert.deepEqual(saved.issues,[])
  assert.deepEqual(saved.items,[proposal.after])
})

test('no safe match leaves the original cart untouched and explains the failure', async t => {
  const {user} = await fixture(t)
  const a = await user()
  const original = await a.add()
  for (const limit of [{budget:1},{max_eta_minutes:1}]) {
    const report = await a.rescue(limit)
    assert.deepEqual(report.suggestions,[])
    assert.ok(report.reasons.length && report.message.trim().length)
    assert.deepEqual(await a.cart(),original)
  }
})

for (const change of ['price','allergen','cart','profile','availability','expiry'] as const) {
  test('Rescue revalidates a proposal after a change to ' + change, async t => {
    const {db,user} = await fixture(t)
    const a = await user()
    await a.add()
    const {proposal_id,after} = first(await a.rescue())
    if (change === 'price')
      db.prepare("UPDATE dishes SET data=json_set(data,'$.price',?) WHERE id=?").run(after.price+1,after.id)
    if (change === 'allergen')
      db.prepare("UPDATE dishes SET data=json_set(data,'$.allergens',json_array('peanut')) WHERE id=?").run(after.id)
    if (change === 'availability')
      db.prepare("UPDATE restaurants SET data=json_set(data,'$.is_open',json('false')) WHERE id=?").run(after.restaurant_id)
    if (change === 'cart') await a.add()
    if (change === 'profile') await a.update({...profile,budget:1})
    if (change === 'expiry') db.prepare('UPDATE proposals SET expires=0 WHERE id=?').run(proposal_id)
    const prior = await a.cart()
    await a.reject('rescue/apply',{proposal_id,consent:true})
    assert.deepEqual(await a.cart(),prior)
  })
}

test('multi-line Rescue preserves the other dish and counts its cost and ETA', async t => {
  const {user} = await fixture(t)
  const a = await user()
  await a.add('D0001')
  const original = await a.add('D0003')
  const report = await a.rescue({budget:600})
  const proposal = first(report)
  for (const {before,after,total,eta_minutes} of report.suggestions) {
    const retained = original.items.find(d => d.id !== before.id)!
    assert.equal(after.restaurant_id,retained.restaurant_id)
    assert.equal(total,retained.price * retained.quantity + after.price * after.quantity)
    assert.ok(total <= 600)
    assert.equal(eta_minutes,Math.max(retained.eta_minutes,after.eta_minutes))
  }
  const saved = await a.apply(proposal.proposal_id)
  assert.equal(saved.total,proposal.total)
  assert.equal(saved.eta_minutes,proposal.eta_minutes)
  assert.deepEqual(saved.issues,[])
})

test('Rescue honors chat-only exclusions and clears the conversational preview on swap', async t => {
  const {user} = await fixture(t)
  const a = await user()
  assert.equal((await a.chat('add D0001 without gluten')).kind,'preview')
  const report = await a.rescue({budget:300})
  const proposal = first(report)
  for (const option of report.suggestions) assert.ok(!option.after.allergens.includes('gluten'))
  await a.apply(proposal.proposal_id)
  assert.equal((await a.chat('yes')).kind,'ask')
  assert.equal((await a.cart()).total,proposal.total)
})

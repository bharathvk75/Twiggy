import { test, after } from 'node:test'
import assert from 'node:assert/strict'
import { DatabaseSync } from 'node:sqlite'
import { seed } from '../src/seed.ts'
import { commerce, initCommerce, listOrders, travelMinutes } from '../src/commerce.ts'
import { outputs, type ToolName, type Profile } from '../src/contracts.ts'

const db = new DatabaseSync(':memory:')
seed(db)
initCommerce(db)
after(() => db.close())

const base: Profile = {
  city: 'Bengaluru', lat: 12.9716, lng: 77.5946, address: 'City centre',
  diet: 'veg', allergens: ['peanut'], budget: 3000
}
const epoch = 1_800_000_000_000

function as(owner: string, overrides: Partial<Profile> = {}) {
  return function run<N extends ToolName>(name: N, args: Record<string, unknown> = {}, offset = 0) {
    const result = commerce(db, owner, { ...base, ...overrides }, name, args, epoch + offset)
    return outputs[name].parse(result) as ReturnType<(typeof outputs)[N]['parse']>
  }
}
const yes = (confirmation_id: string) => ({ confirmation_id, confirmed: true })

test('reseed validates JSON, CSV and foreign keys without overwriting a live catalog', () => {
  db.exec("UPDATE dishes SET data=json_set(data,'$.price',399) WHERE id='D0001'")
  try {
    seed(db)
    assert.equal(db.prepare('SELECT count(*) AS n FROM restaurants').get()!.n, 120)
    assert.equal(db.prepare('SELECT count(*) AS n FROM dishes').get()!.n, 3000)
    assert.equal(db.prepare('SELECT count(*) AS n FROM intents').get()!.n, 40)
    assert.equal(db.prepare('PRAGMA foreign_key_check').get(), undefined)
    assert.equal(as('data')('get_menu', { restaurant_id: 'R001' }).dishes[0]!.price, 399)
    assert.throws(() => db.exec("UPDATE dishes SET restaurant_id='R999' WHERE id='D0001'"))
  } finally {
    db.exec("UPDATE dishes SET data=json_set(data,'$.price',343) WHERE id='D0001'")
  }
})

test('menu and search respect ETA, price, rating, veg, cuisine, city, spice and allergy constraints together', () => {
  const run = as('lookup')
  const { restaurant, dishes } = run('get_menu', { restaurant_id: 'R001' })
  assert.equal(dishes.length, 25)
  assert.equal(dishes[0]!.eta_minutes, 30)
  assert.equal(travelMinutes(restaurant, restaurant), 0)
  assert.equal(travelMinutes(restaurant, base), 20)
  const exact = {
    query: 'D0001', cuisine: 'South Indian', min_rating: 4.7, min_spice: 4,
    max_price: 343, max_eta_minutes: 30, veg: true
  }
  assert.deepEqual(run('search_restaurants', exact).restaurants.map(x => x.id), ['R001'])
  for (const filter of [{ max_price: 342 }, { max_eta_minutes: 29 }, { min_rating: 4.8 },
    { min_spice: 5 }, { cuisine: 'Chinese' }, { diet: 'jain' }, { query: 'D0010' },
    { query: 'D0002', diet: 'nonveg', veg: false }, { query: 'R013' }, { query: 'R002' }])
    assert.equal(run('search_restaurants', { ...exact, ...filter }).restaurants.length, 0)
  assert.equal(run('search_restaurants', { query: 'D0010' }).restaurants.length, 0)
  assert.equal(run('search_restaurants', { query: 'D0002', diet: 'nonveg' }).restaurants.length, 0)
  assert.equal(run('search_restaurants', { query: 'D0003', exclude_allergens: ['tree_nut'] }).restaurants.length, 0)
  assert.throws(() => run('get_menu', { restaurant_id: 'R999' }), { code: 'NOT_FOUND' })
})

test('unsafe edits roll back atomically, edits with stale versions fail, totals come from the server', () => {
  const run = as('edit', { budget: 800 })
  const a = run('add_to_cart', { dish_id: 'D0001', quantity: 2, expected_version: 0 }).cart
  assert.equal(a.total, 686)
  assert.equal(as('other')('view_cart').cart.items.length, 0)
  const swap = { mode: 'swap', replace_dish_id: 'D0001' }
  for (const [code, args] of [
    ['STALE_CART', { dish_id:'D0001', expected_version:0 }],
    ['BUDGET', { dish_id:'D0001' }],
    ['INVALID_INPUT', { dish_id:'D0001', price:1 }],
    ['INVALID_EDIT', { dish_id:'D0001', quantity:0 }],
    ['INVALID_INPUT', { dish_id:'D0001', quantity:1.5 }],
    ['INVALID_INPUT', { dish_id:'D0001', quantity:-1 }],
    ['DIET', { ...swap, dish_id:'D0002' }],
    ['ALLERGEN', { ...swap, dish_id:'D0010' }],
    ['CLOSED', { ...swap, dish_id:'D0301' }],
    ['OUTSIDE_CITY', { ...swap, dish_id:'D0026' }],
    ['MIXED_RESTAURANTS', { dish_id:'D0151' }],
    ['MISSING_LINE', { dish_id:'D0003', mode:'swap', replace_dish_id:'D0002' }],
    ['NOT_FOUND', { dish_id:'D9999' }]
  ] as const) {
    assert.throws(() => run('add_to_cart', args), { code })
    assert.deepEqual(run('view_cart').cart, a)
  }
  assert.equal(run('add_to_cart', { ...swap, dish_id:'D0005', quantity:2, expected_version:a.version }).cart.total, 572)
  assert.equal(run('add_to_cart', { mode:'set', dish_id:'D0005', quantity:1 }).cart.total, 286)
  assert.equal(run('add_to_cart', { mode:'set', dish_id:'D0005', quantity:0 }).cart.total, 0)
  assert.throws(() => run('preview_order'), { code:'EMPTY_CART' })
})

test('preview is mandatory, time limited, owner bound, replaceable and invalidated by edits', () => {
  const run = as('confirm')
  run('add_to_cart', {dish_id:'D0001'})
  const p = run('preview_order')
  assert.throws(() => run('place_order', {}), {code:'INVALID_INPUT'})
  assert.throws(() => run('place_order', {confirmation_id:p.confirmation_id}), {code:'INVALID_INPUT'})
  assert.throws(() => run('place_order', {confirmation_id:p.confirmation_id,confirmed:false}), {code:'INVALID_INPUT'})
  assert.throws(() => as('other')('place_order', yes(p.confirmation_id)), {code:'INVALID_CONFIRMATION'})
  assert.throws(() => run('place_order', yes(p.confirmation_id), p.expires_at - epoch), {code:'INVALID_CONFIRMATION'})
  const next = run('preview_order')
  assert.throws(() => run('place_order', yes(p.confirmation_id)), {code:'INVALID_CONFIRMATION'})
  run('add_to_cart', {dish_id:'D0001'})
  assert.throws(() => run('place_order', yes(next.confirmation_id)), {code:'INVALID_CONFIRMATION'})
  assert.equal(listOrders(db,'confirm').length, 0)
})

test('profile, safety and budget are rechecked at placement even without explicit invalidation', () => {
  const run = as('profile')
  run('add_to_cart', {dish_id:'D0003'})
  const p = run('preview_order')
  for (const [code, patch] of [
    ['ALLERGEN',{allergens:['tree_nut']}], ['BUDGET',{budget:100}],
    ['STALE_PREVIEW',{address:'Other address'}], ['OUTSIDE_CITY',{city:'Pune'}]
  ] as [string, Partial<Profile>][])
    assert.throws(() => as('profile',patch)('place_order',yes(p.confirmation_id)), {code})
  run('add_to_cart',{dish_id:'D0001'})
  const next = run('preview_order')
  assert.throws(() => as('profile',{diet:'jain'})('place_order',yes(next.confirmation_id)), {code:'DIET'})
  assert.equal(listOrders(db,'profile').length, 0)
})

test('price changes and temporary closure permanently revoke approval; totals refresh', () => {
  const run = as('catalog')
  run('add_to_cart', {dish_id:'D0001'})
  const p = run('preview_order')
  try {
    db.exec("UPDATE dishes SET data=json_set(data,'$.price',450) WHERE id='D0001'")
    assert.throws(() => run('place_order',yes(p.confirmation_id)), {code:'INVALID_CONFIRMATION'})
    assert.equal(run('view_cart').cart.total, 450)
    const next = run('preview_order')
    db.exec("UPDATE restaurants SET data=json_set(data,'$.is_open',json('false')) WHERE id='R001'")
    assert.throws(() => run('preview_order'), {code:'CLOSED'})
    assert.throws(() => run('place_order',yes(next.confirmation_id)), {code:'INVALID_CONFIRMATION'})
    db.exec("UPDATE restaurants SET data=json_set(data,'$.is_open',json('true')) WHERE id='R001'")
    assert.throws(() => run('place_order',yes(next.confirmation_id)), {code:'INVALID_CONFIRMATION'})
    assert.equal(listOrders(db,'catalog').length, 0)
  } finally {
    db.exec("UPDATE restaurants SET data=json_set(data,'$.is_open',json('true')) WHERE id='R001'")
    db.exec("UPDATE dishes SET data=json_set(data,'$.price',343) WHERE id='D0001'")
  }
})

test('large orders rotate confirmation IDs and reject both first and final replays', () => {
  const run = as('expensive')
  run('add_to_cart', {dish_id:'D0001',quantity:6})
  const p = run('preview_order')
  assert.equal(p.cart.total, 2058)
  assert.equal(p.requires_second_yes, true)
  const second = run('place_order', yes(p.confirmation_id))
  assert.ok(second.needs_second_yes && second.confirmation_id)
  assert.notEqual(second.confirmation_id, p.confirmation_id)
  assert.throws(() => run('place_order', yes(p.confirmation_id)), {code:'INVALID_CONFIRMATION'})
  assert.equal(listOrders(db,'expensive').length, 0)
  assert.equal(run('place_order', yes(second.confirmation_id)).order!.status, 'PLACED')
  assert.throws(() => run('place_order', yes(second.confirmation_id!)), {code:'INVALID_CONFIRMATION'})
  assert.equal(listOrders(db,'expensive').length, 1)
  assert.equal(run('view_cart').cart.items.length, 0)
})

test('tracking is owner-only and cancellation is terminal, before preparation only', () => {
  const run = as('track')
  for (const cancel of [true,false]) {
    run('add_to_cart', {dish_id:'D0001'})
    const {order_id} = run('place_order', yes(run('preview_order').confirmation_id)).order!
    const get = (time:number) => run('track_order',{order_id},time).order
    assert.equal(get(0).status,'PLACED')
    assert.equal(get(30_000).status,'ACCEPTED')
    assert.throws(() => as('other')('track_order',{order_id}), {code:'NOT_FOUND'})
    assert.throws(() => as('other')('cancel_order',{order_id}), {code:'NOT_FOUND'})
    if (cancel) {
      assert.equal(run('cancel_order',{order_id},59_999).order.status,'CANCELLED')
      assert.equal(get(130_000).status,'CANCELLED')
    } else {
      assert.equal(get(60_000).status,'PREPARING')
      assert.equal(get(90_000).status,'OUT_FOR_DELIVERY')
      assert.equal(get(120_000).status,'DELIVERED')
    }
    assert.throws(() => run('cancel_order',{order_id},60_000), {code:'NOT_CANCELLABLE'})
  }
  assert.equal(listOrders(db,'other').length,0)
})

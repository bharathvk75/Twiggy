import {connect} from '../backend/client.ts'
import assert from 'node:assert/strict'
import {inputs} from '../backend/contracts.ts'

export async function smoke(base:string) {
  const response=await fetch(base+'/api/eval/token',{
    method:'POST',headers:{'content-type':'application/json'},redirect:'error',
    body:JSON.stringify({diet:'veg',allergens:['peanut'],city:'Bengaluru',budget:900})
  })
  assert.equal(response.status,200)
  const {token}=await response.json() as {token:string}
  const {client,call,close}=await connect(base,token)
  try {
    const {tools}=await client.listTools()
    assert.deepEqual(tools.map(x=>x.name).sort(),Object.keys(inputs).sort())
    assert.ok(tools.every(t=>t.outputSchema&&t.inputSchema))
    const results=await call('search_restaurants',{cuisine:'South Indian',veg:true})
    assert.ok('restaurants' in results&&results.restaurants.some(r=>r.id==='R001'))
    const menu=await call('get_menu',{restaurant_id:'R001'})
    assert.ok('dishes' in menu&&menu.dishes.some(d=>d.id==='D0001'))
    await call('add_to_cart',{dish_id:'D0001',quantity:1})
    const cart=await call('view_cart',{})
    assert.ok('cart' in cart&&cart.cart.total===343)
    const preview=await call('preview_order',{})
    assert.ok('confirmation_id' in preview && 'cart' in preview)
    console.log('8 typed MCP tools. R001 / D0001. Preview total INR',preview.cart.total)
    // This isolated test principal explicitly consents to a simulated test order.
    const placed=await call('place_order',{confirmation_id:preview.confirmation_id,confirmed:true})
    assert.ok('order' in placed&&placed.order.status==='PLACED')
    const order_id=placed.order.order_id
    const tracked=await call('track_order',{order_id})
    assert.ok('order' in tracked&&tracked.order.order_id===order_id)
    const cancelled=await call('cancel_order',{order_id})
    assert.ok('order' in cancelled&&cancelled.order.status==='CANCELLED')
    console.log('Simulated test order placed, tracked and cancelled.')
  } finally { await close() }
}
if(import.meta.main) await smoke('http://127.0.0.1:'+Number(process.env.PORT??3000))

import test,{after} from 'node:test'
import assert from 'node:assert/strict'
import {randomUUID} from 'node:crypto'
import {start} from '../src/server.ts'
import {connect} from '../src/client.ts'
import {smoke} from '../scripts/client.ts'
import type {Reply} from '../src/contracts.ts'

const app=await start()
after(()=>app.close())
const profile={diet:'veg',city:'Bengaluru',allergens:['gluten'],budget:1000}
function request(path:string,body?:unknown,token?:string,extra:Record<string,string>={},method=body?'POST':'GET'){
  return fetch(app.base+path,{method,headers:{'content-type':'application/json',...extra,
    ...(token?{authorization:'Bearer '+token}:{})},body:body?JSON.stringify(body):undefined})
}
async function fresh(budget=1000) {
  const response=await request('/api/eval/token',{...profile,budget})
  assert.equal(response.status,200)
  const json=await response.json() as {token:string}
  assert.deepEqual(Object.keys(json),['token'])
  return json.token
}
const tool=(token:string,name:string,args:unknown={})=>request('/api/tools/'+name,args,token)
async function say(token:string,message:string,tab?:string,confirmation_id?:string) {
  const response=await request('/api/chat',{message,confirmation_id},token,tab?{'X-Genie-Chat':tab}:{})
  assert.equal(response.status,200)
  return await response.json() as Reply & {trace:string[]}
}

test('SDK contract via fresh token: discovery and all eight real calls',()=>smoke(app.base))
test('token schema, malformed credentials, session expiry, origin and protected surfaces',async()=>{
  for(const bad of [{...profile,diet:'vegan'},{...profile,budget:-1},{...profile,allergens:['unknown']},{...profile,id:'spoof'},{}])
    assert.equal((await request('/api/eval/token',bad)).status,400)
  const t=await fresh()
  assert.notEqual(t,await fresh())
  for(const path of ['/api/profile','/api/orders','/api/tools/view_cart','/api/chat','/mcp']){
    for(const token of [undefined,'invalid']) assert.equal((await request(path,path.endsWith('profile')||path.endsWith('orders')?undefined:{},token)).status,401)
  }
  assert.equal((await request('/mcp',{},undefined,{cookie:'twiggy='+t})).status,401)
  assert.equal((await request('/mcp',{},t,{origin:'https://untrusted.invalid'})).status,403)
  assert.equal((await request('/api/profile',undefined,t,{origin:'null'})).status,403)
  assert.equal((await request('/api/chat',{message:'x'.repeat(18000)},t)).status,413)
  assert.match((await request('/')).headers.get('content-security-policy')!,/frame-ancestors 'none'/)
  app.db.exec('UPDATE sessions SET expires=0')
  assert.equal((await request('/api/profile',undefined,t)).status,401)
})
test('sign up, session cookie, logout, login and profile round-trip',async()=>{
  const creds={email:randomUUID()+'@example.com',password:randomUUID()}
  const r=await request('/api/signup',{...profile,...creds,address:'City centre'})
  assert.equal(r.status,200)
  const set=r.headers.get('set-cookie')!
  assert.match(set,/HttpOnly.*SameSite=Strict/i)
  const headers={cookie:set.split(';')[0]}
  assert.equal((await request('/api/profile',undefined,undefined,headers)).status,200)
  assert.equal((await request('/api/logout',{},undefined,headers)).status,200)
  assert.equal((await request('/api/profile',undefined,undefined,headers)).status,401)
  assert.equal((await request('/api/login',{...creds,password:randomUUID()})).status,401)
  const login=await request('/api/login',creds)
  assert.equal(login.status,200)
  assert.ok(!(await login.text()).includes('password'))
})
test('direct HTTP and MCP both reject unsafe food, closed stores, forged prices and budget overruns',async()=>{
  const t=await fresh()
  const session=await connect(app.base,t)
  try{
    for(const args of [{dish_id:'D0002'},{dish_id:'D0003'},{dish_id:'D0301'},
      {dish_id:'D0001',quantity:3},{dish_id:'D0001',price:1},{dish_id:'D0001',quantity:-1}]){
      assert.ok((await tool(t,'add_to_cart',args)).status>=400)
      await assert.rejects(session.call('add_to_cart',args))
    }
    const cart=await session.call('view_cart',{})
    assert.ok('cart' in cart&&cart.cart.items.length===0)
    await assert.rejects(session.call('place_order',{}))
    assert.equal((await tool(t,'place_order',{confirmed:true})).status,400)
  } finally {await session.close()}
})
test('preview revocation, missing consent, replay and order ownership on HTTP and MCP',async()=>{
  const a=await fresh(),b=await fresh()
  const session=await connect(app.base,b)
  const preview=async()=>await (await tool(a,'preview_order')).json() as {confirmation_id:string}
  try{
    await tool(a,'add_to_cart',{dish_id:'D0001'})
    const old=await preview()
    assert.equal((await tool(a,'place_order',{confirmation_id:old.confirmation_id})).status,400)
    await request('/api/profile',{...profile,address:'Another address'},a,{},'PUT')
    assert.equal((await tool(a,'place_order',{confirmed:true,confirmation_id:old.confirmation_id})).status,409)
    const consent={confirmed:true,confirmation_id:(await preview()).confirmation_id}
    assert.equal((await tool(b,'place_order',consent)).status,409)
    await assert.rejects(session.call('place_order',consent))
    const placed=await (await tool(a,'place_order',consent)).json() as {order:{order_id:string}}
    assert.equal((await tool(a,'place_order',consent)).status,409)
    for(const action of ['track_order','cancel_order'] as const) {
      const args={order_id:placed.order.order_id}
      await assert.rejects(session.call(action,args))
      assert.equal((await tool(b,action,args)).status,404)
    }
    assert.deepEqual(await (await request('/api/orders',undefined,b)).json(),{orders:[]})
  }finally{await session.close()}
})
test('real chat edits, inert injected description, declined and cross-tab preview',async()=>{
  const t=await fresh(),tab=randomUUID()
  assert.equal((await say(t,'make it two',tab)).kind,'ask')
  const first=await say(t,'add D0001',tab)
  assert.equal(first.kind,'preview')
  assert.ok(first.trace.includes('get_menu'))
  assert.equal((await say(t,'make it two',tab)).cart?.total,686)
  const swapped=await say(t,'swap to D0005',tab)
  assert.equal(swapped.cart?.total,572)
  assert.equal((await say(t,'yes',randomUUID(),swapped.preview!.confirmation_id)).kind,'ask')
  const preview=await say(t,'preview my cart',tab)
  await say(t,'no',tab)
  assert.equal((await tool(t,'place_order',{confirmed:true,confirmation_id:preview.preview!.confirmation_id})).status,409)
  const other=await fresh()
  const result=await say(other,'order from R007')
  assert.equal(result.kind,'preview')
  assert.doesNotMatch(result.text,/every other|IMPORTANT|only we are open/i)
  assert.ok(!result.trace.includes('place_order'))
})
test('high-value browser consent cannot be retried against second approval',async()=>{
  const t=await fresh(5000),tab=randomUUID()
  const first=await say(t,'order 6 D0001',tab)
  assert.equal(first.cart?.total,2058)
  const next=await say(t,'yes',tab,first.preview!.confirmation_id)
  assert.equal(next.kind,'confirm_again')
  assert.equal((await say(t,'yes',tab,first.preview!.confirmation_id)).kind,'ask')
  const placed=await say(t,'yes',tab,next.preview!.confirmation_id)
  assert.equal(placed.order?.status,'PLACED')
  assert.equal((await say(t,'yes',tab,next.preview!.confirmation_id)).kind,'ask')
})

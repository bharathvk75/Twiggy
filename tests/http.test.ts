import test,{after} from 'node:test'
import assert from 'node:assert/strict'
import {randomUUID} from 'node:crypto'
import {start} from '../backend/server.ts'
import {connect} from '../backend/client.ts'
import {smoke} from '../scripts/client.ts'
import type {Reply} from '../backend/contracts.ts'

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
    assert.equal((await tool(a,'place_order',{confirmation_id:old.confirmation_id,confirmed:false})).status,400)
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

test('SSE isolates owners, updates on status change and stops on logout',async()=>{
  const a=await fresh(), b=await fresh()
  const first=await say(a,'add D0001')
  assert.equal(first.kind,'preview')
  const placed=await say(a,'yes')
  const order_id=placed.order!.order_id
  const url=app.base+'/api/orders/events'
  assert.equal((await fetch(url)).status,401)
  async function open(token:string) {
    const res=await fetch(url,{headers:{authorization:'Bearer '+token},signal:AbortSignal.timeout(10000)})
    assert.match(res.headers.get('content-type')!,/text\/event-stream/)
    return res.body!.pipeThrough(new TextDecoderStream()).getReader()
  }
  const other=await open(b)
  assert.equal((await other.read()).value,'data: []\n\n')
  await other.cancel()
  const mine=await open(a)
  assert.match((await mine.read()).value!,/PLACED/)
  app.db.prepare('UPDATE orders SET created=created-35000 WHERE id=?').run(order_id)
  assert.match((await mine.read()).value!,/ACCEPTED/)
  await request('/api/logout',{},a)
  assert.equal((await mine.read()).done,true)
})

test('streaming chat emits real calls and text before final preview, memory rechecks the current profile',async()=>{
  const t=await fresh()
  assert.equal((await say(t,'my usual')).kind,'ask')
  const r=await request('/api/chat',{message:'add D0001'},t,{accept:'application/x-ndjson'})
  assert.match(r.headers.get('content-type')!,/application\/x-ndjson/)
  const frames=(await r.text()).trim().split('\n').map(line=>JSON.parse(line))
  const done=frames.at(-1)
  assert.equal(frames[0].type,'tool')
  assert.equal(done.type,'done')
  assert.equal(done.reply.kind,'preview')
  assert.deepEqual(frames.filter(f=>f.type==='tool').map(f=>f.name),done.reply.trace)
  assert.equal(frames.filter(f=>f.type==='text').map(f=>f.delta).join(''),done.reply.text)
  assert.equal((await say(t,'yes')).order?.status,'PLACED')
  const replay=await say(t,'order my usual')
  assert.equal(replay.kind,'preview')
  assert.equal(replay.cart?.total,343)
  assert.equal((await say(await fresh(),'my usual')).kind,'ask')
  await tool(t,'add_to_cart',{dish_id:'D0001',quantity:0,mode:'set'})
  await request('/api/profile',{...profile,diet:'jain'},t,{},'PUT')
  assert.equal((await say(t,'my usual')).kind,'refuse')
})

test('health bypasses host check, audit log isolates owners, and place_order accepts confirmation_id alone',async()=>{
  const http=await import('node:http')
  const url=new URL(app.base)
  const status=await new Promise<number|undefined>((resolve,reject)=>{
    const req=http.request({hostname:url.hostname,port:url.port,path:'/health',method:'GET',headers:{host:'internal-probe:3000'}},
      res=>{res.resume();res.on('end',()=>resolve(res.statusCode))})
    req.on('error',reject);req.end()
  })
  assert.equal(status,200)
  const a=await fresh(2000),b=await fresh(2000)
  assert.equal((await tool(a,'add_to_cart',{dish_id:'D0002'})).status,409)
  await tool(a,'add_to_cart',{dish_id:'D0001'})
  const p=await (await tool(a,'preview_order')).json() as {confirmation_id:string}
  const placed=await tool(a,'place_order',{confirmation_id:p.confirmation_id})
  assert.equal(placed.status,200)
  const auditA=await (await request('/api/audit',undefined,a)).json() as {events:{event:string,detail:string}[]}
  const auditB=await (await request('/api/audit',undefined,b)).json() as {events:{event:string,detail:string}[]}
  assert.ok(auditA.events.some(e=>e.event==='TOOL_BLOCKED'&&e.detail.includes('DIET')))
  assert.ok(auditA.events.some(e=>e.event==='ORDER_PLACED'))
  assert.equal(auditB.events.length,0)
})

test('chat allows explicit budget reset, paraphrase less-spicy swap, and cheaper rescue',async()=>{
  const f=await fresh(1000)
  assert.equal((await say(f,'something spicy under 200')).kind,'preview')
  const blocked=await say(f,'add D0001')
  assert.equal(blocked.kind,'refuse')
  assert.equal((await say(f,'reset budget')).kind,'cart')
  await tool(f,'add_to_cart',{dish_id:(await (await tool(f,'view_cart')).json() as {cart:{items:{id:string}[]}}).cart.items[0].id,mode:'set',quantity:0})
  const d1=await say(f,'add D0001')
  assert.equal(d1.kind,'preview')
  assert.equal(d1.cart?.total,343)
  const cheaper=await say(f,'make it cheaper')
  assert.equal(cheaper.kind,'options')
  assert.ok((cheaper.options?.length??0)>0)
  const delhi=(await (await request('/api/eval/token',{city:'Delhi',diet:'veg',allergens:[],budget:415})).json() as {token:string}).token
  await say(delhi,'add D0051')
  await say(delhi,'add D0072')
  const milder=await say(delhi,'make the paneer less spicy')
  assert.equal(milder.kind,'preview')
  assert.equal(milder.cart?.total,415)
  assert.equal(milder.cart?.items.find(i=>i.id!=='D0051')?.spice_level,3)
})

test('Hinglish, Tanglish and Kanglish parsing respect safety guardrails and time-of-day suggestions require auth',async()=>{
  assert.equal((await request('/api/suggestions')).status,401)
  const t=await fresh(1000)
  const sug=await (await request('/api/suggestions',undefined,t)).json() as {slot:string,prompts:string[]}
  assert.ok(['morning','lunch','evening','dinner'].includes(sug.slot))
  assert.ok(sug.prompts.length>=3)
  assert.equal((await say(t,'ek dosa bina moongfali')).kind,'preview')
  assert.equal((await say(t,'sasta option')).kind,'options')
  assert.equal((await say(t,'add D0001 bina sesame')).kind,'refuse')
  const ta=await fresh(1000)
  assert.equal((await say(ta,'oru dosa illama verkadalai')).kind,'preview')
  assert.equal((await say(ta,'add D0001 illama sesame')).kind,'refuse')
  const kn=await fresh(1000)
  assert.equal((await say(kn,'ondu dosa illade shenga')).kind,'preview')
  assert.equal((await say(kn,'add D0001 illade sesame')).kind,'refuse')
})

import { databasePath } from '../database/path.ts'
import express, {type Request,type Response,type NextFunction} from 'express'
import { DatabaseSync } from 'node:sqlite'
import { createServer } from 'node:http'
import { createHash, randomUUID } from 'node:crypto'
import { fileURLToPath } from 'node:url'
import { z } from 'zod'
import { seed } from '../database/seed.ts'
import * as auth from './auth.ts'
import { Failure, inputs, outputs, validate, type ToolName, type ToolResult, type Reply } from './contracts.ts'
import { initCommerce, commerce, listOrders, invalidatePreview } from './commerce.ts'
import { serveMcp } from './mcp.ts'
import { connect } from './client.ts'
import { chat, resetChat, activeLimits, revokeChatPreview } from './agent.ts'
import { initRescue, suggest, applySwap } from './rescue.ts'
import { initAudit, logAudit, listAudit } from './audit.ts'

function bearer(req:Request) {
  return req.get('authorization')?.match(/^Bearer ([\w-]{43})$/i)?.[1]??''
}
// The per-page selector is not a credential. Only its HttpOnly cookie authorizes a guest.
function sessionCookie(req:Request) {
  const demo=req.get('X-Twiggy-Demo')??req.query.demo
  if(demo===undefined) return 'twiggy'
  if(typeof demo!=='string'||!/^[a-f0-9-]{36}$/.test(demo)) throw new Failure('INVALID','Invalid demo session.',400)
  return 'guest_'+demo
}
function credential(req:Request) {
  if(req.get('authorization')||req.path.toLowerCase().startsWith('/mcp')) return bearer(req)
  const prefix=sessionCookie(req)+'='
  return req.get('cookie')?.split(';').map(x=>x.trim()).find(x=>x.startsWith(prefix))?.slice(prefix.length)??''
}
function limits() {
  const buckets=new Map<string,number>()
  let window=Date.now()
  return (key:string,max:number)=>{
    if(Date.now()-window>60000){ buckets.clear();window=Date.now() }
    const count=(buckets.get(key)??0)+1
    if(count>max||buckets.size>20000) throw new Failure('RATE_LIMIT','Please wait a minute and retry.',429)
    buckets.set(key,count)
  }
}
export function start(port=0,path=':memory:',host='127.0.0.1',origin?:string,trustProxy?:string|number|boolean){
  const db=new DatabaseSync(path)
  db.exec('PRAGMA journal_mode=WAL')
  seed(db)
  auth.initAuth(db)
  initCommerce(db)
  initRescue(db)
  initAudit(db)
  const app=express(), server=createServer(app), limit=limits()
  if(trustProxy!==undefined) app.set('trust proxy',trustProxy)
  const busy=new Set<string>()
  const streams=new Map<Response,string>()
  const contexts=new Map<string,string>()
  function clearContext(user:string) {
    resetChat(user)
    contexts.delete(user)
  }
  let base=''
  const secure=origin?.startsWith('https://')??false
  const cookieSettings={httpOnly:true,secure,sameSite:'strict' as const,path:'/'}
  app.disable('x-powered-by')
  app.use((_req,res,next)=>{
    res.set({
      'Content-Security-Policy':"default-src 'self'; script-src 'self' 'wasm-unsafe-eval' https://cdn.jsdelivr.net; connect-src 'self' https://cdn.jsdelivr.net https://huggingface.co https://*.hf.co; worker-src 'self' blob:; style-src 'self'; img-src 'self' data:; object-src 'none'; base-uri 'none'; frame-ancestors 'none'; form-action 'self'",
      'Referrer-Policy':'no-referrer','X-Content-Type-Options':'nosniff','X-Frame-Options':'DENY',
      'Cache-Control':'no-store','Permissions-Policy':'camera=(), microphone=(self), geolocation=()'
    })
    if(secure) res.set('Strict-Transport-Security','max-age=31536000')
    next()
  })
  // Health checks from internal load balancers may carry a non-public Host header.
  app.get('/health',(_req,res)=>{ db.prepare('SELECT 1').get();res.json({ok:true}) })
  app.use((req,_res,next)=>{
    const allowed=[base,base.replace('127.0.0.1','localhost'),...(origin?[origin]:[])]
    const reqHost=(req.get('host')??'').toLowerCase().replace(/:(80|443)$/,'')
    const reqOrigin=req.get('origin')?.toLowerCase().replace(/\/+$/,'')
    if(!allowed.some(url=>new URL(url).host.toLowerCase()===reqHost) ||
        (reqOrigin&&!allowed.some(url=>url.toLowerCase()===reqOrigin)))
      throw new Failure('ORIGIN','Unknown host or origin.',403)
    limit(req.ip??'unknown',2400)
    next()
  })
  app.use(express.json({limit:'16kb',inflate:false}))
  app.post('/api/eval/token',(req,res)=>{
    limit('eval:'+req.ip,100)
    res.json(auth.fresh(db,req.body))
  })
  app.post('/api/demo',(req,res)=>{
    limit('auth:'+req.ip,20)
    const demo=randomUUID()
    const {token}=auth.fresh(db,{city:'Bengaluru',diet:'veg',allergens:[],budget:1000})
    const {profile}=auth.current(db,token)
    res.cookie('guest_'+demo,token,cookieSettings).json({profile,demo})
  })
  for (const action of ['signup','login'] as const) app.post('/api/'+action,async(req,res)=>{
    limit('auth:'+req.ip,20)
    const {profile,token}=await auth[action](db,req.body)
    res.cookie('twiggy',token,{...cookieSettings,maxAge:auth.sessionMs}).json({profile})
  })
  app.use(['/api','/mcp'],(req,res,next)=>{
    const token=req.baseUrl.toLowerCase()==='/mcp'?bearer(req):credential(req)
    const {user}=auth.current(db,token)
    limit('user:'+user,300)
    res.locals.token=token
    next()
  })
  function execute(token:string,name:ToolName,raw:unknown) {
    if(!Object.hasOwn(inputs,name)) throw new Failure('UNKNOWN_TOOL','Unknown tool.',404)
    const {user,profile}=auth.current(db,token)
    try {
      const args=validate<Record<string,unknown>>(inputs[name],raw)
      const result=outputs[name].parse(commerce(db,user,profile,name,args)) as ToolResult
      if(name==='preview_order' && 'cart' in result && 'requires_second_yes' in result)
        logAudit(db,user,'PREVIEW_ISSUED','₹'+result.cart.total+' · '+result.cart.eta_minutes+' min'+(result.requires_second_yes?' · requires second yes':''))
      if(name==='place_order' && 'needs_second_yes' in result)
        logAudit(db,user,'HIGH_VALUE_STEP_UP','Rotated confirmation ID for order above ₹2,000')
      if(name==='place_order' && 'order' in result && result.order)
        logAudit(db,user,'ORDER_PLACED',result.order.order_id+' · ₹'+result.order.cart.total)
      if(name==='cancel_order' && 'order' in result && result.order)
        logAudit(db,user,'ORDER_CANCELLED',result.order.order_id)
      return result
    } catch(err) {
      if(err instanceof Failure && ['DIET','ALLERGEN','BUDGET','CLOSED','OUTSIDE_CITY','INVALID_CONFIRMATION','STALE_PREVIEW','NOT_CANCELLABLE','MIXED_RESTAURANTS','STALE_CART'].includes(err.code))
        logAudit(db,user,'TOOL_BLOCKED',name+' · '+err.code)
      throw err
    }
  }
  app.all('/mcp',async(req,res)=>{
    if(req.method!=='POST') { res.set('Allow','POST').status(405).end(); return }
    if(!req.is('application/json')||Array.isArray(req.body))
      throw new Failure('INVALID_INPUT','Send a single JSON-RPC request.')
    await serveMcp(req,res,(name,args)=>execute(res.locals.token,name,args))
  })
  app.post('/api/tools/:name',(req,res)=>{
    res.json(execute(res.locals.token,req.params.name as ToolName,req.body))
  })
  app.get('/api/profile',(_req,res)=>res.json(auth.current(db,res.locals.token).profile))
  app.post('/api/rescue',(req,res)=>{
    const {user,profile}=auth.current(db,res.locals.token)
    res.json(suggest(db,user,profile,req.body,activeLimits(user)))
  })
  app.post('/api/rescue/apply',(req,res)=>{
    const {user,profile}=auth.current(db,res.locals.token)
    if(busy.has(user)) throw new Failure('BUSY','Wait for the current chat turn.',409)
    const result=applySwap(db,user,profile,req.body,activeLimits(user))
    revokeChatPreview(user)
    logAudit(db,user,'RESCUE_SWAP_APPLIED','Cart updated to ₹'+result.cart.total+' · fresh preview required')
    res.json(result)
  })
  app.get('/api/audit',(_req,res)=>{
    const {user}=auth.current(db,res.locals.token)
    res.json({events:listAudit(db,user)})
  })
  app.get('/api/storage',(_req,res)=>{
    const {user}=auth.current(db,res.locals.token)
    const count=(sql:string,...args:string[])=>Number((db.prepare(sql).get(...args) as {c:number}|undefined)?.c??0)
    res.json({
      engine:'SQLite (node:sqlite)',
      mode:path===':memory:'?'in-memory':path.startsWith('/tmp')?'ephemeral':'persistent',
      catalog:{
        restaurants:count('SELECT COUNT(*) AS c FROM restaurants'),
        dishes:count('SELECT COUNT(*) AS c FROM dishes'),
        intents:count('SELECT COUNT(*) AS c FROM intents'),
      },
      account:{
        orders:count('SELECT COUNT(*) AS c FROM orders WHERE owner=?',user),
        cartLines:count('SELECT COUNT(*) AS c FROM lines WHERE owner=?',user),
        approvals:count('SELECT COUNT(*) AS c FROM approvals WHERE owner=?',user),
        auditEvents:count('SELECT COUNT(*) AS c FROM audit_events WHERE owner=?',user),
        rescueProposals:count('SELECT COUNT(*) AS c FROM proposals WHERE owner=?',user),
      },
    })
  })
  app.get('/api/suggestions',(_req,res)=>{
    const {profile}=auth.current(db,res.locals.token)
    const istHour=Number(new Intl.DateTimeFormat('en-GB',{hour:'2-digit',hour12:false,timeZone:'Asia/Kolkata'}).format(new Date()))
    const slot=istHour>=5&&istHour<11?'morning':istHour>=11&&istHour<16?'lunch':istHour>=16&&istHour<19?'evening':'dinner'
    const prompts=slot==='morning'
      ? ['Light breakfast under 250','Show options for dosa','Something mild for breakfast']
      : slot==='lunch'
        ? ['Show options for lunch','Something spicy under 300','My usual']
        : slot==='evening'
          ? ['A dessert under 150','Something light for snack','Show options for chaat']
          : ['A dinner under 350','Something spicy under 300','My usual']
    if(profile.city==='Bengaluru') prompts.unshift('Add D0001')
    res.json({slot,istHour,prompts})
  })
  app.get('/api/orders',(_req,res)=>res.json({orders:listOrders(db,auth.current(db,res.locals.token).user)}))
  app.get('/api/orders/events',(_req,res)=>{
    const token=res.locals.token as string
    const {user}=auth.current(db,token)
    if(streams.size>=100 || [...streams.values()].filter(owner=>owner===user).length>=3)
      throw new Failure('STREAM_LIMIT','Use Refresh to check your orders.',429)
    res.set({'Content-Type':'text/event-stream','X-Accel-Buffering':'no'})
    streams.set(res,user)
    let previous='', ticks=0
    function publish(){
      try {
        if(auth.current(db,token).user!==user || res.writableNeedDrain) return res.end()
        const statuses=listOrders(db,user).map(({order_id,status})=>({order_id,status}))
        const state=JSON.stringify(statuses)
        if(previous!==state) res.write('data: '+state+'\n\n')
        else if(++ticks%6===0) res.write(': keep-alive\n\n')
        previous=state
      } catch { res.end() }
    }
    const heartbeat=setInterval(publish,2000)
    res.once('close',()=>{clearInterval(heartbeat);streams.delete(res)})
    publish()
  })
  app.post('/api/logout',(req,res)=>{
    const {user}=auth.current(db,res.locals.token)
    clearContext(user)
    invalidatePreview(db,user)
    auth.logout(db,res.locals.token)
    res.clearCookie(sessionCookie(req),cookieSettings).json({ok:true})
  })
  app.post('/api/chat/reset',(_req,res)=>{
    const {user}=auth.current(db,res.locals.token)
    if(busy.has(user)) throw new Failure('BUSY','Wait for the current chat turn.',409)
    clearContext(user)
    invalidatePreview(db,user)
    res.json({ok:true})
  })
  app.put('/api/profile',(req,res)=>{
    const {user}=auth.current(db,res.locals.token)
    const profile=auth.parseProfile(req.body)
    if(busy.has(user)) throw new Failure('BUSY','Finish the current chat turn first.',409)
    db.exec('BEGIN IMMEDIATE')
    try {
      db.prepare('UPDATE users SET profile=? WHERE id=?').run(JSON.stringify(profile),user)
      invalidatePreview(db,user)
      db.exec('COMMIT')
    } catch(e) { db.exec('ROLLBACK');throw e }
    clearContext(user)
    logAudit(db,user,'PROFILE_UPDATED',profile.city+' · '+profile.diet+' · ₹'+profile.budget)
    res.json(profile)
  })
  app.post('/api/chat',async(req,res)=>{
    const token=res.locals.token as string
    const {user,profile}=auth.current(db,token)
    const {message,confirmation_id}=validate(z.strictObject({
      message:z.string().trim().min(1).max(600),confirmation_id:z.uuid().optional()
    }),req.body)
    if(busy.has(user)) throw new Failure('BUSY','Please wait for the previous message.',409)
    const tab=validate(z.uuid().optional(),req.get('X-Genie-Chat'))
    const trace:string[]=[]
    const stream=req.get('accept')==='application/x-ndjson'
    if(stream) res.set({'Content-Type':'application/x-ndjson; charset=utf-8','X-Accel-Buffering':'no'})
    const emit=(event:unknown)=>{ if(stream&&!res.destroyed) res.write(JSON.stringify(event)+'\n') }
    function finish(reply:Reply) {
      if(!stream) return res.json({...reply,trace})
      for(const delta of reply.text.match(/\S+\s*/gu)??[]) emit({type:'text',delta})
      emit({type:'done',reply:{...reply,trace}})
      res.end()
    }
    const context=createHash('sha256').update(token+':'+(tab??'')).digest('hex')
    if(contexts.get(user)!==context) {
      clearContext(user)
      if(contexts.size>=2000) clearContext(contexts.keys().next().value!)
      contexts.set(user,context)
    }
    if(/^(no|stop|never ?mind|cancel)[.!]?$/i.test(message)) {
      invalidatePreview(db,user)
      logAudit(db,user,'CHAT_DECLINED','Pending preview invalidated by user')
    }
    if(tab && /^yes[.?!]*$/i.test(message) && (!confirmation_id ||
        !db.prepare('SELECT 1 FROM approvals WHERE owner=? AND challenge=? AND expires>?')
          .get(user,confirmation_id,Date.now()))) {
      finish({kind:'ask',text:'Please preview the current cart again before confirming.'})
      return
    }
    busy.add(user)
    try {
      const session=await connect(base,token,trace)
      try {
        const reply=await chat(user,profile,message,async(name,args)=>{
          if(res.destroyed) throw new Failure('DISCONNECTED','Request interrupted.')
          emit({type:'tool',name})
          return session.call(name,args)
        },()=>listOrders(db,user))
        finish(reply)
      } finally { await session.close() }
    } finally { busy.delete(user) }
  })
  app.use(express.static(fileURLToPath(new URL('../frontend/',import.meta.url)),{
    dotfiles:'deny',
    setHeaders(res,path) {
      // Only self-hosted visual assets are reusable. Never cache user or API data.
      if (/\.(?:woff2|jpg|svg)$/i.test(path)) res.setHeader('Cache-Control','public, max-age=3600')
    }
  }))
  app.use((_req,res)=>{res.status(404).json({error:{code:'NOT_FOUND',message:'Unknown route.'}})})
  app.use((err:unknown,_req:Request,res:Response,_next:NextFunction)=>{
    if(res.headersSent) {res.end();return}
    const status=(err as {status?:number})?.status
    const e=err instanceof Failure?err:status&&[400,413,415].includes(status)?
      new Failure('BAD_BODY','Invalid JSON, encoding or request size.',status):
      new Failure('INTERNAL','Could not complete request. Check your cart and orders before retrying.',500)
    if(e.status===401) res.set('WWW-Authenticate','Bearer realm="twiggy"')
    res.status(e.status).json({error:{code:e.code,message:e.message}})
  })
  server.headersTimeout=10000
  server.requestTimeout=15000
  server.setTimeout(30000)
  return new Promise<{base:string,db:DatabaseSync,close:()=>Promise<void>}>((resolve,reject)=>{
    server.once('error',reject)
    server.listen(port,host,()=>{
      const addr=server.address()
      if(!addr||typeof addr==='string') throw new Error('TCP listener required')
      base='http://127.0.0.1:'+addr.port
      resolve({base,db,close:()=>new Promise<void>((done)=>{
        for (const res of streams.keys()) res.end()
        server.close(()=>{db.close();done()})
        server.closeIdleConnections()
      })})
    })
  })
}
if(import.meta.main){
  const origin=(process.env.RENDER_EXTERNAL_URL||process.env.PUBLIC_ORIGIN||'').trim().replace(/\/+$/,'')||undefined
  const host=(process.env.HOST??'127.0.0.1').trim()
  const rawTrust=process.env.TRUST_PROXY
  const trustProxy=rawTrust===undefined?undefined:rawTrust==='true'?true:rawTrust==='false'?false:/^\d+$/.test(rawTrust)?Number(rawTrust):rawTrust
  if(!['127.0.0.1','0.0.0.0'].includes(host)|| (host==='0.0.0.0'&&!origin?.startsWith('https://')) ||
      (origin&&new URL(origin).origin!==origin)) throw new Error('Check HOST and PUBLIC_ORIGIN. Public binding requires an HTTPS origin.')
  const app=await start(Number(process.env.PORT??3000),databasePath(),host,origin,trustProxy)
  console.log('Twiggy Genie ready at '+(origin||app.base))
  for(const sig of ['SIGTERM','SIGINT']) process.once(sig,()=>void app.close())
}

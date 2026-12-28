import {randomUUID,createHash} from 'node:crypto'
import type {DatabaseSync} from 'node:sqlite'
import {z} from 'zod'
import {Failure,validate,type Cart,type Profile,type Dish} from './contracts.ts'
import {menu,quote,editCart} from './commerce.ts'
import {restaurantRow} from '../database/seed.ts'
import {compatible,readLimits,type Limits} from './planner.ts'

const goals=z.strictObject({budget:z.int().min(1).max(100000).optional(),max_eta_minutes:z.int().min(1).max(1440).optional()})
const approval=z.strictObject({proposal_id:z.uuid(),consent:z.literal(true)})
type Line=Cart['items'][number]
type Change={before:Line,after:Line,restaurant:string,total:number,eta_minutes:number}

export function initRescue(db:DatabaseSync) {
  db.exec(`
    CREATE TABLE IF NOT EXISTS proposals(
      id TEXT PRIMARY KEY, owner TEXT NOT NULL REFERENCES users(id),
      goals TEXT NOT NULL, digest TEXT NOT NULL, expires INTEGER NOT NULL
    ) STRICT;
    CREATE INDEX IF NOT EXISTS proposals_by_user ON proposals(owner);
    CREATE TRIGGER IF NOT EXISTS clear_swaps AFTER UPDATE ON carts BEGIN
      DELETE FROM proposals WHERE owner=NEW.owner;
    END;
    CREATE TRIGGER IF NOT EXISTS reset_swaps AFTER UPDATE OF profile ON users BEGIN
      DELETE FROM proposals WHERE owner=NEW.id;
    END;
  `)
}

function plan(db:DatabaseSync,user:string,profile:Profile,targets:z.infer<typeof goals>,previous?:Limits) {
  const {cart}=quote(db,user,profile)
  const limits=readLimits(profile,'',previous)
  limits.budget=Math.min(limits.budget,targets.budget??Infinity)
  if(targets.max_eta_minutes) limits.eta=Math.min(limits.eta??Infinity,targets.max_eta_minutes)
  const reasons=[...cart.issues]
  if(cart.total>limits.budget && limits.budget<profile.budget)
    reasons.push('₹'+cart.total+' is above your ₹'+limits.budget+' target.')
  if(limits.eta && cart.eta_minutes>limits.eta)
    reasons.push('At '+cart.eta_minutes+' min, delivery exceeds your '+limits.eta+' min target.')
  for(const item of cart.items) {
    if(!compatible(item,{...limits,eta:undefined})&&compatible(item,profile))
      reasons.push(item.name+' conflicts with a food restriction from chat.')
  }
  const changes:Change[]=[]
  const digest=(change:Change)=>createHash('sha256').update(JSON.stringify([cart,profile,limits,change])).digest('hex')
  if(!cart.items.length) return {changes,digest,reasons:['Your cart is empty.']}
  const allowed=new Map<string,{dish:Dish,restaurant:string}>()
  const rows=db.prepare("SELECT data FROM restaurants WHERE json_extract(data,'$.city')=?").all(profile.city)
  for(const row of rows) {
    const r=restaurantRow.parse(JSON.parse(String(row.data)))
    if(!r.is_open) continue
    for(const dish of menu(db,r,profile)) {
      if(compatible(dish,limits)) allowed.set(dish.id,{dish,restaurant:r.name})
    }
  }
  // Preserve portion counts and all other lines. Never silently rebuild an entire basket.
  for(const before of cart.items) {
    const keep=cart.items.filter(x=>x.id!==before.id)
    if(keep.some(x=>!allowed.has(x.id))) continue
    const subtotal=cart.total-before.quantity*before.price
    for(const {dish,restaurant} of allowed.values()) {
      if(cart.items.some(x=>x.id===dish.id)||keep.some(x=>x.restaurant_id!==dish.restaurant_id)) continue
      const total=subtotal+before.quantity*dish.price
      if(total>limits.budget) continue
      const eta_minutes=Math.max(dish.eta_minutes,...keep.map(x=>x.eta_minutes))
      if(!reasons.length&&total>=cart.total&&eta_minutes>=cart.eta_minutes) continue
      changes.push({before,after:{...dish,quantity:before.quantity},restaurant,total,eta_minutes})
    }
  }
  const moved=(c:Change)=>Number(c.before.restaurant_id!==c.after.restaurant_id)
  changes.sort((a,b)=>moved(a)-moved(b)||a.total-b.total||a.eta_minutes-b.eta_minutes||a.after.id.localeCompare(b.after.id))
  return {changes:changes.slice(0,3),reasons,digest}
}

function transaction<T>(db:DatabaseSync,fn:()=>T) {
  db.exec('BEGIN IMMEDIATE')
  try {const result=fn();db.exec('COMMIT');return result}
  catch(e){db.exec('ROLLBACK');throw e}
}

export function suggest(db:DatabaseSync,user:string,profile:Profile,body:unknown,previous?:Limits){
  const targets=validate(goals,body)
  return transaction(db,()=>{
    const {changes,reasons,digest}=plan(db,user,profile,targets,previous)
    db.prepare('DELETE FROM proposals WHERE owner=? OR expires<=?').run(user,Date.now())
    const insert=db.prepare('INSERT INTO proposals VALUES(?,?,?,?,?)')
    const suggestions=changes.map(change=>{
      const proposal_id=randomUUID()
      insert.run(proposal_id,user,JSON.stringify(targets),digest(change),Date.now()+300000)
      return {...change,proposal_id}
    })
    const message=suggestions.length?'Review a swap below. Quantities stay the same.':
      'No safe single swap meets these limits and improves this cart. No changes made.'
    return {suggestions,reasons,message}
  })
}

export function applySwap(db:DatabaseSync,user:string,profile:Profile,body:unknown,previous?:Limits){
  const {proposal_id}=validate(approval,body)
  const stale=new Failure('STALE_SWAP','Swap unavailable or changed. Find swaps again.',409)
  return transaction(db,()=>{
    const row=db.prepare('SELECT * FROM proposals WHERE id=? AND owner=? AND expires>?').get(proposal_id,user,Date.now())
    if(!row) throw stale
    const {changes,digest}=plan(db,user,profile,validate(goals,JSON.parse(String(row.goals))),previous)
    const proposal=changes.find(c=>digest(c)===row.digest)
    if(!proposal) throw stale
    const {before,after,total,eta_minutes}=proposal
    const {cart}=editCart(db,user,profile,{mode:'swap',replace_dish_id:before.id,dish_id:after.id,quantity:after.quantity})
    if(cart.total!==total||cart.eta_minutes!==eta_minutes||cart.issues.length) throw stale
    return {cart}
  })
}

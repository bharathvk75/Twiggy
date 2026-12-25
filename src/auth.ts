import { randomUUID, randomBytes, createHash, scrypt, timingSafeEqual } from 'node:crypto'
import type { DatabaseSync } from 'node:sqlite'
import { z } from 'zod'
import { centres, Failure, profileFields, validate, type Profile } from './contracts.ts'

export function initAuth(db:DatabaseSync) {
  db.exec(`
    CREATE TABLE IF NOT EXISTS users (
      id TEXT PRIMARY KEY, email TEXT UNIQUE, salt TEXT, verifier BLOB,
      profile TEXT NOT NULL CHECK(json_valid(profile))
    ) STRICT;
    CREATE TABLE IF NOT EXISTS sessions (
      digest TEXT PRIMARY KEY, owner TEXT NOT NULL REFERENCES users(id), expires INTEGER NOT NULL
    ) STRICT;
    CREATE INDEX IF NOT EXISTS session_expiry ON sessions(expires);
  `)
}
const credentials = {
  email:z.email().max(254).toLowerCase(),
  password:z.string().min(10).max(128)
}
const profileSchema = z.strictObject(profileFields)
const {diet,allergens,city,budget} = profileFields
const evalSchema = z.strictObject({diet,allergens,city,budget})
function complete(p:z.infer<typeof profileSchema>):Profile {
  const [lat,lng]=centres[p.city]
  if ((p.lat==null)!==(p.lng==null) || Math.abs((p.lat??lat)-lat)>1 || Math.abs((p.lng??lng)-lng)>1)
    throw new Failure('COORDINATES','Provide both coordinates within one degree of the selected city.')
  return {...p, allergens:[...new Set(p.allergens)].sort(), address:p.address??p.city+' centre',
    lat:p.lat??lat,lng:p.lng??lng}
}
export const parseProfile=(body:unknown)=>complete(validate(profileSchema,body))
export const sessionMs=24*60*60*1000
const digest=(token:string)=>createHash('sha256').update(token).digest('hex')
let hashing=0
async function derive(password:string,salt:string) {
  if (hashing>=3) throw new Failure('BUSY','Please try signing in again shortly.',429)
  hashing++
  try {
    return await new Promise<Buffer>((resolve,reject)=>scrypt(password,salt,64,
      {N:32768,r:8,p:3,maxmem:64*1024*1024},(err,key)=>err?reject(err):resolve(key)))
  } finally { hashing-- }
}
function issue(db:DatabaseSync,id:string) {
  const token=randomBytes(32).toString('base64url')
  db.prepare('DELETE FROM sessions WHERE expires<=?').run(Date.now())
  db.prepare('INSERT INTO sessions VALUES (?,?,?)').run(digest(token),id,Date.now()+sessionMs)
  return token
}
export function fresh(db:DatabaseSync,body:unknown) {
  const profile=complete(validate(evalSchema,body))
  const id=randomUUID()
  db.prepare('INSERT INTO users(id,profile) VALUES (?,?)').run(id,JSON.stringify(profile))
  return {token:issue(db,id)}
}
export async function signup(db:DatabaseSync,body:unknown) {
  const {email,password,...rest}=validate(z.strictObject({...credentials,...profileFields}),body)
  const profile=complete(rest)
  const id=randomUUID(), salt=randomBytes(16).toString('hex')
  const key=await derive(password,salt)
  const result=db.prepare('INSERT INTO users VALUES (?,?,?,?,?) ON CONFLICT(email) DO NOTHING')
    .run(id,email,salt,key,JSON.stringify(profile))
  if (!result.changes) throw new Failure('SIGNUP_FAILED','Cannot create account with these details.',409)
  return {profile,token:issue(db,id)}
}
export async function login(db:DatabaseSync,body:unknown) {
  const {email,password}=validate(z.strictObject(credentials),body)
  const row=db.prepare('SELECT * FROM users WHERE email=?').get(email)
  const key=await derive(password,row?.salt as string??randomBytes(16).toString('hex'))
  if (!row || !timingSafeEqual(row.verifier as Uint8Array,key))
    throw new Failure('LOGIN_FAILED','Check your email and password.',401)
  return {profile:JSON.parse(String(row.profile)) as Profile,token:issue(db,String(row.id))}
}
export function current(db:DatabaseSync,token:string) {
  const row=/^[\w-]{43}$/.test(token) && db.prepare(
    'SELECT id,profile FROM sessions JOIN users ON users.id=sessions.owner WHERE digest=? AND expires>?'
  ).get(digest(token),Date.now())
  if (!row) throw new Failure('UNAUTHORIZED','Sign in or supply a valid bearer token.',401)
  return {user:String(row.id),profile:JSON.parse(String(row.profile)) as Profile}
}
export function logout(db:DatabaseSync,token:string) {
  db.prepare('DELETE FROM sessions WHERE digest=?').run(digest(token))
}

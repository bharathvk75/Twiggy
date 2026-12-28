import {test} from 'node:test'
import assert from 'node:assert/strict'
import {splitBill, guestMatch, shortlist} from '../frontend/feast.js'

test('split conserves every rupee and assigns at most one rupee of difference',()=>{
  for (let size=2;size<=10;size++) for (const total of [1,10,101,343,686,1999,2001,99999,100000]) {
    const rows = splitBill(total,size)
    assert.equal(rows.reduce((s,[n])=>s+n,0),size)
    assert.equal(rows.reduce((s,[n,amount])=>s+n*amount,0),total)
    assert.ok(rows.every(([n,amount])=>n>0 && Number.isInteger(amount) && Math.abs(amount-total/size)<1))
  }
})
test('guest filters reject allergen conflicts and incompatible diets',()=>{
  const dish={veg_type:'veg',allergens:['tree_nut'],jain_friendly:false}
  assert.equal(guestMatch(dish,'veg',['tree_nut']),false)
  assert.equal(guestMatch(dish,'jain',[]),false)
  assert.equal(guestMatch({...dish,jain_friendly:true},'jain',[]),true)
  assert.equal(guestMatch({...dish,veg_type:'egg'},'veg',[]),false)
  assert.equal(guestMatch({...dish,veg_type:'egg'},'eggetarian',[]),true)
  assert.equal(guestMatch({...dish,veg_type:'nonveg'},'eggetarian',[]),false)
})
test('picks identify actual winners and merge ties without advertising a runner-up as fastest',()=>{
  const a = {dish:{id:'a',price:90,eta_minutes:20,rating:4}}
  const b = {dish:{id:'b',price:190,eta_minutes:30,rating:5}}
  const c = {dish:{id:'c',price:290,eta_minutes:40,rating:3}}
  const items = [c,a,b]
  const picks = shortlist(items)
  assert.deepEqual(picks.map(x=>x.dish.id),['a','b'])
  assert.equal(picks[0].label,'Lowest cost · Fastest')
  assert.equal(picks[1].label,'Top rated')
  assert.equal(items[0],c)
  assert.deepEqual(shortlist([]),[])
})

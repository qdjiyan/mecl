'use strict'
const assert=require('node:assert/strict'),E=require('./seg44'),O=require('./overlay39')
const {market,prior,opt}=require('./start-check.cjs')
const cases=require('../validation/answers.json')
const fs=require('node:fs'),zlib=require('node:zlib')
const ink=zlib.gunzipSync(fs.readFileSync(__dirname+'/../validation/drawings.jsonl.gz')).toString().trim().split('\n').map(s=>JSON.parse(s)).filter(d=>d.layer==='16384_C09C8')
let n=0
for(const c of cases){
 const a=(c.extra?prior(c.code).added:[]).concat(market.initial(c.code).rows)
 const D=i=>a[i]?.time
 function check(day,yes){
   const b=a.filter(r=>r.time<=day),x=E.study(b,{...opt,earlyRail:'wide'})
   const l=x.segments.find(s=>D(s.from.i)===c.start&&D(s.to.i)===c.end)
   assert.equal(!!l,yes,c.id+' '+day)
   n++
   return {l,x}
 }
 const prev=a.filter(t=>t.time<c.day).at(-1).time
 if(c.before!==undefined)check(prev,c.before)
 const {l,x}=check(c.day,c.solid)
 if(c.dashed){
  const y=O(E,x)
  assert(y.edges.some(s=>D(s.p.i)===c.start&&D(s.q.i)===c.end&&!s.solid&&!s.virtual&&s.reason===c.dashed),c.id)
  assert(y.zones.some(t=>D(t.k)===c.zone[0]&&t.bottom===c.zone[1]&&t.top===c.zone[2]),c.id)
 }
 if(c.solid){
  const z=l.to.z
  assert.equal(D(l.to.t),c.day,c.id)
  if(c.zone)assert.deepEqual([D(z.k),z.bottom,z.top,z.visible],c.zone,c.id)
  if(c.reverse)assert.equal(D(z.reverseMAAt),c.reverse,c.id)
  if(c.five){
   assert.deepEqual([z.five.lo,z.five.hi,z.line,D(z.black),D(z.ready),...z.five.hits.map(D)],c.five)
   const bar=a[z.k]
   assert(bar.l<=z.five.hi&&bar.h>=z.five.lo&&z.line<z.five.lo)
  }
 }
 if(c.removed){
  check(a.filter(t=>t.time<c.removed).at(-1).time,true)
  check(c.removed,false)
 }
 if(c.hand)assert(ink.some(d=>d.code===c.code&&d.objects.some(o=>o.show&&o.style==='0'&&o.tool==='线段'&&o.points[0].date===c.start&&o.points[1]?.date===c.end)),c.id+' 手绘变化')
 console.log(c.id,c.name,c.day,'OK')
}
console.log(cases.length,'cases',n,'date checks OK')

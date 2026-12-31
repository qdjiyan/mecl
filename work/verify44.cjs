const {market,cents,prior,opt}=require('./start-check.cjs')
const assert=require('node:assert/strict'),E=require('./seg44'),O=require('./overlay39')
const B=require("./seg39")
let n=0
function calc(k,day,extra=false,engine=E){
 const r=market.initial(k).rows,a=cents((extra?prior(k,r).added:[]).concat(r)).filter(p=>p.time<=day)
 const x=engine.study(a,engine===E?{...opt,earlyRail:'wide'}:opt),b=JSON.stringify(x),y=O(engine,x,engine===E)
 assert.equal(b,JSON.stringify(x))
 const date=i=>a[i]?.time
 return {x,y,solid:(u,v)=>x.segments.find(s=>date(s.from.i)===u&&date(s.to.i)===v),edge:(u,v)=>y.edges.find(s=>date(s.p.i)===u&&date(s.q.i)===v),zone:(k,lo,hi)=>y.zones.find(z=>date(z.k)===k&&z.bottom===lo&&z.top===hi)}
}
const ym=t=>calc('300993',t,true),as=t=>calc('300380',t),nb=t=>calc('002142',t)
assert(!ym('2024-09-20').edge('2024-09-04','2024-09-18'))
let m=ym('2024-09-23')
assert.equal(m.edge('2024-08-28','2024-09-04').reason,'中枢时间未通过')
assert.equal(m.edge('2024-09-04','2024-09-18').reason,'中枢时间未通过')
assert(m.zone('2024-09-04',7.95,8.08).ready>m.edge('2024-08-28','2024-09-04').q.i)
assert(m.zone('2024-09-12',7.91,7.99))
assert(ym('2024-11-14').solid('2024-08-28','2024-11-12'))
assert.equal(ym('2025-04-10').edge('2025-03-27','2025-04-09').reason,'未见完整中枢')
assert(!as('2024-07-15').zone('2024-07-11',15.46,15.68))
assert(as('2024-07-16').zone('2024-07-11',15.46,15.68).visible)
assert(!as('2024-07-19').solid('2024-07-01','2024-07-18'))
let s=as('2024-07-22').solid('2024-07-01','2024-07-18')
assert(s&&s.to.right.length===2)
// Historical v38 comparison omitted.
let z=calc('300333','2025-08-29')
assert(z.zone('2025-08-14',14.54,14.88).visible)
assert(z.solid('2025-08-04','2025-08-27'))
assert(nb('2025-11-17').solid('2025-09-09','2025-10-09'))
assert(nb('2025-11-17').solid('2025-10-09','2025-11-14'))
assert(!nb('2025-11-14').solid('2025-10-09','2025-11-14'))
for(const k of ['300993','300380','300333','002142','300943','301019','603119','002455']){
 const r=cents(market.initial(k).rows),opts={...opt,earlyRail:'wide'},x=E.study(r,opts)
 for(let t=34;t<r.length;t++){
  const p=E.study(r.slice(0,t+1),opts),y=O(E,p)
  const canonical=q=>q.map(s=>[s.type,s.t,s.i,s.d,s.pivot,s.z?.top,s.z?.bottom])
  assert.deepEqual(canonical(p.log),canonical(x.log.filter(j=>j.t<=t)),k+' '+r[t].time)
  assert.deepEqual(p.gaps,x.gaps.filter(j=>j.t<=t))
  assert(y.zones.every(b=>b.ready<=t&&b.src.every(j=>j<=t)))
  assert(y.turns.every(b=>b.t<=t&&b.i<b.t))
  n++
 }
}
console.log(n,'prefixes OK')



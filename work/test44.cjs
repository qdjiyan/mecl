const assert=require('node:assert/strict'),E=require('./seg44'),B=require('./seg39'),Body=require('./body43.cjs'),{market,cents,opt,prior}=require('./start-check.cjs')
const A=require('./examples44.json'),settings={...opt,earlyRail:'wide'}
for(const k of ['000069','000751','000403','000031']){
 const w=A.find(q=>q.k===k&&q.wick===(['000069','000403'].includes(k)?'上影':'下影')&&!q.old&&q.hi>q.lo&&q.hits.includes(q.q.time)&&q.touch===['000069','000751'].includes(k))
 const a=cents(market.initial(k).rows),x=E.study(a,settings),z=x.segments.find(s=>a[s.from.i].time===w.from&&a[s.to.i].time===w.end).to.z
 const idx=t=>a.findIndex(r=>r.time===t),n=idx(w.first),k1=z.k
 function test(e,p){

  const d=E.project(x.a,1)[z.k].a===z.line?1:-1
  const b=a.slice();b[k1]={...b[k1],...p}
  const P=e.project(e.prepare(b),d),trace={}
  e.measure(P,d,n,z.k0,k1,z.ready,true,trace,n)
  assert(trace.pairs,k)
  return trace.pairs.some(j=>j.first===n)
 }
 const top=w.wick==='上影'
 assert(test(E,{})); assert(!test(B,{}));assert(!test(Body,{}))
 assert(test(E,top?{h:w.lo}:{l:w.hi}))
 assert(!test(E,top?{h:+(w.lo-.01).toFixed(2)}:{l:+(w.hi+.01).toFixed(2)}))
 console.log(k,w.wick,'touch / 0.01 outside OK')
}
for(const t of require('./candles42.json')){
 const raw=market.initial(t.k).rows,rows=cents((prior(t.k,raw)?.added||[]).concat(raw))
 for(const through of [false,true]){
 const b=rows.filter(r=>through?r.time<=t.turn:r.time<t.turn),x=E.study(b,settings)
 assert.equal(x.segments.some(s=>b[s.from.i].time===t.start&&b[s.to.i].time===t.end),through)
 }
}
console.log('4 drawings OK')


const E=require('./seg44'),O=require('./overlay39'),{settings}=require('./outside.cjs'),{market,cents,prior}=require('./start-check.cjs'),fs=require('fs')
const res=[]
for(let q of require('./layers40.json').cases){
const split=q.split2.chain.length>1
if(!split&&q.init.nearOK)continue
let k=q.k,rows=market.initial(k).rows,a=cents((prior(k,rows)?.added||[]).concat(rows)),D=i=>a[i]?.time,from=q.start,near=q.init.near.filter(v=>!v.invalid),n=near[0]?.start,turn=q.init.turn
let study=d=>E.study(a.filter(t=>t.time<=d),settings),x=study('2026-12-11'),y=study(turn),z=study(q.gap),g=x.gaps[0],p=study(D(a.findIndex(v=>v.time===q.gap)-1))
const info=l=>({p:D(l.from.i),q:D(l.to.i),t:D(l.to.t),k:D(l.to.z.k),ready:D(l.to.z.ready),side:l.to.d,price:l.to.price,lo:l.to.z.bottom,hi:l.to.z.top,method:l.to.z.method,kind:l.to.kind})
let tail=x=>x.segments.filter(l=>D(l.to.i)>=from).map(info),e=y.segments.find(l=>D(l.from.i)===n&&D(l.to.i)===q.first),r=O(E,y).edges.filter(l=>D(l.p.i)===n).map(l=>[D(l.q.i),l.reason]),T=x=>tail(x).slice(-4).map(l=>l.q).join(' ')
let check=q.checks.filter(l=>near.some(v=>v.start===l.date))
console.log(k,q.name,split?'拆分':n,turn,!!e,r,'缺',D(g?.t),D(g?.anchor?.i),'转折日',T(y),'失效日',T(z),'末',T(x))
console.log('变化',tail(x).filter(l=>l.q>=q.first&&l.p<=q.gap).map(l=>[l.p,l.q,l.t,l.k,l.ready,l.method]),'越界',check.map(v=>[v.original,v.at]))
res.push({k,name:q.name,split,from,side:q.old[0].side,near,check,turn,first:q.first,firstT:q.firstT,firstPrice:q.init.price,end:q.end,endT:q.endT,gap:q.gap,old:q.old,chain:q.split2.chain,failed:q.failedLine,nowGap:D(g?.t),anchor:D(g?.anchor?.i),e:e?info(e):null,r,at:tail(y),before:tail(p),breach:tail(z),final:tail(x)})
}

const assert=require('node:assert/strict')
fs.mkdirSync(__dirname+'/../results',{recursive:true})
fs.writeFileSync(__dirname+'/../results/review17.json',JSON.stringify(res))
assert.deepEqual(JSON.parse(JSON.stringify(res)),require('./review17.json'))
console.log('17 cases match the original replay')

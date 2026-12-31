const fs=require('fs'),zlib=require('node:zlib'),assert=require('node:assert/strict'),path=require('path')
const {market,cents,prior,opt}=require('./start-check.cjs'),E=require('./seg44'),O=require('./overlay39'),S={survey:{rows:Object.entries(require('./quotes44.json')).map(([k,[name]])=>({k,name}))}}
const prev=require('./seg39'),settings={...opt,earlyRail:'wide'},examples=[]
const dir=path.resolve(__dirname,'../results');fs.mkdirSync(dir,{recursive:true});const file=path.join(dir,'compare.csv')
let summary={stocks:0,base:0,lines:0,gap39:0,gap44:0,removed:0,added:0,diff:0,points:0,dashed:0,pending:0,zones:0,independent:0,rev:0,more:0,changedGap:0,virtual:0,extraBox:0,archive:0,extraStocks:0},pack={},list=[['股票代码','名称','样本起日','截止日','39版实线','44版实线','路径有变化','39版首次断层','44版首次断层','局部与实线顶底','未通过的虚线','待合检','中枢总数','未被实线采用的中枢','确认K当日反向的中枢','补充历史根数','断层后试画','补显中枢','其中断层前留档']]
const sig=x=>x.points.map(p=>[p.d,p.i,p.t,p.pivot].join('/')).join('|')
for(const {k,name} of S.survey.rows){
 const raw=market.initial(k).rows,a=cents(raw),h=prior(k,raw),b=prev.study(a,settings),x=E.study(a,{...opt,earlyRail:'wide'}),before=sig(x),y=O(E,x),D=i=>a[i]?.time||''
 assert.equal(before,sig(x))
 for(const {p,q,solid,virtual} of y.edges){
   assert(p.i<q.i&&q.i<q.t&&(virtual||p.t<=q.i)&&p.d===-q.d,k+' 顺序')
   assert.equal(solid,x.segments.some(s=>s.from.i===p.i&&s.to.i===q.i))
 }
 for(const z of y.zones){
   assert(z.top>z.bottom&&z.ready<a.length&&z.black>z.k&&z.black<=z.ready&&z.start<=z.ready,k+' 中枢')
   if(z.visible)assert(z.reverseMAAt>=z.k&&z.reverseMAAt<=(z.positive??z.ready),k+' 反向')
 }
 for(let {from,to} of x.segments){
   const z=to.z,F=z?.five
   if(!F||!z.method.startsWith('5K'))continue
   let q=a[z.k],min=Math.min(q.o,q.c),max=Math.max(q.o,q.c)
   if(F.hi>=min&&F.lo<=max)continue
   assert(q.h>=F.lo&&q.l<=F.hi)
   const touch=q.h===F.lo||q.l===F.hi,old=b.segments.some(t=>t.from.i===from.i&&t.to.i===to.i)
   examples.push({k,name,from:D(from.i),end:D(to.i),day:D(to.t),q,lo:F.lo,hi:F.hi,first:D(F.first),broken:D(F.broken),hits:F.hits.map(D),line:z.line,black:D(z.black),touch,old,wick:q.h<F.lo||q.l>F.hi?'无':max<F.lo?'上影':'下影'})
 }
 const virtual=y.virtual.length,extraBox=y.zones.filter(z=>!z.sources.includes('局部')&&!z.solid).length,archive=y.zones.filter(z=>z.sources.includes('断层前留档')&&!z.sources.includes('局部')&&!z.solid).length
 const pending=y.edges.filter(s=>s.reason==='局部条件待合检').length,fail=y.edges.filter(s=>!s.solid).length-pending-virtual,un=y.zones.filter(z=>!z.solid).length,rev=y.zones.filter(z=>z.reverseMAAt===z.k).length
 const old=D(b.gaps[0]?.t),now=D(x.gaps[0]?.t),changed=sig(b)!==before
 for(const [key,val] of Object.entries({stocks:1,virtual,extraBox,archive,extraStocks:extraBox>0,base:b.segments.length,lines:x.segments.length,gap39:!!old,gap44:!!now,removed:!!old&&!now,added:!old&&!!now,diff:changed,points:y.points.length,dashed:fail,pending,zones:y.zones.length,independent:un,rev,more:!!h,changedGap:!!old&&!!now&&old!==now}))summary[key]+=+val
 list.push([k,name,D(0),D(a.length-1),b.segments.length,x.segments.length,changed?'是':'否',old,now,y.points.length,fail,pending,y.zones.length,un,rev,h?.added.length||0,virtual,extraBox,archive])

}
console.log(summary,examples.length)
fs.writeFileSync(dir+'/examples44.json',JSON.stringify(examples))
fs.writeFileSync(dir+'/stat44.json',JSON.stringify(summary))
fs.writeFileSync(file,'\ufeff'+list.map(row=>row.map(v=>'"'+String(v).replaceAll('"','""')+'"').join(',')).join('\r\n'))
assert.deepEqual(summary,require('./stat44.json'))

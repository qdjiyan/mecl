'use strict'
// A separate drawing pass. Never mutate the study, its gates, or its event log.
function overlay39(E,x,early=true){
 const a=x.a,N=a.length,V={1:E.project(a,1),'-1':E.project(a,-1)}
 const turns=[],changes=[],zones=[],edges=[],ink=new Set(x.segments.map(s=>s.from.i+'/'+s.to.i))
 const uid=p=>p.i+'/'+p.d
 const live=new Map(x.points.map(p=>[uid(p),p]))
 const hist=new Set(x.log.filter(e=>e.z).map(e=>e.i+'/'+e.d))
 const shapes=(v,i)=>E.extreme(v,i)&&E.edge(v,i)
 const searches={}
 // Reset the opposite search at a new local turn. A crossover and
 // an opposite turn may occur on the same bar. Test both projections.
 function begin(d,start,t){
   const v=V[d]
   let cross=-1,peak=-1
   for(let i=start;i<=t;i++){
    if(cross<0&&v[i].cross)cross=i
    if(cross>=0&&(peak<0||v[i].m>v[peak].m))peak=i
   }
   return {start,cross,peak,checked:-1}
 }
 for(const d of [-1,1])searches[d]=begin(d,34,33)
 for(let t=34;t<N;t++){
   const p=turns.at(-1)
   for(const d of p?[-p.d,p.d]:[1,-1]){
    const v=V[d],h=searches[d],same=p?.d===d
    if(h.cross<0&&v[t].cross)h.cross=t
    if(h.cross<0)continue
    const jump=E.turn(v,t)==='双跳空'
    if(h.peak<0||v[t].m>v[h.peak].m)h.peak=t
    if(t<=h.cross||(!jump&&h.peak===t)||!E.turn(v,t)||(!jump&&h.checked===h.peak))continue
    if(same&&(h.peak<=p.t||v[h.peak].m<=v[p.pivot].m))continue
    let j=t-1
    for(;j>=h.cross;j--)if(shapes(v,j))break
    if(j<h.cross||p&&j<p.i||p&&!same&&(j===p.i||d*(d*v[j].u-p.price)<=0))continue
    if(!same&&p&&j<p.t)continue
    h.checked=h.peak
    const q={d,i:j,t,price:d*v[j].u,pivot:h.peak,cross:h.cross,kind:E.turn(v,t)}
    if(same)changes.push({old:turns.pop(),at:t})
    turns.push(q)
    searches[-d]=begin(-d,j+1,t)
    break
   }
 }
 const zoneAt=(z,end)=>{
   const {revision:r,...b}=z
   if(r&&r.at<=end){b.rail=r.rail;b.top=Math.max(b.line,b.rail);b.bottom=Math.min(b.line,b.rail);b.src=[b.src[0],r.idx]}
   return b
 }
 function localReason(p,q,Z){
   const d=q.d,v=V[d],back=V[-d]
   const outside=(u,i,r)=>u[i].l>=r&&(u[i-1].l>=r||u[i+1].l>=r)
   if(q.cross<=p.i||q.cross>q.i)return '换侧时序未通过'
   let state=0
   for(const z of Z){
     if(z.until!=null&&z.until<=q.t)continue
     if(z.formed>q.i||z.black>=q.i||(z.positive??z.ready)>q.i)continue
     state=Math.max(state,1)
     if(!(d*p.price<d*z.line&&d*q.price>d*z.line))continue
     if(d*q.price<=d*z.rail&&(z.ready>q.i||z.src.some(j=>j>q.i)))continue
     state=Math.max(state,2)
     if(!outside(back,p.i,-d*z.line)&&!outside(v,q.i,d*z.rail))continue
     state=3
   }
   if(state===3)return '局部条件待合检'
   return [Z.length?'中枢时间未通过':'未见完整中枢','分侧或取轨未通过','两端均缺独立两 K'][state]
 }
 // Zone evidence is independent of acceptance of the leg and can exist on an open leg.
 for(let i=0;i<turns.length;i++){
   const p=turns[i],q=turns[i+1],end=q?.t??N-1,d=-p.d,v=V[d]
   const Z=E.zones(v,d,p.t,end,early).map(z=>({...zoneAt(z,end),from:p.t,d}))
   zones.push(...Z)
   if(!q)continue
   const solid=ink.has(p.i+'/'+q.i)
   const reason=solid?'已成段':localReason(p,q,Z)
   edges.push({p,q,solid,reason,prior:!solid&&hist.has(uid(q)),zones:Z})
 }
 const byPoint=new Map(turns.map(p=>[uid(p),p]))
 for(const p of x.points)if(p.z&&!byPoint.has(uid(p)))byPoint.set(uid(p),p)
 const virtual=[]
 const existing=new Map(edges.map(e=>[e.p.i+'/'+e.q.i,e]))
 for(const {from:p,to:q} of x.virtualSegments){
   if(!q.z||!x.gaps.length||p.i<=x.gaps[0].t)continue
   for(const v of [p,q])if(!byPoint.has(uid(v)))byPoint.set(uid(v),v)
   const id=p.i+'/'+q.i
   const e={p,q,solid:false,reason:'断层后试画',virtual:true,zones:[q.z]}
   if(existing.has(id))Object.assign(existing.get(id),e)
   else edges.push(e)
   virtual.push(e)
 }
 const points=[...byPoint.values()].sort((p,q)=>p.i-q.i).map(p=>({...p,confirmed:!!live.get(uid(p))?.z}))
 const zoneMap=new Map()
 function record(z,d,from,source,extra={}){
   const id=[d,z.k,z.top,z.bottom].join('/')
   const old=zoneMap.get(id)
   zoneMap.set(id,{...z,d,from,source,...extra,sources:[...new Set([...(old?.sources||[]),source])]})
 }
 for(const z of zones)record(z,z.d,z.from,'局部')
 for(const {p,q} of virtual)record(q.z,q.d,p.t,'断层后')
 // The local turning point can precede a completed centre on the still open
 // outer leg. Keep its evidence separate from the original edge decision.
 function pending(w,source,at){
   if(!w)return
   for(const z of w.z)if(z.ready<=at)record(z,w.d,w.from,source,{asOf:at})
 }
 pending(x.waiting,x.gaps.length?'断层后观察':'跟踪中',N-1)
 for(const gap of x.gaps){
   const before=E.study(a.slice(0,gap.t),{structure38:true,outsideReview:true,guardBeforeCross:true,...(early?{earlyRail:'wide'}:{})})
   if(before.allPoints.at(-1)?.i===gap.failed)pending(before.waiting,'断层前留档',gap.t-1)
 }
 for(const {from,to} of x.segments)if(to.z){
   const z=to.z
   record(z,to.d,from.t,'已成段',{solid:true})
 }
 return {points,turns,changes,edges,virtual,zones:[...zoneMap.values()]}
}
if(typeof module!=='undefined')module.exports=overlay39

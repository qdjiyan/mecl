// Indexes always refer to the untrimmed input prefix. No ticker, price or date anchors.
const LineEngine = (()=>{
 const EPS=1e-8, gt=(a,b)=>a-b>EPS, ge=(a,b)=>a-b>=-EPS;
 const between=(a,b,f)=>{for(let i=a;i<=b;i++)if(f(i))return i;return -1};
 function prepare(rows,options={}){
   // Sum original closes as exact decimals. Round once per complete MA window,
   // before any crossing, pivot, turn, or zone comparison. Never round OHLC.
   const a=[],prefix=[0n]
   const parts=rows.map(({c})=>{
     if(!Number.isFinite(c)||c<=0)throw Error('收盘价不合格')
     const [v,e='0']=String(c).split('e'),[whole,frac='']=v.split('.')
     return [BigInt(whole+frac),frac.length-Number(e)]
   })
   const scale=parts.reduce((n,p)=>Math.max(n,p[1]),2)
   const unit=10n**BigInt(scale-2)
   for(let i=0;i<rows.length;i++){
     const {time,o,h,l,c}=rows[i]
     if(!time||i&&rows[i-1].time>=time||![o,h,l,c].every(v=>Number.isFinite(v)&&v>0)||l>Math.min(o,c)||h<Math.max(o,c))throw Error('第 '+(i+1)+' 根时间或价格不合格')
     const [digits,places]=parts[i]
     prefix.push(prefix[i]+digits*10n**BigInt(scale-places))
     const ma=n=>{
       if(i+1<n)return null
       const total=prefix[i+1]-prefix[i+1-n],den=BigInt(n)*unit
       return Number((2n*total+den)/(2n*den))/100
     }
     a.push({time,o,h,l,c,m:ma(5),s:ma(34),g:ma(170)})
   }

   return a;
 }
 // In signed coordinates all moves run upward. Every condition is mirrored.
 function project(a,d){
   let last=0,lg=0;
   return a.map(({o,h,l,c,m,s,g},i)=>{
     const f={u:Math.max(d*h,d*l),l:Math.min(d*h,d*l),b:Math.max(d*o,d*c),a:Math.min(d*o,d*c),m:d*m,s:d*s,g:d*g};
     if(i>=33){
       let side=gt(f.m,f.s)?1:gt(f.s,f.m)?-1:0;
       f.cross=last===-1&&side===1;if(side)last=side;
     }
     if(i>=169){
       let side=gt(f.s,f.g)?1:gt(f.g,f.s)?-1:0;
       f.bigCross=lg===-1&&side===1;if(side)lg=side;
     }
     return f
   })
 }
 // Only an optional three-bar comparison uses cents. Keep the raw price
 // for the leg extreme, centre, candle body, new records and all averages.
 function cent(v){
   const [whole,decimal='']=String(Math.abs(v)).split('.')
   const frac=decimal.padEnd(3,'0')
   return Math.sign(v)*(Number(whole)*100+Number(frac.slice(0,2))+Number(frac[2]>='5'))
 }
 function extreme(v,i,shapeCent=false){
   if(i<33||i+1>=v.length)return false
   return shapeCent?cent(v[i].u)>=cent(v[i-1].u)&&cent(v[i].u)>=cent(v[i+1].u):
     ge(v[i].u,v[i-1].u)&&ge(v[i].u,v[i+1].u)
 }
 function edge(v,i){return gt(v[i].b,v[i].m)&&gt(v[i].b,v[i].s)}
 function outside(v,i,level){
    if(!ge(v[i].l,level))return null;
    if(ge(v[i-1].l,level))return [i-1,i];
    if(ge(v[i+1].l,level))return [i,i+1];
    return null
 }
 function turn(v,i){
    const q=v[i],p=v[i-1];
    if(gt(p.l,q.u)&&gt(q.m,q.b))return '双跳空';
    if(ge(p.m,q.m)&&gt(q.m,q.a))return '普通';
    return ''
 }
 // Price and body are different comparisons. Coordinates are signed in trend direction.
 function bodyRole(q){
   if(gt(q.m,q.a))return 'confirm';
   if(ge(q.a,q.m)&&gt(q.b,q.m))return 'k0';
   return 'undecided'
 }
 function lineChoice(base,q){
   if(bodyRole(base)!=='k0'||bodyRole(q)!=='confirm')return null;
   const priceGap=gt(base.l,q.u),bodyGap=gt(q.m,q.b),gap=priceGap&&bodyGap;
   return {priceGap,bodyGap,gap,line:gap?q.b:q.a}
 }
 const reverseMA=(reference,later)=>ge(reference,later);
 const independent=(a,b,rail)=>ge(a.l,rail)&&ge(b.l,rail);
 // First completed static centre in each independent K0 -> confirmation window.
 // L05 pp33-41, L06 p56: first adjacent pair on the valid side.
 // Values are projected in the direction of the leg. A forward gap
 // uses the pre-gap extreme and is not recorded as a price overlap.
 function railPair(v,line,from,end){
   for(let j=from;j<end;j++){
     const x=v[j],n=v[j+1],hi=Math.min(x.u,n.u),lo=Math.max(x.l,n.l)
     if(gt(hi,line)&&ge(hi,lo))return {i:j,level:hi,kind:gt(hi,lo)?'重叠':'同价'}
     if(gt(x.u,line)&&gt(n.l,x.u))return {i:j,level:x.u,kind:'顺向缺口'}
   }
   return null
 }
 function measure(v,d,from,k0,k,end,earlyRail=false,trace=null,pairStart=from){
   const q=v[k],choice=lineChoice(v[k0],q);
   if(!choice)return null;
   const {gap,line,priceGap,bodyGap}=choice;
   let peak=k;
   for(let i=k-1;i>=from;i--)if(gt(v[i].u,v[peak].u))peak=i;
   let low=peak,falls=1;
   // L09 pp.42–51,72. Each new directional extreme creates at most one
   // pair on its first failure to extend. Pairs never share their counts.
   const pairs=[];
   let hi=-Infinity;
   for(let j=from;j<=k&&j<end;j++){
     if(!gt(v[j].u,hi))continue;
     hi=v[j].u;
     if(gt(v[j+1].u,hi))continue;
     const floor=Math.max(v[j].l,v[j+1].l),cap=Math.min(hi,v[j+1].u);
     // L09 00:52:36–00:54:57. Use the whole confirmation candle.
     // A wick touching either boundary counts. The fixed rail still uses line.
     if(ge(cap,floor)&&ge(q.u,floor)&&ge(cap,q.l))pairs.push({first:j,floor,cap,hits:[]});
   }
   let five;
   function countK(i){
     if(five)return;
     for(const q of pairs){
       if(i<q.first)continue;
       const x=v[i],hit=ge(x.u,q.floor)&&ge(q.cap,x.l);
       if(hit)q.hits.push(i);
       const gap=!hit&&q.hits.length===4&&i>k&&gt(x.l,q.cap)&&gt(x.l,v[i-1].u);
       if(q.hits.length===5||gap){
         five={first:q.first,broken:q.first+1,hits:q.hits.slice(),gap,at:i,lo:Math.min(d*q.floor,d*q.cap),hi:Math.max(d*q.floor,d*q.cap)};
         break;
       }
     }
   }
   if(pairs.length)for(let j=pairs[0].first;j<=k&&!five;j++)countK(j);
   for(let i=peak+1;i<=k;i++)if(gt(v[low].l,v[i].l)){
     falls+=gt(v[i-1].l,v[i].u)?2:1;low=i
   }
   let reverseAt=-1,returnAt=-1;
   let rev=gap&&gt(v[k-1].l,q.u)?k:-1, bodyLow=k,penStart=falls>=3?low:k,up=penStart,count=1,positive=-1;
   // Lesson 6 and 11: the confirmation bar may be the right neighbour of the first pivot.
   const now=reverseMA(v[k-1].m,q.m)
   let reverseMAAt=now?k:-1,black=-1,method='',start=-1,pair=null,peaks=[],visible=now,reversed=false;
   if(now&&k>=2&&ge(v[k-1].m,v[k-2].m)&&
       (gt(v[k-1].m,v[k-2].m)||gt(v[k-1].m,q.m)))peaks.push(k-1);
   pair=railPair(v,line,pairStart??k0,end)
   for(let i=k;i<=end;i++){
     const x=v[i],p=v[i-1];
     if(i>k){
       if(black<0&&gt(x.m,x.l))black=i;
       if(!five&&pairs.length)countK(i);
       if(gt(v[bodyLow].a,x.a)){bodyLow=i;if(gt(line,x.a))rev=i}
       else if(!reversed&&rev>=0&&gt(x.b,v[bodyLow].b)&&gt(x.b,line)){
         reversed=true;reverseAt=rev;returnAt=i
       }
       if(positive<0){
         if(gt(v[low].l,x.l)){
            falls+=gt(p.l,x.u)?2:1;low=i;
            if(falls>=3){penStart=i;up=i;count=1}
         }
         if(gt(x.u,v[up].u)){
            count+=gt(x.l,p.u)?2:1;up=i;
            if(count>=3)positive=i;
         }
         if(reverseMA(q.m,x.m)){visible=true;if(reverseMAAt<0)reverseMAAt=i}
       }
     }
     if(!method){
        if(reversed)method='反正两穿';
        else if(falls>=3&&positive>=0)method='三笔回撤';
        else if(five)method=five.gap?'4K ＋离开缺口':'5K 重叠';
        if(method)start=i;
     }
     if(i>k&&ge(p.m,v[i-2].m)&&ge(p.m,x.m)&&(gt(p.m,v[i-2].m)||gt(p.m,x.m))&&(!peaks.length||i-1>peaks.at(-1)+1))peaks.push(i-1);
     // L06 p39, L07 pp23,45–46. A reversal before a completed
     // positive stroke can establish visibility. Still require a confirmed
     // MA5 extremum, a distinct black bar, and a completed entry pattern.
     if(trace)Object.assign(trace,{black,method,start,positive,visible,reverseMAAt,peaks:peaks.slice(),five,two:reversed?[reverseAt,returnAt]:null,
       pairs:pairs.map(p=>({first:p.first,hits:p.hits.slice()})),falls,count})
     if(black<0||!method||(positive<0&&!(earlyRail&&visible)))continue;
     if(visible?peaks.length<1:!pair||i<pair.i+1)continue;
     const firstRail=visible?v[peaks[0]].m:pair.level;
     let rail=visible&&peaks[1]!=null&&gt(v[peaks[1]].m,line)?Math.min(firstRail,v[peaks[1]].m):firstRail;
     if(!gt(rail,line))return null;
     const src=visible?peaks.slice(0,positive<0&&peaks[1]!=null&&!gt(v[peaks[1]].m,line)?1:2):[pair.i,pair.i+1];
     let revision;
     if(visible&&peaks.length===1){
       for(let j=Math.max(i,peaks[0]+2);j<end;j++){
        if(ge(v[j].m,v[j-1].m)&&ge(v[j].m,v[j+1].m)&&(gt(v[j].m,v[j-1].m)||gt(v[j].m,v[j+1].m))){
          if(gt(v[j].m,line))revision={at:j+1,idx:j,rail:d*Math.min(rail,v[j].m)};
          break
        }
       }
     }
     return {...(!visible&&pairStart!=null?{pairStart,pairKind:pair.kind}:{}),revision,reverseMAAt:visible?reverseMAAt:null,five,two:reversed?[reverseAt,returnAt]:undefined,k0,k,gap,priceGap,bodyGap,black,method,start,...(positive<0?{positive:null,earlyRail:true,reverseMAAt}: {positive}),penStart,visible,src,formed:Math.max(black,start),ready:i,
       top:Math.max(d*line,d*rail),bottom:Math.min(d*line,d*rail),line:d*line,rail:d*rail};
   }
   return null
 }
 function relation(v,d,prev,z){
   if(!prev)return '首枢';
   if(z.k0<=prev.ready||!independent(v[z.k0],v[z.k],d*prev.rail)||!gt(d*z.line,d*prev.line))return '未独立';
   const reentry=between(z.k0,z.formed-1,i=>gt(d*prev.rail,v[i].l));
   if(reentry<0&&gt(d*z.line,d*prev.rail))return '分离';
   if(reentry>=0&&!prev.visible&&z.visible)return '重组候选';
   return '延伸待核'
 }
 function atZone(u,t){
   const {until,revision,...z}=u;
   if(revision&&revision.at<=t){
     z.rail=revision.rail;z.src=[u.src[0],revision.idx]
     z.top=Math.max(z.line,z.rail);z.bottom=Math.min(z.line,z.rail)
   }
   return z
 }
 function zones(v,d,from,end,earlyRail=false,pairStart=from){
   let k0=-1,prev=null,windows=[],out=[];
   for(let i=from;i<=end;i++){
     const role=bodyRole(v[i]);
     if(role==='k0'){k0=i;continue}
     if(k0<0||role!=='confirm')continue;
     const q=lineChoice(v[k0],v[i]);
     windows.push({x:k0,k:i,line:q.line});k0=-1;
   }
   for(let n=0;n<windows.length;n++){
     const {x:base,k,line}=windows[n];
     const last=prev&&prev.ready<=k?atZone(prev,k):null
     if(last&&(!independent(v[base],v[k],d*last.rail)||base<=last.ready||!gt(line,d*last.line)))continue;
     let until=end,refresh=false
     for(let j=n+1;j<windows.length;j++){
       const q=windows[j]
       if(gt(q.line,line)){until=q.k;refresh=true;break}
     }
     let z=measure(v,d,from,base,k,until,true,null,pairStart);
     if(refresh&&(!z||z.formed>=until)&&!(z&&z.start===until&&z.black<until)){
       const extended=measure(v,d,from,base,k,end,true,null,pairStart)
       if(!extended||extended.formed>until||extended.black===until)continue
       z=extended
     }
     if(!z)continue
     z.mode=relation(v,d,last,z);
     if(z.mode==='未独立'||z.mode==='延伸待核')continue;
     if(last&&z.mode==='重组候选')prev.until=z.ready;
     out.push(z);prev=z
   }
   return out;
 }
 // A flat summit/trough needs a different value on both sides. Inspect only
 // observations available when the last turn could first be known.
 function extrema(a,d,start,cut){
    const out=[],v=i=>a[i].s*d;
    for(let i=Math.max(33,start-1);i<cut;){
      let end=i;
      while(end<cut&&Math.abs(v(end+1)-v(i))<=EPS)end++;
      if(i>=start&&i>33&&end<cut){
        const kind=gt(v(i),v(i-1))&&gt(v(i),v(end+1))?1:gt(v(i-1),v(i))&&gt(v(end+1),v(i))?-1:0;
        if(kind)out.push({i,end,kind,val:v(i)})
      }
      i=end+1
    }
    return out
 }
 // L12 pp.49–59,118–120. t is the original turn, not the date of its
 // predecessor price extreme. A turn candle is resolved on its right neighbour.
 function refreshRule(v,from,j,t,prior){
    if(j<t||!edge(v,j)||between(from,j-1,k=>ge(v[k].u,v[j].u))>=0)return ''
    if(j===t)return turn(v,t)==='普通'?'转折 K 兼极值后移':''
    if(prior==null||!gt(v[j].b,v[prior].a))return ''
    return '价格创新后移'
 }
 // L12 p82 and L22 pp76,82. Only the body-to-body comparison can
 // be waived. A candidate lacking a centre can still be a reference.
 function absentPrior(v,d,p,cross,turnAt,j){
   const start=p.origin??p.t
   if(!p.z||p.d!==-d||cross==null||cross<=p.i||turnAt<=cross||turnAt<=start||
      j<=turnAt||j+1>=v.length||turn(v,turnAt)!=='普通')return false
   if(!extreme(v,j)||!edge(v,j)||between(p.i,j-1,k=>ge(v[k].u,v[j].u))>=0)return false
   if(between(cross,turnAt,k=>extreme(v,k)&&edge(v,k)&&gt(v[k].u,d*p.price))>=0)return false
   let peak=v[start].m
   for(let i=start+1;i<=turnAt;i++)peak=Math.max(peak,v[i].m)
   return between(turnAt+1,j+1,k=>gt(v[k].m,peak))<0
 }
 // Research only. Only use after explicit date and daily data checks.
 function probe(a,V){
 const cap=Math.min(33,a.length),events=[]
 let d=0,t=5
 for(;t<cap;t++){
  let delta=a[t].m-a[t-1].m
  if(Math.abs(delta)>1e-8){d=Math.sign(delta);break}
 }
 if(!d)return events
 const v=V[d]
 let pivot=4,point=null
 for(;t<cap;t++){
  if(v[t].m>v[pivot].m+1e-8){
   if(point){events.push({...point,action:'撤回',t});point=null}
   pivot=t
  }
  if(point||!turn(v,t))continue
  for(let i=t-1;i>=4;i--){
   if(v[i].u<v[i-1].u||v[i].u<v[i+1].u||v[i].b<=v[i].m+1e-8)continue
   point={d,i,t,action:'候选',pivot}
   events.push(point)
   break
  }
 }
 return events
}
 // L10 01:34:47–01:36:31. The terminal wick has to cross the
 // boundary facing the starting point. Independent 2K uses full ranges
 // outside the band. These are distinct checks. Signed coordinates.
 function terminalSide(value,base,far,trial){
    return gt(value,far) || (trial===true && gt(value,base))
 }
 function study(rows,options={}){return replay(rows,options,null)}
 function replay(rows,options,local){
   const recoveries=[],references=[],turnMoves=[]
   const separate=options.turn37!==false&&!options.legacyPair
   const beginPeak=p=>p.exitPivot??p.pivot
   const shape=(v,i)=>extreme(v,i,options.shapeCent)
   const a=prepare(rows,options),N=a.length,V={1:project(a,1),'-1':project(a,-1)};
   const boundaryTurns=[],observations=[],points=[],log=[],segments=[],inspections=[],deferrals=[],reviews=[],withdrawals=[],splits=[];
   const traces=options.traceTurns?[]:null
   const test=options.ipo
   const guard=!!options.guardBeforeCross,decisions=[]
   // L11 pp. 53–54. A pre-cross reversal can invalidate a repeated
   // ordinary turn, but never confirms an endpoint. Do not infer the
   // L12 price-only exception without a comparable previous endpoint.
   function decide(g,t){
     const v=V[g.d],u=g.preTurn,peak=g.peak
     let prev=g.from,after=u
     for(let j=g.from+1;j<u;j++)if(gt(v[j].u,v[prev].u))prev=j
     for(let j=u+1;j<=t;j++)if(gt(v[j].u,v[after].u))after=j
     const reason=turn(v,u)==='双跳空'||turn(v,t)==='双跳空'?'双跳空':
       peak>=u||gt(v[peak].m,v[u-1].m)?'前转折偏离极值':
       gt(v[after].u,v[prev].u)?'价格创新':'普通转折重复'
     const record={t,anchor:g.p.i,from:g.from,d:g.d,peak,turn:u,cross:g.cross,prev,after,reason}
     if(reason==='价格创新'){
       // The pre-cross reversal has no previously confirmed same-leg
       // endpoint. Never use the earlier raw wick as a body reference.
       const right=after+1
       const eligible=after>=g.cross
       const adjacent=right===t
       const combined=turn(v,after)==='普通'&&edge(v,after)
       const check=!eligible?'极值早于交叉':right>t?'等待右邻':
         !adjacent?'转折未紧邻':combined?'复查转折兼极值':'缺同段前端点'
       record.priceCheck={right:right<=t?right:null,eligible,adjacent,combined,check}
     }
     decisions.push(record)
     return reason==='普通转折重复'
   }
   if(test && (!['A','B'].includes(test)||options.startDate!==a[0]?.time||!a[0]?.time||options.frame!=='day'||options.adjust!=='前复权'))throw Error('试算要求明确首日和前复权日线')
   const early=test?probe(a,V):[],seed=early.at(-1)
   const use=N>=34&&seed?.action==='候选'
   let gate=null;
   // Only the two-candle lookup has this origin. A restoration may have
   // a later publication date than the turn that starts the leg.
   const railOrigin=p=>options.legacyPair?null:(p.turnAt??p.baseTurn??p.t)
   function start(p){
      const d=-p.d,v=V[d],from=p.t;
      const cross=between(p.i+1,N-1,i=>v[i].cross);
      return {p,d,from,cross,peak:from,attempt:-1}
   }
   function candidate(g,t,early=false){
      const {d,p}=g,cross=g.firstSide??g.cross,v=V[d],back=V[-d];
      const blocked=between(p.t+1,t,j=>gt(v[beginPeak(p)].m,v[j].m))
      if(cross<0||t<=cross||blocked>=0)return {why:{},skipped:0};
      // A later window can change which earlier centre qualifies as independent.
      // Rebuild from the visible candles, even for a retrospective check after withdrawal.
      const z=zones(v.slice(0,t+1),d,g.from,t,early,railOrigin(g.p));
      const why={};let skipped=0,touch;
      for(let i=t-1;i>=cross;i--){
        if(i<=p.i||!shape(v,i))continue;
        let reason='';
        if(!edge(v,i))reason='实体未严格越过 MA5 和 MA34';
        else if(!gt(v[i].u,d*p.price))reason='价格方向不符';
        else{
          let inside=false,order=false;
          for(const u of z){
            if((early&&!u.earlyRail)||(u.earlyRail&&u.ready>i))continue
            if(u.ready>t||u.formed>i||(u.positive==null?!u.earlyRail:u.positive>i)||u.black===i||u.k<=p.i||u.until<=t)continue;
            inside=true;
            const snapshot=atZone(u,t),ceiling=d*snapshot.rail,base=d*u.line;
            // A three-bar extreme exactly touching the rail is not an endpoint.
            // Retain it only as a body reference if the opposite end is independent.
            if(separate&&!early&&skipped===0&&Math.abs(v[i].u-ceiling)<=EPS&&
               gt(base,d*p.price)&&outside(back,p.i,-base)&&u.black<i&&
               !u.visible&&v[i].m===v[g.peak].m)touch={i,k:u.k,rail:snapshot.rail}
            if(!terminalSide(v[i].u,base,ceiling,options.structure38)||!gt(base,d*p.price))continue;
            if(options.structure38&&!gt(v[i].u,ceiling)&&
               (u.ready>i||u.black>=i||(u.revision&&u.revision.at>i&&u.revision.at<=t)))continue
            order=true;
            const left=outside(back,p.i,-base),right=outside(v,i,ceiling);
            if(!left&&!right)continue;
            const startOK=blocked===-1;
            const pivot=g.peak;
            return {i,t,d,pivot,price:d*v[i].u,kind:turn(v,t),z:snapshot,left,right,...(g.firstSide!=null?{cross:null,firstSide:g.firstSide}:{cross}),skipped,why,startOK}
          }
          reason=!inside?'缺完整的中枢证据':!order?'顶底和中枢未分侧':'两端均缺独立 2K'
        }
        if(skipped<3)why[i]=reason; skipped++
      }
      if(!early&&skipped&&(options.earlyRail==='wide'||(options.earlyRail&&(g.tryEarly||options.onlyFrom===a[g.p.i].time)))){
        const fresh=candidate(g,t,true)
        if(fresh.i!=null)return fresh
      }
      return {why,skipped,touch}
   }
   const event=(t,type,x,previousPeak)=>log.push({t,type,i:x.i,pivot:x.pivot,baseTurn:x.baseTurn,previousPeak,price:x.price,d:x.d,z:x.z?{...x.z}:undefined,kind:x.kind,startOK:x.startOK,ruleTurn:x.ruleTurn,turnAt:x.turnAt,prior:x.prior,unresolved:x.unresolved});
   function check(g,t){
      if(!g||t<=g.from)return null;
      const v=V[g.d];
      if(gt(v[t].m,v[g.peak].m)){g.peak=t;g.attempt=-1;g.pending=null;g.preTurn=null;g.reported=false}
      const cross=g.firstSide??g.cross
      if(cross<0||t<cross){
        // Record a pre-cross observation separately. It cannot trigger
        // extension(), splitLeg() or a price refresh before a visible cross.
        // A seed has no validated incoming leg. An observation cannot
        // invalidate an endpoint that has never been confirmed.
        if((guard||options.trackBeforeCross) && g.p.z && g.preTurn==null && turn(v,t))g.preTurn=t
        return null
      }
      // Initial same-side MA34 availability isn't an actual crossover.
      if(t===cross && g.firstSide!=null)return null
      // L12 55:26, L13 20:52. At the first real cross, a valid
      // turn has no eligible earlier endpoint. Only the whole-leg
      // price extreme can be deferred to the next bar. Don't let a
      // second rebound silently reuse an ineligible first turn as a pivot.
      if(t===cross){
        if((guard||g.preTurn==null) && turn(v,t)){
          const special=!!refreshRule(v,g.from,t,t,null)
          if(!special&&!g.p.z)return null
          boundaryTurns.push({t,d:g.d,from:g.from,anchor:g.p.i,special})
          g.attempt=t
          g.pending={}
          if(special)deferrals.push({t,d:g.d,cross:true})
          else inspections.push({t,d:g.d,why:{[t]:'首次换侧与转折同日，未满足整段价格极值及实体条件'}})
        }
        return null
      }
      // Do not invent a failed endpoint attempt or a price reference.
      // A new directional MA5 extreme clears preTurn above. A special
      // refresh of the previous leg is handled separately by lastGate.
      if(guard&&g.preTurn!=null&&g.attempt<0){
         if(!turn(v,t)||g.reported)return null
         if(decide(g,t)){
           g.reported=true
           return null
         }
      }
      if(!guard&&options.trackBeforeCross && g.preTurn!=null && g.attempt<0){
         if(turn(v,t)&&!g.reported){
           observations.push({t,anchor:g.p.i,d:g.d,peak:g.peak,turn:g.preTurn,cross:g.cross})
           g.reported=true
         }
         return null
      }
      
      if(g.attempt>=0){
        const j=t-1
        if(j<g.attempt||!shape(v,j)||!edge(v,j)||between(g.from,j-1,k=>ge(v[k].u,v[j].u))>=0)return null;
        const refresh=candidate(g,t)
        if(refresh.i!==j)return null
        const reference=g.pending?.i??(g.ref?.turn===g.attempt?g.ref.i:null)
        const refOnly=reference!=null&&g.pending?.i==null
        // A reference without a completed leg cannot shorten the price
        // interval. Include bars between the start and its confirmation.
        const missing=(g.d===1?options.noTop:options.noBottom)&&reference==null&&!g.pending&&!g.backup&&
          absentPrior(v,g.d,g.p,cross,g.attempt,j)
        const kind=missing?(g.d===1?'无前顶试算':'无前底试算'):refreshRule(v,refOnly?g.p.i:g.from,j,g.attempt,reference)
        if(missing)refresh[g.d===1?'noTop':'noBottom']=true
        if(!kind){
          inspections.push({t,d:g.d,why:{[j]:'缺少可比前端点或实体条件未通过'}});return null
        }else refresh.kind=kind
        refresh.ruleTurn=g.attempt;refresh.turnAt=t;refresh.prior=reference??undefined
        if(refOnly){
          // Isolate one special price refresh in a historical replay. The
          // key contains only bars known on this right neighbour's date.
          const id=[g.d,...[g.p.i,reference,g.attempt,j].map(i=>a[i].time)].join('/')
          if(options.onlyReferences&&!options.onlyReferences.includes(id)||
             options.omitReferences?.includes(id))return null
          refresh.referenceOnly=true
          if(g.ref?.rail!=null){
            if(refresh.z.k!==g.ref.k||Math.abs(refresh.z.rail-g.ref.rail)>EPS)return null
            refresh.touchRef=true
          }
          references.push({id,t,i:j,d:g.d,anchor:g.p.i,prior:reference,turn:g.attempt,
            cross,peak:g.peak,ready:refresh.z.ready,k:refresh.z.k})
        }
        g.pending=null
        return refresh
      }
      if(!turn(v,t))return null;
      const pt=candidate(g,t);
      g.attempt=t;
      if(refreshRule(v,g.from,t,t,null)){
        g.pending=pt
        deferrals.push({t,d:g.d,prior:pt.i})
        return null
      }
      if(pt.i!=null)return pt
      // L12 pp27,58,76–79. Isolated experiment: a structurally qualified
      // three-bar endpoint lacking a centre may serve as a body comparison
      // only. Do not add it to points or use it as an extension anchor.
      if(pt.touch&&g.p.z&&!g.backup&&!g.pending&&turn(v,t)==='普通'&&
         pt.why[pt.touch.i]==='顶底和中枢未分侧')g.ref={...pt.touch,turn:t}
      else if((options.referenceFirst||options.edgeRef36)&&pt.skipped){
        for(let i=t-1;i>=cross&&i>g.p.i;i--){
          if(!shape(v,i)||!edge(v,i)||!gt(v[i].u,g.d*g.p.price))continue
          // Only a body reference, never a point or a confirmed leg.
          if(options.referenceFirst&&pt.why[i]==='缺完整的中枢证据'||
             options.edgeRef36&&g.p.z&&turn(v,t)==='普通'&&
             ['顶底和中枢未分侧','两端均缺独立 2K'].includes(pt.why[i]))g.ref={i,turn:t}
          break
        }
      }
      if(pt.skipped)inspections.push({t,d:g.d,why:pt.why});
      return null
   }
   // Optional observation of the actual gate. A structural match on a repeated
   // turn is diagnostic only. Never write it back to pending or to the log.
   function trace(g,t,before,next){
     const v=V[g.d],kind=turn(v,t)
     if(t<=g.from||!kind&&!next)return
     const cross=g.firstSide??g.cross,seen=cross>=0&&cross<=t
     const blocked=between(g.p.t+1,t,j=>gt(v[beginPeak(g.p)].m,v[j].m))
     const q=seen&&t>cross&&blocked<0?candidate(g,t):null
     const why=q?.why||{}
     const repeated=before>=0&&g.attempt===before
     const guardEvent=decisions.at(-1)
     const reason=blocked>=0?'起点 MA5 已越界':
        next?'局部通过':!seen?'尚未换侧':
        t===cross?(g.firstSide!=null?'初始同侧':g.attempt!==t?'换侧日未立转折':deferrals.at(-1)?.t===t?'换侧当日等右邻':'换侧当日无更早端点'):
        repeated?'前次转折后 MA5 未创新且无合规价格刷新':
        guard&&guardEvent?.t===t&&guardEvent.reason==='普通转折重复'?'交叉前转折后未创新':
        g.attempt!==t?'等待新转折':
        g.pending?'转折兼极值等右邻':
        Object.values(why).includes('缺完整的中枢证据')?'缺完整的中枢证据':
        Object.values(why).at(-1)||'换侧后无已完成三 K'
     traces.push({t,anchor:g.p.i,from:g.from,d:g.d,kind,peak:g.peak,cross:seen?cross:null,
       attempt:g.attempt,reference:g.pending?.i??(g.ref?.turn===g.attempt?g.ref.i:null),reason,why,
       match:q?.i??null,zone:q?.z?.k??null,ready:q?.z?.ready??null,pass:next?.i??null})
   }
   // An initial seed has no prior complete segment. Its status stays explicit.
   let lastGate=null;const gates=[];
   const protectedRuns=[],gaps=[],closed=[],rejectedSplits=[]
   let resume=34,seedTurn=null
   // L13 p42 and L15 pp20,38,48. An earlier continuous triple is
   // independent of the unfinished tail. Recheck each stored link at its
   // own confirmation; do not lend it the long candidate's centre.
   function intact(p,q){
     if(!q?.z||q.d!==-p.d||q.i<=p.i)return false
     const d=q.d,v=V[d],z=q.z,t=q.turnAt??q.baseTurn??q.t
     const cross=q.firstSide??q.cross
     if(cross==null||cross<=p.i||cross>q.i||t<=q.i||t>q.t||q.t>N-1)return false
     if(!shape(v,q.i)||!edge(v,q.i)||!gt(v[q.i].u,d*p.price))return false
     if(z.earlyRail&&(!options.earlyRail||!z.visible||z.ready>q.i||z.reverseMAAt<z.k||z.reverseMAAt>z.ready))return false
     if(z.k<=p.i||z.ready>t||z.formed>q.i||z.black>=q.i||(z.positive==null?!z.earlyRail:z.positive>q.i))return false
     if(!terminalSide(v[q.i].u,d*z.line,d*z.rail,options.structure38)||!gt(d*z.line,d*p.price))return false
     if(options.structure38&&!gt(v[q.i].u,d*z.rail)&&(z.ready>q.i||z.src.some(j=>j>q.i)))return false
     if(!outside(V[-d],p.i,-d*z.line)&&!outside(v,q.i,d*z.rail))return false
     if(q.noBottom||q.noTop){
       if(!(d===1?options.noTop&&q.noTop:options.noBottom&&q.noBottom)||t!==q.i+1||
          q.prior!=null||!absentPrior(v,d,p,cross,q.ruleTurn,q.i))return false
     }else if(q.exitPivot!=null){
       if(q.right!==q.i+1||q.right>=t||q.exitPivot<=q.right||q.exitPivot>=t||
          !turn(v,t)||!refreshRule(v,p.origin??p.t,q.i,q.ruleTurn,q.prior)||
          between(q.i,t,j=>gt(v[j].m,v[q.exitPivot].m)||gt(v[j].u,v[q.i].u))>=0)return false
     }else if(q.ruleTurn==null?!turn(v,t):t!==q.i+1||!refreshRule(v,p.origin??p.t,q.i,q.ruleTurn,q.prior))return false
     const start=p.origin??p.t
     if(q.pivot<start||q.pivot>t)return false
     return between(start,t,j=>gt(v[j].m,v[q.pivot].m)||gt(v[beginPeak(p)].m,v[j].m))<0
   }
   function sealed(h){
     // The current tip is excluded. Its outgoing segment is still open.
     for(let j=points.length-2;j>=h+3;j--){
       const chain=points.slice(j-3,j+1)
       if(chain.slice(1).every((p,i)=>intact(chain[i],p)))return chain
     }
   }
   // L15 01:25:23–01:31:15. Work backward ONLY after DE failed at
   // today's turn. Test signed MA5 pivots, never the wick or endpoint-day MA.
   function checkOutside(h,t,g,test,review){
     if(points.length-h!==5||gate.attempt!==t||gate.pending||gate.cross<0||
        gate.cross>=t||g.p!==points[h]||test.t!==t||test.i!==review.endpoint)return null
     const chain=points.slice(h),[X,A,B,C,D]=chain,d=gate.d,v=V[d]
     if(gate.p!==D||D.t>=t||D.d!==-d||X.d!==-d||g.d!==d||gate.peak<=D.t||
        !chain.slice(1).every((p,i)=>intact(chain[i],p))||
        !intact(X,test))return null
     const ma=p=>v[p.pivot].m
     if(!gt(ma(B),ma(D))||!gt(v[gate.peak].m,ma(C))||!gt(v[gate.peak].m,ma(A))||
        !ge(ma(D),ma(X)))return null
     const first=p=>between(D.t+1,t,j=>gt(v[j].m,ma(p)))
     const pastC=first(C),pastA=first(A)
     if(pastC<0||pastA<0||candidate(gate,t).i!=null)return null
     return {pastC,pastA,chain:chain.map(p=>({i:p.i,pivot:p.pivot,t:p.t,d:p.d})),
       peak:gate.peak,ready:test.z.ready,reason:review.why[test.i]||'近端没有独立成段'}
   }
   function extension(t){
     if(points.length<3||gate.attempt!==t||gate.cross<0||gate.pending)return false
     const d=gate.d,v=V[d],tip=points.at(-1)
     for(let h=points.length-3;h>=0;h-=2){
       const old=points[h],swing=points[h+1],g=gates[h]
       if(!g||!gt(v[gate.peak].m,v[swing.pivot].m))break
       if(gt(v[old.pivot].m,v[tip.pivot].m))continue
       const peak=gate.peak
       if(between(old.t+1,t,j=>gt(v[j].m,v[peak].m))>=0)continue
       const test=candidate({...g,peak},t)
       // L11 p.37, L12 p.106, L15 pp.26–27. Once the MA5 extreme
       // has grown, a structural endpoint need not beat the old wick.
       // The price-only exception remains confined to refreshRule.
       if(test.i==null||test.i<=tip.i)continue
       // Keep a dated, non-circular account of both alternatives. Causal:
       // only dates visible at t are recorded, no outcomes of later attempts.
       const local=inspections.at(-1)
       const review={t,d,anchor:old.i,tip:tip.i,old:swing.i,oldPeak:swing.pivot,
         peak,endpoint:test.i,removed:points.slice(h+1).map(p=>p.i),
         cross:gate.cross,zone:test.z.k,
         why:local?.t===t&&local.d===d?local.why:{},
         crossedPrice:gt(v[test.i].u,v[swing.i].u)}
       const keep=sealed(h)
       const outsideProof=keep&&options.outsideReview&&checkOutside(h,t,g,test,review)
       if(outsideProof&&options.earlyRail===true){
         // Check D directly before erasing a protected chain. The early
         // certificate may only justify the endpoint already under review.
         const near=candidate({...gate,tryEarly:true},t)
         if(near.i===test.i&&near.z?.earlyRail&&intact(tip,near)){
           points.push(near);event(t,'新增',near)
           gates.push({...gate,tryEarly:true});lastGate=gates.at(-1)
           gate=start(near);return true
         }
       }
       if(outsideProof)review.outsideProof=outsideProof
       if(keep&&!outsideProof){
         protectedRuns.push({...review,chain:keep.map(p=>p.i),links:keep.slice(1).map(p=>({
           i:p.i,turn:p.turnAt??p.baseTurn??p.t,visible:p.t,ready:p.z.ready,zone:p.z.k,method:p.z.method
         }))})
         return false
       }
       // A second extension from the same anchor can hide an older
       // provisional pair. Test it before replacing the saved state.
       // Never skip a sealed triple or take the long leg's centre.
       const rejectedBefore=rejectedSplits.length
       if(options.nestedReview!==false&&g.backup&&h===points.length-3&&g.p===old&&
          peak>g.backup.review.t&&gt(v[peak].m,v[g.backup.review.peak].m)&&
          between(peak,t-1,j=>!!turn(v,j))<0&&
          !refreshRule(v,g.backup.inner.from,t,t,null)&&
          splitLeg({...g,peak,attempt:t,pending:null},t,test,null,{h,entry:g,review}))return true
       if(rejectedSplits.length>rejectedBefore)return false
       reviews.push(review)
       const backup={points:points.slice(h+1),gates:gates.slice(h),inner:gate,review}
       while(points.length>h+1){
         const e=points.pop();event(t,'断口回查，撤回末端',e)
         log.at(-1).successor=test.i;log.at(-1).newPrice=test.price
       }
       gates.length=h+1;lastGate={...g,peak,attempt:t,backup};gates[h]=lastGate
       test.kind='跨段延伸';points.push(test);event(t,'替换',test)
       gate=start(test)
       return true
     }
     return false
   }
   function splitLeg(g,t,pt,replace=null,nested=null){
     const memo=g?.backup
     if(!memo||g.peak<memo.inner.p.t)return false
     const inner=memo.inner
     const tryEarly=!!memo.review.outsideProof&&options.earlyRail===true
     // L13 54:02, L15 18:23. The local leg is checked from its own start.
     // A trial long segment may have an entirely different centre.
     const test=candidate({...inner,peak:g.peak,tryEarly},t)
     if(test.i==null||test.i<=inner.p.i)return false
     if(!pt?.ruleTurn&&(g.attempt!==t||g.pending||!turn(V[g.d],t)))return false
     // Re-evaluate the exception inside the restored leg. The new centre is local;
     // the original trigger and the successor candle must remain auditable.
     if(pt?.ruleTurn!=null){
       const v=V[inner.d]
       if(test.i!==pt.i||pt.ruleTurn<inner.cross)return false
       if(pt.i+1!==t||pt.ruleTurn<inner.from||!refreshRule(v,inner.from,pt.i,pt.ruleTurn,pt.prior))return false
       if(pt.ruleTurn<pt.i&&(pt.prior==null||pt.prior<inner.cross||pt.prior<=inner.p.i||!shape(v,pt.prior)||!edge(v,pt.prior)))return false
       Object.assign(test,{ruleTurn:pt.ruleTurn,turnAt:t,prior:pt.prior})
     }
     // Never pop the live endpoint before all links have been checked.
     // Replay the old links at their original times and the new local leg
     // with its own centre, not the centre of the provisional long leg.
     const chain=[g.p,...memo.points,test]
     if(chain[0].i!==memo.review.anchor||chain.at(-2).i!==inner.p.i||
        chain.some((p,i)=>i>0&&!intact(chain[i-1],p))){
        rejectedSplits.push({t,trial:memo.review.t,tip:inner.p.i,endpoint:test.i})
        return false
     }
     // Commit only after successful revalidation. Keep the old log intact.
     if(nested){
       const {h,entry,review}=nested
       const n=memo.points.length
       if(pt.i!==test.i||points[h]!==g.p||gates[h]!==entry||entry.backup!==memo||
          points.length!==h+3||test.i<=points.at(-1).i||memo.gates.length!==n||
          memo.review.removed.length!==n||memo.review.removed.some((i,j)=>i!==memo.points[j]?.i)||
          memo.inner.p!==memo.points.at(-1))return false
       if(n!==2){
         // The second attempted extension has just invalidated E,F. Require
         // the original four links and D's own new link on a separate prefix.
         if(n!==4||!options.outsideReview||local||!memo.review.outsideProof||
            !intact(g.p,pt)||review.removed.length!==2||review.why[pt.i]==null)return false
         const ref=study(rows.slice(0,t+1),{...options,outsideReview:false})
         const tail=ref.points.slice(-6),q=tail.at(-1)
         if(ref.gaps.length||tail.length!==6||chain.some((p,j)=>
           p.i!==tail[j].i||p.d!==tail[j].d||p.pivot!==tail[j].pivot||p.t!==tail[j].t)||
           q.t!==t||q.cross!==test.cross||q.z.k!==test.z.k||q.z.ready!==test.z.ready)return false
       }
       while(points.length>h+1){
         const e=points.pop()
         event(t,'重划，撤回试延',e)
         log.at(-1).successor=test.i;log.at(-1).newPrice=test.price
       }
       gates.length=h
     }
     if(replace){
       if(points.at(-1)!==replace||gates.at(-1)!==g)return false
       event(t,'重划，撤回试延',replace);points.pop();gates.pop()
     }
     splits.push({t,trial:memo.review.t,anchor:memo.review.anchor,tip:inner.p.i,
       restored:memo.points.map(p=>p.i),endpoint:test.i,zone:test.z.k,
       ...(nested?{superseded:nested.review.removed}:{}),
       reason:nested?(memo.points.length===4?'再次试延前恢复五段':'再次试延前恢复原三段'):replace?'价格刷新':pt?.i==null?'近端独立成段':pt.i!==test.i?'近端另有合格端点':'同级重划'})
     for(let h=0;h<memo.points.length;h++){
       const p=memo.points[h],entry=memo.gates[h]
       points.push({...p,t,kind:'三段重划',baseTurn:p.baseTurn??p.t,origin:p.origin??p.t})
       gates.push(entry);event(t,'重划',points.at(-1))
     }
     gates.push({...inner,peak:g.peak,attempt:t,...(tryEarly?{tryEarly:true}:{})});lastGate=gates.at(-1)
     test.kind=memo.points.length===2?'三段重划':'多段重划';points.push(test);event(t,'新增',test);gate=start(test)
     return true
   }
   // L15: distinguish the MA5 extremum of the incoming leg from the
   // MA5 starting extremum of the next leg. Never move a closed endpoint.
   function updateStart(t){
     const p=points.at(-1)
     if(!separate||!lastGate||!p?.touchRef||gate.p!==p||gate.backup||lastGate.backup||
        t<=p.t+1||p.ruleTurn==null||p.prior==null||gate.pending)return false
     const v=V[p.d],prev=p.exitPivot??p.i
     if(!turn(v,t)||between(p.i+1,t,j=>gt(v[j].u,v[p.i].u)||gt(v[j].m,v[p.pivot].m))>=0)return false
     let peak=prev
     for(let j=prev+1;j<t;j++)if(gt(v[j].m,v[peak].m))peak=j
     if(peak<=p.t||!gt(v[peak].m,v[prev].m)||between(peak+1,t-1,j=>!!turn(v,j))>=0)return false
     const moved={...p,exitPivot:peak,right:p.right??p.i+1,turnAt:t,t,kind:'保留价格端点，更新起始转折'}
     if(!intact(lastGate.p,moved))return false
     turnMoves.push({i:p.i,d:p.d,t,previous:p.t,peak,prior:p.prior,incoming:p.pivot,right:moved.right})
     event(t,'更新转折，撤回末端',p)
     points[points.length-1]=moved
     event(t,'替换',moved)
     log.at(-1).exitPivot=peak
     gate=start(moved)
     return true
   }
   function unwind(t){
     // Inspect the complete chain before changing any gate. A historical
     // break uncovered by backtracking is not a new turn on today's bar.
     const checks=[]
     let anchor=null
     for(let h=points.length-1;h>=0;h--){
       const e=points[h],v=V[e.d]
       let peak=e.pivot,first=-1
       for(let j=(e.origin??e.t)+1;j<=t;j++)if(gt(v[j].m,v[peak].m)){
         if(first<0)first=j
         peak=j
       }
       if(first<0){anchor={i:e.i,d:e.d,pivot:e.pivot,price:e.price};break}
       checks.push({i:e.i,d:e.d,price:e.price,t:e.t,pivot:e.pivot,first,peak})
     }
     if(!checks.length)return
     // A break in continuity is not permission to erase a completed
     // chain. Freeze its historical record; the new seed cannot bridge it.
     const keep=sealed(Math.max(0,points.length-checks.length-1))
     if(keep){
       const failed=points.pop()
       event(t,'MA5 创新，撤回末端',failed,failed.pivot)
       log.at(-1).reset=checks[0].peak
       // L15 pp64–65. The nearest remaining historical endpoint is
       // not necessarily a usable origin. Retain the failed MA5 tests
       // separately from any unbroken but more distant anchor.
       gaps.push({t,failed:failed.i,last:points.at(-1).i,checks,anchor,
         chain:keep.map(p=>p.i),first:checks[0].first})
       closed.push(...points)
       points.length=0;gates.length=0;lastGate=null;gate=null
       resume=t+1
       return
     }
     if(checks.length>1){
       const turn=gate.attempt
       const local=inspections.findLast(p=>p.t===turn&&p.d===gate.d)
       withdrawals.push({t,anchor,checks,cross:gate.cross>=0&&gate.cross<=t?gate.cross:null,
         turn:turn<0?null:turn,why:local?.why||{}})
     }
     for(const {peak} of checks){
       const e=points.pop()
       event(t,points.length?'MA5 创新，撤回末端':'MA5 创新，撤回起点',e,e.pivot)
       log.at(-1).reset=peak
       gate=gates.pop();lastGate=gates.at(-1)||null
       if(!gate)return
       gate.attempt=-1;gate.pending=null;gate.preTurn=null;gate.reported=false;gate.peak=peak
     }
     if(!gate)return
     const first=gate.firstSide!=null?gate.firstSide+1:gate.cross
     const v=V[gate.d],end=between(Math.max(first,gate.peak,gate.from+1),t,i=>!!turn(v,i))
     if(end<0||(gate.firstSide??gate.cross)<0)return
     const newTip=candidate(gate,end)
     gate.attempt=end
     if(refreshRule(v,gate.from,end,end,null)){
        if(end===t){gate.pending=newTip;deferrals.push({t,d:gate.d,prior:newTip.i});return}
        if(!shape(v,end))return
        const q=candidate(gate,end+1)
        if(q.i!==end)return
        Object.assign(newTip,q,{turnAt:end+1,ruleTurn:end,kind:'转折 K 兼极值后移'})
     }
     if(newTip.i==null)return
     let recovered=false,suffix=null,held=null
     if(t>newTip.t){
       const origin=newTip.t
       if(!local&&options.replayOrigin!==false){
         const dir=V[-newTip.d]
         const fresh=between(origin,t-1,j=>ge(dir[j].m,dir[t].m))<0
         const record={t,i:newTip.i,d:newTip.d,origin,fresh,ok:false}
         if(fresh){
           // Replay only the visible suffix, without the invalidated gates.
           // Rebuild inner segments at their own turn dates. Publish the
           // complete suffix atomically, and only at the recovery date.
           const shadow=replay(rows.slice(0,t+1),options,{...newTip})
           record.events=shadow.events
           if(shadow.ok){
             recovered=record.ok=true
             newTip.origin=origin
             suffix=shadow.links
             if(shadow.held){
               held=shadow.held
               const trialAt=held.review.t
               held.review={...held.review,trialAt,t}
               record.held={trialAt,points:held.points.map(p=>p.i)}
             }
             record.restored=suffix.map(({p})=>({i:p.i,t:p.t,d:p.d,ready:p.z.ready}))
           }
         }
         recoveries.push(record)
         if(!recovered)newTip.replayPending=true
       }
       newTip.baseTurn=origin;newTip.t=t;newTip.kind='断口回查'
     }
     if(newTip.t===end&&end===t&&splitLeg(gate,t,newTip))return
     points.push(newTip);event(t,'新增',newTip)
     gates.push(gate);lastGate=gate;gate=start(newTip)
     if(recovered){
       for(const {p,entry} of suffix){
         const link={...entry,p:points.at(-1)}
         const q={...p,origin:p.origin??p.t,baseTurn:p.baseTurn??p.t,t,kind:'恢复段内分段'}
         gates.push(link);lastGate=link
         points.push(q);event(t,'新增',q)
       }
       // The isolated prefix cannot know a future cross. Rebuild from the
       // real endpoint, then apply the peak proven on today's visible bar.
       gate=start(points.at(-1));gate.from=gate.p.origin;gate.peak=t
       if(held){
         // Keep the trial as a *withdrawn* candidate only. Nothing enters
         // points until splitLeg proves the new local leg on a later bar.
         held.gates[0]={...held.gates[0],p:gate.p}
         gate.backup=held
         reviews.push(held.review)
       }
     }
   }
   if(local){
     points.push(local);gate=start(local)
   }else if(use){
      const {i,t,d,pivot}=seed
      const p={i,t,d,pivot,price:d*V[d][i].u,kind:'早期候选',eligible:33}
      points.push(p);event(33,'起点',p);gate=start(p)
      const v=V[-d]
      if(test==='B'&&gt(v[33].m,v[33].s)){
         gate.firstSide=33

      }
      for(let j=t+1;j<33;j++)if(gt(v[j].m,v[gate.peak].m))gate.peak=j
   }
   for(let t=local?local.t+1:use?33:35;t<N;t++){
     if(!gate){
        for(const d of [1,-1]){
           const v=V[d];if(!turn(v,t))continue;
           const cross=between(resume,t-1,i=>v[i].cross);if(cross<0)continue;
           let i=t-1;while(i>=cross&&!(shape(v,i)&&edge(v,i)))i--;
           if(i<cross)continue;
           let pivot=i;
           for(let j=i+1;j<=t;j++)if(gt(v[j].m,v[pivot].m))pivot=j
           let seed={i,t,d,pivot,price:d*v[i].u,kind:'起始锚点',cross};
           const h=seedTurn
           if(h&&h.day===t-1&&h.d===d&&h.cross===cross&&i<h.at&&pivot<h.at&&turn(v,h.at)&&
             between(h.at+1,t,j=>!gt(v[j-1].m,v[j].m)||turn(V[-d],j)||gt(v[j].u,v[i].u))<0&&
             between(h.at,t-1,j=>!turn(v,j))<0){
             seed.baseTurn=h.at
             seed.origin=h.at
           }
           seedTurn=null
           points.push(seed);event(t,'起点',seed);gate=start(seed)
           if(seed.origin!=null)gate.from=seed.origin
           break
        }
        continue;
     }
      // L12: a special price refresh needs a complete right neighbour.
      if(!lastGate&&points.length===1){
        const old=points[0],v=V[old.d]
        if(gt(v[t].m,v[old.pivot].m)){
           event(t,'MA5 创新，撤回起点',old,old.pivot)
           // Isolated replay. Only a withdrawn, unconfirmed initial seed can
           // release the immediately preceding opposite turn. Never backdate publication.
           if(options.seedTurn36 && !closed.length && !gaps.length && !gate.pending && gate.attempt>gate.cross && gate.cross>=0)
             seedTurn={d:gate.d,day:t,at:gate.attempt,cross:gate.cross}
           points.pop();gate=null;continue
        }
      }
      if(lastGate){
        const h=lastGate,v=V[h.d],old=points.at(-1),j=t-1;
        const kind=j>=old.t&&gt(v[j].u,v[old.i].u)&&shape(v,j)&&
           !gt(v[t].m,v[h.peak].m)&&refreshRule(v,h.from,j,old.turnAt??old.baseTurn??old.t,old.i)
        if(kind){
           const test=candidate(h,t);
           if(test.i===j){
             test.baseTurn=old.baseTurn??old.t;
             test.kind=kind;test.ruleTurn=old.turnAt??old.baseTurn??old.t;test.turnAt=t;test.prior=old.i;
             if(options.structure38&&separate&&old.z?.k===test.z.k&&!old.z.visible&&old.left&&
                Math.abs(old.price-test.z.rail)<=EPS&&Math.abs(old.z.rail-test.z.rail)<=EPS&&
                v[old.i].m===v[old.pivot].m&&old.kind==='普通')test.touchRef=true
             if(splitLeg(h,t,test,old))continue
             event(t,'特殊刷新，撤回末端',old);points.pop();
             points.push(test);event(t,'替换',test);h.attempt=t;gate=start(test);continue
           }
        }
      }
      const before=gate.attempt
      const next=check(gate,t);
      if(traces)trace(gate,t,before,next)
     if(gate.backup&&(next||gate.attempt===t)&&splitLeg(gate,t,next))continue
     if(next&&!gt(V[gate.p.d][t].m,V[gate.p.d][beginPeak(gate.p)].m)){
       points.push(next);event(t,'新增',next);
       gates.push(gate);lastGate=gate;gate=start(next);continue
     }
     if(!next&&updateStart(t))continue
     if(!next&&extension(t))continue
     if(lastGate){
        const v=V[lastGate.d],old=points.at(-1);
        if(gt(v[t].m,v[lastGate.peak].m)&&lastGate.attempt>=0){
           unwind(t);
        }
     }
   }
   if(local){
     const links=points.slice(1).map((p,i)=>({p,entry:gates[i]}))
     function canCarry(m){
       if(options.carryTrial===false||links.length||!m?.review||!m.inner||!m.points?.length)return false
       const {review:r,points:s,gates:g,inner}=m
       if(s.length%2||g.length!==s.length||r.removed.length!==s.length||
          r.anchor!==local.i||r.d!==gate.d||r.t>=N-1||r.t<=local.t||
          inner.p!==s.at(-1)||inner.p.i!==r.tip||inner.d!==gate.d||
          inner.backup||inner.cross<0||inner.cross>r.t||r.cross!==inner.cross)return false
       const trial=log.find(e=>e.t===r.t&&e.type==='替换'&&e.i===r.endpoint)
       if(!trial||trial.z?.ready>r.t||!log.some(e=>e.t>r.t&&e.type==='MA5 创新，撤回末端'&&e.d===r.d))return false
       return s.every((p,i)=>{
         const prev=i?s[i-1]:local
         return p.i===r.removed[i]&&p.t<=r.t&&g[i]?.p===prev&&!g[i].backup&&intact(prev,p)
       })
     }
     const ok=!gaps.length&&points[0]===local&&gate?.p===points.at(-1)&&
       gate.d===-local.d&&gate.peak===N-1&&gate.attempt<0&&(!gate.backup||canCarry(gate.backup))&&!gate.pending&&!gate.preTurn&&
       links.every(({p,entry},i)=>entry?.p===points[i]&&!entry.backup&&intact(points[i],p))
     return {ok,links,held:ok?gate.backup:null,events:log.map(({t,type,i})=>({t,type,i}))}
   }
   if(closed.length)points.unshift(...closed)
   for(let i=1;i<points.length;i++)if(points[i].z)segments.push({from:points[i-1],to:points[i]});
   // Contradiction log: leave a shadow extreme visible even if a valid centre was absent.
   const conflicts=[];
   for(let j=1;j<points.length;j++){
     const p=points[j],v=V[p.d];
     if(!p.z)continue
     const boundary=gaps.find(b=>b.last===p.i)
     let best=p.i;
     for(let k=points[j-1].i+1;k<(boundary?.failed??points[j+1]?.i??N-1);k++)
       if(shape(v,k)&&edge(v,k)&&gt(v[k].u,v[best].u))best=k;
     if(best!==p.i){
       const w=inspections.find(x=>x.d===p.d&&x.why[best]);
       conflicts.push({i:best,d:p.d,price:p.d*v[best].u,vs:p.i,why:w?.why[best]||'更远极值。需复核转折时序、最近合规点与延伸'});
     }
   }
      // Recheck the local leg at the replay cutoff even while the provisional
   // long leg is still active. Preserve the original dated trial unmodified.
   const pending=gate?.backup||lastGate?.backup
   let openReview=null
   if(pending){
     const {review,inner,points:held}=pending
     const v=V[inner.d],end=N-1
     const localZones=zones(v,inner.d,inner.from,end,options.earlyRail==='wide',railOrigin(inner.p))
       .filter(z=>z.ready<=end&&z.k>inner.p.i&&!(z.until<=end))
     let peak=review.peak
     for(let j=review.t+1;j<=end;j++)if(gt(v[j].m,v[peak].m))peak=j
     // A rebound with no fresh extreme cannot replace the earlier turn.
     const lastTurn=peak===review.peak?-1:between(peak+1,end,j=>!!turn(v,j))
     const latest=localZones.at(-1)
     const zone=latest?{k:latest.k,ready:latest.ready,method:latest.method}:null
     const evidence=lastTurn<0?null:candidate({...inner,peak},lastTurn)
     const near={from:inner.from,peak,zone,lastTurn,grew:peak!==review.peak,
       endpoint:evidence?.i??null,held:held.map(p=>({i:p.i,d:p.d,price:p.price}))}
     openReview={...review,near}
   }

   // Preserve replay results, but never promote a bridge over an unresolved
   // break just because several starting windows generate the same path.
   for(const w of withdrawals){
     const edge=segments.find(s=>s.to.t>=w.t && s.from.i<w.t)
     if(edge)(edge.reviewAt??=[]).push(w.t)
   }
   // No local seed, however stable in isolation, resolves an older gap.
   // Keep observations in the replay, quarantined from the continuous path.
   const cut=gaps[0]?.t??Infinity
   for(const gap of gaps)if(gap.t>cut)gap.virtual=true
   const virtualPoints=points.filter(p=>p.i>cut)
   const virtualSegments=segments.filter(s=>s.from.i>cut)
   for(const p of virtualPoints)p.virtual=true
   for(const s of virtualSegments)s.virtual=true
   for(const e of log)if(e.t>cut)e.virtual=true
   return {...(traces?{traces}:{}),...(test?{early}:{}),...(guard?{decisions}:{}),...(options.trackBeforeCross?{observations}:{}),boundaryTurns,a,
     points:gaps.length?points.filter(p=>p.i<cut):points,
     segments:gaps.length?segments.filter(s=>s.to.i<cut):segments,
     allPoints:points,allSegments:segments,virtualPoints,virtualSegments,
     log,deferrals,inspections,conflicts,reviews,withdrawals,splits,protectedRuns,gaps,rejectedSplits,recoveries,references,turnMoves,
     pendingReview:openReview&&{...openReview,active:!gate?.backup},
     waiting:gate&&{from:gate.from,d:gate.d,...(gate.firstSide!=null?{cross:null,firstSide:33}:{cross:gate.cross}),z:zones(V[gate.d],gate.d,gate.from,N-1,options.earlyRail==='wide',railOrigin(gate.p)).filter(q=>!q.until).map(u=>atZone(u,N-1))}}
 }
 function verifyPair(rows,begin,end,lo,hi,options={}){
    if(!(lo>0&&hi>lo&&begin>=33&&begin<end&&end+1<rows.length))throw Error('请检查中枢上下轨、端点顺序和前后数据。');
    let a=prepare(rows),up=project(a,1),down=project(a,-1);
    return [1,-1].map(d=>{
       const v=d===1?up:down,w=d===1?down:up;
       const left=outside(w,begin,d===1?-lo:hi),right=outside(v,end,d===1?hi:-lo);
       let cross=between(begin+1,end,i=>v[i].cross);
       return {d,left,right,cross,three:extreme(w,begin)&&extreme(v,end),edges:edge(w,begin)&&edge(v,end),
          sides:gt(w[begin].u,d===1?-lo:hi)&&terminalSide(v[end].u,d===1?lo:-hi,d===1?hi:-lo,options.structure38)}
    })
 }
 // Reconstruct each event at its own date. New endpoints can only add a
 // trailing group, and a retraction can affect only its trailing groups.
 return {terminalSide,railPair,bodyRole,lineChoice,study,prepare,project,extreme,edge,turn,verifyPair,measure,zones,refreshRule,cent}
})()
if(typeof module!=='undefined')module.exports=LineEngine

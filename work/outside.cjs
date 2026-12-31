const fs=require('fs'),assert=require('node:assert/strict'),{market,cents,prior,opt}=require('./start-check.cjs'),E=require('./seg39')
const settings={...opt,earlyRail:'wide'}
const read=f=>fs.readFileSync(__dirname+'/'+f,'utf8')
const items=read('../outputs/第39版全市场差异.csv').split('\r\n').slice(1).map(l=>l.slice(1,-1).split('","')).filter(r=>r[8]).map(([k,name,,,,,,,gap])=>({k,name,gap}))
const source=read('seg39.js')
const needle='if(keep){'
assert.equal(source.split(needle).length,2)
const code=source.replace(needle,'if(keep && !(!local && anchor && !gaps.length && t===options.probeAt && anchor.i===options.probeFrom)){')
const B=new Function(code+'\nreturn LineEngine')()
function scan(b){
 const x=E.study(b,settings),g=x.gaps[0],d=i=>b[i]?.time
 if(!g)return {x,d}
 let anchor=x.points.find(p=>p.i===g.anchor?.i),first,final,q,s
 if(anchor){
   s=B.study(b,{...settings,probeAt:g.t,probeFrom:anchor.i})
   first=s.log.find(p=>p.t>=g.t&&p.i>g.failed&&p.z)
   q=s.segments.find(l=>l.from.i===anchor.i)
   final=q?.to
 }
 return {x,g,d,anchor,first,final,s}
}
module.exports={items,scan,settings,E,B}
if(require.main===module)for(const {k,name} of items){
 const raw=market.initial(k).rows,h=prior(k,raw),b=cents(raw)
 const row=b=>{
 let {g,d,anchor:p,first:f,final:q,s}=scan(b)
 return !g?'无':!p?'无参照':[(p.z?'':'临')+d(p.i),d(f?.i)||'—',d(q?.i)||'—',s.gaps.length?'二断':''].join(' ')
 }
 console.log(k,name,row(b),' | ',h?row(cents(h.added).concat(b)):'缺')
}

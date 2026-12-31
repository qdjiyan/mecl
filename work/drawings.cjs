'use strict'
// Compare dated drawings with V44. Never turn a drawing or a model output into a label.
const fs=require('node:fs'),path=require('node:path'),z=require('node:zlib'),assert=require('node:assert/strict')
const E=require('./seg44'),overlay=require('./overlay39'),{market,prior,opt}=require('./start-check.cjs')
const quotes=require('./quotes44.json'),settings={...opt,earlyRail:'wide'}
const root=path.resolve(__dirname,'..'),dir=path.join(root,'results')
fs.mkdirSync(dir,{recursive:true})
const args=process.argv.slice(2),target=args.find(s=>/^[0-9A-Za-z]{6}$/.test(s))
const file=args.find(s=>s.endsWith('.gz'))||path.join(root,'validation/drawings.jsonl.gz')
const docs=z.gunzipSync(fs.readFileSync(file)).toString().trimEnd().split('\n').map(s=>JSON.parse(s))
const archive=docs.filter(d=>!target||d.code===target)
assert(archive.length,'找不到该标的的画线记录')
const day='16384_C09C8'
const total={symbols:new Set(archive.map(d=>d.market+'_'+d.code)).size,layers:archive.length,objects:0,visible:0,notes:0,tools:{},dailyLines:0,possibleOnly:0,counts:{}}
const inc=(o,k,n=1)=>o[k]=(o[k]||0)+n
const cols=['期末实线','历史实线','同端虚线','仅待合检','仅试画','未见同端连接','缺终点日历','无固定样本','样本外','其他线型','同日标记']
const summary=[['市场','代码','简称','全部对象','可见日线段','矩形','文字备注','日线实线','日线虚线','待证候选终点',...cols]]
const audit=[['市场','代码','简称','图层','工具','可见','线型码','颜色','锚点','起日','止日','起始绘图价','末端绘图价','相隔K数','止日依据','仅推测日期','备注','V44对照','首次查到同端实线','局部说明','线型对照']]
const cell=t=>'"'+String(t??'').replace(/^[=+@\t\r]/,"'$&").replaceAll('"','""')+'"'
const csv=rows=>'\ufeff'+rows.map(r=>r.map(cell).join(',')).join('\r\n')+'\r\n'
const states={}
for(const d of archive){
 const {market:m,code:k,name,objects,layer}=d
 const row=states[m+'_'+k]??={m,k,name,all:0,ln:0,rect:0,notes:0,solid:0,dash:0,maybe:0,results:{}}
 const daily=layer===day
 let a,x,y,D,index
 if(daily&&quotes[k]&&['17','33'].includes(m)){
  a=(prior(k)?.added||[]).concat(market.initial(k).rows);D=i=>a[i]?.time
  index=new Map(a.map((r,i)=>[r.time,i]))
  x=E.study(a,settings);y=overlay(E,x)
 }
 for(const r of objects){
  total.objects++;row.all++;inc(total.tools,r.tool||'未命名')
  if(r.show)total.visible++
  if(r.tool==='矩形')row.rect++
  if(r.note){total.notes++;row.notes++}
  const [u,v]=r.points
  let state='',first='',reason='',style=''
  if(daily&&r.tool==='线段'&&r.show){
   total.dailyLines++;row.ln++
   if(r.style==='0')row.solid++
   if(r.style==='1')row.dash++
   if(v?.possibleDate){total.possibleOnly++;row.maybe++}
   if(!['0','1'].includes(r.style))state='其他线型'
   else if(!a)state='无固定样本'
   else if(!v?.date)state='缺终点日历'
   else{
    const [p,q]=[u.date,v.date].sort()
    if(p===q)state='同日标记'
    else if(!index.has(p)||!index.has(q))state='样本外'
    else{
     const same=l=>D(l.from.i)===p&&D(l.to.i)===q
     const edge=y.edges.find(l=>D(l.p.i)===p&&D(l.q.i)===q)
     const solid=x.segments.find(same)
     for(const e of x.log){
      if(D(e.i)!==q||!e.z||D(e.t)<q)continue
      if(E.study(a.slice(0,e.t+1),settings).segments.some(same)){first=D(e.t);break}
     }
     if(solid)state='期末实线'
     else if(first)state='历史实线'
     else if(edge?.virtual)state='仅试画'
     else if(edge?.reason==='局部条件待合检')state='仅待合检'
     else if(edge&&!edge.solid)state='同端虚线'
     else state='未见同端连接'
     reason=edge?.reason||''
     if(['期末实线','同端虚线'].includes(state)){
      style=(r.style==='0')===(state==='期末实线')?'期末同型':'期末异型'
      inc(total,style)
     }
    }
   }
   inc(row.results,state);inc(total.counts,state)
  }
  audit.push([m,k,name,layer,r.tool,+r.show,r.style,r.color,r.anchor,u.date,v?.date,u.y,v?.y,v?.offset,v?.source,v?.possibleDate,r.note,state,first,reason,style])
 }
}
for(const r of Object.values(states)){
 assert.equal(r.ln,cols.reduce((s,c)=>s+(r.results[c]||0),0))
 summary.push([r.m,r.k,r.name,r.all,r.ln,r.rect,r.notes,r.solid,r.dash,r.maybe,...cols.map(c=>r.results[c]||0)])
}
const tag=target||'all'
fs.writeFileSync(path.join(dir,tag+'-objects.csv'),csv(audit))
fs.writeFileSync(path.join(dir,tag+'-summary.csv'),csv(summary))
fs.writeFileSync(path.join(dir,tag+'-stats.json'),JSON.stringify(total,null,2)+'\n')
console.log(total)
if(!target&&!args.length&&fs.existsSync(path.join(root,'validation/stats.json'))){
 assert.deepEqual(total,require('../validation/stats.json'))
 assert.equal(csv(summary).replaceAll('\r',''),fs.readFileSync(path.join(root,'validation/summary.csv'),'utf8').replaceAll('\r',''))
}
if(target)console.log('结果见 results/'+tag+'-objects.csv')

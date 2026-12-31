const fs=require('fs'),assert=require('node:assert/strict'),m={}
const doc={getElementById:id=>m[id]??={id,style:{},checked:true,value:id==='rule'?'44':'85',clientWidth:1210},addEventListener(){},querySelectorAll(){return []}}
let src=fs.readFileSync('../outputs/第44版全市场复核.html','utf8')
let js=[...src.matchAll(/<script>([\s\S]*?)<\/script>/g)].map(v=>v[1]).join('\n')
const run=new Function('document','window','location',js.replace('load(Object.hasOwn(market','return load(Object.hasOwn(market')+'.then(()=>({load,render}))')
;(async()=>{
 const {load}=await run(doc,{}, {hash:''})
 await load('002823');assert(m.chart.innerHTML.includes('2025-03-21/2025-04-11'));assert(m.dates.innerHTML.includes('2025-11-13'));for(let k of ['000069','000751','000403','000031','000032','000931','603089','603868','300993','300380','300333','002142']){
 await load(k)
 const row=require('./candles42.json').find(t=>t.k===k)
 if(row)assert(m.chart.innerHTML.includes(row.start+'/'+row.end),k)
 if(['000069','000751'].includes(k))assert(m.review414.innerHTML.includes('同价'),k)
 assert(!/NaN|undefined/.test(m.chart.innerHTML))
 console.log(k,m.day.value,m.stats.textContent)
 m.rule.value='39';m.rule.onchange();m.rule.value='44';m.rule.onchange()
 }
})()


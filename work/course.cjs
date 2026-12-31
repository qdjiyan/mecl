'use strict'
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict')
const root=path.resolve(__dirname,'../course')
const norm=s=>s.normalize('NFKC').toLowerCase().replace(/\s+/g,'').replaceAll('延申','延伸')
const args=process.argv.slice(2)
const check=args.includes('--check')
const all=args.includes('--all')
const terms=args.filter(t=>!t.startsWith('--'))
const lecture=terms.find(t=>/^L\d{1,2}$/i.test(t))
const time=terms.find(t=>/^\d\d:\d\d:\d\d$/.test(t))
const words=terms.filter(t=>t!==lecture&&t!==time).map(norm)
const ids=Array.from({length:53},(_,i)=>'L'+String(i+1).padStart(2,'0'))
const id=lecture?'L'+lecture.slice(1).padStart(2,'0'):null
const files=['guide.md','media/README.md','cases/README.md','../validation/corrections.md','../规则与判例.md','../任务表.md',...ids.map(k=>k+'.md'),'checks.md']
const matches=[]
let spans=0,questions=0,corrections=0
if(!terms.length&&!check){
 console.log('node work/course.cjs [L09] [00:37:12] [关键词 ...] [--all] | --check')
 process.exit(0)
}
function valid(t){return /^[0-3]\d:[0-5]\d:[0-5]\d$/.test(t)}
if((id&&!ids.includes(id))||(time&&!valid(time)))throw Error('请检查讲次或时码')
for(const file of files){
 const isLesson=/^L\d\d\.md$/.test(file)
 const content=fs.readFileSync(path.join(root,file),'utf8')
 const duration=isLesson?content.match(/原片 (\d\d:\d\d:\d\d)/)[1]:null
 const lines=content.split(/\r?\n/)
 for(const [idx,line] of lines.entries()){
  if(!line.trim()||line.startsWith('|---'))continue
  const range=line.match(/^\|(\d+)\|(\d\d:\d\d:\d\d)–(\d\d:\d\d:\d\d)\|/)
  const q=line.match(/^\|(\d+)\|(\d+)\|(\d\d:\d\d:\d\d)\|/)
  if(isLesson){
   if(range){assert(valid(range[2])&&valid(range[3])&&range[2]<range[3]&&range[3]<=duration,file+' '+line);spans++}
   if(q){assert(valid(q[3])&&q[3]<=duration,file+' '+line);questions++}
   if(line.includes('**V44 更正**'))corrections++
  }
  if(check)continue
  if(id&&file!==id+'.md'&&!(file==='checks.md'&&line.includes('['+id+']')))continue
  if(time&&!(isLesson&&((range&&range[2]<=time&&(time<range[3]||time===range[3]&&time===duration))||q&&time===q[3])))continue
  if(!words.every(w=>norm(line).includes(w)))continue
  const from=path.relative(path.dirname(root),path.join(root,file)).split(path.sep).join('/')
  matches.push(from+':'+(idx+1)+'  '+line.replaceAll('&#124;','｜').replaceAll('&amp;','&').replaceAll('&lt;','<').replaceAll('&gt;','>'))
 }
}
if(check){
 assert.deepEqual([spans,questions,corrections],[3751,2214,5])
 console.log('53 讲 · '+spans+' 个时段 · '+questions+' 道复习题 · '+corrections+' 处 V44 更正')
}else{
 console.log('命中 '+matches.length+' 条'+(!all&&matches.length>20?'，显示前 20 条，追加 --all 查看全部':''))
 for(const m of all?matches:matches.slice(0,20))console.log(m)
}

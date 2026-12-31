const fs=require('fs'),assert=require('node:assert/strict')
const f='if(ge(line,floor)&&ge(cap,line))pairs.push',s=fs.readFileSync(__dirname+'/seg39.js','utf8')
assert.equal(s.split(f).length,2)
module.exports=new Function(s.replace(f,'if(ge(cap,floor)&&ge(q.b,floor)&&ge(cap,q.a))pairs.push')+'; return LineEngine')()

const {spawnSync}=require('node:child_process')
const scripts=['build','review17','test44','verify44','check44','answers']
if(process.argv.includes('--full')) scripts.push('batch44','drawings')
for(const script of scripts) {
  const result=spawnSync(process.execPath,[script+'.cjs'],{cwd:__dirname,stdio:'inherit'})
  if(result.error) throw result.error
  if(result.status!==0) process.exit(result.status??1)
}
console.log('V44 verification passed.')

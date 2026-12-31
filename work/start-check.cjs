'use strict'
const quotes=require('./quotes44.json'),{gunzipSync}=require('node:zlib')
const opt={structure38:true,outsideReview:true,guardBeforeCross:true}
const load=k=>gunzipSync(Buffer.from(quotes[k][4],'base64'))
const decode=k=>JSON.parse(load(k)).map(([t,o,h,l,c])=>({
 time:String(t).replace(/^(....)(..)(..)$/, '$1-$2-$3'),o:o/100,h:h/100,l:l/100,c:c/100
}))
const market={initial(k){return {rows:decode(k).slice(quotes[k][1])}}}
const prior=k=>quotes[k][1]?{added:decode(k).slice(0,quotes[k][1])}:undefined
// quotes44 already holds the rounded data in integer cents
const cents=rows=>rows.map(r=>({...r}))
module.exports={market,prior,cents,opt}

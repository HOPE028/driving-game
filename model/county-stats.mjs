// Run from the project root with node model/county-stats.mjs.
// Count the top preset one plot at a time, before occlusion or frustum
// tests. Do not load the WebGL scene or retain geometry for an entire city.
import {registerHooks} from 'node:module'
import {readFileSync} from 'node:fs'
import {gunzipSync} from 'node:zlib'
const base=new URL('../',import.meta.url).href
const hook=registerHooks({resolve(id,c,next){
  if(id!=='three')return next(id,c)
  return {url:base+'vendor/three.module.min.js',shortCircuit:true}
}})
const {county}=await import(base+'gotham-county.js')
const {landmarks}=await import(base+'gotham-geography.js')
const {landmark,entrance,distantLandmark,observationWheel}=await import(base+'gotham-landmarks.js')
const {parcels}=await import(base+'gotham-lots.js')
const {skyline,frontage,silhouette}=await import(base+'gotham-skyline.js')
const {doorstep}=await import(base+'gotham-fronts.js')
const {Batch}=await import(base+'scenery.js')
const {streets}=await import(base+'city-scenery.js')
const {exteriors}=await import(base+'gotham-addresses.js')
hook.deregister()

const b={max:true,ultra:true,fabric:true,wheel:observationWheel({value:0}),spill(){},solid(){},
  halo:(p,r,c,n)=>b.bloom.quad(p,p,p,p,c,[-r,-r,r,r],n),
  // Max+ emits one quad per character and a margin at either end.
  caption(f,site,y,d,w){
    for(let i=0;i<site.name.length+2;i++)f.wall(b.boards,0,y,d,w,w/12)
  }}
const keys=('walk city metal props lights relief posters signs boards spray panes ashlar contact road '+
  'paint rubber sand fascia lawn hardware pylons loose bloom beacon').split(' ')
for(const key of keys)b[key]=new Batch(key)
b.frame=streets(b)
function countVenue(){
  let total=0
  for(const key of keys){
    const m=b[key]
    if(!m.pos.length)continue
    total+=m.indices?m.indices.length/3:m.pos.length/6
    m.pos.length=m.tints.length=m.coords.length=0
    m.indices=m.parts=null
    m.perCorner=false
  }
  return total
}

function report(group,rows,columns=['skyline','shell','form','shop','full']){
  const data={}
  for(const k of columns){
    const x=rows.map(o=>o[k]).sort((a,b)=>a-b)
    const sum=x.reduce((a,b)=>a+b,0)
    data[k]={mean:+(sum/x.length).toFixed(2),median:x[Math.floor(x.length*.5)],p95:x[Math.ceil(x.length*.95)-1],max:x.at(-1)}
  }
  console.log(group,rows.length)
  console.table(data)
}

const special=[]
for(const site of landmarks){
  distantLandmark(b,site)
  const skyline=countVenue()
  landmark(b,site)
  const shell=countVenue()
  entrance(b,site,true)
  const trim=countVenue()
  const model=exteriors.includes(site.kind)
    ?gunzipSync(readFileSync(new URL('models/county/'+site.kind+'.bin',base))).readUInt32LE(8)/3:0
  special.push({name:site.name,skyline,shell,model,full:shell+trim+model})
}
report('Landmarks and custom sites',special,['skyline','shell','full'])
console.table(special.toSorted((a,b)=>b.full-a.full).slice(0,6))

// The ordinary streets author quads only. Count at the source so that
// reporting the distribution needs no vertex arrays, textures or browser.
let triangles=0
const tally={quad(){triangles+=2}}
for(const key of keys)b[key]=tally
const net=county.network,tiles=new Map()
for(const street of net.streets)for(const p of street.line){
  const x=Math.floor(p.x/240),z=Math.floor(p.z/240)
  for(let i=x-1;i<=x+1;i++)for(let j=z-1;j<=z+1;j++)tiles.set(i+65536*j,[240*i+120,240*j+120])
}
const records=[]
for(const [x,z] of tiles.values())for(const lot of parcels(net,x,z,240)){
  triangles=0
  if(lot.height>=19)silhouette(b,lot)
  const far=triangles
  triangles=0
  skyline(b,lot)
  const shell=triangles
  if(!lot.inner)frontage(b,lot,true)
  const form=triangles
  doorstep(b,lot,'street')
  const shop=triangles
  doorstep(b,lot,'fine')
  records.push({skyline:far,shell,form,shop,full:triangles,inner:!!lot.inner,brand:lot.brand!=null})
}
console.log('Cumulative triangles per building. The skyline replaces the shell. Low buildings may have no skyline.')
report('All ordinary',records)
report('Street',records.filter(l=>!l.inner))
report('Inner',records.filter(l=>l.inner))
report('Retail',records.filter(l=>l.brand))
report('All buildings and landmarks',[...records,...special],['full'])

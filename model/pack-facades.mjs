// node model/pack-facades.mjs <local directory containing the source GLBs> [--plus]
// Compose materials, not whole building images. Each bay is a separate
// repeating surface. Alpha stores where room lighting can shine through.
import {mkdirSync,writeFileSync} from 'node:fs'
import {join} from 'node:path'
import {carve} from './carve-facades.mjs'
import {readBuilding,elevation,rgba,webp} from './building-source.mjs'

const dir=process.argv[2]
if(!dir)throw Error('Supply the local model directory')
const plus=process.argv.includes('--plus'),scale=plus?2:1
const tile=512*scale,size=tile*4
const wall=Buffer.alloc(size*size*4)
const source=name=>readBuilding(join(dir,name+'.glb'))
function sheet(name,tex,width=1024,height=width){
  const src=source(name)
  try{return {pixels:rgba(src.image(tex),width,height),width,height}}
  finally{src.close()}
}
function projection(name,x,y,w,h){
  const src=source(name)
  try{
    return elevation(src,{x,y,w,h,width:1536*scale,height:2272*scale,resolution:1536*scale})
  }finally{src.close()}
}

const clamp=(v,k=1)=>Math.min(k,Math.max(0,v))
const rect=(x,y,X,Y)=>(u,v)=>u>x&&v>y&&u<X&&v<Y?1:0
function draw(id,img,crop,mask,{extent=[0,0,1,1],tone=[1,1,1],repeat=false}={}){
  const [a,b,c,d]=crop,[x,y,X,Y]=extent
  const {pixels,width,height}=img
  const channel=(u,v,i)=>pixels[(clamp(Math.floor(v),height-1)*width+clamp(Math.floor(u),width-1))*4+i]
  for(let j=0;j<tile;j++)for(let k=0;k<tile;k++){
    const u=(k+.5)/tile,v=(j+.5)/tile
    if(u<x||u>=X||v<y||v>=Y)continue
    const p=(u-x)/(X-x),q=(v-y)/(Y-y)
    let du=a+p*(c-a),dv=b+q*(d-b)
    if(repeat){du-=Math.floor(du);dv-=Math.floor(dv)}
    const s=du*width-.5,t=dv*height-.5
    const l=s-Math.floor(s),m=t-Math.floor(t)
    const i=((Math.floor(id/4)*tile+j)*size+id%4*tile+k)*4
    for(let z=0;z<3;z++){
      const A=channel(s,t,z)*(1-l)+channel(s+1,t,z)*l
      const B=channel(s,t+1,z)*(1-l)+channel(s+1,t+1,z)*l
      wall[i+z]=clamp((A*(1-m)+B*m)*tone[z],255)
    }
    const value=mask?.(p,q,wall[i],wall[i+1],wall[i+2])||0
    // Leave 96 alpha levels for the darkest stone after browser premultiplication.
    wall[i+3]=96+159*clamp(value)
  }
}
const cut=(x,y,w,h,W,H=W)=>[x/W,y/H,(x+w)/W,(y+h)/H]
const photo=(name,i,w=1024,h=w)=>sheet(name,i,w*scale,h*scale)
const glow=(mask,threshold=34)=>(u,v,r,g,b)=>mask(u,v)*clamp((g+b-2*threshold)*.027)

// Two limestone sections, one with a full-height lintel and the other
// with a wrought-iron balcony. Crop past the return, before the next bay.
{
  const a=projection('fachada_crtr_new_york',.305,6.5,9.5,13)
  const area=(x,y,w,h)=>cut(x,y,w,h,384,568)
  draw(0,a,area(48,192,94,108),glow((x,y)=>rect(.34,.34,.67,.86)(x,y)&&Math.abs(x-.50)>.024&&Math.abs(y-.47)>.013&&Math.abs(y-.61)>.013&&Math.abs(y-.73)>.013?1:0,38))
  draw(8,a,area(45,302,94,140),glow((x,y)=>rect(.29,.3,.69,.85)(x,y)&&Math.abs(x-.494)>.02&&Math.abs(y-.51)>.012&&Math.abs(y-.65)>.012?1:0,39))
}
{
  const a=projection('fachada_gohyard',-2.49,4.602,4.5,9.2)
  draw(6,a,cut(96,177,163,216,384,568),glow((x,y)=>{
    const a=(x-.507)/.301,b=(y-.47)/.156
    return Math.abs(a)<1&&y<.912&&(y>.47||a*a+b*b<1)?1:0
  },88))
  // Keep the street number unique to the full frontage.
  draw(6,a,cut(14,179,51,33,384,568),null,{extent:[.236,0,.765,.192]})
  draw(11,a,cut(7,11,108,147,384,568),glow(rect(.34,.218,.814,.761),91))
}

// John Constantine's original sash windows and the worn courses in the
// revised model are separate sources, aligned here at half-brick joints.
{
  const fix='ny_building_fixed'
  const sash=photo('ny_building',2,1536),weathered=photo(fix,21)
  const brick=photo(fix,9,1024,512)
  draw(1,brick,[0,0,.93,1.66],null,{repeat:true,tone:[.86,.82,.8]})
  draw(1,sash,cut(74,128,61,126,400),glow(rect(.14,.125,.875,.901),47),{extent:[.242,.163,.758,.831]})
  draw(9,weathered,[.121,.095,.89,.932],null,{tone:[.89,.84,.83]})
  draw(9,sash,cut(7,310,47,84,400),glow(rect(.123,.14,.84,.932),50),{extent:[.175,.154,.698,.84]})
  draw(15,weathered,[0,0,.98,.98],null,{tone:[.71,.74,.81]})
  draw(15,sash,cut(137,149,115,94,400),glow((u,v)=>
    (u>.245&&u<.41||u>.61&&u<.78)&&v>.16&&v<.71?1:0,42),{extent:[.056,.17,.944,.913]})
}
{
  const house=photo('house_low-poly_v1.02',1)
  draw(2,house,cut(6,30.7,57,29.05,265),glow((x,y)=>rect(.23,.1,.788,.719)(x,y)&&Math.abs(x-.5)>.024&&Math.abs(y-.58)>.018?1:0,64))
  draw(10,house,cut(91,88.5,82.2,28.9,265),glow(rect(.40,.54,.614,.879),29))
}
{
  const id='super_low-poly_background_buildings'
  const sheet=(t,w=1024)=>photo(id,t,w)
  const slot=sheet(7)
  draw(3,slot,[0,0,.5,1/3],(u,v,r,g)=>u>.086&&u<.917&&(v>.34&&v<.85||v>.15&&v<.205)&&g>17?1:0)
  draw(4,sheet(19),cut(9,90,75,88,520),(u,v,r,g)=>u>.17&&u<.827&&v>.208&&v<.853&&g>46?1:0)
  draw(5,sheet(0),cut(0,169,260,260,520),(u,v,r,g)=>u>.093&&u<.902&&v>.25&&v<.744&&g<54&&Math.abs(u-.5)>.018?1:0)
  draw(7,sheet(10),[0,0,.5,.5],(u,v,r,g)=>u>.28&&u<.735&&v>.22&&v<.862&&g<31?1:0)
  draw(12,sheet(21),cut(39,52,65,104,520),(u,v,r,g)=>u>.2&&u<.795&&v>.12&&v<.893&&g<74?1:0)
  draw(13,sheet(16),cut(39,52,65,104,520),(u,v,r,g)=>u>.2&&u<.795&&v>.12&&v<.893&&g<72?1:0)
  draw(14,sheet(20),cut(36.6,50,34.6,31.4,165),glow(rect(.33,.19,.692,.696),64))
}

mkdirSync('textures/county',{recursive:true})
if(plus)carve(wall,tile)
writeFileSync('textures/county/'+(plus?'bays-4k':'bays')+'.webp',webp(wall,size,size,plus?91:93))

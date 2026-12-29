import {watersideTower} from './gotham-crowns.js'
import {wallMap} from './gotham-facades.js'
import {windowPanel} from './gotham-art.js'

const smoke=0x414b5b,stone=0x90897d,iron=0x303744,copper=0x867554,brass=0xc79654
const both=[-1,1]
const red=0xff4325,ice=0xacdeff,lamp=0xffcd7c
const tau=2*Math.PI

function drum(b,f,lot,close){
  const {width,depth,baseHeight:y,height:h,profile,seed}=lot
  const w=width*.46,d=depth*.46
  const n=profile.plant?32:24
  const at=(i,Y,k=1)=>f.at(Math.sin(tau*i/n)*w*k,Y,-Math.cos(tau*i/n)*d*k)
  const count=profile.stories-profile.podium
  // One bay per sector, with continuous floor heights on the whole drum.
  const top=f.at(0,h,0)
  for(let j=0;j<n;j++){
    const a=at(j,h),c=at(j+1,h)
    b.city.quad(at(j,y),at(j+1,y),c,a,lot.tone,
      b.fabric?wallMap(profile.plant?4:12,1,count,seed+j):windowPanel(5,.125,count/8,seed,j*.125),.87)
    if(close)b.props.quad(a,c,top,top,smoke)
    if(j%4===0)b.lights.quad(at(j,h-.5,1.031),at(j+1,h-.5,1.031),
      at(j+1,h-.29,1.031),at(j,h-.29,1.031),ice)
    if(!close)continue
    for(const Y of [y+.05,h-.6])b.metal.quad(at(j,Y,1.024),at(j+1,Y,1.024),
      at(j+1,Y+.61,1.024),at(j,Y+.61,1.024),stone)
    if(j%2===0)b.metal.quad(at(j,y,1.01),at(j+.064,y,1.01),
      at(j+.064,h,1.01),at(j,h,1.01),smoke)
  }
  if(profile.plant)penthouse(b,f,0,h,0,w,d,profile.plant,close)
}

function penthouse(b,f,x,y,z,w,d,h,close){
  const mat=b.metal
  f.box(x,y+h/2,z,w,h,d,smoke,mat)
  f.box(x,y+h,z,w+.4,.39,d+.38,stone,mat)
  for(const dir of both){
    f.wall(b.lights,x+dir*w*.41,y+h+2.48,z,.39,.33,undefined,red)
    if(!close)continue
    for(let j=0;j<6;j++)f.wall(mat,x,y+.54+j*h*.123,z+dir*(d*.5+.066),w-.39,.16,undefined,iron)
    f.box(x+dir*w*.41,y+h+1.19,z,.137,2.44,.137,dir>0?stone:smoke,mat)
  }
}

// Measured roof breaks of the supplied East River blocks. The two
// recesses are 3.2 m and 2.8 m on the original towers, 1.8 m on flats.
export function steppedRoof(b,f,lot,close,tier){
  const {profile:p,width,depth,height,baseHeight:y,seed,tone,kind}=lot
  if(lot.towerPlan)return watersideTower(b,f,lot,close)
  if(p.group==='round')return drum(b,f,lot,close)
  const middle=p.middle?y+p.pitch*p.middle:height
  const inset=p.middle?3.2:1.8
  const skin=b.fabric?lot:null
  const out=p.middle?0:lot.seed%3-1
  function block(Y,H,step,index){
    const w=width*(1-2*step/p.width),d=depth*(1-2*step/p.depth)
    const z=out*(depth-d)*.36
    const [x,,Z]=f.at(0,0,z)
    const t=b.frame(x,Z,lot.rx,lot.rz)
    tier(b,t,Y,w,d,H-Y,kind,seed+index*971,close,tone,null,skin)
    if(p.middle)for(const sign of both){
      t.wall(b.lights,0,H-.39,sign*(d/2+.13),w-.27,.14,undefined,seed%2?lamp:ice,.85)
    }
    if(close){
      t.box(0,H-.05,0,w+.46,.3,d+.46,stone,b.metal)
      if(p.middle){
        const rise=H-Y
        // Separate piers at the corners. A single full-depth plate here
        // would bury both end elevations behind solid concrete.
        for(const sign of both){
          for(const dir of both)t.box(sign*(w*.5-.09),(H+Y)*.5,dir*(d*.5-.09),.44,rise,.44,smoke,b.metal)
        }
        const steps=Math.round(rise/p.pitch),bands=seed%3+4
        for(let j=bands;j<steps-1;j+=bands){
          const y=Y+j*p.pitch
          t.box(0,y,0,w+.37,.46,d+.37,seed%2?iron:smoke,b.metal)
        }
        if(index===2&&seed%3===1)for(const sign of both){
          for(let j=0;j<3;j++)t.box(sign*(w*.5-.33-j*.44),H-5,0,.175,12,d+.59,copper,b.metal)
        }
      }
    }
    return {w,d}
  }
  block(y,middle,inset,1)
  if(!p.middle)return
  const {w,d}=block(middle,height,inset+2.8,2)
  penthouse(b,f,0,height,0,w*.63,d*.63,p.plant,close)
}

function slabOffice(b,f,lot,close){
  const {width:w,depth:d,height:h}=lot
  f.box(0,h+.48,0,w+.63,1.14,d+.64,stone,b.metal)
  penthouse(b,f,w*.16,h+.86,d*.07,w*.36,d*.52,lot.profile.plant,close)
  for(const dir of both)f.wall(b.lights,0,h+.3,dir*(d*.5+.37),w*.86,.117,undefined,lamp)
  if(!close)return
  // Match the five long banks of glass and three short banks, including
  // the return across the recessed entrance. Keep the glazing unobscured.
  for(const dir of both){
    for(let j=0;j<=5;j++){
      const u=w*(j/5-.5)
      f.box(u,h*.5,-dir*(d*.5+.12),j===0||j===5?.58:.32,h,.52,stone,b.metal)
    }
    for(let j=1;j<3;j++)f.box(dir*(w*.5+.13),h*.5,d*(j/3-.5),.57,h,.29,stone,b.metal)
  }
  f.box(-w*.27,h+1.62,0,w*.2,1.5,d*.33,smoke,b.metal)
}

// Seen from the viaducts. The long skylights face north and the opaque
// pitches use the dark zinc of the corresponding loading-bay doors.
function sheds(b,f,w,d,h){
  const n=Math.max(2,Math.round(d/6)),pitch=d/n
  for(let j=0;j<n;j++){
    const a=j*pitch-d/2,c=a+pitch
    const A=f.at(-w/2,h,a),B=f.at(w/2,h,a)
    const C=f.at(w/2,h,c),D=f.at(-w/2,h,c)
    const E=f.at(-w/2,h+2.09,c-.78),F=f.at(w/2,h+2.09,c-.78)
    b.metal.quad(A,B,F,E,smoke)
    b.metal.quad(D,C,F,E,0x637988)
    b.metal.quad(A,E,D,D,iron)
    b.metal.quad(B,F,C,C,iron)
    f.box(0,h+2.1,c-.78,w+.24,.132,.19,copper,b.metal)
  }
}

function gable(b,f,w,d,h,close,seed){
  const r=Math.min(4.6,w*.27,d*.295)
  const tint=seed%2?0x734543:smoke
  for(const sign of both){
    const a=(x,y)=>f.at(x,y,sign*(d*.5+.27))
    b.metal.quad(a(-w*.51,h),a(w*.51,h),a(0,h+r),a(0,h+r),stone)
    const v=(z,y,u)=>f.at(u*sign,y,z)
    b.metal.quad(v(-d/2-.41,h,w*.5+.33),v(d/2+.41,h,w*.5+.33),
      v(d/2+.41,h+r,0),v(-d/2-.41,h+r,0),tint,undefined,sign<0?.63:1)
    if(!close)continue
    f.box(0,h+.08,sign*(d/2+.3),w+.47,.193,.26,stone,b.metal)
    f.wall(b.metal,0,h+r*.35,sign*(d/2+.32),w*.18,r*.44,undefined,iron)
    f.wall(b.lights,0,h+r*.35,sign*(d/2+.36),w*.13,r*.35,undefined,lamp,.61)
    f.wall(b.metal,0,h+r*.35,sign*(d/2+.42),.093,r*.4,undefined,iron)
  }
  if(close)f.box(w*.19,h+r*.79,2,.75,r*.96,.91,0x7e5040,b.metal)
}

export function roofExtras(b,f,lot,close){
  const {profile:p,width:w,depth:d,height:h,style,seed}=lot
  if(style==='country')return gable(b,f,w,d,h,close,seed)
  if(p?.group==='office')return slabOffice(b,f,lot,close)
  if(lot.docks&&seed%3)return close&&sheds(b,f,w,d,h)
  if(!p||!close)return
  f.box(0,h+.071,0,w+.44,.37,d+.44,p.group==='walkup'?0x77524b:smoke,b.metal)
  if(p.group==='merchant'){
    f.box(0,h-.48,0,w+.66,.3,d+.67,stone,b.metal)
    f.box(0,h-.18,0,w+.45,.14,d+.47,brass,b.metal)
  }
}

export function roofTrim(b,f,lot){
  const {baseHeight:h,width:w,depth:d,style,seed,variant}=lot
  const tint=style==='stone'?0xb9ab95:style==='glass'?0x4d6570:0x765846
  const bay=w/lot.columns,edge=-d*.5
  const front=(x,y,v,W,H,D,c)=>f.box(x,y,edge-v,W,H,D,c,b.relief)
  if(style==='glass'||style==='works'||lot.billboard)return
  const molded=style==='deco'||style==='stone'||style==='iron'
  front(0,h+.086,.24,w+.49,.18,.63,tint)
  front(0,h-.207,.25,w+.31,.127,.56,molded?brass:smoke)
  if(molded||variant===3){
    const count=lot.columns*(bay>2?3:2)
    for(let i=0;i<count;i++){
      const x=w*((i+.5)/count-.5)
      front(x,h-.56,.29,.173,.62,.37,tint)
      front(x,h-.29,.44,.23,.13,.31,stone)
    }
  }
  for(const k of both){
    const u=k*(w/2-.27)
    front(u,h-.27,.27,.64,.93,.58,tint)
    front(u,h+.21,.31,.74,.18,.81,stone)
    if(style==='deco')front(u,h+.83,.21,.44,1.16,.46,brass)
    if(seed%3===1)front(u,h+.49,.23,.18,.41,.19,iron)
  }
}

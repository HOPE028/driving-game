import {doorBank,balustrade,hallSign,lantern} from './gotham-portals.js'
import {clockFace} from './gotham-art.js'
import {iron,slate,coal,brass,bronze,limestone,glass,ice,gold,both} from './gotham-masonry.js'

const steel=0x7c909b,green=0x336260,patina=0x628e87,ivory=0xe8dccc,stone=0x9f948e

// Keep the space between the steps and the columns clear for through
// travel. Each entrance lines up with a crossing in the pickup lane.
function pickup(s){
  const {box,wall,ground,lit,body}=s
  ground(0,-8.093,63.21,5.515,0x534e4b,.073)
  for(const dir of both){
    const x=dir*19.154
    for(const end of both){
      const z=-8.084+2.418*end
      ground(x,z,9.803,.109,0xc89852,.111,body)
      for(let i=0;i<4;i++){
        const p=x+(i-1.5)*2.95
        ground(p,z-end*.369,.078,.646,0xd89a51,.111,body)
      }
    }
    for(let i=0;i<12;i++){
      const p=x+(i-5.5)*.78
      box(p,5.871,-12.031,.192,.27,.378,patina)
    }
    const taxi=dir*15.839
    for(const k of both){
      const u=taxi+k*2.34
      box(u,7.142,-12.149,.114,.912,.174,iron)
      box(dir*29.91,5.855,-8.21+k*2.34,.105,.779,.105,iron)
    }
    const taxiLabel='TAXI   •   PICK UP'
    hallSign(s,taxiLabel,taxi,7.644,-12.153,5.824,.916)
    hallSign(s.flank(dir),taxiLabel,-dir*(s.d/2+8.21),5.156,s.w/2-29.94,5.664,.83)
  }
  for(const x of [-29,0,29]){
    const n=x?5:7
    for(let i=-n;i<=n;i++){
      const v=-8.073+.33*i
      ground(x,v,x?3.82:5.383,.177,0xdec99a,.117,body)
    }
  }
  for(let i=-14;i<=14;i++){
    const x=i*2
    box(x,6.742,-12.31,.154,.317,.523,patina)
    box(x,6.45,-12.524,.116,.471,.114,brass)
    if(i%2)continue
    for(const z of [-9.207,-3.044]){
      box(x,5.937,z,.262,.16,1.53,iron)
      ground(x,z,.224,1.322,0xffd895,5.829,lit)
    }
  }
  box(0,6.891,-12.41,60.08,.115,.438,green)
  wall(0,6.818,-12.674,60.083,.058,brass)
  // Fluted cast-iron collars, rivets and short canopy braces.
  for(const u of [-28,-10,10,28]){
    for(const h of [1.002,1.34,4.279,4.54,5.75]){
      box(u,h,-11,.618,.132,.624,patina)
      wall(u,h,-11.342,.53,.047,brass)
    }
    for(let j=-1;j<=1;j++)wall(u+j*.128,2.808,-11.265,.054,2.757,patina)
    for(const dir of both){
      s.beam([u+dir*.26,5.444,-11],[u+dir*1.12,5.444,-11],.122,patina)
      s.arch(u+dir*.652,5.333,-11.129,.307,.287,.074,brass,body,16,0,Math.PI*2)
    }
  }
  for(const dir of both)for(const x of [7.083,12.562,26.995]){
    balustrade(s,x*dir,-.613,1.169,4.527,green)
  }
  for(const [x,name] of [[-20,'TICKETS'],[0,'MAIN HALL'],[20,'PLATFORMS']]){
    if(x)doorBank(s,x,1.32,-.412,4,3.215,'atrium',x<0?6:296,210)
    else doorBank(s,x,1.32,-.412,4,3.215)
    hallSign(s,name,x,5.373,-1.126,5.462,.759)
    box(x,5.733,-.776,13.53,.179,1.286,green)
    for(const dir of both){
      const u=x+7.45*dir
      box(u,3.675,-.366,1.332,4.693,.789,ivory)
      box(u,1.692,-.53,1.438,.731,.829,stone)
      lantern(s,u,3.635,-1.113,1.41)
    }
  }
  for(const dir of both){
    const x=dir*41.7
    for(const k of both){
      box(x+k*4.205,6.268,-.795,.185,4.511,.246,green)
      box(x,6.268+k*2.157,-.795,8.32,.193,.245,patina)
      lantern(s,x+k*2.24,2.34,-.51,1.191)
    }
    box(x,1.26,-.466,2.706,2.532,.916,green)
    box(x,2.583,-.758,3.024,.166,1.791,bronze)
    hallSign(s,'TICKETS',x,3.478,-.516,3.331,.71)
    for(const k of both){
      wall(x+k*.581,1.531,-.955,.849,1.312,iron)
      wall(x+k*.581,1.769,-.984,.571,.413,ice,lit,.791)
      for(const y of [1.124,1.384])wall(x+k*.581,y,-.999,.627,.087,brass)
    }
  }
}

// The glass shed belongs to the silhouette. The iron lattice, finials,
// ticket boards and the individual panes only load at the station.
function central(s){
  const {b,f,box,at,near,far,body,lit,level,arch,beam,solid,wall,sign,glow}=s
  if(!near){
    box(0,11,36,106,22,72,stone)
    box(0,15,5,65,30,10,limestone)
    for(const dir of both){
      level(22,20,15,70,3,0xd7bb97,dir*42,36)
      box(dir*42,37,36,21,.96,71,patina)
      box(dir*42,38,10,15,2,14,green)
      s.dome(dir*42,39,10,7.5,11,green,far?3:6)
      s.drum(dir*42,49.6,10,.65,4.4,brass,.04,8)
    }
    const n=far?7:18
    const point=(i,z)=>at(31*Math.cos(i*Math.PI/n),22+18*Math.sin(i*Math.PI/n),z)
    for(let j=0;j<n;j++){
      body.quad(point(j,6),point(j+1,6),point(j+1,71),point(j,71),j%2?0x446069:green)
      for(const v of [6,71])body.quad(point(j,v),point(j+1,v),at(0,22,v),at(0,22,v),patina)
    }
    box(0,40,38,6,1.6,66,iron)
    box(0,40,5,5,1.55,.2,gold,lit)
    for(const dir of both)box(dir*19,30.3,.3,28,.8,1.95,ivory)
    if(far)return
    solid(0,36,106,72,39,22)
    solid(0,-2.6,62,5.2,1.15)
    // A sheltered pick-up lane, open at both ends.
    box(0,6.45,-6,60,.53,13,green)
    box(0,6.25,-12.53,60,.12,.14,gold,lit)
    for(const u of [-28,-10,10,28]){
      solid(u,-11,.66,.66,6.25)
      box(u,3.12,-11,.48,6.24,.48,green)
      glow(u,5.7,-10,16,gold,.91)
    }
    for(const dir of both){
      glow(dir*42,5,-6,24,gold,.74)
      for(const k of [0,2]){
        const a=dir*(34+k*7.7)
        box(a,10,-.47,.98,20,.96,limestone)
        solid(a,-.53,.94,1.05,19)
      }
    }
    box(0,26,-.63,32,3.15,.42,bronze)
    sign(0,26,-.859,31.5)
    // The clock rests on the main cornice, over three round-headed windows.
    box(0,32.42,-.12,10.1,10,1.38,patina)
    for(const dir of both){
      beam([0,39.63,0],[dir*5.73,37.11,0],.49,brass,body,2)
      body.quad(at(0,39.56,-.52),at(5.33*dir,37.23,-.52),at(0,37.23,-.52),at(0,37.23,-.52),green)
    }
    clockFace(f,b.signs,body,0,32.56,-.81,9.4,1.44)
    for(const a of [-20,0,20]){
      wall(a,12.1,-.13,15,9,glass)
      arch(a,16.6,-.13,7.5,7.3,7.5,glass)
      arch(a,16.6,-.42,8.3,8.1,.83,bronze)
    }
    for(const dir of both){
      glow(dir*16,4,-23,16,ivory,.58)
      box(dir*16,.26,-23,9.4,.46,3.2,stone)
      solid(dir*16,-23,9.4,3.2,.54)
      for(let k=-1;k<=1;k+=2)solid(dir*16+3.8*k,-23,.28,.28,4.7)
    }
    return
  }
  for(const dir of both){
    const x=16*dir
    box(x,.59,-23,8.95,.22,2.82,green)
    for(const k of both){
      const u=x+k*3.8
      s.drum(u,.64,-23,.134,3.71,bronze,.082)
      s.drum(u,4.35,-23,.17,.95,ivory,.31,10,lit)
      s.drum(u,5.3,-23,.38,.34,green,.04)
      s.halo(u,4.75,-23,4.5,gold)
    }
    for(let j=0;j<3;j++)box(x,1.05+j*.14,-24.23+j*.07,5,.1,.17,bronze)
    box(x,.74,-24.24,5,.11,.57,brass)
  }
  s.stone(0,13,-.05,64.3,26)
  s.stairs(0,0,61,10,.132,.523,stone)
  if(b.ultra)pickup(s)
  for(const y of [7.24,24.3,28.89]){
    if(y>28){
      for(const dir of both)box(dir*18.8,y,-.49,27.6,.39,1.06,ivory)
      continue
    }
    box(0,y,-.49,65,.39,1.06,ivory)
    box(0,y-.29,-.41,65,.13,.79,bronze)
  }
  for(const u of [-30,-10,10,30]){
    s.column(u,-.79,7.4,16.65,1.22,ivory)
    if(Math.abs(u)===10)continue
    for(let i=0;i<9;i++)box(u+.68*Math.sign(u),8.15+i*1.89,-.18,.29,.22,.35,brass)
  }
  for(const a of [-20,0,20]){
    if(!b.ultra)for(const k of [-1,0,1])s.doors(a+k*4.41,1.32,-.24,3.64,bronze)
    for(const dir of both)box(a+dir*7.88,12.1,-.23,.86,9.15,.46,bronze)
    s.art('concourse',a,12.12,-.275,14.84,9.02,1.12)
    if(b.panes)f.wall(b.panes,a,12.11,-.29,14.84,8.99,undefined,0xa1d0e3)
    for(let j=-5;j<=5;j++){
      const u=a+j*1.33
      const top=16.6+7.3*Math.sqrt(1-((Math.abs(j)+.48)*1.33/7.5)**2)
      const H=top-7.55
      const point=(offset,top)=>{
        const x=j*1.33+offset
        return at(a+x,top?16.6+7.3*Math.sqrt(1-(x/7.5)**2):16.61,-.221)
      }
      lit.quad(point(-.612,false),point(.612,false),point(.612,true),point(-.612,true),
        0xffc780,undefined,.25+.17*Math.cos(j*.32))
      box(u-.66,7.55+H/2,-.392,.119,H,.19,iron)
    }
    for(let j=1;j<=8;j++){
      const y=7.54+j*1.86
      wall(a,y,-.45,y<=16.6?15:15*Math.sqrt(1-((y-16.6)/7.3)**2),.16,green)
    }
    s.arch(a,16.6,-.48,7.4,7.18,.18,brass)
  }
  for(let i=-14;i<=14;i++)box(i*2,6.11,-6,.16,.2,12.8,iron)
  for(const u of [-28,-10,10,28]){
    for(const dir of both)beam([u,4.6,-11],[u+dir*2.43,6.12,-11],.14,patina)
    box(u,.47,-11,.69,.87,.69,iron)
    s.halo(u,5.81,-11.4,5.2,gold)
  }
  for(const dir of both){
    const x=dir*41.7
    s.stone(x,10,-.07,18.9,20)
    for(const i of [-1,0,1]){
      s.window(x+i*5.11,10,-.38,3.89,8.8,0xffca88,ivory,true)
      if(i)s.doors(x+i*5.11,0,-.39,3.22,green)
    }
    s.art('departures',x,6.27,-.78,8.2,4.1,1.15)
    box(x,20.5,-.26,21,.74,1.24,ivory)
    const side=s.flank(dir)
    side.stone(0,10,-.09,72,20)
    for(let i=-5;i<=5;i++){
      side.window(i*6.25,6,-.22,4.3,12.6,i%4?gold:null,patina,true)
      side.art(i%2?'hearth':'twilight',i*6.25,2.76,-.27,4.95,4.71)
    }
  }
  for(let i=0;i<8;i++)for(const dir of both){
    const u=dir*(6.1+i*2.4)
    beam([u,30.71,.95],[u-dir*1.8,32.3-i*.19,1],.37,brass)
  }
}


// A raised local stop with a public passage under the track bed.
// The front stairs flank the through lane, clear of both cross streets.
function elevated(s){
  const {near,box,wall,lit,beam,glow,solid,art,halo}=s
  const posts=[-35,-25,-14,0,14,25,35]
  if(!near){
    box(0,6.5,13,74,.72,23,iron)
    box(0,7.1,5.1,74,.51,7.1,steel)
    box(0,6.98,1.53,74,.16,.15,brass)
    box(0,12.94,13,74,.41,23.7,green)
    box(0,12.8,1.21,74,.14,.14,ice,lit)
    box(0,3.3,22.35,74,6.55,7.3,iron)
    solid(0,22.35,74,7.3,6.5)
    for(const x of posts){
      for(const z of [2.5,16.6]){
        box(x,6.37,z,.44,12.74,.51,green)
        solid(x,z,.58,.6,6.64)
      }
      glow(x,5.8,1,14,x?0xffd4a2:ice,.74)
    }
    for(const dir of both){
      box(dir*33,10,12,8,6.7,22,green)
      box(dir*33,15,11,8.33,3.92,15,green)
      box(dir*33,17.04,11,8.71,.35,15.4,steel)
      box(dir*33,14.2,3.37,7.2,1.28,.11,gold,lit)
      box(dir*31.9,17.95,10,1.64,1.98,1.74,iron)
      // A solid low plinth has the same stepped footprint at either LOD.
      for(let j=0;j<4;j++){
        const u=dir*(22.02+j*2.61),h=1.84*(j+1)
        solid(u,.1,2.61,3.95,h)
      }
      for(const v of [-1.72,1.92]){
        const {at}=s
        s.body.quad(at(dir*20.75,0,v),at(dir*31.18,0,v),at(dir*31.18,7.32,v),at(dir*20.75,.14,v),green)
      }
      if(!s.max)beam([dir*20.75,.17,.1],[dir*31.18,7.44,.1],.17,slate,s.body,3.95)
      // Yellow boundaries guide the driver between the piers.
      s.ground(0,dir<0?4.65:14.72,74,.135,0xf2cd51,.028)
      for(let k=1;k<=6;k++)s.ground(dir*k*5.6,9.68,2.6,.14,ivory,.029)
    }
    for(let j=-1;j<=1;j++){
      const x=18.85*j
      box(x,9.31,10.29,18.48,3.41,3.18,steel)
      box(x,11.15,10.29,18.29,.35,2.79,slate)
      wall(x,9.83,8.68,18.32,1.72,glass)
      wall(x,8.74,8.68,18.37,.29,0xd04438)
      for(const u of [-6.1,6.1])box(x+u,7.39,10.29,3.66,.54,2.38,coal)
    }
    box(0,6.23,1.25,23,2.1,.47,green)
    s.sign(0,6.23,.99,22.8)
    return
  }
  // Open-web girders and the plates at their feet.
  for(const x of posts)for(const z of [2.5,16.6]){
    for(const k of both){
      box(x+.25*k,3.04,z,.067,6.08,.73,patina)
      if(Math.abs(x+k*2.25)<36){
        beam([x,4.05,z],[x+k*2.25,6.02,z],.28,green)
        beam([x,11.34,z],[x+k*1.98,12.84,z],.21,green)
      }
    }
    box(x,.42,z,.83,.8,.9,slate)
    for(let j=0;j<3;j++)for(const k of both)wall(x+k*.16,1.05+j*.23,z-.271,.068,.068,steel)
  }
  for(let i=0;i<36;i++){
    const u=(i-17.5)*2
    if(Math.abs(u)>11)beam([u-1,5.56,1.6],[u+1,6.39,1.6],.138,patina)
    box(u,8.1,1.67,.077,1.51,.077,iron)
  }
  for(const y of [5.56,8.18,8.86])box(0,y,1.64,73,.123,.16,green)
  for(const dir of both){
    for(let j=0;j<36;j++){
      const u=dir*(20.86+.29*j),y=.2045*(j+1)
      box(u,y,.1,.304,.17,3.95,slate)
      wall(u,y,-1.91,.293,.067,brass)
      if(j%4===0)box(u,y+.49,-1.88,.068,1.12,.066,steel)
    }
    for(const v of [-1.88,2.04])beam([dir*20.8,1.18,v],[dir*31.25,8.56,v],.127,steel)
    art('metro',dir*33.19,10.02,.94,7.41,3.71,1.16)
    for(const k of [-27,-19,-11,-5]){
      const u=k*dir
      box(u,5.16,8.32,3.5,.14,.29,ice,lit)
      halo(u,5.02,8.32,3.6,ice,.43)
      if(k===-5){
        s.doors(u,0,18.37,4.63,patina)
        continue
      }
      art(k===-19?'departures':k===-11?'metro':'hearth',u,2.91,18.55,6.66,3.47)
    }
  }
  for(let j=-1;j<=1;j++){
    const x=18.85*j
    for(let i=-5;i<=5;i++){
      const u=x+1.51*i,door=Math.abs(i)===3
      if(door){
        box(u,9.21,8.63,1.59,2.91,.13,0xb5bcc0)
        wall(u,9.32,8.53,.054,2.77,iron)
        for(const k of both)wall(u+k*.34,9.7,8.54,.44,1.28,gold,lit,.74)
      }else{
        wall(u,9.82,8.61,1.22,1.26,i===0?0xffac43:0xffe9c7,lit,.71)
        wall(u,9.39,8.57,1.21,.22,0x6b7684)
      }
    }
    for(let i=0;i<4;i++)wall(x,7.84+.19*i,8.66,18.1,.051,slate)
  }
}



const blue=0x20569a,cladding=0xc5d5db,cyan=0x4bd7ff

function hospital(s){
  const {near,far,box,level,wall,beam,solid,art,lit,glow,drum,ground}=s
  if(!near){
    box(0,5.86,30.5,82,11.76,61,slate)
    level(11.7,82,10.3,61,2,cladding)
    // Separate ward blocks flank a vertical glass lift core.
    level(22,36,36,52,0,cladding,-20,30)
    level(22,33,28,44,0,cladding,21,29)
    level(19,10,48,57,5,0xddf7ff,0,30)
    for(const dir of both){
      box(dir*4.98,43,1.43,.38,48,.59,cladding)
      wall(dir*4.98,43,1.11,.12,47.4,cyan,lit)
      box(dir*21,dir<0?58:50,29.5,34,.92,dir<0?53:46,cladding)
    }
    for(let j=0;j<7;j++){
      box(-20,23.4+j*4.87,30,36.77,.71,52.86,cladding)
      if(j<6)box(21,23.4+j*4.87,29,33.73,.71,44.95,cladding)
    }
    drum(-21,58.38,30,13.72,1.68,slate,15,far?10:28)
    if(far)return
    solid(0,30.5,82,61,62,21)
    // Helipad paint sits on the roof. No projected mark on lower streets.
    for(let j=0;j<24;j++){
      const a=j*Math.PI/12,x=-21+13.42*Math.cos(a),z=30+13.42*Math.sin(a)
      const t=a+.013,r=12.9,c=a+.24
      const corner=(angle,d)=>s.at(-21+d*Math.cos(angle),60.109,30+d*Math.sin(angle))
      s.body.quad(corner(t,r),corner(c,r),corner(c,12.54),corner(t,12.54),ivory)
      if(j%2===0)box(x,60.21,z,.38,.26,.38,j%4?0xff4226:0x00ffae,lit)
    }
    for(const j of both)ground(-21+3*j,30,1.47,12,ivory,60.1,s.body)
    ground(-21,30,5.1,1.47,ivory,60.1,s.body)
    for(const dir of both){
      box(dir*21,6,-5.47,34,.79,11.27,dir<0?blue:0x972833)
      const tint=dir<0?cyan:0xff4744
      box(dir*21,5.78,-11.13,34,.26,.16,tint,lit)
      for(const u of [9,32]){
        box(dir*u,2.87,-9,.56,5.74,.53,steel)
        solid(dir*u,-9,.64,.64,5.72)
        glow(dir*u,5.1,-9,16,dir<0?ice:0xff9d84,.82)
      }
    }
    box(-19,9.65,-.27,31,3.03,.71,blue)
    s.sign(-19,9.65,-.657,30.68)
    art('medical',21,9.62,-.42,7.85,3.93,1.26)
    wall(0,60,1.25,8.8,8.8,blue)
    for(const u of [-1.89,1.89])wall(u,60,1.17,1.03,6.39,ice,lit)
    wall(0,60,1.16,3.79,1.02,ice,lit)
    for(const u of [-27,-13,13,27])solid(u,-10,.27,.27,.73)
    for(let i=-4;i<=4;i++)ground(i*.87,-14,.46,6.33,0xe0e5e7,.038)
    for(const u of [13.4,20.2,27])ground(u,-5.4,.12,9.36,0xffc157,.036)
    return
  }
  for(const dir of both){
    const side=s.flank(dir)
    for(let j=-4;j<=4;j++){
      side.art(j%3?'twilight':'hearth',j*6.6,4.44,-.13,6.41,7.64)
      side.box(j*6.6,9.5,-.17,6.3,2.78,.36,cladding)
      side.box(j*6.6-3.29,5.61,-.16,.37,11.21,.48,steel)
    }
    for(let i=0;i<5;i++){
      const u=dir*(7+7.13*i)
      if(i===2||dir>0&&i===1)s.doors(u,0,-.29,5.7,steel,ice)
      else{
        art(i%2?'twilight':'hearth',u,2.61,-.49,6.56,4.94,1.34)
        box(u,2.58,-.54,.11,4.96,.22,steel)
        for(const dx of both)wall(u+dx*1.67,4.67,-.58,2.47,.043,ice,lit)
      }
      wall(u,4.02,-.59,6.54,.14,ivory)
      wall(u,1.18,-.59,6.55,.17,blue)
      box(u-dir*3.56,2.7,-.4,.41,5.4,.86,cladding)
      box(u,5.52,-6,4.8,.067,.59,ice,lit)
    }
    for(const u of [9,32]){
      for(const k of both)beam([dir*u,3.78,-9],[dir*u+1.93*k,5.81,-9],.22,steel)
      s.halo(dir*u,5.51,-9,4.8,ice)
      drum(dir*u,.02,-9,.48,.68,iron)
      drum(dir*u,.69,-9,.48,.14,brass)
    }
  }
  for(const j of both){
    box(j*1.94,6.14,-.42,3.74,12.29,.84,blue)
    wall(j*1.94,6.14,-.88,2.19,11.24,0x16466d)
  }
  for(const u of [-27,-13,13,27]){
    box(u,.33,-10,.24,.71,.24,brass)
    box(u,.59,-10,.28,.12,.28,ivory)
  }
  for(let j=0;j<3;j++){
    const a=j*Math.PI/3,x=2.48*Math.sin(a),y=2.48*Math.cos(a)
    beam([-x,7-y,-1],[x,7+y,-1],.96,cyan,lit,.09)
  }
}

export const transit={central,elevated,hospital}

import {poster} from './gotham-posters.js'
import {both,iron,bronze,limestone,ice,gold,glass,slate,brass,coal} from './gotham-masonry.js'

const pearl=0xede1c5,blue=0x497cff,granite=0x96877f,verdigris=0x377470

// Street level is a high banking hall under a stepped, backlit lantern.
// The night deposit entrance around the corner has a second painted panel.
function bank(s){
  const {box,level,solid,w,d,near,far,lit,wall,glow,sign,flank}=s
  if(!near){
    if(far)box(0,9,d/2,w,18,d,granite)
    else s.ground(0,d/2,w,d,slate,18,s.body)
    level(18,56,25,51,6,0xeae0ce)
    level(43,44,18,42,0)
    level(61,32,13,33,6)
    box(0,78,26,20,8,22,iron)
    for(let i=0;i<5;i++){
      box(0,82.6+i*1.94,26,18-i*3.1,1.99,19-i*3,bronze)
      box(0,82+i*1.94,26,18.1-i*3.1,.21,19.1-i*3,gold,lit)
    }
    if(far)return
    solid(0,26,56,52,92,18)
    solid(0,-3.14,22,6.38,1.13)
    for(const [y,width,depth] of [[1,56,52],[17,56,52],[42.7,56,51],[61,44,42],[74,32,33]]){
      box(0,y,26,width+.86,.57,depth+.97,limestone)
      box(0,y-.46,26,width+.42,.19,depth+.48,bronze)
    }
    for(const face of [s,flank(1),flank(-1),flank(0)]){
      face.stone(0,9,0,face.w,18,0xfff3dd)
      for(let i=-4;i<=4;i++){
        const x=i*face.w*.112
        const column=x*.958
        if(face!==s||Math.abs(i)>1){
          face.box(column,9.1,-.15,.78,15,.61,limestone)
          face.wall(column,11.44,-.5,.093,8.78,gold,lit)
        }
        face.box(x,30.12,.14,.52,24.3,.96,granite)
        face.wall(x*.32,78,face.d*.5-11.12,.87,7.5,gold,lit)
      }
      face.box(0,16.52,-.53,face.w,.48,1.27,pearl)
    }
    box(0,1,-1.73,21,.29,3.46,limestone)
    for(const sign of both){
      glow(19*sign,6,-2,19,gold,.78)
      for(const x of [7,9.7])s.drum(sign*x,1.1,-2.58,.83,14.83,pearl,.72)
    }
    box(0,14.83,-1.32,22,3.04,4.9,iron)
    glow(0,7,-6,22,0xffe0af,1)
    flank(1).glow(0,4,-2,18,0x99d4ff)
    return
  }
  for(const face of [s,flank(1),flank(-1),flank(0)]){
    for(let i=-4;i<=4;i++){
      const column=i*face.w*.112*.958
      if(face!==s||Math.abs(i)>1)for(const y of [1.8,7.3,15.47]){
        face.box(column,y,-.29,1.39,.43,.97,limestone)
        face.box(column,y+.3,-.26,1.16,.095,.83,bronze)
      }
      if(i===0||face===s&&Math.abs(i)<2)continue
      const x=(i-Math.sign(i)*.5)*face.w*.112*.958
      face.window(x,8,-.12,3.66,6.6,0,bronze,true)
      face.art(i%2?'hearth':'twilight',x,10.41,-.169,3.31,4.43,i%2?1.55:1)
      face.wall(x,10.4,-.256,.106,4.74,bronze)
      face.wall(x,12.42,-.26,3.47,.126,bronze)
      if(Math.abs(i)<2&&face!==s)continue
      face.window(x,2.08,-.12,3.45,4.4,0,bronze)
      face.art('hearth',x,4.24,-.25,3,3.97,1.3)
      for(let j=-2;j<=2;j++)face.wall(x+j*.54,4.24,-.31,.076,4.04,iron)
    }
  }
  function shutter(face,x,v,W,H){
    face.box(x,H/2+.28,v,W+.43,H+.57,.34,coal)
    face.art(face===s?'mural':'afterHours',x,H/2+.37,v-.24,W,H,1.43)
    for(let j=1;j<20;j++)face.wall(x,.37+j*H/20,v-.289,W,.018,iron)
    for(const dir of both){
      face.box(x+dir*W*.5,H/2+.3,v-.25,.16,H+.56,.15,slate)
      face.box(x+dir*.31*W,H+.97,v-.48,2.73,.18,.93,iron)
      face.box(x+dir*.31*W,H+.86,v-.52,2.46,.046,.79,ice,lit)
    }
  }
  shutter(s,18.9,-.76,14.92,6.12)
  shutter(flank(1),-5.4,-.78,19.6,6.19)
  const deposit=flank(1)
  deposit.box(12,4,-.96,9.31,4.8,.38,brass)
  deposit.art('vault',12,4,-1.19,9,4.5)
  s.stairs(0,-3.45,21,7,.16,.42)
  for(const dir of both){
    for(const x of [7,9.7]){
      for(const y of [1.29,1.78,12.23,12.72]){
        s.drum(x*dir,y,-2.58,1.02,.34,bronze)
        s.drum(x*dir,y+.32,-2.58,1.07,.068,brass)
      }
      for(let j=-2;j<=2;j++)wall(x*dir+j*.27,7.26,-3.36+.044*j*j,.034,9.86,bronze)
    }
    for(const x of [4.69,11.69,26.6]){
      box(x*dir,4.8,-1,.72,3.36,.75,bronze)
      wall(x*dir,4.91,-1.388,.36,2.75,gold,lit)
      s.halo(x*dir,4.96,-1.44,5.15,gold,.53)
    }
  }
  for(let i=-1;i<=1;i++)s.doors(i*2.98,1.14,-.44,2.69)
  s.window(0,5.26,-.21,8.8,7.57,0,brass,true)
  s.art('vault',0,7.03,-.39,7.22,3.28,1.38)
  for(const k of [0,2])box(0,13.35+k*1.48,-3.86,22.24,.113,.25,brass)
  sign(0,14.85,-3.87,20.85)
  for(let i=-9;i<=9;i++)box(i*1.1,13.07,-2.27,.31,.31,3.74,bronze)
  for(let j=-2;j<=2;j++)box(j*4.24,12.84,-2.25,2.92,.09,.29,gold,lit)
}

// A luminous trading floor behind sawtooth glazing, copper ribs and
// an electronic tape returning around both corners of the podium.
function exchange(s){
  const {b,box,level,solid,near,far,lit,glow,flank,d}=s
  if(!near){
    box(0,11.6,d/2,64,23.2,d,iron)
    level(23,61,19,43,4)
    level(42,45,15,38,4)
    box(0,59.25,d/2,38,5.44,29,verdigris)
    if(far)return
    solid(0,23,64,d,62,23)
    solid(0,-3,46,6.02,.83)
    for(const face of [s,flank(0),flank(-1),flank(1)]){
      face.box(0,20,-.39,face.w,4.22,.97,slate)
      face.box(0,22.33,-.39,face.w+2.58,.51,1.52,brass)
      face.box(0,17.85,-.41,face.w+2.36,.28,1.66,verdigris)
      const [left,low,right,top]=poster('quotes')
      const count=Math.round(face.w/15),width=face.w/count
      for(let i=0;i<count;i++){
        const x=width*(i-count*.5+.5),v=low+i%4*(top-low)*.25
        face.f.wall(b.posters,x,19.96,-.91,width-.33,2.09,[left,v,right,v+(top-low)*.25],0xffffff,1.55)
        for(let k=0;k<4;k++)face.wall(x,18.33+k*.094,-.93,width-.36,.059,bronze)
        for(let k=0;k<4;k++)face.wall(x,21.38+k*.094,-.93,width-.36,.059,bronze)
      }
      const n=face===s?10:8
      for(let i=0;i<=n;i++)face.box((i/n-.5)*(face.w-1.29),9,-.48,.61,17.82,1.36,verdigris)
    }
    for(const dir of both){
      for(const x of [10,21,29])box(dir*x,32,1.38,.48,18.8,1.17,bronze)
      glow(dir*16,7,-3,23,0x91deed,.81)
    }
    box(0,.47,-2,46,.83,4,granite)
    box(0,6,-2,43,.64,5,verdigris)
    return
  }
  for(const face of [s,flank(0),flank(-1),flank(1)]){
    const n=face===s?10:8,W=(face.w-1.29)/n
    for(let i=0;i<n;i++){
      const x=(i-n/2+.5)*W
      face.art(i%5?'twilight':'hearth',x,11.69,-.12,W-.58,11.45,1.68)
      for(const sign of both)face.beam([x+sign*W*.409,6.61,-.55],[x-sign*W*.409,17.41,-.55],.132,brass)
      if(face!==s||Math.abs(x)>21)face.art('twilight',x,3,-.09,W-.69,5.45,1.24)
      else face.doors(x,.91,-.32,4.67,bronze,ice)
      face.box(x,17.37,-.68,W-.24,.12,.3,ice,lit)
    }
  }
  s.stairs(0,-4,45,5,.175,.4)
  for(let j=-6;j<=6;j++){
    box(j*3.35,5.53,-2.3,.26,.26,4.76,bronze)
    box(j*3.35,5.45,-3.57,.32,.089,.86,gold,lit)
  }
  box(0,6.56,-4.52,44.5,2.16,.31,iron)
  s.sign(0,6.56,-4.719,28)
  for(const dir of both){
    for(let i=0;i<9;i++)box(dir*(15.71+i*.68),6.55,-4.75,.26,1.47-.18*Math.abs(i-4),.21,brass)
  }
  for(const k of both)for(let j=0;j<4;j++){
    const x=k*(25+j*1.68)
    s.drum(x,0,-2,.24,1.19,iron)
    s.drum(x,.95,-2,.247,.083,brass)
  }
}

// Service doors turn away from the public lobby. Keep the central steps
// separate from the apron so a driver can follow the street past both.
function police(s){
  const {box,level,solid,near,far,lit,wall,glow,flank}=s
  if(!near){
    level(0,61,25,55,2,0xb5998e)
    level(25,43,16,43,6,0xb0b9ca)
    level(41,18,18,18,2)
    box(0,60,27.5,16,2,16,slate)
    box(0,67,27.5,.55,12,.55,iron)
    box(0,73,27.5,.91,.73,.91,0xff4a35,lit)
    if(far)return
    solid(0,27.5,61,55,73,25)
    solid(0,-2.96,23,5.93,1.13)
    box(0,1,-1.5,23,.26,3,granite)
    box(0,8,-.49,26.76,16.06,1.21,slate)
    box(0,5.67,-2.16,22,.49,4.12,coal)
    for(const dir of both){
      for(let i=0;i<5;i++)box(dir*(10.51+i*4.69),12,-.36,.69,23.99,1.21,granite)
      box(dir*12.35,9.42,-1.32,.314,13.08,.44,blue,lit)
      box(dir*11.92,9.39,-1.19,.09,13.13,.37,ice,lit)
      glow(dir*10,5,-4,17,0x82a8ff,.82)
    }
    for(const y of [17,24.28,40.41,58.73])box(0,y,27.5,y<25?62:y<42?44:19,.62,y<25?56:y<42?44:19,limestone)
    return
  }
  s.stairs(0,-3,22,7,.16,.42)
  s.stone(0,10.82,-1.125,23.5,10.28,0xaaa9a1)
  s.art('precinct',0,10.78,-1.23,12.92,6.46,1.34)
  for(let i=-2;i<=2;i++){
    s.doors(i*3.46,1.14,-1.32,3,iron,ice)
    box(i*3.6,5.35,-3.13,2.39,.08,.36,ice,lit)
  }
  s.sign(0,6.48,-4.25,19.15)
  box(0,6.38,-4.09,22,1.98,.19,slate)
  for(const dir of both){
    s.column(dir*9.78,-2.93,1.14,4.32,.56)
    for(let j=0;j<3;j++){
      const x=dir*(16.92+4.65*j)
      s.window(x,.92,-.28,3.25,7.66,j===0?ice:0,iron,true)
      for(let k=-2;k<=2;k++)wall(x+k*.47,3.91,-.44,.084,5.76,coal)
    }
    s.drum(dir*10.8,1.14,-3,.49,2.27,bronze)
    s.drum(dir*10.8,3.41,-3,.53,.66,blue,.51,14,lit)
    s.halo(dir*10.8,3.72,-3.29,5,blue,.74)
    s.drum(dir*10.8,4.06,-3,.55,.34,iron,.03)
    const side=flank(dir)
    side.stone(0,4.45,-.12,54.9,8.94,0xacb2bd)
    for(let i=-1;i<=1;i++){
      const x=i*14
      side.wall(x,3.54,-.29,11,6.75,iron)
      for(let j=0;j<18;j++)side.wall(x,.33+j*.36,-.33,10.57,.315,slate)
      for(let k=-2;k<=2;k++)side.wall(x+k*1.86,4.58,-.355,1.62,.61,glass)
      side.box(x,7.32,-.49,9.7,.19,.42,gold,lit)
    }
  }
  // Tapered lattice and three aerial cross arms.
  for(let i=0;i<3;i++){
    const y=61+i*3.4,r=2.65-i*.53
    for(const dir of both){
      s.beam([r*dir,y,27.5],[(r-.54)*dir,y+3.4,27.5],.28,slate)
      s.beam([r*dir,y,27.5],[-(r-.54)*dir,y+3.4,27.5],.118,iron)
    }
    box(0,y+1.6,27.5,2*r+3,.23,.31,iron)
  }
}

export const financial={bank,exchange,police}

import {both,iron,bronze,brass,glass,slate,limestone,ice,gold,tau} from './gotham-masonry.js'

const cut=0xb8a995,edge=0xe7d8c3,marble=0x8b8175
// The scanned bank has a diagonally cut entrance, two remnants of
// old porticoes and a single-storey strongroom on the back lane.
// Coordinates along each return are measured from its own centre.
const bays=[
  [[-8.14,-3.56,1.03,5.66],[-8.1,-3.54,1.05,5.67,10.78]],
  [[],[-3.74,.12,3.96]],
  [[-10.52,5.37,10.7],[-10.6,-5.25,.15,5.3,10.59]],
  [[-3.8,.64],[-3.76,.65]]
]

function casing(f,u,i,lower){
  const {near,box,wall,room,arch,beam}=f
  const y=lower?.51:7.39,H=lower?2.87:1.95,W=lower?2.25:1.28
  const lit=i%5!==0&&i%8!==6
  const plane=-.162,k=lit?(i%4===1?ice:gold):null
  if(!near){
    room(u,y+H*.5,plane,W,H,i,k,.59)
    if(lower){
      const c=f.at(u,y+H,plane)
      const p=j=>f.at(u+Math.cos(j*Math.PI/16)*W*.498,y+H+Math.sin(j*Math.PI/16)*W*.49,plane)
      for(let j=0;j<16;j++)f.body.quad(c,p(j),p(j+1),c,glass)
    }
    box(u,y-.061,plane-.04,W+.31,.14,.27,marble)
    return
  }
  // Bronze sash and an arched grille with radial fanlight.
  const tone=lower?bronze:iron
  if(f.b.panes)wall(u,y+.5*H,-.177,W,H,0xa6bfd9,f.b.panes)
  for(const sign of both){
    box(u+sign*W/2,y+H/2,-.181,.105,H,.23,tone)
    if(lower)box(u+sign*(W/2+.118),y+H/2,-.106,.132,H,.32,cut)
  }
  box(u,y-.057,-.31,W+.42,.093,.16,edge)
  box(u,y+H,-.217,W+.1,.087,.17,tone)
  for(const v of lower?[.21,.5,.79]:[.25,.53,.76])wall(u,y+v*H,-.226,W,.047,iron)
  for(const a of lower?[-3,-2,-1,0,1,2,3]:[-1,1]){
    const x=u+W*a/(lower?8:6)
    box(x,y+H/2,-.261,.034,H,.049,tone)
    if(lower&&f.max)for(const t of [.28,.72]){
      const Y=y+H*t
      beam([x-.14,Y,-.299],[x,Y+.154,-.299],.023,brass)
      beam([x,Y+.154,-.299],[x+.14,Y,-.299],.023,brass)
    }
  }
  if(!lower)return
  const r=W/2
  arch(u,y+H,-.235,r+.19,r+.19,.179,limestone)
  arch(u,y+H,-.253,r+.02,r+.02,.115,tone)
  arch(u,y+H,-.262,r*.67,r*.67,.045,brass)
  arch(u,y+H,-.269,r*.27,r*.27,.071,tone)
  for(let j=-4;j<=4;j++){
    const a=Math.PI*j/10
    const tip=d=>[u+d*Math.sin(a),y+H+d*Math.cos(a),-.265]
    beam(tip(.29),tip(r-.041),.041,tone)
    if(lit)beam(tip(.55),tip(.74),.048,gold,f.lit)
  }
  box(u,y+H+r+.102,-.195,.28,.38,.33,edge)
}

function lantern(f,u,y,v){
  const {box,wall,lit,halo,glow}=f
  if(!f.near){
    box(u,y,v+.19,.21,.59,.23,bronze)
    wall(u,y,v-.08,.217,.57,0xffd898,lit,.95)
    glow(u,y,v-.52,5.8,gold,.62)
    return
  }
  box(u,y,v,.31,.68,.15,iron)
  for(const k of both){
    box(u+.118*k,y,v-.09,.031,.65,.061,brass)
    box(u,y+.316*k,v-.103,.4,.077,.247,bronze)
  }
  halo(u,y,v-.236,1.33,gold,.52)
}

function portico(f){
  const {near,box,wall,solid,sign,doors}=f
  if(!near){
    solid(0,.53,4.41,1.04,11.94)
    for(const k of both)solid(1.52*k,-.38,.56,.57,5.3)
    box(0,6,.65,4.17,11.82,1.02,cut)
    box(0,.113,-.35,4.47,.221,1.6,marble)
    box(0,.075,-1.26,4.66,.14,.46,cut)
    box(0,5.29,-.33,4.65,.71,1.13,marble)
    box(0,5.71,-.33,4.9,.17,1.32,limestone)
    box(0,6.35,-.52,2.02,1.39,.49,cut)
    box(0,8.4,-.112,1.25,2.16,.145,glass)
    f.glow(0,4.55,-1.27,6.7,0xffbc75,.84)
  }else{
    doors(0,.211,-.12,2.14)
    box(0,4.36,-.17,2.7,.54,.25,marble)
    for(let j=-7;j<=7;j++)wall(j*.165,4.36,-.323,.059,.42,bronze)
    for(const k of both)f.column(1.52*k,-.38,.21,4.8,.259,edge)
    for(let i=-8;i<=8;i++)box(i*.26,5.57,-.946,.135,.19,.09,bronze)
    sign(0,5.29,-.928,4.51)
    // A fixed, warm enamel medallion, with concentric metal mouldings.
    for(const [r,t,mat,c,v] of [[.872,.25,f.body,limestone,-.8],[.68,.15,f.body,bronze,-.818],
      [.571,.59,f.lit,0xffd697,-.835]]){
      f.arch(0,6.44,v,r,r,t,c,mat,32,0,tau)
    }
    for(let j=0;j<12;j++){
      const a=j*tau/12
      f.beam([.41*Math.cos(a),6.44+.41*Math.sin(a),-.87],
        [.529*Math.cos(a),6.44+.529*Math.sin(a),-.87],.039,iron)
    }
    f.beam([-.257,6.64,-.892],[0,6.44,-.892],.061,iron)
    f.beam([0,6.44,-.896],[.365,6.535,-.896],.047,iron)
    for(const x of [-.32,0,.32])box(x,8.4,-.246,.04,2.16,.069,bronze)
    for(let j=-3;j<=3;j++)wall(0,8.4+j*.31,-.239,1.23,.041,bronze)
  }
  for(const k of both)lantern(f,1.93*k,3.39,-.296)
}

function roof(s){
  const {near,box,beam,sign,wall}=s
  if(!near){
    // Keep the roof cap inside the diagonal reveal above the clock.
    const top=(x,z)=>s.at(x,11.93,z)
    const rear=top(-14.46,17.29),front=top(-11.4,3.71)
    s.body.quad(front,top(14.46,3.71),top(14.46,17.29),rear,slate)
    s.body.quad(front,rear,top(-14.46,6.77),top(-14.46,6.77),slate)
    box(-1.3,14.49,6.6,15.68,1.69,.33,iron)
    box(5.34,13.31,14.42,5.44,2.98,3.09,slate)
    for(let i=-3;i<=3;i++)box(-1.3+i*2.49,13.59,6.71,.11,3.18,.13,iron)
    return
  }
  sign(-1.3,14.49,6.404,15.46)
  s.flank(0).sign(1.3,14.49,14.21,15.46)
  for(const k of both)box(-1.3,14.49+k*.796,6.621,15.91,.059,.51,brass)
  for(let i=-3;i<3;i++){
    const u=-1.3+i*2.49
    beam([u,12.1,6.69],[u+2.49,13.7,6.69],.066,slate)
    beam([u,13.7,6.69],[u+2.49,12.1,6.69],.066,slate)
    beam([u,14.82,6.82],[u,12.02,9.21],.083,iron)
  }
  for(let i=0;i<14;i++)wall(5.34,12.26+i*.156,12.84,5,.066,iron)
  for(const u of [4,6.5])s.drum(u,14.8,14.45,.76,.36,iron)
}

function forecourt(s){
  const {box,wall,lit,near}=s
  for(const u of [-6.73,5.77]){
    if(!near){
      box(u,.387,-2.72,4.82,.706,1.86,marble)
      box(u,.702,-2.72,5,.167,2.04,limestone)
      box(u,.791,-2.72,4.68,.05,1.74,0x231b19)
      s.solid(u,-2.72,5,2.04,.8)
      // The tree grows above the bed. Keep its trunk solid for a
      // vehicle already above the low planter wall.
      s.solid(u,-2.64,.39,.39,6.1,0)
      s.glow(u,1.1,-4.02,3.8,0xfce5b9,.52)
    }else{
      for(let i=-1;i<=1;i++)box(u+1.64*i,.834,-3.639,1.537,.11,.232,0x74432e)
      for(const j of both){
        box(u+1.7*j,.411,-3.664,.609,.17,.126,bronze)
        wall(u+1.7*j,.392,-3.745,.491,.086,0xffdfad,lit,.83)
      }
    }
  }
  for(const u of [-13.88,-10.97,-2.7,1.55,8.52,13.14]){
    if(!near){
      s.drum(u,.052,-4.37,.134,.927,iron,.097,10)
      s.solid(u,-4.37,.264,.264,1,0)
    }else{
      s.drum(u,.924,-4.37,.113,.118,brass,.101,12)
      s.drum(u,1.04,-4.37,.101,.038,slate,.057,12)
      s.drum(u,.086,-4.37,.232,.19,slate,.15,12)
    }
  }
  if(!near){
    box(-.63,.352,-2.94,3.25,.634,1.09,marble)
    s.solid(-.63,-2.94,3.25,1.09,.71)
  }else for(let i=-2;i<=2;i++)box(-.63,.715,-2.94+i*.214,3.33,.132,.179,0x97593e)
}

export function parkBank(s){
  const {box,near,glow}=s
  if(!near){
    s.solid(1.56,10.5,25.96,13.75,12)
    s.solid(-12.98,12.057,3.12,10.635,12)
    s.solid(2.58,18.69,8.24,2.62,4.65)
    s.solid(10.82,3.28,3.58,.72,3.6)
    for(let j=0;j<3;j++)s.solid(j*4.6-5.82,3.178,.56,.52,2.86)
    // Set the plain shell inside the scan's deepest stone recess.
    box(1.53,6,10.5,25.68,11.91,13.46,cut)
    box(-12.85,6,12.038,3.087,11.91,10.39,cut)
    box(2.58,2.35,18.48,8.2,4.51,2.7,cut)
    box(2.58,4.62,18.73,8.66,.2,2.96,slate)
    box(10.82,3.874,3.25,4.86,.58,1.76,bronze)
    box(10.82,4.17,3.25,4.96,.088,1.88,limestone)
    box(10.82,.092,2.816,4.39,.172,1.94,marble)
    box(10.82,3.34,3.486,5.04,1.59,.59,iron)
    box(10.82,1.82,3.26,3.52,3.58,.63,glass)
    for(let i=0;i<4;i++)glow(i*4.6-8.16,2.2,2.48,4.77,gold,.21)
    s.ground(0,.12,30.1,6.91,0xaca9a1)
    s.ground(-12.94,5.13,8,3.09,0xaca9a1)
  }else{
    s.doors(10.82,.16,3.04,2.24,bronze,ice)
    s.sign(10.82,3.86,2.343,4.49)
    for(const k of both){
      s.beam([10.82+k*1.82,3.56,2.46],[10.82+k*1.82,3.03,3.48],.086,bronze)
      box(10.82+k*1.43,2.02,2.876,.238,3.99,.293,marble)
    }
    for(let j=0;j<3;j++){
      const x=j*4.6-5.82
      box(x,1.07,3.178,.56,2.26,.52,marble)
      box(x,2.281,3.178,.638,.16,.59,edge)
      box(x,2.579,3.178,.471,.46,.42,bronze)
      s.wall(x,2.57,2.94,.328,.32,0xffdf96,s.lit)
      s.halo(x,2.57,2.72,1.15,gold,.47)
      box(x,2.86,3.178,.56,.11,.56,iron)
    }
    for(const x of [-8.02,7.93])s.drum(x,0,17.55,.083,10.73,slate,.083,10)
  }
  for(const k of both)lantern(s,10.82+1.933*k,3,3.14)
  const corner=s.wing(-12.9825,5.1825,4.405,0,-Math.PI/4)
  portico(corner)
  forecourt(s)
  const sides=[s.wing(0,3.625,29.08,0),s.wing(14.54,10.5,13.75,0,Math.PI/2),
    s.wing(0,17.375,29.08,0,Math.PI),s.wing(-14.54,10.5,13.75,0,-Math.PI/2)]
  for(const [index,f] of [...sides,corner].entries()){
    const left=index===0?-11.425:-f.w/2,right=index===3?3.76:f.w/2
    const mid=(right+left)/2,W=right-left
    if(!near){
      for(const [y,H,D,tint] of [[.17,.269,.38,marble],[7,.153,.5,edge],
        [10.55,.242,.688,marble],[11.056,.186,1.16,limestone],[11.96,.245,.524,marble]])
        f.box(mid,y,0,W+D*.54,H,D,tint)
    }else{
      f.box(mid,10.84,-.253,W+.53,.126,.47,bronze)
      f.box(mid,11.73,-.131,W+.23,.077,.16,edge)
      if(s.max){
        const n=Math.round(W/.345)
        for(let j=0;j<n;j++)f.box(left+(j+.5)*W/n,10.716,-.366,.189,.184,.157,limestone)
      }
    }
    if(index===4)continue
    for(const [floor,xs] of bays[index].entries())
      for(const [j,x] of xs.entries())casing(f,x,index*12+floor*6+j,!floor)
  }
  roof(s)
}

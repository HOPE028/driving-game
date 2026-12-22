import {both,brass,bronze,coal,glass,gold,ice,iron,limestone,slate} from './gotham-masonry.js'
import {clockFace} from './gotham-art.js'
import {bed,bench} from './gotham-ornament.js'

const stone=0xb3a186,pearl=0xfff0c5

function handrail(s,x,y,v,k,n){
  for(const j of [0,Math.floor(n/2),n]){
    s.box(x,y+.54-k*j,v-j*.46,.063,1.04,.062,bronze)
    s.box(x,y+1.048-k*j,v-j*.46,.124,.124,.125,brass)
  }
  for(const dy of [.64,1.03])s.beam([x,y+dy,v],[x,y+dy-k*n,v-.46*n],.058,brass)
}

function sash(s,u,y,v,w,h,seed,edge=bronze){
  s.room(u,y,v,w,h,seed)
  const lip=Math.min(.078,w*.077)
  for(const k of both){
    s.box(u+w*.5*k,y,v-.07,lip,h,.19,edge)
    s.wall(u,y+k*h*.5,v-.11,w,lip,edge)
  }
  if(w>1.12)s.wall(u,y,v-.065,.061,h,iron)
  s.wall(u,y+h*.197,v-.092,w,.061,iron)
  s.box(u,y-h*.5-.04,v-.084,w+.24,.12,.34,limestone)
}

// The old town hall has three different setbacks and a taller chamber
// between the wings. Each sash sits just ahead of the scanned opening.
function chambers(s){
  const {box,wall,lit}=s
  const limestoneTrim=0xc9b69b
  function band(a,x,y,v,w,h,color){
    a.box(x,y,v,w,h,.37,color)
    a.box(x,y+h*.46,v-.056,w+.039,.042,.392,limestone)
    a.wall(x,y-h*.38,v-.194,w,.035,slate)
  }
  function wing(a,x,w,v,h=10.91){
    a.stone(x,h*.5,v,w,h,0xe3cdb1)
    for(const [y,k] of [[.46,.39],[3.58,.26],[h-.53,.26],[h-.13,.19]])band(a,x,y,v-.12,w+.12,k,k>.3?stone:limestoneTrim)
    for(const k of both){
      a.box(x+(w/2-.218)*k,h*.5,v-.09,.433,h-.21,.25,limestoneTrim)
      for(let j=.98;j<h-.7;j+=.46)a.wall(x+(w/2-.218)*k,j,v-.221,.46,.023,stone)
    }
  }
  wing(s,-8.33,7.33,2.436,10.84)
  wing(s,.382,10.04,2.44,11.04)
  wing(s,9.6,8.34,1.43,11.39)
  for(const [floor,y] of [1.85,5.48,8.47].entries()){
    for(const [i,u] of [-10.05,-8.775,-7.86,-6.62,-3.89,4.41].entries()){
      if(i===5&&floor===0)continue
      sash(s,u,y,2.34,i<4?.641:.539,floor?2.16:1.62,36+i*11+floor)
    }
    for(let i=0;i<4;i++){
      const x=6.8+i*1.722
      sash(s,x,y,1.34,1.1,floor?2.18:1.65,19+i+floor*7)
      if(floor===2)band(s,x,9.76,1.25,1.39,.144,stone)
    }
  }
  // A raised bronze railing, vaulted entrances and a row of relief
  // panels under the upper arched windows.
  for(const [i,u] of [-1.62,-.347,.95,2.22].entries()){
    s.window(u,7.33,2.326,.86,2.18,i===2?ice:gold,limestoneTrim,true)
    sash(s,u,5.82,2.31,.86,1.54,72+5*i)
    box(u,6.926,2.36,.986,.512,.23,stone)
    for(const k of [-1,0,1])wall(u+k*.233,6.92,2.224,.138,.391,limestoneTrim)
  }
  box(.68,.19,1.664,8.59,.38,1.45,limestoneTrim)
  for(const u of [-1.18,1.694]){
    const y=2.37
    s.window(u,.389,2.234,2.138,3.03,gold,limestoneTrim,true)
    for(const k of both){
      const a=u+k*.505
      box(a,1.362,2.121,.973,1.944,.113,bronze)
      s.room(a,1.57,2.041,.824,1.343,Math.round(a*63),gold,.57)
      box(a,.723,2.053,.821,.422,.073,iron)
      box(u+k*.125,1.344,1.973,.045,.69,.079,brass)
    }
    box(u,y,2.071,2.189,.099,.39,bronze)
    for(let j=0;j<13;j++){
      const a=(j+.5)*Math.PI/13
      s.arch(u,y,2.028,1.261,j===6?1.32:1.232,.162,j%2?limestone:limestoneTrim,s.body,2,a-.116,a+.116)
    }
  }
  box(.63,3.78,1.562,8.712,.44,1.748,stone)
  band(s,.63,3.84,.704,8.982,.193,limestoneTrim)
  for(let i=-17;i<=17;i++)box(.63+i*.241,3.664,.675,.11,.146,.228,limestone)
  for(const x of [-2.53,.53,3.496]){
    box(x,3.536,1.413,1.282,.039,.307,pearl,lit)
    s.halo(x,3.383,1.434,1.79,gold,.51)
  }
  box(4.18,1.93,2.352,1.637,1.3,.197,bronze)
  wall(4.18,1.93,2.211,1.51,1.18,iron)
  for(let i=-3;i<=3;i++)wall(4.18,1.93+i*.13,2.201,.76+Math.cos(i)*.282,.034,brass)
  // The dial sits on a single disc well forward of the scan. No second
  // face or floating hands to shimmer from the expressway.
  box(.28,10.446,2.34,1.681,1.69,.569,stone)
  clockFace(s.f,s.b.signs,s.body,.28,10.446,2.84,1.57,1.12)
  for(let i=0;i<4;i++){
    const u=-.741+i*.67
    box(u,11.95,2.679,.459,1.08,.183,iron)
    for(let j=-3;j<=3;j++)wall(u,11.95+j*.123,2.573,.45,.044,j===-2?gold:bronze,j===-2?lit:s.body)
  }
  band(s,.28,12.762,2.594,4.651,.225,limestoneTrim)
  const east=s.flank(1),west=s.flank(-1)
  wing(east,-31.08,12.76,2.161,11.39)
  for(const [i,u] of [-35.68,-34.73,-32.17,-28.58,-26.76].entries()){
    for(let j=0;j<3;j++)sash(east,u,1.96+j*3.216,2.069,i>2?1.286:.618,1.92,i*5+j)
  }
  // Staggered bands follow the return and the recessed records wing.
  // On the inner return the doors open into a drivable delivery court.
  const rows=[
    [west,-36.68,-6.76,3.423,9.66,14],[west,10.18,20.7,3.961,9.26,6],
    [west,22.98,34.63,3.688,10.42,6],[east,-19.51,-9.55,18.553,9.83,5],
    [east,7.428,21.681,18.792,9.45,7],[east,21.681,36.61,18.792,9.45,7]
  ]
  for(const [index,[a,l,r,v,h,n]] of rows.entries()){
    wing(a,(l+r)*.5,r-l,v,h)
    const step=(r-l)/n
    for(let i=0;i<n;i++){
      const u=l+step*(i+.5)
      for(let j=0;j<3;j++){
        if(!j&&i===Math.floor(n*.5)&&index>2){
          a.doors(u,.064,v-.182,1.716,bronze,ice)
          continue
        }
        sash(a,u,1.952+j*2.906,v-.084,step*.543,1.614,i*17+j*3+index,iron)
      }
    }
  }
  for(const [a,u,v] of [[west,-35.89,3.18],[west,20.26,3.723],[east,-9.95,18.3],[east,21.48,18.52]]){
    a.drum(u,.165,v,.082,9.248,bronze,.077,8)
    for(let j=0;j<6;j++)a.box(u,.68+1.525*j,v,.225,.067,.29,iron)
  }
}

function borough(s){
  const {near,box,wall,glow,solid,lit,ground}=s
  for(const k of both){
    bed(s,9.81*k,-4.53,6.97,2.51,.71,stone)
    bench(s,9.81*k,-6.43,3.7)
    bed(s,13.5,42+18*k,3.08,9.46,.64,stone)
  }
  if(!near){
    // Administration block, two projecting vestibules, records wing
    // and works yard. Leave the rear delivery route open on the east.
    solid(.78,8.24,25.93,11.92,11.23)
    solid(8.06,2.13,11.37,1.16,10.52)
    solid(.63,1.49,8.21,1.24,4.16)
    solid(-7.91,25.43,10.41,22.51,10.41)
    solid(-8.13,57,10.95,40.56,9.72)
    solid(-.09,37.36,6.93,10.91,2.13)
    solid(4.1,34.99,1.68,5.59,1.93)
    solid(-1.03,65.35,3.94,8.04,3.51)
    solid(-.77,15.99,4.02,3.67,2.71)
    box(-1.03,1.28,65.35,3.94,2.56,8.04,stone)
    box(.93,.91,34.99,7.94,1.82,5.59,stone)
    for(const v of [16.47,42.21,67.34])solid(12.86,v,.25,.25,5.6,0)
    for(const k of both)solid(.68+k*4.49,-.36,.77,.77,3.62,1.9)
    solid(-14.7,21.92,.57,20.3,1.72,0)
    solid(-14.7,60.64,.57,23.61,1.72,0)
    box(.83,5.18,8.21,24.76,10.23,10.47,stone)
    box(.2,12.09,6,5.69,3.37,5.41,limestone)
    box(-7.63,4.32,25.13,7.61,8.41,23.82,stone)
    box(-7.88,4.4,59.75,8.26,8.69,32.32,stone)
    for(let i=-5;i<=5;i++){
      for(let j=0;j<3;j++)wall(.97+2.17*i,2.49+3*j,2.91,1.14,2.19,(i+j)%3?glass:0x917152)
    }
    for(const k of both){
      glow(5.03*k,3.1,-.4,8.47,0xffd994,.81)
      glow(11.34*k,4.6,2.41,8.19,0xffbf84,.53)
      glow(12.45,4.41,40+13*k,14.42,0xaad7ff,.72)
      glow(-2.57,3.13,40+19*k,9.21,0xffcc95,.62)
    }
    return
  }
  chambers(s)
  recordsYard(s)
  // Shallow stone landing, brass handrails and twin vestibule lamps.
  s.stairs(.68,.96,8.62,3,.122,.46,stone)
  for(const k of both){
    handrail(s,.68+3.82*k,.366,.96,.122,3)
    const x=.68+k*4.49
    box(x,1.06,-.36,.75,2.11,.75,stone)
    box(x,2.17,-.36,.94,.19,.94,limestone)
    s.drum(x,2.21,-.36,.25,.4,iron,.14,12)
    s.drum(x,2.61,-.36,.232,.8,pearl,.34,8,lit)
    s.drum(x,3.41,-.36,.45,.33,bronze,.093,8)
    s.halo(x,3.02,-.36,2.74,gold,.82)
  }
  box(.65,4.414,.678,8.16,.81,.32,iron)
  s.sign(.65,4.414,.49,7.92)
  for(const u of [-11.67,-6.14,-2.9,4.19,9.48,13.11]){
    const v=u<0?2.24:1.06
    box(u,.27,v,.49,.32,.46,iron)
    wall(u,.431,v-.21,.34,.096,pearl,lit)
    s.halo(u,.45,v-.11,1.12,gold,.6)
  }
  // Signal mast and clearance beacon, replacing a dense aerial scan.
  s.drum(.21,15.03,5.61,.094,4.32,slate,.051,8)
  for(let j=0;j<6;j++){
    box(.21,16.5+.428*j,5.62,2.52-j*.21,.057,.053,iron)
  }
  s.drum(.21,19.35,5.61,.089,.219,0xff4736,.069,8,lit)
  s.halo(.21,19.51,5.61,1.24,0xff3025)
  // The narrow rear court is visible from the adjoining side street.
  for(let i=0;i<15;i++)ground(10.87,20.53+i*3.3,3.88,.089,pearl,.066,s.b.paint??s.body)
  for(const v of [16.47,42.21,67.34]){
    s.drum(12.86,.04,v,.14,5.57,iron,.075,10)
    box(12.22,5.69,v,1.54,.13,.136,iron)
    box(11.88,5.58,v,.82,.11,.34,ice,lit)
    s.halo(11.84,5.46,v,2.52,ice,.55)
  }
  for(let j=0;j<9;j++)ground(7,19+j*6,.127,2.35,0xc3b195,.067,s.b.paint??s.body)
}

// A recessed pair of velvet cases, one on each side of the vestibule.
// The far ends of the corner cases meet behind an opaque brass return.
function showcase(s,u,w,depth){
  const v=1.97+depth/2
  s.box(u,2.57,v+depth/2,w,3.69,.08,iron)
  s.art('hearth',u,2.61,v+depth/2-.057,w-.18,3.42,.81)
  for(const k of both){
    s.box(u+k*w/2,2.61,v,.083,3.61,depth,bronze)
    s.box(u,2.61+k*1.76,v,w,.12,depth,iron)
    s.wall(u,2.61+k*1.68,1.93,w,.043,brass)
  }
  for(const k of (w>2.5?[-1,0,1]:[0])){
    const x=u+k*.858,y=k?1.64:1.97
    s.box(x,(y+.85)*.5,v,.66,y-.85,.57,coal)
    s.box(x,y,v,.67,.067,.58,brass)
    s.drum(x,y+.025,v,.198,.098,iron,.235,8)
    // Two staggered rings of crown facets, with a contrast edge at
    // the girdle. Alternate reflections of the floor, cases and spots.
    const tints=[0xf7ffff,0x65b9ea,0x3175ac,0xc0e7f9,0x4284a7,0xa7f7ff,0x72a0b6,0x275b87]
    const bottom=s.at(x,y+.087,v),table=s.at(x,y+.594,v)
    const point=(i,r,h)=>s.at(x+r*Math.sin(i*Math.PI/4),y+h,v-r*Math.cos(i*Math.PI/4))
    for(let j=0;j<8;j++){
      const a=point(j,.303,.439),c=point(j+1,.303,.439)
      const p=point(j+.5,.148,.594),q=point(j+1.5,.148,.594)
      const facet=(m,n,t,j,gain)=>s.lit.quad(m,n,t,t,tints[(j+k+8)%8],undefined,gain)
      facet(bottom,c,a,j,.81)
      facet(a,c,p,j+3,1.24)
      facet(c,q,p,6-j,.72)
      facet(p,q,table,j+1,1.36)
    }
    s.drum(x,4.07,v,.085,.223,bronze,.089,8)
    s.drum(x,4.04,v,.081,.033,pearl,.078,8,s.lit)
    s.halo(x,y+.467,v,.95,ice,.45)
  }
  if(s.b.panes)s.f.wall(s.b.panes,u,2.61,1.935,w,3.47,undefined,0xb2daf8)
}

function jeweller(a,shift){
  const {lit}=a
  a.doors(shift,.05,2.34,2.31,bronze,pearl)
  a.art('hearth',shift,4.38,2.14,2.26,.72,.6)
  for(const k of both){
    showcase(a,shift+5.91*k,3.12,.89)
    showcase(a,shift+2.38*k,2.03,1.57)
  }
  a.box(shift,5.97,1.19,7.21,.91,.38,iron)
  a.sign(shift,5.97,.959,6.68)
  a.box(shift,5.13,.25,7.27,.16,2.21,coal)
  a.box(shift,5.1,-.87,7.35,.247,.082,bronze)
  a.wall(shift,5.077,-.923,7.23,.047,pearl,lit)
  for(const k of both){
    a.beam([shift+k*3.38,6.39,1.31],[shift+k*3.38,5.15,-.78],.068,brass)
    a.box(shift+k*2.83,5.016,.28,.372,.086,.46,pearl,lit)
    a.halo(shift+k*2.82,4.92,.27,2.19,0xffcb91,.53)
  }
  for(let i=-1;i<=1;i++){
    const u=shift+i*4.62
    sash(a,u,8.81,1.81,1.87,3.21,i+85,iron)
    sash(a,u,14.47,1.81,1.64,2.48,i+73,iron)
  }
  for(let i=0;i<6;i++)sash(a,shift+(i-2.5)*2.376,18.718,1.782,1.022,1.74,19+i,iron)
  for(const k of both){
    const x=shift+k*4.166
    a.box(x,4.21,1.46,.244,.46,.416,bronze)
    a.box(x,4.167,1.23,.188,.373,.175,pearl,lit)
    a.halo(x,4.1,1.12,1.78,pearl,.57)
  }
  // Crossed brass balcony balusters and lacquered cap rails.
  for(const y of [6.68,7.48])a.box(shift,y,.65,16.47,.067,.066,bronze)
  for(let i=0;i<=18;i++){
    const x=shift-8.19+i*.91
    a.box(x,7.08,.65,.042,.81,.043,iron)
    if(i<18)for(const k of both)a.beam([x,7.08+.38*k,.65],[x+.91,7.08-.38*k,.65],.041,brass)
  }
}

// The model supplies the two public fronts, carved cornices and iron
// balcony. Complete the blank party walls as the return and service alley.
function atelier(s){
  const {near,box,solid}=s
  if(!near){
    solid(-.23,10.24,17.18,17.42,23.64)
    box(-.23,2.82,10.16,10.31,5.62,10.31,stone)
    box(-.23,14.22,10.16,15.93,17.26,15.84,stone)
    box(-.23,23.13,10.16,17.26,.81,17.26,limestone)
    for(const a of [s,s.flank(1)]){
      for(let j=0;j<3;j++)a.wall(5.76*(j-1),2.45,4.24,j===1?6.43:3.24,4.51,glass)
      a.glow(0,3.2,-.1,10.4,0xffba6f,.75)
      for(const k of both)a.glow(k*6.2,3.2,-.12,6.77,0xffe7b5,.68)
    }
    for(const a of [s.flank(0),s.flank(-1)])a.glow(3.71,3,.37,7.68,0x9bbef2,.59)
    return
  }
  jeweller(s,-.26)
  jeweller(s.flank(1),.24)
  for(const [i,a] of [s.flank(-1),s.flank(0)].entries()){
    a.stone(0,11.245,.936,18.182,22.41,0xe3cfad)
    for(const y of [.38,5.685,11.686,16.853,21.11]){
      a.box(0,y,.821,18.6,.219,.44,stone)
      a.box(0,y+.12,.779,18.68,.052,.543,limestone)
    }
    for(const k of both){
      a.box(8.78*k,11.21,.817,.765,22.385,.493,stone)
      for(let j=0;j<34;j++)a.box(8.78*k,.48+j*.649,.553,.783,.603,.129,limestone)
      a.box(k*2.061,3.016,.576,.229,.548,.194,brass)
      a.wall(k*2.061,3.056,.464,.175,.441,pearl,a.lit)
      a.halo(k*2.061,3.039,.371,1.823,pearl)
    }
    a.box(0,4.659,.187,4.551,.239,1.53,slate)
    a.box(0,4.552,-.486,4.227,.116,.113,brass)
    for(const k of both)a.beam([1.88*k,5.449,.682],[1.88*k,4.722,-.496],.054,bronze)
    for(let j=-2;j<=2;j++){
      const x=3.3*j
      for(const [row,h] of [7.16,13.21,17.98].entries()){
        const id=(i+j+row+6)%4
        a.window(x,h,.817,1.84,[3.21,2.57,1.91][row],id===0?gold:null,stone)
      }
      if(j===0)a.doors(x,.07,.827,2.96,iron,ice)
      else a.window(x,1.34,.8,1.92,2.88,null,stone,true)
    }
    for(const j of both)a.drum(8.139*j,.19,.547,.093,21.82,slate,.092,8)
    a.box(0,5.94,.91,17.25,.35,1,limestone)
    a.box(0,5.31,1.14,17.28,.118,.66,bronze)
  }
}

export const mews={atelier,borough}

// Archive rooms at the street end of the west wing and across the court.
function recordsYard(s){
  for(const [a,w,h,seed] of [
    [s.wing(-7.58,72.41,10.18,9.64).flank(0),10.18,9.87,24],
    [s.wing(7.57,8.26,12.63,10.69).flank(0),12.63,10.77,89],
    [s.wing(-2.71,44.38,4.11,6.21,Math.PI/2),4.11,11.74,51]
  ]){
    const count=Math.max(2,Math.floor(w/2.02)),step=(w-.5)/count
    a.stone(0,h*.5,0,w,h,0xb9bdba)
    for(const y of [.31,3.43,h-.39]){
      a.box(0,y,-.076,w+.17,.26,.364,stone)
      a.wall(0,y+.097,-.275,w,.038,limestone)
    }
    for(let i=0;i<count;i++){
      const u=(i+.5-count/2)*step
      for(let j=0;j<3;j++){
        if(j===0&&i===Math.floor(count/2)){
          a.doors(u,0,-.107,1.62,iron,ice)
          a.box(u,3.98,-.52,2.61,.162,1.26,slate)
          a.box(u,3.85,-.92,1.59,.077,.21,pearl,a.lit)
          continue
        }
        sash(a,u,j*(h-1)/3+2.12,-.09,step*.564,1.66,seed+i*3+j,iron)
      }
      a.box(u-step*.5,h*.5,-.065,.104,h,.201,limestone)
    }
  }
  const side=s.flank(1)
  for(const [u,width,v,h] of [[37.361,1.604,18.652,9.54],[2.911,1.641,22.61,6.318],[6.221,2.139,15.90,10.94]]){
    side.box(u,h*.5,v,width,h,.351,stone)
    for(let j=.398;j<h-.16;j+=.51)side.box(u,j,v-.187,width+.086,.472,.129,limestone)
    side.box(u,h-.044,v-.025,width+.29,.244,.611,slate)
  }
  const office=s.wing(-1.03,65.35,3.94,8.04)
  const booth=s.wing(.93,34.99,7.94,5.59)
  for(const [wing,h] of [[office,2.5],[booth,1.99]]){
    for(const a of [wing,wing.flank(0),wing.flank(1)]){
      const {w}=a
      a.stone(0,h*.5,-.055,w,h,0xc2b3a2,'kiln')
      a.box(0,.218,-.094,w,.358,.22,slate)
      a.box(0,h-.112,-.102,w+.14,.163,.26,bronze)
      if(w<4.5){
        a.box(0,1,-.13,1.321,2,.203,iron)
        sash(a,0,1.41,-.259,1.106,.766,29,slate)
        a.box(.438,.917,-.302,.112,.043,.136,brass)
      }else for(const k of both)sash(a,w*.239*k,h-.832,-.12,1.783,.817,38+5*k,slate)
    }
  }
  booth.box(0,2.043,booth.d/2,8.418,.122,5.946,slate)
  // Standing seams on the sloping zinc roof. The high edge meets
  // the records wall and a narrow folded gutter shelters the windows.
  const p=(u,v)=>office.at(u,3.669-(u+2.067)*.237,v)
  for(let i=0;i<17;i++){
    const z=i*.496-.175
    office.body.quad(p(-2.123,z),p(2.24,z),p(2.24,z+.496),p(-2.123,z+.496),0x627c84)
    office.beam([-2.123,3.738,z],[2.24,2.699,z],.073,slate)
  }
  // Close both rake ends and the narrow space between wall and gutter.
  for(const z of [-.124,8.216]){
    office.body.quad(office.at(-2.06,2.475,z),office.at(2.159,2.475,z),
      office.at(2.159,2.69,z),office.at(-2.06,3.701,z),slate)
  }
  office.box(2.058,2.531,4.041,.21,.25,8.422,slate)
  office.box(2.211,2.62,4.041,.169,.28,8.466,iron)
  office.drum(2.145,.087,.46,.07,2.407,iron,.071,8)
}

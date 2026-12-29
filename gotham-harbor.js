import {randomSequence} from './scenery.js'
import {cable} from './city-route-art.js'
import {panel,windowPanel} from './gotham-art.js'

const stone=0x697383,iron=0x29364b,bronze=0x8a6445,cream=0xf9ce8a,ice=0x8bdeff
const sides=[-1,1]

// Chamfered stone corners, recessed windows behind the piers and
// progressively narrower courses give the spire a readable silhouette
// from the river. Keep window modules in metres on each successive floor.
function landmark(b,x,z,scale,accent,max){
  const p=b.frame(x,z,1,0)
  const block=(y,w,h,d,color,batch=b.props)=>p.box(0,y*scale,0,w*scale,h*scale,d*scale,color,batch)
  p.box(0,-3.16,0,110*scale,6.19,85*scale,iron,b.foundation)
  const floors=[
    [0,19,96,73],[19,37,87,63],[37,62,72,53],[62,97,58,43],
    [97,126,51,37],[126,224,46,33],[224,241,42,30],[241,253,36,25],
    [253,265,31,20],[265,274,23,15]
  ]
  for(const [bottom,top,width,depth] of floors){
    const h=(top-bottom)*scale,w=width*scale,d=depth*scale
    const y=(bottom+top)*.5*scale
    for(const k of sides)for(const [dx,dz,span] of [[k,0,w],[0,k,d]]){
      const face=b.frame(x-dz*w/2,z+dx*d/2,dx,dz)
      const bays=Math.max(3,Math.round(span/(scale*4.6)))
      face.wall(b.city,0,y,0,span,h,windowPanel(6,bays/4,Math.round((top-bottom)/3.48)/8,bottom+dx*5+dz),
        0xe6dbc8,dx===1?.86:.64)
      for(let j=0;j<=bays;j++){
        if(!max&&j&&j<bays)continue
        const u=(span-.82)*(j/bays-.5)
        const edge=j===0||j===bays
        face.box(u,y,-.38,edge?1.34:.56,h,.97,edge?0x726f64:0x464b52)
        if(edge||bottom>=224||bottom===0){
          const l=bottom<126?.36:1
          face.wall(b.lights,u,y+h*(1-l)*.5,-.91,edge?.22:.11,h*l,undefined,
            bottom>215?accent:cream,bottom>215?1.46:.45)
        }
      }
      if(top>=224)for(const k of sides)b.halo(face.at(k*span*.4,top*scale,-1.2),8,accent,.48)
    }
    block(top,width+1.81,.87,depth+1.81,stone)
    block(top-.87,width+1.97,.28,depth+1.97,top>200?accent:bronze,b.lights)
  }
  for(let j=0;j<12;j++){
    const w=j<4?13:11-(j-4)*.79
    block(275+j*3,w,3,w,stone)
    block(276+j*3,w+.39,.49,w+.39,j%3===1?cream:accent,b.lights)
  }
  for(const [y,w,h] of [[318,3.5,23],[340,1.5,24],[356,.68,11]])block(y,w,h,w,iron)
  for(const y of [311,330,349,362]){
    block(y,1.61,1.36,1.61,0xff3927,b.lights)
    b.halo([x,y*scale,z],10,0xff351c,1.21)
  }
  b.spill([x,0,z],75,accent,.85)
}

function wharf(b,p,width,depth,max,random){
  p.box(width/2,-3.23,depth/2,width,5.83,depth,iron,b.foundation)
  p.box(width/2,-.25,depth/2,width+.41,.33,depth+.74,stone,b.foundation)
  p.box(width/2,-.92,-.56,width,.52,.75,iron,b.metal)
  for(let u=3;u<width;u+=17.6){
    const tint=random()<.33?ice:cream
    p.box(u,-2.72,-.98,.86,6.6,.84,iron,b.foundation)
    p.box(u,.62,-.98,.67,.26,.67,tint,b.lights)
    b.spill(p.at(u,0,-1.35),17,tint,.85)
    if(max){
      p.box(u,2.08,.84,.16,4.6,.16,stone,b.metal)
      p.box(u,4.37,.84,1.43,.17,.57,tint,b.lights)
      b.halo(p.at(u,4.35,.45),4.8,tint,.95)
    }
  }
}

// The outer shoreline uses the same atlas and storey spacing as downtown.
// Draw a complete block with four faces, a cornice and a rooftop plant,
// reserving a fine relief pass for the blocks closest to the road.
function embankment(b,p,start,len,rows,clear,max,random){
  const [x,,z]=p.at(start,0,0)
  const [a,,c]=p.at(start+1,0,0)
  wharf(b,b.frame(x,z,a-x,c-z),len,rows*56+17,max,random)
  for(let row=0;row<rows;row++){
    let u=4
    while(u<len-37){
      const w=26+random()*18,d=29+random()*15
      const [cx,,cz]=p.at(start+u+w/2,0,43+row*55)
      u+=w+6+random()*6
      const h=18+3.47*Math.floor((12+row*8)*random()+random()**3*39)
      if(!clear(cx,cz,Math.hypot(w,d)/2+3,h))continue
      const q=b.frame(cx,cz,a-x,c-z)
      const type=Math.floor(random()*8)
      const tint=[0xffead3,0xb6d6fb,0xf9e8db,0xc9d3e6][Math.floor(random()*4)]
      for(const k of sides){
        const front=Math.floor(65536*random()),end=Math.floor(65536*random())
        q.wall(b.city,0,h/2-.3,k*d/2,w,h,windowPanel(type,w/25,h/28,front),tint,.87)
        const side=b.frame(cx,cz,c-z,x-a)
        side.wall(b.city,0,h/2-.3,k*w/2,d,h,windowPanel(type,d/25,h/28,end),tint,.55)
      }
      q.box(0,h-.22,0,w+.61,.87,d+.61,stone)
      q.box(0,h+2,0,.67*w,4,.68*d,iron)
      if(h>98){
        q.box(0,h+7,0,.55*w,6,.57*d,iron)
        q.box(0,h+10,0,.57*w,.43,.59*d,type%3?cream:ice,b.lights)
        q.box(0,h+15,0,.33,10,.33,stone)
        q.box(0,h+20,0,.52,1,.52,0xff402d,b.lights)
        b.halo(q.at(0,h+20,0),3.2,0xff392a,.89)
      }
      if(max&&row===0){
        for(let j=0;j<6;j++){
          const rx=(j/5-.5)*(w-.6)
          q.box(rx,h/2,-d/2,.6,h,.81,stone)
          if(type===4||type===6){
            q.wall(b.lights,rx,h*.54,-d/2-.43,.14,h*.82,undefined,type===4?ice:cream,.67)
          }
        }
        q.box(0,6,-d/2,w+.7,.64,3.36,iron)
        q.wall(b.lights,0,5.71,-d/2-1.7,w-.5,.16,undefined,cream)
      }
    }
  }
}

function dockCrane(b,p,u){
  const rust=0xbe6337
  const box=(x,y,z,w,h,d,tint)=>p.box(x+u,y,z,w,h,d,tint,b.metal)
  const at=(x,y,z)=>p.at(x+u,y,z)
  for(const k of sides){
    for(const side of sides){
      box(k*5,10,13+side*7,2,20,2,rust)
      box(k*5,.61,13+side*7,3,1.6,5,iron)
      cable(b.metal,at(k*5,3,13+side*7),at(k*5,20,13-side*7),.52,rust)
    }
    box(k*4,31,15,1.23,28,1.25,rust)
    for(const end of [-36,-19,39])cable(b.metal,at(k*4,45,15),at(k*4,22,end),.23,stone)
    box(k*4,21,-1,.94,1.67,88,rust)
    p.box(u+k*4,22,-45,.51,.76,.55,0xff3826,b.lights)
    b.halo(at(k*4,22,-45),4,0xff4633,.84)
    for(const z of [-35,-15,5,29]){
      p.box(u+k*4,20.11,z,.85,.21,1.45,cream,b.lights)
      b.spill(at(k*4,20,z),21,cream,.77)
    }
    cable(b.metal,at(k*1.33,20,-25),at(k*1.33,5,-25),.105,iron)
  }
  box(0,45,15,10.2,1.44,2.51,rust)
  box(0,19,14,14,2,20,iron)
  box(0,22,33,8,5,9,iron)
  box(0,5,-25,5.6,1.24,1.95,rust)
  p.box(u,46,15,1,.9,1,0xff5241,b.lights)
  b.halo(at(0,46,15),7,0xff5141,1.16)
}

const crates=[0xba4936,0x22567c,0x2b736a,0xac752e,0x777f8e]
function docks(b,x,z,length,dx,dz,max,random){
  const p=b.frame(x,z,dx,dz)
  wharf(b,p,length,126,max,random)
  for(let u=46;u<length-30;u+=91){
    dockCrane(b,p,u)
    p.box(u,6,98,83,13,49,iron,b.metal)
    p.wall(b.city,u,6,73.4,81,11.76,panel(7,3,.46),0xf5d8aa)
    p.box(u,13,98,84,1.12,50,stone,b.metal)
    for(let j=0;j<6;j++){
      const top=Math.ceil(3*random())
      for(let i=0;i<top;i++){
        const shift=j*13+u-34
        p.box(shift,i*2.52+1.24,41,12.2,2.45,2.53,crates[Math.floor(5*random())],b.metal)
        if(max)for(const k of sides)p.box(shift+k*5.87,i*2.52+1.24,39.63,.16,2.44,.24,iron,b.relief)
      }
    }
  }
}

// Differently tapered bow and stern, a lit wheelhouse and navigation
// lights, with the water passing just above the anti-fouling paint.
function freighter(b,p,random){
  const hull=[[-97,0],[-87,8],[-70,13],[56,13],[78,10],[94,4],[97,0]]
  for(const k of sides){
    for(let i=1;i<hull.length;i++){
      const [x,a]=hull[i-1],[u,c]=hull[i]
      const q=(x,d,y)=>p.at(x,y,d*k)
      b.metal.quad(q(x,a,-7),q(u,c,-7),q(u,c,1),q(x,a,1),iron)
      b.metal.quad(q(x,a+.036,-6),q(u,c+.036,-6),q(u,c+.036,-4.2),q(x,a+.036,-4.2),0x9f362b)
      b.metal.quad(q(x,a,1),q(u,c,1),q(u,0,1),q(x,0,1),stone)
      b.lights.quad(q(x,a,1),q(u,c,1),q(u,c,1.22),q(x,a,1.22),cream)
      b.spill(q(x,a,1),18,ice,.77)
    }
    p.box(-55,8.56,k*7.65,.71,.61,.67,k>0?0x2af7af:0xff336a,b.lights)
  }
  for(let j=0;j<7;j++)for(let h=0;h<2;h++){
    p.box(j*13-29,2.3+h*2.57,0,12.5,2.55,18,crates[Math.floor(random()*5)],b.metal)
  }
  p.box(-56,5.58,0,23,9.3,17,0xb1b2a5,b.metal)
  p.box(-56,11.45,0,17,3.1,21,stone,b.metal)
  for(let i=0;i<7;i++)p.box(-63+i*2.3,11.53,0,1.82,1.54,21.27,cream,b.lights)
  p.box(-56,13.2,0,19,.6,22,iron,b.metal)
  p.box(-56,19,0,.51,12,.52,stone,b.metal)
  p.box(-56,25,0,.6,1,.62,0xff3527,b.lights)
  b.halo(p.at(-56,25,0),5,0xff4928,1.21)
  b.spill(p.at(-56,0,0),36,cream,1)
}

export function harbor(b,max,clear){
  const random=randomSequence(51562)
  // Cut out the river mouths, the bridge ends and both exposed quays.
  for(const [x,z,dx,dz,len,rows] of [
    [-1090,-258,0,1,451,2],[-1065,275,0,1,474,2],
    [-782,969,1,0,521,2],[286,908,1,0,435,2],
    [-1843,-116,1,0,550,2],[-2035,531,-1,0,398,2],
    [-1132,1359,-1,0,389,3],[953,1669,-1,0,620,2],
    [2464,1151,-1,0,510,3],[2580,28,0,1,830,2],
    [2101,231,1,0,296,2],
    [1266,510,-1,0,155,2],[1092,791,1,0,305,2],
    [587,2076,1,0,344,2],[-449,2067,-1,0,905,2],
    [-885,-644,1,0,445,2]
  ])embankment(b,b.frame(x,z,dx,dz),0,len,rows,clear,max,random)
  for(const [x,z,scale,color] of [
    [-978,236,1,cream],[-483,807,.75,ice],[1218,450,.76,0xff8873],[2257,1262,.91,ice],
    [-1651,-265,.62,ice],[907,1757,.71,cream]
  ])landmark(b,x,z,scale,color,max)
  docks(b,-825,1264,430,-1,0,max,random)
  docks(b,-1447,906,321,0,-1,max,random)
  docks(b,1446,1489,433,-1,0,max,random)
  docks(b,2325,-627,366,0,1,max,random)
  freighter(b,b.frame(-728,1195,1,0),random)
  freighter(b,b.frame(-1402,703,0,1),random)
  freighter(b,b.frame(1400,1433,1,0),random)
  freighter(b,b.frame(240,1737,0,1),random)
}

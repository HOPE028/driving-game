// Ground survey on the straight through Tricorner. U follows the road
// from station 450, V points inland. The railway and southern depot are
// independent of the scenery grid, including at streaming boundaries.
export const axis={x:-2667.83993556,z:6981.70198222,rx:.9639926182,rz:-.2659289981}
export const gates=[53,159,265],yardHalfWidth=8.55
const blocks=[0,106,212,318],sides=[-1,1]
export const left=-62,right=380,front=14,back=216
export const loadingGate={u:gates[1],v:-back,depth:10,half:10}

export function terminalPoint(u,v){
  const {x,z,rx,rz}=axis
  return {x:x+rx*u+rz*v,z:z+rz*u-rx*v}
}

export function terminalAt(x,z,pad=0){
  const dx=x-axis.x,dz=z-axis.z
  if(Math.abs(dx)>432+pad||Math.abs(dz)>319+pad)return false
  const u=dx*axis.rx+dz*axis.rz,d=dx*axis.rz-dz*axis.rx
  if(Math.abs(d)<=front+pad&&Math.abs(d)>=yardHalfWidth-pad&&
    gates.some(gate=>Math.abs(gate-u)<=10+pad))return true
  if(d<=loadingGate.v+pad&&d>=loadingGate.v-loadingGate.depth-pad&&
    Math.abs(u-loadingGate.u)<=loadingGate.half+pad)return true
  return u>=left-pad&&u<=right+pad&&Math.abs(d)>=front-pad&&Math.abs(d)<=back+pad
}

function rectangle(u,v,w,d){
  return {points:[terminalPoint(u-w/2,v-d/2),terminalPoint(u+w/2,v-d/2),
    terminalPoint(u+w/2,v+d/2),terminalPoint(u-w/2,v+d/2)]}
}

// The map, scenery, solid contacts and loose fixtures share a single plan.
// Keep each span short enough to cull separately from the next aisle.
export const terminal=[],aprons=[],storage=[]
function add(type,u,v,fields){
  terminal.push({type,u,v,...fields,...terminalPoint(u,v)})
}
function strip(type,a,b,v,fields){
  const n=Math.ceil((b-a)/71),w=(b-a)/n
  for(let i=0;i<n;i++)add(type,a+(i+.5)*w,v,{w,...fields})
}
for(const s of sides){
  const rear=s*back
  aprons.push(rectangle(159,s*115,442,202))
  for(const v of [39,89,139,190])strip('pad',left,right,s*v,{d:v===190?52:50})
  if(s>0)strip('fence',left,right,rear)
  else{
    const {u,half}=loadingGate
    strip('fence',left,u-half,rear)
    strip('fence',u+half,right,rear)
    add('gate',u,rear,{s:1,number:7})
    add('lane',u,-195,{s:-1,exit:true})
  }
  for(const u of [left,right]){
    for(let j=0;j<4;j++)add('fence',u,s*(front+(j+.5)*50.5),{w:50.5,across:true})
  }
  let start=left
  for(const u of gates){
    strip('fence',start,u-10,s*front)
    start=u+10
    if(s>0)add('crossing',u,168)
    add('gate',u,front*s,{s,number:gates.indexOf(u)+1+(s<0?3:0)})
    for(const v of [42,95,148])add('lane',u,v*s,{s})
  }
  strip('fence',start,right,s*front)
  for(const [i,u] of blocks.entries()){
    for(const [j,v] of [35,65,95,125,155].entries()){
      if(s<0&&((i===0||i===3)&&(j===1||j===2)||j===4))continue
      const count=(i*3+j+(s>0?0:3))%4===1?5:6
      const w=count*12.41,rows=(j+i)%3===0?3:2
      const tag=i+1+4*j+(s<0?20:0)
      add('stacks',u,v*s,{count,rows,tag,s})
      storage.push(rectangle(u,v*s,w,rows*2.6))
    }
    if(s<0){
      if(i===0||i===3){
        add('warehouse',u,-80,{i})
        storage.push(rectangle(u,-80,69,42))
      }
      if(i===1||i===2){
        add('works',u,-177,{i})
        storage.push(rectangle(u,-177,68,54))
      }else add('salvage',u,-177,{i})
    }
    // Floodlights sit outside the marked paths, on the short face
    // of a stack or at a corner of the loading shed.
    for(const v of [35,95,155])add('flood',u-39.75,s*v,{s})
  }
}
for(const [u,v,shift] of [[-10,35,2],[194,65,-2],[325,125,4],[86,155,-1],[102,-65,3],[231,-35,-3]]){
  add('crane',u,v,{shift})
}

for(const v of [177,185,205])strip('rail',left+4,right-4,v)
for(const [u,v,dir,ids] of [
  [-41,177,1,[0,5,5,6,11,2,1,8,7,7,10,10,12,12,13,4,3,9]],
  [355,185,-1,[0,1,3,3,5,6,6,6,12,13,11,11,8,8,7,10]],
  [64,205,1,[11,11,5,6,5,12,13,13,11,7,9,4,3,8,10,1,10,1,1,2,6,6]]
]){
  let cursor=u
  for(const id of ids){
    const w=id===0?11.13:id===2?5.84:id>11?8.05:10.06
    add('wagon',cursor+dir*w/2,v,{id,dir})
    cursor+=dir*(w+.32)
  }
  storage.push(rectangle((u+cursor)/2,v,Math.abs(cursor-u),3.3))
}

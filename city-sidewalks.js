import {randomSequence} from './scenery.js'

const clamp=x=>Math.min(1,Math.max(0,x))
const ease=x=>x*x*(3-2*x)

export function pedestrian(random,x,z,dx,dz,span,role,covered=false){
  const height=.883+.165*random(),speed=1.03+.58*random()
  const pause=.98+random()*3.1
  return {x,z,dx,dz,span,role,covered,height,speed,pause,
    start:random()*2*(span/speed+.48+pause),phase:random()*Math.PI*2,
    build:.89+.2*random(),style:random(),rank:random(),coat:random(),shade:random()}
}

// Register the real, uninterrupted lengths while the streets are built.
// Give each party its own stretch between corners, with gaps for turning.
// The separate seed leaves every building and shop sign in place.
export function sidewalks(){
  const random=randomSequence(47228),people=[]
  function add(x,z,dx,dz,span,role,covered=false){
    people.push(pedestrian(random,x,z,dx,dz,span,role,covered))
  }
  function street(x,z,rx,rz,length,inset,downtown,park){
    const span=length-2*Math.max(6,inset)
    if(span<8)return
    const n=Math.max(1,Math.round(span/(downtown?16:park?27:39)))
    for(let i=0;i<n;i++){
      if(!downtown&&random()<.31)continue
      const u=span*((i+.5)/n-.5),d=park?2+2*random():1.97+.35*random()
      add(x+rx*u+rz*d,z+rz*u-rx*d,rx,rz,span/n-2,'walk')
    }
  }
  function shop(p,u,d,w,id,busy=false){
    const [x,,z]=p.at(u,0,d)
    const close=busy||Math.abs(x)<255&&Math.abs(z)<275
    if(random()>(close?.58:.13))return
    const awning=id===1||id===3||id===6
    const pair=awning&&w>7&&random()<.6
    const at=pair?1:0
    const [sx,,sz]=p.at(u+1,0,d),rx=sx-x,rz=sz-z
    const side=random()<.5?-1:1
    for(let i=0;i<=at;i++){
      const a=pair?(i-.5)*1.04:side*w*.16
      const [px,,pz]=p.at(u+a,0,d-(awning?1.1:.87))
      const angle=pair?(i===0?.31:Math.PI-.31):side*(.88+.49*random())
      const dx=Math.cos(angle)*rx-Math.sin(angle)*rz
      const dz=Math.cos(angle)*rz+Math.sin(angle)*rx
      add(px,pz,dx,dz,0,pair?'talk':'phone',awning)
      if(pair)people.at(-1).partner={x:-2*a*rx,z:-2*a*rz}
    }
  }
  function clearPaths(props){
    // A gantry can stand on the walking line. Keep room for the
    // umbrella as well as the feet, testing the entire walking segment.
    for(let i=people.length-1;i>=0;i--){
      const p=people[i]
      if(!p.span)continue
      const w=.85+Math.abs(p.dx)*p.span/2,d=.85+Math.abs(p.dz)*p.span/2
      let clear=false
      for(const shift of [0,.18,.36,.54,-.18]){
        const x=p.x+p.dz*shift,z=p.z-p.dx*shift
        let obstructed=false
        props.query(x-w,z-d,x+w,z+d,box=>{
          if(box.height>1.63)obstructed=true
        })
        if(obstructed)continue
        p.x=x;p.z=z;clear=true
        break
      }
      if(!clear)people.splice(i,1)
    }
  }
  return {street,shop,people,clearPaths}
}

// Smooth stops use the same distance integral as the foot animation.
// Time belongs to the trip. Extra camera passes cannot advance a step.
export function strideAt(p,time,out={}){
  out.moving=false
  if(!p.span){
    out.x=p.x;out.z=p.z;out.dx=p.dx;out.dz=p.dz
    out.pace=out.stride=0
    return out
  }
  const ramp=.48,walk=p.span/p.speed+ramp,leg=walk+p.pause
  const cycle=(p.start+time)%(2*leg)
  const t=cycle%leg,back=cycle>=leg
  const up=clamp(t/ramp),down=clamp((walk-t)/ramp)
  const d=t<ramp?p.speed*ramp*.5*up*up:
    t>walk-ramp?p.span-p.speed*ramp*.5*down*down:p.speed*(t-.5*ramp)
  const u=(d-p.span*.5)*(back?-1:1)
  out.x=p.x+u*p.dx
  out.z=p.z+u*p.dz
  const angle=Math.PI*((back?1:0)+ease(clamp((t-walk)/p.pause)))
  out.dx=p.dx*Math.cos(angle)-p.dz*Math.sin(angle)
  out.dz=p.dx*Math.sin(angle)+p.dz*Math.cos(angle)
  out.pace=up*down
  out.stride=d/(1.26*p.height)
  return out
}

// Look ahead along a vehicle's motion, including a car skidding sideways.
// Prefer a short step out of its swept footprint. If a shop blocks that
// side, check the other shoulder before moving. No collision boxes are
// added to the sidewalk, which stays fully drivable.
export function stepAside(p,pose,car,props,time){
  if(Math.abs((car.groundY??0)-(p.y??0))>2)return
  // Move friends together. Make one swept footprint for both so the
  // nearer person cannot step right through their companion.
  const ux=p.crime?0:(p.partner?.x??0)*.5,uz=p.crime?0:(p.partner?.z??0)*.5
  const dx=pose.x+ux-car.x,dz=pose.z+uz-car.z
  const vx=car.vx||0,vz=car.vz||0,speed=Math.hypot(vx,vz)
  if(Math.abs(dx)>6+Math.abs(vx)*1.15||Math.abs(dz)>6+Math.abs(vz)*1.15||car.lift>2)return
  const c=Math.cos(car.yaw),s=Math.sin(car.yaw)
  const rx=speed>1?-vz/speed:c,rz=speed>1?vx/speed:-s
  const along=dx*rz-dz*rx,across=dx*rx+dz*rz
  const side=Math.abs(rx*c-rz*s),slip=Math.abs(rx*s+rz*c)
  const {width,length}=car.spec
  const reach=.5*(length*side+width*slip)+.68+Math.abs(ux*rz-uz*rx)
  const gap=.5*(width*side+length*slip)+.93+Math.abs(ux*rx+uz*rz)
  if(speed>2&&Math.abs(along)<reach+1.75&&Math.abs(across)<gap+1.26){
    p.look={x:car.x,z:car.z,until:time+1.85+.94*(p.style??.5)}
  }
  if(along< -reach||along>reach+speed*1.15||Math.abs(across)>gap)return
  const sign=p.move&&p.move.until>time&&Math.abs(p.move.x*rx+p.move.z*rz)>.1?
    Math.sign(p.move.x*rx+p.move.z*rz):across>=0?1:-1
  for(const k of [sign,-sign]){
    const shift=k*gap-across
    const x=rx*shift,z=rz*shift
    const left=pose.x+ux-Math.abs(ux)+Math.min(0,x),top=pose.z+uz-Math.abs(uz)+Math.min(0,z)
    let blocked=false
    props.query(left-.29,top-.29,left+2*Math.abs(ux)+Math.abs(x)+.29,
      top+2*Math.abs(uz)+Math.abs(z)+.29,()=>{blocked=true})
    if(blocked)continue
    p.move={x,z,until:time+(speed>2?1.05:.38)}
    break
  }
}

export function react(p,pose,time,step){
  const facing=p.facing??Math.atan2(pose.dz,pose.dx)
  const looking=p.look&&time<p.look.until
  const active=p.move&&time<p.move.until
  const targetX=active?p.move.x:0,targetZ=active?p.move.z:0
  let x=p.offsetX??0,z=p.offsetZ??0
  const dx=targetX-x,dz=targetZ-z
  const d=Math.hypot(dx,dz)
  if(d>.001){
    const flee=p.crime?.running&&p.crime.offender===p
    const travel=Math.min(d,step*(active?p.move.scene&&!flee?2.46:3.8:1.38))
    x+=dx*travel/d
    z+=dz*travel/d
    p.offsetX=x
    p.offsetZ=z
    p.steps=(p.steps??0)+travel
    if(travel>0){
      pose.dx=dx/d
      pose.dz=dz/d
      pose.pace=1
      pose.stride=p.steps/((flee?1.83:1.26)*p.height)
      pose.moving=true
    }
  }
  pose.x+=x
  pose.z+=z
  if(looking&&(!pose.moving||p.move?.scene&&p.crime?.victim===p)){
    pose.dx=p.look.x-pose.x
    pose.dz=p.look.z-pose.z
    pose.moving=true
    pose.pace=0
  }
  const angle=Math.atan2(pose.dz,pose.dx)-facing
  const turn=Math.atan2(Math.sin(angle),Math.cos(angle))
  p.facing=facing+Math.max(-step*6,Math.min(step*6,turn))
  pose.dx=Math.cos(p.facing)
  pose.dz=Math.sin(p.facing)
  if(!active&&d<=.001)p.move=null
  if(!looking&&!p.move&&Math.abs(turn)<.01)p.look=p.facing=null
}

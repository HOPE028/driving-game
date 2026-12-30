import {Vector3} from './vendor/three.core.min.js'
import {animate,bodyPoints,canopy,heldPoint} from './gotham-skeleton.js'

const clamp=(x,a,b)=>Math.min(b,Math.max(a,x))
const radius=[.149,.141,.102,.078,.072,.129,.085,.086,.058,.102,.078,.072,.129,.085,.086,.058,.112]
const mass=[6,4.8,4,1.7,1,10,4.5,1.2,.6,4,1.7,1,10,4.5,1.2,.6,9]
const totalMass=mass.reduce((a,b)=>a+b)
const jointLimit=30

// Sweep the torso through the moving car's local frame, including a
// sideways skid. Only an actual overlap with a closing surface counts.
// A near miss, the same XZ on a flyover, or a stopped car is harmless.
export function pedestrianHit(p,pose,car,dt){
  const dx=pose.x-car.x,dz=pose.z-car.z
  const vx=car.vx??0,vz=car.vz??0
  if(Math.abs(dx)>4+dt*Math.abs(vx)||Math.abs(dz)>4+dt*Math.abs(vz))return
  const floor=car.bottomY??(car.groundY??0)+(car.lift??0)
  if(floor>p.y+p.height*1.64||floor+car.spec.height<p.y+.09)return
  const speed=Math.hypot(vx,vz)
  if(speed<2.35)return
  const c=Math.cos(car.yaw),s=Math.sin(car.yaw)
  const X=dx*c-dz*s,Z=dx*s+dz*c,U=vx*c-vz*s,V=vx*s+vz*c
  const w=car.spec.width*.5+.214,l=car.spec.length*.5+.195
  if(Math.abs(X)>w+Math.abs(U)*dt||Math.abs(Z)>l+Math.abs(V)*dt)return
  // Time since crossing the leading face must lie in the overlap
  // interval of both axes. Clamp negative entry for an initial overlap.
  const endX=(Math.sign(U)*w-X)/(U||1),endZ=(Math.sign(V)*l-Z)/(V||1)
  const tx=U?endX:Infinity,tz=V?endZ:Infinity
  const start=Math.max(0,U?tx-2*w/Math.abs(U):0,V?tz-2*l/Math.abs(V):0)
  const entry=Math.min(tx,tz)
  if(entry<start)return
  // The leading face counts only if it arrived during this tick.
  // For an existing overlap, test whether the nearest face is closing.
  // This lets a driver pull away from someone standing beside a door.
  const swept=entry<=dt
  const side=swept?tx<tz:w-Math.abs(X)<l-Math.abs(Z)
  const sign=side?Math.sign(swept?U:X):Math.sign(swept?V:Z)
  const nx=sign*(side?c:s),nz=sign*(side?-s:c)
  const closing=vx*nx+vz*nz
  if(closing<2.35)return
  // A brush with the outer corner transfers less speed than the
  // middle of the bumper. Keep the tangential component on a skid.
  // Express the offset along the tangent (nz, -nx). Its sign flips
  // on the opposite face so either bumper deflects outwards.
  const offset=clamp(side?-sign*Z/l:sign*X/w,-1,1)
  const force=Math.min(22,closing*(.74-.25*offset**2))
  const tangent=clamp((vx*nz-vz*nx)*.23+offset*force*.21,-6,6)
  return {nx,nz,vx:nx*force+nz*tangent,vz:nz*force-nx*tangent,
    lift:Math.min(5.8,.86+force*.32),height:floor+Math.min(1.13,car.spec.height*.55),offset}
}

// A braced chest and pelvis link the limbs. Range constraints stop a
// knee, an elbow or the neck folding back through the torso. All lengths
// come from this person's bind pose. No animation is restarted at impact.
export function fallFrom(p,pose,actor,time,wet,hit){
  const scale=actor.scale*p.height
  const points=animate(bodyPoints(),actor,p,pose,time,wet&&!p.covered&&p.coat<.83)
  const previous=bodyPoints(),velocity=bodyPoints()
  const {bind}=actor,links=[]
  const link=(i,j,low=1,high=low)=>{
    const d=bind[i].distanceTo(bind[j])*scale
    const m=mass[i]+mass[j]
    links.push({i,j,min:d*low,max:d*high,share:mass[j]/m})
  }
  const trunk=[0,2,9,5,12,16]
  for(let i=0;i<trunk.length;i++)for(let j=0;j<i;j++)link(trunk[i],trunk[j])
  link(0,1)
  link(1,16,.72,1.17)
  link(1,2,.78,1.2)
  link(1,9,.78,1.2)
  for(const i of [2,9]){
    link(i,i+1);link(i+1,i+2)
    link(i,i+2,.37,.999)
    link(i+3,i+4);link(i+4,i+5);link(i+5,i+6)
    link(i+3,i+5,.41,1)
    link(i+4,i+6,.78,1.16)
    link(i+4,16,.58,1.08)
    link(i+1,16,.64,2.3)
    link(i+2,16,.35,1.91)
  }
  link(6,13,.62,2.7)
  link(7,14,.33,4.2)
  // An off-centre hit turns the body about the vertical axis.
  // A low bumper takes the feet forward while the shoulders lag.
  const yaw=hit.offset*Math.min(4,hit.lift*.82)
  const pitch=clamp((hit.height-p.y-scale)*hit.lift*1.6,-3.3,2.2)
  for(let i=0;i<points.length;i++){
    const a=points[i],h=a.y-p.y
    const arm=i===3||i===4||i===10||i===11
    const leverage=1.21-.38*Math.abs(a.y-hit.height)-(arm?.21:0)
    const dx=a.x-pose.x,dz=a.z-pose.z
    velocity[i].set(hit.vx*leverage+yaw*dz+pitch*hit.nx*(h-scale),
      hit.lift*(1.18-.31*h)-pitch*(dx*hit.nx+dz*hit.nz),
      hit.vz*leverage-yaw*dx+pitch*hit.nz*(h-scale))
    previous[i].copy(a)
  }
  const umbrella=wet&&!p.covered&&p.coat<.83
  const item=umbrella||p.role==='phone'&&!pose.moving?
    release(heldPoint(new Vector3(),points[4],pose,scale,actor.detailed),velocity[4],pose,scale,umbrella):null
  return {points,previous,velocity,links,scale,age:0,ground:p.y,asleep:false,item}
}

// The two ends of the shaft (or phone) leave the animated hand with
// different velocities. Use the same contacts and length solver as the
// person, with the canopy acting as a broad rim when it rolls sideways.
function release(hand,speed,pose,scale,umbrella){
  const tilt=umbrella?-.26:-.19
  const axis=new Vector3(pose.dx*Math.sin(tilt),Math.cos(tilt),pose.dz*Math.sin(tilt))
  const grip=(umbrella?canopy.handle:.073)*scale
  const length=grip+(umbrella?canopy.rim:.073)*scale
  const a=hand.clone().addScaledVector(axis,-grip)
  if(!umbrella)a.y+=.035
  const b=a.clone().addScaledVector(axis,length)
  const velocity=[speed.clone(),speed.clone().multiplyScalar(umbrella?.55:.87)]
  velocity[1].addScaledVector(right.set(pose.dz,0,-pose.dx),umbrella?2.3:1.16)
  return {umbrella,grip,points:[a,b],previous:[a.clone(),b.clone()],velocity,
    links:[{i:0,j:1,min:length,max:length,share:umbrella?.69:.5}],
    radii:[umbrella?.022:.011,.011],scale,age:0,asleep:false}
}

function connect(points,{i,j,min,max,share}){
  const a=points[i],b=points[j]
  const x=b.x-a.x,y=b.y-a.y,z=b.z-a.z
  const d=Math.sqrt(x*x+y*y+z*z)
  if(d<.00001||d>=min&&d<=max)return
  const change=1-(d<min?min:max)/d
  const u=change*share,v=change-u
  a.x+=x*u;a.y+=y*u;a.z+=z*u
  b.x-=x*v;b.y-=y*v;b.z-=z*v
}

const right=new Vector3(),up=new Vector3(),front=new Vector3(),offset=new Vector3()
// The hinge gradient is [-1/2, 1, -1/2] along the chest normal. Share
// each correction by inverse mass so a bent knee cannot accelerate
// the whole body when the foot is braced against the ground.
function hinge(points,i,limit,rate){
  const a=points[i-1],b=points[i],c=points[i+1]
  const distance=offset.addVectors(a,c).multiplyScalar(-.5).add(b).dot(front)
  const delta=limit-distance
  if(limit<0?delta<=0:delta>=0)return
  const u=.5/mass[i-1],v=1/mass[i],w=.5/mass[i+1]
  const correction=rate*delta/(.5*(u+w)+v)
  a.addScaledVector(front,-u*correction)
  b.addScaledVector(front, v*correction)
  c.addScaledVector(front,-w*correction)
}
function bends(points){
  right.subVectors(points[2],points[9])
  up.addVectors(points[5],points[12]).multiplyScalar(-.5).add(points[0])
  front.crossVectors(right,up).normalize()
  for(let i=2;i<=9;i+=7){
    // Knees travel to the front of the hip-to-ankle chord. Elbows
    // bend in the opposite sense. Avoid locking either joint straight.
    hinge(points,i+4,-.016,.62)
    hinge(points,i+1,.07,.43)
  }
}

// Resolve contacts in the box's own axes. A moving bonnet supports the
// body as it rolls off. Walls and lamp posts can deflect separate limbs.
function obstacle(points,object,scale,car,radii){
  const c=object.cos??Math.cos(object.yaw),s=object.sin??Math.sin(object.yaw)
  const w=object.spec.width*.5,d=object.spec.length*.5
  const base=object.bottomY??object.groundY??object.baseY??0
  let face=0,depth=0
  for(let i=0;i<points.length;i++){
    const v=points[i],r=radii[i]*scale
    const dx=v.x-object.x,dz=v.z-object.z
    const x=dx*c-dz*s,z=dx*s+dz*c
    const u=w+r-Math.abs(x),l=d+r-Math.abs(z)
    if(u<=0||l<=0||v.y+r<base)continue
    const roof=car?base+object.spec.height*clamp(1.48-Math.abs(z)/d,.5,1):object.height
    const h=roof+r-v.y
    if(h<=0)continue
    if(h<Math.min(u,l)+(car?.17:0))v.y=roof+r
    else if(u<l){
      const side=x>=0?u:-u
      v.x+=c*side;v.z-=s*side
      if(car&&u>depth){face=x>=0?1:-1;depth=u}
    }else{
      const end=z>=0?l:-l
      v.x+=s*end;v.z+=c*end
      if(car&&l>depth){face=z>=0?2:-2;depth=l}
    }
  }
  return face
}

// A flat box can pin a person against a bumper or a skidding
// door indefinitely. Approximate the rounded ends of the bodywork by
// deflecting a sustained push along the face toward the nearer corner.
// Apply it once per step, to all joints together. Never push from a
// parked or retreating car, a roof contact alone or a glancing blow.
function rollClear(body,car,face,dt){
  const c=Math.cos(car.yaw),s=Math.sin(car.yaw),side=Math.abs(face)===1
  const vx=car.vx??0,vz=car.vz??0
  const closing=Math.sign(face)*(side?vx*c-vz*s:vx*s+vz*c)
  const tx=side?s:c,tz=side?c:-s,slide=vx*tx+vz*tz
  if(closing<.5||Math.abs(slide)>.44*closing)return
  const p=body.points[0],v=body.velocity[0],along=v.x*tx+v.z*tz
  const offset=(p.x-car.x)*tx+(p.z-car.z)*tz
  const relative=along-slide
  const sign=offset+.6*relative<0?-1:1
  const target=Math.min(5.8,closing*.7)
  // Over the joint speed limit the contact solver still has to move
  // the body with the surface. Redirect part of that excess sideways.
  const impulse=dt*(4.4+.5*closing)+.25*Math.max(0,closing-jointLimit)
  const delta=sign*clamp(target-sign*relative,0,impulse)
  for(const speed of body.velocity){
    speed.x+=delta*tx
    speed.z+=delta*tz
  }
}

export function advanceFall(body,dt,terrain,props,vehicles){
  if(dt<=0||body.asleep&&(!body.item||body.item.asleep))return
  if(dt>1/90){
    const steps=Math.ceil(dt*120)
    for(let i=0;i<steps;i++)advanceFall(body,dt/steps,terrain,props,vehicles)
    return
  }
  if(body.item&&!body.item.asleep)integrate(body.item,dt,terrain,props,vehicles)
  if(!body.asleep)integrate(body,dt,terrain,props,vehicles)
}

function integrate(body,step,terrain,props,vehicles){
  const {points,previous,velocity,links,scale,radii=radius}=body
  body.age+=step
  const x=points[0].x,z=points[0].z
  const floors=body.floors??=Float64Array.from(points,v=>terrain(v.x,v.z,0))
  const drag=Math.exp(-(body.umbrella?1.52:.42)*step)
  let budget=0
  for(let i=0;i<points.length;i++){
    previous[i].copy(points[i])
    const v=velocity[i]
    v.y-=9.81*step
    if(!body.radii)budget+=mass[i]*v.lengthSq()
    points[i].addScaledVector(v,step)
  }
  const lastFloors=body.lastFloors??=new Float64Array(points.length)
  lastFloors.set(floors)
  const walls=[]
  props.query(x-2,z-2,x+2,z+2,box=>walls.push(box))
  let contact,face
  for(let pass=0;pass<6;pass++){
    for(const link of links)connect(points,link)
    if(!body.radii)bends(points)
    if(body.umbrella){
      const axis=offset.subVectors(points[1],points[0]).normalize()
      const span=Math.hypot(axis.x,axis.z)
      radii[1]=.012+Math.max(canopy.radius*span,.36*span-.195*axis.y,-canopy.rise*axis.y)
    }
    for(const box of walls)obstacle(points,box,scale,false,radii)
    for(const car of vehicles)if(Math.abs(car.x-x)<6&&Math.abs(car.z-z)<6){
      const hit=obstacle(points,car,scale,true,radii)
      if(hit){contact=car;face=hit}
    }
    // A shoulder can be on the sidewalk while the legs are in the
    // street. Refresh after the first and last horizontal projections.
    for(let i=0;i<points.length;i++){
      const v=points[i]
      const r=radii[i]*scale
      if(pass===0||pass===5){
        const y=terrain(v.x,v.z,0),a=previous[i]
        // A low joint sliding into a vertical riser meets its side.
        // Lifting it onto the step every tick would make it chatter.
        const rise=y-lastFloors[i]
        if(rise>.025&&rise>.6*Math.hypot(v.x-a.x,v.z-a.z)&&v.y<y+.8*r){
          v.x=a.x;v.z=a.z
          floors[i]=lastFloors[i]
        }else floors[i]=y
      }
      v.y=Math.max(v.y,floors[i]+r)
    }
  }
  body.ground=floors[0]
  let still=true,grounded=0
  for(let i=0;i<points.length;i++){
    const a=points[i],v=velocity[i],vy=v.y
    v.subVectors(a,previous[i]).multiplyScalar(drag/step)
    if(a.y<=floors[i]+radii[i]*scale+.001){
      grounded++
      v.y=vy< -1?-vy*.16:0
      const slip=Math.hypot(v.x,v.z)
      const grip=Math.max(0,1-(.48*Math.abs(vy)+step*2.2)/(slip+.0001))
      v.x*=grip;v.z*=grip
    }
    // A swept roof can cross a joint within one tick. Its projection
    // is a separation correction, not an unlimited vertical impulse.
    v.y=Math.min(v.y,6.45)
    v.clampLength(0,jointLimit)
    if(v.lengthSq()>.17**2)still=false
  }
  if(contact&&body.age>.3)rollClear(body,contact,face,step)
  // Separating an overlapping shoe or elbow in one tick can create a
  // large apparent speed. Constraints redistribute kinetic energy. Only
  // gravity (already integrated) and a moving vehicle can add to it.
  if(!body.radii){
    if(contact)budget=Math.max(budget,1.2*totalMass*((contact.vx??0)**2+(contact.vz??0)**2))
    let energy=0
    for(let i=0;i<velocity.length;i++)energy+=mass[i]*velocity[i].lengthSq()
    let ratio=energy>budget?Math.sqrt(budget/energy):1
    // Dissipate the last oscillation of a wrist or ankle when the
    // weight is already on the ground and the slide is ending.
    if(!contact&&grounded>=3&&energy<totalMass)ratio*=Math.exp(-5*step)
    if(ratio<1)for(const v of velocity)v.multiplyScalar(ratio)
  }
  if((still&&body.age>1||body.age>9)&&points[0].y<body.ground+.74)body.asleep=true
}

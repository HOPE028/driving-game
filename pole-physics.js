import {Vector3,Quaternion} from './vendor/three.core.min.js'
import {changed} from './buffer-updates.js'

// Only a struck post builds collision points. The two sets come from the
// original packed geometry, including projecting street signs and visors.
// All positions are in metres. The rotation is relative to the upright pose.
const point=new Vector3(),r=new Vector3(),torque=new Vector3(),v=new Vector3()
const normal=new Vector3(),tangent=new Vector3(),axis=new Vector3(),line=new Vector3()
const delta=new Quaternion(),inv=new Quaternion()
const up=new Vector3(0,1,0)
const cap=(v,min,max)=>Math.min(max,Math.max(min,v))

function section(obj,arm,depth,knee){
  const points=[],seen=new Set(),pieces=[]
  const lo=new Vector3(Infinity,Infinity,Infinity),hi=lo.clone().negate()
  for(const piece of obj.pieces){
    if(piece.arm!==arm)continue
    const {rest,position,first,count}=piece
    if(piece.bulb){
      // A severed supply also kills the additive billboard in the mirror.
      for(let i=0;i<count;i++)position.setXYZ(first+i,obj.x,-5,obj.z)
      changed(position,first,count)
      continue
    }
    const deformed=rest.slice()
    pieces.push({piece,deformed})
    for(let j=0;j<rest.length;j+=3){
      point.fromArray(rest,j)
      if(!arm){
        // Plastic deformation at bumper height. The shoe and straight
        // upper shaft meet at a kink that depends on the hitting vehicle.
        point.y=Math.max(.15,point.y)
        const t=point.y-.15
        const bow=depth*Math.max(0,Math.min(t/knee,(1.82-t)/(1.82-knee)))
        point.x+=bow*obj.dx
        point.z+=bow*obj.dz
        point.toArray(deformed,j)
      }
      lo.min(point);hi.max(point)
      const key=point.toArray().join()
      if(!seen.has(key)){seen.add(key);points.push(point.clone())}
    }
  }
  const size=hi.clone().sub(lo)
  const center=lo.clone().lerp(hi,.5)
  if(!arm)center.set(obj.x,.15+size.y*.415,obj.z)
  const axis=arm?(size.x>size.z?'x':'z'):'y'
  const direction=new Vector3()
  direction[axis]=1
  // Intermediate probes catch a curb or wall halfway along an otherwise
  // empty span. They lie on the horizontal beam or the column centreline.
  for(let k=lo[axis]+.4;k<hi[axis];k+=.44){
    const a=center.clone()
    if(arm)a.y=hi.y-.09
    a[axis]=k
    points.push(a)
  }
  return {arm,points,pieces,lo,hi,size,center,axis,direction}
}

function rigid(parts){
  const lo=parts[0].lo.clone(),hi=parts[0].hi.clone(),center=parts[0].center.clone()
  if(parts.length>1){
    lo.min(parts[1].lo);hi.max(parts[1].hi)
    center.lerp(parts[1].center,parts[1].size.y>1?.42:.22)
  }
  const {x,y,z}=hi.sub(lo)
  // Moments per unit mass. Keep a finite polar moment for the thin post.
  const inertia=new Vector3(12/(y*y+z*z+.17),12/(x*x+z*z+.17),12/(x*x+y*y+.17))
  const body={parts,center,inertia,p:center.clone(),q:new Quaternion(),spin:new Vector3(),
    velocity:new Vector3(),contacts:[],quiet:0,rest:false}
  for(const part of parts)part.body=body
  return body
}
function transform(body,p){
  return point.copy(p).sub(body.center).applyQuaternion(body.q).add(body.p)
}
function inertia(body,x){
  return x.applyQuaternion(inv.copy(body.q).invert()).multiply(body.inertia).applyQuaternion(body.q)
}
function impulse(body,direction,amount){
  inertia(body,torque.crossVectors(r,direction))
  const strength=amount/(1+v.crossVectors(r,direction).dot(torque))
  body.velocity.addScaledVector(direction,strength)
  body.spin.addScaledVector(torque,strength)
  return strength
}

function bounce(body,hit,metal){
  r.set(hit.x,hit.y,hit.z).sub(body.p)
  normal.set(hit.nx,hit.ny,hit.nz)
  const impact=(hit.speed??0)-v.crossVectors(body.spin,r).add(body.velocity).dot(normal)
  if(impact<=0)return 0
  const recoil=impact>1.6?(metal?.24:.14):0
  const j=impulse(body,normal,impact*(1+recoil))
  tangent.crossVectors(body.spin,r).add(body.velocity)
  tangent.addScaledVector(normal,-normal.dot(tangent))
  const speed=tangent.length()
  if(speed>.0001){
    tangent.multiplyScalar(-1/speed)
    const loss=1+v.crossVectors(r,tangent).dot(inertia(body,torque.crossVectors(r,tangent)))
    impulse(body,tangent,Math.min(speed,j*.56*loss))
  }
  return impact
}

function contact(body,i,part,p,depth,nx,ny,nz,speed){
  const c=body.contacts[i]??={}
  if(c.depth>=depth)return
  c.depth=depth
  c.x=p.x;c.y=p.y;c.z=p.z;c.nx=nx;c.ny=ny;c.nz=nz
  c.arm=part.arm
  c.speed=speed
}

// The bumper already exchanged momentum with the post at release. As
// the car moves on, keep the shoe outside the fender and the arm above
// the hood or roof. Limit the follow-up push to avoid a second launch.
function bodywork(sim,body,part,p){
  const car=sim.car
  if(!car||p.y<car.bottomY-.035||p.y>car.bottomY+car.spec.height)return
  const dx=p.x-car.x,dz=p.z-car.z
  const x=sim.cos*dx-sim.sin*dz,z=sim.sin*dx+sim.cos*dz
  const side=car.spec.width*.5-Math.abs(x),end=car.spec.length*.5-Math.abs(z)
  if(side<=0||end<=0)return
  const cabin=cap(1-(Math.abs(z)/car.spec.length-.22)*5,0,1)
  const top=car.bottomY+car.spec.height*(.63+.37*cabin)-p.y
  if(top<=0)return
  const depth=Math.min(side,end,top)
  const u=depth===side?Math.sign(x)||1:0,w=depth===end?Math.sign(z)||1:0
  const nx=u*sim.cos+w*sim.sin,nz=w*sim.cos-u*sim.sin
  const speed=cap(nx*car.vx+nz*car.vz,0,6.5)
  contact(body,8,part,p,depth,nx,depth===top?1:0,nz,speed)
}

// Keep contacts on both sides of each end. A head striking the curb
// can pivot the far end down into the street instead of levelling the pole.
function contacts(sim,body){
  for(const c of body.contacts)if(c)c.depth=-1
  for(const part of body.parts){
    line.copy(part.direction).applyQuaternion(body.q)
    const origin=transform(body,part.center)
    const x=origin.x,z=origin.z
    for(const local of part.points){
      const p=transform(body,local)
      bodywork(sim,body,part,p)
      if(p.y<.2){
        const floor=sim.ground(p.x,p.z)
        if(p.y<floor){
          const left=(p.x-x)*line.z>(p.z-z)*line.x
          const end=local[part.axis]>part.center[part.axis]
          contact(body,(part.arm?4:0)+(left?2:0)+(end?1:0),part,p,floor-p.y,0,1,0)
        }
      }
      for(const wall of sim.walls){
        if(p.x<wall.minX||p.x>wall.maxX||p.z<wall.minZ||p.z>wall.maxZ||p.y>wall.height)continue
        const {c,s}=wall
        const dx=p.x-wall.x,dz=p.z-wall.z,x=c*dx-s*dz,z=s*dx+c*dz
        const u=wall.halfX-Math.abs(x),w=wall.halfZ-Math.abs(z)
        if(u<=0||w<=0)continue
        const a=u<w?Math.sign(x)||1:0,b=u<w?0:Math.sign(z)||1
        contact(body,wall.index,part,p,Math.min(u,w),a*c+b*s,0,b*c-a*s)
      }
    }
  }
}

function integrate(body,dt){
  body.velocity.y-=9.81*dt
  body.velocity.multiplyScalar(Math.exp(-.17*dt))
  body.p.addScaledVector(body.velocity,dt)
  const speed=body.spin.length()
  if(speed>.0001){
    axis.copy(body.spin).multiplyScalar(1/speed)
    body.q.premultiply(delta.setFromAxisAngle(axis,speed*dt)).normalize()
    body.spin.multiplyScalar(Math.exp(-.47*dt))
  }
}

function solve(sim,body,dt,debris){
  let floor=0,grounded=false
  for(const c of body.contacts){
    if(!c||c.depth<0)continue
    floor=Math.max(floor,c.ny*c.depth)
    grounded||=!!c.ny
    body.p.x+=c.depth*c.nx
    body.p.z+=c.depth*c.nz
    const impact=bounce(body,c,!c.arm)
    if(impact>2.7&&!sim.sounded[c.arm?1:0]){
      sim.sounded[c.arm?1:0]=true
      debris?.burst(c.arm?sim.kind:'rail',c.x,c.y,c.z,sim.dx,sim.dz,impact,true)
    }
  }
  body.p.y+=floor
  // Rebalance support after the first normal impulses, so the two ends
  // don't keep kicking one another off the road at rest.
  if(grounded)for(let j=0;j<3;j++)for(const c of body.contacts){
    if(c&&c.depth>=0)bounce(body,c,!c.arm)
  }
  if(grounded){
    // Distributed friction damps rolling and torsion once the tube rests
    // along its length. A sliding, bouncing crossbar stays independent.
    // An instant of low angular speed as a mast rocks through vertical
    // isn't stable. Let gravity finish the fall unless something props
    // it up. A resting tube has its centre close to street level.
    const upright=!body.parts[0].arm&&Math.abs(point.copy(up).applyQuaternion(body.q).y)>.52
    const tipping=upright&&body.p.y>1.14&&!body.contacts.some(c=>c?.depth>=0&&(!c.ny||c.speed!=null))
    const drag=Math.exp(-dt*(tipping?.48:3.9+Math.min(5,body.support??0)))
    body.support=(body.support??0)+dt*3
    body.spin.multiplyScalar(drag)
    body.velocity.x*=drag
    body.velocity.z*=drag
    body.quiet=body.velocity.lengthSq()+body.spin.lengthSq()<.078?body.quiet+dt:0
    if(body.quiet>(tipping?.85:.16)){
      body.rest=true
      // A fallen arm can balance on the bonnet until the driver reverses
      // out from underneath it. Sleep only while its support stays put.
      if(body.contacts[8]?.depth>=0){
        const {x,z,bottomY,yaw}=sim.car
        body.mount={x,z,bottomY,yaw}
      }
    }
  }else body.quiet=0
}

function paint(part){
  const {body}=part
  for(const {piece,deformed} of part.pieces){
    const {position,first,count}=piece
    for(let i=0;i<count;i++){
      point.fromArray(deformed,3*i).sub(body.center).applyQuaternion(body.q).add(body.p)
      position.setXYZ(first+i,point.x,point.y,point.z)
    }
    changed(position,first,count)
  }
}

export function releasePole(props,obj,speed,car){
  const {x,z,kind,dx,dz}=obj
  const ratio=speed/((kind==='lamp'?13:18)*(1+.13*Math.sin(x*3.4+z*.7)))
  const depth=cap((ratio-.25)*.29,0,.39)
  const stem=section(obj,false,depth,cap(car.spec.cgHeight,.46,.9)),arm=section(obj,true)
  const parts=[stem,arm]
  const walls=[]
  props.query(x-26,z-26,x+26,z+26,box=>{
    if(box.kind!=='building')return
    walls.push({...box,index:9+walls.length,c:Math.cos(box.yaw),s:Math.sin(box.yaw),
      halfX:box.spec.width*.5,halfZ:box.spec.length*.5})
  })
  // Long overhead signal arms resist the same bumper impulse more
  // than a single light. Account for the lever before detaching them.
  const leverage=Math.min(1,Math.sqrt(5/arm.size[arm.axis]))
  obj.rate=cap(obj.rate*.63,.4,1.94)*leverage
  // Sample contact shadows and tire bumps along both lengths. They can
  // end up metres apart, on either side of a curb.
  const patches=[]
  for(const part of parts){
    const along=part.axis
    const steps=Math.ceil(part.size[along]/.55)
    for(let i=0;i<=steps;i++){
      const local=part.center.clone()
      local[along]=part.lo[along]+part.size[along]*i/steps
      patches.push({part,local,p:new Vector3(),radius:part.arm?.56:.43,
        height:kind==='lamp'?.082:.123})
    }
  }
  return {kind,dx,dz,depth,ratio,leverage,walls,parts,patches,ground:props.ground??(()=>.15),
    bodies:[rigid(parts)],hinged:true,detached:false,sounded:[],
    car:Number.isFinite(car.bottomY)?car:null,push:new Vector3(),
    origin:new Vector3(x,.15,z),axis:new Vector3(dz,0,-dx)}
}

// At the start of the strike the bolts are pulling out of the foundation.
// Release the shoe after the initial skid, carrying its linear velocity
// and angular momentum into unconstrained contact with the surroundings.
function hinge(sim,obj,body,dt){
  const {slide,dx,dz}=obj
  obj.rate+=dt*(14.715*Math.sin(obj.angle)/obj.height-.14*obj.rate)
  obj.angle+=obj.rate*dt
  obj.twistRate*=Math.exp(-2.9*dt)
  obj.twist+=obj.twistRate*dt
  body.q.setFromAxisAngle(sim.axis,obj.angle).multiply(delta.setFromAxisAngle(up,-obj.twist))
  body.spin.copy(sim.axis).multiplyScalar(obj.rate)
  body.spin.addScaledVector(point.copy(up).applyQuaternion(body.q),-obj.twistRate)
  r.copy(body.center).sub(sim.origin).applyQuaternion(body.q)
  const pivot=obj.foot*(1-Math.cos(obj.angle))
  body.p.set(obj.x+slide.x+dx*pivot,.15+slide.y+obj.foot*Math.sin(obj.angle),
    obj.z+slide.z+dz*pivot).add(r).add(sim.push)
  body.velocity.crossVectors(body.spin,r)
  const speed=Math.min(2.8,slide.v)
  body.velocity.x+=slide.u*speed
  body.velocity.z+=slide.w*speed
  body.velocity.y+=slide.vy
  if(obj.angle>.49||obj.age>.22&&slide.v<.3)sim.hinged=false
}

function separate(sim,body,debris){
  sim.hinged=false
  sim.detached=true
  sim.bodies=sim.parts.map(part=>{
    const b=rigid([part])
    b.q.copy(body.q)
    b.p.copy(transform(body,b.center))
    b.spin.copy(body.spin)
    b.velocity.crossVectors(body.spin,r.subVectors(b.p,body.p)).add(body.velocity)
    if(part.arm){
      // A broken clamp releases torsion perpendicular to the overhang.
      const twist=cap(sim.ratio,.3,1.7)*sim.leverage**2
      b.spin.addScaledVector(axis.subVectors(part.center,sim.parts[0].center)
        .cross(up).normalize().applyQuaternion(b.q),twist*2.4)
      // The deforming clamp absorbs much of the outward impulse.
      b.velocity.multiplyScalar(.51).clampLength(0,6.1*sim.leverage)
      debris?.burst('rail',b.p.x,b.p.y,b.p.z,sim.dx,sim.dz,b.velocity.length())
    }
    return b
  })
}

export function advancePole(obj,dt,debris){
  const sim=obj.pole
  let moved=false
  if(sim.car){
    sim.cos=Math.cos(sim.car.yaw)
    sim.sin=Math.sin(sim.car.yaw)
  }
  for(const body of sim.bodies){
    if(body.mount){
      const {x,z,bottomY,yaw}=body.mount,c=sim.car
      if(Math.abs(c.x-x)+Math.abs(c.z-z)+Math.abs(c.bottomY-bottomY)+2*Math.abs(c.yaw-yaw)<.028)continue
      body.mount=null
      body.quiet=0
      body.rest=false
    }
    if(body.rest)continue
    moved=true
    if(sim.hinged)hinge(sim,obj,body,dt)
    else integrate(body,dt)
    contacts(sim,body)
    let fracture=sim.ratio>1.14&&(obj.angle>.24||!sim.hinged&&obj.age>.14)
    for(const c of body.contacts){
      if(!c||c.depth<0)continue
      if(sim.hinged&&c.speed!=null){
        v.set(c.nx,c.ny,c.nz).multiplyScalar(c.depth)
        sim.push.add(v)
        body.p.add(v)
        continue
      }
      if(!c.ny||c.arm)sim.hinged=false
      if(!c.arm)continue
      const velocity=v.crossVectors(body.spin,r.set(c.x,c.y,c.z).sub(body.p)).add(body.velocity)
      const shock=-velocity.dot(normal.set(c.nx,c.ny,c.nz))
      if(shock>4&&shock*sim.ratio>8.5)fracture=true
    }
    if(sim.hinged)continue
    if(!sim.detached&&fracture){
      separate(sim,body,debris)
      for(const piece of sim.bodies){
        contacts(sim,piece)
        solve(sim,piece,dt,debris)
      }
      break
    }
    solve(sim,body,dt,debris)
  }
  if(!moved)return false
  for(const part of sim.parts)paint(part)
  for(const {p,part,local} of sim.patches)p.copy(transform(part.body,local))
  const post=sim.bodies[0]
  if(!sim.hinged){
    obj.angle=Math.acos(cap(point.copy(up).applyQuaternion(post.q).y,-1,1))
    const foot=transform(post,sim.origin)
    obj.slide.x=foot.x-obj.x
    obj.slide.y=foot.y-.15
    obj.slide.z=foot.z-obj.z
  }
  obj.resting=sim.bodies.every(b=>b.rest&&!b.mount)
  return obj.resting
}

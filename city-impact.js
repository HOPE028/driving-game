// City impacts use metres, seconds and kg. X points across the car, Z to
// the rear, Y up. Yaw and the drivetrain stay on the 120 Hz vehicle clock.
// Pitch, roll and heave are measured from the local road plane at the CG.
import {contactOverlap} from './vehicle-contact.js'

const clamp=(x,n)=>Math.max(-n,Math.min(n,x))
const gravity=9.81

function body(car){
  if(car.body)return car.body
  const {width:w,length:l,height:h,massKg:m,yawInertia}=car.spec
  return car.body={
    m:1/m,yaw:1/yawInertia,pitch:12/(m*(l*l+h*h)),roll:12/(m*(w*w+h*h)),
    p:0,r:0,wp:0,wr:0,y:0,vy:0,top:h,bottom:-car.spec.cgHeight
  }
}

export function speedAfterImpact(car){
  car.speed=Math.hypot(car.vx,car.vz)
  car.forwardSpeed=-car.vx*Math.sin(car.yaw)-car.vz*Math.cos(car.yaw)
  if(car.slicks)car.slicks.active=false
}

// At large tilt use the projected hull rather than the full wheelbase of
// a car balanced on its nose. Keep the original mass and inertia.
export function hull(car){
  const b=car.body
  if(!b||Math.abs(b.p)+Math.abs(b.r)<.07)return car
  const {width:w,length:l,height:h}=car.spec
  const cr=Math.abs(Math.cos(b.r)),sr=Math.abs(Math.sin(b.r))
  const cp=Math.abs(Math.cos(b.p)),sp=Math.abs(Math.sin(b.p))
  return {x:car.x,z:car.z,yaw:car.yaw,bottomY:car.bottomY,spec:{
    width:cr*w+sr*h,length:cp*l+sp*(cr*h+sr*w)
  }}
}

export function vehicleHit(a,b){
  if(Math.abs(a.x-b.x)>7||Math.abs(a.z-b.z)>7)return null
  const lowA=a.bottomY??a.groundY??0,lowB=b.bottomY??b.groundY??0
  const highA=(a.groundY??0)+(a.body?.top??a.spec.height)
  const highB=(b.groundY??0)+(b.body?.top??b.spec.height)
  if(lowA>=highB||lowB>=highA)return null
  return contactOverlap(hull(a),hull(b))
}

// The same lever arms determine the contact-point speed, effective mass
// and angular impulse. This matters when a spinning corner hits a second
// car even though the first car's centre is already moving away.
function lever(car,x,y,z,nx,ny,nz){
  const b=body(car),s=Math.sin(car.yaw),c=Math.cos(car.yaw)
  const dx=x-car.x,dz=z-car.z
  const dy=y-(car.groundY??0)-b.y-car.spec.cgHeight
  const pitch=dy*(nx*s+nz*c)-(dx*s+dz*c)*ny
  const roll=(dx*c-dz*s)*ny-dy*(nx*c-nz*s)
  const yaw=dz*nx-dx*nz
  const k=b.m*(1+ny*ny)+b.yaw*yaw*yaw+b.roll*roll*roll+b.pitch*pitch*pitch
  const v=car.vx*nx+car.vz*nz+b.vy*ny+car.yawRate*yaw+b.wr*roll+b.wp*pitch
  return {k,v,apply(j){
    car.vx+=j*nx*b.m
    car.vz+=j*nz*b.m
    b.vy+=j*ny*b.m
    car.yawRate=clamp(car.yawRate+j*yaw*b.yaw,7)
    b.wr=clamp(b.wr+j*roll*b.roll,17)
    b.wp=clamp(b.wp+j*pitch*b.pitch,10)
  }}
}

// A struck breakaway object accepts momentum up to the point its base
// gives way. An anchored wall has zero inverse mass. For two vehicles,
// solve both sides in place, including the loss to tangential friction.
export function collide(a,b,hit,props){
  const {nx,nz,depth}=hit
  const x=hit.x??a.x+nx*a.spec.width/2,z=hit.z??a.z+nz*a.spec.width/2
  const baseA=a.groundY??0,baseB=b?.groundY??baseA
  const centerA=baseA+a.spec.cgHeight,centerB=b?baseB+b.spec.cgHeight:centerA
  const bottom=Math.max(a.bottomY??baseA,b?.bottomY??baseB)
  // A car's load path is below its centre of gravity. Unequal bumper
  // heights create an inclined normal, so one can ride over the other.
  const y=bottom+Math.min(.43,.61*Math.min(a.spec.cgHeight,b?.spec.cgHeight??Infinity))
  const ny=b?clamp((centerB-centerA)*.56,.20):0
  const A=lever(a,x,y,z,nx,ny,nz),B=b&&lever(b,x,y,z,nx,ny,nz)
  const closing=Math.max(0,A.v-(B?.v??0))
  const mass=hit.object?props.strike(hit,a,closing):Infinity
  const breaks=Number.isFinite(mass)
  const elastic=closing>1.7?(b ? .12 : .17):0
  const impulse=(1+elastic)*closing/(A.k+(B?.k??1/mass))
  A.apply(-impulse)
  B?.apply(impulse)
  const ta=lever(a,x,y,z,-nz,0,nx),tb=b&&lever(b,x,y,z,-nz,0,nx)
  const slide=ta.v-(tb?.v??0)
  const friction=clamp(slide/(ta.k+(tb?.k??1/mass)),impulse*(b ? .24 : .34))
  ta.apply(-friction)
  tb?.apply(friction)
  if(!breaks){
    const share=b?b.spec.massKg/(a.spec.massKg+b.spec.massKg):1
    const push=depth+.0001
    a.x-=nx*push*share
    a.z-=nz*push*share
    if(b){
      b.x+=nx*push*(1-share)
      b.z+=nz*push*(1-share)
    }
  }
  speedAfterImpact(a)
  if(b)speedAfterImpact(b)
  return {x,z,closing,slide:Math.abs(slide),signedSlide:slide,breaks}
}

// Lowest and highest points of three cross sections around the CG.
// Wheels, belt line and inset roof make different contact patches. The
// derivatives of support height are the ground impulse's moment arms.
function support(b,spec){
  const sp=Math.sin(b.p),cp=Math.cos(b.p),sr=Math.sin(b.r),cr=Math.cos(b.r)
  const {cgHeight:h,trackWidth:w,wheelbase:l,length,width,height}=spec
  b.bottom=Infinity
  b.top=-Infinity
  function section(halfX,y,halfZ){
    const center=y*cr*cp
    const radius=Math.abs(sr*cp)*halfX+Math.abs(sp)*halfZ
    b.top=Math.max(b.top,center+radius)
    if(center-radius>=b.bottom)return
    b.bottom=center-radius
    // Within the contact patch both tires (or both ends of the sill)
    // carry the load. A tiny rounding error at exactly 90 degrees must
    // never turn a symmetric broadside into a nose-first landing.
    const x=-clamp(sr*cp*halfX/.006,1)*halfX,z=clamp(sp*halfZ/.006,1)*halfZ
    b.dp=-(x*sr+y*cr)*sp-z*cp
    b.dr=(x*cr-y*sr)*cp
  }
  section(w*.5,-h,l*.5)
  section(width*.5,.14-h,length*.49)
  section(width*.39,height-h,length*.31)
}

// Solve floor contact at the lowest point. Angular motion can lift the
// centre, carry it past its balance point and land on the roof. The same
// constraint rocks a lower-energy hit back onto the wheels.
export function settle(car,road,dt){
  const b=car.body
  const altitude=(road.baseY??0)+(road.height??0)
  const slope=road.grade??0
  const c=Math.cos(car.yaw),s=Math.sin(car.yaw)
  car.groundY=altitude
  car.groundPitch=Math.atan(slope*(road.nx*c-road.nz*s))
  car.groundRoll=Math.atan(slope*(road.nz*c+road.nx*s))
  if(!b)return
  const h=car.spec.cgHeight
  b.p+=b.wp*dt
  b.r+=b.wr*dt
  b.y+=dt*(b.vy-gravity*dt*.5)
  b.vy-=gravity*dt
  support(b,car.spec)
  const gap=h+b.y+b.bottom
  const grounded=gap<.002
  if(grounded){
    b.y-=gap
    const speed=b.vy+b.dp*b.wp+b.dr*b.wr
    if(speed<0){
      const j=-speed*(speed< -1.8?1.19:1)/(b.m+b.dp*b.dp*b.pitch+b.dr*b.dr*b.roll)
      b.vy+=j*b.m
      b.wp+=j*b.dp*b.pitch
      b.wr+=j*b.dr*b.roll
      if(speed< -1.5&&car.suspension){
        const shock=Math.min(1.25,-speed*.21)
        car.suspension.front.velocity+=shock
        car.suspension.rear.velocity+=shock
      }
    }
    // Two simultaneous axle/roof contacts at rest. A single point would
    // keep alternating corners forever after the energy has dissipated.
    const rollRest=Math.round(b.r/Math.PI)*Math.PI
    const pitchRest=Math.round(b.p/Math.PI)*Math.PI
    if(Math.abs(b.r-rollRest)<.014&&Math.abs(b.wr)<.76){b.r=rollRest;b.wr=0}
    if(Math.abs(b.p-pitchRest)<.009&&Math.abs(b.wp)<.48){b.p=pitchRest;b.wp=0}
    if(!b.wr&&!b.wp&&Math.abs(b.vy)<.7){
      b.vy=0
      b.y=Math.cos(b.p)*Math.cos(b.r)>0?0:car.spec.height-2*h
    }
  }
  const damping=Math.exp(-(grounded?1.28:.13)*dt)
  b.wp*=damping
  b.wr*=damping
  b.top+=h+b.y
  car.bottomY=altitude+Math.max(0,h+b.y+b.bottom)
  car.lift=b.y
  car.pitch=car.groundPitch+b.p
  car.roll=car.groundRoll+b.r
  const upright=Math.cos(b.r)*Math.cos(b.p)
  car.overturned=upright<.35
  if(grounded&&car.overturned){
    const factor=Math.max(0,1-6.2*dt/Math.max(.001,car.speed))
    car.vx*=factor
    car.vz*=factor
    car.yawRate*=Math.exp(-3.1*dt)
    speedAfterImpact(car)
  }
  if(car.suspension){
    const suspension=car.suspension
    suspension.clearance=Math.max(0,b.y)
    suspension.crashPitch=b.p
    suspension.crashRoll=b.r
    suspension.airborne=!grounded||upright<.86
  }
  return grounded
}

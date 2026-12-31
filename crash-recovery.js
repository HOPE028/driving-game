import {contactOverlap,hull,syncGround} from './impact-physics.js'
import {damageStage} from './crash-damage.js'

const rewind=10 // metres

// Settings can request a reset at any damage level. The race shortcut
// and AI drivers still wait for critical damage before requesting one.
export function canResetCar(trial){
  return !trial.water&&(trial.duel?trial.running&&!trial.raceFinished:!(trial.countdown>0))
}

// Races right a rolled car automatically. In solo drives an overturned
// car can need help even when the crash simulator is switched off.
export function recoveryReason(trial,recovery){
  if(trial.practice||!canResetCar(trial))return ''
  if(trial.duel)return trial.canRepairRace?'Critical damage':''
  const {car}=trial
  if(car.overturned&&(car.parts||car.speed<2))return 'Overturned'
  if(damageStage(car.parts?.worst)>=2)return 'Critical damage'
  return recovery?.stuck?'Stuck?':''
}

// City traffic can move into a previously clear spot while the player is
// stopped. Test the whole footprint with some room to pull away.
function clearSpot({car,track,touring},pose){
  const {width,length}=car.spec
  if(touring){
    const test={...pose,spec:{width:width+1.2,length:length+2,height:car.spec.height},bottomY:pose.groundY??0}
    return !track.wallContact(test)&&!track.tour?.props?.contact(test)&&
      !track.tour?.traffic.cars.some(other=>Math.abs(test.bottomY-(other.groundY??0))<4&&contactOverlap(test,other))
  }
  const road=track.locate(pose.x,pose.z)
  return road.halfWidth-Math.abs(road.lateral)>Math.hypot(width,length)/2+1
}

// If the recent trail is blocked, try nearby lanes on the city street
// graph. Align with local traffic and stay out of the junction itself.
function cityLane(trial){
  const {car,track}=trial
  const x=car.x+rewind*Math.sin(car.yaw),z=car.z+rewind*Math.cos(car.yaw)
  if(track.county){
    const {index,baseY}=trial.road
    return track.pavement.recoveryLane(x,z,car.yaw,index,baseY,pose=>clearSpot(trial,pose))
  }
  const height=track.bay?track.locate(car.x,car.z,trial.road.index).baseY:0
  let best,score=Infinity
  if(height<4)for(const {a,b} of track.roads){
    const length=Math.hypot(b.x-a.x,b.z-a.z)
    const dx=(b.x-a.x)/length,dz=(b.z-a.z)/length
    const along=(x-a.x)*dx+(z-a.z)*dz
    if(along< -24||along>length+24||Math.abs((x-a.x)*dz-(z-a.z)*dx)>24)continue
    for(const lane of [2,-2,6,-6]){
      const dir=Math.sign(lane)*(track.rightHand?-1:1),yaw=Math.atan2(-dx*dir,-dz*dir)
      for(const offset of [0,-8,8]){
        const d=Math.max(12,Math.min(length-12,along+offset))
        const pose={x:a.x+dx*d+dz*lane,z:a.z+dz*d-dx*lane,yaw}
        const cost=Math.hypot(pose.x-x,pose.z-z)+6*(1-Math.cos(yaw-car.yaw))
        if(cost<score&&clearSpot(trial,pose)){best=pose;score=cost}
      }
    }
  }
  // When the approach is occupied or the car rolled a long way, look
  // along the same deck. Map polylines also cover the circular turnarounds.
  for(const line of track.routes??[])for(let i=1;i<line.length;i++){
    const a=line[i-1],b=line[i]
    if(Math.abs(a.x-x)>40||Math.abs(a.z-z)>40)continue
    if(track.bay&&Math.abs((a.y??0)-height)>5)continue
    const dx=b.x-a.x,dz=b.z-a.z,length=Math.hypot(dx,dz)
    if(length<.01)continue
    const nx=-dz/length,nz=dx/length
    for(const lane of track.rightHand?[2,-2,6,-6]:[-2,2]){
      const dir=Math.sign(lane)*(track.rightHand?1:-1)
      const yaw=Math.atan2(-nz*dir,nx*dir)
      if(line.halfWidth===4&&lane!==2)continue
      const u=line.halfWidth===4?0:lane
      const pose={x:a.x+u*nx,z:a.z+u*nz,yaw,level:line.levelAt?.(a.s)??line.level,groundY:a.y}
      const cost=Math.hypot(pose.x-x,pose.z-z)+6*(1-Math.cos(yaw-car.yaw))
      if(cost<score&&clearSpot(trial,pose)){best=pose;score=cost}
    }
  }
  return best
}

function roadPose({track,road,drift}){
  // Stay on this side of the timing line. Preserve the lateral position
  // on the wide drift pad rather than transporting the car to its centre.
  const p=track.sample(drift?road.s-rewind:Math.max(0,road.s-rewind))
  const room=p.halfWidth-5
  const offset=drift?Math.max(-room,Math.min(room,road.lateral)):0
  return {x:p.x+p.nx*offset,z:p.z+p.nz*offset,yaw:p.yaw}
}

// Reserve each rival's current footprint and the space it can sweep
// through in the next 0.75 s, including a car sliding sideways.
function approach(other){
  const {x,z,yaw,spec}=hull(other),c=Math.cos(yaw),s=Math.sin(yaw)
  const dx=(other.vx??0)*.75,dz=(other.vz??0)*.75
  return {x:x+dx/2,z:z+dz/2,yaw,spec:{
    width:spec.width+Math.abs(dx*c-dz*s),length:spec.length+Math.abs(dx*s+dz*c)
  }}
}

function repairRace(trial,rivals){
  const {car,track,road}=trial
  const reserved=rivals.filter(other=>other!==car).map(approach)
  const spec={width:car.spec.width+1.2,length:car.spec.length+2}
  // Prefer an edge of the track. Leave the car untouched if the pack
  // covers every nearby slot so the driver can retry when it clears.
  for(const back of [rewind,16,5,22]){
    const p=track.sample(road.s-back)
    const edge=(p.halfWidth-spec.width/2-1)*(road.lateral<0?-1:1)
    for(const offset of [edge,-edge,0]){
      const x=p.x+offset*p.nx,z=p.z+offset*p.nz
      const pose={x,z,yaw:p.yaw,spec}
      if(reserved.some(other=>contactOverlap(pose,other)))continue
      const next=track.locate(x,z)
      // Unwrap the actual change, even on the starting grid or just
      // after crossing the stripe. Reject a jump to an adjacent bend.
      const loss=(road.s-next.s+track.length)%track.length
      if(Math.abs(loss-back)>.1)continue
      car.cancelRocket()
      const {rocketCooldown,rocketWarm}=car
      car.reset(x,z,p.yaw)
      car.rocketCooldown=rocketCooldown
      car.rocketWarm=rocketWarm
      trial.distance-=loss
      trial.road=next
      trial.sampleTires()
      syncGround(car,next)
      return true
    }
  }
  return false
}

export class CrashRecovery {
  constructor(trial){
    this.trail=[]
    this.capture(trial)
  }
  get stuck(){return this.blockedSeconds>=2}
  capture({car,road,drift,touring},dt=0){
    // Once pinned against an obstacle, let the driver lift off Gas to
    // tap R. Moving away, braking or resetting clears the suggestion.
    if(!dt||car.speed>=.6||car.braking||car.overturned)this.blockedSeconds=0
    else if(car.throttle>.8)this.blockedSeconds+=dt
    else if(!this.stuck)this.blockedSeconds=0
    // Streets and the practice pad have no prescribed driving direction.
    // Save by distance so waiting after a crash never erases the approach.
    if(!drift&&!touring)return
    const {x,z,yaw}=car,last=this.trail.at(-1)
    if(last&&(x-last.x)**2+(z-last.z)**2<1)return
    this.trail.push({x,z,yaw,level:road?.index,groundY:road?.baseY})
    if(this.trail.length>18)this.trail.shift()
  }
  recover(trial,rivals=[]){
    if(!canResetCar(trial))return false
    if(trial.duel)return repairRace(trial,rivals)
    const {car,track,road,drift,touring}=trial
    let pose,score=rewind
    for(const p of this.trail){
      const cost=Math.abs(Math.hypot(p.x-car.x,p.z-car.z)-rewind)
      if(cost<score&&clearSpot(trial,p)){pose=p;score=cost}
    }
    pose??=touring?cityLane(trial):roadPose(trial)
    if(!pose)return false
    car.reset(pose.x,pose.z,pose.yaw)
    trial.road=track.locate(car.x,car.z,pose.level)
    trial.sampleTires()
    if(touring)syncGround(car,trial.road)
    if(drift)drift.step(car,trial.road,true)
    else if(!touring){
      // Keep unwrapped distance in sync even when backing up before the
      // line. Only an active timed lap is ineligible for times and ghosts.
      trial.distance+=trial.road.s-road.s
      trial.wrong=false
      if(trial.approachTicks===null){
        trial.invalid=true
        trial.worldInvalidReason='Recovery'
      }
    }
    this.trail.length=0
    this.capture(trial)
    return true
  }
}

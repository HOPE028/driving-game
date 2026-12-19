import {cadence,stepSize} from './session.js'
import {inTunnel} from './monaco.js'

const interval=cadence*stepSize
const holds=[5.5,6.5,6],flightTime=8,minTail=4.5

// Check sight lines once when opening the recording. Around a hairpin or
// over a crest, move with the car for the whole shot instead of cutting early.
function canPan(track,path,eye){
  for(const {x,z,road} of path){
    const dx=eye.x-x,dz=eye.z-z,y=(road.baseY??0)+.65
    const distance=Math.hypot(dx,dz)
    if(distance<4||distance>190)return false
    let hint=road.index
    const steps=Math.ceil(distance/6)
    for(let i=1;i<steps;i++){
      const t=i/steps
      const r=track.locate(x+t*dx,z+t*dz,hint,true)
      if(Math.abs(r.lateral)>r.barrier-.7||y+t*(eye.y-y)<(r.baseY??0)+.35)return false
      hint=r.index
    }
  }
  return true
}

function roadside(track,path,index){
  const street=track.id==='monaco',look=street?12:24
  const {road}=path[Math.floor(path.length/2)]
  const p=track.sample(road.s)
  // Outside of the bend, alternating sides on straights. Stay in front
  // of signs and fences and below the start lights and overhead bridges.
  const turn=Math.sin(track.sample(p.s+look).yaw-track.sample(p.s-look).yaw)
  let side=Math.abs(turn)>.15?Math.sign(turn):index%2?1:-1
  if(side*road.lateral>(street?1.5:4))side=-side
  const edge=side<0?'left':'right'
  const width=Math.min(18,p[edge],track.sample(p.s+12)[edge],track.sample(p.s-12)[edge])
  const offset=side*(width-(street?1.5:2))
  const height=index%2?(street?3.9:3.2):4.4
  const eye={x:p.x+p.nx*offset,y:(p.baseY??0)+height,z:p.z+p.nz*offset}
  if(canPan(track,path,eye))return {kind:'fixed',eye}
  return {kind:'tracking',side,edge,height,along:(index%2?1:-1)*(street?8:13)}
}

function drone(track,path,index){
  // Include the hotel beyond the tunnel exit and the covered crossing at
  // Monza. Defer the flight if any part of it would pass over a roof.
  const street=track.id==='monaco'
  for(const {road:{s}} of path){
    if(street&&(inTunnel(s+20)||inTunnel(s-35)))return
    if(track.id==='monza'&&Math.abs(s-3240)<24)return
  }
  // A steady bearing from the recorded route lets the car turn and slide
  // beneath the camera without spinning the horizon with the steering.
  const a=path[0],b=path.at(-1)
  const bearing=Math.atan2(a.x-b.x,a.z-b.z)+(index%2?-.55:.55)
  const reach=street?4:14
  return {kind:'drone',dx:reach*Math.sin(bearing),dz:reach*Math.cos(bearing)}
}

// Plan by replay time, independent of playback rate and seek history.
function planShots(track,frames,duration){
  const shots=[],last=frames.length/3-1
  // Open on two ground shots, then leave four between flights.
  let path=[],travel=0,nextDrone=2
  for(let i=0;i<=last;i++){
    const x=frames[3*i]/100,z=frames[3*i+1]/100,prev=path.at(-1)
    const road=track.locate(x,z,prev?.road.index)
    path.push({x,z,road})
    if(!prev)continue
    const step=Math.hypot(x-prev.x,z-prev.z)
    travel+=step
    const start=shots.at(-1)?.end??0,end=i===last?duration:i*interval
    const elapsed=end-start,due=shots.length>=nextDrone
    const hold=due?flightTime:holds[shots.length%holds.length]
    // Hold through stops and absorb a short tail into the last shot.
    if(i<last&&(elapsed<hold||travel<35||step<.1||duration-end<minTail))continue
    let shot
    if(due&&elapsed>=6&&elapsed<=flightTime+minTail&&travel>=35){
      shot=drone(track,path,shots.length)
      if(shot)nextDrone=shots.length+5
    }
    shot??=roadside(track,path,shots.length)
    shots.push({start,end,...shot})
    path=[path.at(-1)]
    travel=0
  }
  return shots
}

export function tracksideCamera(track,frames,duration){
  const shots=planShots(track,frames,duration),street=track.id==='monaco'
  return (camera,pose,seconds)=>{
    const shot=shots.find(shot=>seconds<shot.end)??shots.at(-1)
    const frame=pose.suspension?.frame??pose
    const targetY=(frame.baseY??0)+.65
    camera.near=.1
    if(shot.kind==='drone'){
      const t=(seconds-shot.start)/(shot.end-shot.start)
      camera.position.set(pose.x+shot.dx,targetY+24+8*t,pose.z+shot.dz)
      camera.fov=42+Math.max(0,1.3-camera.aspect)*38
    }else{
      if(shot.kind==='fixed'){
        const {x,y,z}=shot.eye
        camera.position.set(x,y,z)
      }else{
        const p=track.sample(frame.s+shot.along)
        const offset=shot.side*Math.min(street?3.5:8,p[shot.edge]-2)
        camera.position.set(p.x+p.nx*offset,(p.baseY??0)+shot.height,p.z+p.nz*offset)
      }
      // Zoom wider as the car shows its flank and fills more of the shot.
      const {x,y,z}=camera.position
      const dx=x-pose.x,dz=z-pose.z,distance=Math.hypot(dx,y-targetY,dz)
      const side=(dx*Math.cos(pose.yaw)-dz*Math.sin(pose.yaw))/distance
      const width=11.3+5.7*side*side+(street?24/(1+distance):0)
      const aspect=Math.min(2,Math.max(1,camera.aspect))
      camera.fov=360/Math.PI*Math.atan(width/(2*distance*aspect))
    }
    camera.lookAt(pose.x,targetY,pose.z)
    return shot
  }
}

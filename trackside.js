import {cadence,stepSize} from './session.js'

// Plan cuts once from the recorded path. Scrubbing or reversing a few
// metres through a bend must not switch repeatedly between two cameras.
export function tracksideCamera(track,frames,duration){
  const shots=[],last=frames.length/3-1,interval=cadence*stepSize
  const street=track.id==='monaco'
  const look=street?12:24, inset=street?1.5:2
  let start=0,travel=0,sweep=0
  for(let i=1;i<=last;i++){
    const j=3*i
    travel+=Math.hypot(frames[j]-frames[j-3],frames[j+1]-frames[j-2])/100
    // Count both directions through a chicane. At Monaco a normal pan
    // can span both legs of a switchback, putting a wall across the shot.
    if(street)sweep+=Math.abs(Math.sin((frames[j+2]-frames[j-1])/1000))
    const tight=street&&sweep>.5&&travel>=48
    // Otherwise hold for at least 1.8 s and avoid a cut just before the line.
    const elapsed=(i-start)*interval,end=i===last?duration:i*interval
    if(i<last&&!tight&&(elapsed<1.8||travel<Math.max(30,160-30*elapsed)||duration-end<1.4))continue
    const mid=3*Math.floor((start+i)/2)
    const road=track.locate(frames[mid]/100,frames[mid+1]/100)
    const p=track.sample(road.s)
    // Outside of the bend, alternating sides on straights. Stay in front
    // of signs and fences and below the start lights and overhead bridges.
    const turn=Math.sin(track.sample(p.s+look).yaw-track.sample(p.s-look).yaw)
    let side=Math.abs(turn)>.15?Math.sign(turn):shots.length%2?1:-1
    if(side*road.lateral>(street?1.5:4))side=-side
    // Check for narrowing runoff ahead of and behind the camera.
    const edge=side<0?'left':'right'
    const offset=side*(Math.min(18,p[edge],track.sample(p.s+12)[edge],track.sample(p.s-12)[edge])-inset)
    const height=shots.length%2?(street?3.9:3.2):4.4
    shots.push({end,x:p.x+p.nx*offset,y:(p.baseY??0)+height,z:p.z+p.nz*offset})
    start=i;travel=0;sweep=0
  }
  return (camera,pose,seconds)=>{
    const {x,y,z}=shots.find(shot=>seconds<shot.end)??shots.at(-1)
    camera.position.set(x,y,z)
    const targetY=(pose.suspension?.frame?.baseY??pose.baseY??0)+.65
    camera.lookAt(pose.x,targetY,pose.z)
    // Zoom wider as the car shows its flank and fills more of the shot.
    const dx=x-pose.x,dz=z-pose.z,distance=Math.hypot(dx,y-targetY,dz)
    const side=(dx*Math.cos(pose.yaw)-dz*Math.sin(pose.yaw))/distance
    const width=11.3+5.7*side*side+(street?24/(1+distance):0)
    const aspect=Math.min(2,Math.max(1,camera.aspect))
    camera.near=.1
    camera.fov=360/Math.PI*Math.atan(width/(2*distance*aspect))
  }
}

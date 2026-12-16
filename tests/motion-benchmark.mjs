// Run with node tests/motion-benchmark.mjs. Both renderers see exactly the
// same 20 Hz packets and 60 Hz frames. No sockets or wall clock are involved.
import assert from 'node:assert/strict'
import {RivalMotion} from '../rival-motion.js'

const fps=60, seconds=24, first=3*fps
const clamp=(x,min,max)=>Math.max(min,Math.min(max,x))
const angle=x=>Math.atan2(Math.sin(x),Math.cos(x))
const ramp=(t,start,end)=>clamp((t-start)/(end-start),0,1)

// A standing start to 162 km/h, hard braking, a hairpin with a brief slide
// and an exit into a faster opposite bend. Body yaw and travel direction
// diverge during the slide. All positions and derivatives are in SI units.
function trajectory(){
  const states=[]
  let x=0,z=0,distance=0,course=0
  for(let frame=0;frame<=seconds*fps;frame++){
    const t=frame/fps,prev=states.at(-1)
    const speed=45*ramp(t,0,6)-28*ramp(t,7,9.5)+24*ramp(t,15.5,20)
    const turn=.59*(ramp(t,9.5,10)-ramp(t,15,15.5))-.23*(ramp(t,20,21)-ramp(t,23,24))
    const slip=.35*Math.sin(Math.PI*ramp(t,11.5,13.5))**2
    course+=turn/fps
    const vx=-speed*Math.sin(course),vz=-speed*Math.cos(course),yaw=angle(course+slip)
    if(prev){
      x+=(vx+prev.vx)/(2*fps)
      z+=(vz+prev.vz)/(2*fps)
      distance+=(speed+prev.speed)/(2*fps)
    }
    states.push({x,z,vx,vz,speed,distance,yaw,yawRate:prev?angle(yaw-prev.yaw)*fps:0,
      elapsed:t,steering:Math.atan2(2.7*turn,speed)-slip*.6,braking:t>=7&&t<9.5})
  }
  return states
}

function deliveries(truth,impaired){
  let seed=143,arrival=0
  const random=()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/2**32)
  const packets=[]
  // Drop exactly one fifth of samples, with no prescribed spacing.
  let remaining=seconds*20,losses=impaired?remaining/5:0
  for(let i=3;i<truth.length;i+=3){
    if(random()*remaining--<losses){losses--;continue}
    const state=truth[i],t=state.elapsed
    const transit=impaired ? .04+.08*random() : .04
    // Every four seconds a 180 ms hold releases queued updates together.
    // Preserve send order as on a congested reliable connection.
    const release=impaired&&t>=4&&t%4<.18 ? Math.floor(t/4)*4+.18+.08 : 0
    arrival=Math.max(arrival,t+transit,release)
    packets.push({state,arrival})
  }
  return packets
}

// Position and rotation from Rival.update at 4806197, including its 1 ms
// minimum arrival interval, eight samples and bounded extrapolation.
class Previous {
  constructor(initial){this.initial=initial;this.q=[]}
  receive(state,received){
    this.q.push({...state,received})
    if(this.q.length>8)this.q.shift()
  }
  sample(now){
    const q=this.q,time=now-.085
    while(q.length>2&&q[1].received<time)q.shift()
    if(!q.length)return this.initial
    const a=q[0],b=q[1]??a,d=Math.max(.001,b.received-a.received)
    const k=clamp((time-a.received)/d,0,b.finished?1:1+Math.min(1,.08/d))
    return {x:a.x+(b.x-a.x)*k,z:a.z+(b.z-a.z)*k,yaw:a.yaw+angle(b.yaw-a.yaw)*k}
  }
}

function replay(Model,truth,packets){
  const model=new Model({...truth[0]})
  let cursor=0
  return truth.map(({elapsed})=>{
    while(cursor<packets.length&&packets[cursor].arrival<=elapsed+1e-10){
      const {state,arrival}=packets[cursor++]
      model.receive({...state},arrival)
    }
    const {x,z,yaw}=model.sample(elapsed)
    assert.ok([x,z,yaw].every(Number.isFinite))
    return {x,z,yaw} // The renderer may reuse the same mutable pose.
  })
}

// Fit one constant display lag per replay. This separates deliberate
// buffering from changes in visible velocity. Also report the error against
// the present position, so extra buffering carries a measurable cost.
function at(truth,frame){
  const i=Math.floor(frame),a=truth[i],b=truth[i+1]??a,k=frame-i
  return {x:a.x+(b.x-a.x)*k,z:a.z+(b.z-a.z)*k,yaw:a.yaw+angle(b.yaw-a.yaw)*k}
}

function measure(truth,shown){
  let lagMs=0,best=Infinity
  for(let ms=0;ms<=500;ms++){
    let sum=0
    for(let i=first;i<shown.length;i++){
      const ref=at(truth,i-ms*fps/1000)
      sum+=(ref.x-shown[i].x)**2+(ref.z-shown[i].z)**2
    }
    if(sum<best){best=sum;lagMs=ms}
  }
  let stalls=0,backsteps=0
  const jumps=[],velocity=[],position=[],current=[],heading=[]
  const lag=lagMs*fps/1000
  for(let i=first;i<shown.length;i++){
    const a=at(truth,i-1-lag),b=at(truth,i-lag),p=shown[i]
    const dx=p.x-shown[i-1].x,dz=p.z-shown[i-1].z
    const tx=b.x-a.x,tz=b.z-a.z
    if(Math.hypot(dx,dz)<.001)stalls++
    else if(dx*tx+dz*tz<0)backsteps++
    // Same frame-to-frame velocity change as the live jitter-drive harness.
    const prev=shown[i-1],older=shown[i-2]
    jumps.push(fps*Math.hypot(dx-(prev.x-older.x),dz-(prev.z-older.z)))
    velocity.push(fps*Math.hypot(dx-tx,dz-tz))
    position.push(Math.hypot(p.x-b.x,p.z-b.z))
    current.push(Math.hypot(p.x-truth[i].x,p.z-truth[i].z))
    heading.push(Math.abs(angle(p.yaw-b.yaw))*180/Math.PI)
  }
  const p95=values=>+values.sort((a,b)=>a-b)[Math.ceil(values.length*.95)-1].toFixed(3)
  return {stalls,backsteps,lagMs,'Δv m/s':p95(jumps),'v error m/s':p95(velocity),'aligned m':p95(position),
    'current m':p95(current),'yaw deg':p95(heading)}
}

const truth=trajectory(),rows={}
for(const impaired of [false,true]){
  const packets=deliveries(truth,impaired)
  for(const [name,Model] of [['old',Previous],['new',RivalMotion]]){
    rows[(impaired?'loss + jitter':'clean')+' / '+name]=measure(truth,replay(Model,truth,packets))
  }
}
console.log('Stalls (<1 mm moved) and backsteps over '+(truth.length-first)+' frames after launch. Δv and errors are p95.')
console.table(rows)

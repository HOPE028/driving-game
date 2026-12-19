// Shared by the Node lap checks and browser playtest. Look ahead on the
// minimap, leave braking margin downhill and update the keys at 20 Hz.
const curvatureByTrack=new WeakMap()
function turnTable(track) {
  if(curvatureByTrack.has(track))return curvatureByTrack.get(track)
  const {length,sample}=track
  const bends=Float64Array.from({length},(_,s)=>{
    const angle=sample(s+2.5).yaw-sample(s-2.5).yaw
    return Math.max(.001,Math.abs(Math.sin(angle))/5)
  })
  curvatureByTrack.set(track,bends)
  return bends
}

export function forestDriver(track,wet) {
  const {length,sample}=track, bends=turnTable(track)
  const lateral=wet?4.6:6.1, braking=wet?4.4:5.8
  let keys,lastTicks
  return ({car,road,ticks,approachTicks})=>{
    // A render frame can span several fixed ticks and skip a multiple of six.
    ticks=approachTicks??ticks
    if(ticks>=lastTicks && ticks<lastTicks+6)return keys
    lastTicks=ticks
    const {x,z,yaw,speed}=car
    const aim=sample(road.s+4+speed*.87)
    const error=Math.sin(Math.atan2(x-aim.x,z-aim.z)-yaw)
    let target=wet?46:65
    for(let ahead=0;ahead<=520;ahead+=5){
      const curvature=bends[Math.round(road.s+ahead)%length]
      const limit=lateral/curvature+2*braking*Math.max(0,ahead-6)
      target=Math.min(target,Math.sqrt(limit))
    }
    keys={steer:Math.abs(error)<.018?0:Math.sign(error),
      throttle:speed<target-.8,brake:speed>target+.8}
    return keys
  }
}

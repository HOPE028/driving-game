const clamp = (v,min=0,max=1) => Math.max(min,Math.min(max,v))
const mix = (a,b,t) => a+(b-a)*t

// Aim along the line and look a shorter distance ahead for braking.
// Estimate the steering lock from the same grip and speed as the game.
export function lineControls({car,road,track},path) {
  const {speed:v,spec} = car, n = path.length
  let i = road.index, j = (i+1)%n
  const start = track.centerline[i].s
  const span = (track.centerline[j].s||track.length)-start
  const f = clamp(((road.s-start+track.length)%track.length)/span)
  let distance = path[i].distance*(1-f), target = mix(path[i].limit,path[j].limit,f)
  // Monaco's back-to-back street corners need a nearer steering target
  // at low speed. Ease back to the longer sight line on the fast sections.
  const horizon = track.id==='monaco' ? mix(.5,.62,clamp((v-20)/15)) : .62
  const look = 3.5+horizon*v
  while (distance<look) {
    if (distance<=3+.25*v) target = Math.min(target,path[j].limit)
    i = j
    j = (j+1)%n
    distance += path[i].distance
  }
  const t = 1-(distance-look)/path[i].distance
  const dx = car.x-mix(path[i].x,path[j].x,t), dz = car.z-mix(path[i].z,path[j].z,t)
  const error = Math.atan2(dx,dz)-car.yaw+.1*clamp(car.driftAngle,-.12,.12)
  const grip = clamp(car.surfaceGrip*(1-car.wetness*(.21+.1*clamp(v/70))),.3,1.2)
  const soft = road.soil?.softness??0
  const cornering = mix(12, spec.looseCornering ?? 12, clamp(soft/.10)) * grip
  const lock = Math.min(spec.steeringLock, Math.atan(cornering*spec.wheelbase/(v*v+36-50*Math.min(soft,grip,.4)))+.034+.02*grip+.16*soft)
  const response = spec.wheelbase+(.0028+.003*soft)*v*v/grip
  const steer = clamp(2*Math.sin(error)*response/(look*lock),-1,1)
  const delta = Math.sqrt(target)-v
  const busy = clamp((Math.abs(steer)-.42)*2)*clamp((v-15)/12)
  return {steer, throttle:clamp(.15+.48*delta)*(1-.82*busy), brake:clamp((-delta-.26)*.36)}
}

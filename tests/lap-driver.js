// Test driver. Look through each bend and press or release digital keys
// ten times a second. It has no access to the car's position setters.
export function controls(track, x, z, yaw, speed, s, wet, spec) {
  const aim = track.sample(s + 4 + speed * 0.65)
  const error = Math.sin(Math.atan2(x - aim.x, z - aim.z) - yaw)
  // Allow room for braking and cornering together on all-terrain tires.
  const grip = spec ? Math.sqrt(spec.tireMu * spec.brakeMu) : 1
  const lateral = (wet ? 5.5 : 8) * Math.min(1, grip)
  const braking = (wet ? 5 : 7) * Math.min(1, spec?.brakeMu ?? 1)
  // The long GP straights require more braking distance. In heavy rain
  // the test driver keeps to 180 km/h through the high-speed sweepers.
  const longCourse = track.length > 5000
  let target = longCourse && wet ? 50 : 80
  for (let ahead = 0; ahead <= (longCourse ? 520 : 250); ahead += 5) {
    const turn = track.sample(s + ahead + 2.5).yaw - track.sample(s + ahead - 2.5).yaw
    const curvature = Math.max(0.001, Math.abs(Math.sin(turn)) / 5)
    const speedSquared = lateral / curvature + 2 * braking * Math.max(0, ahead - 6)
    target = Math.min(target, Math.sqrt(speedSquared))
  }
  return {
    steer: Math.abs(error) < 0.03 ? 0 : Math.sign(error),
    throttle: speed < target - 0.8,
    brake: speed > target + 0.8,
  }
}

// Digital keys at 10 Hz. Cache bend radii at 5 m intervals so the long
// braking lookahead is cheap. All motion comes from the real fixed ticks.
export function stageDriver(track, wet) {
  const n=track.length/5
  const radius=Array.from({length:n},(_,i)=>{
    const turn=track.sample(5*i+2.5).yaw-track.sample(5*i-2.5).yaw
    return 5/Math.max(.005,Math.abs(Math.sin(turn)))
  })
  const grip=track.locate(0,0).grip*(wet?.69:1)
  return ({road,car})=>{
    const aim=track.sample(road.s+4+car.speed*.69)
    const error=Math.sin(Math.atan2(car.x-aim.x,car.z-aim.z)-car.yaw)
    let target=80
    for(let j=0;j<=92;j++){
      const r=radius[(Math.round(road.s/5)+j)%n]
      target=Math.min(target,Math.sqrt(grip*(7.15*r+12.5*Math.max(0,j*5-12))))
    }
    return {throttle:car.speed<target-.8,brake:car.speed>target+.8,steer:Math.abs(error)<.03?0:Math.sign(error)}
  }
}

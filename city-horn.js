// Predict a short overlap on each car's two axes. Parallel traffic,
// normal approaches to a queue, overpasses and receding cars stay quiet.
export function warningTime(driver,player){
  if(driver.loose||driver.speed<3||Math.abs(driver.groundY-player.groundY)>2||
      driver.lift>.33||player.lift>.6)return Infinity
  const x=player.x-driver.x,z=player.z-driver.z
  const vx=player.vx-driver.vx,vz=player.vz-driver.vz
  const c=Math.cos(driver.yaw),s=Math.sin(driver.yaw)
  const front=-s*x-c*z,closing=s*vx+c*vz
  if(front<1||front>48||closing<3||Math.abs(c*x-s*z)>19)return Infinity
  const gap=front-(driver.spec.length+player.spec.length)*.5
  if(closing*closing<10*gap&&Math.abs(c*vx-s*vz)<1.7)return Infinity
  const a=Math.abs(Math.sin(player.yaw-driver.yaw)),b=Math.abs(Math.cos(player.yaw-driver.yaw))
  let enter=0,exit=1.24
  function axis(range,d,v){
    if(Math.abs(v)<.0001)return Math.abs(d)<range
    const start=(-range-d)/v,end=(range-d)/v
    enter=Math.max(enter,Math.min(start,end))
    exit=Math.min(exit,Math.max(start,end))
    return exit>enter
  }
  function overlaps({spec,yaw},other){
    const c=Math.cos(yaw),s=Math.sin(yaw)
    return axis(.5*(spec.length+b*other.length+a*other.width)-.08,s*x+c*z,s*vx+c*vz)&&
      axis(.5*(spec.width+b*other.width+a*other.length)-.06,c*x-s*z,c*vx-s*vz)
  }
  if(!overlaps(driver,player.spec)||!overlaps(player,driver.spec)||enter<.13)return Infinity
  return enter
}

// Two detuned reeds, with the brighter upper partials most audible on
// the attack. Whole cycles keep the one-second loop free of clicks.
const pairs={
  raptor:[338,421],sti:[397,496],s13:[443,531],r35:[406,484],gt3rs:[395,478],
  countach:[357,452],aventador:[378,463],laferrari:[411,507]
}
export function hornBuffer(ctx,id){
  const rate=ctx.sampleRate,buffer=ctx.createBuffer(1,rate,rate)
  const wave=buffer.getChannelData(0)
  for(const frequency of pairs[id]??[389,473]){
    const w=2*Math.PI*frequency/rate
    for(let i=0;i<rate;i++){
      const phase=i*w+.18*Math.sin(2*Math.PI*13*i/rate)
      wave[i]+=.21*Math.sin(phase)+.13*Math.sin(2*phase+.5)+.082*Math.sin(3*phase)
        +.037*Math.sin(4*phase+.3)+.021*Math.sin(6*phase)
    }
  }
  return buffer
}

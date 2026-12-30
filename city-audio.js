import {track} from './audio-nodes.js'
import {createTunnelEcho} from './monaco-audio.js'
import {hornBuffer,warningTime} from './city-horn.js'
import {dispatchAudio} from './gotham-audio.js'

const clamp=(x,lo=0,hi=1)=>Math.min(hi,Math.max(lo,x))
const range=90
const capacity=5
const soundSpeed=343

// Direction is from listener to source. A parked car can hear the
// pitch change as a car passes, but a convoy at equal speed hears none.
export function relativeSound(ear,source){
  const x=source.x-ear.x,z=source.z-ear.z
  const height=(source.groundY??0)+(source.lift??0)-(ear.groundY??0)-(ear.lift??0)
  const distance=Math.hypot(x,z,height)
  const radius=Math.max(distance,1)
  const radial=car=>((car.vx??0)*x+(car.vz??0)*z)/radius
  const pan=(x*Math.cos(ear.yaw)-z*Math.sin(ear.yaw))/radius
  return {
    distance,pan:pan*.94,
    doppler:clamp((soundSpeed+radial(ear))/(soundSpeed+radial(source)),.6,1.52),
    gain:clamp((range-distance)/32)/Math.sqrt(1+(distance/6)**2)
  }
}

// Estimate a street driver's shifts with the actual final drive, tire
// radius and ratios. Hold a gear through small changes in queue speed.
export function trafficEngine(car,gear=0){
  const {gearRatios:ratios,redline,idleRpm,wheelRadius,finalDrive}=car.spec
  const rpm=car.speed*30*finalDrive/(Math.PI*wheelRadius)
  const shift=redline*.44
  while(gear+1<ratios.length&&rpm*ratios[gear]>shift)gear++
  while(gear>0&&rpm*ratios[gear-1]<shift*.78)gear--
  return {gear,rpm:clamp(rpm*ratios[gear],idleRpm,redline)}
}

function loop(ctx,buffer,bus,type,offset){
  const source=ctx.createBufferSource(),filter=ctx.createBiquadFilter()
  const level=ctx.createGain(),side=ctx.createStereoPanner()
  source.loop=true
  source.buffer=buffer
  filter.type=type
  filter.channelCountMode='explicit'
  filter.channelCount=1
  filter.Q.value=type==='bandpass'?.77:-2
  level.gain.value=0
  source.connect(filter).connect(level).connect(side).connect(bus)
  source.start(ctx.currentTime,offset*buffer.duration)
  return {
    mix(t,rate,frequency,pan,volume){
      track(source.playbackRate,rate,t,.024)
      track(filter.frequency,frequency,t,.052)
      track(side.pan,pan,t,.021)
      track(level.gain,volume,t,.032)
    },
    close(t){
      track(level.gain,0,t,.012)
      source.onended=()=>{
        source.disconnect()
        filter.disconnect()
        level.disconnect()
        side.disconnect()
        source.onended=null
      }
      source.stop(t+.072)
    }
  }
}

function passing(sound,car,buffer){
  const {ctx,channels}=sound
  const engine=loop(ctx,buffer,channels.engine,'lowpass',car.index*.783%1)
  const tires=loop(ctx,sound.noise,channels.tires,'bandpass',car.index*.393%1)
  let gear=0,previous=car.speed,last=ctx.currentTime
  return {
    update(t,ear,cabin,props){
      const {distance,gain,pan,doppler}=relativeSound(ear,car)
      const muffled=distance>14&&props?.hidesCar?.(
        {x:ear.x,y:ear.groundY+1.25,z:ear.z},{x:car.x,y:car.groundY+1,z:car.z},distance)
      const volume=gain*(cabin?.52:1)*(muffled?.22:1)
      const cutoff=(muffled?.25:1)*(cabin?.63:1)
      const state=trafficEngine(car,gear)
      gear=state.gear
      const roll=clamp(car.speed/28)
      const load=car.braking?0:clamp((car.speed-previous)/(2.6*Math.max(.01,t-last)))
      const firing=car.loose?0:.18+.16*roll+.32*load
      const speed=clamp(Math.hypot(ear.vx-car.vx,ear.vz-car.vz)/50)
      const wash=clamp(car.speed/5)*(.043+.12*roll+.074*speed)*(1+ear.wetness*.84)
      engine.mix(t,state.rpm/3600*doppler,(740+800*load+460*roll)*cutoff,pan,volume*firing)
      tires.mix(t,doppler*(.85+.28*roll),(520+570*roll+1400*ear.wetness)*cutoff,pan,
        volume*wash*clamp(1-car.lift*3))
      last=t
      previous=car.speed
    },
    close(t){engine.close(t);tires.close(t)}
  }
}

// Three main blades at roughly 370 rpm. Give each passage a pressure
// pulse with a noisy wake. Two seconds contain exactly 37 pulses.
export function rotorBuffer(ctx){
  const rate=ctx.sampleRate
  const buffer=ctx.createBuffer(1,rate*2,rate),samples=buffer.getChannelData(0)
  let wind=0,rumble=0,seed=1421
  for(let i=0;i<samples.length;i++){
    seed=(Math.imul(1664525,seed)+1013904223)>>>0
    const noise=seed/2147483648-1
    wind+=(noise-wind)*.197
    rumble+=(wind-rumble)*.024
    const t=i/rate
    const sweep=2*Math.PI*t
    const phase=sweep*18.5+.098*Math.sin(sweep)
    const beat=(.5+.5*Math.cos(phase))**5
    const slap=Math.sin(3*phase)+.45*Math.sin(5*phase+.63)
    const rush=(1.38*rumble+.39*wind)*(.28+.67*beat)
    const turbine=.023*Math.sin(sweep*612+.31*Math.cos(phase))
    const edge=clamp(Math.min(i,samples.length-1-i)/(.003*rate))
    samples[i]=edge*clamp((.19+.14*beat)*slap+rush+turbine,-1,1)
  }
  return buffer
}

// A separate sound at the landing point, after the initial bumper hit.
// Short overlapping resonances keep the final strikes distinguishable
// from the chassis thud, even with several poles coming down together.
const timbres={
  pylon:[.18,[211,315,670],3],
  bin:[.32,[130,282,381,1030],8],
  barrel:[.72,[84,163,310,565],7],
  crate:[.28,[146,418,762],11],
  hurdle:[.35,[206,557,1242],7],
  sack:[.25,[80,112,164],8],
  sign:[.59,[323,733,1171,1730],9],
  meter:[.44,[251,544,933,1445],12],
  crossing:[.58,[225,419,775,1141],14],
  bollard:[.48,[179,343,721,1320],5],
  bench:[.38,[148,261,482,815],8],
  pane:[.24,[643,1179,1671],3],
  splinter:[.34,[311,627,1058,2117],27],
  glass:[.64,[854,1447,2288,2756,3843],36],
  latch:[.214,[368,528,1221],9],
  vending:[.43,[183,337,1750,2650],20],
  lamp:[.81,[248,491,836,2420],10],
  signal:[.52,[157,351,724,1990],16],
  rail:[.39,[282,536,1130],6],
  tree:[.93,[89,157,329,236,514],23],
  planter:[.37,[439,903,1292],17]
}
export function landingBuffer(ctx,kind){
  const [duration,notes,knocks]=timbres[kind]??timbres.rail
  const rate=ctx.sampleRate
  const buffer=ctx.createBuffer(1,Math.ceil(duration*rate),rate),data=buffer.getChannelData(0)
  const tree=kind==='tree'
  const wood=tree||kind==='crate'||kind==='splinter'
  const soft=kind==='sack'||kind==='pylon'||kind==='bin'
  const thin=kind==='glass'||kind==='splinter'
  for(let k=0;k<knocks;k++){
    const start=k?Math.floor(data.length*(.02+.72*Math.random()**2)):0
    const gain=k?(thin?.31:.2)*(1-start/data.length):.37
    const hz=notes[k%notes.length]*(.97+Math.random()*.06)
    const w=2*Math.PI*hz/rate
    const damping=kind==='glass'?24+Math.random()*61:k?72:tree?12:wood?34:soft?39:kind==='lamp'?7:12
    const decay=Math.exp(-damping/rate)
    let level=gain,low=0
    for(let i=0;i+start<data.length&&level>.0001;i++){
      low+=(Math.random()*2-1-low)*(tree?.071:soft?.12:wood?.31:.73)
      const edge=clamp((data.length-start-i)/(.014*rate))
      data[start+i]+=edge*level*(Math.sin(w*i)+low*(wood?2.84:soft?3.76:.59))
      level*=decay
    }
  }
  if(tree){
    // The trunk arrives first. A broader rustle follows as branches
    // settle, with the fine noise dying out before the low rumble.
    let slow=0,fast=0
    for(let i=0;i<data.length;i++){
      const t=i/rate
      const grain=Math.random()*2-1
      slow+=(grain-slow)*.029
      fast+=(grain-fast)*.58
      const shape=Math.min(t*14,1)*clamp((duration-t)*3)
      const leaves=.81+.11*Math.sin(59*t)+.08*Math.cos(107*t)
      data[i]+=shape*(2.6*slow*Math.exp(-3.8*t)+.58*(fast-slow)*leaves*Math.exp(-4.7*t))
    }
  }
  // When several pieces land in the same few milliseconds, leave room
  // for the other voices without flattening the quieter fragments.
  let peak=1
  for(let i=0;i<data.length;i++)peak=Math.max(peak,Math.abs(data[i]))
  if(peak>1)for(let i=0;i<data.length;i++)data[i]/=peak
  return buffer
}

function horns(sound,props){
  const buffers=new Map(),{ctx,channels}=sound
  let local,warning,next=0
  const drivers=new WeakMap()
  function start(car){
    const id=car.spec.id
    if(!buffers.has(id))buffers.set(id,hornBuffer(ctx,id))
    return loop(ctx,buffers.get(id),channels.engine,'lowpass',0)
  }
  function clear(){
    local?.close(ctx.currentTime)
    warning?.voice.close(ctx.currentTime)
    local=warning=null
    next=0
  }
  function update(t,ear,cabin,held){
    if(held&&sound.levels.engine){
      local??=start(ear)
      local.mix(t,1,cabin?2900:5600,0,cabin?.51:.66)
    }else if(local){
      local.close(t)
      local=null
    }
    if(!warning)return
    const {car,voice,since,split}=warning,age=t-since
    if(!sound.levels.engine||age>(split?.44:.31)){
      voice.close(t)
      warning=null
      return
    }
    const {gain,pan,doppler}=relativeSound(ear,car)
    const pause=split&&age>.126&&age<.243
    voice.mix(t,doppler,cabin?2130:4580,pan,pause?0:gain*(cabin?.36:.62))
  }
  return {clear,update,ready(t){return t>=next&&sound.levels.engine},
    consider(t,ear,car){
      if(t<next||t<(drivers.get(car)??0)||!Number.isFinite(warningTime(car,ear)))return
      if(props?.hidesCar?.({x:ear.x,y:ear.groundY+1.25,z:ear.z},
        {x:car.x,y:car.groundY+1,z:car.z},Math.hypot(car.x-ear.x,car.z-ear.z)))return
      warning={car,voice:start(car),since:t,split:car.index%3===1}
      next=t+5.4
      drivers.set(car,t+19)
    }}
}

export function cityAudio(sound,props){
  const {ctx}=sound,voices=new Map(),exhausts=new Map(),landings=new Map()
  const near=[],signals=horns(sound,props)
  let ear,cabin,echo,lastTrip,last=-Infinity,lastHit=-Infinity
  let blades,rotor,dispatch
  function flyover(t,flight){
    if(flight&&sound.levels.engine){
      const {distance,pan,doppler}=relativeSound(ear,{...flight,groundY:flight.y})
      if(distance<234){
        blades??=loop(ctx,rotor??=rotorBuffer(ctx),sound.channels.engine,'lowpass',0)
        const volume=(.27+.16*(flight.siren??0))*clamp((234-distance)/105)/Math.sqrt(1+(distance/35)**2)
        blades.mix(t,doppler,Math.max(430,2170-7*distance)*(cabin?.52:1),pan,volume*(cabin?.47:1))
        return
      }
    }
    blades?.close(t)
    blades=null
  }
  function playFixture(kind,x,y,z,speed,scale){
    if(!ear||!sound.driving||!sound.levels.impacts)return
    const {gain,pan}=relativeSound(ear,{x,z,groundY:y})
    if(gain<.04)return
    if(!landings.has(kind))landings.set(kind,landingBuffer(ctx,kind))
    const buffer=landings.get(kind),rate=.89+.22*Math.random()
    sound.impacts.play(buffer,gain*clamp(speed/9)*(.79-.23*Number(cabin))*scale,rate,pan,buffer.duration/rate)
    return true
  }
  function onLand(kind,x,y,z,speed){
    if(ctx.currentTime-lastHit<.036)return
    const light=kind==='lamp'||kind==='signal'||kind==='crossing'
    const scale=kind==='sack'?.41:kind==='pylon'?.58:light?1.38:1
    if(!playFixture(kind,x,y,z,speed,scale))return
    lastHit=ctx.currentTime
    if(light&&speed>9)playFixture('glass',x,y,z,speed,.76)
  }
  function onStrike(kind,x,y,z,speed,fracture,flex){
    // Chassis contacts are mixed separately. Add the material giving
    // way here, including when another vehicle was the one to hit it.
    if(flex)playFixture(kind,x,y,z,speed,.82)
    else if(fracture||kind==='tree'||kind==='crossing'||kind==='signal'||kind==='vending'||kind==='pane'){
      const tone=kind==='crate'||kind==='bench'||kind==='tree'?'splinter':kind==='hurdle'||kind==='bin'?'latch':'glass'
      playFixture(tone,x,y,z,speed,1.06)
    }else if(kind!=='pylon')playFixture(kind,x,y,z,speed,.71)
  }
  if(props?.debris)Object.assign(props.debris,{onLand,onStrike})
  function update(player,traffic,cockpit,cover,held=false,flight){
    ear=player
    cabin=cockpit&&!player.spec.openWheel
    const t=ctx.currentTime
    if(lastTrip!==traffic)signals.clear()
    signals.update(t,player,cabin,held)
    if(cover>.02)echo??=createTunnelEcho(sound)
    echo?.update(cover>.22)
    if(t-last<.025&&lastTrip===traffic)return
    lastTrip=traffic
    last=t
    flyover(t,flight)
    if(traffic.incidents){
      dispatch??=dispatchAudio(sound,props,loop,relativeSound)
      dispatch.update(t,ear,cabin,traffic,flight)
    }
    near.length=0
    const canWarn=signals.ready(t)
    if(sound.levels.engine||sound.levels.tires)for(const car of traffic.cars){
      const x=car.x-player.x,z=car.z-player.z
      if(Math.abs(x)>range||Math.abs(z)>range||car.loose&&car.speed<.2)continue
      const d=x*x+z*z
      if(d>=range**2)continue
      if(canWarn&&!car.response&&d<48**2)signals.consider(t,player,car)
      // Keep a slight preference for an audible engine. A pair of cars
      // creeping side by side should not keep stealing each other's voice.
      const rank=d*(voices.has(car)?.73:1)/(1+clamp(car.speed/18))
      if(near.length===capacity&&rank>=near.at(-1).rank)continue
      let i=near.length
      while(i>0&&rank<near[i-1].rank)i--
      near.splice(i,0,{car,rank})
      if(near.length>capacity)near.pop()
    }
    for(const [car,voice] of voices){
      if(near.some(v=>v.car===car))continue
      voice.close(t)
      voices.delete(car)
    }
    for(const {car} of near){
      const id=car.spec.voice??car.spec.id
      if(!exhausts.has(id))exhausts.set(id,sound.trafficExhaust(id))
      if(!voices.has(car))voices.set(car,passing(sound,car,exhausts.get(id)))
      voices.get(car).update(t,player,cabin,props)
    }
  }
  function quiet(){
    signals.clear()
    dispatch?.quiet()
    flyover(ctx.currentTime)
  }
  return {ctx,update,quiet,dispose(){
    quiet()
    dispatch?.dispose()
    if(props?.debris?.onLand===onLand)delete props.debris.onLand
    if(props?.debris?.onStrike===onStrike)delete props.debris.onStrike
    echo?.dispose()
    for(const voice of voices.values())voice.close(ctx.currentTime)
    voices.clear()
  }}
}

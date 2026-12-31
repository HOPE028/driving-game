import {test} from 'node:test'
import assert from 'node:assert/strict'
import {CARS} from '../cars.js'
import {cityAudio,landingBuffer,relativeSound,rotorBuffer,trafficEngine} from '../city-audio.js'
import {MotorAudio} from '../audio.js'
import {warningTime,hornBuffer} from '../city-horn.js'
import {dispatchAudio} from '../gotham-audio.js'

const fleet=['sti','s13','r35','raptor','gt3rs','countach','aventador','laferrari'].map(id=>CARS.find(c=>c.id===id))

test('oncoming traffic drops in pitch as it passes and follows the driver’s right ear',()=>{
  const car={x:1,z:0,yaw:0,vz:-27}
  const other={x:5,z:-12,vz:30}
  const approaching=relativeSound(car,other)
  other.z=12
  const leaving=relativeSound(car,other)
  assert.ok(approaching.doppler>1.15&&leaving.doppler<.86)
  assert.ok(approaching.pan>0&&leaving.pan>0)
  assert.ok(relativeSound({...car,yaw:Math.PI},other).pan<0)
  other.vz=car.vz
  assert.equal(relativeSound(car,other).doppler,1)
  assert.equal(relativeSound(car,{...other,z:95}).gain,0)
  assert.ok(relativeSound(car,{...other,groundY:20}).gain<leaving.gain)
  assert.equal(relativeSound(car,car).pan,0)
})

test('each traffic car upshifts on its own gearing without hunting or exceeding redline',()=>{
  const revs=new Set()
  for(const spec of fleet){
    const moving=speed=>({speed,spec})
    assert.equal(trafficEngine(moving(0)).rpm,spec.idleRpm)
    revs.add(trafficEngine(moving(16)).rpm)
    let gear=0
    for(let i=0;i<400;i++){
      const car=moving(i/10)
      const state=trafficEngine(car,gear)
      assert.ok(state.gear>=gear&&state.gear<spec.gearRatios.length)
      assert.ok(state.rpm<=spec.redline&&state.rpm>=spec.idleRpm)
      if(state.gear>gear)assert.equal(trafficEngine(moving(car.speed-.1),state.gear).gear,state.gear)
      gear=state.gear
    }
    assert.ok(gear>=2)
    assert.equal(trafficEngine(moving(0),gear).gear,0)
  }
  assert.ok(revs.size>=6)
})

const buffers={
  sampleRate:24000,
  createBuffer(n,length,sampleRate){
    const channels=Array.from({length:n},()=>new Float32Array(length))
    return {length,sampleRate,duration:length/sampleRate,getChannelData:i=>channels[i]}
  }
}

test('the patrol rotor loop is bounded, repeatable and quiet across its seam',()=>{
  const blade=rotorBuffer(buffers)
  const data=blade.getChannelData(0)
  assert.equal(blade.duration,2)
  assert.equal(Math.abs(data[0])+Math.abs(data.at(-1)),0)
  assert.ok(data.every(v=>Number.isFinite(v)&&Math.abs(v)<=1))
  assert.ok(data.some(v=>v>.3)&&data.some(v=>v<-.3))
  assert.deepEqual(rotorBuffer(buffers).getChannelData(0),data)
})

test('the warning horn predicts a collision course, allowing for ordinary braking and separated decks',()=>{
  const driver={x:0,z:0,groundY:0,yaw:0,vx:0,vz:-10,speed:10,spec:fleet[0]}
  const player={...driver,z:-27,vz:15,yaw:Math.PI}
  const time=warningTime(driver,player)
  assert.ok(time>.8&&time<1)
  assert.equal(warningTime(driver,{...player,x:3.9}),Infinity)
  assert.equal(warningTime(driver,{...player,z:18}),Infinity)
  assert.equal(warningTime(driver,{...player,groundY:4}),Infinity)
  assert.equal(warningTime(driver,{...player,vz:0,z:-16}),Infinity)
  assert.equal(warningTime(driver,{...driver,z:-9}),Infinity)
  assert.equal(warningTime({...driver,loose:true},player),Infinity)
  const crossing={...player,x:11,z:-10,yaw:Math.PI/2,vx:-12,vz:0}
  assert.ok(warningTime(driver,crossing)<1)
  assert.equal(warningTime(driver,{...crossing,vx:12}),Infinity)
})

test('all eight two-tone horns are distinct, bounded, periodic and mono before spatial mixing',()=>{
  const signatures=new Set()
  for(const {id} of fleet){
    const buffer=hornBuffer(buffers,id),wave=buffer.getChannelData(0)
    assert.equal(buffer.duration,1)
    assert.ok(wave.every(v=>Number.isFinite(v)&&Math.abs(v)<1))
    assert.ok(wave.some(v=>v>.47))
    assert.ok(Math.abs(wave.at(-1)-wave[0])<.3)
    signatures.add(wave[201])
  }
  assert.equal(signatures.size,fleet.length)
})

test('exhaust pulses wrap into the first two firing cycles without a gap',t=>{
  // At 3,600 rpm, two revolutions take 1/30 s. Disable random variation
  // so the loop boundary must sound like an ordinary pair of cycles.
  t.mock.method(Math,'random',()=>.5)
  const sound=new MotorAudio()
  sound.ctx=buffers
  const span=2*buffers.sampleRate/30
  for(const id of ['s13','sti','raptor','gt3rs','countach','aventador','laferrari','f1']){
    const wave=sound.trafficExhaust(id).getChannelData(0)
    for(let i=0;i<span;i++)assert.ok(Math.abs(wave[i]-wave[i+span])<1e-6,id+' sample '+i)
  }
})

test('traffic engines, landing materials and breakage effects have bounded, distinct waveforms',()=>{
  const sound=new MotorAudio()
  sound.ctx=buffers
  sound.v6=buffers.createBuffer(2,48000,24000)
  sound.v6.getChannelData(0).fill(.4)
  for(const spec of fleet){
    const loop=sound.trafficExhaust(spec.id)
    assert.equal(loop.duration,2)
    assert.ok(loop.getChannelData(0).some(x=>x>.01))
    assert.ok(loop.getChannelData(0).every(Number.isFinite))
    assert.notEqual(loop,sound.v6)
  }
  const durations=new Set()
  const materials=['lamp','signal','tree','rail','vending','planter','pylon','bin','barrel','crate','hurdle',
    'sack','sign','meter','crossing','bollard','pane','bench','splinter','glass','latch']
  for(const kind of materials){
    const b=landingBuffer(buffers,kind),s=b.getChannelData(0)
    durations.add(s.length)
    assert.ok(s.some(x=>x>.1))
    assert.ok(s.every(x=>Number.isFinite(x)&&Math.abs(x)<=1))
    assert.ok(Math.abs(s.at(-1))<.001)
  }
  assert.ok(durations.size>=16)
})

test('rush hour holds five nearby voices, reuses the exhaust, releases old loops and respects muted impacts',()=>{
  let started=0,stopped=0,baked=0,hits=0
  const param=()=>({setTargetAtTime(value){assert.ok(Number.isFinite(value))}})
  const node=()=>({connect(other){return other},disconnect(){},gain:param(),frequency:param(),Q:param(),pan:param()})
  const ctx={currentTime:0,...buffers,createGain:node,createStereoPanner:node,createBiquadFilter:node,
    createBufferSource:()=>({...node(),playbackRate:param(),start(){started++},stop(){stopped++;this.onended()}})}
  const sound={driving:true,ctx,noise:{duration:2},levels:{engine:1,tires:1,impacts:1},
    channels:{engine:node(),tires:node()},trafficExhaust(){baked++;return {duration:2}},impacts:{play(){hits++}}}
  const props={debris:{}}
  const city=cityAudio(sound,props)
  const player={x:0,z:0,groundY:0,vx:0,vz:0,yaw:0,wetness:0,spec:fleet[2]}
  const traffic={cars:Array.from({length:1200},(_,i)=>({index:i,x:i+4,z:7,groundY:0,lift:0,
    speed:17,vx:0,vz:17,spec:fleet[0]}))}
  city.update(player,traffic,false,0)
  assert.equal(started,10)
  ctx.currentTime+=.04
  city.update(player,traffic,true,0)
  assert.equal(started,10)
  assert.equal(baked,1)
  props.debris.onLand('lamp',3,0,6,9)
  assert.equal(hits,1)
  sound.levels.impacts=0
  ctx.currentTime+=.1
  props.debris.onLand('lamp',3,0,6,9)
  props.debris.onStrike('crate',3,0,6,23,true)
  assert.equal(hits,1)
  sound.levels.impacts=1
  props.debris.onStrike('crate',3,0,6,23,true)
  props.debris.onLand('lamp',3,0,6,12)
  assert.equal(hits,4)
  player.x=600
  city.update(player,traffic,true,0)
  assert.equal(started,20)
  assert.equal(stopped,10)
  city.update(player,{cars:[]},false,0)
  assert.equal(started,stopped)
  city.dispose()
  assert.equal(props.debris.onLand,undefined)
  assert.equal(props.debris.onStrike,undefined)
})

test('dispatch mixes two cruisers and the helicopter, and cancels delayed street cues on pause',async t=>{
  const requests=[],loops=[],samples=[],ends=[]
  t.mock.method(globalThis,'fetch',async url=>{
    requests.push(url)
    return {ok:true,arrayBuffer:async()=>url}
  })
  const node=()=>({connect(o){return o},disconnect(){},gain:{},frequency:{},pan:{},Q:{}})
  const ctx={...buffers,currentTime:10,decodeAudioData:async value=>value,
    createGain:node,createBiquadFilter:node,createStereoPanner:node,
    createBufferSource:()=>({...node(),playbackRate:{},
      start(time){samples.push({time,key:this.buffer})},
      stop(time){ends.push(time);this.onended()}})}
  const sound={ctx,channels:{engine:node(),impacts:node()},levels:{engine:1,impacts:1}}
  function loop(){
    const voice={mix(t,pitch,hz,pan,volume){Object.assign(this,{pitch,hz,pan,volume})},close(){this.closed=true}}
    loops.push(voice)
    return voice
  }
  const audio=dispatchAudio(sound,null,loop,relativeSound)
  const ear={x:0,z:0,yaw:0,groundY:0}
  const incidents={full:false,cues:[],serial:0,units:[{}, {x:6,z:1,siren:1},{x:-9,z:2,siren:1}]}
  const traffic={time:4,incidents}
  const update=()=>audio.update(ctx.currentTime,ear,false,traffic,{x:0,z:0,y:23,siren:.9})
  update()
  assert.equal(loops.length,3)
  assert.ok(loops.every(v=>v.volume>0))
  assert.ok(loops[0].pan>0&&loops[1].pan<0)
  assert.deepEqual(requests,[])
  incidents.full=true
  update()
  await new Promise(resolve=>setImmediate(resolve))
  assert.equal(new Set(requests).size,10)
  const cue=(kind,voice)=>incidents.cues.push({id:++incidents.serial,kind,time:4,x:34.3,y:0,z:0,power:.9,voice})
  cue('shot')
  cue('scream')
  update()
  update()
  assert.equal(samples.length,3)
  assert.equal(samples[0].time,10.1)
  assert.ok(samples[1].time>10.2&&samples[1].key===samples[0].key)
  assert.ok(samples[2].key.endsWith('panic.mp3'))
  audio.quiet()
  assert.deepEqual(ends,[10,10,10])
  assert.ok(loops.every(v=>v.closed))
  sound.levels.impacts=sound.levels.engine=0
  cue('hurt')
  update()
  sound.levels.impacts=1
  update()
  assert.equal(samples.length,3)
  assert.equal(loops.length,3)
  for(let i=0;i<3;i++)cue('scream','business-woman')
  cue('scream','man-with-afro')
  cue('hurt','woman-in-casual-clothes')
  cue('hurt','woman-in-casual-clothes')
  cue('blast')
  update()
  assert.equal(new Set(samples.slice(3,6).map(s=>s.key)).size,3)
  assert.notEqual(samples[2].key,samples[6].key)
  assert.notEqual(samples[7].key,samples[8].key)
  assert.equal(samples[9].key.duration,2.82)
  assert.ok(samples[10].time>samples[9].time)
  audio.quiet()
  sound.impacts={body:{duration:.46},panels:{car:{duration:.52}}}
  cue('collision')
  update()
  update()
  assert.deepEqual(samples.slice(11).map(s=>s.key),[sound.impacts.body,sound.impacts.panels.car])
  assert.ok(samples[12].time>samples[11].time)
  audio.dispose()
})

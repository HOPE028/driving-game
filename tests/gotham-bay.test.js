import test from 'node:test'
import assert from 'node:assert/strict'
import {Group} from '../vendor/three.core.min.js'
import {Batch} from '../scenery.js'
import {gotham} from '../gotham-layout.js'
import {CityProps} from '../city-props.js'
import {CityTour} from '../city-tour.js'
import {roadworks} from '../gotham-pylons.js'
import {CARS} from '../cars.js'
import {Vehicle} from '../physics.js'
import {TimeTrial,stepSize} from '../session.js'
import {CrashRecovery} from '../crash-recovery.js'
import {ImpactAudio} from '../impact-audio.js'

const spec=CARS.find(c=>c.id==='batmobile'),{bay}=gotham
const pos=(q,d)=>({x:q.x+d*q.nx,z:q.z+d*q.nz,yaw:Math.atan2(-q.nz,q.nx)})
function drive(spawn,props,model=spec){
  const tour=new CityTour([model],props,{traffic:'empty',layout:gotham,spawn})
  return new TimeTrial(new Vehicle(model),{...gotham,spawn,tour})
}

test('waterfront lanes, ramp seams and both decks at flyovers have independent solid boundaries',()=>{
  for(const deck of bay.roads){
    const offsets=deck.width===4?[0]:[-6,-2,2,6]
    if(deck===bay.artery)offsets.push(-10,10)
    for(const d of offsets){
      let level=deck.level,y=Math.abs(d)>6?deck.sample(158).y:deck.line[0].y
      for(let s=0;s<deck.length-4;s+=2){
        if(Math.abs(d)>6&&Math.min(s,deck.length-s)<160)continue
        const q=deck.sample(s),car={...pos(q,d),spec,groundY:q.y}
        const road=gotham.locate(car.x,car.z,level)
        level=road.index
        assert.equal(road.surface,'asphalt',deck.name+' at '+s)
        assert.ok(Math.abs(road.baseY-q.y)<.16,deck.name+' height at '+s+' on lane '+d)
        assert.ok(Math.abs(road.baseY-y)<.22,deck.name+' step at '+s)
        y=road.baseY
        assert.equal(gotham.wallContact(car),null,deck.name+' rail at '+s+' on lane '+d)
      }
    }
  }
  for(const span of bay.bridges){
    const end=span.sample(span.length-1)
    assert.ok(gotham.wallContact({...pos(end,3),groundY:end.y,spec}))
  }
})

test('recovery stays on the original flyover even when another road passes directly underneath',()=>{
  const ramp=bay.ramps.find(r=>r.name==='The Knot')
  const center=ramp.line.reduce((a,b)=>Math.abs(a.z-325)<Math.abs(b.z-325)?a:b)
  for(const [deck,s,u] of [[ramp,center.s,0],[bay.artery,bay.artery.crossLength+6017,-2]]){
    const trial=drive(pos(deck.sample(s-11),u))
    const {car}=trial
    const saved=new CrashRecovery(trial)
    for(let i=-11;i<=10;i++){
      const q=deck.sample(s+i)
      Object.assign(car,pos(q,u),{groundY:q.y})
      trial.road=trial.track.locate(car.x,car.z,deck.level)
      saved.capture(trial)
    }
    assert.equal(saved.recover(trial),true)
    assert.equal(trial.road.index,deck.level)
    assert.ok(Math.abs(car.groundY-deck.sample(s).y)<.25)
  }
})

test('the two quay curbs let the car fall into water and end even a damage-free run',()=>{
  for(const [lo,hi] of bay.beaches){
    const mid=bay.artery.sample((lo+hi)/2)
    const trial=drive({...pos(mid,11),yaw:Math.atan2(-mid.nx,-mid.nz)})
    const {car}=trial
    const recovery=new CrashRecovery(trial),events=[]
    trial.setDamageEnabled(false)
    trial.onContact=(x,z,v,kind)=>events.push(kind)
    car.vx=mid.nx*14;car.vz=mid.nz*14;car.forwardSpeed=car.speed=14
    car.rocketBurn=3
    for(let i=0;i<360;i++)trial.step({throttle:1})
    assert.ok(trial.water?.ended)
    assert.equal(car.rocketBurn,0)
    assert.equal(car.speed,0)
    assert.ok(trial.road.baseY< -7.4)
    assert.deepEqual(events,['water'])
    assert.equal(recovery.recover(trial),false)
    trial.reset()
    assert.equal(trial.water,null)
    assert.equal(trial.distance,0)
  }
})

test('Gotham forgives repeated light hits without losing serious crash damage',()=>{
  for(const detailed of [true,false]){
    const trial=drive(gotham.spawn,null,CARS.find(c=>c.id==='sti'))
    trial.setCrashSimulator(detailed)
    for(let j=0;j<30;j++)trial.impact(.8,-1.9,3.8,'concrete',2,{wall:true,nz:-1,nx:0})
    assert.equal(trial.car.damage,0)
    trial.impact(0,-2.1,30,'concrete',2,{wall:true,nz:-1,nx:0})
    assert.ok(trial.car.damage>.2&&trial.car.damage<.45)
    for(let j=0;j<5;j++)trial.impact(0,-2.1,30,'concrete',2,{wall:true,nz:-1,nx:0})
    assert.equal(trial.car.damage,1)
  }
})

test('Batmobile armor divides wear by ten without adding weight or softening the collision',()=>{
  for(const detailed of [true,false]){
    assert.equal(spec.massKg,2100)
    const plain={...spec,damageResistance:0}
    const regular=drive(gotham.spawn,null,plain),bat=drive(gotham.spawn)
    const impulses=[]
    for(const trial of [regular,bat]){
      trial.setCrashSimulator(detailed)
      trial.hit=(x,z,speed,energy)=>impulses.push([speed,energy])
      trial.impact(0,-2.1,30,'concrete',2,{wall:true,nz:-1,nx:0})
    }
    assert.deepEqual(impulses[0],impulses[1])
    assert.ok(Math.abs(bat.car.damage-regular.car.damage*.1)<1e-6)
    function endurance(trial){
      let hits=1
      while(trial.car.damage<1&&hits<60){
        trial.impact(0,-2.1,30,'concrete',2,{wall:true,nz:-1,nx:0})
        hits++
      }
      assert.equal(trial.car.damage,1)
      return hits
    }
    const limit=endurance(regular)
    const hits=endurance(bat)
    assert.ok(hits>10*(limit-1)&&hits<=limit*10)
    bat.reset()
    assert.equal(bat.car.damage,0)
  }
})

test('a fast pass down a pylon row knocks each over once with independent hollow notes and no car damage',()=>{
  const props=new CityProps(),pylons=new Batch('Test cones')
  const frame=(x,z)=>({at:(u,y,d)=>[x+u,y,z-d],box(){}})
  roadworks({solids:props,pylons,frame},bay)
  const posts=props.parts.slice(1)
  props.tag()
  const mesh=pylons.finish(new Group())
  props.bind({pylons:mesh})
  const vertices=mesh.geometry.attributes.position,initial=vertices.array.slice()
  const trial=drive({x:-445,z:1112.65,yaw:-Math.PI/2},props)
  const notes=[],audio=new ImpactAudio({currentTime:0,sampleRate:16000,createBuffer(_,n){
    const data=new Float32Array(n)
    return {getChannelData:()=>data}
  }})
  audio.play=(sound,gain,rate,pan)=>notes.push({sound,gain,rate,pan})
  trial.onContact=(x,z,speed,kind)=>audio.hit(speed,x,z,kind)
  const {car}=trial
  car.vx=car.forwardSpeed=car.speed=79
  car.gear=4
  car.rocketBurn=5
  trial.setCrashSimulator(true)
  for(let j=0;j<145;j++)trial.step({throttle:1})
  assert.ok(notes.length>=10)
  assert.equal(notes.length,posts.filter(p=>p.fallen).length)
  assert.ok(notes.every(n=>n.sound===audio.pylon&&n.gain>1&&Math.abs(n.pan)<=1))
  assert.ok(audio.pylon.getChannelData(0).some(x=>Math.abs(x)>.6))
  assert.equal(car.damage,0)
  assert.ok(car.speed>73)
  const elevated=posts.find(p=>p.baseY>20)
  props.strike({object:elevated,nx:0,nz:1},car,30)
  for(let i=0;i<400;i++)props.step(stepSize)
  assert.equal(props.moving.size,0)
  assert.ok(vertices.array.every(Number.isFinite))
  for(const p of posts.filter(p=>p.fallen)){
    assert.ok(p.angle>1.5)
    for(const {first,count} of p.pieces)for(let i=first;i<first+count;i++){
      assert.ok(vertices.getY(i)>p.baseY-.06&&vertices.getY(i)<p.baseY+.6)
    }
  }
  trial.reset()
  assert.deepEqual(vertices.array,initial)
  assert.ok(posts.every(p=>!p.fallen))
})

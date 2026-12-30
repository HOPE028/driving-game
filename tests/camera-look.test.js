import test from 'node:test'
import assert from 'node:assert/strict'
import {registerHooks} from 'node:module'
import {Object3D,PerspectiveCamera,Vector3} from '../vendor/three.core.min.js'
import {CARS} from '../cars.js'
import {Vehicle} from '../physics.js'
import {layoutFor} from '../layout.js'
import {RideMotion} from '../motion.js'
import {chaseArm,drivingCamera,lookPitchLimit,rearCamera} from '../cameras.js'

const track=layoutFor('tsukuba')
const close=(a,b)=>assert.ok(Math.abs(a-b)<1e-6,a+' ≠ '+b)

test('both rear chase views frame the nose and the road behind every car',()=>{
  const camera=new PerspectiveCamera(60,16/9)
  const p=track.sample(1001),ride=new RideMotion()
  const behind={yaw:Math.PI,pitch:0}
  for(const spec of CARS){
    const car=new Vehicle(spec)
    car.reset(p.x,p.z,p.yaw)
    car.suspension.sample(track,car)
    const s=Math.sin(car.yaw),c=Math.cos(car.yaw)
    // The forward arm can lag during a slide. Looking back follows the car.
    ride.followYaw=car.yaw-.6
    ride.turn=.5
    for(const speed of [0,1]){
      ride.speedBlend=speed
      let height=0
      for(const angle of ['chase','high']){
        drivingCamera(camera,angle,car,ride,null,behind,track)
        camera.updateProjectionMatrix()
        camera.updateMatrixWorld()
        close(camera.position.x,car.x-s*chaseArm(speed))
        close(camera.position.z,car.z-c*chaseArm(speed))
        assert.ok(camera.position.y>height)
        height=camera.position.y
        for(const x of [-spec.width/2,spec.width/2]){
          const front=-spec.length/2
          const nose=new Vector3(car.x+c*x+s*front,.25,car.z-s*x+c*front).project(camera)
          assert.ok(Math.max(Math.abs(nose.x),Math.abs(nose.y),Math.abs(nose.z))<1,spec.id+' '+angle)
        }
        const road=new Vector3(car.x+s*30,0,car.z+c*30).project(camera)
        close(road.x,0)
        assert.ok(Math.abs(road.y)<1 && road.z<1)
      }
    }
  }
})

test('direct rear view looks back along the slope and keeps a wide lens',()=>{
  const hill=layoutFor('eifel')
  const p=hill.centerline.find(p=>p.grade>.08)
  const car=new Vehicle(CARS[0])
  car.reset(p.x,p.z,p.yaw)
  car.suspension.sample(hill,car)
  const camera=new PerspectiveCamera(60,16/9)
  rearCamera(camera,car)
  const direction=camera.getWorldDirection(new Vector3())
  assert.ok(direction.y<-.17)
  assert.ok(direction.x*Math.sin(p.yaw)+direction.z*Math.cos(p.yaw)>.96)
  assert.ok(camera.position.y>p.baseY+1)
  close(camera.fov,78/camera.aspect**.44)
})

test('Rear and the mirrors follow a stationary rollover and clear it on reset',async t=>{
  const hook=registerHooks({resolve(id,ctx,next){
    if(id!=='three')return next(id,ctx)
    return {url:new URL('../vendor/three.module.min.js',import.meta.url).href,shortCircuit:true}
  }})
  t.after(()=>hook.deregister())
  const {placeOnRoad,placeCrash}=await import('../vehicle-view.js')
  const {CameraControls}=await import('../camera-controls.js')
  const {rearView}=await import('../optics.js')
  const mirror=rearView(),root=new Object3D(),camera=new PerspectiveCamera(60,16/9)
  t.after(()=>mirror.target.dispose())
  const spec=CARS.find(s=>s.id==='f1'),car=new Vehicle(spec)
  const world={track,scene:{userData:{}},camera},view={root}
  const control={camera:camera.clone(),behind:true}
  let draws=0
  function check(lens,pitch){
    const local=lens.getWorldDirection(new Vector3()).applyQuaternion(root.quaternion.clone().invert())
    close(local.y,-Math.sin(pitch))
    close(local.z,Math.cos(pitch))
    assert.ok(lens.position.y>lens.near)
  }
  const renderer={getRenderTarget(){},setRenderTarget(){},render(scene,lens){draws++;check(lens,.036)}}
  function show(pitch,roll,lift){
    Object.assign(car.suspension,{crashPitch:pitch,crashRoll:roll,clearance:lift})
    placeOnRoad(root,car,car.suspension.frame,.003)
    placeCrash(root,spec,car.suspension)
    CameraControls.prototype.render.call(control,{world,view,angle:'hood',pose:{car},render(lens){check(lens,.105)}})
    mirror.update(renderer,world,view,car,.2,true)
    assert.ok(root.visible)
  }
  show(0,0,0)
  show(0,0,2)
  show(.4,0,2)
  show(.4,1.2,2)
  show(0,Math.PI,spec.height-2*spec.cgHeight)
  show(0,Math.PI,spec.height-2*spec.cgHeight)
  assert.equal(draws,5)
  car.reset()
  show(0,0,0)
  assert.equal(draws,6)
})

test('rotated arms clear the nearby wall independently of the forward arm',()=>{
  const car=new Vehicle(CARS[0]),ride=new RideMotion()
  const p=track.sample(1001),side=p.right-2.5
  car.reset(p.x+p.nx*side,p.z+p.nz*side,p.yaw-Math.PI/2)
  car.suspension.sample(track,car)
  ride.followYaw=car.yaw
  ride.speedBlend=1
  const camera=new PerspectiveCamera(60,16/9)
  const before=JSON.stringify({ride,car})
  for(const angle of ['chase','high'])for(const pitch of [-lookPitchLimit,0,lookPitchLimit]){
    for(let i=0;i<32;i++){
      const yaw=i*Math.PI/16
      drivingCamera(camera,angle,car,ride,null,{yaw,pitch},track)
      const {x,y,z}=camera.position
      const end=track.locate(x,z)
      assert.ok(end.lateral<end.barrier-.35)
      assert.ok(y>.35&&y<4.8)
    }
  }
  assert.equal(JSON.stringify({ride,car}),before)
})

test('the last fraction of a look returns to the live chase lag, pan and wall offset',()=>{
  const car=new Vehicle(CARS[0]),ride=new RideMotion()
  const forward=new PerspectiveCamera(60,16/9),returning=forward.clone()
  const p=track.sample(1001)
  car.reset(p.x,p.z,p.yaw)
  car.suspension.sample(track,car)
  ride.followYaw=car.yaw-.27
  ride.turn=.45
  ride.insetX=.52
  ride.insetZ=-.14
  ride.speedBlend=.8
  for(const angle of ['chase','high']){
    drivingCamera(forward,angle,car,ride)
    for(const yaw of [-.0001,0,.0001]){
      drivingCamera(returning,angle,car,ride,null,{yaw,pitch:.0001},track)
      assert.ok(returning.position.distanceTo(forward.position)<.002)
      assert.ok(returning.quaternion.angleTo(forward.quaternion)<.001)
    }
  }
})

test('Gotham skips the spare rear render on Max but still refreshes real mirrors and standard paint',async t=>{
  const hook=registerHooks({resolve(id,ctx,next){
    if(id!=='three')return next(id,ctx)
    return {url:new URL('../vendor/three.module.min.js',import.meta.url).href,shortCircuit:true}
  }})
  t.after(()=>hook.deregister())
  const {rearView}=await import('../optics.js')
  const rear=rearView(),camera=new PerspectiveCamera(60,16/9,.1,3200)
  t.after(()=>rear.target.dispose())
  const car=new Vehicle(CARS[0]),view={root:new Object3D()}
  const streetLight={probe:{}}
  const world={camera,track:{id:'gotham',tour:{},streets:{streetLight}},scene:{userData:{}}}
  const draws=[]
  const renderer={getRenderTarget(){},setRenderTarget(){},render(scene,lens){
    draws.push([lens.far,!!lens.userData.finishOnly])
  }}
  rear.update(renderer,world,view,car,1,false)
  assert.equal(draws.length,0)
  rear.update(renderer,world,view,car,0,true)
  rear.update(renderer,world,view,car,0,false)
  rear.update(renderer,world,view,car,0,true)
  assert.deepEqual(draws,[[3200,false],[3200,false]])
  view.exteriorMirror=true
  rear.update(renderer,world,view,car,1,false)
  assert.deepEqual(draws.at(-1),[380,false])
  view.exteriorMirror=false
  streetLight.probe=null
  rear.update(renderer,world,view,car,1,false)
  assert.deepEqual(draws.at(-1),[220,true])
  assert.equal(draws.length,4)
})

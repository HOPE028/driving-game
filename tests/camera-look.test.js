import test from 'node:test'
import assert from 'node:assert/strict'
import {PerspectiveCamera,Vector3} from '../vendor/three.core.min.js'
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

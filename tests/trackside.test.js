import test from 'node:test'
import assert from 'node:assert/strict'
import {PerspectiveCamera,Vector3} from '../vendor/three.module.min.js'
import {layoutFor} from '../layout.js'
import {tracks,driftCourse} from '../tracks.js'
import {tracksideCamera} from '../trackside.js'

function record(track,time,metres){
  const frames=[]
  for(let i=0;i<=Math.ceil(time*10);i++){
    const {x,z,yaw}=track.sample(metres(Math.min(i/10,time)))
    frames.push(Math.round(x*100),Math.round(z*100),Math.round(yaw*1000))
  }
  return tracksideCamera(track,frames,time)
}

test('trackside cuts hold through stops and repeat after seeking to a partial final frame',()=>{
  const track=layoutFor('monza'),duration=10.025
  const metres=t=>Math.max(0,t-5)*80
  const shot=record(track,duration,metres),camera=new PerspectiveCamera()
  function at(t){
    shot(camera,track.sample(metres(t)),t)
    return [...camera.position,...camera.quaternion,camera.fov]
  }
  const grid=at(0),finish=at(duration)
  assert.deepEqual(at(4.9),grid)
  assert.notDeepEqual(grid.slice(0,3),finish.slice(0,3))
  assert.deepEqual(at(10).slice(0,3),finish.slice(0,3))
  assert.deepEqual(at(duration),finish)
})

test('at speed the drone holds its bearing, follows the car and repeats after a seek',()=>{
  const track=layoutFor('monza'),camera=new PerspectiveCamera()
  const metres=t=>t*65,shot=record(track,36,metres)
  function at(t){
    const pose=track.sample(metres(t))
    const current=shot(camera,pose,t)
    return {current,offset:[camera.position.x-pose.x,camera.position.z-pose.z],view:[...camera.position,...camera.quaternion,camera.fov]}
  }
  const first=at(0)
  assert.equal(first.current.kind,'fixed')
  assert.equal(at(5).current,first.current)
  const a=at(12.1),b=at(19.9)
  assert.equal(a.current.kind,'drone')
  assert.equal(a.current,b.current)
  for(const i of [0,1])assert.ok(Math.abs(a.offset[i]-b.offset[i])<1e-8)
  assert.notDeepEqual(a.view,b.view)
  assert.notEqual(at(21).current.kind,'drone')
  assert.deepEqual(at(12.1),a)
})

test('flights wait until the whole shot clears the Monaco hotel and Monza overpass',()=>{
  for(const [id,cover] of [['monaco',1790],['monza',3240]]){
    const track=layoutFor(id),camera=new PerspectiveCamera()
    // Only the opening of the planned flight passes under cover.
    const metres=t=>cover+(t-12.2)*30
    const shot=record(track,40,metres)
    const at=t=>shot(camera,track.sample(metres(t)),t)
    assert.notEqual(at(12.2).kind,'drone')
    assert.equal(at(19),at(12.2))
    assert.equal(at(23).kind,'drone')
  }
})

test('parking during a planned flight holds a ground view through the stop',()=>{
  const track=layoutFor('tsukuba'),camera=new PerspectiveCamera()
  const metres=t=>24*Math.min(16,t)
  const shot=record(track,60,metres)
  const pose=track.sample(metres(16))
  const stopped=shot(camera,pose,16)
  assert.notEqual(stopped.kind,'drone')
  const eye=camera.position.clone()
  assert.equal(shot(camera,pose,60),stopped)
  assert.ok(camera.position.equals(eye))
})

for(const {id} of [...tracks,driftCourse]){
  test('long trackside pans and occasional drone shots keep the car in frame on '+id,()=>{
    const track=layoutFor(id),duration=track.length/24
    assert.equal(track.id,id)
    const shot=record(track,duration,t=>24*t),camera=new PerspectiveCamera()
    const eye=camera.position,previousEye=new Vector3()
    let previous,cut=0,carIndex=0,flights=0,fixed=0
    for(let i=0;i<=duration*10;i++){
      const t=i/10,pose=track.sample(24*t)
      const current=shot(camera,pose,t)
      const drone=current.kind==='drone'
      if(current!==previous){
        if(previous)assert.ok(t-cut>=5)
        if(drone){
          assert.ok(current.end-current.start>=6)
          assert.ok(previous&&previous.kind!=='drone')
          flights++
        }
        if(current.kind==='fixed')fixed++
        cut=t
        previous=current
      }else if(current.kind==='fixed')assert.ok(previousEye.equals(eye))
      previousEye.copy(eye)
      for(const aspect of [16/9,9/16]){
        camera.aspect=aspect
        assert.equal(shot(camera,pose,t),current)
        camera.updateProjectionMatrix()
        camera.updateMatrixWorld()
        // Project the footprint and roof of a 5 m x 2.1 m car.
        const xs=[]
        for(const x of [-1.05,1.05])for(const y of [0,1.4])for(const z of [-2.5,2.5]){
          const height=(pose.baseY??0)+y-z*(pose.grade??0)
          const point=new Vector3(pose.x+x*pose.nx-z*pose.nz,height,pose.z+x*pose.nz+z*pose.nx).project(camera)
          assert.ok(Math.abs(point.x)<1&&Math.abs(point.y)<1&&Math.abs(point.z)<1)
          xs.push(point.x)
        }
        const fraction=(Math.max(...xs)-Math.min(...xs))/2
        if(drone)assert.ok(fraction>.04&&fraction<.3)
        else assert.ok(fraction>.16&&(aspect<1||fraction<.42))
      }
      if(drone){
        const height=eye.y-(pose.baseY??0)
        assert.ok(height>24&&height<33)
        assert.ok(Math.hypot(eye.x-pose.x,eye.z-pose.z)<=14.01)
        continue
      }
      const road=track.locate(eye.x,eye.z)
      assert.ok(Math.abs(road.lateral)<road.barrier-1)
      assert.ok(Math.abs(eye.y-(road.baseY??0)-3.8)<.65)
      // At a hairpin the line of sight can cross a barrier between
      // the car and the camera, even when both are inside the fences.
      carIndex=track.locate(pose.x,pose.z,carIndex).index
      let hint=carIndex
      for(let u=.2;u<1;u+=.2){
        const r=track.locate(pose.x+u*(eye.x-pose.x),pose.z+u*(eye.z-pose.z),hint)
        assert.ok(Math.abs(r.lateral)<r.barrier)
        if(pose.baseY!==undefined)assert.ok((1-u)*(pose.baseY+.65)+u*eye.y>r.baseY)
        hint=r.index
      }
    }
    assert.ok(cut>duration/2&&duration-cut>=4.5)
    assert.ok(flights>0&&fixed>flights)
  })
}

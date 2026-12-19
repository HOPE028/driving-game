import test from 'node:test'
import assert from 'node:assert/strict'
import {PerspectiveCamera,Vector3} from '../vendor/three.module.min.js'
import {layoutFor} from '../layout.js'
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

for(const id of ['tsukuba','monza','bahrain','eifel','monaco','mesa']){
  test('trackside pans keep the car in frame inside the barriers on '+id,()=>{
    const track=layoutFor(id),duration=track.length/24
    assert.equal(track.id,id)
    const shot=record(track,duration,t=>24*t),camera=new PerspectiveCamera()
    let previous,cut=0,carIndex=0
    for(let i=0;i<=duration*10;i++){
      const t=i/10,pose=track.sample(24*t)
      for(const aspect of [16/9,9/16]){
        camera.aspect=aspect
        shot(camera,pose,t)
        camera.updateProjectionMatrix()
        camera.updateMatrixWorld()
        if(!previous||!camera.position.equals(previous)){
          if(previous)assert.ok(t-cut>1.7)
          cut=t
          previous=camera.position.clone()
          const r=track.locate(previous.x,previous.z)
          assert.ok(Math.abs(r.lateral)<r.barrier-1)
          assert.ok(Math.abs(previous.y-(r.baseY??0)-3.8)<.65)
        }
        // Project the footprint and roof of a 5 m x 2.1 m car.
        const xs=[]
        for(const x of [-1.05,1.05])for(const y of [0,1.4])for(const z of [-2.5,2.5]){
          const height=(pose.baseY??0)+y-z*(pose.grade??0)
          const point=new Vector3(pose.x+x*pose.nx-z*pose.nz,height,pose.z+x*pose.nz+z*pose.nx).project(camera)
          assert.ok(Math.abs(point.x)<1&&Math.abs(point.y)<1&&Math.abs(point.z)<1)
          xs.push(point.x)
        }
        const fraction=(Math.max(...xs)-Math.min(...xs))/2
        assert.ok(fraction>.16&&(aspect<1||fraction<.42))
      }
      // At a hairpin the line of sight can cross a barrier between
      // the car and the camera, even when both are inside the fences.
      carIndex=track.locate(pose.x,pose.z,carIndex).index
      let hint=carIndex
      for(let u=.2;u<1;u+=.2){
        const r=track.locate(pose.x+u*(previous.x-pose.x),pose.z+u*(previous.z-pose.z),hint)
        assert.ok(Math.abs(r.lateral)<r.barrier)
        if(pose.baseY!==undefined)assert.ok((1-u)*(pose.baseY+.65)+u*previous.y>r.baseY)
        hint=r.index
      }
    }
    assert.ok(cut>duration/2)
  })
}

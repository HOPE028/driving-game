import {rearView,sunShadow} from './optics.js'
import * as T from 'three'
import {environment,contactShadow,placeOnRoad} from './vehicle-view.js'
import {createCircuit} from './circuit.js'
import {atmosphere,tireEffects} from './effects.js'
import {TimeTrial,stepSize,lapTime} from './session.js'
import {Vehicle} from './physics.js'
import {Suspension} from './suspension.js'
import {RideMotion} from './motion.js'
import {Afterfire} from './afterfire.js'

export function createWorld(renderer,trackId='tsukuba'){
  const scene=new T.Scene()
  scene.environment=environment(renderer,false)
  const camera=new T.PerspectiveCamera(57,innerWidth/innerHeight,.12,1150)
  const track=createCircuit(scene,trackId),weather=atmosphere(scene,trackId),tires=tireEffects(scene)
  const rear=rearView(),sun=sunShadow()
  scene.add(sun.mesh)
  return {renderer,scene,camera,track,weather,tires,rear,sun}
}

// Cluster exterior vertices once in car space. Playback and distant cars
// never resubmit interior trim, small fasteners or high-detail wheel meshes.
export function silhouette(view){
  const cells=new Map(),positions=[],weights=[],indices=[]
  const pos=new T.Vector3(),matrix=new T.Matrix4()
  view.root.updateMatrixWorld(true)
  const inverse=view.root.matrixWorld.clone().invert()
  view.root.traverse(m=>{
    if(!m.isMesh||!(m.name.startsWith('Body_')||m.name.includes('Wheel')||m.parent.name.includes('Wheel')||m.material.name==='Glass'))return
    const g=m.geometry,a=g.attributes.position
    matrix.multiplyMatrices(inverse,m.matrixWorld)
    const remap=new Uint32Array(a.count)
    for(let i=0;i<a.count;i++){
      pos.fromBufferAttribute(a,i).applyMatrix4(matrix)
      const key=Math.round(pos.x*13)+128*(Math.round(pos.y*13)+128*Math.round(pos.z*13))
      let j=cells.get(key)
      if(j===undefined){
        j=weights.length
        cells.set(key,j);weights.push(0);positions.push(0,0,0)
      }
      remap[i]=j;weights[j]++
      positions[j*3]+=pos.x;positions[j*3+1]+=pos.y;positions[j*3+2]+=pos.z
    }
    const ix=g.index?.array
    for(let i=0;i<(ix?.length??a.count);i+=3){
      const x=remap[ix?ix[i]:i],y=remap[ix?ix[i+1]:i+1],z=remap[ix?ix[i+2]:i+2]
      if(x!==y&&x!==z&&y!==z)indices.push(x,y,z)
    }
  })
  for(let i=0;i<positions.length;i++)positions[i]/=weights[Math.floor(i/3)]
  const shell=new T.BufferGeometry()
  shell.setAttribute('position',new T.Float32BufferAttribute(positions,3))
  shell.setIndex(indices)
  shell.computeVertexNormals()
  return shell
}
function ghostCar(view){
  const group=new T.Group()
  const material=new T.MeshLambertMaterial({color:0x7edcf9,emissive:0x235274,transparent:true,depthWrite:false,opacity:.4})
  const solid=new T.MeshBasicMaterial({colorWrite:false})
  const shell=silhouette(view)
  const depth=new T.Mesh(shell,solid),visible=new T.Mesh(shell,material)
  depth.renderOrder=9;visible.renderOrder=10
  group.add(depth,visible)
  group.visible=false
  return {group,material}
}
const clamp=T.MathUtils.clamp
// A lower, wider view brings the near asphalt and passing barriers into
// frame. Move the chase camera in slightly so the car keeps its scale.
// Smooth changes in speed independently of the suspension and contact jolts.
const chaseDistance=flow=>6.33-1.04*flow
export class Driving {
  constructor(world,view,spec,sound,notify){
    this.world=world;this.view=view;this.sound=sound;this.notify=notify
    this.car=new Vehicle(spec,view.wheelCenters)
    this.fire=new Afterfire()
    if(spec.exhausts?.length)this.car.onDownshift=rpm=>this.fire.downshift(this.car,rpm)
    this.trial=new TimeTrial(this.car,world.track,(x,z,speed,amount)=>{
      sound.impact(speed)
      view.dent(x,z,amount)
      this.ride.impact(amount)
    },(seconds,best,invalid,rank)=>{
      const title=best?'New best':rank?'Rank '+rank:'Lap'
      notify(invalid?'Wrong way · Lap skipped':title+'  '+lapTime(seconds),3)
    })
    this.ghost=ghostCar(view)
    this.ghost.ride=new Suspension(spec,view.wheelCenters)
    this.replay={}
    this.shadow=contactShadow()
  }
  changeTrack(id){
    const world=this.world
    if(world.track.id===id)return
    // Retain the current car, mirrors, camera, tire effects and renderer.
    // Only the active circuit owns scenery and reflection resources.
    world.track.dispose()
    world.weather.dispose()
    world.renderer.renderLists.dispose()
    world.track=createCircuit(world.scene,id)
    world.weather=atmosphere(world.scene,id)
    this.trial.setTrack(world.track)
  }
  dispose(){
    this.view.dispose()
    this.shadow.removeFromParent()
    this.shadow.material.map.dispose()
    this.shadow.geometry.dispose()
    this.shadow.material.dispose()
    this.ghost.group.removeFromParent()
    this.ghost.group.children[0].geometry.dispose()
    for(const mesh of this.ghost.group.children)mesh.material.dispose()
  }
  start(options){
    const {scene,track,tires,weather}=this.world
    // The grid coordinates are shared, but the scenery behind the car changes.
    this.world.rear.invalidate()
    this.car.wetness=options.rain?1:0
    this.duel=!!options.duel
    this.trial.reset(this.duel,options.raceLaps);this.view.reset();tires.reset();this.fire.reset()
    scene.add(this.view.root,this.shadow,this.ghost.group)
    this.view.driving(true)
    this.shadow.material.opacity=options.rain?.54:.76
    this.ride=new RideMotion()
    this.accumulator=this.flow=0
    this.ghost.group.visible=false
    this.ghost.ride.reset()
    this.configure(options)
    track.setWet(options.rain);weather.set(options.rain)
    this.view.pose(this.car,this.ride)
  }
  configure(options){
    this.car.abs=options.abs;this.car.tc=options.tc
    this.car.manual=options.transmission==='manual'
    this.cockpit=options.camera==='cockpit'
    this.view.cockpit(this.cockpit)
    this.showGhost=options.ghost
  }
  step(dt,input){
    const {car,trial,world,view,ghost,replay,ride}=this
    const {weather,tires,track,camera}=world
    this.accumulator+=dt
    while(this.accumulator>=stepSize&&!trial.raceFinished){
      trial.step(input);this.accumulator-=stepSize
      tires.step(car,stepSize)
      const target=car.speed**2/(car.speed**2+24**2)
      this.flow+=(target-this.flow)*(1-Math.exp(-6*stepSize))
      ride.step(car,trial.road,track,chaseDistance(this.flow),stepSize)
    }
    view.pose(car,ride)
    if(car.wetness)track.setRearLights(car.x,car.z,car.yaw,car.braking,trial.road)
    this.shadow.pose(car,car.suspension,track)
    track.economy(world.economy)
    weather.step(dt)
    world.sun.pose(car)
    tires.update(car)
    world.rear.update(world.renderer,world,view,car,dt,this.cockpit)
    this.sound.update(car,car.surfaceGrip,this.cockpit)
    const pop=this.fire.update(dt)
    if(pop)this.sound.afterfire(pop,this.cockpit)
    view.exhaust?.update(this.fire,car,this.cockpit)
    ghost.group.visible=false
    if(this.showGhost&&trial.replay(replay)){
      const distance=Math.hypot(car.x-replay.x,car.z-replay.z)
      if(distance>3&&distance<215){
        ghost.group.visible=true
        ghost.material.opacity=.52*clamp((distance-3)/4,0,1)
        ghost.ride.follow(track,replay,dt)
        placeOnRoad(ghost.group,replay,ghost.ride.road,.012+ghost.ride.heave,ghost.ride)
      }
    }
    const r=camera.aspect=innerWidth/innerHeight
    const road=trial.road, base=road.baseY??0
    if(this.cockpit){
      camera.near=.035;camera.fov=Math.min(96,clamp(72/r**.44,58,96)+12*this.flow)
      const [ex,ey,ez]=car.spec.eye??[.354,1.157,.173]
      const x=ex+ey*ride.roll,z=ez-ey*ride.pitch
      const y=ey+ride.jolt+ride.heave-ex*ride.roll+ez*ride.pitch
      // Anchor the eye to the same sloped frame as the cockpit.
      camera.position.set(x,y-.003,z).applyQuaternion(view.root.quaternion).add(view.root.position)
      camera.rotation.set(-.107-.71*ride.pitch,ride.glance,-.55*ride.roll,'YXZ')
      camera.quaternion.premultiply(view.root.quaternion)
    }else{
      camera.near=.115
      camera.fov=Math.min(88,55+21*this.flow+Math.max(0,1.12-r)*29)
      const distance=chaseDistance(this.flow)-Math.max(0,ride.pitch)*6
      const x=Math.sin(ride.followYaw)*distance-ride.insetX
      const z=Math.cos(ride.followYaw)*distance-ride.insetZ
      const reach=Math.min(1,Math.hypot(x,z)/distance)
      const lift=1.2*(1-reach)**2,aim=(5+4*this.flow)*reach*reach/distance
      // Follow the slope, keeping a little horizon movement over crests.
      const rise=base+.58*car.suspension.heave
      const slope=(road.grade??0)*(x*road.nz-z*road.nx)
      camera.position.set(car.x+x,rise+slope+2.46-.76*this.flow+ride.jolt+.18*ride.ripple+lift,car.z+z)
      camera.lookAt(car.x-x*aim,rise+.49-slope*aim*.76,car.z-z*aim)
    }
    camera.updateProjectionMatrix()
  }
}

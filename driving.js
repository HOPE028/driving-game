import {sceneScaler} from './scene-scale.js'
import {sunShadow} from './vehicle-shadow.js'
import {rearView} from './optics.js'
import * as T from 'three'
import {environment,contactShadow,placeOnRoad,placeCrash} from './vehicle-view.js'
import {createCircuit} from './circuit.js'
import {driftRoadFrame} from './drift-layout.js'
import {atmosphere,tireEffects} from './effects.js'
import {TimeTrial,stepSize,lapTime} from './session.js'
import {Vehicle} from './physics.js'
import {CrashRecovery} from './crash-recovery.js'
import {Suspension} from './suspension.js'
import {RideMotion,RenderPose} from './motion.js'
import {chaseDistance,drivingCamera} from './cameras.js'
import {Afterfire} from './afterfire.js'
import {RivalDetail} from './rival-detail.js'
import {headlampPosition} from './headlights.js'

// Even on Performance the river crossing and permanent Gotham skyline
// reach beyond the normal track camera. Fade each before the far plane.
const sightline=(id,map)=>map||id==='gotham'?3400:1150

export function createWorld(renderer,trackId='tsukuba',map=null){
  const scene=new T.Scene()
  scene.environment=environment(renderer,false)
  const camera=new T.PerspectiveCamera(57,innerWidth/innerHeight,.12,sightline(trackId,map))
  const track=createCircuit(scene,trackId,map),weather=atmosphere(scene,trackId,track.streets?.sky,track.streets?.shelter,track.streets?.signal),tires=tireEffects(scene)
  const rear=rearView()
  return {renderer,scene,camera,track,weather,tires,rear,scaler:sceneScaler()}
}

// Cluster exterior vertices once in car space for personal best ghosts
// and pass-through multiplayer cars. The driver also shares its shell
// with Gotham puddles. One byte separates body paint from trim.
export function silhouette(view,paint=false){
  const enamel=paint?[]:null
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
      const key=Math.round(pos.x*21)+256*(Math.round(pos.y*21)+256*Math.round(pos.z*21))
      let j=cells.get(key)
      if(j===undefined){
        j=weights.length
        cells.set(key,j);weights.push(0);positions.push(0,0,0)
        if(enamel)enamel.push(m.material.name==='Paint'?255:0)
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
  if(enamel)shell.setAttribute('enamel',new T.Uint8BufferAttribute(enamel,1,true))
  shell.setIndex(indices)
  shell.computeVertexNormals()
  return shell
}
function ghostCar(view){
  const group=new T.Group()
  const material=new T.MeshLambertMaterial({color:0x7edcf9,emissive:0x235274,transparent:true,depthWrite:false,opacity:.4})
  const solid=new T.MeshBasicMaterial({colorWrite:false})
  const shell=silhouette(view,true)
  const depth=new T.Mesh(shell,solid),visible=new T.Mesh(shell,material)
  depth.renderOrder=9;visible.renderOrder=10
  group.add(depth,visible)
  group.visible=false
  return {group,material,depth}
}
const clamp=T.MathUtils.clamp
export class Driving {
  constructor(world,view,spec,sound,notify){
    this.world=world;this.view=view;this.sound=sound;this.notify=notify
    this.shot={root:view.root,wheels:view.wheels}
    this.reducedMotion=globalThis.matchMedia?.('(prefers-reduced-motion: reduce)')
    this.car=new Vehicle(spec,view.wheelCenters)
    this.fire=new Afterfire()
    if(spec.exhausts?.length)this.car.onDownshift=rpm=>this.fire.downshift(this.car,rpm)
    this.trial=new TimeTrial(this.car,world.track,(x,z,speed,amount,contact)=>{
      if(this.trial.damageEnabled)view.dent(x,z,amount,contact)
      // Keep the camera responsive beyond the panel deformation limit.
      const kick=contact?.wall ? amount*(1+Math.min(1,speed/50)) : amount
      this.ride.impact(kick)
    },(seconds,best,invalid,rank)=>{
      const title=best?'New best':rank?'Rank '+rank:'Lap'
      notify(invalid?this.trial.invalidReason+' · Lap skipped':title+'  '+lapTime(seconds),3)
    })
    // Normalize to the bodywork of the selected car. +X is right, +Z rear.
    this.trial.onContact=(x,z,speed,material,slide)=>{
      sound.impact(speed,2*x/spec.width,2*z/spec.length,material,slide)
      this.onKnock?.(speed)
    }
    this.ghost=ghostCar(view)
    this.puddle={geometry:this.ghost.depth.geometry,frame:view.root.matrixWorld,color:view.mats.Paint.color}
    this.detail=new RivalDetail()
    this.ghost.ride=new Suspension(spec,view.wheelCenters)
    this.replay={suspension:this.ghost.ride}
    this.shadow=contactShadow(spec,view.wheelCenters)
    this.sun=sunShadow(view)
  }
  changeTrack(id,map=null,build=createCircuit){
    const world=this.world
    // A new city drive may have a different start and fleet capacity even
    // when the current scene has the same map ID and detail level.
    if(build===createCircuit&&world.track.id===id&&world.track.mapDetail===(map?'max':'performance'))return false
    // Retain the current car, mirrors, camera, tire effects and renderer.
    // Only the active circuit owns scenery and reflection resources.
    world.track.dispose()
    world.weather.dispose()
    world.renderer.renderLists.dispose()
    world.track=build(world.scene,id,map)
    world.camera.far=sightline(id,map)
    world.camera.updateProjectionMatrix()
    const {streets}=world.track
    world.weather=atmosphere(world.scene,id,streets?.sky,streets?.shelter,streets?.signal)
    this.trial.setTrack(world.track)
    return true
  }
  dispose(){
    this.world.track.streets?.park()
    this.sun.dispose()
    this.view.dispose()
    this.shadow.removeFromParent()
    this.shadow.material.map.dispose()
    this.shadow.geometry.dispose()
    this.shadow.material.dispose()
    this.ghost.group.removeFromParent()
    this.ghost.group.children[0].geometry.dispose()
    for(const mesh of this.ghost.group.children)mesh.material.dispose()
  }
  start(options,{warmup=false}={}){
    const {scene,track,tires}=this.world
    // Grid starts and solo approaches have different scenery behind the car.
    this.world.rear.invalidate()
    this.car.wetness=options.rain?1:0
    this.duel=!!options.duel
    this.multiplayer=this.duel&&!options.aiRace
    // Keep the grid rule for the whole round, including camera and assist edits.
    this.raceCrash=this.duel&&options.crashSimulator===true
    if(this.duel||warmup||track.id==='drift'||this.trial.touring)this.trial.reset(this.duel,options.raceLaps,this.multiplayer)
    else if(options.practice)this.trial.startPractice(options.practice)
    else this.trial.startFlyingLap()
    this.view.reset();tires.reset();this.fire.reset()
    track.streets?.spray?.clear()
    track.gravelBed?.reset()
    scene.add(this.view.root,this.shadow,this.sun.mesh,this.ghost.group)
    this.view.driving(true)
    // Settings can reset the car nearby even with the simulator off.
    this.recovery=new CrashRecovery(this.trial)
    this.resetPose()
    this.ghost.group.visible=false
    this.ghost.ride.reset()
    this.configure(options,true)
    this.view.pose(this.car,this.ride,track)
  }
  resetPose(){
    this.ride=new RideMotion()
    this.ride.followYaw=this.car.yaw
    this.pose=new RenderPose(this.car,this.ride)
    this.accumulator=0
  }
  recover(rivals=[]){
    if(!this.recovery.recover(this.trial,rivals))return false
    this.view.reset()
    this.world.tires.reset()
    this.world.track.streets?.spray?.clear()
    this.world.rear.invalidate()
    this.fire.reset()
    const fraction=this.accumulator
    this.resetPose()
    if(this.duel)this.accumulator=fraction
    this.sound.startEngine(this.car,this.cockpit)
    return true
  }
  setLighting(wet,{night=false,headlights='auto'},force=false){
    const {scene,weather,track,rear}=this.world
    this.automaticLights=headlights==='auto'
    const enabled=headlights==='on'||headlights==='auto'&&night
    if(force||scene.userData.night!==night||this.wet!==wet){
      this.wet=wet
      scene.userData.night=night
      track.setWet(wet,night)
      weather.set(wet,night)
      // There is no directional sun shadow in Gotham. Hold contact at
      // the tyres even when neon signs fill the wet pavement.
      const nightContact=track.id==='gotham'?.89:.48
      this.shadow.material.opacity=night?nightContact:wet?.54:.76
    }else if(this.headlights===enabled)return
    this.headlights=enabled
    this.view.setHeadlights(enabled)
    track.lighting.set(night,enabled,headlampPosition(this.car.spec),weather.light,wet)
    rear.invalidate()
  }
  configure(options,starting=false){
    // Basic wall damage stays on in multiplayer even without car contact.
    const simulator=this.duel?this.raceCrash:options.crashSimulator
    const enabled=this.multiplayer||this.raceCrash||options.damageEnabled!==false
    const previous=this.car.parts,restore=this.trial.damageEnabled&&!enabled
    if(this.trial.damageEnabled!==enabled){
      this.trial.setDamageEnabled(enabled)
      for(const bot of this.field?.bots??[])bot.trial.setDamageEnabled(enabled)
    }
    this.trial.setCrashSimulator(simulator)
    if(previous!==this.car.parts||restore){
      this.view.repair()
      if(previous)this.world.tires.reset()
    }
    if(this.graphics==='max'&&options.graphics!=='max')this.world.track.streets?.camera?.release()
    this.graphics=options.graphics
    this.motionBlur=options.motionBlur
    this.car.abs=options.abs;this.car.tc=options.tc
    this.car.steeringAssist=options.steeringAssist!==false
    this.car.manual=options.transmission==='manual'
    this.angle=options.camera
    this.cameraFeel=options.cameraFeel
    this.rivalDetail=options.rivalDetail
    this.cockpit=this.angle==='cockpit'
    this.view.cockpit(this.cockpit)
    // In a lobby the host's weather can differ from the local preference.
    this.setLighting(!!this.car.wetness,options,starting)
    this.showGhost=options.ghost&&!this.trial.drift&&!this.trial.touring
  }
  // Replays borrow the model and lighting, never the live vehicle or clock.
  drawPose(car,ride,dt,cockpit,liveTires){
    const {world,view}=this,{weather,track}=world
    this.shot.car=car
    this.shot.ride=ride
    this.shot.dt=dt
    // Only the interpolated or replay car gets the fitted road frame.
    // The live trial keeps its original grade for gravity and tire loads.
    if(track.id==='drift')car.suspension.road=driftRoadFrame(track,car)
    liveTires?.update(car,track)
    view.pose(car,ride,track)
    const cover=track.tunnelShade?.(car)??0
    if(this.automaticLights&&track.tunnelShade&&!world.scene.userData.night&&this.headlights!==(cover>.24)){
      this.headlights=cover>.24
      view.setHeadlights(this.headlights)
      track.lighting.set(false,this.headlights,headlampPosition(car.spec),weather.light,this.wet)
      world.rear.invalidate()
    }
    track.lighting.updateRivals?.(world.scene.userData.night?world.rival:null)
    track.lighting.aim(view.chassis)
    const rear=track.lighting.rear(car,this.headlights,view.chassis,this.puddle,view.exhaust)
    if(car.wetness)track.setRearLights(car.x,car.z,car.yaw,car.braking,car.suspension.road,car.spec.openWheel,rear)
    this.shadow.pose(car,car.suspension,track)
    const quality=world.scene.userData.quality
    if(quality){
      quality.frame=(quality.frame??0)+1
      quality.secondary=false
    }
    track.economy(world.economy)
    track.gravelBed?.update(car,dt,this.graphics,world.economy,car===this.pose.car)
    const station=car.suspension.road?.s??0
    track.streets?.spray?.update(car,dt,liveTires?world.rival:null)
    weather.step(dt,station,cover)
    track.streets?.update(dt,world.camera.position,this.graphics,station,car.wetness,this.sound,car.speed,world.renderer,view)
    if(cover>.5||world.scene.userData.night||track.mapDetail==='max'&&!track.tour)this.sun.mesh.visible=false
    else this.sun.pose(car,track)
    world.rear.update(world.renderer,world,view,car,dt,cockpit)
  }
  liveCamera(){
    const {camera}=this.world
    camera.aspect=innerWidth/innerHeight
    const fall=this.trial.water
    if(fall){
      const {x,z}=this.pose.car,{nx,nz}=fall
      const drop=Math.min(1,fall.elapsed)
      camera.fov=57
      if(fall.fall){
        const y=this.pose.car.groundY
        camera.position.set(x+nx*6-nz*7,Math.max(y+4.5,fall.tide+3.6),z+nz*6+nx*7)
        camera.lookAt(x,Math.max(y+.7,fall.tide),z)
      }else{
        camera.position.set(x+nx*4-nz*7,6.8-drop*2,z+nz*4+nx*7)
        camera.lookAt(x,(fall.tide+.2)*drop*drop,z)
      }
    }else drivingCamera(camera,this.angle,this.pose.car,this.pose.ride,this.view.root,null,this.world.track)
    camera.updateProjectionMatrix()
  }
  render(camera=this.world.camera){
    const {rival,track}=this.world
    if(rival){
      this.detail.begin(camera,track,this.rivalDetail)
      rival.prepare(this.detail)
    }
    this.renderScene(camera)
  }
  renderScene(camera=this.world.camera){
    const {renderer,track,scene}=this.world
    const city=track.streets?.camera
    const shot=this.shot
    shot.gotham=track.id==='gotham'
    shot.lightweight=this.graphics==='performance'
    const level=scene.userData.quality?.level??0
    shot.enabled=this.motionBlur!=='off'&&!this.reducedMotion?.matches&&
      (shot.gotham||!shot.lightweight&&level<3)
    shot.strong=this.motionBlur==='strong'
    const {lenses}=this.view
    const skip=lenses?.cover.visible&&lenses.tail.visible&&lenses.hidden(camera)
    if(skip)lenses.cover.visible=lenses.tail.visible=false
    try{
      if(city&&this.graphics==='max'&&!renderer.getRenderTarget())city.render(renderer,camera,this.world.weather.scatter,!!this.car.spec.maxRenderPixels,shot)
      else if(!renderer.getRenderTarget())
        this.world.scaler.draw(renderer,scene,camera,this.world.weather.scatter,scene.userData.quality,shot)
      else renderer.render(scene,camera)
    }finally{
      if(skip)lenses.cover.visible=lenses.tail.visible=true
    }
  }
  step(dt,input){
    const {trial,world,view,ghost,replay,pose}=this
    const {tires,track}=world
    this.accumulator+=dt
    while(this.accumulator>=stepSize&&!trial.raceFinished){
      if(this.accumulator<2*stepSize){
        pose.capture(this.car,this.ride)
        if(this.field)world.rival.capture()
      }
      if(this.field)this.field.step(input)
      else{
        trial.step(input)
        this.recovery.capture(trial,stepSize)
      }
      this.accumulator-=stepSize
      const streetSpray=this.car.wetness&&track.streets?.spray
      if(!streetSpray||this.car.parts)tires.step(this.car,stepSize,!!streetSpray)
      this.ride.step(this.car,trial.road,track,chaseDistance,stepSize,this.cameraFeel==='fun')
    }
    // Never interpolate a grid placement or freeze just short of the line.
    const started=trial.duel?trial.ticks>0||trial.completedTicks>0:trial.running
    const fraction=started&&!trial.raceFinished?this.accumulator/stepSize:1
    pose.sample(this.car,this.ride,fraction)
    const {car,ride}=pose
    // The vehicle model advances the last AI inputs at 120 Hz between
    // decisions. Draw all seven cars at the same point between those ticks.
    world.rival?.update(car,fraction,dt)
    track.updateCity?.(car,fraction,this.rivalDetail,world.economy,this.graphics,dt)
    if(trial.water&&this.cockpit)view.cockpit(false)
    if(this.car.parts)view.showDamage(this.car.parts)
    this.sound.update(this.car,this.car.surfaceGrip,this.cockpit)
    track.updateCityAudio?.(this.sound,this.car,this.cockpit,!!input.horn)
    if(this.car.parts?.disabled)this.fire.reset()
    const pop=this.fire.update(dt)
    if(pop)this.sound.afterfire(pop,this.cockpit)
    view.exhaust?.update(this.fire,car,this.cockpit)
    this.drawPose(car,ride,dt,this.cockpit,tires)
    ghost.group.visible=false
    if(this.showGhost&&trial.replay(replay,Math.max(0,trial.ticks-1+fraction))){
      const distance=Math.hypot(car.x-replay.x,car.z-replay.z)
      if(distance<215&&(!trial.practice||distance>.7)){
        ghost.group.visible=true
        // Drill launches are identical. Fade in after the paths separate
        // so the coach never obscures the car during the handover.
        ghost.depth.visible=distance>car.spec.length+.5
        ghost.material.depthTest=!!trial.practice||ghost.depth.visible
        ghost.material.opacity=(.2+.32*clamp(distance/7,0,1))*(trial.practice?clamp((distance-.7)/3,0,1):1)
        ghost.ride.follow(track,replay,dt)
        placeOnRoad(ghost.group,replay,ghost.ride.frame,.012+ghost.ride.heave,ghost.ride)
        placeCrash(ghost.group,car.spec,ghost.ride)
      }
    }
    this.liveCamera()
  }
}

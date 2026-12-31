import * as T from 'three'
import {contactShadow,ghostFinish,placeCrash,placeOnRoad} from './vehicle-view.js'
import {createShadowProfile} from './shadow-profile.js'
import {sunShadow,rivalSunStrength} from './vehicle-shadow.js'
import {glossyFinish} from './sun-glints.js'
import {RenderPose,wheelSpin} from './motion.js'
import {formulaWheelAngle} from './formula-physics.js'
import {ghostOpacity} from './race-contact.js'
import {shell} from './vehicle-shell.js'
import {lampGlow,projector} from './headlights.js'

function exterior(view){
  const parts=[]
  view.model.traverse(m=>{
    if(m.isMesh&&m.name.startsWith('Body_')&&m.material.name!=='LampCover')parts.push({mesh:m})
  })
  const wheels=['FR','FL','RR','RL'].map(corner=>{
    const hub=view.model.getObjectByName('Hub'+corner)
    const wheel=hub.getObjectByName('Wheel'+corner)
    const rim=wheel.children.filter(m=>m.isMesh&&!m.name.endsWith('_Disc')&&!m.material.transparent)
    return {hub,wheel,rim}
  })
  return {parts,wheels}
}

function batched({parts,wheels},decals){
  const combined=parts.slice()
  for(const {hub,rim} of wheels)for(const mesh of rim)combined.push({mesh,center:hub.position})
  return shell(combined,10,decals)
}

function trimMaterial(){
  return new T.MeshStandardMaterial({vertexColors:true,roughness:.43,metalness:.32,side:T.DoubleSide})
}
function finishes(color,detail){
  const paint=new T.MeshStandardMaterial({color,roughness:.26,metalness:.56,side:T.DoubleSide})
  glossyFinish(paint)
  const lamps=new T.MeshBasicMaterial({color:0xb00814,side:T.DoubleSide})
  return [detail,paint,lamps]
}

// Preserve glazing, paint and working brake lights even on a distant
// multiplayer car. Unlike the full rig this never samples the mirror target.
export function remoteExterior(view,color){
  const geometry=batched(exterior(view)).rotateY(Math.PI)
  return new T.Mesh(geometry,finishes(color,trimMaterial()))
}

// Reuse the combined exterior in the road mirror. World transforms remain
// live when the driving camera switches between separate and batched wheels.
export function puddleCar(track,mesh,geometry=mesh.geometry){
  if(track.mapDetail!=='max'||!track.reflected)return
  const image=new T.Mesh(geometry,mesh.material)
  image.name=track.id==='monaco'?'Monaco · reflected rival':'Wet road · reflected rival'
  image.matrixAutoUpdate=image.matrixWorldAutoUpdate=false
  image.matrixWorld=mesh.matrixWorld
  track.reflected.add(image)
  return image
}

export class AIView{
  constructor(world,playerView,spec,bots,contact){
    this.world=world
    this.spec=spec;this.contact=contact
    this.root=new T.Group()
    const model=exterior(playerView)
    const light=world.track.streets?.lightRival
    const decals=!!light&&spec.id==='f1'
    const inks=decals?playerView.mats:null
    // At bumper range preserve thin panels and seams at their original
    // positions. All six drivers share one undamaged exterior.
    this.full=shell(model.parts,0,decals)
    this.near=shell(model.parts,28,decals)
    const wheels=model.wheels.map(({rim,hub,wheel})=>{
      const geometry=shell(rim.map(mesh=>({mesh})),30,decals)
      // The Porsche's single wheel mesh is in hub space. Only the spinning
      // close-up copy needs its transform into the tilted axle frame.
      if(spec.id==='gt3rs')geometry.applyMatrix4(rim[0].matrix)
      return {geometry,center:hub.position.clone().add(wheel.position),camber:wheel.rotation.z}
    })
    // Batch distant wheels with the body, including in the rear camera.
    this.far=batched(model,decals)
    this.detail=trimMaterial()
    if(spec.id==='r35')this.projectors=projector(this.detail,new T.Vector3(.631,.668,1.980),1,true)
    light?.(this.detail,inks)
    const profile=createShadowProfile(playerView)
    this.shade=contactShadow(spec,playerView.wheelCenters)
    this.shade.material.opacity=bots[0].car.wetness ? .54 : .76
    this.faint=this.shade.material.clone()
    this.faint.opacity=.25
    this.grid=bots.map(bot=>{
      const group=new T.Group()
      const solid=finishes(bot.color,this.detail),ghost=ghostFinish(bot.color)
      const [,paint,lamps]=solid
      paint.name='Paint'
      light?.(paint,inks)
      const body=new T.Mesh(this.near,solid)
      const glow=lampGlow(spec,null,{front:!!this.projectors})
      body.add(glow)
      const reflection=bot.car.wetness?puddleCar(world.track,body,this.far):null
      group.add(body)
      const tires=wheels.map(({geometry,center})=>{
        const mesh=new T.Mesh(geometry,this.detail)
        mesh.position.copy(center)
        group.add(mesh)
        return mesh
      })
      const shadow=contactShadow(spec,playerView.wheelCenters,this.shade.material)
      const sun=sunShadow(playerView,{rigid:true,basis:playerView.model,profile,anchor:shadow})
      this.root.add(group,shadow)
      return {bot,group,body,tires,shadow,sun,paint,lamps,glow,solid,ghost,reflection,lod:{},pose:new RenderPose(bot.car)}
    })
    this.wheels=wheels
    world.scene.add(this.root)
  }
  capture(){
    for(const {bot,pose} of this.grid)if(!bot.finish)pose.capture(bot.car)
  }
  update(player,fraction){
    const night=!!this.world.scene.userData.night
    if(this.projectors)this.projectors.value=night?5:0
    for(const rival of this.grid){
      const {bot,group,body,tires,shadow,lamps,glow,ghost,solid,pose,reflection}=rival
      // Never interpolate across a repair and sweep through the pack.
      if(rival.repairedAt!==bot.repairedAt){
        pose.capture(bot.car)
        rival.repairedAt=bot.repairedAt
      }
      pose.sample(bot.car,bot.car.suspension,fraction)
      const {car}=pose
      if(bot.finish){
        if(reflection)reflection.visible=false
        continue
      }
      const distanceSq=(car.x-player.x)**2+(car.z-player.z)**2
      if(!this.contact){
        const wasGhost=body.material===ghost
        ghost.opacity=ghostOpacity(player,car,this.spec,wasGhost)
        const passing=ghost.opacity>0
        if(passing!==wasGhost){
          body.material=passing?ghost:solid
          for(const wheel of tires)wheel.material=passing?ghost:this.detail
          shadow.material=passing?this.faint:this.shade.material
          group.renderOrder=passing?10:0
        }
      }
      const ride=car.suspension
      placeOnRoad(group,car,ride.frame,.003)
      placeCrash(group,this.spec,ride)
      group.rotateY(Math.PI)
      shadow.pose(car,ride,this.world.track)
      body.position.y=ride.heave
      body.rotation.set(ride.pitch,0,ride.roll)
      rival.sun.pose(car,this.world.track,body,night||body.material===ghost?0:rivalSunStrength(distanceSq,this.world.economy))
      glow.setLights(night,car.braking,car.gear<0)
      if(body.material===ghost)glow.visible=false
      lamps.color.setHex(car.braking?0xff3023:night?0xef0c19:0xad0610)
      if(reflection){
        reflection.visible=distanceSq<65**2&&body.material===solid
        if(this.spec.openWheel)lamps.color.multiplyScalar(car.braking?5:3)
      }
    }
  }
  forEachSolid(emit){
    for(const {bot,body,ghost,pose} of this.grid){
      if(!bot.finish&&body.material!==ghost)emit(pose.car)
    }
  }
  prepare(detail){
    for(const {bot,group,tires,lod,pose} of this.grid){
      if(bot.finish)continue
      const level=detail.select(lod,group.position)
      if(level!=='full'&&level!=='near')continue
      const {car}=pose,ride=car.suspension
      for(let i=0;i<4;i++){
        const wheel=tires[i]
        wheel.position.y=this.wheels[i].center.y+ride.hub[i]
        const steer=i<2?car.steering:car.rearSteering
        const angle=this.spec.slicks&&i<2?formulaWheelAngle(this.spec,steer,i):steer
        wheel.rotation.set(wheelSpin(car,i),angle,this.wheels[i].camber,'YZX')
      }
    }
    this.mirror(false)
  }
  mirror(active){
    for(const {group,shadow,bot,body,ghost,tires,lod} of this.grid){
      group.visible=shadow.visible=!bot.finish&&(active||lod.level!=='hidden')
      const close=!active&&(lod.level==='full'||lod.level==='near')
      body.geometry=!close?this.far:lod.level==='full'&&body.material!==ghost?this.full:this.near
      for(const wheel of tires)wheel.visible=close
    }
  }
  dispose(){
    this.root.removeFromParent()
    this.detail.dispose()
    this.faint.dispose()
    for(const rival of this.grid){
      rival.reflection?.removeFromParent()
      rival.sun.dispose()
      rival.shadow.geometry.dispose()
      rival.ghost.dispose()
      rival.paint.dispose()
      rival.lamps.dispose()
      rival.glow.geometry.dispose()
      rival.glow.material.dispose()
    }
    this.full.dispose();this.near.dispose();this.far.dispose()
    for(const wheel of this.wheels)wheel.geometry.dispose()
    this.shade.material.map.dispose();this.shade.geometry.dispose();this.shade.material.dispose()
  }
}

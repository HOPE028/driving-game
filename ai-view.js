import * as T from 'three'
import {contactShadow} from './vehicle-view.js'

// Keep the selected car's bodywork, glazing, lamps and wheels without six
// copies of its interior, textures, instruments or live mirror materials.
// The rigs bake exterior parts in chassis space and rims in hub space.
function trim(mesh){
  const m=mesh.material
  if(m.name==='Glass')return new T.Color(0x101d31)
  if(m.name==='Headlight')return new T.Color(0xd9eeff)
  if(m.name==='Mirror'||mesh.name==='Body_Mirrors')return new T.Color(0x889799)
  if(m.map)return new T.Color(0x292d34)
  return m.color
}

// Cluster vertices once per model, separately by finish so paint can't
// bleed into the glass. Use the original normals for smooth highlights.
function shell(parts,resolution){
  const xyz=[],normals=[],colors=[],counts=[],indices=[[],[],[]]
  for(const {mesh,center} of parts){
    const {geometry:g,material:m}=mesh
    const slot=m.name==='Paint'?1:m.name==='Brake'||m.name==='Tail'?2:0
    const cells=new Map(),tint=trim(mesh)
    // Thin brake rings must survive even the rear camera's coarse mesh.
    const scale=m.name==='Brake'?85:slot===2?42:resolution
    const {position:p,normal:n}=g.attributes
    const remap=new Uint32Array(p.count)
    for(let i=0;i<p.count;i++){
      const x=p.getX(i)+(center?.x??0),y=p.getY(i)+(center?.y??0),z=p.getZ(i)+(center?.z??0)
      const key=Math.round(x*scale)+512*(Math.round(y*scale)+512*Math.round(z*scale))
      let j=cells.get(key)
      if(j===undefined){
        cells.set(key,j=counts.length)
        counts.push(0);xyz.push(0,0,0);normals.push(0,0,0)
        colors.push(tint.r,tint.g,tint.b)
      }
      remap[i]=j;counts[j]++
      xyz[3*j]+=x;xyz[3*j+1]+=y;xyz[3*j+2]+=z
      normals[3*j]+=n.getX(i);normals[3*j+1]+=n.getY(i);normals[3*j+2]+=n.getZ(i)
    }
    const ix=g.index.array
    for(let i=0;i<ix.length;i+=3){
      const a=remap[ix[i]],b=remap[ix[i+1]],c=remap[ix[i+2]]
      if(a===b||b===c||a===c)continue
      // The Porsche's glass includes its lamp covers. Expose the lamps.
      if(m.name==='Glass'&&Math.abs(p.getZ(ix[i]))>1.75)continue
      indices[slot].push(a,b,c)
    }
  }
  for(let i=0;i<xyz.length;i++)xyz[i]/=counts[Math.floor(i/3)]
  const geometry=new T.BufferGeometry()
  geometry.setAttribute('position',new T.Float32BufferAttribute(xyz,3))
  geometry.setAttribute('normal',new T.Float32BufferAttribute(normals,3))
  geometry.normalizeNormals()
  geometry.setAttribute('color',new T.Float32BufferAttribute(colors,3))
  geometry.setIndex(indices[0].concat(indices[1],indices[2]))
  let start=0
  for(let i=0;i<indices.length;i++){
    if(indices[i].length)geometry.addGroup(start,indices[i].length,i)
    start+=indices[i].length
  }
  return geometry
}

export class AIView{
  constructor(world,playerView,spec,bots){
    this.world=world;this.spec=spec
    this.root=new T.Group()
    const parts=[]
    playerView.model.traverse(m=>{
      if(m.isMesh&&m.name.startsWith('Body_')&&m.material.name!=='LampCover')parts.push({mesh:m})
    })
    this.near=shell(parts,20)
    const wheels=['FR','FL','RR','RL'].map(corner=>{
      const hub=playerView.model.getObjectByName('Hub'+corner)
      const wheel=hub.getObjectByName('Wheel'+corner)
      const rim=wheel.children.filter(m=>m.isMesh&&!m.name.endsWith('_Disc')&&!m.material.transparent)
      const center=hub.position.clone()
      for(const mesh of rim)parts.push({mesh,center})
      return {geometry:shell(rim.map(mesh=>({mesh})),13),center}
    })
    // Batch distant wheels with the body, including in the rear camera.
    this.far=shell(parts,8)
    this.detail=new T.MeshStandardMaterial({vertexColors:true,roughness:.43,metalness:.32,side:T.DoubleSide})
    this.shade=contactShadow()
    this.shade.material.opacity=bots[0].car.wetness ? .54 : .76
    this.grid=bots.map(bot=>{
      const group=new T.Group()
      const paint=new T.MeshStandardMaterial({color:bot.color,roughness:.26,metalness:.56,side:T.DoubleSide})
      const lamps=new T.MeshBasicMaterial({color:0xb00814,side:T.DoubleSide})
      const body=new T.Mesh(this.near,[this.detail,paint,lamps])
      group.add(body)
      const tires=wheels.map(({geometry,center})=>{
        const mesh=new T.Mesh(geometry,this.detail)
        mesh.position.copy(center)
        group.add(mesh)
        return mesh
      })
      const shadow=this.shade.clone()
      this.root.add(group,shadow)
      return {bot,group,body,tires,shadow,paint,lamps,dive:0,lean:0}
    })
    this.wheels=wheels
    world.scene.add(this.root)
  }
  update(player,dt){
    const s=Math.sin(player.yaw),c=Math.cos(player.yaw),settle=1-Math.exp(-15*dt)
    for(const rival of this.grid){
      const {bot,group,body,tires,shadow,lamps}=rival,{car}=bot
      const x=car.x-player.x,z=car.z-player.z,d=x*x+z*z
      const overlap=Math.abs(x*c-z*s)<this.spec.width&&Math.abs(x*s+z*c)<this.spec.length
      group.visible=shadow.visible=!bot.finish&&!overlap&&d<340**2
      if(!group.visible)continue
      rival.close=d<(this.world.economy?18:34)**2
      group.position.set(car.x,.003,car.z)
      group.rotation.y=car.yaw+Math.PI
      shadow.position.set(car.x,.014,car.z)
      shadow.rotation.set(-Math.PI/2,car.yaw,0,'YXZ')
      rival.dive+=(T.MathUtils.clamp(-car.ax*.002,-.022,.026)-rival.dive)*settle
      rival.lean+=(T.MathUtils.clamp(car.ay*.0024,-.03,.03)-rival.lean)*settle
      const ride=car.suspension
      body.position.y=ride.heave
      body.rotation.set(ride.pitch+rival.dive,0,ride.roll+rival.lean)
      lamps.color.setHex(car.braking?0xff3023:0xad0610)
      if(rival.close)for(let i=0;i<4;i++){
        const wheel=tires[i]
        wheel.position.y=this.wheels[i].center.y+(car.tireContacts[i]?.height??0)
        wheel.rotation.set(i<2?car.frontSpin:car.rearSpin,i<2?car.steering:car.rearSteering,0,'YXZ')
      }
    }
    this.mirror(false)
  }
  mirror(active){
    for(const rival of this.grid){
      const close=rival.close&&!active
      rival.body.geometry=close?this.near:this.far
      for(const wheel of rival.tires)wheel.visible=close
    }
  }
  dispose(){
    this.root.removeFromParent()
    this.detail.dispose()
    for(const rival of this.grid){
      rival.paint.dispose()
      rival.lamps.dispose()
    }
    this.near.dispose();this.far.dispose()
    for(const wheel of this.wheels)wheel.geometry.dispose()
    this.shade.material.map.dispose();this.shade.geometry.dispose();this.shade.material.dispose()
  }
}

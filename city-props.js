import {contactOverlap} from './vehicle-contact.js'
import {advanceFixture,restoreFixture,strikeFixture,loosePose,replaceLoose} from './fixture-motion.js'

const cell=x=>Math.floor(x/12)
const key=(x,z)=>x+65536*z
const armBit=0x8000

function insert(grid,box){
  for(let i=cell(box.minX);i<=cell(box.maxX);i++)for(let j=cell(box.minZ);j<=cell(box.maxZ);j++){
    const id=key(i,j)
    let list=grid.get(id)
    if(!list)grid.set(id,list=[])
    list.push(box)
  }
}

// Store exact footprints from the same pass that draws the shops. The
// sidewalk, gap between buildings and paths across a park remain open.
export class CityProps{
  constructor(ground){
    this.ground=ground
    this.grid=new Map()
    this.visit=0
    this.ranges=new Map()
    this.parts=[null]
    this.broken=[]
    this.displaced=new Map()
    this.moving=new Set()
    this.rubble=new Map()
  }
  addBox(x,z,width,length,height=Infinity,yaw=0,opaqueHeight=height){
    const cos=Math.cos(yaw),sin=Math.sin(yaw)
    const c=Math.abs(cos),s=Math.abs(sin)
    const w=(width*c+length*s)/2,d=(length*c+width*s)/2
    const box={x,z,spec:{width,length},yaw,height,opaqueHeight,cos,sin,kind:'building',
      minX:x-w,maxX:x+w,minZ:z-d,maxZ:z+d}
    insert(this.grid,box)
    return box
  }
  removeBox(box,grid=this.grid){
    for(let i=cell(box.minX);i<=cell(box.maxX);i++)for(let j=cell(box.minZ);j<=cell(box.maxZ);j++){
      const list=grid.get(key(i,j))
      const at=list.indexOf(box)
      if(at!==-1)list.splice(at,1)
      if(!list.length)grid.delete(key(i,j))
    }
  }
  relocate(box,x,z){
    this.removeBox(box)
    const {width,length}=box.spec
    Object.assign(box,{x,z,minX:x-width/2,maxX:x+width/2,minZ:z-length/2,maxZ:z+length/2})
    insert(this.grid,box)
  }
  // A single object can span several materials, e.g. a traffic light's
  // column, LED lenses and street-name panel. Tag its vertices before
  // packing, so coincident corners from independent objects stay separate.
  fixture(kind,x,z,width,length,height,batches,draw,yaw=0){
    const obj=this.addBox(x,z,width,length,height,yaw)
    obj.kind=kind
    obj.pieces=[]
    const id=this.parts.push(obj)-1
    const starts=batches.map(b=>b.pos.length/3)
    // A cantilever may tear away from its column. Keep the joint in the
    // packed mesh even when the two sections share a corner and material.
    let joint
    let sections
    // Breakable boards and lids share their parent's draw call. Give
    // each one its own weld boundary so it can separate on impact.
    function separate(){
      sections??=[]
      sections.push(batches.map(b=>b.pos.length/3))
    }
    draw(()=>{joint=batches.map(b=>b.pos.length/3)},obj,separate)
    obj.jointed=!!joint
    batches.forEach((b,i)=>{
      let ranges=this.ranges.get(b)
      if(!ranges)this.ranges.set(b,ranges=[])
      const end=b.pos.length/3
      if(sections){
        ranges.push({id,first:starts[i],end:sections[0][i]})
        sections.forEach((section,n)=>{
          const key=this.parts.push({owner:obj,section:n+1})-1
          ranges.push({id:key,first:section[i],end:sections[n+1]?.[i]??end})
        })
      }else ranges.push({id,first:starts[i],end:joint?joint[i]:end})
      if(joint)ranges.push({id:id|armBit,first:joint[i],end})
    })
    return obj
  }
  tag(){
    for(const [batch,ranges] of this.ranges){
      const ids=new Uint16Array(batch.pos.length/3)
      let reach=0
      for(const {id,first,end} of ranges){
        ids.fill(id,first,end)
        if(!(id&armBit))continue
        const {x,z}=this.parts[id&~armBit]
        for(let i=first*3;i<end*3;i+=3){
          reach=Math.max(reach,(batch.pos[i]-x)**2+(batch.pos[i+2]-z)**2)
        }
      }
      batch.parts={name:'fixture',ids}
      // The far tip of a rotating arm can move beyond the shoe's range.
      batch.mat.userData.motionMargin=16+Math.ceil(1.5*Math.sqrt(reach))
    }
    this.ranges.clear()
  }
  // Read back the packed runs once. Adjacent tiles and wet reflections
  // share position buffers. Only struck objects need a saved rest pose.
  bind(meshes){
    const seen=new Set()
    for(const [key,mesh] of Object.entries(meshes))mesh.traverse(({geometry:g,material})=>{
      const {position,fixture}=g.attributes
      if(!fixture)return
      g.deleteAttribute('fixture')
      g.boundingSphere.radius+=material.userData.motionMargin
      if(seen.has(position))return
      seen.add(position)
      const ids=fixture.array
      for(let i=0;i<ids.length;){
        const first=i,id=ids[i++]
        while(i<ids.length&&ids[i]===id)i++
        if(id){
          const part=this.parts[id&~armBit],fixture=part.owner??part
          fixture.pieces.push({position,first,count:i-first,section:part.section,stump:key==='props'&&!!fixture.wood,
            arm:!!(id&armBit),bulb:key==='lights'||key==='bloom',
            lens:key==='signals'||key==='walkLights'?g.attributes.uv:null,
            display:key==='city'&&fixture.panel?g.attributes.uv:null})
        }
      }
    })
    for(let i=1;i<this.parts.length;i++){
      const obj=this.parts[i]
      if(!obj.streetId)continue
      const state=this.displaced.get(obj.streetId)
      if(!state)continue
      replaceLoose(obj,state)
      if(obj.bolted&&!state.shattered)this.settle(obj)
      this.broken.push(obj)
      this.displaced.delete(obj.streetId)
    }
    this.parts.length=1
  }
  unloadLoose(objects){
    for(const obj of objects){
      this.removeBox(obj)
      if(obj.rubble)this.removeBox(obj.rubble,this.rubble)
      this.moving.delete(obj)
      if(!obj.fallen)continue
      this.displaced.set(obj.streetId,loosePose(obj))
      const i=this.broken.indexOf(obj)
      if(i!==-1)this.broken.splice(i,1)
    }
  }
  query(left,top,right,bottom,check){
    const tag=++this.visit
    for(let i=cell(left);i<=cell(right);i++)for(let j=cell(top);j<=cell(bottom);j++){
      const list=this.grid.get(key(i,j))
      if(!list)continue
      for(const box of list){
        if(box.visit===tag||box.fallen||box.pending||box.maxX<left||box.minX>right||box.maxZ<top||box.minZ>bottom)continue
        box.visit=tag
        check(box)
      }
    }
  }
  contact(car){
    const {x,z,yaw,spec:{width,length}}=car
    const s=Math.abs(Math.sin(yaw)),c=Math.abs(Math.cos(yaw))
    const w=(width*c+length*s)/2,d=(length*c+width*s)/2
    let best=null
    this.query(x-w,z-d,x+w,z+d,box=>{
      if(car.bottomY>box.height||car.bottomY+car.spec.height<box.baseY)return
      const hit=contactOverlap(car,box)
      if(hit&&(!best||hit.depth>best.depth)){
        hit.object=box
        best=hit
      }
    })
    return best
  }
  clipCamera({x,z,groundY,suspension},eye,pad=.38){
    const dx=eye.x-x,dz=eye.z-z
    // A shop beneath a viaduct cannot obstruct a chase camera above it.
    const low=Math.min(suspension?.frame?.baseY??groundY??0,eye.y??0)-pad
    let t=1
    this.query(Math.min(x,eye.x)-pad,Math.min(z,eye.z)-pad,Math.max(x,eye.x)+pad,Math.max(z,eye.z)+pad,box=>{
      if(box.kind!=='building'||box.height<low)return
      // Test the camera segment in the wall's local axes. Using the
      // broad-phase bounds here shortens the boom along angled shops.
      let u=dx,v=dz
      let ax=box.minX-pad-x,bx=box.maxX+pad-x,az=box.minZ-pad-z,bz=box.maxZ+pad-z
      if(box.yaw){
        const {cos:c,sin:s}=box
        u=dx*c-dz*s
        v=dz*c+dx*s
        const a=(box.x-x)*c-(box.z-z)*s,b=(box.z-z)*c+(box.x-x)*s
        const w=box.spec.width/2+pad,d=box.spec.length/2+pad
        ax=a-w;bx=a+w;az=b-d;bz=b+d
      }
      if((!u&&(ax>0||bx<0))||(!v&&(az>0||bz<0)))return
      const enterX=u?(u>0?ax:bx)/u:-Infinity,exitX=u?(u>0?bx:ax)/u:Infinity
      const enterZ=v?(v>0?az:bz)/v:-Infinity,exitZ=v?(v>0?bz:az)/v:Infinity
      const enter=Math.max(enterX,enterZ)
      if(enter>=0&&enter<=Math.min(t,exitX,exitZ))t=enter
    })
    eye.x=x+dx*t
    eye.z=z+dz*t
    return eye
  }
  // Cull only when the entire cone from the camera to the vehicle fits
  // inside one building. A narrow corner or a low roof leaves it visible.
  hidesCar(eye,point,distance){
    const steps=Math.ceil(distance/7)
    for(let i=1;i<steps;i++){
      const t=i/steps,r=3.7*t+.12
      const y=eye.y+(point.y-eye.y)*t
      if(y<.1)continue
      const x=eye.x+(point.x-eye.x)*t,z=eye.z+(point.z-eye.z)*t
      const boxes=this.grid.get(key(cell(x),cell(z)))
      if(!boxes)continue
      for(const b of boxes){
        if(b.kind!=='building'||b.opaqueHeight<=y+r||
          b.minX>=x-r||b.maxX<=x+r||b.minZ>=z-r||b.maxZ<=z+r)continue
        if(!b.yaw)return true
        // The grid encloses empty triangles around a rotated building.
        // A car in the street beside it must stay visible and audible.
        const u=x-b.x,v=z-b.z
        if(Math.abs(u*b.cos-v*b.sin)+r<b.spec.width/2&&
          Math.abs(u*b.sin+v*b.cos)+r<b.spec.length/2)return true
      }
    }
    return false
  }
  strike(hit,car,closingSpeed){
    const o=hit.object
    const moving=this.moving.has(o)
    const mass=strikeFixture(this,hit,car,closingSpeed)
    if(closingSpeed>.65&&!moving&&o.bolted&&!o.fallen&&this.moving.has(o))
      this.debris?.onStrike?.(o.kind,o.x,(o.baseY??0)+.5,o.z,closingSpeed,false,true)
    if(closingSpeed>.65&&Number.isFinite(mass)){
      if(o.kind==='lamp'&&o.streetId)this.outage?.(o.streetId)
      this.debris?.onStrike?.(o.kind,hit.x??o.x,(o.baseY??0)+.49,hit.z??o.z,closingSpeed,!!o.shards)
    }
    return mass
  }
  settle(obj){
    const {kind,slide,spec,dx,dz}=obj
    if(obj.pole){
      // Contact follows each landed part, including a separated head.
      // Leave room to drive underneath a section still leaning on a wall.
      for(const {p:{x,y,z},radius:r,height} of obj.pole.patches){
        if(y-obj.pole.ground(x,z)>.74)continue
        insert(this.rubble,{x,z,u:dx,v:dz,length:0,height,radius:r,
          minX:x-r,maxX:x+r,minZ:z-r,maxZ:z+r})
      }
      return
    }
    let x=obj.x+(slide?.x??0),z=obj.z+(slide?.z??0)
    // If the cabinet rocked back upright, keep colliding at the new
    // location. Preserve the original anchor for a fresh drive.
    if(!obj.angle&&slide){
      obj.anchor??={x:obj.x,z:obj.z}
      this.relocate(obj,x,z)
      obj.fallen=false
      obj.slide=null
      return
    }
    // Rounded wheel contact along the downed trunk or folded beam.
    // A tire can cross it from either side, even over a cell boundary.
    const baseY=obj.baseY??.15
    let u=dx,v=dz,length=(obj.height-baseY)*Math.sin(obj.angle)
    // Only the stem remains here after a sign or meter head tears off.
    if(obj.shards&&kind!=='bench')length*=kind==='sign'?.8:.72
    if(obj.wood){
      // Rolling across the stump is a second, shorter bump. Only the
      // lower section of a trunk leaning against a shop touches a tire.
      if(obj.split){
        const r=spec.width*.5+.26
        insert(this.rubble,{x:obj.x,z:obj.z,u,v,length:0,height:Math.min(.19,obj.split*.5),radius:r,
          minX:obj.x-r,maxX:obj.x+r,minZ:obj.z-r,maxZ:obj.z+r})
      }
      length=Math.min((obj.height*.84-.15-obj.split)*Math.sin(obj.angle),.73*Math.tan(obj.angle))
    }
    if(kind==='rail'){
      length=Math.max(spec.width,spec.length)
      u=-dz;v=dx
      x+=.55*dx-u*length*.5
      z+=.55*dz-v*length*.5
    }
    const height=kind==='rail'?.047:kind==='lamp'?.082:kind==='signal'?.123:
      kind==='sign'?.032:kind==='meter'?.049:kind==='crossing'?.064:kind==='bollard'?.093:.15
    const radius=kind==='vending'||kind==='planter'?.68:.3+height
    const endX=x+length*u,endZ=z+length*v
    const patch={x,z,u,v,length,height,radius,baseY,
      minX:Math.min(x,endX)-radius,maxX:Math.max(x,endX)+radius,
      minZ:Math.min(z,endZ)-radius,maxZ:Math.max(z,endZ)+radius}
    insert(this.rubble,patch)
    if(obj.streetId)obj.rubble=patch
  }
  bump(x,z,y){
    const pieces=this.rubble.get(key(cell(x),cell(z)))
    if(!pieces)return 0
    let lift=0
    for(const p of pieces){
      if(y!=null&&Math.abs(y-(p.baseY??0))>1.5)continue
      const dx=x-p.x,dz=z-p.z
      const t=Math.max(0,Math.min(p.length,p.u*dx+p.v*dz))
      const d2=(dx-p.u*t)**2+(dz-p.v*t)**2
      if(d2<p.radius**2)lift=Math.max(lift,p.height*(1-d2/p.radius**2)**2)
    }
    return lift
  }
  step(dt){
    this.debris?.step(dt)
    for(const obj of this.moving){
      if(!advanceFixture(obj,dt,this.debris))continue
      this.moving.delete(obj)
      if(obj.fallen&&obj.kind!=='pylon'&&(!obj.streetId||obj.bolted))this.settle(obj)
    }
  }
  reset(){
    this.outage?.()
    for(const obj of this.moving)if(!obj.fallen)restoreFixture(obj)
    for(const obj of this.broken){
      restoreFixture(obj)
      if(obj.anchor){
        this.relocate(obj,obj.anchor.x,obj.anchor.z)
        obj.anchor=null
      }
    }
    this.displaced.clear()
    this.broken.length=0
    this.moving.clear()
    this.rubble.clear()
    this.debris?.reset()
  }
}

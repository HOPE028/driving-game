import {contactOverlap} from './vehicle-contact.js'
import {changed} from './buffer-updates.js'

// Approximate mass (kg) and normal speed (m/s) needed to shear the base.
// A parked car resting against a post shouldn't continually knock it over.
const fixtures={
  lamp:   {mass:115,breakSpeed:1.5},
  signal: {mass:245,breakSpeed:2.75},
  tree:   {mass:190,breakSpeed:3.5},
  rail:   {mass:52,breakSpeed:.85},
  planter:{mass:84,breakSpeed:1.2},
  vending:{mass:280,breakSpeed:2.25}
}
const cell=x=>Math.floor(x/12)
const key=(x,z)=>x+65536*z

// A failed pole mounting releases the foot as well as the head. Push the
// foot along the bumper, towards the nearer corner. When a shop is close,
// the remaining swing is directed down the sidewalk instead of into glass.
function shear(props,obj,car,speed,nx,nz){
  const {x,z,height:h}=obj
  const wall=props.clipCamera(obj,{x:x+nx*(h+5),z:z+nz*(h+5)})
  const space=Math.hypot(wall.x-x,wall.z-z)
  const push=Math.min(4,.42*speed,.58*space)
  const side=Math.max(car.spec.width*.74,push*.62)
  const forward=Math.min(.82,Math.max(0,(space-push-.25)/h))
  const across=Math.sqrt(1-forward*forward)
  const offset=nx*(z-car.z)-nz*(x-car.x)
  const sign=Math.sign(offset+.06*(nx*car.vz-nz*car.vx))||1
  let best
  for(const k of [sign,-sign]){
    const base=props.clipCamera(obj,{x:x+push*nx-side*k*nz,z:z+push*nz+side*k*nx})
    const dx=forward*nx-across*k*nz,dz=forward*nz+across*k*nx
    const tip=props.clipCamera(base,{x:base.x+dx*h,z:base.z+dz*h})
    const reach=Math.min(1,Math.hypot(tip.x-base.x,tip.z-base.z)/h)
    const length=Math.hypot(base.x-x,base.z-z)
    if(!best||reach>best.reach+.01)best={base,dx,dz,reach,length}
    if(reach>.99)break
  }
  const {base,dx,dz,reach,length}=best
  // Constant deceleration over the available skid distance, with a small
  // vertical kick as the mounting bolts let go.
  obj.slide={x:0,y:0,z:0,u:base.x-x,v:base.z-z,fraction:0,
    rate:1.18*speed/Math.max(.01,length),vy:Math.min(1.9,.12*speed)}
  return {dx,dz,limit:Math.asin(reach)}
}

function slideFoot(p,dt){
  p.fraction=Math.min(1,p.fraction+.5*p.rate*dt)
  const travel=p.fraction*(2-p.fraction)
  p.x=p.u*travel
  p.z=p.v*travel
  p.y+=dt*(p.vy-4.905*dt)
  p.vy-=9.81*dt
  if(p.y<=0){
    p.y=0
    p.vy=p.vy<-.6?-.25*p.vy:0
  }
  return p.fraction<1||p.y>0||p.vy>0
}

// Store exact footprints from the same pass that draws the shops. The
// sidewalk, gap between buildings and paths across a park remain open.
export class CityProps{
  constructor(){
    this.grid=new Map()
    this.visit=0
    this.ranges=new Map()
    this.parts=[null]
    this.broken=[]
    this.moving=new Set()
  }
  addBox(x,z,width,length,height=Infinity){
    const box={x,z,spec:{width,length},yaw:0,height,kind:'building',
      minX:x-width/2,maxX:x+width/2,minZ:z-length/2,maxZ:z+length/2}
    for(let i=cell(box.minX);i<=cell(box.maxX);i++)for(let j=cell(box.minZ);j<=cell(box.maxZ);j++){
      const id=key(i,j)
      let list=this.grid.get(id)
      if(!list)this.grid.set(id,list=[])
      list.push(box)
    }
    return box
  }
  // A single object can span several materials, e.g. a traffic light's
  // column, LED lenses and street-name panel. Tag its vertices before
  // packing, so coincident corners from independent objects stay separate.
  fixture(kind,x,z,width,length,height,batches,draw){
    const obj=this.addBox(x,z,width,length,height)
    obj.kind=kind
    obj.pieces=[]
    const id=this.parts.push(obj)-1
    const starts=batches.map(b=>b.pos.length/3)
    draw()
    batches.forEach((b,i)=>{
      let ranges=this.ranges.get(b)
      if(!ranges)this.ranges.set(b,ranges=[])
      ranges.push({id,first:starts[i],end:b.pos.length/3})
    })
  }
  tag(){
    for(const [batch,ranges] of this.ranges){
      const ids=new Uint16Array(batch.pos.length/3)
      for(const {id,first,end} of ranges)ids.fill(id,first,end)
      batch.parts={name:'fixture',ids}
      batch.mat.userData.motionMargin=16
    }
    this.ranges.clear()
  }
  // Read back the packed runs once. Adjacent tiles and wet reflections
  // share position buffers. Only struck objects need a saved rest pose.
  bind(meshes){
    const seen=new Set()
    for(const mesh of Object.values(meshes))mesh.traverse(({geometry:g})=>{
      const {position,fixture}=g.attributes
      if(!fixture)return
      g.deleteAttribute('fixture')
      g.boundingSphere.radius+=16
      if(seen.has(position))return
      seen.add(position)
      const ids=fixture.array
      for(let i=0;i<ids.length;){
        const first=i,id=ids[i++]
        while(i<ids.length&&ids[i]===id)i++
        if(id)this.parts[id].pieces.push({position,first,count:i-first})
      }
    })
    this.parts.length=1
  }
  query(left,top,right,bottom,check){
    const tag=++this.visit
    for(let i=cell(left);i<=cell(right);i++)for(let j=cell(top);j<=cell(bottom);j++){
      const list=this.grid.get(key(i,j))
      if(!list)continue
      for(const box of list){
        if(box.visit===tag||box.fallen||box.maxX<left||box.minX>right||box.maxZ<top||box.minZ>bottom)continue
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
      if(car.bottomY>box.height)return
      const hit=contactOverlap(car,box)
      if(hit&&(!best||hit.depth>best.depth)){
        hit.object=box
        best=hit
      }
    })
    return best
  }
  clipCamera({x,z},eye){
    const dx=eye.x-x,dz=eye.z-z,pad=.38
    let t=1
    this.query(Math.min(x,eye.x)-pad,Math.min(z,eye.z)-pad,Math.max(x,eye.x)+pad,Math.max(z,eye.z)+pad,box=>{
      if(box.kind!=='building')return
      const ax=box.minX-pad-x,bx=box.maxX+pad-x,az=box.minZ-pad-z,bz=box.maxZ+pad-z
      if((!dx&&(ax>0||bx<0))||(!dz&&(az>0||bz<0)))return
      const enterX=dx?(dx>0?ax:bx)/dx:-Infinity,exitX=dx?(dx>0?bx:ax)/dx:Infinity
      const enterZ=dz?(dz>0?az:bz)/dz:-Infinity,exitZ=dz?(dz>0?bz:az)/dz:Infinity
      const enter=Math.max(enterX,enterZ)
      if(enter>=0&&enter<=Math.min(t,exitX,exitZ))t=enter
    })
    eye.x=x+dx*t
    eye.z=z+dz*t
    return eye
  }
  strike(hit,car,closingSpeed){
    const obj=hit.object,body=fixtures[obj.kind]
    if(!body||obj.fallen||closingSpeed<body.breakSpeed)return Infinity

    // A long rail hinges along its base. Poles and trees fall away from
    // the hit, pulled along slightly by the passing car on a sideswipe.
    let dx=hit.nx*closingSpeed+.28*car.vx,dz=hit.nz*closingSpeed+.28*car.vz
    if(obj.kind==='rail'){
      if(obj.spec.width>obj.spec.length){dx=0;dz=Math.sign(obj.z-car.z)||1}
      else{dz=0;dx=Math.sign(obj.x-car.x)||1}
    }
    const norm=Math.hypot(dx,dz)
    if(!norm)return Infinity
    dx/=norm
    dz/=norm
    const {x,z,height:h}=obj
    if(obj.kind==='lamp'||obj.kind==='signal'){
      const fall=shear(this,obj,car,closingSpeed,dx,dz)
      dx=fall.dx
      dz=fall.dz
      obj.limit=fall.limit
    }else{
      const tip=this.clipCamera(obj,{x:x+dx*h,z:z+dz*h})
      obj.limit=Math.asin(Math.min(1,Math.hypot(tip.x-x,tip.z-z)/h))
    }
    // A vending machine hit squarely against its wall has nowhere to go.
    if(obj.limit<.15)return Infinity
    obj.foot=(Math.abs(dx)*obj.spec.width+Math.abs(dz)*obj.spec.length)*.5
    obj.dx=dx
    obj.dz=dz
    obj.fallen=true
    this.broken.push(obj)
    this.moving.add(obj)
    for(const piece of obj.pieces){
      const {position,first,count}=piece
      const v=piece.rest=position.array.slice(3*first,3*(first+count))
      for(let i=0;i<v.length;i+=3){
        const reach=(v[i]-x)*dx+(v[i+2]-z)*dz-obj.foot
        if(reach>0&&v[i+1]>h*.5)obj.limit=Math.min(obj.limit,Math.atan2(v[i+1]-.15,reach))
      }
    }
    // Approximate each fixture as a rod with I = m h²/3. After the
    // base shears, the lever acts between bumper and centre of mass.
    const lever=obj.slide?h*.45:Math.min(h*.6,car.spec.height*.5)
    obj.rate=Math.min(8,3*closingSpeed*lever/(h*h))
    obj.angle=0
    return body.mass
  }
  step(dt){
    for(const obj of this.moving){
      const sliding=obj.slide&&slideFoot(obj.slide,dt)
      obj.rate+=1.5*9.81/obj.height*Math.sin(obj.angle)*dt
      obj.angle+=obj.rate*dt
      if(obj.angle>=obj.limit){
        obj.angle=obj.limit
        obj.rate*=-.15
        // Clip the rebound to the available swing before crossing vertical.
        const energy=3*9.81*(1-Math.cos(obj.angle))/obj.height
        if(obj.rate>-.18||obj.rate*obj.rate>=energy){
          obj.rate=0
          if(!sliding)this.moving.delete(obj)
        }
      }
      pose(obj)
    }
  }
  reset(){
    for(const obj of this.broken){
      obj.fallen=false
      obj.slide=null
      for(const piece of obj.pieces){
        const {position,rest,first,count}=piece
        position.array.set(rest,first*3)
        changed(position,first,count)
        piece.rest=null
      }
    }
    this.broken.length=0
    this.moving.clear()
  }
}

// Rotate in the vertical plane of the impulse about the far edge of
// the footing. Always work from the original vertices, never last frame.
function pose({x,z,dx,dz,foot,angle,pieces,slide}){
  const c=Math.cos(angle),s=Math.sin(angle)
  const ox=slide?.x??0,oy=slide?.y??0,oz=slide?.z??0
  for(const {position,rest,first,count} of pieces){
    for(let i=0;i<count;i++){
      const u=rest[3*i],h=rest[3*i+1]-.15,v=rest[3*i+2]
      const along=dx*(u-x)+dz*(v-z)-foot
      const move=(c-1)*along+s*h
      position.setXYZ(first+i,u+ox+dx*move,.15+oy+h*c-along*s,v+oz+dz*move)
    }
    changed(position,first,count)
  }
}

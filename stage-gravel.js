import * as T from 'three'
import {randomSequence} from './scenery.js'
import {aggregatePixels,tirePrintPixels} from './aggregate.js'
import {changed} from './buffer-updates.js'

// One prelit colour + height tile. Performance uses just the prelit sample.
// Use the surface derivatives to project the eye into the winding road's
// local UV frame, including on grades. Fade before subpixel details shimmer.
export function gravelMap(road,random) {
  const {size,pixels}=aggregatePixels(road,random)
  return tile(pixels,size,size)
}

function tile(pixels,width,height) {
  const map=new T.DataTexture(pixels,width,height)
  map.wrapS=map.wrapT=T.RepeatWrapping
  map.colorSpace=T.SRGBColorSpace
  map.generateMipmaps=true
  map.minFilter=T.LinearMipmapLinearFilter
  map.magFilter=T.LinearFilter
  map.anisotropy=4
  map.needsUpdate=true
  return map
}

export function reliefShader(detail) {
  return shader=>{
    shader.uniforms.gravelDetail=detail
    const varying='varying vec3 gravelPosition;\n'
    shader.vertexShader=varying+shader.vertexShader.replace('#include <begin_vertex>',
      '#include <begin_vertex>\ngravelPosition=position;')
    shader.fragmentShader=varying+'uniform bool gravelDetail;\n'+shader.fragmentShader.replace('#include <map_fragment>',`
      vec2 uv=vMapUv, dx=dFdx(uv), dy=dFdy(uv);
      vec3 eye=cameraPosition-gravelPosition;
      vec3 a=dFdx(gravelPosition), b=dFdy(gravelPosition);
      float fade=1.-smoothstep(8.,26.,length(eye));
      if(gravelDetail && fade>0.){
        vec3 n=normalize(cross(a,b));
        vec3 u=cross(b,n), v=cross(n,a);
        vec2 slope=(dx*dot(u,eye)+dy*dot(v,eye))/max(1e-8,dot(a,u)*max(abs(dot(eye,n)),.24*length(eye)));
        float h=textureLod(map,uv,1.5).a-.5;
        float next=textureLod(map,uv+slope*h*.10,1.).a-.5;
        uv+=slope*(h+next)*.05*fade;
      }
      diffuseColor.rgb*=textureGrad(map,uv,dx,dy).rgb;
    `)
  }
}

// One faceted pebble with a dark skirt at its base. No shadow maps or
// individual draw calls. Transform a bounded pool as road cells enter view.
function stoneMesh(count) {
  const geo=new T.IcosahedronGeometry(1,0)
  const pos=geo.attributes.position, colors=[]
  for(let i=0;i<pos.count;i+=3) {
    const x=pos.getX(i)+pos.getX(i+1)+pos.getX(i+2)
    const y=pos.getY(i)+pos.getY(i+1)+pos.getY(i+2)
    const z=pos.getZ(i)+pos.getZ(i+1)+pos.getZ(i+2)
    const light=.34+Math.max(0,.37*y-.18*x-.12*z)
    for(let j=i;j<i+3;j++){
      const shade=light*(pos.getY(j)<0?.56:1)
      colors.push(shade,shade,shade)
    }
  }
  geo.setAttribute('color',new T.Float32BufferAttribute(colors,3))
  const mesh=new T.InstancedMesh(geo,new T.MeshBasicMaterial({vertexColors:true}),count)
  mesh.name='Surface gravel'
  mesh.instanceMatrix.setUsage(T.DynamicDrawUsage)
  mesh.frustumCulled=false
  return mesh
}

// Keep a lap of prints without drawing the whole lap in every mirror.
// Allocate short stretches on demand, recycling the oldest one first.
function furrows(scene,surface,lighting) {
  const {pixels,width,height}=tirePrintPixels(randomSequence(6041),surface)
  const capacity=512, limit=64, steps=[0,.18,.27,.73,.82,1]
  const chunks=[], point=new T.Vector3()
  const indices=[]
  for(let i=0;i<capacity;i++)for(let k=0;k<5;k++) {
    const j=i*12+k
    indices.push(j,j+1,j+6,j+6,j+1,j+7)
  }
  const index=new T.Uint16BufferAttribute(indices,1)
  const material=new T.MeshBasicMaterial({map:tile(pixels,width,height),side:T.DoubleSide,transparent:true,
    depthWrite:false,polygonOffset:true,polygonOffsetFactor:-1,polygonOffsetUnits:-1})
  material.forceSinglePass=true
  lighting?.bind(material)
  function createChunk(){
    const geo=new T.BufferGeometry()
    geo.setAttribute('position',new T.BufferAttribute(new Float32Array(capacity*36),3).setUsage(T.DynamicDrawUsage))
    geo.setAttribute('uv',new T.BufferAttribute(new Float32Array(capacity*24),2).setUsage(T.DynamicDrawUsage))
    geo.setIndex(index)
    geo.boundingSphere=new T.Sphere()
    const mesh=new T.Mesh(geo,material)
    mesh.name=surface==='snow'?'Compressed snow':'Displaced dirt'
    scene.add(mesh)
    return mesh
  }
  let cursor=0
  function clear({geometry:geo}){
    geo.setDrawRange(0,0)
    geo.boundingSphere.makeEmpty()
    geo.attributes.position.clearUpdateRanges()
    geo.attributes.uv.clearUpdateRanges()
  }
  // Extend the segment under the wheel in place until it is long enough
  // to keep. Crawling or spinning in one spot costs no extra history.
  function write(from,to,slot) {
    const fresh=slot===undefined
    if(fresh)slot=cursor++
    const id=Math.floor(slot/capacity)%limit
    const chunk=chunks[id]??=createChunk()
    const geo=chunk.geometry, {position:positions,uv}=geo.attributes
    const first=(slot%capacity)*12
    if(!first&&fresh)clear(chunk)
    const offset=Math.floor(from.v)
    let i=first
    for(const q of [from,to]) {
      geo.boundingSphere.expandByPoint(point.set(q.x-.3,q.y,q.z-.3))
      geo.boundingSphere.expandByPoint(point.set(q.x+.3,q.y,q.z+.3))
      for(const u of steps) {
        const d=(u-.5)*q.width
        const h=u===.18?q.left:u===.82?q.right:.004
        positions.setXYZ(i,q.x+q.dx*d,q.y+h+q.dy*d,q.z+q.dz*d)
        uv.setXY(i++,u,q.v-offset)
      }
    }
    changed(positions,first,12)
    changed(uv,first,12)
    geo.setDrawRange(0,Math.max(geo.drawRange.count,(first/12+1)*30))
    return slot
  }
  return {write,
    show(car,live){
      material.color.setHex(car.wetness?0xb9c7d5:0xffffff)
      for(const mesh of chunks){
        const {center,radius}=mesh.geometry.boundingSphere
        mesh.visible=live&&mesh.geometry.drawRange.count>0&&
          (car.x-center.x)**2+(car.z-center.z)**2<(radius+125)**2
      }
    },
    reset(){cursor=0;chunks.forEach(clear)},
    dispose(){
      for(const mesh of chunks){mesh.removeFromParent();mesh.geometry.dispose()}
      material.map.dispose();material.dispose()
    }
  }
}

const clamp=x=>Math.min(1,Math.max(0,x))
const mix=(a,b,t)=>a+(b-a)*t
const palette=[0xb88152,0xe2a971,0x95654b,0xb39478,0x8a5944,0xc47348]
const cellCount=11, perCell=240

export function movingGravel(scene,track,detail,ground,lighting) {
  // The slot index must wrap at the timing line on the same cell.
  const cellsPerLap=Math.round(track.length/(4*cellCount))*cellCount
  const cellWidth=track.length/cellsPerLap
  const printSurface=track.surface??'gravel'
  const grooves=furrows(scene,printSurface,lighting)
  const starts=Array(4)
  let mesh, active, previous
  const cells=Array.from({length:cellCount},()=>({id:-1,stones:[]}))
  const transform=new T.Matrix4(), color=new T.Color()
  function pose(i,r){
    transform.makeRotationY(r.angle)
    transform.scale(r.size)
    transform.setPosition(r.x,r.y+r.lift,r.z)
    mesh.setMatrixAt(i,transform)
  }
  function populate(cell,id,base,count) {
    const random=randomSequence(27149+id*137)
    cell.id=id
    cell.airborne=false
    // Share metre-spaced cross sections. Re-evaluating every bend and
    // grade for each pebble caused spikes when a new row came into view.
    const rows=Array.from({length:5},(_,i)=>track.sample((id+i/4)*cellWidth))
    for(let i=0;i<count;i++) {
      const f=random()*4, j=Math.floor(f), t=f-j, side=random()<.5?-1:1
      const p=rows[j], q=rows[j+1]
      const nx=mix(p.nx,q.nx,t), nz=mix(p.nz,q.nz,t), grade=mix(p.grade,q.grade,t)
      const edge=side<0?mix(p.left,q.left,t):mix(p.right,q.right,t)
      // Spread the same grade of gravel across the whole road.
      const d=side*random()*(edge-.07)
      const r=cell.stones[i]??={size:new T.Vector3()}
      const radius=(.018+.05*random()**2)*.87
      r.size.set(radius,radius*(.36+random()*.48),radius*(.53+random()*.57))
      r.x=mix(p.x,q.x,t)+d*nx;r.z=mix(p.z,q.z,t)+d*nz;r.y=mix(p.baseY,q.baseY,t)+.002
      r.gx=grade*nz;r.gz=-grade*nx
      r.angle=random()*Math.PI*2
      r.lift=r.vx=r.vy=r.vz=0
      r.seed=random()
      mesh.setColorAt(base+i,color.setHex(palette[Math.floor(random()*palette.length)]))
      pose(base+i,r)
    }
    changed(mesh.instanceColor,base,count)
    changed(mesh.instanceMatrix,base,count)
  }

  // A spinning tire scuffs a contact patch even before the car moves.
  // Use tread travel, not engine revs or a stale slip value at a stop.
  function trace(i,from,q,distance) {
    if(!from||distance>=16){
      starts[i]=q
      return
    }
    // Finish a partial segment when a wheel stops or reverses. Otherwise
    // backing up would shorten the print the car just made.
    let start=starts[i]
    const advance=(q.x-from.x)*(from.x-start.x)+(q.z-from.z)*(from.z-start.z)
    if(start.slot!==undefined&&advance<=0)start=starts[i]=from
    const length=Math.hypot(q.x-start.x,q.z-start.z)
    if(length<.025){
      if(!start.scuffed&&Math.abs(q.travel-start.travel)>length+.025){
        const edge=d=>({...q,x:q.x+q.dz*d,z:q.z-q.dx*d,v:q.v+d*.5})
        grooves.write(edge(-.12),edge(.12))
        start.scuffed=true
      }
      return
    }
    start.slot=grooves.write(start,q,start.slot)
    // 64 × 512 segments at half-metre intervals cover over 4 km
    // of continuous four-wheel contact, independent of frame rate.
    if(length>=.5)starts[i]=q
  }

  // Swept wheel paths avoid gaps at high speed and low frame rates.
  function sweep(car,road) {
    const c=Math.cos(car.yaw), s=Math.sin(car.yaw)
    const wheels=car.suspension.centers.map(({across,along},i)=>{
      if(car.suspension.normal[i]<=0)return null
      const surface=car.tireContacts[i]?.surface
      if(surface!==printSurface)return null
      const x=car.x+c*across-s*along, z=car.z-s*across-c*along
      const v=previous?.[i]
      const travel=i<2?car.frontSpin*(car.spec.frontWheelRadius??car.spec.wheelRadius):car.rearSpin*car.spec.wheelRadius
      if(v&&x===v.x&&z===v.z){
        const stamped=starts[i].scuffed&&starts[i].slot===undefined
        if(travel===v.travel||stamped)return v
      }
      const p=track.locate(x,z,road.index,true)
      if(p.surface!==surface||Math.abs(p.lateral)>p.barrier)return null
      const a=car.yaw+(i<2?car.steering:car.rearSteering)
      const dx=Math.cos(a), dz=-Math.sin(a)
      const length=v?Math.hypot(x-v.x,z-v.z):0
      const slip=(i<2?car.frontSlip:car.rearSlip)??0
      // Small asymmetric piles. Let each side rise independently and
      // expose more loose grains when a tire scrubs across the surface.
      const pile=.006+.014*slip
      const y=ground?.height(x,z,p.baseY)??p.baseY??0
      const q={x,z,y,dx,dz,dy:(p.grade??0)*(p.nz*dx-p.nx*dz),slip,travel,
        left:.004+pile*(.55+.45*Math.sin(x*9+z*13)),
        right:.004+pile*(.55+.45*Math.cos(x*15-z*8)),
        width:.48+.024*Math.cos(x*6+z*7)+.04*slip,
        v:(v?.v??i*.37)+length*.5}
      trace(i,v,q,length)
      return q
    })
    const old=previous
    previous=wheels
    return old
  }

  function disturb(r,wheels,dt,speed){
    if(!r.lift && wheels){
      for(let i=0;i<4;i++) {
        const a=wheels[i], b=previous[i]
        if(!a||!b||a===b)continue
        const dx=b.x-a.x,dz=b.z-a.z, ll=dx*dx+dz*dz
        if(ll>=256)continue
        // A rotating tire can kick a stone under a stationary hub.
        const t=ll?clamp(((r.x-a.x)*dx+(r.z-a.z)*dz)/ll):0
        const x=r.x-a.x-dx*t, z=r.z-a.z-dz*t
        if(x*x+z*z>.035)continue
        const side=x*b.dx+z*b.dz<0?-1:1
        const kick=(.52+r.seed*.68+b.slip*.8)*(.48+.52*clamp(speed/13))
        r.vy=kick*1.12
        r.vx=kick*(side*b.dx+.36*b.dz)
        r.vz=kick*(side*b.dz-.36*b.dx)
        break
      }
    }
    if(!r.vy&&!r.lift)return false
    r.x+=dt*r.vx;r.z+=dt*r.vz
    r.y+=dt*(r.gx*r.vx+r.gz*r.vz)
    r.angle+=dt*(r.vx+r.vz)*8
    r.lift+=dt*(r.vy-4.905*dt)
    r.vy-=9.81*dt
    if(r.lift<=0)r.lift=r.vy=0
    return true
  }

  function reset(){
    previous=null
    for(const cell of cells)cell.id=-1
    grooves.reset()
  }
  function update(car,dt,quality,economy,live) {
    const road=car.suspension.road
    const old=live&&road?sweep(car,road):null
    if(!live||!road)previous=null
    grooves.show(car,live)
    if(track.surface!=='dirt')return
    const max=quality==='max'&&live
    const level=max?2:quality==='performance'||economy?0:1
    detail.value=level>0
    if(active!==level){
      for(const cell of cells)cell.id=-1
      active=level
    }
    if(mesh)mesh.visible=level>0
    if(!level||!road)return
    if(!mesh){
      mesh=stoneMesh(cellCount*perCell)
      lighting?.bind(mesh.material)
      scene.add(mesh)
    }
    const count=max?perCell:perCell/2
    mesh.count=count*cellCount
    // Cull whole cells outside the swept path, but let airborne stones
    // finish their arcs even after the player has left a cell.
    const reach=car.suspension.reach+Math.min(16,dt*car.speed)+.6
    const radius=Math.ceil(reach*1.5/cellWidth)
    for(let k=0;k<cellCount;k++) {
      const id=(Math.floor(road.s/cellWidth)+k-5+cellsPerLap)%cellsPerLap
      const index=id%cellCount, cell=cells[index], base=index*count
      if(cell.id!==id)populate(cell,id,base,count)
      if(!max||(!cell.airborne&&Math.abs(k-5)>radius))continue
      cell.airborne=false
      let first=count,last=-1
      for(let i=0;i<count;i++){
        const r=cell.stones[i]
        if(!r.lift&&(Math.abs(r.x-car.x)>reach||Math.abs(r.z-car.z)>reach))continue
        if(disturb(r,old,Math.min(.1,dt),car.speed)){
          pose(base+i,r)
          if(r.lift)cell.airborne=true
          first=Math.min(first,i)
          last=i
        }
      }
      if(last>=first)changed(mesh.instanceMatrix,base+first,last-first+1)
    }
  }
  return {update,reset,dispose(){
    grooves.dispose()
    if(mesh){
      mesh.removeFromParent()
      mesh.geometry.dispose();mesh.material.dispose()
      mesh.dispose()
    }
  }}
}

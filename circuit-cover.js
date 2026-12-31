import {DoubleSide} from './vendor/three.core.min.js'

// Use only solid, vertical rectangles from the actual indexed triangles.
// In particular, a shop window, a gap between buildings, or the space
// under a raised grandstand is not a solid box.
function rectangles({attributes:{position,uv},index},facades){
  const walls=[],p=position.array,v=index.array
  for(let i=0;i+5<v.length;i+=6){
    const a=3*v[i],b=3*v[i+1],c=3*v[i+2],d=3*v[i+5]
    if(p[c+1]-p[a+1]<2||v[i]!==v[i+3]||v[i+2]!==v[i+4])continue
    if(p[a+1]!==p[b+1]||p[c+1]!==p[d+1]||p[a]!==p[d]||p[a+2]!==p[d+2]||
       p[b]!==p[c]||p[b+2]!==p[c+2])continue
    // The bottom row of the Monaco atlas includes cut-out balcony railings.
    // Only accept the three fully painted rows of walls and shop fronts.
    if(facades&&(uv.getY(v[i])<32||uv.getY(v[i+1])<32||uv.getY(v[i+2])<32||uv.getY(v[i+5])<32))continue
    const dx=p[b]-p[a],dz=p[b+2]-p[a+2]
    if(dx*dx+dz*dz<16)continue
    const width=Math.sqrt(dx*dx+dz*dz),nx=dz/width,nz=-dx/width
    // Stay inside both ends, including when the camera is almost edge-on.
    walls.push({ax:p[a]-nz*.06,az:p[a+2]+nx*.06,bx:p[b]+nz*.06,bz:p[b+2]-nx*.06,
      bottom:p[a+1]+.08,top:p[c+1]-.08,nx,nz})
  }
  return walls
}

const bins=1024,scale=bins/(2*Math.PI),mask=bins-1
const cos=Float64Array.from({length:bins},(_,i)=>Math.cos(i/scale))
const sin=Float64Array.from({length:bins},(_,i)=>Math.sin(i/scale))

// For each horizontal ray interval, record a wall that spans the whole
// interval, its farthest edge and the vertical angles guaranteed solid.
// This is view-local. Shadow maps and reflection probes keep all casters.
export function circuitCover(scene,meshes){
  const tiles=[]
  for(const key of ['props','city','paddock','masonry','gallery','rampart']){
    const root=meshes[key]
    if(!root||root.material.userData.vertexMotion||root.material.userData.motionMargin)continue
    const facades=key==='city'
    root.traverse(mesh=>{
      if(!mesh.geometry.boundingBox)return
      const walls=rectangles(mesh.geometry,facades)
      if(walls.length)tiles.push({mesh,root,walls,facades})
    })
  }
  const depth=new Float64Array(bins),high=new Float64Array(bins),low=new Float64Array(bins)
  let x,y,z,clip,used
  function block({ax,az,bx,bz,bottom,top,nx,nz}){
    if(bottom>=y||top<=y)return
    ax-=x;az-=z;bx-=x;bz-=z
    const k=nx*ax+nz*az
    if(Math.abs(k)<clip||Math.abs(k)>180)return
    let a=Math.atan2(az,ax)*scale,b=Math.atan2(bz,bx)*scale
    if(a-b>bins/2)b+=bins
    if(b-a>bins/2)a+=bins
    const first=Math.ceil(Math.min(a,b)),last=Math.floor(Math.max(a,b))
    if(first>=last)return
    let t=k/(nx*cos[first&mask]+nz*sin[first&mask])
    for(let i=first;i<last;i++){
      const j=i&mask,next=(i+1)&mask
      const end=k/(nx*cos[next]+nz*sin[next])
      // Distance to a plane reaches its maximum at one of the two rays.
      const far=Math.max(t,end)+.12
      t=end
      if(depth[j]<=far)continue
      used=true
      depth[j]=far
      high[j]=(top-y)/far
      low[j]=(bottom-y)/far
    }
  }
  function occluded(dx,dz,r,minY,maxY){
    const d=Math.sqrt(dx*dx+dz*dz),first=d-r
    if(first<=clip)return false
    const angle=Math.atan2(dz,dx)*scale,mid=Math.floor(angle)&mask
    if(depth[mid]>=first)return false
    const top=Math.max(0,maxY-y)/first,bottom=Math.min(0,minY-y)/first
    if(high[mid]<=top||low[mid]>=bottom)return false
    const spread=Math.asin(r/d)*scale
    const end=Math.ceil(angle+spread)
    for(let i=Math.floor(angle-spread);i<end;i++){
      const j=i&mask
      if(depth[j]>=first||high[j]<=top||low[j]>=bottom)return false
    }
    return true
  }
  function hidden({center,radius}){
    const r=radius+.1
    return occluded(center.x-x,center.z-z,r,center.y-r,center.y+r)
  }
  // Long, low blocks of barriers are much flatter than their enclosing
  // sphere. Use the exact vertical extent, including the motion margin.
  hidden.box=({min,max})=>{
    const hx=(max.x-min.x)*.5,hz=(max.z-min.z)*.5
    return occluded(min.x+hx-x,min.z+hz-z,Math.sqrt(hx*hx+hz*hz)+.1,min.y-.1,max.y+.1)
  }
  return (camera,frustum)=>{
    if(!camera?.isPerspectiveCamera||scene.overrideMaterial)return
    const e=camera.matrixWorld.elements,p=camera.projectionMatrix.elements
    if(p[2]||p[6])return // oblique clip plane
    x=e[12];y=e[13];z=e[14]
    clip=Math.max(2,camera.near*Math.hypot(1,(1+Math.abs(p[8]))/p[0],(1+Math.abs(p[9]))/p[5])+.2)
    depth.fill(Infinity)
    used=false
    for(const {mesh,root,walls,facades} of tiles){
      const m=mesh.material
      if(!root.visible||!mesh.visible||!mesh.layers.test(camera.layers)||!m.visible||!m.depthWrite||
        !m.depthTest||m.side!==DoubleSide||m.transparent||m.wireframe||m.alphaMap||
        m.alphaTest>(facades?.38:0)||m.clippingPlanes?.length)continue
      const sphere=mesh.geometry.boundingSphere
      const dx=sphere.center.x-x,dz=sphere.center.z-z
      if(dx*dx+dz*dz>(180+sphere.radius)**2||!frustum.intersectsBox(mesh.geometry.boundingBox))continue
      for(const wall of walls)block(wall)
    }
    return used?hidden:undefined
  }
}

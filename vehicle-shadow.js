// The light-space silhouette belongs to the rig. Intersect it with the
// current road, kerbs and runoff for every driving and replay camera.
import * as T from './vendor/three.core.min.js'
import {createShadowClipper} from './shadow-clip.js'
import {createShadowProfile} from './shadow-profile.js'

const turn=(a,b,c)=>(b.x-a.x)*(c.z-a.z)-(b.z-a.z)*(c.x-a.x)
const order=(a,b)=>a.x-b.x||a.z-b.z

function outline(points,hull){
  points.sort(order)
  hull.length=0
  for(let pass=0;pass<2;pass++){
    const start=hull.length
    for(let i=0;i<points.length;i++){
      const p=points[pass?points.length-1-i:i]
      while(hull.length>=start+2&&turn(hull[hull.length-2],hull[hull.length-1],p)<=0)hull.pop()
      hull.push(p)
    }
    hull.pop()
  }
}

// A nearby opponent fades into its contact shadow across the last 8 m.
export function rivalSunStrength(distanceSq,economy){
  const end=economy?22:40
  return 1-T.MathUtils.smoothstep(distanceSq,(end-8)**2,end**2)
}

// Clip the silhouette in light space. On each receiver triangle both its
// height and the feather opacity interpolate linearly in those coordinates.
function castGeometry(maxPoints){
  const geometry=new T.BufferGeometry(),clip=createShadowClipper()
  geometry.boundingSphere=new T.Sphere(new T.Vector3(),0)
  geometry.setDrawRange(0,0)
  let positions,colors,count=0,radiusSq=0
  function reserve(size){
    const xyz=new Float32Array(size*3),rgba=new Uint8Array(size*4).fill(255)
    if(positions){
      xyz.set(positions.array);rgba.set(colors.array)
      geometry.dispose()
    }
    positions=new T.BufferAttribute(xyz,3).setUsage(T.DynamicDrawUsage)
    colors=new T.BufferAttribute(rgba,4,true).setUsage(T.DynamicDrawUsage)
    geometry.setAttribute('position',positions);geometry.setAttribute('color',colors)
  }
  reserve(768)
  const inner=[],outer=Array.from({length:maxPoints},()=>({x:0,z:0}))
  const inside=outer.map(()=>({x:0,z:0})),strip=Array(4)
  return {geometry,draw(hull,car,base,gx,gz,dx,dz,ground){
    let cx=0,cz=0,loX=Infinity,loZ=Infinity,hiX=-Infinity,hiZ=-Infinity
    for(const p of hull){cx+=p.x;cz+=p.z}
    cx/=hull.length;cz/=hull.length
    // Homothetic polygons keep every feather strip convex through turns.
    let radius=.35
    for(const p of hull)radius=Math.max(radius,Math.hypot(p.x-cx,p.z-cz))
    const feather=.035/radius
    inner.length=hull.length
    for(let i=0;i<hull.length;i++){
      const p=hull[i],x=p.x-cx,z=p.z-cz
      const a=inner[i]=inside[i],b=outer[i]
      a.x=p.x-feather*x;a.z=p.z-feather*z;b.x=p.x+feather*x;b.z=p.z+feather*z
      loX=Math.min(loX,b.x);hiX=Math.max(hiX,b.x);loZ=Math.min(loZ,b.z);hiZ=Math.max(hiZ,b.z)
    }
    count=0;radiusSq=0
    let ax,az,ay,slopeX,slopeZ,edgeX,edgeZ,edgeOffset
    function emit(qx,qz){
      const h=ay+(qx-ax)*slopeX+(qz-az)*slopeZ
      const x=qx-dx*h,z=qz-dz*h
      if(count===positions.count)reserve(2*count)
      positions.setXYZ(count,x,h+.0008,z)
      colors.array[4*count+3]=Math.round(255*Math.max(0,Math.min(1,edgeX*qx+edgeZ*qz+edgeOffset)))
      count++;radiusSq=Math.max(radiusSq,x*x+h*h+z*z)
    }
    // Allow for lateral displacement from our horizontal reference plane
    // on steep roads. Reject other levels of a switchback before clipping.
    const reach=Math.max(Math.abs(loX),Math.abs(hiX),Math.abs(loZ),Math.abs(hiZ))
    const heightRange=(reach*(Math.abs(gx)+Math.abs(gz))+.40)/Math.max(.15,1+gx*dx+gz*dz)
    ground.visit(car.x+loX-Math.abs(dx)*heightRange,car.z+loZ-Math.abs(dz)*heightRange,
      car.x+hiX+Math.abs(dx)*heightRange,car.z+hiZ+Math.abs(dz)*heightRange,
      (x0,y0,z0,x1,y1,z1,x2,y2,z2)=>{
        if(Math.min(y0,y1,y2)>base+heightRange||Math.max(y0,y1,y2)<base-heightRange)return
        ay=y0-base;ax=x0-car.x+dx*ay;az=z0-car.z+dz*ay
        const by=y1-base,cy=y2-base,bx=x1-car.x+dx*by,bz=z1-car.z+dz*by,
          ex=x2-car.x+dx*cy,ez=z2-car.z+dz*cy
        const minX=Math.min(ax,bx,ex),maxX=Math.max(ax,bx,ex),minZ=Math.min(az,bz,ez),maxZ=Math.max(az,bz,ez)
        if(minX>hiX||maxX<loX||minZ>hiZ||maxZ<loZ)return
        const det=(bx-ax)*(ez-az)-(bz-az)*(ex-ax)
        if(Math.abs(det)<1e-7)return
        slopeX=((by-ay)*(ez-az)-(cy-ay)*(bz-az))/det
        slopeZ=((cy-ay)*(bx-ax)-(by-ay)*(ex-ax))/det
        edgeX=edgeZ=0;edgeOffset=1
        clip.triangle(ax,az,bx,bz,ex,ez,inner,emit)
        for(let i=0;i<inner.length;i++){
          const j=(i+1)%inner.length,a=inner[i],b=inner[j],c=outer[j],d=outer[i]
          if(Math.min(a.x,b.x,c.x,d.x)>maxX||Math.max(a.x,b.x,c.x,d.x)<minX||
            Math.min(a.z,b.z,c.z,d.z)>maxZ||Math.max(a.z,b.z,c.z,d.z)<minZ)continue
          const nx=b.z-a.z,nz=a.x-b.x,span=nx*(d.x-a.x)+nz*(d.z-a.z)
          if(Math.abs(span)<1e-10)continue
          edgeX=-nx/span;edgeZ=-nz/span;edgeOffset=1-edgeX*a.x-edgeZ*a.z
          strip[0]=a;strip[1]=b;strip[2]=c;strip[3]=d
          clip.triangle(ax,az,bx,bz,ex,ez,strip,emit)
        }
      })
    geometry.setDrawRange(0,count)
    geometry.boundingSphere.radius=Math.sqrt(radiusSq)+.002
    for(const attr of [positions,colors]){
      attr.clearUpdateRanges();attr.addUpdateRange(0,count*attr.itemSize);attr.needsUpdate=true
    }
  }}
}

export function sunShadow(view,{rigid=false,basis=view.root,profile=createShadowProfile(view),anchor}={}){
  const point=new T.Vector3()
  const source=s=>{
    if(s.point)return point.copy(s.point)
    return point.fromBufferAttribute(s.mesh.geometry.attributes.position,s.index)
  }
  // Rivals animate simplified shells whose wheel and body transforms differ
  // between camera passes. Capture their exterior once in vehicle space.
  view.root.updateWorldMatrix(true,true)
  const inverse=basis.matrixWorld.clone().invert()
  const fixed=rigid?profile.map(s=>source(s).applyMatrix4(s.mesh.matrixWorld).applyMatrix4(inverse).clone()):null
  const owners=[...new Set(profile.map(s=>s.mesh))]
  const samples=profile.map(()=>({x:0,z:0}))
  const sorted=samples.slice(),hull=[]
  const cast=castGeometry(profile.length),{geometry}=cast
  const material=new T.MeshBasicMaterial({color:0x111927,transparent:true,opacity:.34,
    side:T.DoubleSide,vertexColors:true,depthWrite:false,polygonOffset:true,polygonOffsetFactor:-1,polygonOffsetUnits:-1})
  material.forceSinglePass=true
  const mesh=new T.Mesh(geometry,material)
  const worldAt=new T.Matrix4()
  if(anchor){
    anchor.add(mesh)
    mesh.matrixAutoUpdate=false
  }
  mesh.name='Vehicle sun shadow'
  mesh.renderOrder=.5
  return {mesh,pose(car,track,root=view.root,strength=1){
    mesh.visible=!car.wetness&&strength>0
    if(!mesh.visible)return
    material.opacity=.34*strength
    const road=car.suspension?.road??car.road,base=road?.baseY??0
    const grade=road?.grade??0,gx=grade*(road?.nz??0),gz=-grade*(road?.nx??0)
    const light=track.sunDirection,dx=-light.x/light.y,dz=-light.z/light.y
    if(rigid)root.updateWorldMatrix(true,false)
    else for(const owner of owners)owner.updateWorldMatrix(true,false)
    if(anchor){
      // The contact patch owns rival visibility in every camera pass. Cancel
      // its ground-plane rotation; the sun vertices use world X/Z axes.
      anchor.updateWorldMatrix(true,false)
      mesh.matrix.copy(anchor.matrixWorld).invert().multiply(worldAt.makeTranslation(car.x,base,car.z))
      mesh.matrixWorldNeedsUpdate=true
    }else mesh.position.set(car.x,base,car.z)
    for(let i=0;i<profile.length;i++){
      if(rigid)point.copy(fixed[i]).applyMatrix4(root.matrixWorld)
      else source(profile[i]).applyMatrix4(profile[i].mesh.matrixWorld)
      const x=point.x-car.x,z=point.z-car.z
      const fall=point.y-base
      samples[i].x=x+dx*fall;samples[i].z=z+dz*fall
    }
    outline(sorted,hull)
    if(hull.length<3){mesh.visible=false;return}
    cast.draw(hull,car,base,gx,gz,dx,dz,track.shadowGround)
  },dispose(){
    mesh.removeFromParent();geometry.dispose();material.dispose()
  }}
}

// The studio and on-track contact patches share vehicle dimensions and rig
// axle centres. AI cars can share the texture while draping their own mesh.
export function contactShadow(spec,centers,sharedMaterial) {
  const width=spec.width*1.55,length=spec.length*1.26
  let material=sharedMaterial
  if(!material){
    const canvas=document.createElement('canvas')
    canvas.width=128;canvas.height=256
    const ctx=canvas.getContext('2d')
    for(const [blur,inset,alpha] of [[8,.15,.45],[4,.21,.58]]){
      ctx.filter='blur('+blur+'px)'
      ctx.fillStyle='rgba(0,0,0,'+alpha+')'
      ctx.beginPath()
      ctx.roundRect(inset*128,30,128*(1-2*inset),196,18)
      ctx.fill()
    }
    ctx.filter='blur(1.8px)';ctx.fillStyle='rgba(0,0,0,.88)'
    for(const {across,along} of centers){
      ctx.beginPath()
      ctx.ellipse(128*(.5+across/width),256*(.5-along/length),
        128*.14/width,256*.17/length,0,0,2*Math.PI)
      ctx.fill()
    }
    material=new T.MeshBasicMaterial({map:new T.CanvasTexture(canvas),vertexColors:true,transparent:true,depthWrite:false,
      polygonOffset:true,polygonOffsetFactor:-1,polygonOffsetUnits:-1})
  }
  const plane=new T.PlaneGeometry(width,length,10,18)
  const vertices=plane.attributes.position.setUsage(T.DynamicDrawUsage)
  // The material is shared between rivals. Fade each contact patch on
  // its own mesh and leave the directional shadow on the ground.
  const tint=new T.BufferAttribute(new Uint8Array(vertices.count*4).fill(255),4,true)
  plane.setAttribute('color',tint)
  const shadow=new T.Mesh(plane,material)
  shadow.rotation.x=-Math.PI/2;shadow.position.y=.01
  shadow.renderOrder=1
  let lastTrack,lastX,lastZ,lastYaw,lastY,lastGx,lastGz
  shadow.pose=(car,ride,track)=>{
    const alpha=Math.round(255/(1+5*(ride.clearance??0)))
    if(tint.array[3]!==alpha){
      for(let i=3;i<tint.array.length;i+=4)tint.array[i]=alpha
      tint.needsUpdate=true
    }
    const road=ride.road,base=road?.baseY??0,grade=road?.grade??0
    const gx=grade*(road?.nz??0),gz=-grade*(road?.nx??0)
    if(track===lastTrack&&car.x===lastX&&car.z===lastZ&&car.yaw===lastYaw&&
        base===lastY&&gx===lastGx&&gz===lastGz)return
    lastTrack=track;lastX=car.x;lastZ=car.z;lastYaw=car.yaw
    lastY=base;lastGx=gx;lastGz=gz
    shadow.position.set(car.x,base+.01,car.z)
    shadow.rotation.set(-Math.PI/2,car.yaw,0,'YXZ')
    const c=Math.cos(car.yaw),s=Math.sin(car.yaw)
    for(let i=0;i<vertices.count;i++){
      const x=vertices.getX(i),z=-vertices.getY(i)
      const dx=c*x+s*z,dz=c*z-s*x
      vertices.setZ(i,track.shadowGround.height(car.x+dx,car.z+dz,base+gx*dx+gz*dz)-base)
    }
    vertices.needsUpdate=true
  }
  return shadow
}

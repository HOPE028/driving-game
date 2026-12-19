// node tests/shadows-benchmark.mjs [--baseline /path/to/ddc16ef]
// CPU geometry benchmark on Node 24. Real GLBs, suspension and road cross
// sections. Canvas painting, bitmap decoding, WebGL and frame pacing are omitted.
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {registerHooks} from 'node:module'
import {resolve} from 'node:path'
import {pathToFileURL} from 'node:url'

const assets=new URL('../',import.meta.url)
const baseline=process.argv[2]==='--baseline'
const root=baseline?pathToFileURL(resolve(process.argv[3])+'/'):assets
const fromGame=name=>import(new URL(name+'.js',root))
registerHooks({resolve(id,context,next){
  return next(id==='three'?new URL('vendor/three.module.min.js',root).href:id,context)
}})
const noop=()=>{}
globalThis.self=globalThis
globalThis.createImageBitmap=async()=>({width:1,height:1,close:noop})
globalThis.Path2D=class {lineTo(){} closePath(){}}
const gradient=()=>({addColorStop:noop})
globalThis.document={createElement(name){
  assert.equal(name,'canvas')
  const canvas={}
  const ctx=new Proxy({canvas,createRadialGradient:gradient,createLinearGradient:gradient,
    measureText:text=>({width:8*text.length})},{
    get:(obj,key)=>obj[key]??noop
  })
  canvas.getContext=()=>ctx
  return canvas
}}

const {CARS}=await fromGame('cars')
const {Vehicle}=await fromGame('physics')
const {layoutFor}=await fromGame('layout')
const {RideMotion}=await fromGame('motion')
const {drivingCamera}=await fromGame('cameras')
const {Batch}=await fromGame('scenery')
const {loadVehicle,contactShadow}=await fromGame('vehicle-view')
const {PerspectiveCamera,Vector3}=await fromGame('vendor/three.module.min')
const {sunShadow,rivalSunStrength}=await fromGame(baseline?'optics':'vehicle-shadow')
// Use one ground oracle for measurements on either revision.
const {createShadowGround}=await import(new URL('shadow-ground.js',assets))
const sunDirection=baseline?null:(await fromGame('effects')).sunDirection

// Build just the moving footprint's neighbourhood to keep the benchmark
// small. Match the diagonals of the rendered grade and raised kerb.
function roadPatch(track,index){
  const batches={road:new Batch('road'),paint:new Batch('kerb'),grit:new Batch('gravel'),grass:new Batch('verge')}
  const along=(p,x,y)=>[p.x+p.nx*x,(p.baseY??0)+y,p.z+p.nz*x]
  const {centerline:line,verge}=track
  for(let i=index-18;i<=index+18;i++){
    const n=(i+line.length)%line.length,a=line[n],b=line[(n+1)%line.length]
    const spans=a.baseY==null?1:4
    for(let j=0;j<spans;j++){
      const l=2*j/spans-1,r=2*(j+1)/spans-1
      const aw=a.halfWidth+verge.shoulder,bw=b.halfWidth+verge.shoulder
      batches.road.quad(along(a,l*aw,0),along(a,r*aw,0),along(b,r*bw,0),along(b,l*bw,0))
    }
    for(const side of [-1,1]){
      const end=side===1?'right':'left'
      const stripQuad=(batch,left,right,height)=>batch.quad(
        along(a,side*(a.halfWidth+left),height),along(b,side*(b.halfWidth+left),height),
        along(b,side*(b.halfWidth+right),height),along(a,side*(a.halfWidth+right),height))
      batches.grass.quad(along(a,side*a.halfWidth,-.032),along(b,side*b.halfWidth,-.032),
        along(b,side*b[end],-.032),along(a,side*a[end],-.032))
      stripQuad(batches.paint,-.15,.01,.002)
      if(track.gravel(a.s,side))batches.grit.quad(
        along(a,side*(a.halfWidth+verge.gravelStart),-.01),along(b,side*(b.halfWidth+verge.gravelStart),-.01),
        along(b,side*b[end],-.01),along(a,side*a[end],-.01))

      const strip=track.kerbStrip(n,side)
      if(!strip)continue
      stripQuad(batches.paint,verge.kerbEnd,verge.drainEnd,0)
      const lift=(row,p)=>row.map(([x,y,z])=>[x,y+(p.baseY??0),z])
      const c=lift(strip.start,a),d=lift(strip.end,b)
      for(let k=0;k<c.length-1;k++)batches.paint.quad(c[k],d[k],d[k+1],c[k+1])
    }
  }
  return createShadowGround(batches)
}

// Compare the shadow extent in 16 ground-plane directions with an exhaustive
// projection of the prepared exterior and wheels. Only valid on level ground.
function extentError(view,sun,light){
  const axes=Array.from({length:16},(_,i)=>[Math.sin(i*Math.PI/8),Math.cos(i*Math.PI/8)])
  const reference=axes.map(()=>-Infinity),actual=reference.slice(),p=new Vector3()
  view.root.updateMatrixWorld(true)
  const extend=(values,x,z)=>axes.forEach(([dx,dz],i)=>{values[i]=Math.max(values[i],x*dx+z*dz)})
  view.model.traverse(mesh=>{
    if(!mesh.isMesh||!(/^(Body_|Wheel)/.test(mesh.name)||mesh.parent.name.startsWith('Wheel')))return
    const attr=mesh.geometry.attributes.position
    for(let i=0;i<attr.count;i++){
      p.fromBufferAttribute(attr,i).applyMatrix4(mesh.matrixWorld)
      extend(reference,p.x-p.y*light.x/light.y,p.z-p.y*light.z/light.y)
    }
  })
  sun.mesh.updateMatrixWorld(true)
  const g=sun.mesh.geometry,a=g.attributes.position,{start,count}=g.drawRange
  const end=Math.min(start+count,g.index?.count??a.count)
  for(let i=start;i<end;i++){
    p.fromBufferAttribute(a,g.index?g.index.getX(i):i).applyMatrix4(sun.mesh.matrixWorld)
    extend(actual,p.x,p.z)
  }
  assert.ok(actual.every(Number.isFinite))
  return Math.max(...actual.map((n,i)=>Math.abs(n-reference[i])))
}

// In light space, a ray hits one sample in each layer. Rasterize the actual
// GLB, rendered shadow and terrain independently. At each sample, the highest
// receiver is visible. Lower cast triangles can correctly hide under a kerb.
function receiverError(view,sun,car,track){
  const step=.08,size=256,half=size/2
  const light=track.sunDirection,dx=-light.x/light.y,dz=-light.z/light.y
  const base=car.suspension.road.baseY??0
  const heights=()=>new Float64Array(size*size).fill(-Infinity)
  const surface=heights(),cast=heights(),body=heights(),v=new Vector3()
  function projected(x,y,z,out){
    const h=y-base
    out.set((x-car.x+dx*h)/step+half,h,(z-car.z+dz*h)/step+half)
  }
  function triangle(a,b,c,layer,alphaA=1,alphaB=1,alphaC=1){
    const bx=b.x-a.x,bz=b.z-a.z,cx=c.x-a.x,cz=c.z-a.z,det=bx*cz-bz*cx
    if(Math.abs(det)<1e-12)return
    const left=Math.max(0,Math.ceil(Math.min(a.x,b.x,c.x)-.5))
    const right=Math.min(size-1,Math.floor(Math.max(a.x,b.x,c.x)-.5))
    const top=Math.max(0,Math.ceil(Math.min(a.z,b.z,c.z)-.5))
    const bottom=Math.min(size-1,Math.floor(Math.max(a.z,b.z,c.z)-.5))
    for(let z=top;z<=bottom;z++)for(let x=left;x<=right;x++){
      const u=((x+.5-a.x)*cz-(z+.5-a.z)*cx)/det,w=(bx*(z+.5-a.z)-bz*(x+.5-a.x))/det
      if(u<0||w<0||u+w>1||(1-u-w)*alphaA+u*alphaB+w*alphaC<.5)continue
      const i=x+z*size
      layer[i]=Math.max(layer[i],a.y+u*(b.y-a.y)+w*(c.y-a.y))
    }
  }
  const corners=[new Vector3(),new Vector3(),new Vector3()]
  track.shadowGround.visit(car.x-16,car.z-16,car.x+16,car.z+16,(data,j)=>{
    for(const corner of corners){
      projected(data[j],data[j+1],data[j+2],corner)
      j+=3
    }
    triangle(...corners,surface)
  })
  function rasterMesh(mesh,layer){
    const geom=mesh.geometry,ix=geom.index,a=geom.attributes.position,{start,count}=geom.drawRange
    const alpha=layer===cast&&geom.attributes.color?.itemSize===4?geom.attributes.color:null
    const points=new Float64Array(a.count*3),end=Math.min(start+count,ix?.count??a.count)
    for(let i=0;i<a.count;i++){
      v.fromBufferAttribute(a,i).applyMatrix4(mesh.matrixWorld)
      projected(v.x,v.y,v.z,v)
      v.toArray(points,i*3)
    }
    for(let i=start;i<end;i+=3){
      for(let k=0;k<3;k++)corners[k].fromArray(points,3*(ix?ix.getX(i+k):i+k))
      if(alpha){
        const opacity=k=>alpha.getW(ix?ix.getX(k):k)
        triangle(...corners,layer,opacity(i),opacity(i+1),opacity(i+2))
      }else triangle(...corners,layer)
    }
  }
  sun.mesh.updateMatrixWorld(true);rasterMesh(sun.mesh,cast)
  view.root.updateMatrixWorld(true)
  view.model.traverse(m=>{
    if(m.isMesh&&(/^(Body_|Wheel)/.test(m.name)||m.parent.name.startsWith('Wheel')))rasterMesh(m,body)
  })
  let expected=0,misses=0,crown=0,crownMiss=0,depth=0
  for(let i=0;i<body.length;i++){
    const h=surface[i]
    if(!Number.isFinite(h)||!Number.isFinite(body[i])||body[i]<h)continue
    expected++
    const missed=cast[i]<h-.002
    if(missed){
      misses++
      if(Number.isFinite(cast[i]))depth=Math.max(depth,h-cast[i])
    }
    const x=car.x+step*((i%size)+.5-half)-dx*h,z=car.z+step*(Math.floor(i/size)+.5-half)-dz*h
    const road=track.locate(x,z,car.suspension.road.index,true)
    if(road.surface==='kerb'&&road.height>=.055){crown++;if(missed)crownMiss++}
  }
  assert.ok(expected>0)
  return {depth,percent:100*misses/expected,crown,crownMiss}
}

const scenarios=[
  ['r35','bahrain',160,'hood','adaptive',0],
  ['countach','tsukuba',455,'high','performance',0],
  ['gt3rs','eifel',3970,'cockpit','adaptive',-1],
  ['s13','drift',998.62,'chase','performance',-1],
  ['laferrari','monza',365,'chase','adaptive',1],
  ['aventador','bahrain',160,'hood','performance',0],
  ['sti','eifel',3970,'chase','adaptive',-1],
  ['raptor','drift',998.62,'chase','adaptive',-1],
]
const elevation={tsukuba:.85,monza:.51,bahrain:.185,eifel:.75,drift:.44}
console.log((baseline?'Baseline':'Updated')+' shadow pose CPU time in ms, 360 moving frames per row')
for(const [id,map,station,angle,quality,edge] of scenarios){
  const spec=CARS.find(car=>car.id===id)
  if(baseline&&!spec)continue
  const bytes=readFileSync(new URL(spec.model,assets))
  const view=await loadVehicle(spec,null,bytes.buffer.slice(bytes.byteOffset,bytes.byteOffset+bytes.byteLength))
  const car=new Vehicle(spec,view.wheelCenters),ride=car.suspension,motion=new RideMotion()
  const track={...layoutFor(map)},center=track.sample(station)
  track.sunDirection=sunDirection?.(map)??new Vector3(-.75,elevation[map],-.55).normalize()
  track.shadowGround=roadPatch(track,track.locate(center.x,center.z).index)
  const camera=new PerspectiveCamera(57,16/9,.1,1000)
  const contact=contactShadow(spec,view.wheelCenters)
  const t0=performance.now(),sun=sunShadow(view)
  const init=performance.now()-t0
  const remoteContact=contactShadow(spec,view.wheelCenters)
  const remote=baseline?null:sunShadow(view,{rigid:true})
  // Sample one remote at a fixed distance on the same sequence of terrain
  // patches. The pre-change remote also draws contact at this distance.
  const strength=remote?rivalSunStrength(27**2,quality==='performance'):0
  view.driving(true)
  view.cockpit(angle==='cockpit')
  let error=0,burial=0,missing=0,crownRays=0,crownMisses=0
  for(const wet of [false,true]){
    car.wetness=+wet
    const times=[],rivalTimes=[]
    let triangles=0
    for(let frame=-200;frame<360;frame++){
      const phase=frame*Math.PI/90,road=track.sample(station+Math.sin(phase)*4)
      const lateral=edge*(road.halfWidth-.25+.95*Math.cos(phase))
      car.x=road.x+road.nx*lateral;car.z=road.z+road.nz*lateral
      car.yaw=road.yaw+Math.sin(phase)*1.3
      car.rearSpin=car.frontSpin=phase*12
      ride.sample(track,car)
      ride.pitch=.025*Math.cos(phase);ride.roll=.035*Math.sin(phase)
      ride.heave=.018*Math.cos(2*phase)
      view.pose(car,ride,track)
      motion.followYaw=car.yaw
      drivingCamera(camera,angle,car,motion,view.root)
      const t=performance.now()
      contact.pose(car,ride,track)
      sun.pose(car,track,view.root)
      const elapsed=performance.now()-t
      const startRival=performance.now()
      remoteContact.pose(car,ride,track)
      remote?.pose(car,track,view.root,strength)
      const elapsedRival=performance.now()-startRival
      if(frame>=0){
        times.push(elapsed);rivalTimes.push(elapsedRival)
        const castCount=sun.mesh.visible?sun.mesh.geometry.drawRange.count:0
        triangles=Math.max(triangles,(castCount+contact.geometry.index.count)/3)
      }
      if(frame===0||frame===45||frame===135){
        assert.equal(sun.mesh.visible,!wet)
        assert.ok(camera.position.toArray().every(Number.isFinite))
        if(remote)assert.equal(remote.mesh.visible,!wet&&strength>0)
        if(!wet&&!edge)error=Math.max(error,extentError(view,sun,track.sunDirection))
        if(!wet){
          const {depth,percent,crown,crownMiss}=receiverError(view,sun,car,track)
          burial=Math.max(burial,depth);missing=Math.max(missing,percent)
          crownRays+=crown;crownMisses+=crownMiss
          assert.ok([burial,missing].every(Number.isFinite))
        }
      }
    }
    times.sort((a,b)=>a-b);rivalTimes.sort((a,b)=>a-b)
    console.log(id,map,angle,quality,wet?'wet':'dry','p50',times[180].toFixed(3),'p95',
      times[341].toFixed(3),'rival at 27m p95',rivalTimes[341].toFixed(3),'peak triangles',triangles)
    if(!wet)console.log('profile setup ms',init.toFixed(1),'deepest visible gap (mm)',
      (1000*burial).toFixed(1),'missing reference rays (%)',missing.toFixed(1),'missed crown rays',crownMisses+'/'+crownRays,
      edge?'':'max extent error (m) '+error.toFixed(3))
  }
  view.dispose()
  sun.dispose?.();remote?.dispose()
  remoteContact.geometry.dispose();remoteContact.material.map?.dispose();remoteContact.material.dispose()
  contact.geometry.dispose();contact.material.map?.dispose();contact.material.dispose()
}

import test from 'node:test'
import assert from 'node:assert/strict'
import {registerHooks} from 'node:module'
import * as T from '../vendor/three.module.min.js'
import {Batch} from '../scenery.js'
import {piers,tide,landAt,lakes,shores} from '../gotham-geography.js'
import {tideHeight} from '../gotham-bay.js'
import {riverLevel} from '../gotham-river.js'
import {furnishRooms,roomCount,roomSize} from '../gotham-interiors.js'
import {oppositeBuildings} from '../gotham-glass.js'
import {crownMist} from '../gotham-haze.js'
import {windowGlass} from '../gotham-skyline.js'
import {tenantLights,wallMap,addBays,finishFor,sideBays} from '../gotham-facades.js'

const hook=registerHooks({resolve(id,context,next){
  if(id!=='three')return next(id,context)
  return {url:new URL('../vendor/three.module.min.js',import.meta.url).href,shortCircuit:true}
}})
const {reflectEye,waterVisibility}=await import('../monaco-water.js')
const {riverMirror,shorelineTiles}=await import('../gotham-reflections.js')
const {river}=await import('../gotham-light.js')
const {harborWater}=await import('../gotham-water.js')
const {streets}=await import('../city-scenery.js')
const {yachtBasin}=await import('../gotham-basin.js')
hook.deregister()

test('the harbour reflects a rolled camera across the exact tide without mirroring street signs horizontally',()=>{
  const real=new T.PerspectiveCamera(58,16/9,.12,3400)
  const eye=new T.PerspectiveCamera(),projection=new T.Matrix4()
  eye.matrixAutoUpdate=false
  const point=new T.Vector3(-2750,tide,-4000)
  for(const y of [1.03,17,118]){
    real.position.set(-2870,y,-4090)
    real.lookAt(point)
    real.rotateZ(.19)
    real.updateMatrixWorld()
    reflectEye(eye,real,tide,projection)
    assert.ok(Math.abs(eye.matrixWorld.determinant()-1)<1e-8)
    const image=eye.getWorldPosition(new T.Vector3())
    assert.ok(image.distanceTo(new T.Vector3(-2870,2*tide-y,-4090))<1e-8)
    for(const dx of [-9,0,15]){
      const water=point.clone()
      water.x+=dx
      const a=water.clone().project(real)
      const b=water.applyMatrix4(projection)
      assert.ok(Math.abs(a.x-b.x)+Math.abs(a.y+b.y)+Math.abs(a.z-b.z)<1e-8)
    }
  }
})

test('apartment and office windows keep separate warm and cool energy when filtered into the distance',()=>{
  const {size,bytes}=tenantLights()
  assert.deepEqual(bytes,tenantLights().bytes)
  assert.equal(bytes.length,size*size*4)
  const total=[0,0,0,0]
  let dark=0,bright=0,adjacent=0,remote=0
  const level=i=>bytes[i]+bytes[i+1]
  for(let i=0;i<bytes.length;i+=4){
    if(level(i)<7)dark++
    if(level(i)>93)bright++
    adjacent+=Math.abs(level(i)-level((i+4)%bytes.length))
    remote+=Math.abs(level(i)-level((i+23*4)%bytes.length))
    for(let c=0;c<4;c++)total[c]+=bytes[i+c]
  }
  assert.ok(dark>size*size*.28&&bright>size*size*.08)
  assert.ok(total[0]>total[1]&&total[2]<total[3])
  assert.ok(adjacent<remote*.9)
})

test('the wind shelter covers each lake and stops inland of all tidal shores',()=>{
  const scene=new T.Scene()
  const {surface}=harborWater(scene,new T.Texture(),{value:1},true,scene,true)
  const regions=surface.material[0].uniforms.shelter.value
  assert.equal(regions.length,lakes.length)
  for(const [i,{x,y,z:halfWidth,w:halfDepth}] of regions.entries()){
    for(const p of lakes[i].points)assert.ok(Math.abs(x-p.x)<=halfWidth+.01&&Math.abs(y-p.z)<=halfDepth+.01)
    for(const {points} of shores)for(const [j,a] of points.entries()){
      const b=points[(j+1)%points.length]
      const n=Math.ceil(Math.hypot(a.x-b.x,a.z-b.z)/25)
      for(let k=0;k<n;k++){
        const u=a.x+(b.x-a.x)*k/n,v=a.z+(b.z-a.z)*k/n
        assert.ok(Math.abs(u-x)>halfWidth+98||Math.abs(v-y)>halfDepth+98)
      }
    }
  }
})

test('the bridge can hide the nearest wave patches while the far bank is still reflected',()=>{
  const surface=new T.Mesh(),geometry=surface.geometry
  geometry.addGroup(0,6,0)
  geometry.addGroup(12,6,0)
  const visibility=waterVisibility(surface)
  let active=false,visible=false,begun=0,ended=0
  const gl={
    QUERY_RESULT_AVAILABLE:1,QUERY_RESULT:2,createQuery:()=>({}),deleteQuery(){},
    beginQuery(){assert.ok(!active);active=true;visible=false;begun++},
    endQuery(){assert.ok(active);active=false;ended++},
    getQueryParameter:(q,key)=>key===1||visible
  }
  const renderer={getContext:()=>gl,getRenderTarget:()=>null}
  function draw(hits){
    geometry.groups.forEach((group,i)=>{
      const args=[renderer,null,null,geometry,surface.material,group]
      surface.onBeforeRender(...args)
      if(active&&hits[i])visible=true
      surface.onAfterRender(...args)
    })
    assert.equal(active,false)
  }
  assert.ok(visibility.check(renderer,0))
  draw([false,true])
  assert.ok(visibility.check(renderer,.25))
  draw([true,false])
  assert.ok(visibility.check(renderer,.5))
  draw([false,false])
  assert.equal(visibility.check(renderer,.51),false)
  assert.deepEqual([begun,ended],[3,3])
  visibility.dispose()
})

test('the water skips hidden streets and secondary views and returns its camera buffer on exit',()=>{
  const scene=new T.Scene(),camera=new T.PerspectiveCamera()
  const lights=[new T.HemisphereLight(),new T.DirectionalLight()]
  scene.add(...lights)
  scene.fog=new T.FogExp2(0x293957,.00238)
  const light=new T.Texture(),clock={value:1}
  const {surface}=harborWater(scene,light,clock,true,scene,true)
  const {uniforms}=surface.material[0]
  const draw=new T.Mesh()
  const mirror=riverMirror(scene,{},surface,(frustum,add)=>add(draw))
  let visible=true,deleted=false,current=null,frames=0,released=false,bank
  const gl={
    QUERY_RESULT_AVAILABLE:11,createQuery:()=>({}),beginQuery(){},endQuery(){},
    getQueryParameter:(q,key)=>key===11||visible,
    deleteQuery(){deleted=true}
  }
  const renderer={
    getContext:()=>gl,getRenderTarget:()=>current,setRenderTarget(t){current=t},
    render(scene){
      frames++
      bank=scene
      assert.ok(current.isWebGLRenderTarget&&bank.children.includes(draw))
      current.addEventListener('dispose',()=>{released=true})
    }
  }
  camera.position.y=4
  function frame(t){
    clock.value=t
    camera.updateMatrixWorld()
    mirror.reflect(renderer,camera)
    surface.onBeforeRender(renderer)
    surface.onAfterRender(renderer)
  }
  frame(1)
  assert.equal(current,null)
  assert.equal(frames,1)
  assert.ok(!bank.children.includes(draw))
  assert.equal(uniforms.capture.value,1)
  frame(1.015)
  assert.equal(frames,1)
  current={}
  frame(1.5)
  assert.equal(frames,1)
  current=null
  frame(1.6)
  assert.equal(frames,2)
  const reflected=bank.children.filter(item=>item.isLight)
  assert.deepEqual(reflected.map(light=>light.type),lights.map(light=>light.type))
  for(const light of lights)assert.equal(light.parent,scene)
  visible=false
  for(let n=0;n<20;n++){
    camera.position.x+=1.8
    frame(2+n*.05)
  }
  assert.equal(frames,2)
  camera.position.x+=70
  frame(3.5)
  assert.equal(frames,3)
  surface.visible=false
  frame(4.1)
  assert.equal(frames,3)
  assert.equal(uniforms.capture.value,0)
  mirror.dispose()
  assert.ok(released&&deleted)
  for(const light of lights)assert.equal(light.parent,scene)
  assert.equal(uniforms.bankImage.value,null)
  const max=harborWater(scene,light,clock,true,scene,false).surface
  const standard=riverMirror(scene,{},max,(_,add)=>add(draw),false)
  visible=true
  standard.reflect(renderer,camera)
  const image=max.material[0].uniforms.bankImage.value.image
  assert.equal(max.material[0].defines.BANK_MIRROR,1)
  assert.equal(image.width,448)
  assert.equal(image.height,252)
  standard.dispose()
  const fast=harborWater(scene,light,clock,false,scene,false).surface
  assert.equal(fast.material[0].defines.BANK_MIRROR,undefined)
})

test('the original river and harbour reflect from their own levels and clip submerged quay walls',()=>{
  const scene=new T.Scene(),camera=new T.PerspectiveCamera(60,1,.1,3400)
  const lights=new T.Texture(),clock={value:3},rain={value:0}
  assert.equal(river(lights,clock,rain).bank,undefined,'Performance uses the lamp plan alone')
  for(const level of [riverLevel,tideHeight]){
    const batch=river(lights,clock,rain,level)
    streets({})(0,0,1,0).strip(batch,0,70,90,100,level,0xffffff)
    const surface=batch.finish(scene)
    surface.geometry.computeBoundingBox()
    const tile=y=>{
      const box=new T.BoxGeometry(3,1,3).translate(0,y,-60)
      box.computeBoundingBox()
      return new T.Mesh(box)
    }
    const city=tile(8),metal=tile(4),foundation=tile(level-2)
    const lamp=tile(7),away=tile(4)
    away.geometry.translate(150,0,0)
    city.add(away)
    const select=shorelineTiles({city,metal,foundation,lights:lamp})
    const mirror=riverMirror(scene,{},surface,select,false,batch.bank)
    const {vertexShader,fragmentShader}=T.ShaderLib.basic
    const shader={vertexShader,fragmentShader,uniforms:{}}
    surface.material.onBeforeCompile(shader)
    assert.equal(shader.uniforms.tide.value,level)
    assert.equal(shader.uniforms.bankImage,batch.bank.bankImage)
    assert.equal(shader.uniforms.rough,rain)
    assert.equal(shader.uniforms.clock,clock)
    let target=null,captures=0
    const gl={createQuery:()=>({}),deleteQuery(){}}
    const renderer={
      getContext:()=>gl,getRenderTarget:()=>target,setRenderTarget:t=>{target=t},
      render(bank,eye){
        captures++
        assert.ok(Math.abs(eye.matrixWorld.elements[13]-(2*level-3))<1e-6)
        assert.ok(bank.children.includes(metal)&&bank.children.includes(lamp))
        assert.ok(!bank.children.includes(foundation))
        assert.equal(bank.children.some(m=>m.geometry===city.geometry),captures===1)
        assert.ok(!bank.getObjectById(away.id))
      }
    }
    camera.position.set(0,3,0)
    for(const direction of [-1,1,-1]){
      camera.lookAt(0,3,direction)
      camera.updateMatrixWorld()
      mirror.reflect(renderer,camera)
      assert.equal(batch.bank.capture.value,direction<0?1:0)
      assert.equal(target,null)
      city.layers.disableAll()
    }
    assert.equal(captures,2)
    mirror.dispose()
    assert.equal(batch.bank.bankImage.value,null)
  }
})

test('the 14 moored craft move on the water without cutting into the landing or other boats',()=>{
  const p=piers.find(p=>p.berth==='sail')
  const b={halo(){}}
  for(const key of ['props','hardware','metal','lights'])b[key]=new Batch(key)
  b.frame=streets(b)
  const marina=yachtBasin(b)
  const scene=new T.Scene(),meshes={}
  for(const key of ['quay','pier'])meshes[key]=b[key].finish(scene)
  const shaders=[]
  marina.prepare(meshes,{bind(material){
    const shader={uniforms:{},vertexShader:T.ShaderLib.basic.vertexShader,fragmentShader:''}
    material.onBeforeCompile(shader)
    shaders.push(shader)
  }})
  const poses=shaders[0].uniforms.vesselPoses.value
  assert.equal(shaders[1].uniforms.vesselPoses.value,poses)
  const world=new T.Vector3(),transform=new T.Matrix4()
  const seen=new Set()
  const moored=new Map()
  for(const t of [0,2.6,6.5,12]){
    marina.update(t,p.x,p.z,t>4,meshes)
    assert.equal(meshes.pier.visible,true)
    for(const mesh of Object.values(meshes)){
      const {position,craft,uv}=mesh.geometry.attributes
      let last=-1
      for(let i=0;i<position.count;i++){
        const id=craft.getX(i)
        if(id!==last){
          transform.fromArray(poses.image.data,id*16)
          last=id
        }
        world.fromBufferAttribute(position,i).applyMatrix4(transform)
        const x=world.x-p.x,z=world.z-p.z
        const u=-p.nz*x+p.nx*z,v=p.nx*x+p.nz*z
        if(uv.getY(i)< -4){
          assert.ok(Math.abs(u)>=p.width/2-.77&&v>1&&v<p.length-1)
          if(id===0)assert.ok(Math.abs(world.y-.36)<.026)
          continue
        }
        assert.ok(id>0)
        assert.ok(Math.abs(u)>p.width/2+.05&&v>1&&world.y>tide-1&&world.y<20,[id,u,v,world.y].join(', '))
        if(!seen.has(id))assert.ok(!landAt(world.x,world.z))
        seen.add(id)
        let box=moored.get(id)
        if(!box)moored.set(id,box=new T.Box2())
        box.expandByPoint({x:u,y:v})
      }
    }
  }
  assert.equal(seen.size,14)
  for(const [i,a] of moored)for(const [j,b] of moored)if(i<j){
    assert.ok(!a.intersectsBox(b),'shared berth '+i+' / '+j)
  }
  marina.update(17,p.x+501,p.z,false,meshes)
  assert.equal(meshes.pier.visible,false)
  let released=false
  poses.addEventListener('dispose',()=>{released=true})
  marina.dispose()
  assert.ok(released)
})

test('cornice pools stay fixed to the top storey and the atlas cell through changes in distance',()=>{
  const shader={uniforms:{},fragmentShader:''}
  addBays(shader,{},{})
  const mix=shader.uniforms.officeMix.value
  assert.equal(mix.length,16)
  assert.ok(mix[3]>.9&&mix[6]<.2)
  const results=new Set()
  for(let id=0;id<16;id++)for(const rows of [1,3,4,12,56,57])for(let i=0;i<8;i++){
    const seed=(i<<18)+31
    const [u,v,U,V]=wallMap(id,8,rows,seed)
    assert.ok([u,v,U,V].every(n=>Number.isInteger(n*8)))
    assert.equal(V-v,rows/8)
    assert.equal(Math.floor(v/32),Math.floor(V/32))
    assert.equal(Math.floor(u/32)-4+(3-Math.floor(v/32))*4,id)
    assert.equal(wallMap(id,13,rows,seed^0x158cd)[3]%32===30,V%32===30)
    if(rows>=4&&rows<=56)results.add(V%32===30)
    else assert.ok(V%32<26)
    assert.ok(wallMap(id,2,rows,seed)[3]%32<26)
  }
  assert.equal(results.size,2)
})

test('Plus suites allocate one clipped foreground and rear cell per layout on a single sheet',()=>{
  const layers=[],gradient={addColorStop(){}}
  let depth=0,active,origin
  const ctx=new Proxy({
    save(){depth++},
    restore(){if(--depth===0)active=null},
    translate(x,y){if(!active)origin={x,y}},
    clip(){active=[];layers.push({...origin,active})},
    createRadialGradient(){return gradient},
    createLinearGradient(){return gradient}
  },{get:(target,method)=>target[method]??((...args)=>{
    if(method==='fillRect'||method==='ellipse')active.push(args.join(','))
  })})
  const sheet=furnishRooms({getContext:()=>ctx})
  assert.equal(depth,0)
  assert.deepEqual([sheet.width,sheet.height],[roomSize,roomSize])
  assert.equal(layers.length,roomCount*2)
  assert.deepEqual(layers.map(v=>[v.x,v.y]),Array.from({length:32},(_,i)=>[(i%4)*512,(i>>2)*256]))
  const walls=layers.slice(0,roomCount),furniture=layers.slice(roomCount)
  for(const set of [walls,furniture]){
    assert.equal(new Set(set.map(w=>w.active.join('|'))).size,roomCount)
  }
  assert.ok(furniture.every(f=>f.active.length>7&&!f.active.includes('0,0,512,256')))
})

test('crown lighting keeps the street shader and uses the live skyline distance in every view',()=>{
  const horizon={value:960}
  for(const key of ['metal','props','lights']){
    const mat=new T.MeshBasicMaterial()
    mat.defines={PREVIOUS:1}
    let called=0
    mat.onBeforeCompile=function(){
      assert.equal(this,mat)
      called++
    }
    crownMist(mat,horizon,key)
    const {vertexShader,fragmentShader}=T.ShaderLib.basic
    const shader={uniforms:{},vertexShader,fragmentShader}
    mat.onBeforeCompile(shader)
    assert.equal(called,1)
    assert.equal(mat.defines.PREVIOUS,1)
    assert.equal(shader.uniforms.horizon,horizon)
    assert.equal(shader.vertexShader.includes('towerRay=cameraPosition-position'),key==='lights')
    assert.equal(shader.fragmentShader.includes('localSurface'),key!=='lights')
    assert.match(shader.fragmentShader,/ordinary=exp/)
    assert.match(shader.fragmentShader,/edge=mix\(edge,crown,/)
    mat.dispose()
  }
})

test('the original Gotham skyline keeps an entire tower and its lights in the same bank of mist',()=>{
  const skyline={value:1850,whole:true}
  for(const key of ['city','metal','props','lights']){
    const mat=new T.MeshBasicMaterial()
    if(key==='city')windowGlass(mat,null,null,skyline)
    else crownMist(mat,skyline,key)
    const {vertexShader,fragmentShader}=T.ShaderLib.basic
    const shader={uniforms:{},vertexShader,fragmentShader}
    mat.onBeforeCompile(shader)
    assert.equal(mat.defines.FIXED_SKYLINE,1)
    if(key!=='city')assert.equal(mat.defines.COUNTY_MIST,1)
    assert.equal(shader.uniforms.horizon,skyline)
    assert.match(shader.fragmentShader,/d\/max\(1\.,horizon\)/)
    assert.doesNotMatch(shader.fragmentShader,/float crown=/)
    mat.dispose()
  }
})

test('only the top finish uses the furnished room shader and its shared texture',()=>{
  for(const top of [false,true]){
    const wall=new T.MeshBasicMaterial(),sheet=top?{}:undefined,lights={}
    const shader={uniforms:{},vertexShader:T.ShaderLib.basic.vertexShader,fragmentShader:T.ShaderLib.basic.fragmentShader}
    windowGlass(wall,{},lights,{value:1200},sheet)
    wall.onBeforeCompile(shader)
    assert.equal(wall.defines.COUNTY_SUITES,top?1:undefined)
    assert.equal(shader.uniforms.tenantMap.value,lights)
    assert.match(shader.fragmentShader,/windowArea\(bay,span,aperture\)/)
    assert.equal(shader.uniforms.suiteSheet?.value,sheet)
    assert.equal(shader.uniforms.horizon.value,1200,'Both finishes use the live skyline distance')
    wall.dispose()
  }
})

test('a reflection uses the opposite building’s rotated footprint and both sets of lit windows',()=>{
  const lot={x:-1493,z:2831,width:42,depth:18,rx:.8,rz:.6,style:'glass',variant:1,
    height:119,baseHeight:88.85,profile:{pitch:4,group:'office'},columns:15,seed:2361671359}
  const view=oppositeBuildings([])
  const cells=view.uniforms.blockIndex.value,sites=view.uniforms.blockFaces.value
  const tiles=[{x:-1560,z:2760,lots:[lot]}]
  let released=0
  for(const map of [cells,sites])map.addEventListener('dispose',()=>released++)
  assert.ok(cells.image.data.byteLength+sites.image.data.byteLength<710000)
  const area={x:512+1536,y:512-2816}
  view.update(area,tiles)
  const data=sites.image.data
  assert.ok(data.every(Number.isFinite))
  assert.ok(Math.abs(data[22]-lot.baseHeight)<1e-4)
  assert.equal(data[23],.25)
  for(let side=0;side<2;side++){
    const span=side?lot.depth:lot.width,n=side?sideBays(lot,span):lot.columns
    const [u,v]=wallMap(finishFor(lot),n,21,side?lot.seed^0x158cd:lot.seed)
    const i=24+4*side
    assert.ok(Math.abs(data[i]*span-n)<.0001)
    assert.deepEqual(Array.from(data.slice(i+1,i+3)),[u*8,v*8])
  }
  // Integer fifths avoid rounding away points exactly on an edge.
  for(const [a,b] of [[4,3],[0,5],[5,0],[-5,0],[0,-5],[-3,4]]){
    Object.assign(lot,{rx:a/5,rz:b/5})
    area.x+=128
    if(area.x>2176)area.x=1920
    view.update(area,tiles)
    const version=cells.version
    view.update(area,tiles)
    assert.equal(cells.version,version)
    for(let x=-32;x<=32;x+=2)for(let z=-32;z<=32;z+=2){
      const i=(area.x+lot.x+x-1)/2,j=(area.y+lot.z+z-1)/2
      const expected=Math.abs(x*a+z*b)<=22*5&&Math.abs(x*b-z*a)<=10*5
      assert.equal(cells.image.data[j*512+i],expected?1:0)
    }
  }
  view.update({x:0,y:0},[])
  assert.equal(cells.image.data.some(Boolean),false)
  view.dispose()
  assert.equal(released,2)
})

import assert from 'node:assert/strict'
import {tracks} from '../tracks.js'

// Two plain imported parts can share a program when the generated shader is
// identical. The tunnel lighting, body finish and glint atlas can change it.
async function checkVehiclePrograms(page){
  const result=await page.evaluate(async()=>{
    const {MeshStandardMaterial,ShaderLib}=await import('three')
    const {world:{renderer,track}}=window.sceneryGame
    const {lightRival}=track.streets
    function finish(name){
      const material=new MeshStandardMaterial({name})
      lightRival(material)
      const {vertexShader,fragmentShader}=ShaderLib.standard
      const shader={vertexShader,fragmentShader,uniforms:{}}
      material.onBeforeCompile(shader,renderer)
      const key=material.customProgramCacheKey()
      material.dispose()
      return {key,source:shader.fragmentShader}
    }
    const parts=['Wheel','Alloy','Helmet','Paint','Control','Trim','Halo','Carbon'].map(finish)
    const equivalent=parts.every(a=>parts.every(b=>(a.key===b.key)===(a.source===b.source)))
    const gloss=new MeshStandardMaterial({name:'Paint'})
    let atlas=false
    gloss.customProgramCacheKey=()=>atlas?'sunlit':'unlit'
    lightRival(gloss)
    const initial=gloss.customProgramCacheKey()
    atlas=true
    const dynamic=initial!==gloss.customProgramCacheKey()
    gloss.dispose()
    return {equivalent,distinct:new Set(parts.map(p=>p.key)).size,dynamic}
  })
  assert.ok(result.equivalent&&result.distinct===6,'Share only identical Max vehicle shaders')
  assert.ok(result.dynamic,'Keep the current sun atlas in the vehicle program key')
}

// Fresh Playwright page at the default garage. Retain the four original
// vertices per quad only for this test. Both versions share the same
// textures, lighting and frozen camera, including the rear and wet views.
// Hikari shares a sampler between sunlight on the street and pools of
// light from the lamps. Check both handoffs on the material in use.
async function cityLightingTest(page,max){
  const sizes=await page.evaluate(()=>{
    const {renderer,scene,track}=window.sceneryGame.world
    let plan
    scene.traverse(({material})=>{
      if(material&&!plan)plan=renderer.properties.get(material).uniforms?.blockShadow
    })
    if(!plan?.value)throw Error('Missing street lighting')
    const day=plan.value
    let released=0
    day.addEventListener('dispose',()=>released++)
    track.setWet(true,false)
    if(plan.value!==day)throw Error('Rain rebuilt daylight shadows')
    track.setWet(true,true)
    const night=plan.value
    track.setWet(false,true)
    if(!night||night===day||plan.value!==night||released!==1)throw Error('Night lighting handoff')
    track.setWet(false,false)
    if(plan.value===day||plan.value===night)throw Error('Daylight texture not restored')
    return [day,plan.value].map(({image})=>[image.width,image.height])
  })
  const size=max?3072:2048
  assert.deepEqual(sizes,[[size,size],[size,size]])
}

// Keep the eye, landscape and boats fixed. Only the water clock advances.
// Sample below the hulls so the reflection alone cannot pass this check.
async function harbourTest(page) {
  const change = await page.evaluate(() => {
    const game = window.sceneryGame
    const {scene, camera, renderer, track} = game.world
    const max = track.mapDetail === 'max'
    const name = max ? 'Port Hercule · coastal water' : 'Mediterranean · sun glitter'
    const {time} = scene.getObjectByName(name).material.uniforms
    camera.position.set(102, 1.55, -41)
    camera.lookAt(187, 1, -140)
    track.streets.update(0, camera.position, game.graphics, 2420, false, game.sound, 0, renderer, game.view)
    const gl = renderer.getContext()
    const width = Math.floor(gl.drawingBufferWidth / 3), height = Math.floor(gl.drawingBufferHeight / 8)
    function water() {
      game.render()
      const sample = new Uint8Array(4*width*height)
      gl.readPixels(width, height, width, height, gl.RGBA, gl.UNSIGNED_BYTE, sample)
      if (gl.isContextLost() || gl.getError()) throw Error('WebGL error drawing the harbour')
      return sample
    }
    const start = time.value
    try {
      const a = water()
      time.value += .46
      const b = water()
      let difference = 0
      for (let i = 0; i < a.length; i++) difference += Math.abs(a[i] - b[i])
      return difference / (width * height * 3)
    } finally {
      time.value = start
    }
  })
  assert.ok(change > .25, 'The swell should change the visible water with a stationary camera')
}

export async function sceneryTest(page,{max,city=false,ultra=false}={}){
  await page.waitForSelector('#drive',{timeout:60000})
  await page.evaluate(async()=>{
    const {Batch}=await import('./scenery.js')
    const {Float32BufferAttribute,BufferAttribute,Scene}=await import('three')
    const build=Batch.prototype.buildMeshes
    const pairs=window.sceneryPairs=new WeakMap()
    Batch.prototype.buildMeshes=function(scene,buffers,...options){
      const root=build.call(this,scene,buffers,...options)
      const remap=new Uint32Array(this.pos.length/3)
      for(let i=0;i<remap.length;i++)remap[i]=i
      const part=this.parts&&new BufferAttribute(this.parts.ids,1)
      if(part)part.name=this.parts.name
      const raw=build.call(this,new Scene(),{
        position:new Float32BufferAttribute(this.pos,3),
        color:new Float32BufferAttribute(this.col,3),
        tex:new Float32BufferAttribute(this.uv,2),remap,part,
      },...options)
      const tiles=[]
      raw.traverse(mesh=>tiles.push(mesh.geometry))
      let i=0
      root.traverse(({geometry:packed})=>{
        const original=tiles[i++]
        if(original.index.count!==packed.index.count)throw Error('Changed scenery index count')
        const pair={original,packed,tinted:!!buffers.color}
        pairs.set(original,pair)
        pairs.set(packed,pair)
        packed.addEventListener('dispose',()=>original.dispose())
      })
      if(tiles.length!==i)throw Error('Changed scenery tile count')
      return root
    }
  })
  if(city||max){
    await page.click('#chooseTrack')
    await page.click('[data-circuit="'+(city?'city':max)+'"]')
    if(city){
      await page.check('#cityVisuals input[value="'+(ultra?'ultra':max?'max':'performance')+'"]')
      await page.click('#cityStart')
    }else await page.click('[data-detail="max"]')
    await page.waitForSelector('#drive',{timeout:60000})
  }
  await page.evaluate(async()=>{
    const {Driving}=await import('./driving.js')
    const step=Driving.prototype.step
    Driving.prototype.step=function(...args){
      window.sceneryGame=this
      Driving.prototype.step=step
      // Drift builds its scenery on entry. Its very first step prepares
      // the shadow samplers before the garage warmup renders the scene.
      return step.apply(this,args)
    }
  })
  await page.click('#drive')
  await page.waitForFunction(()=>window.sceneryGame)
  if(max==='tsukuba')await checkVehiclePrograms(page)
  if(max==='drift')await page.waitForSelector('#driftHint',{timeout:60000})
  const results=[]
  // Rebuild the initial garage layout too, after installing the reference.
  const courses=city?['city']:max?[max]:['drift',...tracks.map(t=>t.id)]
  for(const id of courses){
    const result=await page.evaluate(id=>{
      const game=window.sceneryGame
      // Load each Max layout in the garage. Calling changeTrack without
      // the optional map would swap it for Performance.
      if(id==='city'&&!game.world.track.tour)throw Error('City tour did not start')
      if(game.world.track.id!==id)game.changeTrack(id)
      const {world,car,trial}=game,{renderer,track,camera,rear}=world
      if(id==='city'){
        for(const name of ['Hikari · shrines and gates','Bay · concrete barriers']){
          const tile=world.scene.getObjectByName(name)
          if(!tile||!renderer.properties.get(tile.material).currentProgram)
            throw Error('Missing program at launch for '+name)
        }
      }
      const prefs=JSON.parse(localStorage.getItem('apex.prefs.2'))
      const gl=renderer.getContext(),info=renderer.info
      const {render}=renderer,autoReset=info.autoReset
      const pairs=window.sceneryPairs
      const entireGrove={planes:[],intersectsSphere:()=>true}
      // Hikari has a full-size canvas, a standard rear camera and
      // detailed wet asphalt. It has no track-specific post or sun atlas.
      const atlas=track.mapDetail==='max'&&!track.tour
      let full,water,mirrored,time=10000
      Object.defineProperty(performance,'now',{configurable:true,value:()=>time})
      info.autoReset=false
      // Moorings enlarge the sphere after the shared tiles are built.
      world.scene.traverse(mesh=>{
        const pair=pairs.get(mesh.geometry)
        if(pair)pair.original.boundingSphere=pair.packed.boundingSphere
      })
      renderer.render=function(scene,cam){
        scene.traverse(mesh=>{
          const pair=pairs.get(mesh.geometry)
          if(!pair)return
          mesh.geometry=full?pair.original:pair.packed
          const mat=mesh.material
          // The Max + sun camera shares positions but casts with a
          // depth-only material that never reads the colour palette.
          if(!mat.colorWrite)return
          if(pair.packed.attributes.color?.palette&&!!mat.defines.SCENERY_PALETTE===full){
            if(full)delete mat.defines.SCENERY_PALETTE
            else mat.defines.SCENERY_PALETTE=1
            mat.needsUpdate=true
          }
          if(pair.packed.attributes.uv?.itemSize===1&&!!mat.defines.WALL_HEIGHT===full){
            if(full)delete mat.defines.WALL_HEIGHT
            else mat.defines.WALL_HEIGHT=1
            mat.needsUpdate=true
          }
          const colors=full||pair.tinted
          if(mat.vertexColors!==colors){
            mat.vertexColors=colors
            mat.needsUpdate=true
          }
        })
        const before=scene.onBeforeRender
        if(scene===track.reflected)water=renderer.getRenderTarget()
        if(renderer.getRenderTarget()===rear.target)mirrored=true
        if(scene===world.scene&&cam===camera){
          const frame=renderer.getRenderTarget()
          const w=gl.drawingBufferWidth,h=gl.drawingBufferHeight
          const samples=Math.min(atlas&&w*h>4800000?2:4,renderer.capabilities.maxSamples)
          if(!frame?.isCityView||frame.width!==w||frame.height!==h||frame.samples!==samples)
            throw Error(id+' unexpected scene size or MSAA')
          // The detailed post pass always uses depth for contact shadows.
          // The simple path resolves depth only when blur is enabled.
          const depth=atlas||prefs.motionBlur!=='off'&&(track.id==='gotham'||prefs.graphics!=='performance')&&
            !matchMedia('(prefers-reduced-motion: reduce)').matches
          if(!frame.depthBuffer||frame.resolveDepthBuffer!==depth||!!frame.depthTexture!==depth)
            throw Error(id+' unexpected depth buffer or resolve')
        }
        if(full)scene.onBeforeRender=function(...args){
          before.apply(this,args)
          if(scene===world.scene)track.streets?.selectTrees?.(entireGrove)
          scene.traverse(o=>{
            if(pairs.has(o.geometry)&&Array.isArray(o.material))
              o.geometry.groups=[{start:0,count:o.geometry.index.count,materialIndex:0}]
          })
        }
        try{render.call(this,scene,cam)}
        finally{scene.onBeforeRender=before}
      }
      function read(target){
        const w=target.width,h=target.height,p=new Uint8Array(w*h*4)
        if(target===renderer.domElement)gl.readPixels(0,0,w,h,gl.RGBA,gl.UNSIGNED_BYTE,p)
        else renderer.readRenderTargetPixels(target,0,0,w,h,p)
        return p
      }
      function draw(all,rain){
        full=all
        water=null
        mirrored=false
        info.reset()
        track.setWet(rain)
        rear.invalidate()
        time=10000
        // Max maps normally skip the mirror outside the cockpit.
        // Force a fresh rear view for every comparison, even in chase.
        rear.update(renderer,world,game.view,game.pose.car,0,game.cockpit||track.mapDetail==='max')
        if(!mirrored)throw Error('Missing rear view at '+id)
        if(rear.target.width!==(atlas?768:384)||rear.target.height!==(atlas?432:216))
          throw Error('Unexpected rear-view resolution at '+id)
        time+=50
        game.render(camera)
        const images=[renderer.domElement,rear.target]
        if(rain&&(!track.surface||track.tour)){
          if(!water)throw Error('Missing wet-road reflection')
          if(track.mapDetail==='max'&&(water.width!==1024||water.height!==576))
            throw Error('Unexpected Max reflection resolution at '+id)
          images.push(water)
        }
        return {triangles:info.render.triangles,calls:info.render.calls,images:images.map(read)}
      }
      const result={id,detail:track.mapDetail,full:0,culled:0,fullCalls:0,culledCalls:0,images:0,pixels:0}
      const packedBuffers=[]
      for(const key of ['original','packed']){
        const seen=new Set()
        let size=0
        world.scene.traverse(mesh=>{
          const g=pairs.get(mesh.geometry)?.[key]
          if(!g)return
          for(const attr of [g.index,...Object.values(g.attributes)]){
            if(seen.has(attr))continue
            // Count the original allocation even after the GPU upload
            // has released its CPU copy. Tiles share vertex attributes.
            const bytes=attr.count*attr.itemSize*attr.array.BYTES_PER_ELEMENT
            size+=bytes
            if(key==='packed')packedBuffers.push({attr,bytes})
            if(attr.palette&&!seen.has(attr.palette)){
              seen.add(attr.palette)
              size+=attr.palette.image.data.byteLength
            }
            seen.add(attr)
          }
        })
        result[key]=size
      }
      try{
        const views=[
          ['chase',0,false],['cockpit',.27,true],['high',.51,true],['hood',.89,false],
          ['high',.045,false],['chase',.985,true],['hood',.789,true],['cockpit',.093,false],
          ['chase',.333,false],['cockpit',.67,true],['high',.823,true],['hood',.535,false],
        ]
        if(track.tour){
          for(const [i,route] of track.routes.entries()){
            views.push([i%2?'cockpit':'chase',.5,i%2===0,route])
          }
        }
        for(const [angle,fraction,rain,route] of views){
          game.start({...prefs,camera:angle,rain},{warmup:true})
          if(track.tour){
            // City tour has no lap distance. Spread views across avenues
            // and face along each road with its traffic still in place.
            const i=Math.floor((route?.length??track.roads.length)*fraction)
            const {a,b}=route?{a:route[i-1],b:route[i]}:track.roads[i]
            car.reset((a.x+b.x)/2,(a.z+b.z)/2,Math.atan2(a.x-b.x,a.z-b.z))
          }else{
            const p=track.sample(track.length*fraction)
            car.reset(p.x,p.z,p.yaw)
          }
          trial.road=track.locate(car.x,car.z)
          trial.sampleTires()
          game.ride.followYaw=car.yaw
          game.pose.capture(car,game.ride)
          game.step(0,{})
          // A teleport changes the camera at the end of the first step.
          // Select the plants surrounding the new eye before comparing.
          if(track.streets?.selectTrees)game.step(0,{})
          if(atlas){
            const {cityDepth,streetDepth}=world.scene.userData.sunAtlas.sun
            const limit=renderer.capabilities.maxTextureSize
            const city=rain&&id!=='monaco'?768:Math.min(4096,limit)
            if(cityDepth.value.image.width!==city||
              (rain?streetDepth.value!==cityDepth.value:streetDepth.value.image.width!==Math.min(2048,limit))){
              throw Error(id+' incorrect shadow targets after weather change')
            }
          }
          // The Max mirror samples the preceding main view's wet
          // reflection. Prime that texture at this pose for both draws.
          if(track.mapDetail==='max')draw(true,rain)
          const a=draw(true,rain),b=draw(false,rain)
          result.full+=a.triangles
          result.culled+=b.triangles
          result.fullCalls+=a.calls
          result.culledCalls+=b.calls
          for(let i=0;i<a.images.length;i++){
            const left=a.images[i],right=b.images[i]
            if(!left.every((value,j)=>value===right[j]))
              throw Error((route?.name??id)+' '+angle+' at '+fraction+' changed pixels in pass '+i)
            result.pixels+=left.length/4
            result.images++
          }
          if(gl.isContextLost()||gl.getError()!==gl.NO_ERROR)throw Error('WebGL error')
        }
        result.released=packedBuffers.reduce((sum,{attr,bytes})=>sum+bytes-attr.array.byteLength,0)
        return result
      }finally{
        delete performance.now
        renderer.render=render
        info.autoReset=autoReset
      }
    },id)
    assert.equal(result.detail,max?'max':'performance',id+' must load the requested detail')
    assert.ok(result.packed>0&&result.packed<result.original,id+' must use smaller buffers')
    assert.ok(result.released>0&&result.released<=result.packed,id+' must release uploaded scenery buffers')
    assert.ok(result.culled<result.full,id+' must skip some work')
    if(id==='monaco')await harbourTest(page)
    results.push(result)
  }
  if(city){
    assert.equal(await page.evaluate(()=>!!window.sceneryGame.world.track.ultra),ultra)
    await cityLightingTest(page,max)
  }
  return results
}

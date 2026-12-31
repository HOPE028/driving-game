// Fresh Playwright page at the garage. Check the actual graphics controls,
// the loaded scene and the drawing buffer after a one-click selection.
import assert from 'node:assert/strict'
import {images} from '../monaco-textures.js'
import {reloadPerformance} from './track-menu.mjs'
import {chooseWeather} from './weather.mjs'

export async function mapDetailTest(page,shot=async()=>{}){
  const garage=()=>page.waitForSelector('#drive',{timeout:60000})
  await garage()
  assert.equal(await page.getAttribute('[data-detail="max"]','aria-pressed'),'true')
  await reloadPerformance(page)
  const observe=()=>page.evaluate(async()=>{
    const {Driving}=await import('./driving.js')
    const step=Driving.prototype.step
    Driving.prototype.step=function(...args){
      window.testWorld=this.world
      return step.apply(this,args)
    }
  })
  const scene=()=>page.evaluate(()=>{
    const {scene,track}=testWorld
    const trees=scene.children.filter(o=>o.isInstancedMesh&&o.name.startsWith('Monaco · '))
    return {id:track.id,detail:track.mapDetail,length:track.length,
      city:!!scene.getObjectByName('Monte Carlo · masonry and metalwork'),
      harbour:!!scene.getObjectByName('Port Hercule · coastal water'),
      hills:!!scene.getObjectByName('Maritime Alps · folds and limestone escarpments'),
      textures:performance.getEntriesByType('resource').filter(r=>r.name.includes('/textures/monaco/')).length,
      trees:trees.length>0,flatTrees:!!scene.getObjectByName('Tree line'),
      imports:performance.getEntriesByType('resource').filter(r=>r.name.includes('/monaco-max.js')).length}
  })
  await observe()
  await page.click('#chooseTrack')
  await page.click('[data-circuit="monaco"]')
  assert.equal(await page.getAttribute('[data-detail="performance"]','aria-pressed'),'true')
  await shot('chooser')
  await page.click('[data-detail="performance"]')
  await garage()
  const first=await scene()
  assert.deepEqual(first,{id:'monaco',detail:'performance',length:3337,harbour:false,hills:false,textures:0,city:false,trees:false,flatTrees:true,imports:0})
  await page.click('#chooseDetail')
  await page.click('[data-detail="max"]')
  await garage()
  await shot('garage')
  const max=await scene()
  assert.deepEqual(max,{...first,detail:'max',harbour:true,hills:true,textures:Object.keys(images).length,city:true,trees:true,flatTrees:false,imports:1})
  const crowd=await page.evaluate(()=>{
    const {scene,track}=testWorld
    // The harbour batches span multiple tiles. Read just the craft
    // component, including on interleaved geometry.
    function craftIds(name){
      const ids=new Set()
      scene.traverse(mesh=>{
        if(mesh.name!==name)return
        const craft=mesh.geometry.attributes.craft
        for(let i=0;i<craft.count;i++)ids.add(craft.getX(i))
      })
      return ids
    }
    const guests=new Set(),flags=craftIds('Monaco flags')
    const hullIds=craftIds('Port Hercule · yachts and pontoons')
    const deckIds=craftIds('Port Hercule · teak and polished steel')
    let chairs=0,open=0,seated=0,walking=0,clearance=Infinity
    for(const mesh of scene.children){
      if(mesh.name==='Monaco grandstand seats'){
        chairs+=mesh.count
        for(const down of mesh.geometry.attributes.seatOpen.array)open+=down
      }
    }
    // Draw buffers contain just the rows in the last camera. Check the
    // original seating plan, including guests outside the current view.
    const {seat,stance,craft}=track.streets.spectators
    for(let i=0;i<seat.count;i++){
      if(craft.getX(i))guests.add(craft.getX(i))
      const pose=stance.getW(i)
      if(pose>=2&&pose<3)seated++
      if(pose<3)continue
      walking++
      // Find the nearest point on the entire walk to each road sample.
      for(const p of track.centerline){
        const dx=p.x-seat.getX(i),dz=p.z-seat.getZ(i)
        const u=stance.getX(i),v=stance.getY(i)
        const d=Math.max(-3.5,Math.min(3.5,dx*u+dz*v))
        clearance=Math.min(clearance,Math.hypot(dx-u*d,dz-v*d)-p.halfWidth)
      }
    }
    return {chairs,open,seated,walking,clearance,fixed:hullIds.has(0),guests:guests.size,
      anchored:[...guests].every(id=>hullIds.has(id)&&deckIds.has(id)&&flags.has(id))}
  })
  assert.ok(crowd.chairs>crowd.open&&crowd.open>0)
  assert.equal(crowd.open,crowd.seated)
  assert.ok(crowd.walking>0&&crowd.clearance>1)
  assert.ok(crowd.fixed&&crowd.guests>0&&crowd.anchored)
  const water=await page.evaluate(()=>{
    const sea=testWorld.scene.getObjectByName('Port Hercule · coastal water')
    const {data,width,height}=sea.material.uniforms.shelter.value.image
    const at=(x,z)=>data[(560+z)*width+x+48]
    // Clamping a nonzero border would stretch a yacht's shadow out to sea.
    let edge=0
    for(let i=0;i<width;i++)edge+=data[i]+data[(height-1)*width+i]
    for(let j=0;j<height;j++)edge+=data[j*width]+data[(j+1)*width-1]
    return {edge,outer:[at(952,-243),at(1025,-137)]}
  })
  assert.deepEqual(water,{edge:0,outer:[255,255]})
  assert.equal(await page.inputValue('#graphics'),'max')
  assert.equal(await page.inputValue('#rivalDetail'),'quality')
  // Starting wet must work before the street shadow map has ever rendered.
  await chooseWeather(page,'rain')
  await page.reload()
  await page.click('#skipWheel', {timeout:90000})
  await garage()
  assert.equal(await page.textContent('#detailName'),'Max Max Max')
  assert.equal(await page.inputValue('#graphics'),'max')
  assert.equal(await page.isVisible('#weather.wet'),true)
  await observe()
  for(const rain of [true,false]){
    if(!rain)await chooseWeather(page,'clear')
    await page.click('#drive')
    await page.waitForSelector('#hud')
    const error=await page.locator('#view').evaluate(async canvas=>{
      for(let i=0;i<4;i++)await new Promise(requestAnimationFrame)
      return canvas.getContext('webgl2').getError()
    })
    assert.equal(error,0,rain?'cold start in rain':'switch from rain to clear')
    await page.keyboard.press('Escape')
    await page.click('#pausePanel [data-action=garage]')
    await garage()
    if(rain){
      await page.click('#aiRace')
      await page.click('#aiStart')
      await page.waitForSelector('#hud')
      // Leave the player stopped to isolate spray from the other six cars.
      await page.waitForFunction(()=>testWorld.scene.getObjectByName('Monaco · tire spray')?.visible)
      const grid=await page.evaluate(()=>{
        const {track,rival,renderer}=testWorld
        const reflected=track.reflected.children.filter(o=>o.name==='Monaco · reflected rival')
        return {count:reflected.length,linked:rival.grid.every(({body,reflection})=>
          reflected.includes(reflection)&&reflection.geometry===rival.far&&
          reflection.matrixWorld===body.matrixWorld),error:renderer.getContext().getError()}
      })
      assert.deepEqual(grid,{count:6,linked:true,error:0})
      await page.keyboard.press('Escape')
      await page.click('#pausePanel [data-action=garage]')
      await garage()
      assert.equal(await page.evaluate(()=>testWorld.track.reflected.getObjectByName('Monaco · reflected rival')),undefined)
    }
  }
  await page.click('#garage [data-open="settings"]')
  await page.click('#displayTab')
  await page.selectOption('#graphics','performance')
  assert.equal(await page.inputValue('#mapDetail'),'max')
  await page.click('#dismiss')
  await page.click('#chooseDetail')
  await page.click('[data-detail="max"]')
  assert.equal(await page.inputValue('#graphics'),'max')
  await page.click('#garage [data-open="settings"]')
  await page.click('#displayTab')
  await page.selectOption('#mapDetail','performance')
  await garage()
  assert.equal(await page.inputValue('#graphics'),'adaptive')
  assert.equal(await page.inputValue('#rivalDetail'),'balanced')
  assert.equal(await page.textContent('#detailName'),'Performance')
  await page.reload()
  await page.click('#skipWheel', {timeout:90000})
  await garage()
  assert.equal(await page.inputValue('#mapDetail'),'performance')
  await observe()
  assert.equal(await page.evaluate(()=>performance.getEntriesByType('resource').some(r=>r.name.includes('/monaco-max.js'))),false)
  await page.click('#garage [data-open="settings"]')
  await page.click('#displayTab')
  await page.selectOption('#mapDetail','max')
  await garage()
  assert.equal(await page.inputValue('#graphics'),'max')
  await page.click('#drive')
  await page.waitForSelector('#hud')
  const motion=await page.evaluate(async()=>{
    const {scene,renderer}=testWorld
    const palette=name=>{
      const shader={uniforms:{},vertexShader:'',fragmentShader:''}
      scene.getObjectByName(name).material.onBeforeCompile(shader,renderer)
      return shader.uniforms.vesselPoses.value
    }
    const poses=palette('Port Hercule · yachts and pontoons')
    const shared=['Port Hercule · teak and polished steel','Monaco flags',
      'Monaco fans & marshals','Monaco distant crowd'].every(name=>palette(name)===poses)
    const data=poses.image.data,before=data.slice()
    for(let i=0;i<4;i++)await new Promise(requestAnimationFrame)
    return {shared,valid:data.every(Number.isFinite),fixed:Array.from(data.slice(0,16)),
      moving:data.some((v,i)=>i>=16&&v!==before[i]),error:renderer.getContext().getError()}
  })
  assert.deepEqual(motion,{shared:true,valid:true,fixed:[1,0,0,0,0,1,0,0,0,0,1,0,0,0,0,1],moving:true,error:0})
  const [ratio,limit,pixels,expected]=await page.evaluate(()=>{
    const view=document.getElementById('view')
    const limit=Math.min(testWorld.renderer.capabilities.maxTextureSize/Math.max(innerWidth,innerHeight),
      Math.sqrt(3840*2160/(innerWidth*innerHeight)))
    const expected=testWorld.scene.userData.quality
      ?Math.min(devicePixelRatio,Math.sqrt(2073600/(innerWidth*innerHeight))):1.24
    return [view.width/innerWidth,limit,view.width*view.height,expected]
  })
  assert.ok(ratio>=Math.min(expected,limit)-.002)
  assert.ok(pixels<=8300000)
  await page.keyboard.press('Escape')
  await page.click('#pausePanel [data-action=garage]')
  await garage()
  await page.click('#chooseDetail')
  await page.click('[data-detail="performance"]')
  await garage()
  const light=await scene()
  assert.equal(light.detail,'performance')
  assert.equal(light.harbour,false)
  assert.equal(light.hills,false)
  assert.equal(light.trees,false)
  assert.equal(light.flatTrees,true)
}

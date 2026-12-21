import assert from 'node:assert/strict'
import {tracks,driftCourse} from '../tracks.js'
import {layoutFor} from '../layout.js'
import {sources} from '../max-textures.js'
import {chooseDrift,reloadPerformance} from './track-menu.mjs'

const garage=page=>page.waitForSelector('#drive',{timeout:60000})
const light='[data-detail="performance"]',full='[data-detail="max"]'
const observe=page=>page.evaluate(async()=>{
  const {Driving}=await import('./driving.js')
  const step=Driving.prototype.step
  Driving.prototype.step=function(...args){
    window.testWorld=this.world
    return step.apply(this,args)
  }
  performance.setResourceTimingBufferSize(3000)
})
async function choose(page,id,button){
  await page.click('#chooseTrack')
  await page.click('[data-circuit="'+id+'"]')
  const info=tracks.find(t=>t.id===id)
  assert.equal(await page.textContent('#detailTrack'),info.name+' · '+info.layout)
  assert.ok((await page.textContent('#detailPreview')).includes(info.preview))
  assert.equal(await page.getAttribute('#detailFlag','data-track'),id)
  await page.click(button)
  await garage(page)
}
async function back(page){
  await page.keyboard.press('Escape')
  await page.click('#pausePanel [data-action="garage"]')
  await garage(page)
}
async function inspect(page,{id,name}){
  const state=await page.evaluate(async name=>{
    for(let i=0;i<4;i++)await new Promise(requestAnimationFrame)
    const {scene,track,renderer}=testWorld
    const gl=renderer.getContext(),seen=new Set()
    let crowds=0,walkers=0,branches=0,clearance=Infinity,invalid=0,trees=0
    scene.traverse(o=>{
      const geom=o.geometry
      if(!geom)return
      if(o.isInstancedMesh&&geom.attributes.botany){
        trees+=o.count
        branches+=geom.index.count
      }
      if(!seen.has(geom)){
        seen.add(geom)
        for(const key of ['position','color','uv']){
          const values=geom.attributes[key]?.array
          if(values)for(const x of values)if(!Number.isFinite(x))invalid++
        }
      }
      if(o.name!==name+' fans & marshals')return
      const {seat,stance}=geom.attributes
      crowds+=seat.count
      for(let k=0;k<seat.count;k++){
        if(stance.getW(k)<3)continue
        walkers++
        for(const p of track.centerline){
          const x=p.x-seat.getX(k),z=p.z-seat.getZ(k)
          const u=stance.getX(k),v=stance.getY(k)
          const t=Math.max(-3.5,Math.min(3.5,x*u+z*v))
          clearance=Math.min(clearance,Math.hypot(x-u*t,z-v*t)-p.halfWidth)
        }
      }
    })
    const verge=scene.getObjectByName(name+' · Windblown verge')?.geometry
    const plants=verge&&verge.instanceCount<=verge.getAttribute('root').count&&
      verge.getAttribute('root').data.array.every(Number.isFinite)
    const live=plants&&!!scene.getObjectByName(name+' flags')&&!!scene.getObjectByName(name+' · Ridges')&&
      (['bahrain','mesa'].includes(track.id)||!!scene.getObjectByName(name+' · Woodland'))
    if(track.id==='mesa'){
      for(const label of ['Pump rotor','Balloon 1']){
        const mesh=scene.getObjectByName(name+' · '+label)
        if(!mesh||Math.abs(mesh.matrixWorld.elements[13])<4||!mesh.matrixWorld.equals(mesh.matrix))invalid++
      }
    }
    const images=performance.getEntriesByType('resource').map(r=>new URL(r.name).pathname)
    return {id:track.id,length:track.length,detail:track.mapDetail,live,images,
      flat:['Tree line','Frosted spruce','Desert scrub'].some(n=>!!scene.getObjectByName(n)),
      trees,branches,crowds,walkers,clearance,invalid,gl:gl.getError(),lost:gl.isContextLost(),
      fullSize:renderer.domElement.width>=innerWidth&&!!track.streets.camera&&!!scene.userData.sunAtlas,textures:renderer.info.memory.textures}
  },name)
  assert.equal(state.id,id)
  assert.equal(state.detail,'max')
  assert.equal(state.length,layoutFor(id).length)
  assert.ok(state.live&&!state.flat&&state.trees>0&&state.branches>0,name+' scenery')
  assert.ok(state.crowds>0&&state.walkers>0&&state.clearance>.5,name+' pedestrians '+state.clearance)
  assert.equal(state.invalid,0,name+' geometry')
  assert.ok(!state.lost&&!state.gl&&state.fullSize,name+' graphics')
  for(const file of Object.values(sources(id))){
    assert.ok(state.images.some(path=>path.endsWith('/textures/'+file)),name+' · '+file)
  }
  return state.textures
}

// Fresh desktop Playwright page, 1280 × 720.
export async function maxMapsTest(page,shot=async()=>{}){
  await garage(page)
  await reloadPerformance(page)
  await observe(page)
  assert.equal(await page.inputValue('#mapDetail'),'performance')
  await choose(page,'mesa',light)
  assert.equal(await page.evaluate(()=>performance.getEntriesByType('resource')
    .some(r=>/\/(?:max-[\w-]+\.js|monaco-max\.js|textures\/(?:tracks|monaco)\/)/.test(r.name))),false)
  const initial=await page.evaluate(()=>testWorld.renderer.info.memory.textures)
  const venues=tracks.filter(({id})=>id!=='monaco')
  for(const info of venues){
    await choose(page,info.id,full)
    assert.equal(await page.inputValue('#mapDetail'),'max')
    assert.equal(await page.inputValue('#graphics'),'max')
    assert.equal(await page.inputValue('#rivalDetail'),'quality')
    await page.click('#drive')
    await page.waitForSelector('#hud')
    const textures=await inspect(page,info)
    assert.ok(textures<initial+48,info.name+' releases the prior map')
    await shot(info.id)
    await back(page)
  }
  await chooseDrift(page)
  await page.click('#drive')
  await page.waitForSelector('#driftHint')
  await inspect(page,driftCourse)
  await shot('drift')
  await back(page)
  assert.equal(await page.evaluate(()=>testWorld.track.id),venues.at(-1).id)
  assert.equal(await page.evaluate(()=>testWorld.track.mapDetail),'max')
  await page.reload()
  await page.click('#skipWheel', {timeout:90000})
  await garage(page)
  await observe(page)
  assert.equal(await page.inputValue('#mapDetail'),'max')
  await page.click('#chooseDetail')
  await page.click(light)
  await garage(page)
  assert.equal(await page.inputValue('#graphics'),'adaptive')
  assert.equal(await page.inputValue('#rivalDetail'),'balanced')
  assert.equal(await page.evaluate(()=>testWorld.track.mapDetail),'performance')
}

// An invalid response, as from an offline proxy, must never leave the
// garage stuck at the loading screen or select a half-built scene.
export async function maxFallbackTest(page){
  await garage(page)
  await observe(page)
  const pattern='**/textures/tracks/snow_02_diff_1k.jpg'
  const corrupt=r=>r.fulfill({contentType:'image/jpeg',body:'invalid'})
  await page.route(pattern,corrupt)
  await choose(page,'kelo',full)
  assert.equal(await page.isVisible('#loadError'),true)
  assert.equal(await page.inputValue('#mapDetail'),'performance')
  assert.equal(await page.inputValue('#graphics'),'adaptive')
  assert.equal(await page.evaluate(()=>testWorld.track.mapDetail),'performance')
  await page.unroute(pattern,corrupt)
  await page.click('#chooseDetail')
  await page.click(full)
  await garage(page)
  assert.equal(await page.isVisible('#loadError'),false)
  assert.equal(await page.evaluate(()=>testWorld.track.mapDetail),'max')
  assert.equal(await page.inputValue('#graphics'),'max')
}

// Fresh Playwright page at the garage. Check the actual graphics controls,
// the loaded scene and the drawing buffer after a one-click selection.
import assert from 'node:assert/strict'
import {images} from '../monaco-textures.js'

export async function mapDetailTest(page,shot=async()=>{}){
  const garage=()=>page.waitForSelector('#drive',{timeout:60000})
  await garage()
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
  assert.equal(await page.inputValue('#graphics'),'max')
  assert.equal(await page.inputValue('#rivalDetail'),'quality')
  await page.reload()
  await garage()
  assert.equal(await page.textContent('#detailName'),'Max Max Max')
  assert.equal(await page.inputValue('#graphics'),'max')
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
  const [ratio,limit,pixels]=await page.evaluate(()=>{
    const view=document.getElementById('view')
    const limit=Math.min(testWorld.renderer.capabilities.maxTextureSize/Math.max(innerWidth,innerHeight),
      Math.sqrt(3840*2160/(innerWidth*innerHeight)))
    return [view.width/innerWidth,limit,view.width*view.height]
  })
  assert.ok(ratio>=Math.min(1.24,limit-.002))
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

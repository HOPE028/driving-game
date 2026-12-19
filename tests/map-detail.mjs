// Fresh Playwright page at the garage. The map preference selects geometry
// at load time, independently of the renderer and the current car.
import assert from 'node:assert/strict'

export async function mapDetailTest(page,shot=async()=>{}){
  const garage=()=>page.waitForSelector('#drive',{timeout:60000})
  await garage()
  await page.evaluate(async()=>{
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
      trees:trees.length>0,flatTrees:!!scene.getObjectByName('Tree line'),
      imports:performance.getEntriesByType('resource').filter(r=>r.name.includes('/monaco-max.js')).length}
  })
  await page.click('#chooseTrack')
  await page.click('[data-circuit="monaco"]')
  assert.equal(await page.getAttribute('[data-detail="performance"]','aria-pressed'),'true')
  await shot('chooser')
  await page.click('[data-detail="performance"]')
  await garage()
  const first=await scene()
  assert.deepEqual(first,{id:'monaco',detail:'performance',length:3337,city:false,trees:false,flatTrees:true,imports:0})
  await page.click('#chooseDetail')
  await page.click('[data-detail="max"]')
  await garage()
  await shot('garage')
  const max=await scene()
  assert.deepEqual(max,{...first,detail:'max',city:true,trees:true,flatTrees:false,imports:1})
  assert.equal(await page.inputValue('#graphics'),'adaptive')
  await page.reload()
  await garage()
  assert.equal(await page.textContent('#detailName'),'Max Max Max')
  await page.click('#garage [data-open="settings"]')
  await page.click('#displayTab')
  await page.selectOption('#graphics','performance')
  assert.equal(await page.inputValue('#mapDetail'),'max')
  await page.selectOption('#mapDetail','performance')
  await garage()
  assert.equal(await page.textContent('#detailName'),'Performance')
  await page.reload()
  await garage()
  assert.equal(await page.inputValue('#mapDetail'),'performance')
  assert.equal(await page.evaluate(()=>performance.getEntriesByType('resource').some(r=>r.name.includes('/monaco-max.js'))),false)
}

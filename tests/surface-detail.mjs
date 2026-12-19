import assert from 'node:assert/strict'

// Optional Playwright check on a fresh page. Drive every car on the same
// runoff, then change tracks in the garage and check the new surface maps.
export async function surfaceDetailTest(page, {output}={}) {
  const errors=[]
  const onError=e=>errors.push(e.message)
  const onLog=m=>{if(m.type()==='error')errors.push(m.text())}
  page.on('pageerror',onError)
  page.on('console',onLog)
  const ready=()=>page.waitForSelector('#drive',{timeout:60000})
  await ready()
  await page.evaluate(async()=>{
    const {Driving}=await import('./driving.js')
    const step=Driving.prototype.step
    Driving.prototype.step=function(...args){
      window.surfaceGame=this
      step.apply(this,args)
    }
    window.restoreStep=()=>{Driving.prototype.step=step}
  })
  const fleet=[]
  async function drive(track,spots) {
    await page.click('#drive')
    await page.waitForFunction(()=>window.surfaceGame && document.body.dataset.mode==='drive')
    const {id,maps}=await page.evaluate(()=>{
      const {car,world}=surfaceGame
      const maps=['Asphalt','Infield','Gravel traps','Grid and edge markings'].map(name=>{
        const {map}=world.scene.getObjectByName(name).material
        return {width:map.image.width,mips:map.generateMipmaps}
      })
      return {id:car.spec.id,maps}
    })
    assert.ok(maps.every(map=>map.mips))
    assert.ok(maps[0].width>1024 && maps[1].width>512 && maps[2].width>512)
    for(const [name,s,lateral,expected] of spots){
      await page.evaluate(({s,lateral})=>{
        const {car,world,ride,trial}=surfaceGame
        const p=world.track.sample(s)
        // Start each surface probe from rest without the countdown driver.
        trial.reset()
        car.reset(p.x+p.nx*lateral,p.z+p.nz*lateral,p.yaw)
        trial.road=world.track.locate(car.x,car.z)
        trial.distance=s
        ride.followYaw=p.yaw
        surfaceGame.pose.capture(car,ride)
        world.tires.reset()
      },{s,lateral})
      await page.keyboard.down('w')
      await page.waitForFunction(()=>surfaceGame.car.speed>1.5)
      await page.keyboard.up('w')
      const contacts=await page.evaluate(()=>surfaceGame.car.tireContacts.map(t=>t?.surface))
      assert.deepEqual(contacts,Array(4).fill(expected),id+' on '+name)
      if(output)await page.screenshot({path:output+'/'+track+'-'+id+'-'+name+'.png'})
    }
    await page.keyboard.press('Escape')
    await page.click('#pausePanel [data-action="garage"]')
    return id
  }
  try {
    const count=await page.locator('#carOptions [data-car]').count()
    for(let i=0;i<count;i++){
      if(i){
        await page.click('#nextCar')
        await page.click('#carPreview')
      }
      await ready()
      fleet.push(await drive('tsukuba',[['grass',1390,-8.6,'grass'],['trap',242,-13,'gravel']]))
    }
    assert.equal(new Set(fleet).size,count)
    for(const id of ['monza','bahrain']){
      await page.click('#chooseTrack')
      await page.click('[data-circuit="'+id+'"]')
      await page.click('[data-detail="performance"]')
      await ready()
      if(id==='monza')await page.click('#weather')
      await drive(id,id==='monza' ? [['wet',365,-10,'grass']] : [['desert',340,-11,'gravel']])
      if(id==='monza')await page.click('#weather')
    }
    assert.deepEqual(errors,[])
    return fleet
  } finally {
    page.off('pageerror',onError)
    page.off('console',onLog)
    await page.evaluate(()=>{restoreStep();delete window.restoreStep;delete window.surfaceGame})
  }
}

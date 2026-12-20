import assert from 'node:assert/strict'
import {CARS as catalog,garageCars as CARS} from '../cars.js'
import {garageStats} from '../garage-stats.js'

// Fresh garage. Browsing or dismissing the gallery must never fetch a car,
// including the Silvia's separate cabin, or overwrite the saved selection.
export async function carPreviewTest(page){
  await page.waitForSelector('#drive',{timeout:60000})
  const models=[]
  const record=request=>{
    const path=new URL(request.url()).pathname
    if(path.endsWith('.glb'))models.push(path.split('/').at(-1))
  }
  const saved=()=>page.evaluate(()=>JSON.parse(localStorage.getItem('apex.prefs.2')))
  const check=async spec=>{
    assert.equal(await page.innerText('#previewName'),spec.name)
    assert.equal(await page.getAttribute('#carOptions .previewing','data-car'),spec.id)
    const image=page.locator('#previewArt img')
    await image.evaluate(img=>img.decode())
    assert.ok((await image.getAttribute('src')).endsWith('/'+spec.id+'.webp'))
  }
  page.on('request',record)
  try{
    await page.locator('#swatches button').nth(3).click()
    const before=await saved()
    await page.click('#prevCar')
    await check(CARS.at(-1))
    await page.click('#nextPreview')
    for(const car of CARS){
      await check(car)
      await page.keyboard.press('ArrowRight')
    }
    await check(CARS[0])
    await page.locator('[data-car="s13"]').hover()
    await check(CARS.find(car=>car.id==='s13'))
    await page.keyboard.press('Escape')
    assert.equal(await page.isVisible('#menu'),false)
    await page.click('#cars')
    await check(CARS[0])
    await page.click('#carPreview')
    assert.deepEqual(await saved(),before)
    assert.deepEqual(models,[])

    await page.route('**/models/laferrari.glb',route=>route.abort(),{times:1})
    await page.click('#nextCar')
    await check(CARS[1])
    await page.locator('[data-car="laferrari"]').hover()
    await check(CARS.find(car=>car.id==='laferrari'))
    await page.click('#previewArt img')
    await page.waitForSelector('#loadError')
    assert.deepEqual(await saved(),before)
    assert.equal(await page.getAttribute('#cars','value'),String(catalog.indexOf(CARS[0])))
    await page.click('#cars')
    await page.click('[data-car="laferrari"]')
    await page.waitForSelector('#drive',{timeout:60000})
    assert.equal((await saved()).car,1)
    assert.equal(await page.isVisible('#loadError'),false)
    assert.deepEqual(models,['laferrari.glb','laferrari.glb'])
  }finally{
    page.off('request',record)
  }
}

async function checkStats(page,spec){
  const stats=garageStats(spec)
  const rows=await page.locator('.stats').getByRole('meter').evaluateAll(meters=>meters.map(row=>{
    const number=row.querySelector('strong'),bar=row.querySelector('i')
    return {
      id:number.id,value:number.textContent,score:Number(row.ariaValueNow),
      width:parseFloat(getComputedStyle(bar).width),fill:parseFloat(getComputedStyle(bar,'::before').width)
    }
  }))
  assert.deepEqual(rows.map(row=>row.id),Object.keys(stats))
  for(const row of rows){
    const {value,percent}=stats[row.id]
    assert.equal(row.value,String(value))
    assert.equal(row.score,Math.round(percent))
    assert.ok(row.width>0&&Math.abs(row.fill-row.width*percent/100)<1,spec.id+' '+row.id)
  }
}

// Fresh desktop page. Enter should follow each link without starting a drive.
export async function garageLinksTest(page){
  await page.waitForSelector('#drive',{timeout:60000})
  const repo='https://github.com/HOPE028/driving-game'
  const links=page.locator('#garage header').getByRole('link')
  const respond=route=>route.fulfill({contentType:'text/html',body:'GitHub'})
  await page.context().route('https://github.com/**',respond)
  try{
    for(const [i,url] of [repo,repo+'/issues/new'].entries()){
      await page.keyboard.press('Tab')
      const link=links.nth(i)
      assert.ok(await link.evaluate(a=>a.matches(':focus-visible')))
      assert.equal(await link.getAttribute('href'),url)
      const opened=page.waitForEvent('popup',{timeout:5000})
      await page.keyboard.press('Enter')
      const tab=await opened
      assert.equal(tab.url(),url)
      assert.ok(await tab.evaluate(()=>window.opener===null))
      await tab.close()
      assert.ok(await page.isVisible('#drive'))
    }
  }finally{
    await page.context().unroute('https://github.com/**',respond)
  }
}

// Sweep a full turn in hub space so steering and suspension travel don't
// count as wobble. Check the visible lower sidewall and the tread height.
async function checkPorsche(page){
  const wheels=await page.evaluate(async()=>{
    const {Vector3}=await import('three')
    const {view,pose,world}=currentCar
    const car=Object.create(pose.car),v=new Vector3()
    const range=values=>Math.max(...values)-Math.min(...values)
    const results=['FL','FR','RL','RR'].map(corner=>{
      const hub=view.model.getObjectByName('Hub'+corner)
      const rim=hub.getObjectByName('Wheel'+corner),mesh=rim.children[0]
      const p=mesh.geometry.attributes.position,side=Math.sign(hub.position.x)
      const edge=[],floor=[]
      for(let i=0;i<24;i++){
        car.frontSpin=car.rearSpin=i*Math.PI/12
        view.pose(car,pose.ride,world.track)
        mesh.updateWorldMatrix(true,false)
        const local=hub.matrixWorld.clone().invert().multiply(mesh.matrixWorld)
        let x=-Infinity,y=Infinity
        for(let j=0;j<p.count;j++){
          v.fromBufferAttribute(p,j).applyMatrix4(local)
          if(v.y<-.26)x=Math.max(x,side*v.x)
          y=Math.min(y,v.y)
        }
        edge.push(x);floor.push(y)
      }
      return {corner,spin:rim.rotation.x,lateral:range(edge),vertical:range(floor)}
    })
    view.pose(pose.car,pose.ride,world.track)
    return results
  })
  for(const w of wheels){
    assert.ok(w.spin>6&&w.lateral<.001&&w.vertical<.001,JSON.stringify(w))
  }
}

async function checkSilvia(page,cockpit){
  const parts=await page.evaluate(()=>{
    const {view,world,pose}=currentCar
    const part=name=>view.model.getObjectByName(name)
    const visible=new Set()
    view.model.traverseVisible(item=>visible.add(item))
    const steering=part('Silvia_Steering'),cluster=part('Interior_Cluster')
    const mirror=part('Interior_Mirror')
    const test=Object.create(pose.car)
    test.steering+=.15
    test.driftAngle=.6;test.drifting=true
    const meter=part('Silvia_31').material[1].map
    const initial=meter.version
    const before=steering.parent.rotation.z
    view.pose(test,pose.ride,world.track)
    const steers=steering.parent.rotation.z!==before
    view.pose(pose.car,pose.ride,world.track)
    const corners=['FL','FR','RL','RR'].every(corner=>{
      const hub=part('Hub'+corner),wheel=part('Wheel'+corner)
      return wheel.parent===hub&&part(wheel.name+'_Caliper').parent===hub&&
        ['Disc','Rim','Tire'].every(role=>part(wheel.name+'_'+role).parent===wheel)
    })
    return {
      corners,steers,live:cluster.material.map.version>1,slip:meter.version>initial,
      cockpit:[part('Silvia_53'),cluster,mirror].filter(o=>visible.has(o)).length,
      original:visible.has(part('Interior_Seats')),oldWheel:visible.has(part('Steer_Wheel')),
      mirror:part('Body_Mirror').material.map===world.rear.target.texture&&mirror.material.map===world.rear.target.texture,
      tail:!!view.mats.Tail.emissiveMap
    }
  })
  assert.deepEqual(parts,{corners:true,steers:true,live:true,slip:cockpit,
    cockpit:cockpit?3:0,original:!cockpit,oldWheel:false,mirror:cockpit,tail:true})
}

async function checkSTIAndRaptor(page,cockpit){
  const rig=await page.evaluate(()=>{
    const {view,world,pose,car}=currentCar
    const part=name=>view.model.getObjectByName(name)
    const instruments=['Interior_Gauge','Interior_Pedals','Interior_Screen'].map(part)
    const mirror=part('Interior_Mirror')
    const corners=['FL','FR','RL','RR'].every(corner=>{
      const hub=part('Hub'+corner),wheel=part('Wheel'+corner)
      return wheel.parent===hub&&hub.visible!==currentCar.cockpit&&
        Math.abs(hub.position.z)===(car.spec.wheelbase/2)&&
        part(wheel.name+'_Tire').parent===wheel
    })
    const braking=Object.assign(Object.create(pose.car),{braking:true,steering:.15})
    view.pose(braking,pose.ride,world.track)
    const lights=view.mats.Tail.emissiveIntensity
    const steering=part('HubFL').rotation.y===.15&&part('HubRL').rotation.y===0
    view.pose(pose.car,pose.ride,world.track)
    return {corners,steering,lights,live:instruments.every(m=>m.material.map.version>1),
      visible:[...instruments,mirror].filter(m=>m.visible).length,
      mirror:mirror.material.map===world.rear.target.texture}
  })
  assert.deepEqual(rig,{corners:true,steering:true,lights:5,live:true,visible:cockpit?4:0,mirror:cockpit})
}

// Check the actual rig in motion, including the transition back to an
// exterior camera. A turning wheel must never take the paddles with it.
async function checkLamborghini(page,cockpit){
  const parts=await page.evaluate(()=>{
    const {view,world,pose}=currentCar
    const visible=new Set()
    view.model.traverseVisible(item=>visible.add(item))
    const part=name=>view.model.getObjectByName(name)
    const rim=part('Lamborghini_Rim'),paddles=part('Lamborghini_Paddles')
    const display=part('Interior_Cluster'),nav=part('Interior_Navigation')
    const mirror=part('Interior_Mirror')
    view.root.updateMatrixWorld(true)
    const before=rim.matrixWorld.clone(),fixed=paddles.matrixWorld.clone()
    // Change only the rendered steering angle and restore it before the frame.
    const turn=Object.create(pose.car)
    turn.steering+=.08
    view.pose(turn,pose.ride,world.track)
    view.root.updateMatrixWorld(true)
    const independent=!before.equals(rim.matrixWorld)&&fixed.equals(paddles.matrixWorld)
    view.pose(pose.car,pose.ride,world.track)
    view.root.updateMatrixWorld(true)
    return {
      visible:[rim,paddles,display,nav].filter(item=>visible.has(item)).length,
      independent,
      live:display.material.map.version>1&&nav.material.map.version>1,
      mirror:visible.has(mirror)&&mirror.material.map===world.rear.target.texture,
      oldWheel:[...visible].some(item=>item.name.startsWith('Steer_'))
    }
  })
  assert.deepEqual(parts,{visible:cockpit?4:0,independent:true,live:true,mirror:cockpit,oldWheel:false})
}

// Fresh Playwright page, already at the game. Exercise car-specific paint,
// all camera modes and full garage round trips with the same WebGL context.
export async function garageTest(page,{cycles=2,output}={}){
  const errors=[]
  const report=e=>errors.push(e.message)
  page.on('pageerror',report)
  await page.waitForSelector('#drive',{timeout:60000})
  await page.evaluate(async()=>{
    const {Driving}=await import('./driving.js')
    const step=Driving.prototype.step
    Driving.prototype.step=function(...args){
      window.currentCar=this
      step.apply(this,args)
    }
  })
  const shot=id=>output&&page.screenshot({path:output+'/'+id+'.png'})
  const resources={}
  const count=await page.locator('#carOptions [data-car]').count()
  assert.equal(count,CARS.length)
  await checkStats(page,CARS[0])
  for(let round=0;round<cycles;round++){
    for(let i=1;i<=count;i++){
      await page.click('#nextCar')
      await page.click('#carPreview')
      await page.waitForSelector('#drive',{timeout:60000})
      assert.equal(await page.getAttribute('#cars','value'),String(catalog.indexOf(CARS[i%count])))
      await checkStats(page,CARS[i%count])
      const id=await page.evaluate(()=>currentCar.car.spec.id)
      const paint=(i+2)%7
      if(!round){
        await shot(id)
        await page.locator('#swatches button').nth(paint).click()
      }
      assert.equal(await page.locator('#swatches button').nth(paint).getAttribute('aria-pressed'),'true')
      await page.click('#drive')
      await page.keyboard.down('w')
      await page.waitForSelector('#hud[data-hints=driving]')
      await page.waitForFunction(()=>currentCar.car.speed>12&&+document.querySelector('#speed').textContent>=45)
      const info=await page.evaluate(()=>{
        const {car,pose,view,world}=currentCar
        const {geometries,textures}=world.renderer.info.memory
        const spin=view.model.getObjectByName('WheelFL').rotation.x
        // The left front trails the live wheel by at most one tick. The
        // F1 simulation also interpolates each tire's offset from the axle.
        const radius=car.spec.frontWheelRadius??car.spec.wheelRadius
        const left=c=>c.frontSpin-(c.frontSpinOffset??0)
        return {geometries,textures,spin:spin>0&&spin===left(pose.car)&&
          Math.abs(left(car)-spin)*radius<=car.speed/120+.001}
      })
      assert.ok(info.spin,id+' interpolated front left wheel')
      if(id==='gt3rs'&&!round)await checkPorsche(page)
      if(round)assert.deepEqual(info,resources[id],id+' entered the same race with different resource counts')
      else resources[id]=info
      if(!round)await shot(id+'-chase')
      await page.keyboard.up('w')
      for(const angle of ['cockpit','hood','high','chase']){
        await page.keyboard.press('c')
        await page.waitForFunction(angle=>currentCar.angle===angle,angle)
        assert.equal(await page.evaluate(()=>currentCar.cockpit),angle==='cockpit')
        if(id==='countach'||id==='aventador')await checkLamborghini(page,angle==='cockpit')
        if(id==='s13')await checkSilvia(page,angle==='cockpit')
        if(id==='sti'||id==='raptor')await checkSTIAndRaptor(page,angle==='cockpit')
        if(!round&&angle!=='chase')await shot(id+'-'+angle)
      }
      await page.keyboard.press('Escape')
      await page.click('#pausePanel [data-action="garage"]')
    }
  }
  page.off('pageerror',report)
  assert.deepEqual(errors,[])
  return resources
}

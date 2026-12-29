// Usage: NODE_PATH=<existing node_modules> node tests/county-street.mjs "Gotham Museum" [rain] [standard]
// Sweep all three building ranges with highway=trigate/6270/6.4 approach air [performance|standard] [rain].
// Pass "dial" for the isolated cockpit-depth test, e.g. "Gotham Courthouse" dial.
// One county street, the production WebGL environment and a moving camera.
// This is a close-up art check. It does not measure a full race or endurance.
import {createRequire} from 'node:module'
import {fileURLToPath} from 'node:url'
import {tmpdir} from 'node:os'
import {resolve} from 'node:path'
import {mkdirSync,readFileSync,rmSync,writeFileSync,mkdtempSync} from 'node:fs'
import {execFileSync} from 'node:child_process'
import assert from 'node:assert/strict'
import {county} from '../gotham-county.js'

const name=process.argv[2],wet=process.argv.includes('rain')
const detailed=!process.argv.includes('performance'),ultra=detailed&&!process.argv.includes('standard')
// "right" or "left" inspects the return, then the rear of the same plot.
const corner=process.argv.includes('right')?1:process.argv.includes('left')?-1:0
const dial=process.argv.includes('dial')
// "arrival" continues off the street to check gates from the driver's seat.
const arrival=process.argv.includes('arrival')
// A short sweep preserves camera positions, resolution and all memory guards.
const parcel=process.argv.includes('parcel')
// Compare automatic display tiers with the actual city post-processing
// passes. Run just this short scene and never start the full driving game.
const display=process.argv.includes('display')&&!parcel&&!dial
// Exercise the optional fixed output on a 16:9 view. Use the same
// camera, time and browser-family ceiling as the smaller checks.
const uhd=display&&ultra&&process.argv.includes('uhd')
const level=process.argv.includes('recovery')?4:0
const brief=display||parcel||process.argv.includes('brief')
// Use the real moving clouds and moon for water and skyline comparisons.
// A final bearing (degrees) on highway=trigate/3190/12/-75 looks sideways.
const air=process.argv.includes('air')
const dock=process.argv.includes('dock')
// Sweep forwards while crossing multiple tile and detail boundaries.
const audit=process.argv.includes('audit')
const profile=process.argv.includes('profile')
// A main span can be hundreds of metres from the nearest building.
// Exercise the same speed with a portal crossing instead of a block sweep.
const crossing=process.argv.includes('crossing')
const approach=crossing||process.argv.includes('approach')
if(!detailed&&(!approach||display||dial||parcel))throw Error('Use performance for a highway or terminal approach')
if(crossing&&!name.startsWith('highway='))throw Error('Select a highway bridge')
if(approach&&!/^(highway|terminal)=/.test(name))throw Error('Choose a highway or the terminal for the approach sweep')
const skyline=process.argv.includes('skyline')
const custom=/^(street|ramp|node|court|highway|terminal)=/.test(name)
assert.ok(custom||county.places.some(p=>p.name===name),'Expected a county destination or street=..., ramp=..., node=..., court=x/z[/heading/look], terminal=u/v/heading/look or highway=key/metres/signedLane')
const {chromium}=createRequire(import.meta.url)('playwright')
const mac=process.platform==='darwin',temp=mac?'/private/tmp':tmpdir()
const lock=resolve(temp,'velocity-chrome.lock'),owner='county-street '+process.pid+' '+crypto.randomUUID()
const root=fileURLToPath(new URL('../',import.meta.url))
const url='http://127.0.0.1/'
const system=(program,...args)=>execFileSync(program,args,{encoding:'utf8',timeout:1200})
function pressure(){
  if(mac&&system('sysctl','-n','kern.memorystatus_vm_pressure_level').trim()!=='1')throw Error('Memory pressure')
}
function family(pid){
  const rows=system('ps','-axo','pid=,ppid=,rss=').trim().split('\n').map(l=>l.trim().split(/\s+/).map(Number))
  const ids=new Set([pid])
  for(const next of ids)for(const [child,parent] of rows)if(parent===next)ids.add(child)
  return rows.filter(([id])=>ids.has(id)).reduce((sum,[,,rss])=>sum+rss,0)
}
let server,watch,limit,peak=0,success=false
pressure()
mkdirSync(lock)
writeFileSync(lock+'/owner',owner,{flag:'wx'})
try{
  const out=mkdtempSync(resolve(temp,'county-view-'))
  server=await chromium.launchServer({channel:'chrome',headless:true,timeout:7000,
    args:['--disable-sync','--disable-background-networking','--disable-component-update',
      // A short-lived test process never spans a Chrome update. Avoid
      // leaving a macOS update clone behind if the memory guard fires.
      ...(mac?['--disable-features=MacAppCodeSignClone']:[]),
      '--no-first-run','--renderer-process-limit=1','--js-flags=--max-old-space-size=384']})
  const pid=server.process().pid
  const check=()=>{
    pressure()
    peak=Math.max(peak,family(pid))
    if(peak>=(parcel?1024:2048)*1024)throw Error('Browser family memory limit')
  }
  const guard=new Promise((_,reject)=>{
    limit=setTimeout(()=>reject(Error('Street check timed out')),25000)
    watch=setInterval(()=>{try{check()}catch(error){reject(error)}},250)
  })
  async function inspect(){
    const browser=await chromium.connect(server.wsEndpoint())
    const viewport=uhd?{width:1920,height:1080}:display?{width:1920,height:992}:{width:1280,height:720}
    const page=await browser.newPage({viewport,deviceScaleFactor:1})
    const errors=[],wallSheets=[]
    page.on('pageerror',e=>errors.push(e.message))
    page.on('crash',()=>errors.push('Renderer crashed'))
    page.on('console',m=>{if(m.type()==='error')errors.push(m.text())})
    await page.route('**/*',route=>{
      const href=route.request().url()
      if(!href.startsWith(url))return route.abort()
      const file=new URL(href).pathname.split('/').at(-1)
      if(file.startsWith('bays')&&file.endsWith('.webp'))wallSheets.push(file)
      if(href===url)return route.fulfill({contentType:'text/html',body:
        '<style>body{margin:0;background:#111}</style><script type="importmap">{"imports":{"three":"/vendor/three.module.min.js"}}</script>'})
      const path=resolve(root,decodeURIComponent(new URL(href).pathname.slice(1)))
      return path.startsWith(root)?route.fulfill({path}):route.abort()
    })
    await page.goto(url)
    const meta=await page.evaluate(async({name,wet,detailed,ultra,skyline,dial,corner,arrival,dock,parcel,display,level,approach,profile,uhd,audit,crossing,air})=>{
      const T=await import('three')
      const {county}=await import('/gotham-county.js')
      const {landmarks,piers}=await import('/gotham-geography.js')
      const {loadCounty}=await import('/gotham-world.js')
      // Opt in only for diagnosing a location, never during timing runs.
      if(audit){
        const {Batch}=await import('/scenery.js')
        const draw=Batch.prototype.quad
        Batch.prototype.quad=function(a,b,c,d,...rest){
          for(const p of [a,b,c,d])if(!p.every(Number.isFinite))throw Error(this.name+' bad vertex '+p)
          return draw.call(this,a,b,c,d,...rest)
        }
        const box=T.BufferGeometry.prototype.computeBoundingBox
        T.BufferGeometry.prototype.computeBoundingBox=function(){
          if(this.attributes.position?.array.some(n=>!Number.isFinite(n)))throw Error('Invalid position')
          return box.call(this)
        }
      }
      const {closestStreet}=await import('/gotham-network.js')
      const [mode,ref,arm,lane,look]=name.split(/[=/]/)
      const inside=mode==='court'&&lane!==undefined
      const yard=mode==='terminal'?await import('/gotham-terminal.js'):null
      const bearing=Number(lane??0)*Math.PI/180
      const site=mode==='court'?{x:Number(ref),z:Number(arm),height:7}:landmarks.find(l=>l.name===name)
      if(parcel){
        const {inspectParcel}=await import('/tests/county-parcel.mjs')
        return inspectParcel(site,{corner,skyline})
      }
      const pier=dock&&piers.find(p=>p.berth&&p.berth===({yacht:'sail',ferryHall:'ferry'})[site?.kind])
      if(dock&&!pier)throw Error('Expected a waterfront destination')
      const junction=mode==='node'&&county.junctions.nodes[Number(ref)]?.approaches?.[Number(arm??0)]
      const highway=mode==='highway'?county.network.main.get(ref):null
      const manual=yard?county.network.streets.find(r=>r.name==='Tricorner Yards'):
        highway??(mode==='street'?county.network.lines.find(r=>r.name===ref):
        mode==='ramp'?county.network.ramps.find(r=>String(r.number)===ref):junction?.road)
      const at=yard?450+Number(ref):highway?Number(arm):junction?.s??(mode==='ramp'?manual?.length*Number(arm??.55):manual?.length*.6)
      const origin=manual?manual.sample(at):mode==='court'?closestStreet(county.network.streets,site).p:county.places.find(p=>p.name===name).spawn
      const {road,p}=manual?{road:manual,p:origin}:closestStreet(county.network.streets,origin)
      if(!county.county||county.locate(origin.x,origin.z,road.level).water||p.error>road.width+1)throw Error('Wrong map or street')
      const scene=new T.Scene(),root=new T.Group()
      scene.add(root)
      scene.background=new T.Color(0x10182c)
      scene.fog=new T.FogExp2(0x202d43,.00238)
      scene.userData.night=true
      const renderer=new T.WebGLRenderer({antialias:!display,preserveDrawingBuffer:true,powerPreference:'high-performance'})
      if(uhd){
        const {gotham4KSize}=await import('/graphics.js')
        const size=gotham4KSize(innerWidth,innerHeight,renderer.capabilities.maxTextureSize)
        renderer.setSize(size.outputWidth,size.outputHeight,false)
        renderer.domElement.style.width='100vw'
        renderer.domElement.style.height='100vh'
        scene.userData.gotham4K=true
        renderer.info.autoReset=false
      }else renderer.setSize(innerWidth,innerHeight)
      if(display&&!uhd){
        const {automaticSize}=await import('/pacing.js')
        const size=automaticSize(innerWidth,innerHeight,1,renderer.capabilities.maxTextureSize,false,level,false)
        scene.userData.quality={...size,level,frame:0}
        renderer.info.autoReset=false
      }
      document.body.appendChild(renderer.domElement)
      renderer.domElement.addEventListener('webglcontextlost',()=>console.error('Context lost'))
      const camera=new T.PerspectiveCamera(64,innerWidth/innerHeight,.18,3400)
      // A clear view of a single clock tower at the production cockpit
      // near plane. Count lit pixels inside the dial as distance changes.
      if(dial){
        const {courthouseDial}=await import('/gotham-civic.js')
        const {Batch}=await import('/scenery.js')
        const {streets}=await import('/city-scenery.js')
        const {screenAtlas}=await import('/gotham-art.js')
        const {landmark,entrance}=await import('/gotham-landmarks.js')
        const b={max:true,ultra,fabric:ultra,signs:screenAtlas(true,{value:0}),halo(){},spill(){},caption(){},solid(){}}
        for(const key of ['walk','city','metal','props','lights','relief','posters'])b[key]=new Batch(key)
        b.frame=streets(b)
        landmark(b,site)
        entrance(b,site,true)
        for(const batch of Object.values(b))if(batch instanceof Batch)batch.finish(root)
        const {x,z,rx,rz,kind,depth}=site
        const [height,v,w,side,face]={
          courthouse:[courthouseDial,4.1,12.86,8.71,-3.315],college:[31.42,4,8.67,7,-4.1],
          central:[32.56,-.81,9.4,0],plaza:[12.19,-1.59,6.77,0]
        }[kind]
        const f=b.frame(x-rz*depth/2,z+rx*depth/2,rx,rz)
        camera.near=.035
        camera.fov=57
        camera.updateProjectionMatrix()
        const gl=renderer.getContext()
        const pixel=new Uint8Array(128*128*4)
        window.dial=async dir=>{
          const front=face??v
          const projection=Math.max(.84,w*.08)
          const look=f.at(dir*(side+projection),height,dir?v:front-projection)
          // The university roofs naturally hide the bottom of the side
          // dials at street level. Keep that line of sight above the ridge.
          const eye=dir&&kind==='college'?height:1.33
          let low=1,high=0,bad=0
          for(let i=0;i<66;i++){
            await new Promise(requestAnimationFrame)
            const distance=316-i*4
            const offset=(i-32)*1.24
            const u=dir?dir*(side+distance):offset
            const d=dir?v+offset:front-distance
            camera.position.set(...f.at(u,eye,d))
            camera.lookAt(...look)
            renderer.render(scene,camera)
            const radius=Math.floor(360*w*.29/camera.position.distanceTo(new T.Vector3(...look))/Math.tan(camera.fov*Math.PI/360))
            gl.readPixels(640-radius,360-radius,radius*2,radius*2,gl.RGBA,gl.UNSIGNED_BYTE,pixel)
            let count=0,lit=0
            for(let y=-radius;y<radius;y++)for(let x=-radius;x<radius;x++){
              if((x+.5)**2+(y+.5)**2>radius**2)continue
              count++
              if(pixel[((y+radius)*radius*2+x+radius)*4]>145)lit++
            }
            low=Math.min(low,lit/count)
            high=Math.max(high,lit/count)
            if(lit/count<.8)bad++
          }
          return {dir,low,high,bad}
        }
        return {name,side}
      }
      const car={...origin,groundY:0,wetness:wet?1:0,spec:{width:2,wheelbase:3},vx:0,vz:0,speed:0}
      if(manual||mode==='court'){
        const dir=highway?Math.sign(Number(lane)||10.6):junction?.dir??road.oneWay??1
        origin.yaw=car.yaw=Math.atan2(-dir*p.nz,dir*p.nx)
        origin.level=road.level
        car.groundY=origin.y
      }
      if(inside)Object.assign(car,origin,site,{yaw:bearing-Math.PI/2})
      if(yard)Object.assign(car,origin,yard.terminalPoint(Number(ref),Number(arm)))
      // The initial skyline follows the driver. An inspection camera
      // can face across a park or yard, away from the nearest street.
      const spawn=inside||yard?{...car,yaw:car.yaw+(Number(look)||0)*Math.PI/180}:origin
      const build=await loadCounty(county,spawn,detailed,ultra)
      const city=build(root,detailed,scene,ultra)
      const weather=air?(await import('/effects.js')).atmosphere(scene,'gotham',null,city.finish?.shelter):null
      if(weather)weather.set(wet,true)
      else{
        const sky=new T.Group()
        sky.name='Sky'
        scene.add(sky)
      }
      const {exteriors}=await import('/gotham-addresses.js')
      if(detailed&&exteriors.includes(site?.kind)){
        const model='Gotham · '+site.name
        for(let i=0;i<120&&!root.getObjectByName(model);i++)await new Promise(requestAnimationFrame)
        if(!root.getObjectByName(model))throw Error('Missing exterior '+site.name)
      }
      city.setWet(wet,true)
      city.lighting.set(true,true,[.85,.65,-2])
      const chassis=new T.Group(),view={root:chassis}
      const loaded=new Set()
      if(approach)root.addEventListener('childadded',event=>{
        const mesh=event.child
        if(mesh.isMesh)loaded.add(mesh)
      })
      let portal,crossed=false
      if(crossing){
        const {bridgeDesign}=await import('/gotham-bridges.js')
        const along=Math.sign(Number(lane)||10.6)
        portal=road.bridges.flatMap(([a,b])=>bridgeDesign(road,a).piers.map(t=>a+(b-a)*t))
          .find(s=>(s-p.s)*along>5&&(s-p.s)*along<428)
        if(portal===undefined)throw Error('Choose a start within 428 m before a bridge tower')
      }
      const heading=highway?Math.sign(Number(lane)||10.6):junction?.dir??road.oneWay??(manual||Math.cos(car.yaw)*p.nx-Math.sin(car.yaw)*p.nz>0?1:-1)
      window.sweep=async(seconds,begin,end,inspect)=>{
        const stats=[],cost=[],submitted=[],slow=[],programs=[]
        const quality=scene.userData.quality
        const layers={}
        const start=await new Promise(requestAnimationFrame)
        let last=start
        for(;;){
          const now=await new Promise(requestAnimationFrame)
          const t=Math.min(1,(now-start)/(seconds*1000))
          const at=road.sample(Math.max(0,Math.min(road.length,p.s+heading*(begin+(end-begin)*t))))
          if(crossing){
            if(county.locate(at.x,at.z,road.level).water)throw Error('Deck discontinuity at '+at.s)
            if(Math.abs(at.s-portal)<4)crossed=true
          }
          const shift=highway?(Number(lane)||10.6):road.laneOffsets?.[0]??(road.oneWay||road.service?0:heading*Math.min(2.5,road.width*.4))
          car.x=at.x+shift*at.nx;car.z=at.z+shift*at.nz
          car.yaw=Math.atan2(-heading*at.nz,heading*at.nx)
          if(inside){
            const d=(begin+(end-begin)*t)*.25
            car.x=site.x+Math.cos(bearing)*d
            car.z=site.z-Math.sin(bearing)*d
            car.yaw=bearing-Math.PI/2
          }else if(yard){
            const d=begin+(end-begin)*t
            Object.assign(car,yard.terminalPoint(Number(ref)+Math.cos(bearing)*d,Number(arm)+Math.sin(bearing)*d))
            car.yaw+=bearing
            if(county.locate(car.x,car.z,0).water)throw Error('Water inside terminal')
          }else if(pier){
            const d=2+(66+begin+(end-begin)*t)/75*(pier.length-5)
            car.x=pier.x+pier.nx*d
            car.z=pier.z+pier.nz*d
            car.yaw=Math.atan2(-pier.nx,-pier.nz)
            if(county.locate(car.x,car.z,0).water)throw Error('Gap in pier')
          }else if(arrival){
            const {rx,rz,x,z,depth}=site
            const length=site.landing||site.approach
            if(!length)throw Error('Expected a driveway or forecourt')
            const range=begin+(end-begin)*t
            // A road which passes the gates has no driveway landing. Approach
            // it from the curb, then pass through Blackgate into its yard.
            const hangar=site.kind==='hangar'
            const station=site.kind==='gasoline'
            const stop=site.kind==='prison'?-28:station?-13:hangar?-39:Math.min(14,length)
            const d=depth*.5+stop+(length-stop)*(9-range)/75
            const lateral=hangar?-38.5:station?-2.18:2.2
            car.x=x+rx*lateral-rz*d
            car.z=z+rz*lateral+rx*d
            car.yaw=Math.atan2(-rz,rx)
          }
          chassis.rotation.y=car.yaw
          if(wet&&manual)city.setRearLights(car.x,car.z,car.yaw,false,{...at,baseY:at.y})
          car.groundY=at.y
          chassis.position.set(car.x,at.y,car.z)
          city.lighting.aim(chassis)
          camera.position.set(car.x,at.y+(inspect?2.1:1.52),car.z)
          if(inside){
            const angle=bearing+(Number(look)||0)*Math.PI/180
            if(skyline&&begin===-10){
              camera.position.y=74
              camera.lookAt(site.x+.02,0,site.z-1)
            }else camera.lookAt(car.x+Math.cos(angle)*24,inspect?3.3:2.6,car.z-Math.sin(angle)*24)
          }else if(yard){
            const angle=car.yaw+(Number(look)||0)*Math.PI/180
            if(skyline&&begin===-10)camera.position.y=44
            camera.lookAt(car.x-Math.sin(angle)*34,inspect?5.4:3.7,car.z-Math.cos(angle)*34)
          }else if(pier){
            const {x,z,nx,nz}=pier
            const dist=pier.berth==='sail'?36:45
            if(begin===-10)camera.lookAt(site.x,site.height*.32,site.z)
            else camera.lookAt(x+nx*dist+nz*13,2.63,z+nz*dist-nx*13)
          }else if(arrival&&site.kind==='hangar'){
            const {x,z,rx,rz}=site
            camera.lookAt(x-rx*27.5-rz*9,4,z-rz*27.5+rx*9)
          }else if(arrival)camera.lookAt(site.x,site.kind==='prison'&&begin===-10?4:Math.min(15,site.height*.21),site.z)
          else if(site&&corner){
            const {width:w,depth:d,rx,rz,x,z}=site
            const pt=(u,h,v)=>[x+corner*rx*u+rz*(v-d/2),h,z+corner*rz*u-rx*(v-d/2)]
            const [u,v,a,c]=begin===-10?[w/2+3,d+7+3*t,w*.13,d]:
              inspect?[w/2+8,-8+t*d*.78,w/2,t*d*.78+5]:
              [w/2+35-14*t,-site.approach-10,w*.31,2]
            camera.position.set(...pt(u,2.46,v))
            camera.lookAt(...pt(a,inspect?6:10,c))
          }else if(site&&skyline&&begin===-10){
            // Clear neighbouring towers when checking the tall skyline.
            const tall=site.height>=250,d=site.height*(tall?1.02:.88)+site.depth*.5
            camera.position.set(site.x+site.rx*(t-.45)*42-d*site.rz,site.height*(tall?.7:.32),site.z+site.rz*(t-.45)*42+d*site.rx)
            camera.lookAt(site.x,site.height*.5,site.z)
          }else if(highway&&look){
            const a=car.yaw+Number(look)*Math.PI/180
            camera.lookAt(car.x-Math.sin(a)*60,at.y-.62,car.z-Math.cos(a)*60)
          }else if(site&&inspect)camera.lookAt(site.x,Math.min(17,site.height*.27),site.z)
          else camera.lookAt(car.x+heading*at.nz*34,at.y+3.5+heading*at.grade*34,car.z-heading*at.nx*34)
          const before=performance.now()
          if(display){
            renderer.info.reset()
            if(quality){
              quality.frame++
              quality.secondary=false
            }
          }
          const startPrograms=renderer.info.programs?.length
          weather?.step((now-last)/1000,at.s)
          city.update(now/1000,car.x,car.z,null,0,ultra&&level<3,car)
          if(approach){
            for(const mesh of loaded){
              const band=mesh.material.userData.buildingBand
              if(!band)continue
              const stats=layers[band.outer]??={count:0,late:0}
              const {min,max}=mesh.userData.streetBounds??mesh.geometry.boundingBox
              const d=Math.hypot(Math.max(0,min.x-car.x,car.x-max.x),Math.max(0,min.z-car.z,car.z-max.z))
              stats.count++
              if(d<band.outer-1)stats.late++
            }
            loaded.clear()
          }
          const sceneReady=performance.now()
          if(ultra)city.finish.update(.016,camera.position,'max',0,wet,null,0,renderer,view)
          if(display)city.finish.camera.render(renderer,camera,()=>{},true)
          else renderer.render(scene,camera)
          const elapsed=performance.now()-before
          if(profile&&(elapsed>24||now-last>49))slow.push([Math.round(begin+(end-begin)*t),
            Math.round(now-last),Math.round(sceneReady-before),Math.round(elapsed),renderer.info.programs?.length-startPrograms])
          if(profile&&elapsed>24&&renderer.info.programs?.length>startPrograms){
            const ids=new Set(renderer.info.programs.slice(startPrograms).map(p=>p.id))
            const names=new Set()
            root.traverseVisible(mesh=>{
              if(mesh.material&&ids.has(renderer.properties.get(mesh.material).currentProgram?.id))names.add(mesh.name)
            })
            programs.push([...names].slice(0,3))
          }
          cost.push(elapsed)
          submitted.push(renderer.info.render.triangles)
          if(now>last)stats.push(now-last)
          last=now
          if(t>=1)break
        }
        root.traverse(obj=>{
          if(obj.isMesh&&obj.geometry.attributes.position&&obj.material.vertexColors&&!obj.geometry.attributes.color)
            throw Error('Missing colour data on '+obj.name)
        })
        const samples=stats.slice(3).sort((a,b)=>a-b)
        const cpu=cost.slice(3).sort((a,b)=>a-b)
        return {...(crossing?{crossed}:{}),...(profile?{slow,programs}:{}),...(approach?{layers}:{}),frames:stats.length,median:samples[Math.floor(samples.length*.5)],
          submit95:cpu[Math.floor(cpu.length*.95)],meanTriangles:Math.round(submitted.reduce((a,b)=>a+b,0)/submitted.length),
          p95:samples[Math.floor(samples.length*.95)],
          p99:samples[Math.floor(samples.length*.99)],long:samples.filter(t=>t>50).length,
          calls:renderer.info.render.calls,triangles:renderer.info.render.triangles}
      }
      const quality=scene.userData.quality
      return {name,street:road.name,county:county.county,wet,detailed,ultra,
        ...(uhd?{width:renderer.domElement.width,height:renderer.domElement.height,uhd}:
          display?{width:quality.width,height:quality.height,level}:{})}
    },{name,wet,detailed,ultra,skyline,dial,corner,arrival,dock,parcel,display,level,approach,profile,uhd,audit,crossing,air})
    console.log(meta)
    if(uhd)assert.equal(meta.width*meta.height,3840*2160)
    if(dial){
      const results=[]
      for(const dir of meta.side?[0,1,-1]:[0]){
        const result=await page.evaluate(dir=>window.dial(dir),dir)
        console.log(result)
        results.push(result)
      }
      assert.deepEqual(errors,[])
      await page.close()
      await browser.close()
      assert.ok(results.every(r=>r.bad===0),'Clock face lost illumination')
      return
    }
    if(!detailed)assert.deepEqual(wallSheets,[],'Performance should use the procedural walls')
    else if(!parcel||wallSheets.length)assert.deepEqual(wallSheets,[parcel||ultra?'bays-4k.webp':'bays.webp'],'Expected one wall atlas at the chosen quality')
    await page.evaluate(approach?()=>window.sweep(1,0,0,false):()=>window.sweep(.6,-67,-66,false))
    const totals=new Map()
    const runs=approach?[[1,[1.6,0,144,false]],[2,[1.6,144,288,false]],[3,[1.6,288,432,false]]]:
      [[1,[2,-66,-36,false]],[2,[2,-36,-10,true]],[3,[1,-10,9,true]]]
    for(const [i,args] of runs){
      if(brief&&!approach)args[0]=Math.min(args[0],.85)
      const result=await page.evaluate(args=>window.sweep(...args),args)
      assert.ok(result.frames>15&&result.triangles>300,'Insufficient samples or empty street')
      assert.deepEqual(errors,[])
      const file=out+'/'+i+'.jpg'
      if(uhd){
        // Capture the 3840 × 2160 render, without the browser's CSS resize.
        // Encode only after timing the sweep, one image at a time.
        const image=await page.evaluate(()=>document.querySelector('canvas').toDataURL('image/jpeg',.95))
        assert.ok(image.startsWith('data:image/jpeg;base64,'))
        writeFileSync(file,Buffer.from(image.split(',')[1],'base64'))
      }else await page.screenshot({path:file,type:'jpeg',quality:92,timeout:2500})
      console.log(i,result)
      if(crossing&&i===3)assert.ok(result.crossed,'Missed bridge portal')
      if(approach)for(const [outer,layer] of Object.entries(result.layers)){
        totals.set(outer,(totals.get(outer)??0)+layer.count)
        assert.equal(layer.late,0,'Detail reached the camera before its geometry was ready at '+outer+' m')
      }
    }
    if(approach&&!crossing)assert.equal(totals.size,3,'Expected to cross all three additive ranges')
    console.log(out)
    await page.close()
    await browser.close()
  }
  await Promise.race([guard,inspect()])
  success=true
}finally{
  clearTimeout(limit)
  clearInterval(watch)
  if(server){
    // Give Chrome time to release its temporary profile after a good run.
    // A failed memory guard still ends the whole browser family immediately.
    let timer
    if(success)await Promise.race([
      server.close().catch(()=>server.kill().catch(()=>{})),
      new Promise(resolve=>{timer=setTimeout(resolve,1800)})
    ])
    clearTimeout(timer)
    if(server.process().exitCode===null&&server.process().signalCode===null)await server.kill().catch(()=>{})
  }
  console.log('Peak browser RSS',Math.round(peak/1024),'MiB')
  if(readFileSync(lock+'/owner','utf8')===owner)rmSync(lock,{recursive:true})
  pressure()
}

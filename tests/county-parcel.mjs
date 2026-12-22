// A low-memory alternative for inspecting masonry and roof returns.
// It uses a single caption, dry ground, and no trees, adjacent districts,
// traffic, dynamic paint probe or wet reflections. Always run through
// county-street, which owns the browser family and pressure watchdog.
import * as T from 'three'
import {exteriors,streamExterior} from '../gotham-addresses.js'
import {Batch} from '../scenery.js'
import {lightPlan} from '../gotham-world.js'
import {streets} from '../city-scenery.js'
import {halos,illumination} from '../gotham-light.js'
import {images,loadImages} from '../monaco-textures.js'
import {contactShade,shopGlass,pavementFinish} from '../gotham-finish.js'
import {nightAtlas,screenAtlas} from '../gotham-art.js'
import {windowGlass} from '../gotham-skyline.js'
import {posterSheet} from '../gotham-posters.js'
import {entrance,landmark,observationWheel} from '../gotham-landmarks.js'
import {lighthouseBeam} from '../gotham-east.js'
import {fountainSpray} from '../gotham-towers.js'

export async function inspectParcel(site,{corner,skyline}){
  const {x,z,rx,rz,width:w,depth:d,height:h,name}=site
  const renderer=new T.WebGLRenderer({antialias:true,preserveDrawingBuffer:true})
  renderer.setSize(1280,720)
  document.body.appendChild(renderer.domElement)
  renderer.domElement.addEventListener('webglcontextlost',()=>console.error('Context lost'))
  const camera=new T.PerspectiveCamera(61,16/9,.1,1700)
  const scene=new T.Scene(),root=new T.Group()
  scene.add(root)
  scene.background=new T.Color(0x10182c)
  scene.fog=new T.FogExp2(0x202d43,.00238)
  const clock={value:0},lamps=lightPlan(true,null,clock),pools=[]
  const b={max:true,ultra:true,fabric:true,solid(){},spill([x,,z],r,rgb,gain){pools.push({x,z,r,rgb,gain})},
    contact:contactShade(),panes:shopGlass(),posters:posterSheet(true),wheel:observationWheel(clock),
    spray:fountainSpray(clock),beacon:lighthouseBeam(clock)}
  b.panes.mat.userData.strength.value=.45
  b.ashlar=new Batch('ashlar',b.posters.mat.map)
  for(const key of ['walk','props','relief','metal','lights','hardware','lawn','paint','road','city','signs'])b[key]=new Batch(key)
  const tile=document.createElement('canvas')
  tile.width=768
  tile.height=64
  const c=tile.getContext('2d')
  c.fillStyle='#122030'
  c.fillRect(0,0,768,64)
  c.fillStyle='#ffdda4'
  c.font='bold 47px Georgia,serif'
  c.textAlign='center'
  c.textBaseline='middle'
  c.fillText(name.toUpperCase(),384,32,701)
  const caption=new T.CanvasTexture(tile)
  caption.colorSpace=T.SRGBColorSpace
  b.boards=new Batch('labels',caption)
  b.caption=(f,plot,y,v,width)=>f.wall(b.boards,0,y,v,width,width/12,undefined,0xffffff,1.43)
  halos(b)
  b.frame=streets(b)
  landmark(b,site)
  entrance(b,site,true)
  lamps.update(x,z,[{pools}])
  if(b.city.pos.length){
    // A parcel built entirely of individual panes (roomMap) never
    // samples the 4K masonry. Keep its shader and skip that upload.
    const panels=b.city.uv.some((n,i)=>!(i%2)&&n>=128&&n<256)
    b.city.mat=nightAtlas(panels).mat
    b.city.mat.side=T.FrontSide
    let skin=b.city.mat.map
    if(panels){
      const {bays}=await loadImages(null,{bays:'bays-4k.webp'},'county/')
      skin=new T.Texture(bays)
      skin.colorSpace=T.SRGBColorSpace
      skin.anisotropy=8
      skin.needsUpdate=true
    }
    windowGlass(b.city.mat,skin)
  }
  if(b.signs.pos.length)b.signs.mat=screenAtlas(true,clock,true).mat
  if(b.walk.pos.length)b.walk.mat=pavementFinish(b.city.mat.map??b.posters.mat.map,true).mat
  const meshes={}
  for(const [key,batch] of Object.entries(b))if(batch instanceof Batch){
    batch.shaderInputs=batch.mat.map?true:'world'
    meshes[key]=batch.finish(root)??new T.Mesh(new T.BufferGeometry(),batch.mat)
  }
  const {stucco,concrete,asphalt,aggregate}=images
  const scans=await loadImages(null,b.walk.pos.length?{stucco,concrete,asphalt,aggregate}:{stucco,concrete})
  const {lighting}=illumination(meshes,lamps.map,scans,true)
  lighting.set(true,false,[0,0,0])
  if(exteriors.includes(site.kind)){
    await new Promise((resolve,reject)=>{
      const limit=setTimeout(()=>reject(Error('Street model failed to attach')),5000)
      const retire=streamExterior(site,lighting,lamps.map,mesh=>{
        clearTimeout(limit)
        root.add(mesh)
        resolve()
      })
      window.addEventListener('pagehide',retire,{once:true})
    })
  }
  const base=new T.Mesh(new T.PlaneGeometry(2500,2500),new T.MeshBasicMaterial({color:0x141923}))
  base.position.set(x,-.05,z)
  base.rotation.x=-Math.PI/2
  root.add(base)
  const pt=(u,y,v)=>[x+rx*u+rz*(v-d/2),y,z+rz*u-rx*(v-d/2)]
  window.sweep=async(seconds,begin)=>{
    const start=await new Promise(requestAnimationFrame),stats=[]
    let last=start
    for(;;){
      const now=await new Promise(requestAnimationFrame),t=Math.min(1,(now-start)/(1000*seconds))
      clock.value=now/1000
      const k=corner||1
      if(begin===-10&&skyline){
        camera.position.set(...pt(k*w*(.67+t*.24),h*.52,-h*.89-w*.31))
        camera.lookAt(...pt(0,h*.5,d*.41))
      }else if(begin===-10){
        camera.position.set(...pt(k*w*(.91-t*.19),5,d+Math.max(25,.42*w)))
        camera.lookAt(...pt(k*w*.1,Math.min(17,h*.27),d-1))
      }else if(begin===-36&&corner){
        camera.position.set(...pt(k*(w/2+17),3.3,t*d*.59))
        camera.lookAt(...pt(k*(w/2-3),Math.min(12,h*.24),d*(t*.59+.24)))
      }else{
        const close=begin===-36
        const range=close?Math.max(16,site.approach,Math.min(38,w*.51)):Math.max(39,h*.96,w*.57)
        camera.position.set(...pt(k*w*((close?.42:1.01)-t*.36),close?2.24:4.3,-range))
        camera.lookAt(...pt(k*w*.03,close?Math.min(14,h*.23):h*.35,d*.21))
      }
      renderer.render(scene,camera)
      stats.push(now-last)
      last=now
      if(t===1)break
    }
    const sorted=stats.slice(8).sort((a,b)=>a-b)
    return {frames:stats.length,p95:sorted[Math.floor(sorted.length*.95)],long:sorted.filter(t=>t>50).length,
      calls:renderer.info.render.calls,triangles:renderer.info.render.triangles}
  }
  return {name,street:'isolated parcel'}
}

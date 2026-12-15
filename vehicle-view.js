import {lampInserts,lacquer,makePlate,mirrorGlass} from './optics.js'
import * as T from 'three'
import {prepareR35} from './supplied-car.js'
import {exhaustEffects} from './exhaust.js'
import { GLTFLoader } from './vendor/loaders/GLTFLoader.js'

export const finishes = [
  ['Bayside Blue','#185edb'], ['Pearl White','#f1f3f7'], ['Stealth Gray','#8594a4'],
  ['Jet Black','#161820'], ['Vibrant Red','#e7182c'], ['Midnight Purple','#612e94'],
  ['Millennium Jade','#9ba987']
]

// An HDR light tent, including two rows of overhead strips, horizon fill
// and broad bounce cards. PMREM prefilters it once per lighting change.
export function environment(renderer,studio) {
  const w=768,h=384, pixels=new Uint16Array(w*h*4),half=T.DataUtils.toHalfFloat
  for(let j=0;j<h;j++) {
    const lat=((j+.5)/h-.5)*Math.PI,y=Math.sin(lat),c=Math.cos(lat)
    for(let i=0;i<w;i++) {
      const angle=(i/w-.5)*Math.PI*2,x=Math.cos(angle)*c,z=Math.sin(angle)*c
      const k=(j*w+i)*4
      let r,g,b
      if(studio){
        const a=x/y, d=z/y
        let l=y>0?.23+.08*Math.cos(angle*5):.13+y*.08
        if(y>0 && Math.abs(d)<2.05) {
          if(Math.abs(a+.67)<.17 || Math.abs(a-1.23)<.16) l=6
          if(Math.abs(a+.67)<.1 || Math.abs(a-1.23)<.105) l=12
          if(Math.abs(d-1.45)<.25 && Math.abs(a)<1.18) l=5
        }
        if(y>.09 && y<.27 && Math.abs(Math.cos(angle*3.5+.35))>.28) l=2.6
        if(y>.08 && y<.107) l=6.1
        if(y>.21 && y<.72 && Math.abs(angle+.8)<.23) l=9.8
        if(y>-.46 && y<-.28 && Math.cos(angle*4)>.38) l=.48
        r=l*.83;g=l*.93;b=l*1.12
      }else{
        const sky=y>0, trees=y<.045+.06*Math.sin(angle*8)+.02*Math.cos(angle*25)
        const shine=sky?Math.pow(Math.max(0,(-.75*x+.85*y-.55*z)/1.26),310)*24:0
        r=(sky?1.42-y:.26)+shine;g=(sky?1.54-y*.86:.26)+shine;b=(sky?1.7-y*.60:.25)+shine
        if(sky&&trees){r=.13;g=.17;b=.16}
        if(sky&&y<.17&&Math.abs(Math.sin(angle*3))>.78){r=.65;g=.68;b=.76}
      }
      pixels[k]=half(r);pixels[k+1]=half(g);pixels[k+2]=half(b);pixels[k+3]=half(1)
    }
  }
  const panorama=new T.DataTexture(pixels,w,h,T.RGBAFormat,T.HalfFloatType)
  panorama.mapping=T.EquirectangularReflectionMapping
  panorama.needsUpdate=true
  const pm=new T.PMREMGenerator(renderer)
  const result=pm.fromEquirectangular(panorama)
  pm.dispose();panorama.dispose()
  return result.texture
}

export async function loadVehicle(spec,mirrorMap) {
  const {scene}=await new GLTFLoader().loadAsync(spec.model)
  const model=spec.rig==='sketchfab-r35'?prepareR35(scene):scene
  const feed={tex:{value:mirrorMap},drive:{value:0}}
  const root=new T.Group(), body=new T.Group(), mats={},panels=[],cabin=[]
  root.add(body);body.add(model);model.rotation.y=Math.PI
  let stopping
  model.traverse(item=>{
    if(!item.isMesh) return
    let m=item.material
    const name=m.name
    if(name==='Paint'){
      m=item.material=new T.MeshPhysicalMaterial({color:0x155ad6,roughness:.255,metalness:.61,clearcoat:1,clearcoatRoughness:.105,side:T.DoubleSide})
      m.name=name
      lacquer(m,feed)
    }
    mats[name]=m
    if(name==='Mirror'&&spec.id==='r35')mirrorGlass(item,mirrorMap,item.name==='Body_Mirrors')
    if(name==='Glass'){m.color.set('#071326');m.metalness=.29;m.roughness=.155;m.opacity=.82;m.depthWrite=false}
    if(name==='LampCover'){m.color.set('#091122');m.metalness=.3;m.roughness=.13;m.opacity=.3;m.depthWrite=false}
    if(name==='Texture'){stopping=lampInserts(m);m.clearcoat=.23;m.clearcoatRoughness=.27;m.roughness=.49;m.metalness=.52;m.normalScale.set(.6,.6)}
    if(name==='Carbon'){m.color.set('#777f89');m.roughness=.39;m.metalness=.17}
    if(name==='Glossy_Black'){m.roughness=.31;m.metalness=.28}
    if(name.includes('LEATHER'))m.color.set(name.includes('GREY')?'#474951':'#55565a')
    if(item.name.startsWith('Interior_')||item.name.startsWith('Steer_'))cabin.push(item)
    if(item.name.startsWith('Body_')) {
      const a=item.geometry.attributes.position
      panels.push({a,rest:a.array.slice()})
      a.setUsage(T.DynamicDrawUsage)
    }
  })
  const wheels=['FL','FR','RL','RR'].map(s=>({
    hub:model.getObjectByName('Hub'+s),rim:model.getObjectByName('Wheel'+s)
  }))
  // A hub has its own pivot. Keep the unsprung parts level when the body rolls.
  const chassis=new T.Group()
  model.add(chassis)
  for(const item of [...model.children])if(item.name.startsWith('Body_')||cabin.includes(item))chassis.add(item)
  if(spec.id==='r35')chassis.add(makePlate())
  const exhaust=spec.exhausts?.length?exhaustEffects(chassis,root,spec.exhausts):null
  // Apply the same collision displacement to the pipes and their emitters.
  if(exhaust)panels.push({a:exhaust.tips,rest:exhaust.tips.array.slice()})
  const steeringColumn=new T.Group()
  steeringColumn.position.set(-.37,.887,.152)
  steeringColumn.rotation.x=.306
  chassis.add(steeringColumn)
  model.updateMatrixWorld(true)
  for(const item of cabin)if(item.name.startsWith('Steer_'))steeringColumn.attach(item)
  function gauge(name,x,y,z){
    const pivot=new T.Group(),needle=chassis.getObjectByName(name)
    if(!needle)return pivot
    pivot.position.set(x,y,z)
    pivot.rotation.x=.279
    chassis.add(pivot)
    pivot.attach(needle)
    return pivot
  }
  const tach=gauge('Interior_12',-.366,.922,.411)
  const speedo=gauge('Interior_6',-.28,.918,.41)
  let cockpit=false,onTrack=false
  const updateLOD=()=>{
    // Keep seats, trim and the dashboard visible through tinted glass in chase.
    for(const item of cabin)item.visible=!onTrack||cockpit||['Interior_24','Interior_26','Interior_30'].includes(item.name)
  }
  return {
    root,model,mats,exhaust,
    driving(active){onTrack=active;feed.drive.value=+active;updateLOD()},
    cockpit(active){
      cockpit=active;updateLOD()
      if(mats.Glass){mats.Glass.opacity=active?.03:.82;mats.Glass.side=active?T.FrontSide:T.DoubleSide}
    },
    paint(color){mats.Paint.color.set(color)},
    pose(car,ride){
      root.position.set(car.x,.003,car.z)
      root.rotation.y=car.yaw
      for(let i=0;i<4;i++){
        if(i<2)wheels[i].hub.rotation.y=car.steering
        wheels[i].rim.rotation.x=i<2?car.frontSpin:car.rearSpin
      }
      steeringColumn.rotation.z=-car.steering*9.8
      tach.rotation.z=car.rpm/8000*3.58
      speedo.rotation.z=car.speed*3.6/340*5.12
      if(stopping)stopping.value=+car.braking
      if(ride){
        chassis.position.y=ride.heave
        chassis.rotation.set(ride.pitch,0,ride.roll)
      }
      if(mats.Brake)mats.Brake.emissiveIntensity=car.braking?14:.58
      if(mats.Tail)mats.Tail.emissiveIntensity=car.braking?3:1.05
    },
    dent(localX,localZ,energy){
      // Compress panels inward in the contact area. Vertices here are in
      // model space, before the model's 180 degree yaw correction.
      for(const {a} of panels){
        for(let i=0;i<a.count;i++){
          const x=a.getX(i),z=a.getZ(i),y=a.getY(i)
          const dist=(x+localX)**2+(z+localZ)**2+1.8*(y-.54)**2
          if(dist>1.65)continue
          const w=Math.exp(-2.7*dist)*energy
          a.setXYZ(i,x+localX*w*.15,y+.028*Math.sin(x*18+z*8)*w,z+localZ*w*.129)
        }
        a.needsUpdate=true
      }
      exhaust?.align()
    },
    reset(){
      for(const {a,rest} of panels){a.array.set(rest);a.needsUpdate=true}
      exhaust?.reset()
      chassis.position.y=0
      chassis.rotation.set(0,0,0)
    }
  }
}

export function contactShadow() {
  const canvas=document.createElement('canvas')
  canvas.width=256;canvas.height=512
  const ctx=canvas.getContext('2d')
  for(const [blur,x,y,w,h] of [[24,39,56,178,400],[12,46,65,164,382],[7,43,79,170,353]]){
    ctx.filter='blur('+blur+'px)';ctx.fillStyle='rgba(0,0,0,.86)'
    ctx.beginPath();ctx.roundRect(x,y,w,h,24);ctx.fill()
  }
  for(const a of [48,208])for(const b of [119,393])ctx.fillRect(a-13,b-13,26,26)
  const shadow=new T.Mesh(new T.PlaneGeometry(3.2,5.95),new T.MeshBasicMaterial({map:new T.CanvasTexture(canvas),transparent:true,depthWrite:false,polygonOffset:true,polygonOffsetFactor:-1}))
  shadow.rotation.x=-Math.PI/2;shadow.position.y=.014
  shadow.renderOrder=1
  return shadow
}

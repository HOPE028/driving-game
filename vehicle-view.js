import {lampInserts,lacquer,makePlate,mirrorGlass} from './optics.js'
import * as T from 'three'
import {lamborghiniCabin} from './lamborghini-cabin.js'
import {prepareR35} from './supplied-car.js'
import {pedalGauges} from './driver-cabin.js'
import {prepareRaptor} from './supplied-raptor.js'
import {prepareSTI} from './supplied-sti.js'
import {prepareS13} from './supplied-s13.js'
import {silviaCabin} from './silvia-cabin.js'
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

// Place a working rev counter on the instrument panel.
// All dimensions are measured in the cockpit's local frame.
const dialProfiles={
  laferrari:[.334,.732,.876,.049,.104],
  gt3rs:[.340,.853,.475,.113,.089],
  s13:[-.42,.802,.398,.16,.11]
}
function dial(model,spec){
  const profile=model.userData.dial??dialProfiles[spec.id]
  if(!profile)return
  const pedals=model.userData.dial?pedalGauges(model):null
  const [x,y,z,tilt,size]=profile
  const canvas=document.createElement('canvas')
  canvas.width=canvas.height=192
  const ctx=canvas.getContext('2d'),map=new T.CanvasTexture(canvas)
  map.colorSpace=T.SRGBColorSpace
  map.generateMipmaps=false;map.minFilter=T.LinearFilter
  const gauge=new T.Mesh(new T.CircleGeometry(size/2,48),new T.MeshBasicMaterial({map,toneMapped:false}))
  gauge.name='Interior_Gauge'
  gauge.rotation.set(tilt,Math.PI,0)
  gauge.position.set(x,y,z);model.add(gauge)
  const yellow=spec.id==='laferrari'
  const light=yellow?'#ffcd37':'#171920',ink=yellow?'#151719':'#f8f9ff'
  const limit=Math.ceil(spec.redline/1000)
  ctx.translate(96,96);ctx.textAlign='center'
  let next=0,gear
  return car=>{
    const time=performance.now()
    if(time<next&&gear===car.gear)return
    next=time+50;gear=car.gear
    pedals?.(car)
    ctx.fillStyle=light;ctx.fillRect(-96,-96,192,192)
    ctx.font='bold 20px Arial'
    for(let i=0;i<=limit*2;i++){
      const a=i*2.37/limit-3.94,c=Math.cos(a),s=Math.sin(a)
      ctx.strokeStyle=ctx.fillStyle=i*500>=spec.redline-750?'#fd3633':ink
      ctx.lineWidth=i%2?2:4
      ctx.beginPath();ctx.moveTo(93*c,93*s);ctx.lineTo(81*c,81*s);ctx.stroke()
      if(i%2===0)ctx.fillText(i/2,67*c,67*s+6)
    }
    const a=car.rpm*4.74/(limit*1000)-3.94
    ctx.strokeStyle='#ff3b24';ctx.lineWidth=6;ctx.beginPath()
    ctx.moveTo(33*Math.cos(a),33*Math.sin(a));ctx.lineTo(94*Math.cos(a),94*Math.sin(a));ctx.stroke()
    ctx.fillStyle=ink;ctx.font='italic 900 54px Arial';ctx.fillText(gear<0?'R':gear,0,18)
    ctx.font='bold 25px Arial';ctx.fillText(Math.round(car.speed*3.6),0,60)
    ctx.font='bold 13px Arial';ctx.fillText('km/h',0,78)
    map.needsUpdate=true
  }
}

// World altitude and attitude belong to the road frame. Suspension travel
// stays local to that frame for live cars, ghosts and remote silhouettes.
export function placeOnRoad(root,pose,road,offset,ride) {
  const {x,z,yaw}=pose
  let pitch=0,roll=0
  if(road?.grade){
    const c=Math.cos(yaw),s=Math.sin(yaw)
    pitch=Math.atan(road.grade*(road.nx*c-road.nz*s))
    roll=Math.atan(road.grade*(road.nz*c+road.nx*s)*Math.cos(pitch))
  }
  root.position.set(x,(road?.baseY??0)+offset,z)
  root.rotation.set(pitch-(ride?.pitch??0),yaw,roll-(ride?.roll??0),'YXZ')
}

async function loadModel(spec,data,bitmaps) {
  const loader=new GLTFLoader()
  // The garage already has the bytes. Rival cars share Three's normal loader.
  const {scene,parser}=await (data
    ? loader.parseAsync(data,T.LoaderUtils.extractUrlBase(spec.model))
    : loader.loadAsync(spec.model))
  // Each uncached GLB load owns its embedded ImageBitmaps. Capture them
  // before the rig replaces any materials. Texture.dispose only frees GPU
  // storage, and several texture slots can share one decoded bitmap.
  if(typeof ImageBitmap!=='undefined'&&!T.Cache.enabled&&parser.json.images?.every(i=>i.bufferView!=null)){
    scene.traverse(item=>{
      if(!item.isMesh)return
      for(const material of [item.material].flat()){
        for(const value of Object.values(material)){
          if(value?.isTexture&&value.image instanceof ImageBitmap)bitmaps.add(value.image)
        }
      }
    })
  }
  if(spec.rig==='sketchfab-raptor')return prepareRaptor(scene,spec)
  if(spec.rig==='sketchfab-sti')return prepareSTI(scene,spec)
  if(spec.rig==='sketchfab-s13')return prepareS13(scene)
  return spec.rig==='sketchfab-r35'?prepareR35(scene):scene
}

// The GT3 RS export bakes camber into the tires and rims. Move the spin
// pivot onto the axle measured from each sidewall ring, keeping the mesh
// in its original resting pose and the caliper on the stationary hub.
function alignPorscheWheel(rim,corner){
  const front=corner[0]==='F',side=corner[1]==='L'?1:-1
  rim.position.set(0,front?-.00025:-.00004,front?.0004:-side*.00059)
  rim.rotation.set(0,0,T.MathUtils.degToRad(side*(front?1:2)),'ZXY')
  rim.updateMatrix()
  const toAxle=rim.matrix.clone().invert()
  for(const mesh of rim.children)mesh.applyMatrix4(toAxle)
}

export async function loadVehicle(spec,mirrorMap,data,cabinData) {
  const bitmaps=new Set()
  const model=await loadModel(spec,data,bitmaps)
  let detail
  if(cabinData){
    try{
      detail=await silviaCabin(cabinData,spec,mirrorMap,bitmaps)
    }catch(error){
      console.warn('Could not decode the 180SX cockpit, using the original Silvia interior',error)
    }
  }
  const feed={tex:{value:mirrorMap},drive:{value:0}}
  const root=new T.Group(), body=new T.Group(), mats={},panels=[],cabin=[]
  root.add(body);body.add(model);model.rotation.y=Math.PI
  const display=detail?null:dial(model,spec)
  const mirrors=[]
  const liveMirror=spec.rig!=='sketchfab-r35'&&mirrorMap?new T.MeshBasicMaterial({map:mirrorMap,color:0xc0cede,side:T.DoubleSide}):null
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
    if(name==='Mirror'&&liveMirror)mirrors.push([item,m])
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
  // Use the rig's own axle positions for ground contact. The model faces
  // +Z before its half turn, so negative model X is the right-hand side.
  const wheels=['FR','FL','RR','RL'].map(s=>{
    const hub=model.getObjectByName('Hub'+s),rim=model.getObjectByName('Wheel'+s)
    if(spec.id==='gt3rs')alignPorscheWheel(rim,s)
    return {hub,rest:hub.position.y,rim}
  })
  const wheelCenters=wheels.map(({hub})=>({across:-hub.position.x,along:hub.position.z}))
  // Hubs move with the road independently of the sprung body.
  const chassis=new T.Group()
  model.add(chassis)
  for(const item of [...model.children])if(item.name.startsWith('Body_')||cabin.includes(item))chassis.add(item)
  if(spec.id==='r35')chassis.add(makePlate())
  if(spec.id==='sti'||spec.id==='raptor'){
    const plate=makePlate()
    if(spec.id==='sti')plate.position.set(0,.484,-2.199)
    else plate.position.set(0,.584,-2.947)
    chassis.add(plate)
  }
  const exhaust=spec.exhausts?.length?exhaustEffects(chassis,root,spec.exhausts):null
  // Apply the same collision displacement to the pipes and their emitters.
  if(exhaust)panels.push({a:exhaust.tips,rest:exhaust.tips.array.slice()})
  const steeringColumn=new T.Group()
  const spindle=detail?.spindle??model.userData.steering??[-.37,.887,.152,.306]
  steeringColumn.position.fromArray(spindle)
  steeringColumn.rotation.x=spindle[3]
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
  // The lightweight GLB interiors stay in the garage and in remote cars.
  // Build close-up parts once, during the player's cockpit warm-up.
  const lambo=spec.id==='countach'||spec.id==='aventador'
  // The Countach exterior export includes opaque side walls inside the doors.
  const liners=spec.id==='countach'?chassis.getObjectByName('Body_Trim'):null
  if(detail){
    chassis.add(detail.dash)
    steeringColumn.add(detail.wheel)
    detail.dash.visible=detail.wheel.visible=false
  }
  let cockpit=false,onTrack=false
  const updateLOD=()=>{
    // Wheels are below the cabin sill. Their rotation still advances
    // during cockpit laps, ready for the next switch to chase view.
    for(const {hub} of wheels)hub.visible=!cockpit
    // Keep seats, trim and the dashboard visible through tinted glass in chase.
    for(const item of cabin){
      const replaced=detail&&(spec.id!=='aventador'||item.name.startsWith('Steer_')||item.name==='Interior_28')
      item.visible=cockpit?!replaced:!onTrack||['Interior_24','Interior_26','Interior_30','Interior_Seats'].includes(item.name)
    }
    if(liners)liners.visible=!cockpit
    if(detail)detail.dash.visible=detail.wheel.visible=cockpit
  }
  // Take ownership before the game attaches any shared shadows or effects.
  // Geometry, textures and materials may be reused across several car parts.
  const resources=new Set()
  if(liveMirror)resources.add(liveMirror)
  function collect(item){
    if(!item.isMesh)return
    resources.add(item.geometry)
    if(item.isInstancedMesh)resources.add(item)
    for(const m of [item.material].flat()){
      resources.add(m)
      for(const [key,t] of Object.entries(m)){
        if(t?.isTexture&&key!=='envMap'&&t!==mirrorMap&&!t.isRenderTargetTexture)resources.add(t)
      }
      if(m.uniforms?.noiseMap)resources.add(m.uniforms.noiseMap.value)
    }
  }
  root.traverse(collect)
  return {
    root,model,mats,exhaust,wheelCenters,
    dispose(){
      root.removeFromParent()
      for(const resource of resources)resource.dispose()
      resources.clear()
      for(const bitmap of bitmaps)bitmap.close()
      bitmaps.clear()
    },
    driving(active){onTrack=active;feed.drive.value=+active;updateLOD()},
    cockpit(active){
      if(active&&lambo&&!detail){
        detail=lamborghiniCabin(spec,spindle,mirrorMap)
        chassis.add(detail.dash)
        steeringColumn.add(detail.wheel)
        detail.dash.traverse(collect)
        detail.wheel.traverse(collect)
      }
      cockpit=active;updateLOD()
      for(const [mesh,polished] of mirrors)mesh.material=active?liveMirror:polished
      if(mats.Glass){mats.Glass.opacity=active?.03:.82;mats.Glass.side=active?T.FrontSide:T.DoubleSide}
    },
    paint(color){mats.Paint.color.set(color)},
    pose(car,ride,track){
      const suspension=ride&&(car.suspension??ride)
      placeOnRoad(root,car,suspension?.road,.003)
      for(let i=0;i<4;i++){
        const {hub,rest,rim}=wheels[i]
        hub.position.y=rest+(suspension?suspension.hub[i]:0)
        // Camber gain tucks the top of the outside wheel in compression.
        // Apply tire deflection vertically above the spinning wheel group.
        const camber=suspension?T.MathUtils.clamp(suspension.travel[i]*.58,-.019,.032):0
        hub.rotation.set(0,i<2?car.steering:(car.rearSteering??0),i%2?camber:-camber,'YXZ')
        hub.scale.y=suspension?1+suspension.flex[i]/rest:1
        rim.rotation.x=i<2?car.frontSpin:car.rearSpin
      }
      steeringColumn.rotation.z=-car.steering*9.8
      if(cockpit){
        display?.(car)
        detail?.update(car,track)
      }
      tach.rotation.z=car.rpm/8000*3.58
      speedo.rotation.z=car.speed*3.6/340*5.12
      if(stopping)stopping.value=+car.braking
      if(ride){
        chassis.position.y=ride.heave
        chassis.rotation.set(ride.pitch,0,ride.roll)
      }
      if(mats.Brake)mats.Brake.emissiveIntensity=car.braking?14:.58
      if(mats.Tail)mats.Tail.emissiveIntensity=car.braking?5:.42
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
      for(const {hub,rest} of wheels){
        hub.position.y=rest
        hub.rotation.z=0
        hub.scale.y=1
      }
      chassis.position.y=0
      chassis.rotation.set(0,0,0)
    }
  }
}

// Nearby passable cars use a single translucent finish, including where
// the player's own bodywork would otherwise hide the other car entirely.
export function ghostFinish(color) {
  return new T.MeshLambertMaterial({
    color:new T.Color(color).lerp(new T.Color(0x75dfff),.65),emissive:0x235274,
    transparent:true,depthTest:false,depthWrite:false,opacity:0
  })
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
  const plane=new T.PlaneGeometry(3.2,5.95,16,18)
  const vertices=plane.attributes.position.setUsage(T.DynamicDrawUsage)
  const shadow=new T.Mesh(plane,new T.MeshBasicMaterial({map:new T.CanvasTexture(canvas),transparent:true,depthWrite:false,polygonOffset:true,polygonOffsetFactor:-1}))
  shadow.rotation.x=-Math.PI/2;shadow.position.y=.014
  shadow.renderOrder=1
  // Keep tire contact shadows on top of the painted ridge. No vertex
  // updates on ordinary pavement, and the garage retains a flat shadow.
  let draped=false
  shadow.pose=(car,ride,track)=>{
    placeOnRoad(shadow,car,ride.road,ride.kerbLoad?.023:.014)
    shadow.rotateX(-Math.PI/2)
    if(!ride.kerbLoad&&!draped)return
    const c=Math.cos(car.yaw),s=Math.sin(car.yaw)
    for(let i=0;i<vertices.count;i++){
      const x=vertices.getX(i),z=-vertices.getY(i)
      vertices.setZ(i,ride.kerbLoad?track.heightNear(car.x+c*x+s*z,
        car.z-s*x+c*z,ride.road.index):0)
    }
    vertices.needsUpdate=true
    draped=ride.kerbLoad>0
  }
  return shadow
}

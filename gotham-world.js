import * as T from 'three'
import {Batch,staticScenery,staticSheet,groundTexture,paintDetail,randomSequence} from './scenery.js'
import {cullScenery} from './scenery-culling.js'
import {bindWeather} from './wet-weather.js'
import {CityProps} from './city-props.js'
import {cityDebris} from './city-debris.js'
import {streets} from './city-scenery.js'
import {pedestrianSignals} from './gotham-walk.js'
import {signals} from './city-roads.js'
import {wallSheet} from './gotham-photos.js'
import {images,loadImages} from './monaco-textures.js'
import {copySceneLights} from './monaco-reflections.js'
import {nightAtlas,screenAtlas} from './gotham-art.js'
import {lamplight,lampShader} from './gotham-lamplight.js'
import {halos,illumination,nightPaint} from './gotham-light.js'
import {rainRoof} from './gotham-rain.js'
import {coverSize,buildCover} from './gotham-underpass.js'
import {bridgeMetal} from './gotham-viaduct.js'
import {contactShade,shopGlass,pavementFinish} from './gotham-finish.js'
import {busStops} from './gotham-stops.js'
import {streetTrees,courtyardPlants,treeTrunk} from './gotham-avenues.js'
import {parkPlanting,parkPlan} from './gotham-trails.js'
import {nursery,lawnSurface,parkShade} from './gotham-parks.js'
import {quayPlants} from './gotham-esplanade.js'
import {plantingCapacity} from './gotham-courts.js'
import {lighthouseBeam} from './gotham-east.js'
import {fountainSpray} from './gotham-towers.js'
import {observationWheel} from './gotham-landmarks.js'
import {offset} from './gotham-network.js'
import {beaches,parks,landmarks,landAt,parkAt,beachAt,reserved} from './gotham-geography.js'
import {banks,bridgeTowers,waterfront} from './gotham-coast.js'
import {countySigns,vacant} from './gotham-pavement.js'
import {yachtBasin} from './gotham-basin.js'
import {riverMirror} from './gotham-reflections.js'
import {harborWater} from './gotham-water.js'
import {tenantLights} from './gotham-facades.js'
import {furnishRooms} from './gotham-interiors.js'
import {oppositeBuildings} from './gotham-glass.js'
import {crownMist} from './gotham-haze.js'
import {windowGlass} from './gotham-skyline.js'
import {posterSheet} from './gotham-posters.js'
import {marquees} from './gotham-retail.js'
import {countyStream} from './gotham-stream.js'
import {beamTile} from './gotham-optics.js'
import {freightBatch,loadFreight} from './gotham-freight.js'
import {firstAddresses,streamExterior} from './gotham-addresses.js'

export async function loadCounty(city,spawn,detailed=true,plus=false){
  const {asphalt,aggregate,concrete,stucco,wood,leaves,cutout}=images
  const [scans,photos,buildings,freight,ready,cover]=detailed?await Promise.all([
    loadImages(null,{asphalt,aggregate,concrete,stucco}),loadImages(null,{wood,leaves,cutout}),
    wallSheet(plus),loadFreight(),firstAddresses(landmarks,spawn),plus&&buildCover(city.network)
  ]):[]
  return (root,max,scene,ultra=false)=>countyWorld(root,max,scene,city,spawn,scans,photos,max&&ultra,buildings,freight,ready,cover)
}

// One stable, local pool of light for roads, water, trees and paint.
// Reuse tiny radial sprites and snap to 128 m so parked lamps never swim.
export function lightPlan(max,fault,clock,opposite,lightBelow){
  const n=max?1024:512
  function layer(size){
    const canvas=document.createElement('canvas')
    canvas.width=canvas.height=size
    return canvas.getContext('2d',{alpha:false})
  }
  function sheets(){
    return {street:layer(n),deck:max?layer(n/2):null}
  }
  function texture(ctx){
    const t=new T.CanvasTexture(ctx.canvas)
    t.colorSpace=T.NoColorSpace
    t.generateMipmaps=false
    t.minFilter=T.LinearFilter
    return t
  }
  let front=sheets(),back
  const map=texture(front.street)
  map.userData.fault=fault
  // The elevated roadways share the street origin at half resolution.
  if(max)map.userData.elevated=texture(front.deck)
  if(lightBelow){
    const bytes=new Uint8Array(coverSize*coverSize*8)
    const cover=map.userData.cover=new T.DataTexture(bytes,coverSize,coverSize*2)
    cover.magFilter=cover.minFilter=T.LinearFilter
  }
  const radius=512,scale=n/(2*radius)
  const area=map.userData.lightArea=new T.Vector4(0,0,1/(radius*2),-1/(radius*2))
  const colors=new Map()
  function sprite(rgb,beam){
    const id=beam?rgb+0x1000000:rgb
    if(colors.has(id))return colors.get(id)
    const tile=document.createElement('canvas')
    tile.width=tile.height=48
    const ctx=tile.getContext('2d')
    colors.set(id,tile)
    if(beam){
      beamTile(ctx,rgb,48)
      return tile
    }
    const g=ctx.createRadialGradient(24,24,0,24,24,24)
    const color='#'+rgb.toString(16).padStart(6,'0')
    g.addColorStop(0,color)
    g.addColorStop(.36,color+'96')
    g.addColorStop(.72,color+'2d')
    g.addColorStop(1,color+'00')
    ctx.fillStyle=g
    ctx.fillRect(0,0,48,48)
    return tile
  }
  function stamp(ctx,pool,s,weight,dx,dz){
    if(weight<=0)return
    const {x,z,r,gain,rgb,beam}=pool
    ctx.globalAlpha=Math.min(1,gain*weight)
    if(!beam){
      ctx.drawImage(sprite(rgb,false),(x+dx-r)*s,(z+dz-r)*s,r*2*s,r*2*s)
      return
    }
    const {nx,nz,half}=beam
    ctx.setTransform(nx*s,nz*s,-nz*s,nx*s,(x+dx)*s,(z+dz)*s)
    ctx.drawImage(sprite(rgb,true),-half,-r,2*half,2*r)
    ctx.resetTransform()
  }
  function collect(list,u,v,tiles){
    list.length=0
    for(const tile of tiles.values())for(const pool of tile.pools){
      const {x,z,r}=pool
      if(Math.abs(x-u)+r<radius&&Math.abs(z-v)+r<radius)list.push(pool)
    }
  }
  function clear(ctx){
    ctx.clearRect(0,0,ctx.canvas.width,ctx.canvas.height)
    ctx.globalCompositeOperation='lighter'
  }
  function paint({street,deck},list,start,end,u,v){
    const dx=radius-u,dz=radius-v
    for(let i=start;i<end;i++){
      const pool=list[i],beam=pool.beam
      if(!deck||!beam){
        stamp(street,pool,scale,1,dx,dz)
        continue
      }
      // Give both plans full coverage on the shared ramp apron.
      stamp(street,pool,scale,Math.min(1,(7-beam.y)/3),dx,dz)
      stamp(deck,pool,scale*.5,Math.min(1,beam.y/1.6),dx,dz)
    }
  }
  // A busy block can have thousands of static lights. Prepare the next
  // 128 m cell off screen as the car approaches, in the same paint order.
  const visible=[],next=[]
  let nextX,nextZ,done=0,prevX,prevZ
  function approach(x,z,u,v,tiles){
    if(!max||visible.length<1536)return
    const dx=x-u,dz=z-v
    const a=Math.abs(dx)>=24&&dx*(x-prevX)>0
    const b=Math.abs(dz)>=24&&dz*(z-prevZ)>0
    if(a||b){
      const across=a&&(!b||Math.abs(dx)>=Math.abs(dz))
      const tx=across?u+Math.sign(dx)*128:u,tz=across?v:v+Math.sign(dz)*128
      if(tx!==nextX||tz!==nextZ){
        nextX=tx;nextZ=tz;done=0
        collect(next,tx,tz,tiles)
        back??=sheets()
        clear(back.street)
        clear(back.deck)
      }
    }
    if(done<next.length){
      const end=Math.min(done+224,next.length)
      paint(back,next,done,end,nextX,nextZ)
      done=end
    }
  }
  let lastX,lastZ,delay=0
  return {map,dirty(){delay||=6},update(x,z,tiles){
    fault?.update(x,z,tiles,clock.value)
    const u=Math.round(x/128)*128,v=Math.round(z/128)*128
    if(u===lastX&&v===lastZ&&(!delay||--delay>0)){
      approach(x,z,u,v,tiles)
      prevX=x;prevZ=z
      return
    }
    delay=0
    if(lightBelow&&(u!==lastX||v!==lastZ)){
      const cover=map.userData.cover
      lightBelow(cover.image.data,u,v)
      cover.needsUpdate=true
    }
    prevX=x;prevZ=z;lastX=u;lastZ=v
    area.x=radius-u;area.y=radius-v
    opposite?.update(area,tiles)
    collect(visible,u,v,tiles)
    // Tiles may have arrived or retired during preparation. Only reuse
    // an unchanged prefix of the immutable pools. Finish in this update
    // even after a teleport or a turn onto a different street.
    let reuse=u===nextX&&v===nextZ
    for(let i=0;reuse&&i<done;i++)reuse=next[i]===visible[i]
    if(reuse){
      const old=front
      front=back;back=old
      map.image=front.street.canvas
      map.userData.elevated.image=front.deck.canvas
    }else{
      clear(front.street)
      if(max)clear(front.deck)
    }
    paint(front,visible,reuse?done:0,visible.length,u,v)
    next.length=done=0
    nextX=nextZ=undefined
    if(max)map.userData.elevated.needsUpdate=true
    map.needsUpdate=true
  }}
}

function plantGardens(root,b,city,photos,map){
  const trees=nursery(root,b,photos,map,plantingCapacity)
  const shades=b.ultra?parkShade():null
  function trunk(x,y,z,h,k,ratio){
    if(shades&&y<0)shades.add(x,z,h,ratio)
    trees.plant(x,y,z,h,k,ratio)
    treeTrunk(b.solids,x,z,h)
  }
  const walks=parkPlan(city.network)
  b.pathBorder=walks.border
  const planting=parkPlanting(city.network,walks)
  const random=randomSequence(79219)
  for(const park of parks){
    const px=park.points.map(p=>p.x),pz=park.points.map(p=>p.z)
    const x0=Math.min(...px),z0=Math.min(...pz)
    const w=Math.max(...px)-x0,d=Math.max(...pz)-z0
    const count=Math.min(1640,Math.ceil(w*d/1900))
    for(let i=0;i<count;i++){
      const x=x0+w*random(),z=z0+d*random(),h=8+random()*16
      if(parkAt(x,z)!==park||!landAt(x,z)||beachAt(x,z)||reserved(x,z,6))continue
      if(!planting.claim({x,z},2.5,h))continue
      trunk(x,-.06,z,h,1+i%3,.43)
      planting.grove(x,z,i+Math.floor(x0*128))
      if(i%5===0&&!walks.walkAt(x+2,z,1.28))trees.plant(x+2,-.06,z,3.4,4,.69)
    }
  }
  for(const {point,length} of beaches){
    for(let s=26;s<length-10;s+=17+random()*15){
      const {x,z}=point(s,-16-random()*9)
      if(!landAt(x,z)||reserved(x,z,5)||walks.walkAt(x,z,.87)||!vacant(city.network,x,z,4.3,0,11))continue
      trunk(x,-.075,z,6+random()*6,2,.39)
    }
  }
  // An intermittent row along the landward pavement leaves the water
  // open on the right. Skip driveways, intersections and beach slips.
  for(const road of city.network.streets)if(road.quay){
    for(let s=25;s<road.length-24;s+=19+random()*13){
      const p=road.sample(s),h=7+random()*5
      const {x,z}=offset(p,-road.width-2.77)
      if(!landAt(x,z)||reserved(x,z,5)||beachAt(x,z)||random()<.27)continue
      if(walks.walkAt(x,z,.87)||!vacant(city.network,x,z,4.34,0,h,road))continue
      trunk(x,-.06,z,h,1+Math.floor(random()*3),.36)
    }
  }
  trees.sites=streetTrees(city)
  for(const {x,z,h,k} of trees.sites)trunk(x,0,z,h,k,.35)
  for(const {x,z,h,k,rise,width} of planting.trees){
    if(k===4){
      if(photos)trees.plant(x,rise??-.057,z,h,4,.74)
    }else trunk(x,-.057,z,h,k,width??.43)
  }
  trees.sites.push(...walks.paths,...walks.fronts,...planting.fixtures)
  if(shades)trees.sites.push(...shades.groups.values())
  courtyardPlants(trees)
  for(const site of city.network.docks.walks){
    const {x,z,rx,rz,nx,nz}=site
    quayPlants(site,(a,d,h,k,w)=>{
      const X=x+a*rx+d*nx,Z=z+a*rz+d*nz
      if(k!==4)trunk(X,.044,Z,h,k,w)
      else if(photos)trees.plant(X,.051,Z,h,k,w)
    })
  }
  trees.finish?.()
  return trees
}

function countyWorld(root,max,scene,city,spawn,scans,photos,ultra,buildings,freight,ready,cover){
  const signalClock={value:0}
  const opposite=ultra&&buildings&&scans?.stucco?oppositeBuildings(landmarks):null
  const clock={value:0},fault=max?lamplight():null,lights=lightPlan(max,fault,clock,opposite,ultra&&cover)
  const facades=nightAtlas(max)
  // All shop fronts, podiums and tower walls face outward. Reject
  // their backs before the window and masonry fragment work.
  facades.mat.side=T.FrontSide
  const skin=max?buildings:null
  let tenants,suites
  if(skin&&scans?.stucco){
    const {bytes,size}=tenantLights()
    tenants=new T.DataTexture(bytes,size,size)
    tenants.wrapS=tenants.wrapT=T.RepeatWrapping
    tenants.magFilter=T.LinearFilter
    tenants.minFilter=T.LinearMipmapLinearFilter
    tenants.generateMipmaps=true
    tenants.anisotropy=4
    tenants.needsUpdate=true
    if(ultra){
      suites=new T.CanvasTexture(furnishRooms())
      suites.flipY=false
      staticSheet(suites)
    }
  }
  const horizon={value:0}
  windowGlass(facades.mat,skin,tenants,horizon,suites,opposite)
  const b={
    horizon,
    cargo:freight?freightBatch(freight):null,
    fabric:!!skin,
    max,ultra,spray:fountainSpray(clock),panes:ultra?shopGlass():null,contact:max?contactShade():null,
    beacon:max?lighthouseBeam(clock):null,
    city:facades,fascia:marquees(max,ultra),posters:posterSheet(max),signs:screenAtlas(max,clock,ultra),wheel:observationWheel(clock),
    road:new Batch('Gotham · asphalt',groundTexture('road',ultra?'county':'drift')),
    paint:new Batch('Gotham · markings',null,{
      polygonOffset:true,polygonOffsetFactor:-1,polygonOffsetUnits:-2,...paintDetail()
    }),
    rubber:new Batch('Gotham · tyre wear',null,{transparent:true,depthWrite:false}),
    walk:pavementFinish(facades.mat.map,ultra&&scans?.stucco),
    lawn:new Batch('Gotham · greenways',groundTexture('grass','monza'),{
      onBeforeCompile:lawnSurface(ultra)
    }),
    sand:new Batch('Gotham · tidal flats',groundTexture('grass','bahrain')),
    walkLights:pedestrianSignals(signalClock),
    coachwork:ultra?new Batch('Gotham · parked bodywork'):null,
    props:new Batch('Gotham · piers and roof terraces'),
    hardware:new Batch('Gotham · curved standards and signal heads'),
    pylons:new Batch('Gotham · delineators'),
    loose:new Batch('Gotham · loose street furniture'),
    relief:new Batch('Gotham · storefronts'),
    metal:bridgeMetal(max,ultra),
    lights:new Batch('Gotham · lamps'),
    solids:new CityProps(city.heightNear)
  }
  if(max)b.ashlar=new Batch('Gotham · carved masonry',b.posters.mat.map)
  // The walk and ashlar batches reuse the city and poster textures.
  // Exclude live signs, signal phases, light plans and reusable photos.
  for(const batch of [b.city,b.posters,b.signs,b.fascia,b.road,b.paint,b.lawn,b.sand,b.metal]){
    staticSheet(batch.mat.map)
  }
  b.frame=streets(b)
  if(fault)b.lights.mat.onBeforeCompile=shader=>{
    shader.vertexShader=lampShader(shader,fault)+shader.vertexShader.replace('#include <color_vertex>',`
      #include <color_vertex>
      if(abs(position.y-9.6)<.15)vColor.rgb*=voltage(position.xz,true);
    `)
  }
  halos(b,fault)
  // Only allocate lamp texels for controlled intersections. Preserve
  // signalOffset so the renderer and drivers use the same green phase.
  const nodes=city.junctions.nodes.filter(n=>n.signalised)
  const changeLights=signals(b,{nodes})
  let signalSecond=-1
  banks(b,city)
  const docks=waterfront(b,city,clock,vacant)
  const marina=ultra?yachtBasin(b):null
  const spans=bridgeTowers(b,city)
  countySigns(b,city,max)
  staticSheet(b.boards.mat.map)
  const trees=plantGardens(root,b,city,max&&photos,lights.map)
  b.courtPlant=trees.plant
  b.liveShrubs=!!trees.selectTrees
  b.solids.tag()
  const meshes={}
  for(const [key,batch] of Object.entries(b))if(batch instanceof Batch){
    // One material is shared by every streamed tile. A white-only
    // first block needs its colour attribute even if a later tile is
    // the first one to supply a tint, and vice versa.
    batch.shaderInputs=batch.mat.map?true:'world'
    // A batch that first appears in a streamed block still needs its
    // material registered with the lighting, weather and disposal passes.
    const mesh=batch.finish(root,true,560)
    if(mesh){
      staticScenery(mesh)
      meshes[key]=mesh
    }else{
      const holder=new T.Mesh(new T.BufferGeometry(),batch.mat)
      holder.visible=false
      holder.name=batch.name
      root.add(holder)
      meshes[key]=holder
    }
  }
  b.solids.bind(meshes)
  b.solids.debris=cityDebris(root,max,city.heightNear)
  const shelter=ultra?rainRoof(city.network,lights.map):null
  const weather=bindWeather(scene,meshes,null,max)
  weather.reflected.background.setHex(0x202d43)
  // One continuous asphalt texture through the overlapping faces at
  // junctions. A ramp keeps the same grain all the way to street level.
  const wetRoad=b.road.mat.onBeforeCompile
  b.road.mat.defines=max?{DETAILED_PUDDLES:1,COUNTY_ROAD:1}:{}
  b.road.mat.onBeforeCompile=shader=>{
    wetRoad(shader)
    if(shelter){
      Object.assign(shader.uniforms,shelter.uniforms)
      shader.fragmentShader=shelter.shader+shader.fragmentShader
    }
    shader.fragmentShader=shader.fragmentShader.replace('#include <map_fragment>',
      'diffuseColor*=texture2D(map,street.xz/12.);')
  }
  const lighting=illumination(meshes,lights.map,scans,ultra,weather)
  for(const key of ['props','metal','lights'])crownMist(b[key].mat,horizon,key)
  marina?.prepare(meshes,lighting.lighting)
  if(max)b.exterior=(site,add)=>streamExterior(site,lighting.lighting,lights.map,add,ready)
  const finish=nightPaint(scene,meshes,lights.map,max)
  finish.shelter=shelter
  const water=harborWater(root,lights.map,clock,max,scene,ultra)
  const {stops,occupied}=busStops(city,trees.sites)
  b.atStop=occupied
  const blocks=countyStream(root,b,city,max,weather,finish,lights,city.junctions.nodes,spawn,[...docks,...trees.sites,...spans,...stops])
  // A tree behind the car and a factory around the corner may be
  // invisible at spawn. Compile one example per material in the same
  // colour space as the first driving frame, before the view is culled.
  const mirror=max?riverMirror(scene,meshes,water.surface,blocks.reflectShore,ultra):null
  const before=scene.onBeforeRender
  let pending=true
  function prepare(renderer,active,camera,target){
    if(pending&&(!target||target.isCityView)){
      pending=false
      const samples=new T.Group(),layers=new T.Scene(),seen=new Set()
      function include(mesh){
        // The initially empty holders also carry a real, shared material.
        // Compile them now so the first cargo block across a river does
        // not have to link its program during a high-speed crossing.
        if(!mesh.isMesh||seen.has(mesh.material))return
        seen.add(mesh.material)
        // Borrow the drawables without reparenting or cloning them.
        samples.children.push(mesh)
      }
      root.traverse(include)
      blocks.prepareLayers(meshes,mesh=>{
        include(mesh)
        layers.add(mesh)
      })
      renderer.compile(samples,camera,scene)
      for(const program of renderer.info.programs)program.getUniforms()
      // A linked program can still incur a long first texture upload.
      // Include maps carried by the empty batches as well.
      trees.prepare?.(renderer)
      const maps=new Set()
      for(const mat of seen)if(mat.map)maps.add(mat.map)
      for(const map of maps)if(map.image&&!map.isRenderTargetTexture)renderer.initTexture(map)
      // Some drivers defer the native pipeline until a draw against
      // the actual target. A triangle with zero area writes no pixels.
      // Use the same position, colour and UV layout as a new facade.
      const triangle=new T.BufferGeometry()
      for(const [key,size] of [['position',3],['color',3],['uv',2]]){
        triangle.setAttribute(key,new T.BufferAttribute(new Float32Array(3*size),size))
      }
      triangle.setIndex([0,1,2])
      layers.fog=scene.fog
      for(const mesh of layers.children)mesh.geometry=triangle
      for(const mesh of Object.values(meshes)){
        if(mesh!==meshes.coachwork)layers.add(new T.Mesh(triangle,mesh.material))
      }
      // The trees and parked cars have their own vertex attributes.
      // Draw one collapsed instance without touching the live counts.
      // Traffic models are already drawn by the driving warm-up.
      for(const mesh of samples.children){
        if(!mesh.isInstancedMesh)continue
        const {botany,bodyPaint}=mesh.geometry.attributes
        if(!botany&&!bodyPaint)continue
        const sample=new T.InstancedMesh(mesh.geometry,mesh.material,1)
        sample.scale.setScalar(0)
        if(mesh.instanceColor)sample.setColorAt(0,new T.Color())
        layers.add(sample)
      }
      for(const mesh of layers.children)mesh.frustumCulled=false
      copySceneLights(scene,layers,weather.reflected)
      // The rear view, wet road and paint probe use linear RGBA8.
      // They can see a new block before the driver faces it.
      const reflection=new T.WebGLRenderTarget(4,4)
      const clear=renderer.autoClear
      try{
        renderer.autoClear=false
        renderer.render(layers,camera)
        renderer.setRenderTarget(reflection)
        renderer.render(layers,camera)
        if(target?.warmReduced){
          renderer.setRenderTarget(target.warmReduced)
          renderer.render(layers,camera)
        }
      }finally{
        renderer.setRenderTarget(target)
        renderer.autoClear=clear
        reflection.dispose()
        for(const mesh of layers.children)if(mesh.isInstancedMesh)mesh.dispose()
        triangle.dispose()
      }
    }
    before.call(this,renderer,active,camera,target)
    mirror?.reflect(renderer,camera)
  }
  scene.onBeforeRender=prepare
  const removeCulling=cullScenery(scene,Object.values(meshes),(frustum,camera,{clip})=>{
    blocks.select(frustum,camera,water.select,trees.selectTrees,clip)
  })
  return {...weather,finish,lighting:lighting.lighting,props:b.solids,occluders:[],shadowGround:blocks.shadowGround,
    update(time,x,z,traffic,fraction,enhanced,car){
      if(car.wetness)shelter?.update(x,z)
      const tideTime=time+(car.suspension?.road?.plungeTime??0)
      clock.value=tideTime
      if(ultra)b.panes.mat.userData.strength.value=enhanced?1:.63
      const shore=blocks.stream(x,z,car.yaw,car.groundY)
      if(scene.fog){
        const open=Math.max(shore,Math.min(1,Math.max(0,(car.groundY??0)/16)))
        scene.fog.density=car.wetness?.0031-open*.00165:.00238-open*.00151
      }
      // Signal offsets and phase boundaries are whole seconds.
      signalClock.value=time
      const second=Math.floor(time)
      if(second!==signalSecond){
        changeLights(second)
        signalSecond=second
      }
      trees.update?.(time,x,z,!!car.wetness)
      marina?.update(tideTime,x,z,!!car.wetness,meshes)
      water(tideTime,car,!!car.wetness,shore)
      b.solids.debris.draw(b.solids,x,z)
    },
    dispose(){
      marina?.dispose()
      mirror?.dispose()
      blocks.dispose()
      removeCulling()
      if(scene.onBeforeRender===prepare)scene.onBeforeRender=before
      if(ready){
        for(const {image} of ready.values())image.close()
        ready.clear()
      }
      finish.dispose()
      trees.dispose?.()
      weather.dispose()
      lighting.dispose()
      tenants?.dispose()
      suites?.dispose()
      opposite?.dispose()
      buildings?.dispose()
      shelter?.dispose()
      lights.map.userData.cover?.dispose()
      lights.map.userData.elevated?.dispose()
      lights.map.dispose()
    }}
}

import * as T from 'three'
import {shadowMap} from './shadow-target.js'
import {cullScenery} from './scenery-culling.js'

// Three includes the number and type of lights in the program key,
// even for baked street materials. Mirror the fixed rig at loading
// time so secondary cameras can reuse the driving shaders.
export function copySceneLights(scene,...views){
  for(const light of scene.children)if(light.isLight){
    for(const view of views)view.add(light.clone())
  }
}

// Capture the environment from the height of the car. The six faces look
// outward from the road, never through the driver or the body itself.
// Share the static geometry and shaders, and exclude anything sampling
// this same target. Rolling updates cover the sides first, then the roof.
export function streetProbe(scene,meshes,trees,matchLights=false){
  const target=new T.WebGLCubeRenderTarget(256,{generateMipmaps:true,minFilter:T.LinearMipmapLinearFilter})
  const cube=new T.CubeCamera(.16,195,target)
  const streets=new T.Scene()
  streets.background=new T.Color(0x555765)
  for(const name of ['road','paint','city','props','signs','metal','quay','rampart','gallery','fabric','club','paddock','wall','grass','grit','rock','terrain','glass','timber','lights','masonry']){
    if(meshes[name])streets.add(meshes[name].clone())
  }
  const removeCulling=cullScenery(streets,streets.children)
  const groves=trees.map(tree=>tree.clone())
  for(const tree of groves)streets.add(tree)
  const previous=new T.Vector3(Infinity,Infinity,Infinity)
  let face=0,wet,night,sky
  const order=[0,4,2,1,5,3]
  return {
    texture:target.texture,
    // City tiles can enter and leave after the initial probe was built.
    attach(mesh){
      const copy=mesh.clone(false)
      streets.add(copy)
      return copy
    },
    invalidate(){previous.set(Infinity,Infinity,Infinity)},
    update(renderer,position,rain,full){
      if(!sky){
        sky=scene.getObjectByName('Sky').clone()
        streets.add(sky)
        if(matchLights)copySceneLights(scene,streets)
      }
      const distance=previous.distanceToSquared(position)
      const q=scene.userData.quality
      const changed=wet!==rain||night!==scene.userData.night
      // Refresh a rolling face on its own frame. Always capture all sides
      // after a teleport, first placement or change of weather.
      if(q&&distance<=144&&!changed){
        if(q.secondary||q.frame%(q.level>=3?4:2)!==0)return
        if(q.level>0)full=false
      }
      if(distance<(full?.07:1.4)**2&&!changed)return
      // In the 256 px paint probe a far canopy is subpixel. Keep near
      // foliage behind the car even when hidden in the forward camera.
      if(meshes.terrain)for(const tree of groves){
        const {center,radius}=tree.boundingSphere
        tree.visible=center.distanceToSquared(position)<(93+radius)**2
      }
      if(q)q.secondary=true
      streets.fog=scene.fog
      cube.position.copy(position)
      cube.position.y+=.96
      if(distance>12**2||changed){
        cube.update(renderer,streets)
        wet=rain
        night=scene.userData.night
      }else{
        cube.updateMatrixWorld()
        const saved=renderer.getRenderTarget()
        try{
          renderer.setRenderTarget(target,order[face])
          renderer.render(streets,cube.children[order[face]])
        }finally{renderer.setRenderTarget(saved)}
        face=(face+1)%6
      }
      previous.copy(position)
    },
    dispose(){
      target.dispose()
      for(const mesh of streets.children)if(mesh.isInstancedMesh)mesh.dispose()
      removeCulling()
      streets.clear()
    }
  }
}

export const carShadowShader=`
  uniform mat4 carProjection;
  uniform highp sampler2DShadow carDepth;
  float carLight(vec3 world){
    vec3 q=(carProjection*vec4(world,1.)).xyz*.5+.5;
    if(any(greaterThan(abs(q-.5),vec3(.5))))return 1.;
    q.z-=.00054;
    vec2 tap=vec2(.00084,.00036);
    return .25*(texture(carDepth,q+vec3(tap,0.))+
      texture(carDepth,q-vec3(tap,0.))+
      texture(carDepth,q+vec3(-tap.y,tap.x,0.))+
      texture(carDepth,q+vec3(tap.y,-tap.x,0.)));
  }
`

// Use the actual imported geometry for both self-shadowing and the
// silhouette on the tarmac. Matrices and damage buffers stay shared.
function vehicleShadow(axis){
  const target=shadowMap(768)
  const projection=new T.Matrix4()
  const light=new T.OrthographicCamera(-4,4,4,-4,.1,16)
  const casters=new T.Scene(),matte=new T.MeshBasicMaterial({colorWrite:false,side:T.DoubleSide})
  const center=new T.Vector3()
  const localProjection=new T.Matrix4(),inverse=new T.Matrix4()
  const orientation=new T.Quaternion(),position=new T.Vector3()
  let captured=-Infinity
  return {
    uniforms:{carProjection:{value:projection},carDepth:{value:target.depthTexture}},
    add(mesh){
      if(/Glass|LampCover|Mirror/.test(mesh.material.name))return
      const object=new T.Mesh(mesh.geometry,matte)
      object.matrixAutoUpdate=object.matrixWorldAutoUpdate=false
      object.matrixWorld=mesh.matrixWorld
      object.frustumCulled=false
      casters.add(object)
    },
    update(renderer,root,quality){
      root.updateMatrixWorld(true)
      // In a straight line the same shadow travels with the body. Keep
      // the projection attached in car space between depth passes. Limit
      // reuse for moving wheels and immediately redraw turns and resets.
      const now=performance.now()
      if(quality?.level>=1&&now-captured<(quality.level>=3?60:34)&&
          position.distanceToSquared(root.position)<36&&
          Math.abs(orientation.dot(root.quaternion))>.99997){
        projection.multiplyMatrices(localProjection,inverse.copy(root.matrixWorld).invert())
        return
      }
      captured=now
      position.copy(root.position)
      orientation.copy(root.quaternion)
      center.copy(root.position)
      center.y+=.76
      light.position.copy(center).addScaledVector(axis,8)
      light.lookAt(center)
      light.updateMatrixWorld()
      projection.multiplyMatrices(light.projectionMatrix,light.matrixWorldInverse)
      localProjection.multiplyMatrices(projection,root.matrixWorld)
      target.render(renderer,casters,light)
    },
    clear(){casters.clear();captured=-Infinity},
    dispose(){target.dispose();matte.dispose()}
  }
}

// Local coordinates keep scuffs attached to the spinning tire, weave to
// the carbon panels, and droplets to the glass as the camera rotates.
const tire=`
  vec2 treadUV=vec2(localBody.x,atan(localBody.y,localBody.z)*.335);
  float grain=texture2D(stuccoMap,treadUV*vec2(3.8,1.7)).r;
  float streaks=texture2D(concreteMap,treadUV*vec2(5.4,.29)).r;
  float grooves=texture2D(concreteMap,treadUV*vec2(.97,.41)).r;
  float crown=smoothstep(.03,.21,length(localBody.yz));
  float sheen=(.024+pow(rim,3.)*.094)*(.48+streaks)*crown;
  float streak=texture2D(stuccoMap,treadUV*vec2(1.4,.081)).g;
  float grit=.27+1.37*streaks+.83*grain+.82*grooves+streak;
  float detail=texture2D(concreteMap,treadUV*.63).r;
  vec3 rubberLight=textureLod(localProbe,reflectedStreet,5.95).rgb;
  float rib=sin(97.*localBody.x+streak*13.);
  float scuff=texture2D(concreteMap,treadUV*vec2(1.76,.117)).g;
  float rubberDetail=mix(1.,.805+scuff*.86+.069*streaks*rib,crown);
  outgoingLight*=grit*.77*rubberDetail;
  outgoingLight+=rubberLight*sheen*(.46+.54*sunlight);
  float dust=smoothstep(.14,.48,detail*.45+streaks*.32+streak*.42);
  outgoingLight+=vec3(.045,.04,.036)*dust*crown*(.44+.56*sunlight);
`

const composite=`
  vec2 axis=vec2(localBody.x+.71*localBody.y,localBody.z+localBody.y);
  vec2 uvWeave=mat2(.8,.6,-.6,.8)*axis*189.;
  vec2 frequency=fwidth(uvWeave);
  float visible=1.-smoothstep(.42,1.23,max(frequency.x,frequency.y));
  float twill=step(.5,fract(.25*(floor(uvWeave.x)+floor(uvWeave.y))));
  vec2 fiber=fract(uvWeave)-.5;
  float thread=1.-3.2*pow(abs(mix(fiber.x,fiber.y,twill)),2.);
  float crossLight=mix(.61,1.49,abs(twill-abs(worldNormal.x)));
  float weave=mix(1.,.47+.91*thread*crossLight,visible);
  outgoingLight=(outgoingLight*.7+roadColour*(.018+.112*rim*rim))*weave;
`

const leather=`
  vec2 pattern=vec2(localBody.x+localBody.y,localBody.z+.61*localBody.y);
  float grain=texture2D(concreteMap,pattern*7.4).r;
  outgoingLight*=.61+1.64*grain+.31*rim;
  outgoingLight+=vec3(.008,.009,.012)*grain;
`

export const coat=`
  // Filter each layer at its own roughness. Reflections travel through
  // the clear coat twice on their way to the pigment and back.
  vec3 filmNormal=worldNormal;
  float polish=.135, coverage=1.;
  #ifdef USE_CLEARCOAT
    filmNormal=inverseTransformDirection(clearcoatNormal,viewMatrix);
    polish=material.clearcoatRoughness;
    coverage=material.clearcoat;
  #endif
  float cosine=clamp(abs(dot(viewRay,filmNormal)),0.,1.);
  float reflection=coverage*F_Schlick(.04,1.,cosine);
  vec3 bounce=reflect(-viewRay,filmNormal);
  vec3 clearImage=textureLod(localProbe,bounce,.16+6.7*polish).rgb;
  vec3 pigment=diffuseColor.rgb;
  vec3 metal=F_Schlick(mix(vec3(.04),pigment,metalnessFactor),1.,1.-rim);
  float through=(1.-reflection)*(1.-reflection);
  float energy=1.-.64*roughnessFactor;
  vec3 flakeLight=roadColour*metal*energy;
  float lift=smoothstep(.05,.87,localBody.y);
  // Keep the white point of direct glints. Only replace the broad studio
  // fill with the moving local reflection.
  float glint=smoothstep(.79,1.71,max(outgoingLight.r,max(outgoingLight.g,outgoingLight.b)));
  outgoingLight*=mix(.82+.18*through,1.,glint);
  outgoingLight+=(flakeLight*through+clearImage*reflection)*(.44+.56*lift);
`

export const glazing=`
  float film=F_Schlick(.043,1.,1.-rim);
  vec3 bright=textureLod(localProbe,reflectedStreet,.14+2.4*roughnessFactor).rgb;
  outgoingLight=mix(outgoingLight*.52,bright,.19+.79*film);
`

export const wetFinish=`
  if(bodyRain){
    // Resolve individual beads up close. Use the slope of the water cap
    // to turn the reflected scene around the rim of each droplet.
    vec2 rainUV=vec2(localBody.x+.44*localBody.y,localBody.z+.71*localBody.y)*106.;
    vec2 cell=floor(rainUV);
    vec2 seed=fract(sin(vec2(dot(cell,vec2(38.51,95.27)),dot(cell,vec2(12.07,61.17))))*4103.);
    vec2 drop=fract(rainUV)-.29-.42*seed;
    float radius=.065+.157*seed.y;
    float area=length(fwidth(rainUV));
    float bead=1.-smoothstep(radius-.25*area,radius+.25*area+.001,length(drop));
    bead*=step(.63,seed.x)*(1.-smoothstep(.18,.81,area));
    if(bead>0.){
      vec3 up=abs(worldNormal.y)>.98?vec3(0.,0.,1.):vec3(0.,1.,0.);
      vec3 side=normalize(cross(worldNormal,up));
      vec3 along=cross(side,worldNormal);
      vec3 cap=normalize(worldNormal+.81*(drop.x*side+drop.y*along)/radius);
      vec3 image=textureLod(localProbe,reflect(-viewRay,cap),1.3).rgb;
      float rimLight=F_Schlick(.0204,1.,clamp(dot(viewRay,cap),0.,1.));
      outgoingLight=mix(outgoingLight,outgoingLight*.68+image*(.25+.71*rimLight),bead);
    }
  }
`

// Trace the clear film's reflection ray to the two runs of luminous tubes.
// The road frame is shared by the whole grid near the current vehicle.
const tubes=`
  if(galleryLevel.z>0.){
    vec2 right=galleryFrame.zw,forward=vec2(right.y,-right.x);
    vec2 delta=bodyWorld.xz-galleryFrame.xy;
    float station=galleryLevel.x+dot(delta,forward);
    float arch=smoothstep(1509.,1515.,station)*(1.-smoothstep(1785.,1791.,station));
    if(arch>0.){
      float height=6.056+galleryLevel.y-bodyWorld.y;
      vec2 hit=delta+reflectedStreet.xz*height/max(.11,reflectedStreet.y);
      float crossRoad=abs(dot(hit,right));
      float along=dot(hit,forward)+galleryLevel.x;
      float ceiling=smoothstep(.15,.43,reflectedStreet.y);
      float spread=.12+roughnessFactor*1.62;
      float shape=exp(-pow(abs(crossRoad-2.56)/spread,2.));
      float gaps=smoothstep(-.81,-.21,cos(along*1.28542));
      float marker=exp(-pow(abs(crossRoad-5.48)/spread,2.));
      vec3 lamp=(shape*vec3(1.19,1.06,.91)+marker*vec3(.88,.4,.086))*(.14+.86*gaps);
      float pass=.69+.31*cos(station*1.28542);
      float bay=smoothstep(1610.,1615.,station)*(1.-smoothstep(1752.,1758.,station));
      float sideLight=bay*max(0.,dot(-right,worldNormal.xz))*(.84+.16*sin(station*1.28542));
      vec3 bounce=vec3(1.,.78,.53)*(.064+.149*pass)*max(0.,worldNormal.y);
      bounce+=vec3(.34,.53,.79)*sideLight;
      outgoingLight+=arch*(diffuseColor.rgb*bounce+lamp*ceiling*pow(max(0.,1.-roughnessFactor),3.)*.84);
    }
  }
`

function detailFor(m){
  if(m.name==='Paint'||m.name==='Helmet')return coat+wetFinish
  if(/Glass|LampCover|Visor|Mirror/.test(m.name))return glazing+wetFinish
  if(m.name==='Tail')return 'outgoingLight+=roadColour*(.038+.21*rim*rim);'+wetFinish
  if(/Tire|Tyre|Sidewall|Rubber/i.test(m.name))return tire
  if(/Composite|Halo|Carbon|Glossy_Black/.test(m.name))return composite
  if(/LEATHER|FABRIC|Sleeves|Suit|Gloves/i.test(m.name))return leather
  if(m.name==='Texture')return wetFinish
  if(/Metal|Wheel|Silver|Alloy|Nut|Wing/.test(m.name))return `
    vec3 f0=mix(vec3(.04),diffuseColor.rgb,metalnessFactor);
    vec3 reflected=F_Schlick(f0,1.,1.-rim);
    outgoingLight=outgoingLight*.82+roadColour*reflected*(.69-.51*roughnessFactor);
  `
  return ''
}

const finishes=new Map()
function finish(material,uniforms,sunShader,detail){
  const base=material.onBeforeCompile
  const cacheKey=material.customProgramCacheKey
  // The STI's tiny headlight and tail lenses otherwise cause a second
  // full-screen draw of all opaque geometry. Their alpha already reveals
  // the lamp inserts, and the local probe supplies the moving reflections.
  const lens=material.transmission>0&&(material.name==='Tail'||material.name==='LampCover')
  const transmission=material.transmission
  if(lens)material.transmission=0
  const tunnel=detail===tire||material.name==='Control'||material.name==='Halo'||detail.startsWith(glazing)?'':tubes
  // Three already keys map flags and material type. For unmodified
  // imports only the surface finish and tunnel lighting change our GLSL.
  // Special hooks, including the sun glint atlas, keep their own keys.
  if(base===T.Material.prototype.onBeforeCompile&&cacheKey===T.Material.prototype.customProgramCacheKey){
    if(!finishes.has(detail))finishes.set(detail,finishes.size)
    const key='street-vehicle-'+finishes.get(detail)+(tunnel?'-tunnel':'')
    material.customProgramCacheKey=()=>key
  }else{
    material.customProgramCacheKey=()=>cacheKey.call(material)+'-monaco-vehicle-'+material.name
  }
  material.onBeforeCompile=(shader,renderer)=>{
    base.call(material,shader,renderer)
    // Three keeps one uniform table per material across its cached
    // programs. Include the bindings even for the studio program.
    Object.assign(shader.uniforms,uniforms)
    if(renderer.toneMapping===T.ACESFilmicToneMapping)return
    const varying='varying vec3 localBody,bodyWorld;\n'
    shader.vertexShader=varying+shader.vertexShader.replace('#include <project_vertex>',`
      #include <project_vertex>
      localBody=position;
      bodyWorld=(modelMatrix*vec4(transformed,1.)).xyz;
    `)
    shader.fragmentShader='#define STREET_CAPTURE\n'+varying+sunShader+carShadowShader+`
      uniform bool bodyRain;
      uniform vec4 galleryFrame;
      uniform vec3 galleryLevel;
      uniform samplerCube localProbe;
      uniform sampler2D concreteMap,stuccoMap;
    `+shader.fragmentShader.replace('#include <aomap_fragment>',`
      #include <aomap_fragment>
      vec3 worldNormal=inverseTransformDirection(normal,viewMatrix);
      vec3 viewRay=normalize(cameraPosition-bodyWorld);
      float rim=1.-clamp(abs(dot(viewRay,worldNormal)),0.,1.);
      vec3 reflectedStreet=reflect(-viewRay,worldNormal);
      vec3 roadColour=textureLod(localProbe,reflectedStreet,2.2).rgb;
      float sunlight=daylight(bodyWorld)*carLight(bodyWorld+worldNormal*.009);
      float direct=mix(.75,1.49*sunlight,dryCity);
      reflectedLight.directDiffuse*=direct;
      reflectedLight.directSpecular*=direct;
      reflectedLight.indirectDiffuse*=mix(.54,.85,sunlight);
      reflectedLight.indirectSpecular*=.58;
      #ifdef USE_CLEARCOAT
        clearcoatSpecularDirect*=direct;
        clearcoatSpecularIndirect*=.48;
      #endif
    `).replace('#include <opaque_fragment>',`
      {
        ${detail}
        ${tunnel}
      }
      #include <opaque_fragment>
    `)
  }
  material.needsUpdate=true
  return ()=>{
    // Discard the programs holding the old city's depth and cube bindings.
    material.dispose()
    if(lens)material.transmission=transmission
    material.onBeforeCompile=base
    material.customProgramCacheKey=cacheKey
    material.needsUpdate=true
  }
}

// Keep the original single-seater artwork in the AI's combined geometry.
// A third UV component selects the original map without splitting the field
// into additional draw calls or duplicating any of the player's textures.
function racePrint(material,inks){
  const base=material.onBeforeCompile
  material.onBeforeCompile=(shader,renderer)=>{
    base.call(material,shader,renderer)
    const paint=material.name==='Paint'
    const varying='varying vec3 printUV;\n'
    shader.vertexShader='attribute vec3 racePrint;\n'+varying+shader.vertexShader.replace('#include <begin_vertex>',
      '#include <begin_vertex>\nprintUV=racePrint;')
    if(paint){
      shader.uniforms.team={value:inks.Paint.map}
      shader.fragmentShader=varying+'uniform sampler2D team;\n'+shader.fragmentShader.replace('#include <map_fragment>',`
        vec4 label=texture2D(team,printUV.xy);
        diffuseColor.rgb=mix(diffuseColor.rgb,label.rgb,label.a);
      `)
    }else{
      shader.uniforms.flap={value:inks.Wing.map}
      shader.uniforms.brand={value:inks.Sidewall.map}
      shader.fragmentShader=varying+'uniform sampler2D flap,brand;\n'+shader.fragmentShader.replace('#include <color_fragment>',`
        #include <color_fragment>
        if(printUV.z==1.){
          vec2 p=vec2(gl_FrontFacing?1.-printUV.x:printUV.x,printUV.y);
          diffuseColor.rgb=texture2D(flap,p).rgb;
        }
        if(printUV.z==2.)diffuseColor.rgb=texture2D(brand,printUV.xy).rgb;
      `)
    }
  }
}

export function carLighting(scene,b,meshes,trees,sun,sunShader,reflected){
  const probe=streetProbe(scene,meshes,trees)
  const shadow=vehicleShadow(b.sun)
  const uniforms={...sun.uniforms,...shadow.uniforms,localProbe:{value:probe.texture},
    bodyRain:{value:false},galleryFrame:{value:new T.Vector4()},galleryLevel:{value:new T.Vector3()},
    stuccoMap:{value:b.textures.stucco},concreteMap:{value:b.textures.concrete}}
  const materials=new Map()
  const mirror=new T.Group()
  const foliage=[]
  let active,fill
  function puddles(view){
    if(!fill){
      const sky=scene.getObjectByName('Sky').clone()
      // The scene's buildings use baked colours. The imported car bodies
      // also need the overcast sky light to retain their paint in puddles.
      fill=new T.HemisphereLight(0xe3ecfa,0x87919e)
      reflected.add(sky,mirror,fill)
      for(const tree of trees){
        const crown=tree.clone()
        foliage.push(crown)
        reflected.add(crown)
      }
    }
    fill.intensity=scene.userData.night?.39:1.76
    if(mirror.children.length)return
    view.model.traverse(mesh=>{
      if(!mesh.isMesh||!mesh.material.isMeshStandardMaterial)return
      if(!mesh.name.startsWith('Body_')&&!mesh.name.startsWith('Wheel'))return
      const proxy=new T.Mesh(mesh.geometry,mesh.material)
      proxy.matrixAutoUpdate=proxy.matrixWorldAutoUpdate=false
      proxy.matrixWorld=mesh.matrixWorld
      mirror.add(proxy)
    })
  }
  function park(){
    for(const restore of materials.values())restore()
    materials.clear()
    shadow.clear()
    mirror.clear()
    probe.invalidate()
    active=null
  }
  return {
    uniforms:shadow.uniforms,
    lightRival(material,inks){
      if(!material.isMeshStandardMaterial)return
      if(inks)racePrint(material,inks)
      return finish(material,uniforms,sunShader,detailFor(material))
    },
    update(renderer,view,wet,graphics,s){
      if(!view)return
      uniforms.bodyRain.value=!!wet
      if(b.track.id==='monaco'&&s>1460&&s<1840){
        const p=b.track.sample(s)
        uniforms.galleryFrame.value.set(p.x,p.z,p.nx,p.nz)
        uniforms.galleryLevel.value.set(s,p.baseY,1)
      }else uniforms.galleryLevel.value.z=0
      if(view!==active){
        park()
        active=view
        view.root.traverse(mesh=>{
          if(!mesh.isMesh||!mesh.material.isMeshStandardMaterial)return
          const m=mesh.material
          shadow.add(mesh)
          if(!materials.has(m))materials.set(m,finish(m,uniforms,sunShader,detailFor(m)))
        })
      }
      if(wet&&reflected)puddles(view)
      if(wet&&foliage.length&&meshes.terrain)for(const tree of foliage){
        const {center,radius}=tree.boundingSphere
        tree.visible=center.distanceToSquared(view.root.position)<(168+radius)**2
      }
      shadow.update(renderer,view.root,scene.userData.quality)
      probe.update(renderer,view.root.position,wet,graphics==='max')
    },
    park,
    dispose(){
      park();probe.dispose();shadow.dispose()
      for(const tree of foliage)tree.dispose()
    }
  }
}

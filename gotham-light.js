import {waterLight} from './wave-light.js'
import {moonDirection} from './effects.js'
import * as T from 'three'
import {overheadLight} from './gotham-underpass.js'
import {lampShader} from './gotham-lamplight.js'
import {Batch} from './scenery.js'
import {mapLighting} from './night-lighting.js'
import {cityCamera} from './monaco-post.js'
import {streetProbe} from './monaco-reflections.js'
import {createTunnelEcho} from './monaco-audio.js'
import {trafficFilm,trafficCoordinates,asphaltFilm,markingFilm} from './gotham-asphalt.js'
import {pavingLight,reliefLight} from './gotham-finish.js'
import {inEastTunnel} from './gotham-expressway.js'

// Camera-facing halos share their fixture's position buffer and blackout.
// Expand in view space so the same batch works in all rear-view cameras.
export function halos(b,fault){
  b.bloom=new Batch('Gotham · lamp halos',null,{
    transparent:true,blending:T.AdditiveBlending,depthWrite:false,fog:false,
    onBeforeCompile(shader){
      shader.vertexShader=lampShader(shader,fault)+'varying vec2 corner;varying float haze,optic;varying vec3 haloTint;\n'+shader.vertexShader
        .replace('#include <project_vertex>',`
          vec4 mvPosition=modelViewMatrix*vec4(transformed,1.);
          corner=sign(uv);haloTint=color.rgb;
          optic=step(1.5*abs(uv.y),abs(uv.x));
          vec2 cutoff=mix(vec2(62.,340.),vec2(151.,434.),optic);
          haze=smoothstep(0.,1.5,-mvPosition.z)*(1.-smoothstep(cutoff.x,cutoff.y,-mvPosition.z));
          ${fault?'if(abs(position.y-9.51)<.2)haze*=voltage(position.xz,true);':''}
          // Road fixtures encode the shield in their UV aspect ratio.
          // Shrink to a thin edge at grazing angles, with the lens cut
          // off above the housing. Keep shop and signal glows unchanged.
          vec2 size=uv;
          if(optic>.5){
            float below=normalize(position-cameraPosition).y;
            haze*=smoothstep(-.095,.057,below)*(.79+.21*smoothstep(.02,.47,below));
            size.y*=1.59;
            // A distant lens may project to less than a pixel. Keep
            // its angular radius stable without swelling the near glow.
            size*=1.+smoothstep(67.,265.,-mvPosition.z)*1.12;
          }
          // Tall UVs mark wall lighting. Those quads already follow
          // the masonry in world space. Expanding them toward the camera
          // would slice the glow in half on an oblique approach.
          if(abs(uv.y)<1.5*abs(uv.x))mvPosition.xy+=size;
          gl_Position=projectionMatrix*mvPosition;
        `)
      shader.fragmentShader=`
        varying vec2 corner;
        varying float haze,optic;
        varying vec3 haloTint;
        void main(){
          float r=dot(corner,corner);
          float glow=.68*exp(-r*236.)+.24*exp(-r*28.)+.068*exp(-r*5.);
          if(optic>.5){
            float d=corner.x*corner.x+corner.y*corner.y*3.;
            float core=exp(-d*179.);
            float glass=.36*exp(-d*38.);
            float streak=.126*exp(-corner.x*corner.x*9.-corner.y*corner.y*367.);
            float air=.058*exp(-d*4.9);
            float down=max(0.,-corner.y);
            float mist=.015*(1.-smoothstep(.06,.97,down))*smoothstep(.0,.26,down)*
              exp(-corner.x*corner.x*9./(.4+down));
            vec3 tint=mix(haloTint,vec3(1.04),.22+.42*core);
            gl_FragColor=vec4(tint,haze*(.69*core+glass+streak+air+mist));
          }else gl_FragColor=vec4(sqrt(haloTint),glow*haze);
        }`
    }
  })
  b.halo=(p,r,color,intensity,shield=false)=>{
    const v=shield?r*.5:r
    b.bloom.quad(p,p,p,p,color,[-r,-v,r,v],intensity)
  }
}

export function lamps(b,max){
  halos(b)
  const canvas=document.createElement('canvas')
  canvas.width=max?3072:1536
  canvas.height=max?2560:1280
  const ctx=canvas.getContext('2d')
  ctx.fillStyle='#000';ctx.fillRect(0,0,canvas.width,canvas.height)
  ctx.scale(canvas.width/5120,canvas.height/4096)
  ctx.translate(2330,1840)
  ctx.globalCompositeOperation='lighter'
  const pools=[]
  function draw({x,z,r,rgb,gain}){
    const g=ctx.createRadialGradient(x,z,0,x,z,r)
    const color='#'+rgb.toString(16).padStart(6,'0')
    g.addColorStop(0,color)
    g.addColorStop(.36,color+'96')
    g.addColorStop(.72,color+'2d')
    g.addColorStop(1,color+'00')
    ctx.globalAlpha=gain
    ctx.fillStyle=g
    ctx.fillRect(x-r,z-r,r*2,r*2)
  }
  b.spill=([x,,z],r,rgb,gain,fixture)=>{
    const pool={x,z,r,rgb,gain,fixture,off:false}
    pools.push(pool)
    draw(pool)
  }
  const map=new T.CanvasTexture(canvas)
  map.colorSpace=T.NoColorSpace
  let last=0
  b.updateLamps=()=>{
    if(b.solids.broken.length===last)return
    last=b.solids.broken.length
    // Repaint the damaged footprints with their neighbours' overlapping
    // pools intact. Repair at reset follows the same path.
    let dirty=false
    for(const p of pools){
      if(!p.fixture||p.off===!!p.fixture.fallen)continue
      p.off=!!p.fixture.fallen
      const {x,z,r}=p
      ctx.save()
      ctx.beginPath()
      ctx.rect(x-r,z-r,r*2,r*2)
      ctx.clip()
      ctx.globalCompositeOperation='source-over'
      ctx.globalAlpha=1
      ctx.fillStyle='#000'
      ctx.fillRect(x-r,z-r,r*2,r*2)
      ctx.globalCompositeOperation='lighter'
      for(const q of pools)if(!q.fixture?.fallen&&Math.abs(q.x-x)<q.r+r&&Math.abs(q.z-z)<q.r+r)draw(q)
      ctx.restore()
      dirty=true
    }
    if(dirty)map.needsUpdate=true
  }
  return map
}

// Sample the quayside lights along the reflected view. A few increasingly
// broad taps give distant lamps a broken streak on the river, without
// rendering another view of the city in every frame or rear mirror.
export function river(lights,clock,rain){
  return new Batch('Gotham · harbour',null,{
    onBeforeCompile(shader){
      shader.uniforms.riverTime=clock
      shader.uniforms.riverRain=rain
      shader.uniforms.riverMoon={value:moonDirection}
      shader.uniforms.lightPlan={value:lights}
      const world='varying vec3 tide;\n'
      shader.vertexShader=world+shader.vertexShader.replace('#include <begin_vertex>',
        '#include <begin_vertex>\ntide=position;')
      shader.fragmentShader=world+waterLight+`
        uniform float riverTime,riverRain;
        uniform vec3 riverMoon;
        uniform sampler2D lightPlan;
        vec3 bank(vec2 p,float level){
          vec2 uv=(p+vec2(2330.,1840.))*vec2(1./5120.,-1./4096.)+vec2(0.,1.);
          return textureLod(lightPlan,clamp(uv,.005,.995),level).rgb;
        }
      `+shader.fragmentShader.replace('#include <opaque_fragment>',`
        vec3 ray=normalize(tide-cameraPosition);
        vec2 p=tide.xz;
        float footprint=length(fwidth(p));
        vec2 wind=windSlope(p,riverTime,riverRain,footprint);
        vec3 n=normalize(vec3(wind.x,1.,wind.y));
        vec3 reflected=reflect(ray,n);
        float f=filmFresnel(dot(n,-ray),.0204);
        float h=max(.04,reflected.y);
        vec2 span=reflected.xz*clamp(7./h,7.,143.);
        p+=wind*27.;
        vec3 shore=bank(p+span,2.)+.54*bank(p+.6*span,3.)+.32*bank(p+span*1.4,4.);
        vec3 sky=mix(vec3(.033,.052,.098),vec3(.004,.009,.024),smoothstep(.01,.5,h));
        vec3 deep=vec3(.003,.016,.026);
        outgoingLight=mix(deep,sky,.17+.81*f)+shore*(.092+.27*f);
        outgoingLight+=vec3(.18,.31,.49)*seaGloss(n,-ray,riverMoon,riverRain,footprint);
        #include <opaque_fragment>
      `)
    }
  })
}

// Monaco's CC0 scans serve double duty under night lighting. Project
// them in world metres, including tilted sections of the expressway.
const tar=`
  vec2 uvStone=street.xz*.345;
  vec3 grain=texture2D(asphaltMap,uvStone).rgb;
  vec2 facet=texture2D(aggregateMap,uvStone).rg*2.-1.;
  float asphalt=clamp(dot(grain,vec3(3.4,3.6,2.3)),.27,2.15);
  float nearAsphalt=1.-smoothstep(17.,82.,length(cameraPosition-street));
  outgoingLight*=mix(.87,asphalt,nearAsphalt*.61);
  float sparkle=clamp(dot(facet,normalize(street.xz-cameraPosition.xz+vec2(.0001)))*1.4+.16,0.,.7);
  outgoingLight+=.023*nearAsphalt*lit*sparkle;
`
const masonry=`
  vec3 normalStone=abs(normalize(cross(dFdx(street),dFdy(street))));
  vec2 uvStone=normalStone.y>.72?street.xz:
    vec2(normalStone.z>normalStone.x?street.x:street.z,street.y);
  vec3 stone=texture2D(concreteMap,uvStone*.224).rgb;
  float porous=clamp(dot(stone,vec3(.94,2.12,.71)),.38,1.67);
  float joint=abs(fract(uvStone.x/5.)-.5)*5.;
  float edge=max(fwidth(uvStone.x),.008);
  float seam=1.-smoothstep(.014,.014+edge,joint);
  outgoingLight*=mix(1.,(.73*porous+.27)*(1.-.43*seam),notLamp);
`

// Bake the streetlamp pools between impacts. The standard vehicle lighting pass
// then adds switchable headlights in car space before wet reflections.
const area=texture=>texture.userData.lightArea??new T.Vector4(2330,1840,1/5120,-1/4096)

export function illumination(meshes,map,scans,ultra=false){
  const detail={}
  for(const [name,image] of Object.entries(scans??{})){
    const tex=new T.Texture(image)
    tex.colorSpace=name==='aggregate'?T.NoColorSpace:T.SRGBColorSpace
    tex.wrapS=tex.wrapT=T.RepeatWrapping
    tex.anisotropy=4
    tex.needsUpdate=true
    detail[name+'Map']={value:tex}
  }
  const wear=ultra&&scans?.stucco&&map.userData.lightArea
  if(wear)detail.trafficMap={value:trafficFilm()}
  const surfaces=['road','paint','walk','props','city','relief','metal','lawn','hardware']
  // Only County streams loose street furniture as a separate batch.
  if(meshes.coachwork)surfaces.push('coachwork')
  if(meshes.cargo)surfaces.push('cargo')
  if(meshes.loose)surfaces.push('loose')
  if(meshes.sand)surfaces.push('sand')
  if(meshes.ashlar)surfaces.push('ashlar')
  for(const key of surfaces){
    const mat=meshes[key].material,base=mat.onBeforeCompile
    const county=!!(map.userData.lightArea&&scans?.stucco)
    const stone=county&&['props','relief','metal','hardware','loose','ashlar'].includes(key)
    const tracks=wear&&key==='road'
    const car=key==='coachwork'
    const cover=key!=='city'&&map.userData.cover
    const floor=['road','paint','walk','lawn','sand'].includes(key)
    const elevated=map.userData.elevated&&['road','paint','metal','hardware'].includes(key)
    mat.userData.nightEmission='outgoingLight=daylightColor;'
    mat.customProgramCacheKey=()=>key+(cover?'-covered':'')+'-gotham-light'+(map.userData.lightArea?'-county':'')+(scans?'-scans':'')+(county?'-depth':'')+(ultra?'-ultra':'')+(elevated?'-deck':'')
    mat.onBeforeCompile=(shader,renderer)=>{
      const pos='varying vec3 street,localSurface;\n'+(tracks?'varying vec4 wheelPath;\n':'')
      Object.assign(shader.uniforms,detail)
      shader.uniforms.lightPlan={value:map}
      shader.uniforms.lightArea={value:area(map)}
      // Use the glass probe already updated by the driver's paint.
      // These small parked cars never draw into that same cube.
      if(car)shader.uniforms.parkReflections=meshes.panes.material.userData.streetGlass
      if(elevated)shader.uniforms.elevatedPlan={value:map.userData.elevated}
      if(car){
        shader.vertexShader='varying vec4 vehicleFinish;\n#ifdef USE_INSTANCING_COLOR\nattribute float bodyPaint;\n#endif\n'+shader.vertexShader
          .replace('#include <color_vertex>',`
            #include <color_vertex>
            #ifdef USE_INSTANCING_COLOR
              if(abs(bodyPaint-1.)>.1)vColor.rgb=color.rgb;
              vehicleFinish=vec4(mat3(instanceMatrix)*normal,bodyPaint);
            #else
              vehicleFinish=vec4(0.);
            #endif
          `)
      }
      shader.vertexShader=pos+shader.vertexShader.replace('#include <begin_vertex>',`
        #include <begin_vertex>
        #ifdef USE_INSTANCING
          street=(instanceMatrix*vec4(position,1.)).xyz;
        #else
          street=${key==='relief'?'(modelMatrix*vec4(position,1.)).xyz':'position'};
        #endif
        localSurface=cameraPosition-street;
        ${tracks?trafficCoordinates:''}
      `)
      const fault=floor&&map.userData.fault
      shader.fragmentShader=pos+lampShader(shader,fault)+`
        uniform sampler2D lightPlan;
        ${tracks?'uniform sampler2D trafficMap;':''}
        ${car?'uniform samplerCube parkReflections; varying vec4 vehicleFinish;':''}
        ${elevated?'uniform sampler2D elevatedPlan;':''}
        uniform vec4 lightArea;
        uniform sampler2D asphaltMap,aggregateMap,concreteMap,stuccoMap;
        ${overheadLight(shader,cover)}
        vec3 cityLight(vec2 p){
          vec2 uv=(p+lightArea.xy)*lightArea.zw+vec2(0.,1.);
          ${elevated?`
            float ramp=smoothstep(1.,5.,street.y);
            return mix(texture2D(lightPlan,uv).rgb,texture2D(elevatedPlan,uv).rgb,ramp);
          `:'return texture2D(lightPlan,uv).rgb;'}
        }
      `+shader.fragmentShader.replace('#include <opaque_fragment>',`
        vec3 lit=cityLight(street.xz);
        ${cover?`
          vec2 ceiling=shelterAt(street);
          lit+=ceiling.y*vec3(.28,.41,.56);
        `:''}
        ${fault?'if(street.y<.5)lit*=voltage(street.xz,false);':''}
        ${floor?`
          outgoingLight*=vec3(.092,.121,.185)+lit*vec3(.83,.77,.73);
          ${scans&&key==='road'?tar:''}
          ${tracks?asphaltFilm:wear&&key==='paint'?markingFilm:''}
          ${county&&key==='walk'?pavingLight(ultra):''}
          vec2 glint=normalize(street.xz-cameraPosition.xz+vec2(.0001))*9.;
          vec3 spill=cityLight(street.xz+glint);
          outgoingLight+=spill*spill*vec3(.028,.024,.022);
          ${key==='road'?`
            float streetGrazing=1.-clamp((cameraPosition.y-street.y)/max(1.,distance(cameraPosition,street)),0.,1.);
            vec3 ahead=cityLight(street.xz+glint*2.7);
            outgoingLight+=.031*pow(streetGrazing,3.)*ahead*ahead*lit;
            ${ultra&&county?`
              // Break up the grazing reflection on polished aggregate.
              vec2 lightAxis=normalize(-localSurface.xz+vec2(.00001));
              vec2 toLamp=lightAxis*(12.+2.7*facet.x)+vec2(lightAxis.y,-lightAxis.x)*facet.y;
              vec3 shine=cityLight(street.xz+toLamp);
              float textureBreak=clamp(.6+sparkle*.51+.38*facet.x,.09,1.05);
              float polished=pow(streetGrazing,5.)*textureBreak;
              outgoingLight+=shine*shine*shine*polished*.119;
            `:''}
          `:''}
        `:`
          float deckHeight=street.y;
          ${key==='metal'&&!map.userData.lightArea?`
            float bridge=1.-smoothstep(-1429.,-1350.,street.z);
            deckHeight=max(0.,street.y-27.*bridge);
          `:''}
          float level=1.-smoothstep(3.,16.,deckHeight);
          float notLamp=1.-smoothstep(.18,.73,max(outgoingLight.r,max(outgoingLight.g,outgoingLight.b)));
          ${elevated?"level=max(level,.69*smoothstep(3.,7.,street.y));":''}
          ${stone?reliefLight:scans&&['props','metal','relief'].includes(key)?masonry:''}
          vec3 pool=vec3(.24,.32,.49)+lit*1.28;
          ${key==='city'?`
            #ifdef COUNTY_INTERIORS
              // Self-lit rooms already include glass reflections and the
              // local light plan. Ambient road light belongs on the wall.
              notLamp*=1.-cityGlass;
            #endif
            float lamps=smoothstep(.12,.78,max(outgoingLight.r,max(outgoingLight.b,outgoingLight.g)));
            outgoingLight*=mix(vec3(.74,.85,1.),vec3(1.79,1.64,1.57),lamps);
          `:''}
          ${key==='metal'&&!map.userData.lightArea?`
            float enclosed=step(789.,street.x)*step(street.x,1026.)*step(abs(street.z),12.);
            float stripe=pow(max(0.,cos((street.x-790.)*.53474)),12.);
            float lamp=.25+smoothstep(1.,8.,street.y);
            outgoingLight*=mix(vec3(.34,.39,.49),vec3(.62,.53,.43)*(.76+.38*stripe+.7*lamp),enclosed);
            outgoingLight+=enclosed*vec3(.038,.022,.012)*stripe*lamp;
          `:''}
          ${car?`
            vec3 V=normalize(localSurface);
            vec3 raw=vehicleFinish.xyz;
            vec3 face=cross(dFdx(localSurface),dFdy(localSurface));
            vec3 N=normalize(dot(raw,raw)<.01?face:raw);
            N=dot(N,V)<0.?-N:N;
            vec3 ray=reflect(-V,N);
            float enamel=step(.5,vehicleFinish.w);
            float window=1.-step(.4,abs(vehicleFinish.w-2.));
            // The interior rides on the near wheel instance (65 m).
            // Reveal it well inside that range under the reflective pane.
            if(window>.5&&dot(localSurface,localSurface)<36.*36.){
              float veil=smoothstep(16.,36.,length(localSurface));
              float grain=fract(52.9829189*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715))));
              if(grain>=veil)discard;
            }
            float shine=pow(clamp(1.-dot(V,N),0.,1.),3.);
            float ao=.24+.76*smoothstep(.045,.87,street.y);
            float up=N.y*.5+.5;
            vec3 gloss=textureLod(parkReflections,ray,2.4-1.3*enamel-.58*window).rgb;
            vec3 keyLight=vec3(.15,.21,.30)*(.71+.73*up)+lit*(.32+.84*up);
            float strip=pow(max(0.,1.-abs(ray.y-.18)),19.);
            float lamp=pow(max(0.,dot(ray,vec3(.23,.934,-.271))),84.);
            vec3 skyline=vec3(.11,.18,.32)*smoothstep(-.38,.84,ray.y);
            vec3 gleam=gloss*2.1+skyline+strip*(.087+.29*lit)+lamp*lit;
            vec3 coat=gleam*(.017+.054*enamel+.119*window+(.076+.43*enamel)*shine);
            outgoingLight=ao*(outgoingLight*keyLight+coat);
          `:key==='cargo'?`
            vec3 normal=normalize(cross(dFdx(localSurface),dFdy(localSurface)));
            vec3 V=normalize(localSurface);
            float side=.5+.5*dot(normal,vec3(.57,.75,.33));
            float ao=.52+.48*smoothstep(.01,1.24,street.y);
            float sheen=pow(max(0.,1.-abs(dot(V,normal))),3.);
            float fade=1.-smoothstep(7.,22.,street.y);
            vec3 keyLight=vec3(.22,.3,.44)*(.61+.75*side)+lit*(.48+.49*side)*fade;
            outgoingLight=ao*(outgoingLight*keyLight+sheen*.033*keyLight);
          `:stone?'':'outgoingLight*=mix(vec3(.85,.9,1.),pool,level*notLamp);'}
        `}
        ${cover?'outgoingLight*=1.-ceiling.x*vec3(.27,.29,.37);':''}
        #include <opaque_fragment>
      `)
      base.call(mat,shader,renderer)
    }
  }
  return {
    lighting:mapLighting(meshes,surfaces.map(key=>meshes[key])),
    dispose(){for(const item of Object.values(detail))item.value.dispose()}
  }
}

// Use Monaco's rolling street probe on reflective bodywork. Leave wheel,
// cabin and instrument shaders alone. Restore the original paint before
// the same model is used again in the showroom.
export function nightPaint(scene,meshes,plan){
  const camera=cityCamera(scene)
  const probe=streetProbe(scene,meshes,[])
  if(meshes.panes)meshes.panes.material.userData.streetGlass.value=probe.texture
  const active=new Map()
  let owner,echo
  function park(){
    echo?.dispose()
    echo=null
    for(const [mat,{compile,key}] of active){
      mat.dispose()
      mat.onBeforeCompile=compile
      mat.customProgramCacheKey=key
      mat.needsUpdate=true
    }
    active.clear()
    owner=null
    probe.invalidate()
  }
  function include(mesh){
    const m=mesh.material
    if(!mesh.isMesh||!m.isMeshStandardMaterial||active.has(m)||!mesh.name.startsWith('Body_'))return
    if(m.transparent||m.name==='Tail'||m.name==='Brake')return
    const compile=m.onBeforeCompile,key=m.customProgramCacheKey
    // Three's default key reads onBeforeCompile. Capture it before
    // wrapping, or the engine can reuse the headlamp program (or vice
    // versa) depending on which emissive mesh the camera draws first.
    const base=key.call(m)
    active.set(m,{compile,key})
    m.customProgramCacheKey=()=>base+'-night-body'+(plan.userData.cover?'-covered':'')+(plan.userData.elevated?'-deck':'')
    m.onBeforeCompile=(shader,renderer)=>{
      compile.call(m,shader,renderer)
      shader.uniforms.streetCube={value:probe.texture}
      shader.uniforms.streetAtlas={value:plan}
      shader.uniforms.lightArea={value:area(plan)}
      if(plan.userData.elevated)shader.uniforms.streetUpper={value:plan.userData.elevated}
      if(renderer.toneMapping===T.ACESFilmicToneMapping)return
      const varying='varying vec3 streetBody;\n'
      shader.vertexShader=varying+shader.vertexShader.replace('#include <project_vertex>',`
        #include <project_vertex>
        streetBody=(modelMatrix*vec4(transformed,1.)).xyz;
      `)
      shader.fragmentShader=varying+'uniform samplerCube streetCube;uniform sampler2D streetAtlas,streetUpper;uniform vec4 lightArea;\n'+overheadLight(shader,plan.userData.cover)+shader.fragmentShader
        .replace('#include <opaque_fragment>',`
          vec3 normalWorld=inverseTransformDirection(normal,viewMatrix);
          vec3 sight=normalize(cameraPosition-streetBody);
          float facing=1.-clamp(dot(normalWorld,sight),0.,1.);
          vec3 ray=reflect(-sight,normalWorld);
          vec3 night=textureLod(streetCube,ray,1.05+roughnessFactor*2.24).rgb;
          vec2 mapPos=(streetBody.xz+lightArea.xy)*lightArea.zw+vec2(0.,1.);
          vec3 overhead=texture2D(streetAtlas,mapPos+ray.xz*.0022).rgb;
          ${plan.userData.elevated?`
            vec3 deck=texture2D(streetUpper,mapPos+ray.xz*.0022).rgb;
            overhead=mix(overhead,deck,smoothstep(2.,6.,streetBody.y));
          `:''}
          ${plan.userData.cover?`
            vec2 ceiling=shelterAt(streetBody);
            overhead+=ceiling.y*vec3(.31,.48,.71);
            outgoingLight*=1.-.23*ceiling.x;
            night*=1.-.2*ceiling.x;
          `:''}
          float polish=1.-.64*roughnessFactor;
          outgoingLight*=vec3(.61,.67,.79)+.48*overhead;
          outgoingLight+=night*(.16+.92*pow(facing,3.))*polish;
          outgoingLight+=overhead*(.014+.22*pow(max(0.,ray.y),4.))*polish;
          #include <opaque_fragment>
        `)
    }
    m.needsUpdate=true
  }
  return {
    update(dt,position,graphics,station,wet,sound,speed,renderer,view){
      if(view!==owner){
        park()
        owner=view
        view.root.traverse(include)
      }
      const pos=view.root.position
      const covered=!plan.userData.lightArea&&inEastTunnel(pos.x,pos.z)
      if(covered&&sound?.driving&&sound.driveMix)echo??=createTunnelEcho(sound)
      echo?.update(covered)
      probe.update(renderer,pos,wet,graphics==='max')
    },
    attach:probe.attach,park,camera,
    dispose(){park();probe.dispose();camera.dispose()}
  }
}

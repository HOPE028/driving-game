import {puddleVehicle,bankReflection,bankUniforms} from './gotham-reflections.js'
import {waterLight,rainRings} from './wave-light.js'
import {gothamAir} from './atmospheric-light.js'
import {moonDirection} from './effects.js'
import * as T from 'three'
import {overheadLight} from './gotham-underpass.js'
import {lampShader} from './gotham-lamplight.js'
import {Batch} from './scenery.js'
import {mapLighting} from './night-lighting.js'
import {headlampPosition,tailLampPosition,reverseLampPosition} from './headlights.js'
import {cityCamera} from './monaco-post.js'
import {copySceneLights,streetProbe,coat,glazing,wetFinish} from './monaco-reflections.js'
import {createTunnelEcho} from './monaco-audio.js'
import {trafficFilm,trafficCoordinates,asphaltFilm,markingFilm} from './gotham-asphalt.js'
import {pavingLight,reliefLight,concreteWear} from './gotham-finish.js'
import {inEastTunnel} from './gotham-expressway.js'
import {patrolLight,searchlight} from './gotham-searchlight.js'
import {streetCoat} from './gotham-motor-finish.js'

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

// Both finishes sample the quayside lamps along the reflected view.
// On Max the channel and harbour also reflect their actual skylines.
export function river(lights,clock,rough,level){
  const mirror=level!=null?bankUniforms(clock,rough,level):null
  const batch=new Batch('Gotham · harbour',null,{
    onBeforeCompile(shader){
      Object.assign(shader.uniforms,mirror??{clock,rough})
      shader.uniforms.riverMoon={value:moonDirection}
      shader.uniforms.lightPlan={value:lights}
      const world='varying vec3 sea;\n'
      shader.vertexShader=world+shader.vertexShader.replace('#include <begin_vertex>',
        '#include <begin_vertex>\nsea=position;')
      shader.fragmentShader=world+waterLight+rainRings+gothamAir+bankReflection+`
        uniform float clock,rough;
        uniform vec3 riverMoon;
        #ifdef BANK_MIRROR
          uniform float tide;
        #endif
        uniform sampler2D lightPlan;
        vec3 bank(vec2 p,float level){
          vec2 uv=(p+vec2(2330.,1840.))*vec2(1./5120.,-1./4096.)+vec2(0.,1.);
          return textureLod(lightPlan,clamp(uv,.005,.995),level).rgb;
        }
      `+shader.fragmentShader.replace('#include <opaque_fragment>',`
        vec3 ray=sea-cameraPosition;
        float dist=length(ray);
        ray/=max(.001,dist);
        vec2 p=sea.xz;
        float footprint=length(fwidth(p));
        vec2 wind=windSlope(p,clock,rough,footprint);
        if(rough>.5)wind+=rainSlope(p,clock,footprint);
        vec3 n=normalize(vec3(wind.x,1.,wind.y));
        vec3 reflected=reflect(ray,n);
        float f=filmFresnel(dot(n,-ray),.0204);
        float h=max(.04,reflected.y);
        vec2 span=reflected.xz*clamp(7./h,7.,143.);
        p+=wind*27.;
        vec3 shore=bank(p+span,2.)+.54*bank(p+.6*span,3.)+.32*bank(p+span*1.4,4.);
        #ifdef USE_FOG
          vec3 sky=cityAir(reflected,fogColor);
        #else
          vec3 sky=cityAir(reflected,vec3(.022,.041,.095));
        #endif
        #ifdef BANK_MIRROR
          vec2 heading=normalize(reflected.xz+vec2(.0001));
          float offshore=smoothstep(.48,3.2,footprint);
          // The channel slopes down to the harbour at either mouth.
          float weight=1.-smoothstep(.25,3.7,abs(sea.y-tide));
          sky=reflectedBank(sky,sea,n,heading,dist,rough,offshore,0.,0.,weight);
        #endif
        vec3 deep=vec3(.003,.016,.026);
        outgoingLight=mix(deep,sky,.17+.81*f)+shore*(.092+.27*f);
        outgoingLight+=vec3(.18,.31,.49)*seaGloss(n,-ray,riverMoon,rough,footprint);
        #include <opaque_fragment>
      `).replace('#include <fog_fragment>',`
        #if defined(USE_FOG) && defined(FOG_EXP2)
          // The far edge of the river meets the same illuminated air as
          // the low sky. Use the actual path even at the side of the car.
          float path=fogDensity*dist;
          gl_FragColor.rgb=mix(cityAir(ray,fogColor),gl_FragColor.rgb,exp(-path*path));
        #else
          #include <fog_fragment>
        #endif
      `)
    }
  })
  if(mirror){
    batch.mat.defines={BANK_MIRROR:1,BANK_TAPS:1}
    batch.bank=mirror
  }
  return batch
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

// Project a rough reflection onto the streetlamp height. Use the lamp
// plan above this deck, so a bridge never picks up lights from below it.
const lampReflection=`
  {
    vec3 aggregate=normalize(mix(up,asphaltNormal,.44));
    vec3 bounce=reflect(-eye,aggregate);
    float reach=7.4/max(.215,bounce.y);
    vec2 arc=bounce.xz*reach;
    vec3 source=cityLight(street.xz+arc);
    vec3 toward=normalize(vec3(arc.x,7.4,arc.y));
    float gloss=directGloss(aggregate,eye,toward,asphaltRoughness,.042);
    float glossWeight=clamp(.62+.44*polish-.23*wearBed.b,.33,1.);
    float spec=.059*(1.-exp(-gloss*5.2))*glossWeight;
    outgoingLight+=source*source*spec*(rain?.58:1.);
  }
  #include <opaque_fragment>
`
const masonry=`
  vec3 normalStone=abs(normalize(cross(dFdx(localSurface),dFdy(localSurface))));
  vec2 uvStone=normalStone.y>.72?street.xz:
    vec2(normalStone.z>normalStone.x?street.x:street.z,street.y);
  vec3 stone=texture2D(concreteMap,uvStone*.224).rgb;
  float porous=clamp(dot(stone,vec3(.94,2.12,.71)),.38,1.67);
  float joint=abs(fract(uvStone.x/5.)-.5)*5.;
  float edge=max(fwidth(uvStone.x),.008);
  float seam=1.-smoothstep(.014,.014+edge,joint);
  outgoingLight*=mix(1.,(.73*porous+.27)*(1.-.43*seam),notLamp);
`

// Both lenses point back along the chassis, including on grades.
// Fade the pair at grazing angles and bound the spill to a few metres.
const rearLamps=`
  uniform vec4 tailLamp,reverseLamp;
  float rearPool(vec3 body,vec4 lamp){
    vec2 side=body.x+vec2(-lamp.x,lamp.x);
    vec2 offset=body.yz-lamp.yz;
    vec2 dist2=side*side+dot(offset,offset);
    vec2 fade=max(vec2(0.),1.-dist2/30.25);
    float facing=smoothstep(.01,.92,-offset.y);
    return lamp.w*facing*dot(fade,fade/(.52+dist2));
  }
`
const rearSpill=`
  vec3 body=(worldToCar*vec4(street,1.)).xyz;
  if(body.z< -1.8&&body.z> -8.5&&abs(body.x)<6.5){
    vec3 spill=vec3(1.,.016,.004)*rearPool(body,tailLamp);
    if(reverseLamp.w>0.)spill+=vec3(.83,.92,1.)*rearPool(body,reverseLamp);
    outgoingLight+=spill*(.024+daylightColor/(1.+2.*daylightColor));
  }
`

// Light the actual road, including stripes and kerbs. The first part
// of the jet is much hotter, and the tip moves with thrust and drift.
const jetLamps=`
  uniform vec4 jetOrigin;
  uniform vec3 jetAxis;
  float jetFalloff(vec3 p){
    float d2=.19+dot(p,p);
    return max(0.,p.y)*inversesqrt(d2)/d2;
  }
`
const jetSpill=`
  if(jetOrigin.w>0.){
    vec3 p=jetOrigin.xyz-body;
    float range=dot(p,p);
    if(range<25.){
      float flux=.63*jetFalloff(p+.19*jetAxis)+.37*jetFalloff(p+.59*jetAxis);
      float fade=(1.-smoothstep(6.,25.,range))*smoothstep(-.84,.12,p.z);
      vec3 albedo=daylightColor/(.1+daylightColor);
      outgoingLight+=vec3(.025,.132,.39)*albedo*flux*jetOrigin.w*fade;
    }
  }
`

// Project the hot length of the plume onto the reflected viewing ray.
// The same film normals and waves that bend signs also break up the jet.
const jetReflection=`
  vec3 jetInWater(vec3 point,vec3 eye,vec3 normal,vec2 ripple,float pool){
    vec3 p=jetOrigin.xyz-(worldToCar*vec4(point,1.)).xyz;
    float range=dot(p,p);
    if(range>64.||p.y<=0.)return vec3(0.);
    vec3 ray=reflect(-eye,normal);
    ray.xz+=ripple*6.;
    ray=normalize(mat3(worldToCar)*ray);
    vec3 across=jetAxis-ray*dot(jetAxis,ray);
    float along=clamp(-dot(p,across)/max(.001,dot(across,across)),0.,1.);
    vec3 delta=p+jetAxis*along;
    float depth=dot(delta,ray);
    vec3 miss=delta-ray*depth;
    float width=.12+(1.-pool)*.17+.038*max(0.,depth);
    float lobe=exp2(-dot(miss,miss)/(width*width));
    float fade=smoothstep(0.,.52,depth)*(1.-smoothstep(16.,64.,range));
    vec3 blue=mix(vec3(.31,.64,1.),vec3(.014,.15,.81),smoothstep(0.,.42,along));
    return blue*lobe*jetOrigin.w*(.11+.61*pool)*fade*(1.-smoothstep(.28,1.,along));
  }
`

// Bake the streetlamp pools between impacts. The standard vehicle lighting pass
// then adds switchable headlights in car space before wet reflections.
const area=texture=>texture.userData.lightArea??new T.Vector4(2330,1840,1/5120,-1/4096)

export function illumination(meshes,map,scans,ultra=false,weather){
  const detail={},puddle=weather?puddleVehicle():null
  const tailLamp={value:new T.Vector4(0,0,0,0)},reverseLamp={value:new T.Vector4(0,0,0,0)}
  const jetOrigin={value:new T.Vector4(0,0,0,0)},jetAxis={value:new T.Vector3()}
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
  if(meshes.foundation)surfaces.push('foundation')
  for(const key of surfaces){
    const mat=meshes[key].material,base=mat.onBeforeCompile
    const county=!!(map.userData.lightArea&&scans?.stucco)
    const stone=county&&['props','relief','metal','hardware','loose','ashlar'].includes(key)
    const concrete=weather&&['metal','ashlar','foundation','walk'].includes(key)
    const tracks=wear&&key==='road'
    const car=key==='coachwork'
    const carGlass=car&&meshes.panes?.material.userData.streetGlass
    const cover=key!=='city'&&map.userData.cover
    const floor=['road','paint','walk','lawn','sand'].includes(key)
    const elevated=map.userData.elevated&&['road','paint','metal','hardware'].includes(key)
    const rear=['road','paint','walk','metal','props','hardware'].includes(key)
    const jet=rear&&floor
    mat.userData.nightEmission='outgoingLight=daylightColor;'+(rear?rearSpill:'')+(jet?jetSpill:'')
    mat.customProgramCacheKey=()=>key+(cover?'-covered':'')+'-gotham-light'+(map.userData.lightArea?'-county':'')+(scans?'-scans':'')+(county?'-depth':'')+(ultra?'-ultra':'')+
      (elevated?'-deck':'')+(carGlass?'-probe':'')
    mat.onBeforeCompile=(shader,renderer)=>{
      const pos='varying vec3 street,localSurface;\n'+(tracks?'varying vec4 wheelPath;\n':'')
      Object.assign(shader.uniforms,detail)
      if(floor||car)Object.assign(shader.uniforms,searchlight(map))
      if(rear)Object.assign(shader.uniforms,{tailLamp,reverseLamp})
      if(jet)Object.assign(shader.uniforms,{jetOrigin,jetAxis})
      shader.uniforms.lightPlan={value:map}
      shader.uniforms.lightArea={value:area(map)}
      if(concrete){
        shader.uniforms.castField=weather.reliefField
        shader.uniforms.castRain=weather.rain
      }
      // Use the glass probe already updated by the driver's paint.
      // These small parked cars never draw into that same cube.
      if(carGlass)shader.uniforms.parkReflections=carGlass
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
      shader.fragmentShader=pos+(rear?rearLamps:'')+(jet?jetLamps:'')+(key==='road'&&weather?jetReflection:'')+
        (floor?'#define GOTHAM_GROUND\n'+gothamAir:'')+lampShader(shader,fault)+`
        uniform sampler2D lightPlan;
        ${floor||car?patrolLight:''}
        ${concrete?'uniform sampler2D castField; uniform bool castRain;':''}
        ${tracks?'uniform sampler2D trafficMap;':''}
        ${car?streetCoat+'varying vec4 vehicleFinish;':''}
        ${elevated?'uniform sampler2D elevatedPlan;':''}
        ${carGlass?'uniform samplerCube parkReflections;':''}
        uniform vec4 lightArea;
        uniform sampler2D asphaltMap,aggregateMap,concreteMap,stuccoMap;
        ${overheadLight(shader,cover)}
        vec3 cityLight(vec2 p){
          vec2 uv=(p+lightArea.xy)*lightArea.zw+vec2(0.,1.);
          ${map.userData.lightArea?`
            // The plan covers 512 m either side of a snapped origin.
            // Lose direct illumination before a clamped edge can paint
            // a whole row of distant buildings with one moving lamp.
            vec2 offset=p-cameraPosition.xz;
            float pool=1.-smoothstep(332.*332.,421.*421.,dot(offset,offset));
          `:'float pool=1.;'}
          ${elevated?`
            float ramp=smoothstep(1.,5.,street.y);
            return pool*mix(texture2D(lightPlan,uv).rgb,texture2D(elevatedPlan,uv).rgb,ramp);
          `:'return pool*texture2D(lightPlan,uv).rgb;'}
        }
      `+shader.fragmentShader.replace('#include <opaque_fragment>',`
        vec3 lit=cityLight(street.xz);
        ${cover?`
          vec2 ceiling=shelterAt(street);
          lit+=ceiling.y*vec3(.28,.41,.56);
        `:''}
        ${fault?'if(street.y<.5)lit*=voltage(street.xz,false);':''}
        ${floor||car?'lit+=searchLight(street);':''}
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
          ${concrete&&!stone?`
            // The lightweight bridge has no material scan. Keep direct
            // light on its upper edge and the road side in soft shadow.
            vec3 side=normalize(cross(dFdx(localSurface),dFdy(localSurface)));
            float daylight=.5+.5*dot(side,vec3(-.51,.78,.36));
            outgoingLight*=vec3(.21,.27,.4)*(.76+.83*daylight)+lit*(.24+.46*daylight);
          `:''}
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
            float enamel=1.-step(.4,abs(vehicleFinish.w-1.));
            float window=1.-step(.4,abs(vehicleFinish.w-2.));
            float metal=step(2.5,vehicleFinish.w);
            ${carGlass?`
              // Only reveal the cabin inside the shorter Max range.
              // Performance keeps continuous opaque, tinted windows.
              if(window>.5&&dot(localSurface,localSurface)<36.*36.){
                float veil=smoothstep(16.,36.,length(localSurface));
                float grain=fract(52.9829189*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715))));
                if(grain>=veil)discard;
              }
            `:''}
            float ao=.24+.76*smoothstep(.045,.87,street.y);
            float up=N.y*.5+.5;
            ${carGlass?`
              vec3 gloss=textureLod(parkReflections,ray,2.7-1.7*enamel-2.27*window-1.55*metal).rgb;
            `:`
              // Trace the reflection to the existing streetlamp map.
              vec2 poolPos=street.xz+ray.xz*min(20.,7.4/max(.14,ray.y));
              vec3 lamps=cityLight(poolPos);
              float lightLine=1.-smoothstep(.28,.70,abs(ray.y-.11));
              vec3 gloss=lamps*lamps*(.12+.31*lightLine);
              gloss+=vec3(.005,.016,.032)*lightLine;
            `}
            vec3 keyLight=vec3(.15,.21,.30)*(.71+.73*up)+lit*(.32+.84*up);
            vec3 coat=streetCoat(outgoingLight,gloss*2.05,lit,ray,dot(V,N),enamel,window,metal);
            ${carGlass?'':`
              if(window>.5){
                outgoingLight*=.45;
                coat=coat*vec3(.81,.82,.88)+.01*lit;
              }
            `}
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
          `:stone||concrete?'':'outgoingLight*=mix(vec3(.85,.9,1.),pool,level*notLamp);'}
        `}
        ${concrete?(floor?'float notLamp=1.;':'')+concreteWear:''}
        ${cover?'outgoingLight*=1.-ceiling.x*vec3(.27,.29,.37);':''}
        #include <opaque_fragment>
      `)
      base.call(mat,shader,renderer)
      if(key==='road'&&weather){
        puddle.bind(shader)
        shader.fragmentShader=shader.fragmentShader.replace('#include <opaque_fragment>',lampReflection)
      }
    }
  }
  const lighting=mapLighting(meshes,surfaces.map(key=>meshes[key]))
  // Share the fitted lamp locations with the wet-road projection.
  const rig={puddle,head:new T.Vector4(),tail:tailLamp.value,reverse:reverseLamp.value,frame:null}
  let vehicle
  lighting.rear=(car,enabled,chassis,body,exhaust)=>{
    jetOrigin.value.w=0
    if(car.rocketBurn)exhaust?.projectJet(jetOrigin.value,jetAxis.value)
    rig.body=body
    rig.frame=chassis.matrixWorld
    if(car.spec!==vehicle){
      vehicle=car.spec
      rig.head.set(...headlampPosition(vehicle),0)
      tailLamp.value.set(...tailLampPosition(vehicle),0)
      reverseLamp.value.set(...reverseLampPosition(vehicle),0)
    }
    rig.head.w=enabled?.95:0
    tailLamp.value.w=car.braking?2.05:enabled?.215:0
    const reversing=car.reversing??car.gear<0
    // The central reverse light contributes once to the symmetric pair.
    reverseLamp.value.w=reversing?(reverseLamp.value.x===0?.9:1.8):0
    return rig
  }
  return {
    lighting,
    dispose(){
      puddle?.dispose()
      for(const item of Object.values(detail))item.value.dispose()
    }
  }
}

// A first look at a pavement, a traffic light or a tree can otherwise
// link a shader and upload its textures in the middle of a drive.
function warmMaterials(renderer,scene,camera,target,{root,meshes,trees,reflected,blocks}){
  const samples=new T.Group(),layers=new T.Scene(),seen=new Set()
  function include(mesh){
    // Borrow one drawable per material without changing its parent.
    if(!mesh.isMesh||seen.has(mesh.material))return
    seen.add(mesh.material)
    samples.children.push(mesh)
  }
  // The original map already draws its skyline and pavement base on
  // launch. Prepare the street details hidden beyond the first bend.
  // The delineators also cover the elevated train's vertex colours.
  const batches=blocks?Object.values(meshes):
    ['walk','relief','signals','trees','pylons','panes'].map(key=>meshes[key]).filter(Boolean)
  if(blocks){
    // The county also has empty holders for future blocks and separate
    // materials for street detail that fades in on approach.
    root.traverse(include)
    blocks.prepareLayers(meshes,mesh=>{
      include(mesh)
      layers.add(mesh)
    })
  }else{
    // The detailed canopy uses one shader across all tree species.
    for(const mesh of batches)include(mesh)
    const canopy=root.children.find(m=>m.isInstancedMesh&&m.geometry.attributes.botany)
    if(canopy)include(canopy)
  }
  renderer.compile(samples,camera,scene)
  for(const program of renderer.info.programs)program.getUniforms()
  trees.prepare?.(renderer)
  const maps=new Set()
  for(const mat of seen)if(mat.map)maps.add(mat.map)
  for(const map of maps)if(map.image&&!map.isRenderTargetTexture)renderer.initTexture(map)

  // Some drivers defer the native pipeline until a draw against the
  // actual target. A triangle with zero area writes no pixels.
  const triangle=new T.BufferGeometry()
  for(const [key,size] of [['position',3],['color',3],['uv',2]]){
    triangle.setAttribute(key,new T.BufferAttribute(new Float32Array(3*size),size))
  }
  triangle.setIndex([0,1,2])
  layers.fog=scene.fog
  for(const mesh of layers.children)mesh.geometry=triangle
  for(const mesh of batches){
    if(mesh!==meshes.coachwork)layers.add(new T.Mesh(triangle,mesh.material))
  }
  // Trees and parked cars have their own attributes. Collapse a single
  // instance without touching the live instance counts or transforms.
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
  copySceneLights(scene,layers,reflected)
  // The rear view, wet road and paint probe use linear RGBA8. They
  // can see a new block before the driver faces it.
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

// Install before scenery culling. The rear mirror may render first, so
// wait for the main colour target when preparing the driving shaders.
export function prepareGothamView(scene,city,mirrors){
  const before=scene.onBeforeRender
  let pending=true
  function prepare(renderer,active,camera,target){
    if(pending&&(!target||target.isCityView)){
      pending=false
      warmMaterials(renderer,scene,camera,target,city)
    }
    before.call(this,renderer,active,camera,target)
    for(const mirror of mirrors)mirror.reflect(renderer,camera)
  }
  scene.onBeforeRender=prepare
  return ()=>{
    if(scene.onBeforeRender===prepare)scene.onBeforeRender=before
  }
}

// Performance keeps the rear camera reflection on the paint. Pick up
// the colours of the nearby lamps without rendering a six-sided probe.
const finishes={
  lamps:`
    vec3 sky=mix(vec3(.003,.005,.009),vec3(.014,.026,.053),smoothstep(-.17,.47,ray.y));
    float band=1.-smoothstep(0.,.42,abs(ray.y-.06));
    vec3 street=sky+lamp*lamp*(.014+.15*band*band);
    vec3 f0=mix(vec3(.04),diffuseColor.rgb,metalnessFactor);
    outgoingLight+=street*F_Schlick(f0,1.,1.-rim)*sheenStrength*(bodyRain?1.32:1.);
  `,
  paint:coat+wetFinish,
  glass:glazing+wetFinish,
  alloy:`
    vec3 f0=mix(vec3(.04),diffuseColor.rgb,metalnessFactor);
    outgoingLight+=roadColour*F_Schlick(f0,1.,1.-rim)*sheenStrength;
  `,
  trim:`
    outgoingLight+=roadColour*(.12+.88*pow(rim,4.))*sheenStrength;
  `
}

// On Max, share the moving street probe between clear coat, glass and alloys.
// Cabin, tyres, instrument screens and brake lights keep their own shaders.
export function nightPaint(scene,meshes,plan,max=true){
  const camera=max?cityCamera(scene,true):null
  const probe=max?streetProbe(scene,meshes,[],true):null
  const bodyRain={value:false}
  if(probe&&meshes.panes)meshes.panes.material.userData.streetGlass.value=probe.texture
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
    probe?.invalidate()
  }
  function include(mesh){
    const m=mesh.material
    if(!mesh.isMesh||!m.isMeshStandardMaterial||active.has(m))return
    const alloy=mesh.name.startsWith('Wheel')&&m.metalness>.32&&!m.transparent
    if(!alloy&&!mesh.name.startsWith('Body_'))return
    const glass=/Glass|LampCover|Visor|Mirror/.test(m.name)
    if((m.transparent&&!glass)||m.name==='Tail'||m.name==='Brake')return
    const finish=!max?'lamps':alloy?'alloy':glass?'glass':m.name==='Paint'||m.name==='Helmet'?'paint':'trim'
    const compile=m.onBeforeCompile,key=m.customProgramCacheKey
    // Three's default key reads onBeforeCompile. Capture it before
    // wrapping, or the engine can reuse the headlamp program (or vice
    // versa) depending on which emissive mesh the camera draws first.
    const base=key.call(m)
    active.set(m,{compile,key})
    m.customProgramCacheKey=()=>base+'-night-body-'+finish+(plan.userData.cover?'-covered':'')+(plan.userData.elevated?'-deck':'')
    m.onBeforeCompile=(shader,renderer)=>{
      compile.call(m,shader,renderer)
      if(probe)shader.uniforms.localProbe={value:probe.texture}
      shader.uniforms.bodyRain=bodyRain
      shader.uniforms.streetAtlas={value:plan}
      Object.assign(shader.uniforms,searchlight(plan))
      shader.uniforms.lightArea={value:area(plan)}
      if(plan.userData.elevated)shader.uniforms.streetUpper={value:plan.userData.elevated}
      if(renderer.toneMapping===T.ACESFilmicToneMapping)return
      const varying='varying vec3 streetBody,localBody;\n'
      shader.vertexShader=varying+shader.vertexShader.replace('#include <project_vertex>',`
        #include <project_vertex>
        streetBody=(modelMatrix*vec4(transformed,1.)).xyz;
        localBody=position;
      `)
      shader.fragmentShader=(max?'#define STREET_CAPTURE\n':'')+varying+`
        ${max?'uniform samplerCube localProbe;':''}
        uniform bool bodyRain;
        uniform sampler2D streetAtlas,streetUpper;
        ${patrolLight}
        uniform vec4 lightArea;
      `+overheadLight(shader,plan.userData.cover)+shader.fragmentShader
        .replace('#include <aomap_fragment>',`
          #include <aomap_fragment>
          // Reserve the sharp part of the reflection for the moving
          // street. Rough trim still needs the broader sky fill.
          reflectedLight.indirectDiffuse*=.80;
          reflectedLight.indirectSpecular*=.47+.23*roughnessFactor;
          #ifdef USE_CLEARCOAT
            clearcoatSpecularIndirect*=${max?'.45':'.64'};
          #endif
        `)
        .replace('#include <opaque_fragment>',`
          {
          vec3 worldNormal=inverseTransformDirection(normal,viewMatrix);
          vec3 viewRay=normalize(cameraPosition-streetBody);
          float rim=1.-clamp(abs(dot(worldNormal,viewRay)),0.,1.);
          vec3 reflectedStreet=reflect(-viewRay,worldNormal);
          vec3 ray=reflectedStreet;
          ${max?'vec3 roadColour=textureLod(localProbe,ray,.53+roughnessFactor*4.1).rgb;':''}
          // Diffuse light stays under the fixture as the eye turns.
          // Project only the highlight to lamp height, in world metres
          // before the atlas flips Z and scales the two axes separately.
          vec2 mapPos=(streetBody.xz+lightArea.xy)*lightArea.zw+vec2(0.,1.);
          vec2 lampPos=mapPos+ray.xz*min(20.,7.4/max(.14,ray.y))*lightArea.zw;
          vec3 overhead=texture2D(streetAtlas,mapPos).rgb;
          vec3 lamp=texture2D(streetAtlas,lampPos).rgb;
          ${plan.userData.elevated?`
            float deck=smoothstep(2.,6.,streetBody.y);
            overhead=mix(overhead,texture2D(streetUpper,mapPos).rgb,deck);
            lamp=mix(lamp,texture2D(streetUpper,lampPos).rgb,deck);
          `:''}
          ${plan.userData.cover?`
            vec2 ceiling=shelterAt(streetBody);
            overhead+=ceiling.y*vec3(.31,.48,.71);
            lamp+=ceiling.y*vec3(.31,.48,.71);
            outgoingLight*=1.-.23*ceiling.x;
            ${max?'roadColour*=1.-.2*ceiling.x;':''}
          `:''}
          overhead+=searchLight(streetBody);
          float sheenStrength=1.-.64*roughnessFactor;
          float top=smoothstep(-.26,.75,worldNormal.y);
          outgoingLight*=vec3(.59,.65,.76)*(.82+.18*top)+(.34+.52*top)*overhead;
          ${finishes[finish]}
          float gloss=1.-smoothstep(.08,.83,roughnessFactor);
          float highlight=smoothstep(.24,.94,ray.y)*gloss*(.04+.12*gloss);
          outgoingLight+=(overhead*.009+lamp*lamp*highlight)*sheenStrength;
          }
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
      bodyRain.value=!!wet
      if(!probe)return
      const pos=view.root.position
      const covered=!plan.userData.lightArea&&inEastTunnel(pos.x,pos.z)
      if(covered&&sound?.driving&&sound.driveMix)echo??=createTunnelEcho(sound)
      echo?.update(covered)
      probe.update(renderer,pos,wet,graphics==='max')
    },
    attach:probe?.attach,park,camera,
    streetLight:{map:plan,area:area(plan),probe:probe?.texture,wet:bodyRain},
    dispose(){park();probe?.dispose();camera?.dispose()}
  }
}

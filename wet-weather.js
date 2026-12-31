import * as THREE from 'three';
import { erosionMap, weatherTerrain } from './erosion.js'
import { microfacet } from './surface-light.js'
import { randomSequence } from './scenery.js';
import { cullScenery } from './scenery-culling.js';

// Low spatial frequencies control how much water pools. Shorter waves
// perturb the reflection. Reuse the same tile everywhere in world space.
function surfaceNoise() {
  const N=256, random=randomSequence(892);
  const rgba=new Uint8Array(N*N*4);
  for (let i=0;i<N*N;i++) {
    rgba[i*4+1]=random()*256;
    rgba[i*4+2]=random()*256;
    rgba[i*4+3]=255;
  }
  for (const [n,gain] of [[4,127],[16,74],[64,54]]) {
    const source=Float32Array.from({length:n*n},random);
    for(let y=0; y<N; y++) {
      const y0=Math.floor(y*n/N), y1=(y0+1)%n, dy=y*n/N-y0;
      for(let x=0; x<N; x++) {
        const x0=Math.floor(x*n/N), x1=(x0+1)%n, dx=x*n/N-x0;
        const a=source[y0*n+x0]*(1-dx)+source[y0*n+x1]*dx;
        const b=source[y1*n+x0]*(1-dx)+source[y1*n+x1]*dx;
        rgba[(y*N+x)*4]+=gain*(a*(1-dy)+b*dy);
      }
    }
  }
  const t=new THREE.DataTexture(rgba,N,N);
  t.generateMipmaps=true;
  t.minFilter=THREE.LinearMipmapLinearFilter;
  t.magFilter=THREE.LinearFilter;
  t.wrapS=t.wrapT=THREE.RepeatWrapping;
  t.needsUpdate=true;
  return t;
}

function shaderFor(uniforms) {
  return shader => {
    Object.assign(shader.uniforms,uniforms);
    const varying = 'varying vec3 roadPosition;\n';
    shader.vertexShader = varying + shader.vertexShader.replace('#include <begin_vertex>',
      '#include <begin_vertex>\nroadPosition = position;');
    shader.fragmentShader = varying + microfacet + `
      uniform bool rain;
      uniform float rippleTime;
      uniform mat4 mirrorProjection;
      uniform vec4 mirrorPlane;
      uniform sampler2D water,reliefField;
      uniform sampler2D reflection;
      uniform vec4 lampHits,whiteHits,lampStreak;
      uniform vec3 centralLamp;
      float reflectedLamp(vec2 distanceToLight, vec2 jitter, float pool) {
        vec2 axis = lampStreak.xy;
        float along = dot(distanceToLight,axis);
        float across = dot(distanceToLight,vec2(-axis.y,axis.x));
        across += jitter.x*(.16-.11*pool);
        along += jitter.y*.34;
        #ifdef GOTHAM_PUDDLE
          // Wet highlights stretch toward the eye at grazing angles.
          float slope=abs(dot(normalize(cameraPosition-roadPosition),roadTangent.xyz));
          along*=mix(.51,1.14,smoothstep(.05,.52,slope));
          across*=1.36+.25*pool;
        #endif
        float spread = 5.2+1.7*pool;
        float core = exp2(-across*across*spread*spread-along*along*4.3);
        float spill = exp2(-across*across*13.0-along*along*.97);
        return core*.63+spill*.37;
      }
    ` + shader.fragmentShader.replace('#include <opaque_fragment>', `
      // road lighting
      vec3 eye = normalize(cameraPosition-roadPosition);
      vec3 up = normalize(cross(dFdx(roadPosition),dFdy(roadPosition)));
      // Large depressions trap rain. Sample chips separately at their
      // actual size so distant aggregate roughens the lobe without sparkle.
      vec2 groundUV = roadPosition.xz;
      vec4 wearBed = texture2D(reliefField,groundUV*.049);
      vec4 chips = texture2D(reliefField,groundUV*.83);
      float pores = .54*chips.a + .46*wearBed.a;
      float polish = smoothstep(.31,.78,pores - .14*wearBed.b);
      float asphaltRoughness = mix(.84,.47,polish);
      vec2 roadSlope = (chips.rg-.5)*.42 + (wearBed.rg-.5)*.072;
      vec3 asphaltNormal = normalize(up + vec3(roadSlope.x,0.,roadSlope.y));
      float grazing = clamp(1.0-abs(dot(eye,asphaltNormal)),0.0,1.0);
      outgoingLight *= .89 + .29*pores - .13*wearBed.b;
      if(rain) {
        vec2 uv = roadPosition.xz*.0625;
        vec3 waterSample = texture2D(water,uv).rgb;
        vec2 drops = texture2D(water,uv*4.2+vec2(.031,-.017)*rippleTime).gb;
        float depth = waterSample.r+.14*(.5-wearBed.a)+.095*(wearBed.b-.22);
        float pool = smoothstep(.48,.715,depth+.033*(waterSample.g-.5));
        float film = mix(asphaltRoughness*.77,.108,pool);
        vec3 filmNormal = normalize(mix(asphaltNormal,up,pool*.94));
        #ifdef RAIN_ROOF
          // Water tracked in on tyres still reflects lamps under a deck.
          // Only fresh impacts and the short wind-driven ripples stop.
          float exposure=rainExposure(roadPosition);
          drops=mix(vec2(.5),drops,exposure);
        #endif
        vec4 clip = mirrorProjection * vec4(roadPosition,1.0);
        vec2 reflectedUV = clip.xy/clip.w*.5+.5;
        vec2 offset = (waterSample.gb-.5)*.022+(drops-.5)*.018;
        offset += (viewMatrix * vec4(filmNormal-up,0.)).xy*.075;
        vec2 ripple=offset*(1.-pool*.8);
        #ifdef DETAILED_PUDDLES
          // Keep impacts fixed on the ground and fade each ring before
          // it can shimmer. The covered section stays wet without drops.
          #ifdef MONACO_GALLERY
            float station=streetUV.y*(3337./222.);
          #elif defined(NIGHT_CITY)
            float station=roadPosition.x>790.&&roadPosition.x<1025.&&abs(roadPosition.z)<13.?1600.:0.;
          #elif defined(HINOKI_TUNNEL)
            float station=abs(roadPosition.x+844.)<8.&&roadPosition.z> -211.&&roadPosition.z< -72.?1600.:0.;
          #else
            float station=0.;
          #endif
          #ifdef RAIN_ROOF
            bool impacts=exposure>.01;
          #else
            bool impacts=station<1510.||station>1790.;
          #endif
          vec2 cell=roadPosition.xz*2.86;
          float pixel=length(fwidth(cell));
          float swell=0.;
          if(impacts&&pixel<.23&&pool>.04){
            vec2 seed=textureLod(water,(floor(cell)+.5)/256.,0.).gb;
            vec2 delta=fract(cell)-.29-.42*seed;
            float age=fract(rippleTime*(1.74+seed.x)+seed.y);
            float radius=length(delta);
            float rim=abs(radius-.263*age);
            float crest=1.-smoothstep(.003,.022+pixel*.51,rim);
            swell=crest*pool*(1.-age)*(1.-smoothstep(.029,.23,pixel));
            #ifdef RAIN_ROOF
              swell*=exposure;
            #endif
            ripple+=delta*(.064*swell);
          }
        #endif
        reflectedUV += ripple;
        float lod = .08 + 8.4*film*film;
        vec3 reflected = textureLod(reflection, reflectedUV, lod).rgb;
        // Fade the local mirror back to overcast sky beyond a crest.
        float offsetY = abs(dot(mirrorPlane, vec4(roadPosition,1.)));
        reflected = mix(reflected, night?vec3(.019,.038,.077):vec3(.45,.51,.58), smoothstep(.3,3.,offsetY));
        float fresnel = filmFresnel(abs(dot(eye,filmNormal)),.0204);
        float strength = (.036 + fresnel*(.91-.72*film)) * (.57+.43*pool) + .09*pool;
        #ifdef COUNTY_ROAD
          // Fit the puddle to the elevated deck without the Midtown tunnel
          // mask. Stretch the lens along the road on the rougher mix.
          float run = (.003+.007*pool)*(1.-smoothstep(.3,3.,offsetY));
          vec2 drift = vec2((waterSample.g-.5)*.002,run);
          vec3 smear = textureLod(reflection,reflectedUV+drift,1.21).rgb
                     + textureLod(reflection,reflectedUV-drift,1.21).rgb;
          reflected = mix(reflected,max(reflected,smear*.41),.31+.54*pool);
          strength = min(.88,strength*1.4+.054);
          outgoingLight*=vec3(.58,.63,.71);
        #endif
        #ifdef NIGHT_CITY
          strength = min(.86,strength*1.29);
          outgoingLight*=vec3(.49,.55,.61);
        #endif
        #ifdef GOTHAM_PUDDLE
          reflected=vehicleInWater(reflected,roadPosition,ripple,film*film);
        #endif
        vec3 tar = outgoingLight * (night?vec3(.69,.73,.78):vec3(.31,.36,.41)) * (1.0-.44*pool);
        outgoingLight = mix(tar,reflected,strength);
        #ifdef GOTHAM_PUDDLE
          if(jetOrigin.w>0.)outgoingLight+=jetInWater(roadPosition,eye,filmNormal,ripple,pool);
        #endif
        #ifdef DETAILED_PUDDLES
          outgoingLight+=swell*vec3(.033,.059,.086);
        #endif
        // Restrict the light streaks to the patch facing the lenses.
        vec2 delta = roadPosition.xz-lampHits.xy;
        if(max(lampStreak.z,lampStreak.w)>0. && dot(delta,delta)<16.0) {
          vec2 jitter=waterSample.gb+drops-.999;
          #ifdef GOTHAM_PUDDLE
            jitter+=(chips.rg-.5)*(.73-.59*pool);
          #endif
          float glow=reflectedLamp(delta,jitter,pool)
                    +reflectedLamp(roadPosition.xz-lampHits.zw,jitter,pool);
          if(centralLamp.z>0.0) {
            glow=glow*.41+centralLamp.z*reflectedLamp(roadPosition.xz-centralLamp.xy,jitter,pool);
          }
          float filmLight=(.42+.58*pool)*(.38+waterSample.b);
          #ifdef GOTHAM_PUDDLE
            // The aggregate breaks up the streak between deeper pools.
            float smoothPatch=smoothstep(.24,.81,1.-chips.a+chips.b*.21);
            filmLight*=mix(.46+smoothPatch*.91,1.,pool);
            // A second road can share this XZ footprint under a flyover.
            filmLight*=1.-smoothstep(.45,1.2,offsetY);
            filmLight*=1.-smoothstep(8.,16.,dot(delta,delta));
          #endif
          outgoingLight+=vec3(.96,.014,.005)*(glow*lampStreak.z*filmLight);
          if(lampStreak.w>0.){
            float white=reflectedLamp(roadPosition.xz-whiteHits.xy,jitter,pool)
                       +reflectedLamp(roadPosition.xz-whiteHits.zw,jitter,pool);
            outgoingLight+=vec3(.83,.92,1.)*(white*lampStreak.w*filmLight);
          }
        }
      } else {
        float environment = filmFresnel(1.-grazing,.042) * (1.-.78*asphaltRoughness);
        float specular = directGloss(asphaltNormal,eye,airLight.xyz,asphaltRoughness,.042);
        vec3 sky = night ? vec3(.013,.022,.047) : vec3(.19,.28,.38);
        outgoingLight = mix(outgoingLight,sky,environment*.47);
        outgoingLight += airTint * min(.32,1.8*specular);
      }
      #include <opaque_fragment>
    `);
  };
}

// The virtual camera sits below the bridge. Move just its near plane
// up to the asphalt, otherwise the opaque underside of the deck blocks
// the reflected street. The X and Y rows still project into the same UVs.
export function clipDeck(camera,road,cut) {
  const {x,y,z}=road.normal,m=camera.matrixWorld.elements;
  // Multiply the plane by the transpose of the camera's world matrix.
  cut.set(x*m[0]+y*m[1]+z*m[2],x*m[4]+y*m[5]+z*m[6],
    x*m[8]+y*m[9]+z*m[10],x*m[12]+y*m[13]+z*m[14]+road.constant-.03);
  const a=camera.projectionMatrix.elements;
  const qx=(Math.sign(cut.x)+a[8])/a[0], qy=(Math.sign(cut.y)+a[9])/a[5];
  const qw=(1+a[10])/a[14];
  const d=cut.x*qx+cut.y*qy-cut.z+cut.w*qw;
  if(d<=.001) return;
  cut.multiplyScalar(2/d);
  a[2]=cut.x; a[6]=cut.y; a[10]=cut.z+1; a[14]=cut.w;
  camera.projectionMatrixInverse.copy(camera.projectionMatrix).invert();
}

export function bindWeather(scene,meshes,surface,detailed=false) {
  const reliefField={value:erosionMap()}
  weatherTerrain(meshes,reliefField,surface)
  if(surface) {
    // Damp hardpack and wet snow darken diffusely. Skip the asphalt
    // puddle mirror and its extra render pass on both absorbent surfaces.
    return {setWet(wet){
      meshes.road.material.color.setHex(!wet?0xffffff:surface==='snow'?0xa9bfd2:0xb69887);
      for(const key of ['grass','props','trees','rock','wall']) {
        if(meshes[key])meshes[key].material.color.setHex(wet?0xb9c7d5:0xffffff);
      }
      if(meshes.shade)meshes.shade.material.opacity=wet?.09:.23;
      if(meshes.shadows)meshes.shadows.material.opacity=wet?.12:.32;
    },setRearLights(){},economy(){},dispose(){reliefField.value.dispose()}};
  }
  const uniforms={
    reliefField, rain:{value:false}, rippleTime:{value:0}, mirrorProjection:{value:new THREE.Matrix4()},
    mirrorPlane:{value:new THREE.Vector4()},
    water:{value:null}, reflection:{value:null},
    lampHits:{value:new THREE.Vector4()}, whiteHits:{value:new THREE.Vector4()},
    lampStreak:{value:new THREE.Vector4(0,0,0,0)},
    centralLamp:{value:new THREE.Vector3()},
  };
  meshes.road.material.onBeforeCompile=shaderFor(uniforms);
  // Share geometry and materials with the main scene. The full Monaco
  // map also contributes the low-detail canopy and original vehicle rig.
  const city=detailed||!!meshes.gallery;
  const reflected=new THREE.Scene();
  reflected.background=new THREE.Color(0xb3bec8);
  const structures=[meshes.paddock,meshes.wheel,meshes.hills,meshes.city,meshes.quay,meshes.relief,meshes.pier,meshes.shrines,meshes.rampart,meshes.gallery,meshes.club,meshes.terrain,meshes.glass,meshes.timber,meshes.lights,meshes.masonry,meshes.rock,meshes.bloom].filter(Boolean);
  for(const k of ['trees','crowns','props','metal','accent','signs','fence','hardware','signals']) if(meshes[k])reflected.add(meshes[k].clone());
  for(const mesh of structures)reflected.add(mesh.clone());
  const removeCulling=cullScenery(reflected,reflected.children);
  const mirror=new THREE.PerspectiveCamera(),cut=new THREE.Vector4();
  const plane=new THREE.Plane(new THREE.Vector3(0,1,0)), point=new THREE.Vector3();
  mirror.matrixAutoUpdate=false;
  const prior=scene.onBeforeRender;
  let target, previousUpdate=-Infinity, period=31;
  const eye=new THREE.Vector3()
  let lamps
  function setRearLights(x,z,yaw,braking,road,formula=false,rig) {
    const sx=Math.sin(yaw), sz=Math.cos(yaw);
    if(road?.grade) plane.normal.set(-road.grade*road.nz,1,road.grade*road.nx).normalize();
    else plane.normal.set(0,1,0);
    plane.constant=-plane.normal.dot(point.set(x,road?.baseY??0,z));
    const offset=rig?-rig.tail.z:formula?2.65:2.25
    lamps={x:x+offset*sx,z:z+offset*sz,sx,sz,braking,formula,rig}
  }
  // Reflect the mounted lens through the road tangent, then intersect
  // the line from the eye to its virtual image with that same plane.
  function projectLens(lens,side,frame,height){
    point.set(side*lens.x,lens.y,lens.z).applyMatrix4(frame)
    const h=Math.max(.01,plane.distanceToPoint(point))
    point.addScaledVector(plane.normal,-2*h).lerp(eye,h/(h+height))
  }
  function projectPair(hits,lens,frame,height){
    projectLens(lens,1,frame,height)
    hits.x=point.x
    hits.y=point.z
    projectLens(lens,-1,frame,height)
    hits.z=point.x
    hits.w=point.z
  }
  function projectLamps(camera) {
    if(!lamps) return;
    const {x,z,sx,sz,braking,formula,rig}=lamps
    const e=camera.matrixWorld.elements;
    const dx=e[12]-x,dz=e[14]-z,d=Math.max(.01,Math.hypot(dx,dz));
    const visible=THREE.MathUtils.smoothstep((dx*sx+dz*sz)/d,.12,.68);
    const height=Math.max(.1,plane.distanceToPoint(eye.fromArray(e,12)))
    if(rig){
      const {head,tail,reverse,frame}=rig
      // The white reflection follows the lenses facing the viewer.
      // Headlamps and reversing lights never point at the same eye.
      if(head?.w){
        const m=frame.elements
        const u=eye.x-m[12]-head.z*m[8],v=eye.z-m[14]-head.z*m[10]
        const length=Math.max(.01,Math.hypot(u,v))
        const facing=THREE.MathUtils.smoothstep((u*m[8]+v*m[10])/length,.12,.74)
        if(facing>0){
          projectPair(uniforms.whiteHits.value,head,frame,height)
          uniforms.lampHits.value.copy(uniforms.whiteHits.value)
          uniforms.lampStreak.value.set(u/length,v/length,0,facing*head.w)
          uniforms.centralLamp.value.z=0
          return
        }
      }
      const red=braking?.93:tail.w>0?.22:0
      const white=reverse.w>0?(reverse.x===0?.27:.5):0
      uniforms.lampStreak.value.set(dx/d,dz/d,visible*red,visible*white)
      projectPair(uniforms.lampHits.value,tail,frame,height)
      // The single-seater uses one central lens in both directions.
      if(white||formula)projectPair(uniforms.whiteHits.value,reverse,frame,height)
      const hit=uniforms.whiteHits.value
      uniforms.centralLamp.value.set(hit.x,hit.y,formula?1.15:0)
      return
    }
    // The imported single-seater has two high wing lights and a separate
    // centre light just above the diffuser. Project each at its own height.
    const h=formula?.716:.84, t=h/(height+h);
    const cx=x+dx*t-h*plane.normal.x*(1-t), cz=z+dz*t-h*plane.normal.z*(1-t);
    const width=(formula?.55:.667)*(1-t);
    uniforms.lampHits.value.set(cx+sz*width,cz-sx*width,cx-sz*width,cz+sx*width);
    if(formula){
      const k=.385/(height+.385);
      uniforms.centralLamp.value.set(
        x+dx*k-(.075*sx+.385*plane.normal.x)*(1-k),
        z+dz*k-(.075*sz+.385*plane.normal.z)*(1-k),1.15);
    }else uniforms.centralLamp.value.z=0;
    uniforms.lampStreak.value.set(dx/d,dz/d,visible*(braking ? .93 : .22),0);
  }
  scene.onBeforeRender=function(renderer,activeScene,camera,...rest) {
    prior.call(this,renderer,activeScene,camera,...rest);
    if(!uniforms.rain.value) return;
    projectLamps(camera);
    const quality=scene.userData.quality;
    const level=quality?.level??0;
    const width=city?(level>=3?512:level>=2?768:1024):512;
    if(!target) {
      target=new THREE.WebGLRenderTarget(width,width*9/16,{
        generateMipmaps:true,minFilter:THREE.LinearMipmapLinearFilter,
      });
      uniforms.reflection.value=target.texture;
      uniforms.water.value=surfaceNoise();
    }
    // Project into the last rendered reflection until the next refresh.
    // Avoid recursively rendering a second road reflection for rear mirrors.
    const time=performance.now();
    uniforms.rippleTime.value=time*.001;
    const previous=renderer.getRenderTarget();
    if(city&&previous&&!previous.isCityView)return;
    if(previousUpdate>-Infinity&&previous&&!previous.isCityView)return;
    if(!previous||previous.isCityView)lamps?.rig?.puddle?.render(renderer,camera,plane,previous,lamps.rig.body)
    const interval=level>=3?66:level?48:period;
    if(target.width===width&&time-previousUpdate<interval+(quality?.secondary?17:0))return;
    if(quality)quality.secondary=true;
    if(target.width!==width)target.setSize(width,width*9/16);
    previousUpdate=time;
    // Reflect the camera axes and origin through the road tangent under
    // the car, then flip the up vector for a right-handed basis.
    mirror.matrix.copy(camera.matrixWorld);
    const e=mirror.matrix.elements;
    for(let i=0;i<16;i+=4) {
      point.fromArray(e,i).reflect(plane.normal);
      if(i===12)point.addScaledVector(plane.normal,-2*plane.constant);
      if(i===4)point.negate();
      point.toArray(e,i);
    }
    uniforms.mirrorPlane.value.set(...plane.normal,plane.constant);
    mirror.projectionMatrix.copy(camera.projectionMatrix);
    mirror.projectionMatrixInverse.copy(camera.projectionMatrixInverse);
    mirror.updateMatrixWorld(true);
    if(meshes.road.material.defines?.COUNTY_ROAD) clipDeck(mirror,plane,cut);
    uniforms.mirrorProjection.value.multiplyMatrices(mirror.projectionMatrix,mirror.matrixWorldInverse);

    reflected.fog=scene.fog;
    try{
      renderer.setRenderTarget(target);
      renderer.render(reflected,mirror);
    }finally{renderer.setRenderTarget(previous);}
  };

  const wetTints={
    grass:0xb9c8c0, grit:0xb3bfc9, trees:0xa9bfce, crowns:0xa9bfce, props:0xc3d0de,
    signs:0xd2dbe5, metal:0xc3d0dd, fence:0xc7d5e4, paint:0xc6d3df,
  };
  function setWet(wet,night=false) {
    uniforms.rain.value=!!wet;
    reflected.background.setHex(night?0x26374e:0xb3bec8);
    previousUpdate=-Infinity;
    for(const [key,color] of Object.entries(wetTints)) {
      if(meshes[key])meshes[key].material.color.setHex(wet ? color : 0xffffff);
    }
    for(const mesh of structures)mesh.material.color.copy(meshes.props.material.color);
    if(meshes.shade)meshes.shade.material.opacity=wet ? .46 : 1;
    if(meshes.shadows)meshes.shadows.material.opacity=wet ? .09 : .36;
    meshes.rubber.material.opacity=wet ? .67 : 1;
  }
  // Adjacent masonry can reuse the road's erosion field and rain state.
  // This binding owns both uniforms for the lifetime of the scenery.
  return {reflected,reliefField,rain:uniforms.rain,setWet,setRearLights,economy(active){period=active?48:31;},dispose(){
    scene.onBeforeRender=prior;
    removeCulling();
    reflected.clear();
    target?.dispose();
    uniforms.water.value?.dispose();
    reliefField.value.dispose()
  }};
}

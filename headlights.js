import * as T from 'three'

// Measured on the imported lenses in the sprung chassis frame. +X left,
// +Y up, +Z forward, metres from the axle midpoint. The single-seater has
// no road lamps, so its driving lights project from the front wing.
const clusters={
  r35:       [[.631,.668,2.061],[.687,.870,-2.14],[.480,.849,-2.22]],
  laferrari: [[.770,.550,1.992],[.768,.705,-1.98]],
  countach:  [[.794,.608,2.027],[.638,.797,-2.23]],
  aventador: [[.697,.550,2.052],[.639,.748,-2.10]],
  gt3rs:     [[.695,.675,1.800],[.450,.810,-2.15]],
  s13:       [[.560,.570,2.043],[.564,.684,-2.15]],
  sti:       [[.568,.649,2.049],[.643,.879,-2.06]],
  raptor:    [[.780,1.085,2.326],[.896,1.05,-2.85]],
  f1:        [[.480,.225,2.326],[.609,.780,-2.65]],
  batmobile: [[.562,.602,2.150],[.777,.602,2.087],[.909,1.008,-2.399]]
}

// Clear inserts and inner lenses, in the same chassis frame. On the
// single-seater use the centre rain light between the two wing lamps.
// The armored car has its own clear inserts in the lower bumper.
const reverseLenses={
  r35:       [.480,.849,-2.215],
  laferrari: [.782,.705,-1.989],
  countach:  [.488,.797,-2.236],
  aventador: [.505,.757,-2.157],
  gt3rs:     [.500,.779,-2.081],
  s13:       [.312,.708,-2.166],
  sti:       [.502,.753,-2.089],
  raptor:    [.888,.957,-2.837],
  f1:        [0,.376,-2.588],
  batmobile: [.483,.437,-2.347]
}

export const tailLampPosition=spec=>clusters[spec.id].find(p=>p[2]<0)
export const reverseLampPosition=spec=>reverseLenses[spec.id]
export const headlampPosition=spec=>clusters[spec.id][0]

// One depth-tested draw per car, including the cheaper shells in the rear
// camera. Fade by viewing angle in chassis space so a driver's own lamps
// can't shine back into the cockpit, even on a steep hill or during a roll.
export function lampGlow(spec,traffic){
  const coordinates=[]
  for(const [x,y,z] of spec.lamps??clusters[spec.id]){
    const offset=z+(z>0?.02:-.045)
    coordinates.push(-x,y,offset,x,y,offset)
  }
  // Keep reverse at the end so either set of lamps can draw on its own.
  const reverseStart=coordinates.length/3
  if(!traffic){
    const [x,y,z]=reverseLenses[spec.id]
    coordinates.push(x,y,z-.01)
    if(x)coordinates.push(-x,y,z-.01)
  }
  const geometry=traffic?new T.InstancedBufferGeometry():new T.BufferGeometry()
  geometry.setAttribute('position',new T.Float32BufferAttribute(coordinates,3))
  const viewport=new T.Vector4()
  const uniforms={viewport:{value:viewport},stopping:{value:0},reverseStart:{value:reverseStart}}
  if(traffic){
    // Reuse an existing instance stream, undoing the compact export's
    // local transform and half turn to get back to the chassis frame.
    geometry.setAttribute('trafficPose',traffic.mesh.instanceMatrix)
    geometry.setAttribute('lightState',traffic.states)
    uniforms.lensBasis={value:traffic.local.clone().invert().multiply(new T.Matrix4().makeRotationY(Math.PI))}
  }
  const material=new T.ShaderMaterial({
    transparent:true,depthWrite:false,blending:T.AdditiveBlending,
    uniforms,defines:traffic?{TRAFFIC:1}:spec.id==='batmobile'?{BAR_LIGHTS:1}:{},
    vertexShader:`
      #ifdef TRAFFIC
        attribute mat4 trafficPose;
        attribute vec4 lightState;
        uniform mat4 lensBasis;
      #endif
      uniform vec4 viewport;
      uniform float stopping;
      uniform int reverseStart;
      varying vec3 tint;
      varying float strength;
      varying float frontLamp;
      void main(){
        mat4 frame=modelViewMatrix;
        #ifdef TRAFFIC
          frame*=trafficPose*lensBasis;
        #endif
        vec4 p=frame*vec4(position,1.);
        vec3 axis=normalize(frame[2].xyz)*sign(position.z);
        float facing=dot(axis,normalize(-p.xyz));
        bool front=position.z>0.;
        frontLamp=front?1.:0.;
        tint=front?vec3(.76,.90,1.):vec3(1.,.006,.002);
        float rear=.31+.49*stopping;
        float metres=front?1.82:1.16;
        float minimum=5.;
        #ifdef TRAFFIC
          // The half turn maps +X in this frame to the negative X of
          // the left indicator on the compact traffic exports.
          bool flash=position.x>0.?lightState.x>.5:lightState.y>.5;
          if(!front&&flash)tint=vec3(1.,.38,.012);
          rear=flash?.9:.31+.49*lightState.z;
        #else
          if(gl_VertexID>=reverseStart){
            tint=vec3(.9,.96,1.);
            rear=1.2;
            metres=.84;
            minimum=10.;
            #ifdef BAR_LIGHTS
              metres=.59;
              rear=.67;
            #endif
          }
        #endif
        strength=smoothstep(.12,.94,facing)*(front?1.:rear);
        p.xyz-=normalize(p.xyz)*.06;
        gl_Position=projectionMatrix*p;
        #ifdef TRAFFIC
          // Keep a small core visible when an oncoming lamp shrinks
          // below a pixel. Attenuate the glow into the distance.
          float farLamp=smoothstep(22.,94.,-p.z);
          minimum=max(6.,(front?15.:11.)*min(1.85,viewport.w/720.));
          strength*=lightState.w*(1.+.36*farLamp)*(1.-smoothstep(142.,310.,-p.z));
        #endif
        gl_PointSize=clamp(.5*viewport.w*projectionMatrix[1][1]*metres/max(.1,-p.z),minimum,220.);
      }`,
    fragmentShader:`
      varying vec3 tint;
      varying float strength;
      varying float frontLamp;
      void main(){
        vec2 p=2.*gl_PointCoord-1.;
        float r=length(p);
        float halo=.36*exp(-3.4*r)+1.48*exp(-143.*r*r);
        float streak=.18*exp(-abs(p.y)*50.-r*3.8);
        #ifdef BAR_LIGHTS
          // Only a soft spill. The four actual lenses provide the cores.
          if(frontLamp>.5){
            halo=.21*exp(-dot(p*vec2(3.,5.),p*vec2(3.,5.)));
            streak=0.;
          }else{
            vec2 lens=p*vec2(4.1,7.2);
            halo=.43*exp(-dot(lens,lens))+.13*exp(-9.*r*r);
            streak=.095*exp(-abs(p.y)*68.-r*4.6);
          }
        #endif
        gl_FragColor=vec4(tint,strength*(halo+streak)*(1.-smoothstep(.72,1.,r)));
        #include <colorspace_fragment>
      }`
  })
  const points=new T.Points(geometry,material)
  points.name='Lamp glow'
  if(traffic)points.frustumCulled=false
  points.renderOrder=7
  points.visible=false
  if(!traffic)points.setLights=(on,braking,reversing)=>{
    const start=on?0:reverseStart
    const end=reversing?geometry.attributes.position.count:reverseStart
    geometry.setDrawRange(start,end-start)
    points.visible=end>start
    uniforms.stopping.value=braking?1:0
  }
  points.onBeforeRender=renderer=>renderer.getCurrentViewport(viewport)
  return points
}

// Shared finishes also cover unrelated body trim. Illuminate just the
// two projectors, using the local coordinates of the original geometry.
export function projector(material,center,scale=1){
  const level={value:0}
  // The compact LaFerrari batches a wheel and the projector together.
  const base=material.onBeforeCompile,key=material.customProgramCacheKey()
  material.customProgramCacheKey=()=>key+'-projector'
  material.onBeforeCompile=(shader,renderer)=>{
    base.call(material,shader,renderer)
    shader.uniforms.lampCenter={value:new T.Vector4(center.x,center.y,center.z,scale)}
    shader.uniforms.lampLevel=level
    shader.vertexShader='varying vec3 lensPoint;\n'+shader.vertexShader.replace(
      '#include <begin_vertex>','#include <begin_vertex>\nlensPoint=position;')
    shader.fragmentShader='uniform vec4 lampCenter; uniform float lampLevel; varying vec3 lensPoint;\n'+
      shader.fragmentShader.replace('#include <opaque_fragment>',`
        vec3 delta=(vec3(abs(lensPoint.x),lensPoint.yz)-lampCenter.xyz)*lampCenter.w;
        outgoingLight+=vec3(.72,.88,1.)*lampLevel*(1.-smoothstep(.039,.054,length(delta*vec3(1.,1.,.34))));
        #include <opaque_fragment>
      `)
  }
  return level
}

export function vehicleLamps(spec,chassis,mats,headlights){
  const glow=lampGlow(spec)
  chassis.add(glow)
  const lamp=mats.Headlight??mats.LuzDelantera??(spec.id==='countach'?mats.Source5:null)
  const daytime=lamp?.emissiveIntensity
  const insert=spec.id==='laferrari'?projector(mats.Dark,new T.Vector3(.77,.55,1.890)):
    spec.id==='gt3rs'?projector(mats.Source15,new T.Vector3(.695,.675,1.687)):null
  let braking=false,reversing=false
  function update(){
    const on=headlights.value
    glow.setLights(on,braking,reversing)
    if(mats.Reverse)mats.Reverse.emissiveIntensity=reversing?3.1:0
    if(mats.Running)mats.Running.emissiveIntensity=braking?4.1:on?1.18:.07
    if(mats.Tail)mats.Tail.emissiveIntensity=braking?5:on?1.12:.42
    // The GT-R rings and the formula rain lamps double as running lights.
    if(mats.Brake)mats.Brake.emissiveIntensity=braking?14:on&&!mats.Tail?1.45:.58
  }
  return {
    rear(stop,reverse){
      braking=stop
      reversing=reverse
      update()
    },
    switchLights(on){
      headlights.value=on?1:0
      if(lamp)lamp.emissiveIntensity=on?6:daytime
      if(insert)insert.value=on?5:0
      update()
    }
  }
}

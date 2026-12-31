import * as T from './vendor/three.core.min.js'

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
export function lampGlow(spec,traffic,{front=false,reverse=false}={}){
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
  const uniforms={viewport:{value:viewport},stopping:{value:0},reverseStart:{value:reverseStart},
    fallback:{value:new T.Vector2(front?0:1,reverse?0:1)}}
  if(traffic){
    // Reuse an existing instance stream, undoing the compact export's
    // local transform and half turn to get back to the chassis frame.
    geometry.setAttribute('trafficPose',traffic.mesh.instanceMatrix)
    geometry.setAttribute('lightState',traffic.states)
    uniforms.lensBasis={value:traffic.local.clone().invert().multiply(new T.Matrix4().makeRotationY(Math.PI))}
  }
  const material=new T.ShaderMaterial({
    transparent:true,depthWrite:false,blending:T.AdditiveBlending,
    uniforms,defines:traffic?{TRAFFIC:1}:{},
    vertexShader:`
      #ifdef TRAFFIC
        attribute mat4 trafficPose;
        attribute vec4 lightState;
        uniform mat4 lensBasis;
      #endif
      uniform vec4 viewport;
      uniform float stopping;
      uniform int reverseStart;
      uniform vec2 fallback;
      varying vec3 tint;
      varying vec2 energy;
      void main(){
        mat4 frame=modelViewMatrix;
        #ifdef TRAFFIC
          frame*=trafficPose*lensBasis;
        #endif
        vec4 p=frame*vec4(position,1.);
        vec3 eye=normalize(-p.xyz);
        float facing=dot(normalize(frame[2].xyz),eye)*sign(position.z);
        bool front=position.z>0.;
        bool reverse=false;
        float brake=stopping;
        float level=1.;
        bool flash=false;
        #ifdef TRAFFIC
          // The half turn maps +X in this frame to the negative X of
          // the left indicator on the compact traffic exports.
          flash=position.x>0.?lightState.x>.5:lightState.y>.5;
          brake=lightState.z;
          level=lightState.w;
        #else
          reverse=gl_VertexID>=reverseStart;
        #endif
        tint=flash?vec3(1.,.36,.008):front?vec3(.82,.91,1.):
             reverse?vec3(1.,.97,.91):vec3(1.,.008,.003);

        // The lens remains visible above the dipped beam. Only the
        // glare is strongly directional, especially above the cutoff.
        float elevation=dot(normalize(frame[1].xyz),eye);
        float direct=smoothstep(.84,.997,facing)*(1.-smoothstep(.015,.22,elevation));
        float glare=front?.18+.82*direct:reverse?.27:.28+.54*brake;
        if(flash)glare=.68;
        float visible=smoothstep(.18,.86,facing)*level*(1.-smoothstep(142.,310.,-p.z));
        p.xyz+=eye*.012;
        gl_Position=projectionMatrix*p;
        float metres=front?.74:reverse?.36:.49;
        float pixels=.5*viewport.w*projectionMatrix[1][1]*metres/max(.1,-p.z);
        gl_PointSize=clamp(pixels,clamp(viewport.w/76.,8.,16.),220.);
        // Detailed lenses emit their own light. Preserve a small core
        // on simplified exteriors and when the lens is subpixel.
        float unresolved=1.-smoothstep(7.,24.,pixels);
        float core=front?fallback.x*(.64+.46*direct):reverse?.96*fallback.y:0.;
        float farCore=front?1.32:reverse?1.:glare;
        energy=visible*vec2(glare,mix(core,farCore,unresolved));
      }`,
    fragmentShader:`
      varying vec3 tint;
      varying vec2 energy;
      void main(){
        vec2 p=2.*gl_PointCoord-1.;
        float r2=dot(p,p);
        float glare=.19/(1.+36.*r2)+.057*exp2(-dot(p*p,vec2(7.,265.)));
        float core=exp2(-64.*r2);
        gl_FragColor=vec4(tint,dot(energy,vec2(glare,core))*(1.-smoothstep(.36,1.,r2)));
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

// Lens faces on the supplied GT-R, in metres relative to the low beam.
// The outer two sit progressively deeper in the swept-back housing.
export const r35Projectors=`
  float projectorFace(vec3 offset,float radius){
    float r2=dot(offset.xy,offset.xy)/(radius*radius);
    float bowl=exp2(-3.8*r2)+.09*exp2(-.81*r2);
    return bowl*(1.-smoothstep(.026,.051,abs(offset.z)));
  }
  vec2 projectors(vec3 delta){
    float dip=projectorFace(delta,.039);
    float pair=projectorFace(delta-vec3(.067,.024,-.066),.027)
              +projectorFace(delta-vec3(.129,.035,-.102),.026);
    return vec2(dip,pair);
  }
`

// Shared finishes also cover unrelated body trim. Illuminate just the
// projectors, using the local coordinates of the original geometry.
export function projector(material,center,scale=1,r35=false){
  const level={value:0}
  // The compact LaFerrari batches a wheel and the projector together.
  const base=material.onBeforeCompile,key=material.customProgramCacheKey()
  material.customProgramCacheKey=()=>key+(r35?'-r35-projectors':'-projector')
  material.onBeforeCompile=(shader,renderer)=>{
    base.call(material,shader,renderer)
    shader.uniforms.lampCenter={value:new T.Vector4(center.x,center.y,center.z,scale)}
    shader.uniforms.lampLevel=level
    shader.vertexShader='varying vec3 lensPoint;\n'+shader.vertexShader.replace(
      '#include <begin_vertex>','#include <begin_vertex>\nlensPoint=position;')
    shader.fragmentShader=(r35?r35Projectors:'')+'uniform vec4 lampCenter; uniform float lampLevel; varying vec3 lensPoint;\n'+
      shader.fragmentShader.replace('#include <opaque_fragment>',`
        vec3 delta=(vec3(abs(lensPoint.x),lensPoint.yz)-lampCenter.xyz)*lampCenter.w;
        if(lampLevel>0.&&dot(delta,delta)<.06){
          ${r35?`
            // Phone exteriors face -Z. AI shells face +Z.
            delta.z*=sign(lampCenter.z);
            float lens=dot(projectors(delta),vec2(.74,.48));
          `:`
            vec3 d=delta*vec3(1.,1.,.34);
            float lens=exp2(-1400.*dot(d,d));
          `}
          outgoingLight+=vec3(.66,.84,1.)*lens*lampLevel;
        }
        #include <opaque_fragment>
      `)
  }
  return level
}

export function vehicleLamps(spec,chassis,mats,switches){
  const lamp=mats.Headlight??mats.LuzDelantera??(spec.id==='countach'?mats.Source5:null)
  const daytime=lamp?.emissiveIntensity
  const insert=spec.id==='laferrari'?projector(mats.Dark,new T.Vector3(.77,.55,1.890)):
    spec.id==='gt3rs'?projector(mats.Source15,new T.Vector3(.695,.675,1.687)):null
  const glow=lampGlow(spec,null,{
    front:!!lamp||!!insert||spec.id==='r35'||spec.id==='batmobile',
    reverse:!!mats.Reverse||spec.id==='r35'
  })
  chassis.add(glow)
  const {headlights,stopping,reverse}=switches
  function update(){
    const on=headlights.value,braking=stopping.value,reversing=reverse.value
    glow.setLights(on,braking,reversing)
    if(mats.Reverse)mats.Reverse.emissiveIntensity=reversing?3.1:0
    if(mats.Running)mats.Running.emissiveIntensity=braking?4.1:on?1.18:.07
    if(mats.Tail)mats.Tail.emissiveIntensity=braking?5:on?1.12:.42
    // The formula rain lamps double as running lights.
    if(mats.Brake)mats.Brake.emissiveIntensity=braking?14:spec.id==='r35'?0:on&&!mats.Tail?1.45:.58
  }
  return {
    rear(stop,backing){
      stopping.value=stop?1:0
      reverse.value=backing?1:0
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

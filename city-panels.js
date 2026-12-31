// Pivots, separate trim primitives, the far shell and wet reflections
// all share a metric, -Z forward frame. Each instance carries the two
// strongest contact locations and the strength of their inward impulses.
// Pristine traffic can skip buffer updates after setup.
import {DynamicDrawUsage,InstancedBufferAttribute,Vector4} from './vendor/three.core.min.js'
import {changed} from './buffer-updates.js'
import {paintWear,wearNoise} from './paint-wear.js'

const crumple=`
  attribute vec4 dentA;
  attribute vec4 dentB;
  uniform vec4 shellSpace;
  uniform vec4 shellSize;
  varying float scuff;
  void foldImpact(vec3 p,vec4 hit,inout vec3 displacement,inout vec3 shading){
    float energy=length(hit.zw);
    if(energy<.001)return;
    vec2 inward=hit.zw/energy;
    vec2 side=vec2(-inward.y,inward.x);
    vec2 dx=p.xz-hit.xy;
    float end=smoothstep(.51,.9,abs(inward.y));
    float crush=end*smoothstep(.57,.98,energy);
    float span=.42+.64*energy+.15*end+.49*crush;
    float reach=.38+.28*energy+.17*end+.42*crush;
    float height=shellSize.z*(.22+.25*energy+.08*crush);
    float u=dot(side,dx)/span;
    float v=(p.y-shellSize.w)/height;
    float d=dot(inward,dx)/reach;
    float radius=u*u+v*v+d*d;
    if(radius>=1.)return;
    // Leave a solid cabin and shield the far side of each wheel arch.
    float skin=max(abs(p.x)/shellSize.x,abs(p.z)/shellSize.y);
    float mask=smoothstep(.70,.90,skin)*(1.-smoothstep(.65,.83,p.y/shellSize.z));
    // The face of a bumper carries the plate, screws and moulding in
    // together. Concentrate the folds at the edge of the contact patch.
    float centre=end*(1.-smoothstep(.14,.5,radius));
    float amount=energy*mask*mix((1.-radius)*(1.-radius),1.,centre);
    float compression=crush*mask*(1.-smoothstep(.02,.81,abs(d)))*
                      (1.-smoothstep(.27,.99,radius));
    amount=max(amount,compression*.81);
    float line=v+.32*u-.36*d;
    float seam=1.-smoothstep(.015,.26,abs(line));
    float depth=amount*(.16+.18*end+.165*crush);
    displacement.xz+=inward*depth*mix(.81+.31*seam,.91,centre);
    displacement.y+=depth*mix(.32*end+.26*u-.13*seam,.21,centre);
    // Heavy end impacts buckle the bonnet or boot lid behind the
    // bumper. Preserve the axles and the occupied part of the cabin.
    float ridge=crush*mask*(1.-radius)*smoothstep(.015,.31,d)*smoothstep(-.26,.38,v);
    displacement.y+=ridge*(.226+.085*sin(17.*d+5.*u))-.065*compression;
    shading.xz+=ridge*inward*cos(17.*d+5.*u);
    // Tilt the reflection on each flank of the crease. Paint is more
    // abraded along its edge than on the surrounding crushed panel.
    shading.xz+=side*amount*(u+.31*seam);
    shading.y+=amount*(v+.57*seam*sign(line));
    scuff=max(scuff,amount*(.42+.54*seam)+ridge*.48);
  }
`

function panels(material,space,size,mixed){
  const base=material.onBeforeCompile,key=material.customProgramCacheKey()
  const paint=material.name==='Paint'
  material.customProgramCacheKey=()=>key+(mixed?'-wheel-fold':'-fold')+(paint?'-paint':'')
  material.onBeforeCompile=(shader,renderer)=>{
    base.call(material,shader,renderer)
    shader.uniforms.shellSize={value:size}
    shader.uniforms.shellSpace={value:space}
    const location=paint?'varying vec3 bodyPoint;\n':''
    shader.vertexShader=location+crumple+shader.vertexShader.replace('#include <uv_vertex>',`
      #include <uv_vertex>
      vec3 dent=vec3(0.),crease=vec3(0.);
      scuff=0.;
      ${paint?'bodyPoint=position*shellSpace.w+shellSpace.xyz;':''}
      if(dot(dentA.zw,dentA.zw)>0.${mixed?'&&wheelHub.w==0.':''}){
        ${paint?'':'vec3 bodyPoint=position*shellSpace.w+shellSpace.xyz;'}
        foldImpact(bodyPoint,dentA,dent,crease);
        foldImpact(bodyPoint,dentB,dent,crease);
      }
    `).replace('#include <beginnormal_vertex>',`
      #include <beginnormal_vertex>
      objectNormal+=crease;
    `).replace('#include <begin_vertex>',`
      #include <begin_vertex>
      transformed+=dent/shellSpace.w;
    `)
    if(paint)shader.fragmentShader=location+wearNoise+'varying float scuff;\n'+
      shader.fragmentShader.replace('#include <opaque_fragment>',`
        float abrasion=scuff;
        ${paintWear}
        #include <opaque_fragment>
      `)
    else shader.fragmentShader='varying float scuff;\n'+shader.fragmentShader.replace('#include <color_fragment>',`
      #include <color_fragment>
      diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.13,.15,.16),scuff);
    `)
  }
}

// Fully separate wheels keep the existing rig. On a mixed material,
// shader wheelHub.w identifies the rotating and steering vertices.
export function trafficPanels(spec,capacity){
  const size=new Vector4(spec.width*.5,spec.length*.5,spec.height,Math.min(spec.height*.4,spec.cgHeight))
  const buffer=()=>new InstancedBufferAttribute(new Float32Array(capacity*4),4).setUsage(DynamicDrawUsage)
  const a=buffer(),b=buffer(),seen=new Map(),last=[]
  function bind(node){
    const {geometry,matrixWorld}=node
    const hub=geometry.attributes.wheelHub
    if(hub){
      let i=0
      while(i<hub.count&&hub.getW(i))i++
      if(i===hub.count)return
    }
    const m=node.material
    // Several imported primitives can reference a single material with
    // different quantisation transforms. Give each its original shader.
    if(seen.has(m)){
      const original=seen.get(m)
      node.material=m.clone()
      node.material.onBeforeCompile=original.base
      node.material.customProgramCacheKey=()=>original.key
    }else seen.set(m,{base:m.onBeforeCompile,key:m.customProgramCacheKey()})
    const e=matrixWorld?.elements
    const space=e?new Vector4(e[12],e[13],e[14],e[0]):new Vector4(0,0,0,1)
    geometry.setAttribute('dentA',a)
    geometry.setAttribute('dentB',b)
    panels(node.material,space,size,!!hub)
  }
  function set(buffer,i,p){
    if(p)buffer.setXYZW(i,p.x,p.z,p.nx,p.nz)
    else buffer.setXYZW(i,0,0,0,0)
  }
  return {
    bind,
    write(i,car){
      if(last[i]===car.dents)return
      last[i]=car.dents
      set(a,i,car.dents?.[0])
      set(b,i,car.dents?.[1])
      // A rear view may use fewer slots before the main view uploads
      // its edits. Retain all pending rows across successive cameras.
      changed(a,i,1)
      changed(b,i,1)
    }
  }
}

import * as T from 'three'
import {r35Projectors} from './headlights.js'
import {mountRear} from './cameras.js'
import {clearFinish,coatWear,fresnel} from './surface-light.js'
import {paintWear,wearNoise} from './paint-wear.js'

// Reuse a single rear camera for the mirrors and the standard clear coat.
// Only update it when the car moves. A mip chain blurs the paint reflections.
export function rearView(){
  const target=new T.WebGLRenderTarget(384,216,{generateMipmaps:true,minFilter:T.LinearMipmapLinearFilter})
  const camera=new T.PerspectiveCamera(78,16/9,.1,1100)
  let lastYaw=999,lastX=999,lastZ=999,elapsed=1
  let lastPitch=0,lastRoll=0,lastLift=0,lastJet=false,lastCockpit=false
  return {target,
    invalidate(){lastYaw=Infinity;elapsed=1},
    update(renderer,world,view,car,dt,cockpit){
      const city=world.track?.mapDetail==='max'&&!world.track.tour
      const gotham=world.track?.id==='gotham'
      // On Max, STREET_CAPTURE samples the city probe instead of roadFeed.
      // Some models still show the rear texture in their exterior mirrors.
      if(!cockpit&&(city||gotham&&world.track.streets?.streetLight?.probe&&!view.exteriorMirror&&!world.rival)){
        lastCockpit=false
        return
      }
      const exterior=gotham&&!cockpit&&!world.rival
      const finishOnly=exterior&&!view.exteriorMirror
      camera.userData.finishOnly=finishOnly
      camera.userData.exterior=exterior
      const far=exterior?(finishOnly?220:380):city||gotham&&cockpit?world.camera.far:1100
      if(camera.far!==far){camera.far=far;camera.updateProjectionMatrix()}
      const quality=world.scene.userData.quality
      const level=quality?.level??0
      const width=city&&!world.economy?(level>=2?512:768):384
      if(target.width!==width){
        target.setSize(width,width*9/16)
        lastYaw=Infinity;elapsed=1
      }
      elapsed+=dt
      const interval=cockpit?(world.economy?.09:city?(level?.055:.035):.064):
        finishOnly?(Math.abs(car.speed)<.5?.33:.17):(world.economy?.16:.11)
      const jet=cockpit&&!!car.rocketBurn
      const changed=jet!==lastJet||!!cockpit!==lastCockpit
      if(!changed&&elapsed<interval)return
      const {crashPitch,crashRoll,clearance}=car.suspension
      if(!jet&&!changed&&!world.rival&&!world.track?.tour&&
        Math.abs(car.x-lastX)+Math.abs(car.z-lastZ)+Math.abs(car.yaw-lastYaw)+
        Math.abs(crashPitch-lastPitch)+Math.abs(crashRoll-lastRoll)+Math.abs(clearance-lastLift)<.002)return
      if(!changed&&quality?.secondary&&elapsed<interval+.023)return
      lastJet=jet
      lastCockpit=!!cockpit
      if(quality)quality.secondary=true
      elapsed=0;lastX=car.x;lastZ=car.z;lastYaw=car.yaw
      lastPitch=crashPitch;lastRoll=crashRoll;lastLift=clearance
      // Put the shared F1 camera between the two mirrors so the nose
      // of a car on the rear wing stays in view.
      const offset=car.spec.openWheel?-.25:1.9,height=car.spec.openWheel?.72:1.2
      mountRear(camera,car,view.root,offset,height,-.036)
      if(jet)view.exhaust.rear(world.scene,true)
      view.root.visible=false
      // The close opponent uses the same paint texture as the local car.
      // Reflect a simple shell to avoid reading back from our active target.
      world.rival?.mirror(true)
      const previous=renderer.getRenderTarget()
      try{
        renderer.setRenderTarget(target)
        renderer.render(world.scene,camera)
      }finally{
        renderer.setRenderTarget(previous)
        world.rival?.mirror(false)
        view.root.visible=true
        if(jet)view.exhaust.rear(world.scene,false)
      }
    }
  }
}

export function lacquer(m,feed){
  m.onBeforeCompile=shader=>{
    shader.uniforms.roadFeed=feed.tex
    shader.uniforms.driveMode=feed.drive
    shader.vertexShader='attribute float wear; varying float abrasion; varying vec3 bodyPoint;\n'+shader.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\nbodyPoint=position; abrasion=wear;')
    shader.fragmentShader=`
      varying float abrasion;
      varying vec3 bodyPoint;
      #ifndef USE_NORMALMAP_OBJECTSPACE
        uniform mat3 normalMatrix;
      #endif
      uniform sampler2D roadFeed;
      uniform float driveMode;
      ${fresnel}
      ${wearNoise}
    `+shader.fragmentShader
      .replace('#include <clearcoat_normal_fragment_maps>',clearFinish)
      .replace('#include <lights_physical_fragment>',coatWear)
      .replace('#include <opaque_fragment>',`
      float ao=smoothstep(.13,.86,bodyPoint.y);
      outgoingLight*=.68+.32*ao;
      #ifndef STREET_CAPTURE
      if(driveMode>.5){
        vec3 coatNormal=normal;
        float polish=roughnessFactor;
        #ifdef USE_CLEARCOAT
          coatNormal=clearcoatNormal;
          polish=material.clearcoatRoughness;
        #endif
        vec3 eye=normalize(vViewPosition);
        vec3 reflected=reflect(-eye,coatNormal);
        float facing=smoothstep(.21,.76,reflected.z);
        vec2 xy=reflected.xy/vec2(2.88,1.61)/max(.22,reflected.z);
        vec2 coords=vec2(.5,.52)+xy;
        vec3 behind=textureLod(roadFeed,clamp(coords,.0,1.),.58+7.2*polish).rgb;
        float film=filmFresnel(abs(dot(eye,coatNormal)),.04);
        float mirrorWeight=(.11+.69*film)*facing*(1.-.76*abrasion);
        outgoingLight=mix(outgoingLight*.91,behind,mirrorWeight);
      }
      #endif
      ${paintWear}
      #include <opaque_fragment>
    `)
  }
}
export function mirrorUV(mesh,side,center=.914){
  const pos=mesh.geometry.attributes.position
  const uv=new T.BufferAttribute(new Float32Array(pos.count*2),2)
  const raw=[]
  for(let i=0;i<pos.count;i++){
    const x=pos.getX(i)
    const sx=side?x-Math.sign(x)*center:x+.017
    raw.push([sx,pos.getY(i)])
  }
  const ys=raw.map(v=>v[1]),bottom=Math.min(...ys),height=Math.max(...ys)-bottom
  for(let i=0;i<pos.count;i++){
    const x=pos.getX(i),[u,v]=raw[i]
    uv.setXY(i,.5+u*(side?1.81:2.59)+(side?.278*Math.sign(x):0),.42+.28*(v-bottom)/height)
  }
  mesh.geometry.setAttribute('uv',uv)
}
export function mirrorGlass(mesh,tex,side){
  mirrorUV(mesh,side)
  mesh.material=new T.MeshBasicMaterial({map:tex,color:0xc0cede,side:T.DoubleSide})
}

export function plateTexture(){
  const canvas=document.createElement('canvas')
  canvas.width=512;canvas.height=166
  const ctx=canvas.getContext('2d')
  ctx.fillStyle='#080a10';ctx.fillRect(0,0,512,166);ctx.strokeStyle='#565966';ctx.lineWidth=6;ctx.strokeRect(6,6,500,154)
  ctx.fillStyle='#ed2439';ctx.transform(1,0,-.32,1,25,0)
  ctx.fillRect(64,40,24,86);ctx.fillRect(98,40,24,86)
  ctx.fillStyle='#edf1f9';ctx.font='900 119px "Arial Black",Arial';ctx.fillText('VELOCITY',137,128,315)
  const map=new T.CanvasTexture(canvas);map.colorSpace=T.SRGBColorSpace
  return map
}

export function makePlate(y=.53,z=-2.341){
  const map=plateTexture()
  // The plate shares the bumper's coordinates and can crease with it.
  const geometry=new T.PlaneGeometry(.36,.117,12,4).rotateY(Math.PI).translate(0,y,z)
  const plate=new T.Mesh(geometry,new T.MeshBasicMaterial({map}))
  return plate
}

// Pick the light clusters in the supplied exterior atlas by their location.
// The original lens, recess and projector geometry remains intact.
export function lampInserts(material,switches){
  material.onBeforeCompile=shader=>{
    Object.assign(shader.uniforms,switches)
    shader.vertexShader='varying vec3 bulb;\n'+shader.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\nbulb=position;')
    shader.fragmentShader=`
      varying vec3 bulb;
      uniform float stopping,headlights,reverse;
      ${r35Projectors}
    `+shader.fragmentShader.replace('#include <opaque_fragment>',`
      vec3 p=vec3(abs(bulb.x),bulb.y,bulb.z);
      if(p.z>1.8){
        vec2 face=projectors(p-vec3(.631,.668,1.980));
        float row=.345+(p.x-.725)*.071;
        float y=abs(p.y-row);
        float led=distance(p.xz,vec2(.725,2.126));
        float strip=step(.623,p.x)*step(p.x,.822)*step(led,.113)*step(y,.029);
        float brightness=headlights*dot(face,vec2(3.8,2.1))+strip*1.95;
        outgoingLight+=vec3(.61,.82,1.)*brightness*smoothstep(.26,.68,diffuseColor.g+.09);
      }
      if(p.z< -2.05){
        float outer=length((p.xy-vec2(.687,.870))*vec2(.94,1.));
        float inner=length((p.xy-vec2(.480,.849))*vec2(.955,1.));
        float lens=min(outer/.095,inner/.074);
        if(lens<1.){
          float ring=smoothstep(.58,.81,lens);
          float clear=(1.-smoothstep(.029,.037,inner))*smoothstep(.26,.60,diffuseColor.g);
          outgoingLight*=mix(vec3(.48,.23,.24),vec3(.8),clear);
          outgoingLight+=vec3(1.,.004,.009)*(.035+stopping*.11+ring*(.25+headlights*.45+stopping*1.6))*(1.-clear);
          float reflector=.29+1.9*exp2(-3200.*inner*inner);
          outgoingLight+=vec3(1.,.96,.88)*clear*reverse*reflector;
        }
      }
      #include <opaque_fragment>
    `)
  }
}

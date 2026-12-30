import {Box3,CanvasTexture,Vector3,Vector4} from 'three'
import {streetLoader} from './gotham-models.js'

// Project the supplied steering-wheel emblem through the spotlight.
// Rasterize its actual triangles once. White transmits, black blocks.
// Leave the white border wide enough to filter the silhouette at night.
export function aperture(scene){
  scene.updateMatrixWorld(true)
  const box=new Box3().setFromObject(scene,true)
  const canvas=document.createElement('canvas')
  canvas.width=canvas.height=512
  const ctx=canvas.getContext('2d',{alpha:false})
  ctx.fillStyle='#fff'
  ctx.fillRect(0,0,512,512)
  ctx.fillStyle='#000'
  const p=new Vector3(),size=box.getSize(new Vector3())
  ctx.setTransform(430/size.x,0,0,-201/size.y,41-box.min.x*430/size.x,154+box.max.y*201/size.y)
  scene.traverse(part=>{
    if(!part.isMesh)return
    const {index,attributes}=part.geometry
    const count=index?.count??attributes.position.count
    ctx.beginPath()
    for(let i=0;i<count;i+=3){
      for(let j=0;j<3;j++){
        p.fromBufferAttribute(attributes.position,index?index.getX(i+j):i+j).applyMatrix4(part.matrixWorld)
        if(j)ctx.lineTo(p.x,p.y)
        else ctx.moveTo(p.x,p.y)
      }
      // Fill projected faces separately. Front and back faces have
      // opposite windings and otherwise cancel each other.
      ctx.closePath()
      ctx.fill()
      ctx.beginPath()
    }
  })
  const map=new CanvasTexture(canvas)
  map.name='Gotham · signal aperture'
  return map
}

// The projector, beam and patch of cloud are in world coordinates. A
// turn leaves the light where it was. Relight from a different bearing
// only after fading the old beam out of sight.
export function projector(spawn){
  const source=new Vector3(),spot=new Vector4()
  let station,previous=0,away=0,gain=1,dimming=false
  function lock(x,z,y,yaw){
    const dx=-Math.sin(yaw),dz=-Math.cos(yaw)
    const bridge=y>18
    station={x,z,y,dx,dz,bridge}
    const side=bridge?514:138
    source.set(x+dx*784-dz*side,y+51,z+dz*784+dx*side)
    away=0;dimming=false
  }
  function update(time,car){
    const {x,z,yaw}=car
    const dt=Math.max(0,Math.min(.25,time-previous))
    if(!station||time<previous){
      lock(x,z,car.groundY??car.y??0,yaw)
      gain=1
    }
    if(-Math.sin(yaw)*station.dx-Math.cos(yaw)*station.dz<.81)away+=dt
    else away=0
    if(away>1.35||(station.x-x)**2+(station.z-z)**2>440**2)dimming=true
    gain=Math.max(0,Math.min(1,gain+dt*(dimming?-.96:.91)))
    if(!gain&&dimming)lock(x,z,car.groundY??0,yaw)
    const {dx,dz}=station
    const sweep=(station.bridge?262:-23)+74*Math.sin(time*.214)+20*Math.sin(time*.52)
    const rise=354+21*Math.sin(time*.243)+12*Math.sin(time*.67)
    spot.set(station.x+dx*1280-dz*sweep,station.y+rise,station.z+dz*1280+dx*sweep,gain)
    previous=time
  }
  update(0,spawn)
  return {update,spot,source}
}

// Trace the closest approach of each sky ray to the cone axis. Drawing
// this as part of the cloudy sky lets real buildings and bridges occlude
// it, and also puts the moving light in water and vehicle reflections.
const shader=`
  uniform vec3 projectorFoot;
  uniform vec4 signalSpot;
  uniform sampler2D signalMask;
  vec3 signalLight(vec3 ray,float cloud,float wisps){
    vec3 target=signalSpot.xyz-cameraPosition;
    vec3 base=projectorFoot-cameraPosition;
    vec3 axis=normalize(target);
    float facing=dot(ray,axis);
    if(facing<.77||signalSpot.w<.001)return vec3(0.);
    vec3 right=normalize(vec3(-axis.z,0.,axis.x));
    vec3 up=cross(right,axis);
    vec2 disc=vec2(dot(ray,right),dot(ray,up))*length(target)/(facing*96.);
    disc.y*=1.19;
    float rough=clamp(.42*cloud+.58*wisps,.09,.91);
    float radius=length(disc)+.046*(rough-.5);
    float halo=.14*exp(-1.32*radius*radius);
    float lens=(1.-smoothstep(.89,1.045,radius))*(.75-.12*radius*radius);
    float rim=.103*exp(-abs(radius-.94)*39.);
    float open=textureLod(signalMask,.5+.5*disc,2.1).r;
    float vapour=textureLod(signalMask,.5+.5*disc,5.).r;
    float stencil=open*.88+vapour*.12;
    float scatter=(lens*stencil+rim+halo)*(.38+1.16*rough);

    vec3 beam=target-base;
    float along=dot(beam,ray);
    float t=clamp((along*dot(base,ray)-dot(beam,base))/max(1.,dot(beam,beam)-along*along),0.,1.);
    vec3 middle=base+t*beam;
    float w=4.+t*65.;
    float h=length(middle-ray*dot(ray,middle))/w;
    float edge=(.51*exp(-1.83*h*h)+.49*(1.-smoothstep(.76,1.07,h)));
    float cone=edge*(.03+.12*(1.-t))*(1.-smoothstep(.81,1.,t))*(.56+wisps);
    float dust=1.+wet*.23;
    return vec3(.82,.91,1.)*(scatter+cone*dust)*signalSpot.w;
  }
`

export async function loadSignal(){
  const {scene}=await streetLoader().loadAsync('./models/batarang.glb')
  const mask=aperture(scene)
  return spawn=>{
    const {source,spot,update}=projector(spawn)
    return {shader,update,uniforms:{projectorFoot:{value:source},signalSpot:{value:spot},signalMask:{value:mask}},
      dispose(){mask.dispose()}}
  }
}

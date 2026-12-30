import {Box3,CanvasTexture,CylinderGeometry,Mesh,MeshBasicMaterial,Vector3,Vector4} from 'three'
import {landmarks} from './gotham-geography.js'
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

// County drives share a single GCPD roof. The separate Midtown map
// supplies its own precinct roof from the surveyed building footprint.
// The same clock always produces the same bearing from every camera.
export function projector(midtown){
  const hq=landmarks.find(site=>site.kind==='police')
  const source=midtown?new Vector3(midtown.x,midtown.y,midtown.z):
    new Vector3(hq.x+5.3*hq.rx,62.64,hq.z+5.3*hq.rz)
  const spot=new Vector4()
  function update(time){
    const sweep=Math.sin(.137*time)+.23*Math.sin(.411*time)
    const wind=Math.sin(.087*time)
    if(midtown)spot.set(-12+18*sweep,228+11*wind,-816+55*wind,1)
    else spot.set(1530+188*wind,309+36*wind,3206-85*wind+48*sweep,1)
  }
  update(0)
  return {source,spot,update}
}

function lamp(root,source){
  const base=new Mesh(new CylinderGeometry(.51,.73,1.64,12),new MeshBasicMaterial({color:0x364351}))
  base.name='Gotham · rooftop projector'
  base.position.copy(source)
  base.position.y-=.82
  const head=new Mesh(new CylinderGeometry(.76,.6,1.24,20),new MeshBasicMaterial({color:0x1e3146}))
  head.position.y=.82
  const lens=new Mesh(new CylinderGeometry(.68,.67,.071,20),new MeshBasicMaterial({color:0xe2f1ff}))
  lens.position.y=.636
  head.add(lens)
  base.add(head)
  root.add(base)
  const axis=new Vector3(),up=new Vector3(0,1,0)
  return (spot,car)=>{
    base.visible=(car.x-source.x)**2+(car.z-source.z)**2<360**2
    if(base.visible)head.quaternion.setFromUnitVectors(up,axis.copy(spot).sub(source).normalize())
  }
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
    float range=length(target);
    float size=clamp(range*.068,24.,362.);
    vec3 beam=target-base;
    float along=dot(beam,ray);
    float t=clamp((along*dot(base,ray)-dot(beam,base))/max(1.,dot(beam,beam)-along*along),0.,1.);
    vec3 middle=base+t*beam;
    float depth=dot(ray,middle);
    float w=1.1+t*min(63.,size*.71);
    float h=length(middle-ray*depth)/w;
    float edge=(.51*exp(-1.83*h*h)+.49*(1.-smoothstep(.76,1.07,h)));
    float cone=edge*(.023+.089*(1.-t))*(1.-smoothstep(.81,1.,t))*(.56+wisps)*smoothstep(0.,63.,depth);
    float dust=1.+wet*.23;
    vec3 tint=vec3(.82,.91,1.)*signalSpot.w;
    if(facing<.77)return tint*cone*dust;
    vec3 right=normalize(vec3(-axis.z,0.,axis.x));
    vec3 up=cross(right,axis);
    vec2 disc=vec2(dot(ray,right),dot(ray,up))*range/(facing*size);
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

    return tint*(scatter+cone*dust);
  }
`

export async function loadSignal(){
  const {scene}=await streetLoader().loadAsync('./models/batarang.glb')
  const mask=aperture(scene)
  return (site,root)=>{
    const {source,spot,update}=projector(site)
    const aim=lamp(root,source)
    return {shader,update(time,car){update(time);aim(spot,car)},uniforms:{projectorFoot:{value:source},signalSpot:{value:spot},signalMask:{value:mask}},
      dispose(){mask.dispose()}}
  }
}

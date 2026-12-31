import * as T from 'three'
import {replacePrefix} from './buffer-updates.js'
import {trafficFootprint} from './city-wheels.js'

// The traffic deck is planar in each car's local road frame. One quad
// can carry all six tyre contacts and the broader underbody occlusion.
function contactPatches(root,capacity){
  const geometry=new T.PlaneGeometry(2,2).rotateX(-Math.PI/2)
  const body=new T.InstancedBufferAttribute(new Float32Array(capacity*4),4).setUsage(T.DynamicDrawUsage)
  const axles=new T.InstancedBufferAttribute(new Float32Array(capacity*3),3).setUsage(T.DynamicDrawUsage)
  geometry.setAttribute('body',body)
  geometry.setAttribute('axles',axles)
  const patch=new T.InstancedMesh(geometry,new T.ShaderMaterial({
    transparent:true,depthWrite:false,polygonOffset:true,polygonOffsetUnits:-1,polygonOffsetFactor:-1,
    vertexShader:`
      attribute vec4 body;
      attribute vec3 axles;
      varying vec2 p;
      flat varying vec4 shape;
      flat varying vec3 wheel;
      void main(){
        shape=body;
        wheel=axles;
        p=position.xz*(body.xy+vec2(.69,.72));
        gl_Position=projectionMatrix*modelViewMatrix*instanceMatrix*vec4(p.x,.021,p.y,1.);
      }`,
    fragmentShader:`
      varying vec2 p;
      flat varying vec4 shape;
      flat varying vec3 wheel;
      void main(){
        vec2 q=abs(p)-shape.xy+vec2(.27,.46);
        float edge=length(max(q,0.))+min(0.,max(q.x,q.y))-.26;
        float shade=.74*(1.-smoothstep(-.54,.58,edge));
        vec3 z=abs(wheel+p.y);
        vec2 tyre=vec2(abs(p.x)-shape.z,min(z.x,min(z.y,z.z)))/vec2(.31,.41);
        float touch=1.-smoothstep(.02,1.,dot(tyre,tyre));
        gl_FragColor=vec4(.004,.006,.009,shape.w*mix(shade,.94,touch));
      }`
  }),capacity)
  patch.name='Gotham · tyre contact and underbody'
  patch.instanceMatrix.setUsage(T.DynamicDrawUsage)
  patch.visible=patch.frustumCulled=false
  patch.renderOrder=1
  root.add(patch)
  let count=0
  return {
    bind(spec){
      const [front,,rear,,bogie=rear]=trafficFootprint(spec)
      return (ground,lift)=>{
        patch.setMatrixAt(count,ground)
        body.setXYZW(count,spec.width*.5,spec.length*.5,front.across,1/(1+5*Math.max(0,lift)))
        axles.setXYZ(count++,front.along,rear.along,bogie.along)
      }
    },
    finish(){
      patch.visible=count>0
      patch.count=count
      replacePrefix(patch.instanceMatrix,count)
      replacePrefix(body,count)
      replacePrefix(axles,count)
      count=0
    }
  }
}

// One pair of tapered footprints per vehicle. Use the road frame so
// body roll and suspension travel never tilt the beams off the asphalt.
export function trafficSpill(root,capacity){
  const patches=contactPatches(root,capacity)
  const geometry=new T.BufferGeometry()
  geometry.setAttribute('position',new T.Float32BufferAttribute([
    -1,0,-1, 1,0,-1, -1,1,-1, 1,1,-1,
    -1,0,1, 1,0,1, -1,1,1, 1,1,1
  ],3))
  geometry.setIndex([0,1,2,1,3,2,4,6,5,5,6,7])
  const lamps=new T.InstancedBufferAttribute(new Float32Array(capacity*4),4).setUsage(T.DynamicDrawUsage)
  geometry.setAttribute('lamps',lamps)
  const rain={value:0}
  const mesh=new T.InstancedMesh(geometry,new T.ShaderMaterial({
    uniforms:{rain},transparent:true,depthWrite:false,blending:T.AdditiveBlending,
    polygonOffset:true,polygonOffsetFactor:-1,polygonOffsetUnits:-1,
    vertexShader:`
      attribute vec4 lamps;
      uniform float rain;
      varying vec2 beam;
      varying vec3 light;
      void main(){
        bool front=position.z<0.;
        float t=position.y;
        float reach=front?11.8:2.7+rain*.95+abs(lamps.w)*.8;
        float span=lamps.x+(front?1.2+t*3.7:1.05+t*.65);
        float x=span*position.x;
        beam=vec2(x,t);
        light=vec3(lamps.x,lamps.z*(1.+rain*.38),front?-1.:lamps.w);
        vec3 p=vec3(x,.04,position.z*(lamps.y-.24+t*reach));
        gl_Position=projectionMatrix*modelViewMatrix*instanceMatrix*vec4(p,1.);
      }`,
    fragmentShader:`
      varying vec2 beam;
      varying vec3 light;
      void main(){
        float t=beam.y;
        bool front=light.z<0.;
        float spread=front?.46+t*2.45:.32+t*.56;
        float twin=(abs(beam.x)-light.x*(1.+.26*t))/spread;
        float pool=exp(-twin*twin)*smoothstep(0.,front?.19:.24,t)*(1.-smoothstep(.04,1.,t));
        vec3 tint=front?vec3(.83,.91,1.)*.079:vec3(1.,.024,.008)*(.033+light.z*.12);
        gl_FragColor=vec4(tint,pool*light.y);
      }`
  }),capacity)
  mesh.name='Gotham · passing headlights and stop lamps'
  mesh.instanceMatrix.setUsage(T.DynamicDrawUsage)
  mesh.visible=mesh.frustumCulled=false
  mesh.renderOrder=2
  root.add(mesh)
  const matrix=new T.Matrix4(),angles=new T.Euler(0,0,0,'YXZ')
  let count=0
  return {
    contact:patches.bind,
    write(car,x,y,z,fraction,strength){
      const yaw=T.MathUtils.lerp(car.prevYaw,car.yaw,fraction)
      matrix.makeRotationFromEuler(angles.set(car.groundPitch,yaw,car.groundRoll)).setPosition(x,y,z)
      mesh.setMatrixAt(count,matrix)
      lamps.setXYZW(count++,car.spec.width*.39,car.spec.length*.5,strength,car.braking?1:0)
    },
    finish(wet,warm){
      patches.finish()
      rain.value=wet?1:0
      mesh.visible=warm||count>0
      mesh.count=count
      replacePrefix(lamps,count)
      replacePrefix(mesh.instanceMatrix,count)
      count=0
    }
  }
}

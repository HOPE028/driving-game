import {BufferAttribute,DynamicDrawUsage,InstancedBufferAttribute,Vector3} from './vendor/three.core.min.js'
import {replacePrefix} from './buffer-updates.js'

// Hub positions from supplied-sti, supplied-s13 and supplied-wheels in the
// phone exports' frame (-Z forward). The visible tire radius can differ
// slightly from the physics model's loaded rolling radius.
const hubs={
  // front and rear half tracks, height, half wheelbase
  sti:[.7455,.748,.317,1.27],
  s13:[.7354,.7354,.3011,1.23975],
  r35:[.8,.8,.354,1.39]
}

// The exporter grouped triangles by material, sometimes all four rims
// together. Some of those materials are also used on the body. Only rig
// primitives lying entirely within the four wheel envelopes. The node's
// translation and uniform scale unpack its quantized local coordinates.
function pivots(node,spec){
  const [front,rear,y,z]=hubs[spec.id]
  const p=node.geometry.attributes.position,point=new Vector3()
  const radiusSq=(spec.wheelRadius+.03)**2
  let low=Infinity,high=-Infinity
  for(let i=0;i<p.count;i++){
    point.fromBufferAttribute(p,i).applyMatrix4(node.matrixWorld)
    const offset=Math.abs(point.z)-z
    if(Math.abs(Math.abs(point.x)-(point.z<0?front:rear))>.17||
      (point.y-y)**2+offset**2>radiusSq)return null
    low=Math.min(low,offset)
    high=Math.max(high,offset)
  }
  // Only the fixed brake calipers sit entirely to one side of the axle.
  // They steer with the hub but never rotate through the rim.
  const rolling=low<0&&high>0
  const local=node.matrixWorld.clone().invert()
  const data=new BufferAttribute(new Float32Array(p.count*4),4)
  for(let i=0;i<p.count;i++){
    point.fromBufferAttribute(p,i).applyMatrix4(node.matrixWorld)
    const steer=point.z<0
    point.set(Math.sign(point.x)*(steer?front:rear),y,steer?-z:z).applyMatrix4(local)
    data.setXYZW(i,point.x,point.y,point.z,(steer?1:-1)*(rolling?1:.5))
  }
  return data
}

// Apply steer about Y after spin about X. A shared per-car pose and a
// per-vertex hub keep the original instance count, normals and UVs.
function turnWheels(shader){
  shader.vertexShader=`
    attribute vec4 wheelHub;
    attribute vec4 wheelPose;
  `+shader.vertexShader.replace('#include <beginnormal_vertex>',`
    #include <beginnormal_vertex>
    vec2 turnX=abs(wheelHub.w)>.75?wheelPose.xy:vec2(1.,0.);
    vec2 turnY=wheelHub.w>0.?wheelPose.zw:vec2(1.,0.);
    mat3 wheelBasis=mat3(
      turnY.x,0.,-turnY.y,
      turnY.y*turnX.y,turnX.x,turnY.x*turnX.y,
      turnY.y*turnX.x,-turnX.y,turnY.x*turnX.x
    );
    objectNormal=wheelBasis*objectNormal;
    #ifdef USE_TANGENT
      objectTangent=wheelBasis*objectTangent;
    #endif
  `).replace('#include <begin_vertex>',`
    #include <begin_vertex>
    transformed=wheelHub.xyz+wheelBasis*(transformed-wheelHub.xyz);
  `)
}

export function trafficWheels(spec,capacity){
  const poses=new InstancedBufferAttribute(new Float32Array(capacity*4),4).setUsage(DynamicDrawUsage)
  const materials=new Map()
  return {
    bind(node){
      const points=pivots(node,spec)
      if(!points)return
      // The STI reuses the same brake geometry on both axles. Their
      // packed hub coordinates and steering flags must stay independent.
      if(node.geometry.attributes.wheelHub)node.geometry=node.geometry.clone()
      const {geometry,material}=node
      geometry.setAttribute('wheelHub',points)
      geometry.setAttribute('wheelPose',poses)
      if(!materials.has(material)){
        const copy=material.clone()
        copy.onBeforeCompile=turnWheels
        materials.set(material,copy)
      }
      node.material=materials.get(material)
    },
    write(i,spin,steer){
      poses.setXYZW(i,Math.cos(spin),Math.sin(spin),Math.cos(steer),Math.sin(steer))
    },
    finish(count){replacePrefix(poses,count)}
  }
}

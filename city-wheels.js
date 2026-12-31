import {BufferAttribute,DynamicDrawUsage,InstancedBufferAttribute,Vector3} from './vendor/three.core.min.js'
import {replacePrefix} from './buffer-updates.js'

// Axle pivots from the imported wheel assemblies, in the exterior
// exports' frame (-Z forward). Use the visible sidewall centre, not
// the tire's loaded radius or the nominal track in the handling spec.
// Each axle stores [half track, height, distance from the car origin].
const hubs={
  sti:       [[.7455,.317,1.27],[.748,.317,1.27]],
  s13:       [[.7354,.3011,1.23975],[.7354,.3011,1.23975]],
  r35:       [[.8,.354,1.39],[.8,.354,1.39]],
  raptor:    [[.936,.436,1.7045],[.936,.436,1.7045]],
  gt3rs:     [[.804,.352,1.226],[.787,.371,1.226]],
  countach:  [[.872,.351,1.410],[.863,.372,1.409]],
  aventador: [[.898,.313,1.343],[.917,.373,1.343]],
  laferrari: [[.858,.333,1.321],[.852,.351,1.321]]
}

// Same FR, FL, RR, RL ordering as the player's tire contacts.
export function trafficFootprint(spec){
  return (spec.hubs??hubs[spec.id]).flatMap(([half,,offset],axle)=>{
    const along=axle?-offset:offset
    return [{across:half,along},{across:-half,along}]
  })
}

// The exterior exporter batches some wheels and stationary trim into
// the same material. For these meshes keep a complete connected island
// stationary if even one of its vertices reaches outside the tire.
const mixed={
  countach:['Silver','Source12'],
  aventador:['Source1','Dark'],
  laferrari:['Metal','Dark']
}
export function separateWheels(index,weights){
  const parent=Uint32Array.from({length:weights.count},(_,i)=>i)
  function root(i){
    while(parent[i]!==i)i=parent[i]=parent[parent[i]]
    return i
  }
  for(let i=0;i<index.length;i+=3){
    const a=root(index[i])
    parent[root(index[i+1])]=a
    parent[root(index[i+2])]=a
  }
  for(let i=0;i<parent.length;i++)if(!weights.getW(i))weights.setW(root(i),0)
  let any=false
  for(let i=0;i<parent.length;i++){
    if(!weights.getW(root(i)))weights.setXYZW(i,0,0,0,0)
    else any=true
  }
  return any
}

function pivots(node,spec){
  const axles=hubs[spec.id]
  if(!axles)return null
  const name=node.material.name
  const shared=mixed[spec.id]?.includes(name)
  const p=node.geometry.attributes.position,point=new Vector3()
  const data=new BufferAttribute(new Float32Array(p.count*4),4)
  const local=node.matrixWorld.clone().invert()
  const width=spec.id==='countach'||spec.id==='aventador'||spec.id==='gt3rs'?.20:.176
  let low=Infinity,high=-Infinity
  for(let i=0;i<p.count;i++){
    point.fromBufferAttribute(p,i).applyMatrix4(node.matrixWorld)
    const steer=point.z<0
    const [x,y,z]=axles[steer?0:1]
    const offset=Math.abs(point.z)-z
    const radius=y+(shared?0:.019)
    if(Math.abs(Math.abs(point.x)-x)>width||(point.y-y)**2+offset**2>radius*radius){
      if(shared)continue
      return null
    }
    low=Math.min(low,offset)
    high=Math.max(high,offset)
    point.set(Math.sign(point.x)*x,y,steer?-z:z).applyMatrix4(local)
    data.setXYZW(i,point.x,point.y,point.z,steer?1:-1)
  }
  if(shared&&!separateWheels(node.geometry.index.array,data))return null
  // Some calipers extend across the axle. Respect the supplied role even
  // when a simple front/back test would tag the whole caliper as a rim.
  if(name==='Caliper'||spec.id==='gt3rs'&&name==='Source22'||low>=0||high<=0){
    for(let i=0;i<p.count;i++)data.setW(i,.5*data.getW(i))
  }
  return data
}

// Apply steer about Y after spin about X. A shared per-car pose and a
// per-vertex hub keep the original instance count, normals and UVs.
export function turnWheels(shader){
  shader.vertexShader=`
    attribute vec4 wheelHub;
    attribute vec4 wheelPose;
  `+shader.vertexShader.replace('#include <uv_vertex>',`
    #include <uv_vertex>
    // Unlit reflection materials can skip the entire normal block.
    vec2 turnX=abs(wheelHub.w)>.75?wheelPose.xy:vec2(1.,0.);
    vec2 turnY=wheelHub.w>0.?wheelPose.zw:vec2(1.,0.);
    mat3 wheelBasis=mat3(
      turnY.x,0.,-turnY.y,
      turnY.y*turnX.y,turnX.x,turnY.x*turnX.y,
      turnY.y*turnX.x,-turnX.y,turnY.x*turnX.x
    );
  `).replace('#include <beginnormal_vertex>',`
    #include <beginnormal_vertex>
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

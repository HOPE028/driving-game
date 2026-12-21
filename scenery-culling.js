import {Box3,Frustum,Matrix4,Vector3} from './vendor/three.core.min.js'

// Keep the authored order, shared vertices and original indices. Blocks
// follow the road or building order, with 256 triangles per bounding box.
const blockSize=256*3
// In the camera sweep, requiring a gap of 1,536 triangles roughly halved
// the extra draws compared with splitting at 768 triangles.
const minGap=6*blockSize
const sections=new WeakMap()

function bounds(geometry,motion=0){
  const {index,attributes:{position}}=geometry
  const data=new Float64Array(6*Math.ceil(index.count/blockSize))
  const box=new Box3(),point=new Vector3()
  for(let start=0,i=0;start<index.count;start+=blockSize,i+=6){
    box.makeEmpty()
    const end=Math.min(start+blockSize,index.count)
    for(let j=start;j<end;j++)box.expandByPoint(point.fromBufferAttribute(position,index.getX(j)))
    // Leave a margin for float projection at the far end of the circuit.
    box.expandByScalar(.02+motion)
    box.min.toArray(data,i)
    box.max.toArray(data,i+3)
  }
  return {data,count:index.count}
}

// Only tiles crossing a clip plane can benefit from a finer test.
// Three rejects tiles outside the view and draws fully enclosed ones.
function crossesBoundary(planes,{center,radius}){
  let crossing=false
  for(const plane of planes){
    const distance=plane.distanceToPoint(center)
    if(distance < -radius)return false
    if(distance < radius)crossing=true
  }
  return crossing
}

// As in Frustum.intersectsBox, test the farthest corner along each
// normal. The six doubles for a block store its minimum and maximum.
function intersects(planes,data,i){
  for(let n=0;n<planes.length;n++){
    const {normal:{x,y,z},constant}=planes[n]
    if(x*data[i+(x>0?3:0)]+y*data[i+(y>0?4:1)]+z*data[i+(z>0?5:2)]+constant<0)return false
  }
  return true
}

// Skip only whole blocks outside a clip plane. Include short gaps to
// avoid turning small pieces of an otherwise continuous strip into draws.
function visibleGroups({data,count},planes,groups,pool,hidden,box){
  let used=0,end=-Infinity,group
  for(let i=0,start=0;i<data.length;i+=6,start+=blockSize){
    if(!intersects(planes,data,i))continue
    if(hidden){
      box.min.fromArray(data,i)
      box.max.fromArray(data,i+3)
      if(hidden(box))continue
    }
    if(start-end>=minGap){
      group=pool[used]??={materialIndex:0}
      group.start=start
      groups[used++]=group
    }
    end=Math.min(start+blockSize,count)
    group.count=end-group.start
  }
  groups.length=used
}

// Streamed blocks come and go. Keep this small record with its tile so
// it leaves with the geometry, without a second list of resident meshes.
export function scenerySections(mesh){
  const {geometry:g,material}=mesh
  // Leave transparent batches intact for identical blending. The flags
  // and observation wheel use material callbacks to animate vertices.
  if(!g?.index||g.index.count<9*blockSize||material.transparent||material.userData.vertexMotion||
    Object.hasOwn(material,'onBeforeRender'))return
  let blocks=sections.get(g)
  if(!blocks)sections.set(g,blocks=bounds(g,material.userData.motionMargin))
  return {mesh,blocks,materials:[material],groups:[],pool:[],original:g.groups}
}

// Install after weather. Its nested reflection render finishes before we
// select the main view, so mirror and screen can share the same geometry.
export function cullScenery(scene,roots,selectInstances){
  const batches=[],selected=[],frustum=new Frustum(),matrix=new Matrix4()
  for(const root of roots)root?.traverse(mesh=>{
    const batch=scenerySections(mesh)
    if(batch)batches.push(batch)
  })
  const box=new Box3()
  function clip(batch,hidden){
    const {mesh,blocks,groups,pool,materials}=batch
    visibleGroups(blocks,frustum.planes,groups,pool,hidden,box)
    if(groups.length===1&&groups[0].count===mesh.geometry.index.count)return
    selected.push(batch)
    mesh.geometry.groups=groups
    mesh.material=materials
  }
  const before=scene.onBeforeRender,after=scene.onAfterRender
  function select(renderer,active,camera,target){
    before.call(this,renderer,active,camera,target)
    frustum.setFromProjectionMatrix(matrix.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse))
    selectInstances?.(frustum,camera,clip)
    for(const batch of batches){
      const {mesh}=batch
      if(mesh.layers.test(camera.layers)&&crossesBoundary(frustum.planes,mesh.geometry.boundingSphere))clip(batch)
    }
  }
  function restore(...args){
    // Restore the whole surface for raycasts and weather changes between draws.
    for(const {mesh,materials,original} of selected){
      mesh.material=materials[0]
      mesh.geometry.groups=original
    }
    selected.length=0
    after.apply(this,args)
  }
  scene.onBeforeRender=select
  scene.onAfterRender=restore
  return ()=>{
    // A longer-lived observer may have wrapped a hook after the circuit
    // loaded. Release the old meshes without removing that observer.
    batches.length=selected.length=0
    selectInstances=undefined
    if(scene.onBeforeRender===select)scene.onBeforeRender=before
    if(scene.onAfterRender===restore)scene.onAfterRender=after
  }
}

import {Box3,Frustum,Matrix4,Sphere,Vector3} from './vendor/three.core.min.js'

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

// Packed furniture has four consecutive vertices per pair of triangles.
// Compute both levels of bounds in one pass over the uploaded floats.
export function boundQuadSections(g){
  const p=g.attributes.position.array,count=g.index.count
  const box=g.boundingBox=new Box3()
  const data=new Float64Array(6*Math.ceil(count/blockSize))
  for(let j=0,i=0;j<p.length;i+=6){
    let x=Infinity,y=Infinity,z=Infinity,X=-Infinity,Y=-Infinity,Z=-Infinity
    const end=Math.min(j+2*blockSize,p.length)
    for(;j<end;j+=3){
      x=Math.min(x,p[j])
      y=Math.min(y,p[j+1])
      z=Math.min(z,p[j+2])
      X=Math.max(X,p[j])
      Y=Math.max(Y,p[j+1])
      Z=Math.max(Z,p[j+2])
    }
    box.min.set(Math.min(x,box.min.x),Math.min(y,box.min.y),Math.min(z,box.min.z))
    box.max.set(Math.max(X,box.max.x),Math.max(Y,box.max.y),Math.max(Z,box.max.z))
    data[i]=x-.02
    data[i+1]=y-.02
    data[i+2]=z-.02
    data[i+3]=X+.02
    data[i+4]=Y+.02
    data[i+5]=Z+.02
  }
  g.boundingSphere=box.getBoundingSphere(new Sphere())
  if(count>=9*blockSize)sections.set(g,{data,count})
}

// Three rejects tiles outside the view. Only check enclosed tiles when
// a solid wall might also hide a section inside the frustum.
function needsClipping(planes,{center,radius},covered){
  let crossing=covered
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

function visibleBlock(planes,data,i,hidden,box){
  if(!intersects(planes,data,i))return false
  if(!hidden)return true
  box.min.fromArray(data,i)
  box.max.fromArray(data,i+3)
  return !hidden(box)
}

// Two visible blocks with a gap smaller than minGap share a draw.
// Probe the farthest possible neighbour first. Once it passes, all the
// blocks in between will be drawn anyway. Never retest a failed probe.
function visibleGroups({data,count},planes,groups,pool,hidden,box){
  const stride=6,reach=stride*(minGap/blockSize)
  let used=0
  for(let i=0;i<data.length;i+=stride){
    if(!visibleBlock(planes,data,i,hidden,box))continue
    const group=pool[used]??={materialIndex:0}
    groups[used++]=group
    group.start=i/stride*blockSize
    let end=i
    while(i+stride<data.length){
      const limit=Math.min(end+reach,data.length-stride)
      let next=limit
      while(next>i&&!visibleBlock(planes,data,next,hidden,box))next-=stride
      const gap=next<=i
      i=limit
      if(gap)break
      end=next
    }
    group.count=Math.min((end/stride+1)*blockSize,count)-group.start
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
  // The selector can also be a garden's camera callback. Pass named
  // helpers so mesh clipping can never be mistaken for crown occlusion.
  const helpers={clip}
  const before=scene.onBeforeRender,after=scene.onAfterRender
  function select(renderer,active,camera,target){
    before.call(this,renderer,active,camera,target)
    frustum.setFromProjectionMatrix(matrix.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse))
    selectInstances?.(frustum,camera,helpers)
    for(const batch of batches){
      const {mesh}=batch
      if(mesh.layers.test(camera.layers)&&needsClipping(frustum.planes,mesh.geometry.boundingSphere,!!helpers.hiddenBox))
        clip(batch,helpers.hiddenBox)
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
    selectInstances=helpers.hiddenBox=helpers.hiddenCrown=undefined
    if(scene.onBeforeRender===select)scene.onBeforeRender=before
    if(scene.onAfterRender===restore)scene.onAfterRender=after
  }
}

// The FBX axes, in the chassis frame, have already been turned to face +Z.
// Match the imported axle spacing and the cab height to the simulation.
import * as T from 'three'

export function fit(g){
  return g.scale(.00996,.00995,.00999).translate(0,.643,-.221)
}

// Sketchfab exported each assembly with a single neutral finish. Split
// at the source mesh seams so paint, lenses and trim keep their contours.
export function sections(g,classify){
  const {position,normal}=g.attributes,indices=g.index.array
  const parent=new Uint32Array(position.count)
  for(let i=0;i<parent.length;i++)parent[i]=i
  function root(i){
    while(parent[i]!==i)i=parent[i]=parent[parent[i]]
    return i
  }
  for(let i=0;i<indices.length;i+=3){
    const a=root(indices[i])
    parent[root(indices[i+1])]=a
    parent[root(indices[i+2])]=a
  }
  const components=new Map(),v=new T.Vector3()
  for(let i=0;i<indices.length;i+=3){
    const id=root(indices[i])
    if(!components.has(id))components.set(id,{start:i/3,box:new T.Box3()})
    const part=components.get(id)
    for(let k=i;k<i+3;k++)part.box.expandByPoint(v.fromBufferAttribute(position,indices[k]))
  }
  const groups=new Map()
  for(const part of components.values()){
    const key=classify(part.start,part.box)
    if(!key)continue
    if(!groups.has(key))groups.set(key,{p:[],n:[],idx:[]})
    part.group=groups.get(key)
  }
  const vertex=new Uint32Array(position.count)
  for(let i=0;i<indices.length;i++){
    const j=indices[i],group=components.get(root(j)).group
    if(!group)continue
    const {p,n,idx}=group
    if(!vertex[j]){
      p.push(position.getX(j),position.getY(j),position.getZ(j))
      n.push(normal.getX(j),normal.getY(j),normal.getZ(j))
      vertex[j]=p.length/3
    }
    idx.push(vertex[j]-1)
  }
  for(const [key,{p,n,idx}] of groups){
    const geometry=new T.BufferGeometry().setIndex(idx)
    geometry.setAttribute('position',new T.Float32BufferAttribute(p,3))
    geometry.setAttribute('normal',new T.Float32BufferAttribute(n,3))
    groups.set(key,geometry)
  }
  return groups
}

import {StaticDrawUsage,Uint16BufferAttribute} from './vendor/three.core.min.js'

// These two rig adapters already discard the exporter's UVs and the
// truck's vertex colours. Omit them from the parser's local mesh list so
// GLTFLoader never copies the unused buffer views from the binary chunk.
export function skipUnusedChannels(loader,{rig}){
  if(rig!=='sketchfab-raptor'&&rig!=='sketchfab-f1')return
  loader.register(({json})=>({
    name:'UnusedRigChannels',
    beforeRoot(){
      if(json.textures?.length)return
      for(const mesh of json.meshes)for(const {attributes} of mesh.primitives){
        delete attributes.TEXCOORD_0
        if(rig==='sketchfab-raptor'){
          delete attributes.COLOR_0
          for(let i=1;i<=9;i++)delete attributes['TEXCOORD_'+i]
        }
      }
    }
  }))
}

// Several imported meshes have wide indices even for small parts.
// A 16-bit draw reserves 65535 for primitive restart.
export function compactIndices(geometry){
  const {index,attributes}=geometry
  if(index?.array instanceof Uint32Array&&index.usage===StaticDrawUsage&&attributes.position.count<=65535)
    geometry.setIndex(new Uint16BufferAttribute(index.array,1))
}

function sameData(a,b){
  if(a===b)return true
  if(!a||!b||a.constructor!==b.constructor||a.itemSize!==b.itemSize||a.normalized!==b.normalized||a.gpuType!==b.gpuType||
    a.offset!==b.offset||a.data?.stride!==b.data?.stride)return false
  const x=a.array,y=b.array
  if(x.constructor!==y.constructor||x.byteLength!==y.byteLength)return false
  const left=new Uint8Array(x.buffer,x.byteOffset,x.byteLength)
  const right=new Uint8Array(y.buffer,y.byteOffset,y.byteLength)
  for(let i=0;i<left.length;i++)if(left[i]!==right[i])return false
  return true
}

function identical(g,source){
  const keys=Object.keys(g.attributes)
  return keys.length===Object.keys(source.attributes).length&&sameData(g.index,source.index)&&
    keys.every(key=>sameData(g.attributes[key],source.attributes[key]))
}

export function cabinPart(name){
  return name.startsWith('Interior_')||name.startsWith('Steer_')
}

// Original seats and trim visible through the glass, even for opponents.
export function fixedTrim(name){
  return name==='Interior_24'||name==='Interior_26'||name==='Interior_30'||name==='Interior_Seats'
}

// Multiplayer opponents always use the exterior view. Leave the hierarchy
// intact and skip only hidden leaf meshes, before the parser decodes their
// images. Glass and wheel meshes also contribute to pass-through ghosts.
export function skipRivalCabin(loader,partName=name=>name){
  loader.register(({json})=>({
    name:'RivalExterior',
    beforeRoot(){
      for(const node of json.nodes){
        if(node.mesh==null||!node.name||node.children?.length)continue
        const name=partName(node.name)
        if(!cabinPart(name)||fixedTrim(name)||name.includes('Wheel'))continue
        const parts=json.meshes[node.mesh].primitives
        if(parts.length===1&&json.materials?.[parts[0].material]?.name!=='Glass')delete node.mesh
      }
    }
  }))
}

// Match immutable chassis and hub parts at load time. Keep materials,
// body damage, spin and suspension local to each vehicle.
const sets=new WeakMap(),skins=new WeakMap()
function fixed(item){
  if(!item.isMesh||item.isInstancedMesh||item.isSkinnedMesh)return false
  const g=item.geometry
  if(g.groups.length||g.drawRange.start||g.drawRange.count!==Infinity||
    Object.keys(g.morphAttributes).length||g.index&&g.index.usage!==StaticDrawUsage)return false
  return Object.values(g.attributes).every(a=>(a.data??a).usage===StaticDrawUsage)
}

export function rigGeometry(spec,wheels,chassis,panels=[]){
  const meshes=[]
  for(const {hub} of wheels)hub.traverse(item=>{if(fixed(item))meshes.push(item)})
  for(const item of chassis.children){
    if(!item.name.startsWith('Body_')&&!fixedTrim(item.name))continue
    if(!panels.includes(item)&&fixed(item))meshes.push(item)
  }
  return retain(sets,spec,meshes)
}

// Multiplayer sends motion and braking, but no damage to body panels.
// Only opponents can share those surfaces with each other.
export function rivalPanels(spec,panels){
  return retain(skins,spec,panels.filter(fixed))
}

function retain(cache,spec,meshes){
  if(!meshes.length)return
  let set=cache.get(spec)
  if(!set){
    const parts=meshes.map(m=>m.geometry)
    set={users:0,parts,geometries:new Set(parts)}
    cache.set(spec,set)
  }else{
    if(set.parts.length!==meshes.length||!meshes.every((m,i)=>identical(m.geometry,set.parts[i])))return
    meshes.forEach((m,i)=>{m.geometry=set.parts[i]})
  }
  set.users++
  return {
    geometries:set.geometries,
    dispose(){
      if(!set)return
      if(--set.users===0){
        cache.delete(spec)
        for(const geometry of set.geometries)geometry.dispose()
      }
      set=null
    }
  }
}

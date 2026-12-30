import * as T from 'three'
import {GLTFLoader} from './vendor/loaders/GLTFLoader.js'
import {actors,fingers} from './gotham-skeleton.js'

function blend(a,b,x){
  const t=Math.max(0,Math.min(1,(x-a)/(b-a)))
  return t*t*(3-2*t)
}

// Isolate the arms below the elbow by connectivity, not by a plane
// through the jacket. Weld UV seams for this test only. That keeps the
// sleeves, wrists and fingertips attached even on a wide coat.
function sleeves(g,seam,shoulder,hip){
  const p=g.attributes.position,ids=g.index.array
  const parent=new Int32Array(p.count).fill(-1)
  const weld=new Uint32Array(p.count)
  const points=new Map()
  function group(i){
    let j=i
    while(parent[j]!==j)j=parent[j]
    while(parent[i]!==j){const k=parent[i];parent[i]=j;i=k}
    return j
  }
  for(let i=0;i<p.count;i++){
    const key=Math.round(p.getX(i)*10000)+16384*(Math.round(p.getY(i)*10000)+16384*Math.round(p.getZ(i)*10000))
    weld[i]=points.get(key)??i
    if(weld[i]===i)points.set(key,i)
    if(p.getY(weld[i])<=seam)parent[i]=weld[i]
  }
  for(let i=0;i<ids.length;i+=3){
    for(let k=0;k<3;k++){
      const a=ids[i+k],b=ids[i+(k+1)%3]
      if(parent[a]>=0&&parent[b]>=0)parent[group(a)]=group(b)
    }
  }
  const arms=new Set()
  for(let i=0;i<p.count;i++){
    if(parent[i]!==-1&&Math.abs(p.getX(i))>.238&&p.getY(i)>.76&&p.getY(i)<.96)arms.add(group(i))
  }
  // Spread each sleeve's influence along the garment surface. A hand
  // next to a trouser pocket can then lift without raising the pocket.
  const weight=new Float32Array(p.count)
  const degree=new Uint16Array(p.count),sum=new Float32Array(p.count)
  const edge=new Uint32Array(ids.length*2)
  let count=0
  for(let i=0;i<p.count;i++){
    const x=Math.abs(p.getX(i)),y=p.getY(i)
    weight[i]=parent[i]>=0?Number(arms.has(group(i))):
      blend(shoulder.x-.09,shoulder.x+.015,x)*blend(shoulder.y+.035,shoulder.y-.054,y)
  }
  for(let i=0;i<ids.length;i++){
    const a=weld[ids[i]],b=weld[ids[i%3===2?i-2:i+1]]
    if(p.getY(a)<hip+.025||p.getY(a)>shoulder.y+.04)continue
    edge[count++]=a
    edge[count++]=b
    degree[a]++
  }
  for(let pass=0;pass<36;pass++){
    sum.fill(0)
    for(let i=0;i<count;i+=2)sum[edge[i]]+=weight[edge[i+1]]
    for(let i=0;i<p.count;i++)if(degree[i])weight[i]=sum[i]/degree[i]
  }
  return i=>weight[weld[i]]
}

// The two trouser legs join at a different height on every mesh. Taper
// the inner seam into the pelvis, leaving the lower legs free to swing.
function inseam(g){
  const p=g.attributes.position,ids=g.index.array
  let height=1
  for(let i=0;i<ids.length;i+=3){
    const a=ids[i],b=ids[i+1],c=ids[i+2]
    const side=p.getX(a)>0
    if((p.getX(b)>0)!==side||(p.getX(c)>0)!==side){
      height=Math.min(height,p.getY(a),p.getY(b),p.getY(c))
    }
  }
  return height
}

// Store two adjacent bones and their blend. Thick sleeves need a small
// region of three-way blending into the torso at the armpit as well.
export function bindCharacter(g,{bind,seam,grip}){
  g.computeBoundingBox()
  const box=g.boundingBox
  g.translate(-.5*(box.min.x+box.max.x),-box.min.y,-.5*(box.min.z+box.max.z))
  const scale=1.8/(box.max.y-box.min.y)
  g.scale(scale,scale,scale)
  const shoulder=bind[2],elbow=bind[3],hip=bind[5].y
  const spread=bind[4].x>.4
  const p=g.attributes.position,arms=spread?null:sleeves(g,seam,shoulder,hip)
  const slope=(elbow.x-shoulder.x)/(shoulder.y-elbow.y)
  const along=1/Math.hypot(1,slope)
  const join=inseam(g)
  const bones=new T.BufferAttribute(new Float32Array(p.count*4),4)
  for(let i=0;i<p.count;i++){
    const y=p.getY(i),x=Math.abs(p.getX(i)),side=p.getX(i)>0?2:7
    if(y>shoulder.y+.035){
      bones.setXYZ(i,0,1,blend(shoulder.y+.035,shoulder.y+.127,y))
      continue
    }
    if(grip&&p.getX(i)>.37&&y<grip[0].y+.018){
      const lower=blend(.018,-.018,y-grip[1].y)
      if(lower>0)bones.setXYZ(i,fingers,fingers+1,lower)
      else bones.setXYZ(i,3,fingers,blend(.018,-.018,y-grip[0].y))
      continue
    }
    if(y>.67){
      // The A-poses have enough space between arm and torso to follow
      // a sloping shoulder line without a connectivity pass.
      const edge=shoulder.x-.013+(1.26-y)*.32
      const amount=spread?blend(edge-.054,edge+.052,x)*blend(shoulder.y+.035,shoulder.y-.054,y):arms(i)
      if(amount>0){
        const lower=blend(-.09,.09,(elbow.y-y+slope*(x-elbow.x))*along)
        bones.setXYZW(i,side,side+1,lower,1-amount)
        continue
      }
    }
    if(y>bind[6].y+.11){
      const inside=blend(.078,0,x)*blend(join-.128,join,y)
      bones.setXYZ(i,0,side+2,blend(hip+.025,hip-.145,y)*(1-inside))
    }else if(y>.235){
      bones.setXYZ(i,side+2,side+3,blend(bind[6].y+.11,bind[6].y-.097,y))
    }else{
      bones.setXYZ(i,side+3,side+4,blend(.181,.076,y))
    }
  }
  g.setAttribute('joints',bones)
  return g
}

// Coarser meshes reuse the source UVs, silhouette and bend weights.
// Sample albedo at the clustered vertices to avoid interpolating UVs
// across different islands of the shirt, face and shoes.
export function crowdShape(g,density,textured=false){
  const {position,normal,joints,uv}=g.attributes
  const cell=new Map(),vertices=[],remap=new Uint32Array(position.count)
  let p=[],n=[],skin=[]
  const st=[],indices=[],ix=g.index.array
  const islands=textured?[]:null,source=[]
  for(let i=0;i<position.count;i++){
    const x=position.getX(i),y=position.getY(i),z=position.getZ(i)
    const part=joints.getW(i)>.5?0:joints.getZ(i)>.5?joints.getY(i):joints.getX(i)
    // Keep eyes, mouth and hairline resolved during the close handover.
    const k=textured&&y>1.46?density*2.25:density
    const key=Math.round(x*k)+512*(Math.round(y*k)+512*(Math.round(z*k)+512*part))
    let j=cell.get(key)
    if(j==null){
      j=vertices.length
      cell.set(key,j)
      vertices.push(0)
      p.push(0,0,0);n.push(0,0,0)
      skin.push(joints.getX(i),joints.getY(i),joints.getZ(i),joints.getW(i))
      if(!textured)st.push(uv.getX(i),uv.getY(i))
    }
    if(islands){
      // The middle distance on dense models still uses per-pixel
      // textures. Split a vertex at UV seams, keeping the same position
      // and skin weights on either side so moving limbs stay watertight.
      const u=uv.getX(i),v=uv.getY(i)
      const charts=islands[j]??=[]
      let chart=charts.find(c=>Math.abs(c.u-u)<.045&&Math.abs(c.v-v)<.045)
      if(!chart){
        chart={u,v,index:source.length,count:0}
        source.push(j)
        st.push(0,0)
        charts.push(chart)
      }
      const weight=1/++chart.count
      st[chart.index*2]+=(u-st[chart.index*2])*weight
      st[chart.index*2+1]+=(v-st[chart.index*2+1])*weight
      remap[i]=chart.index
    }else remap[i]=j
    vertices[j]++
    for(let k=0;k<3;k++){
      p[j*3+k]+=position.getComponent(i,k)
      n[j*3+k]+=normal.getComponent(i,k)
    }
  }
  for(let i=0;i<p.length;i++)p[i]/=vertices[Math.floor(i/3)]
  if(textured){
    function split(a,size){
      const buffer=new Float32Array(source.length*size)
      for(let i=0;i<buffer.length;i++)buffer[i]=a[size*source[Math.floor(i/size)]+i%size]
      return buffer
    }
    p=split(p,3);n=split(n,3);skin=split(skin,4)
  }
  for(let i=0;i<ix.length;i+=3){
    const a=remap[ix[i]],b=remap[ix[i+1]],c=remap[ix[i+2]]
    if(textured&&(source[a]===source[b]||source[b]===source[c]||source[a]===source[c]))continue
    if(a!==b&&b!==c&&a!==c)indices.push(a,b,c)
  }
  const shape=new T.BufferGeometry()
  shape.setIndex(indices)
  shape.setAttribute('position',new T.Float32BufferAttribute(p,3))
  shape.setAttribute('normal',new T.Float32BufferAttribute(n,3))
  shape.setAttribute('joints',new T.Float32BufferAttribute(skin,4))
  shape.setAttribute('uv',new T.Float32BufferAttribute(st,2))
  shape.normalizeNormals()
  return shape
}

// The close pass can resolve the original skin and cloth surfaces.
// Downsample during decode and omit the extra maps on Performance.
async function readMap(parser,slot,size,srgb=false){
  const {textures,images}=parser.json
  const source=images[textures[slot.index].source]
  const bytes=await parser.getDependency('bufferView',source.bufferView)
  const blob=new Blob([bytes],{type:source.mimeType})
  const options={resizeWidth:size,resizeHeight:size,resizeQuality:'high'}
  if(!srgb)options.colorSpaceConversion='none'
  const map=new T.Texture(await createImageBitmap(blob,options))
  map.flipY=false
  if(srgb)map.colorSpace=T.SRGBColorSpace
  map.needsUpdate=true
  return map
}

export async function loadCharacters(max){
  const loader=new GLTFLoader().register(parser=>({
    name:'Pedestrian clothing',
    async loadMaterial(index){
      const {pbrMetallicRoughness:pbr,normalTexture}=parser.json.materials[index]
      const [map,normalMap,roughnessMap]=await Promise.all([
        readMap(parser,pbr.baseColorTexture,max?1024:512,true),
        max&&normalTexture?readMap(parser,normalTexture,768):null,
        max?readMap(parser,pbr.metallicRoughnessTexture,384):null
      ])
      return new T.MeshStandardMaterial({map,normalMap,roughnessMap})
    }
  }))
  const results=await Promise.allSettled(actors.filter(actor=>max||!actor.detailed).map(async actor=>{
    const {scene}=await loader.loadAsync('./models/gotham/people/'+actor.id+'.glb')
    const {geometry,material}=scene.children[0]
    const near=bindCharacter(geometry,actor)
    const {map,normalMap,roughnessMap}=material
    const shapes=[actor.detailed?crowdShape(near,48,true):near,crowdShape(near,21),crowdShape(near,9)]
    return {actor,map,normalMap,roughnessMap,shapes,portrait:actor.detailed?near:null}
  }))
  const ready=[]
  for(const result of results){
    if(result.status==='fulfilled')ready.push(result.value)
    else console.warn('Gotham pedestrian could not load',result.reason)
  }
  return ready
}

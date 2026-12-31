import * as T from 'three'
import {streetLoader} from './gotham-models.js'
import {motorFinish} from './gotham-motor-finish.js'
import {packedFleet} from './city-fleet-detail.js'

// Only decode the diffuse sheets we actually use. Source files can also
// contain floor shadows, interiors and large sets of offline render maps.
export async function readCoach(source){
  const loader=streetLoader()
  const {scene,parser}=await (typeof source==='string'?
    loader.loadAsync('./models/gotham/'+source+'.glb'):loader.parseAsync(source,''))
  scene.updateMatrixWorld(true)
  const parts=[]
  scene.traverse(node=>{if(node.isMesh)parts.push(node)})
  return {parts,parser}
}

export async function swatches(parser,index,limit,keep=false){
  const data=parser.json
  const image=data.images[data.textures[index].source]
  const bytes=await parser.getDependency('bufferView',image.bufferView)
  const bitmap=await createImageBitmap(new Blob([bytes],{type:image.mimeType}))
  const canvas=document.createElement('canvas')
  const scale=Math.min(1,limit/Math.max(bitmap.width,bitmap.height))
  const w=canvas.width=Math.round(bitmap.width*scale)
  const h=canvas.height=Math.round(bitmap.height*scale)
  const ctx=canvas.getContext('2d')
  ctx.drawImage(bitmap,0,0,w,h)
  bitmap.close()
  const pixels=ctx.getImageData(0,0,w,h).data
  const map=keep?new T.CanvasTexture(canvas):null
  if(map){
    map.colorSpace=T.SRGBColorSpace
    map.wrapS=map.wrapT=T.RepeatWrapping
    map.flipY=false
    map.anisotropy=4
  }
  return {map,at(u,v){
    const i=(Math.floor((u-Math.floor(u))*w)+Math.floor((v-Math.floor(v))*h)*w)*4
    return (pixels[i]<<16)+(pixels[i+1]<<8)+pixels[i+2]
  }}
}

export function frame(x,y,z,sx=1,sy=sx,sz=sx){
  return new T.Matrix4().makeScale(sx,sy,sz).multiply(new T.Matrix4().makeTranslation(-x,-y,-z))
}

// Rotate from the model's survey coordinates into the same -Z chassis
// frame used by traffic lights, impact deformation and suspension.
export function panel(node,fit,finish,tint=0xffffff,hub=null){
  const matrix=new T.Matrix4().multiplyMatrices(fit,node.matrixWorld)
  const g=node.geometry.clone().applyMatrix4(matrix)
  if(!g.attributes.normal)g.computeVertexNormals()
  const {position:p,uv}=g.attributes
  const color=new T.Float32BufferAttribute(new Float32Array(3*p.count),3)
  const codes=new T.BufferAttribute(new Uint8Array(p.count),1)
  const wheel=new T.Float32BufferAttribute(new Float32Array(4*p.count),4)
  const paint=new T.Color()
  const variable=typeof finish==='function'
  const axes=typeof hub==='function'
  const sample={code:finish,tint,hub}
  for(let i=0;i<p.count;i++){
    const x=p.getX(i),y=p.getY(i),z=p.getZ(i)
    sample.tint=tint
    sample.hub=axes?hub(x,y,z):hub
    if(variable)sample.code=finish(sample,x,y,z,uv?.getX(i),uv?.getY(i))
    paint.setHex(sample.tint)
    color.setXYZ(i,paint.r,paint.g,paint.b)
    codes.setX(i,sample.code)
    if(sample.hub)wheel.setXYZW(i,...sample.hub)
  }
  g.setAttribute('color',color)
  g.setAttribute('finish',codes)
  g.setAttribute('wheelHub',wheel)
  return g
}

// Collapse neighbouring vertices in metres. Weld the position across
// hard normals and UV islands, but keep independent copies of the seams
// for the lighting, lettering and moving axles. No per-instance rebuild.
export function coachShell(parts,resolution){
  const xyz=[],normal=[],color=[],finish=[],hubs=[],uv=[],indices=[]
  for(const g of parts){
    const {position:p,normal:n,color:c,finish:f,wheelHub:a,uv:t}=g.attributes
    const grid=resolution&&g.index.count>120?new Map():null
    const remap=new Uint32Array(p.count)
    for(let i=0;i<p.count;i++){
      const x=p.getX(i),y=p.getY(i),z=p.getZ(i)
      const u=t?.getX(i)??0,v=t?.getY(i)??0
      const code=f.getX(i)
      const key=grid&&Math.round(x*resolution)+2048*(Math.round(y*resolution)+2048*(Math.round(z*resolution)+2048*a.getW(i)))
      const cell=grid?.get(key)
      let j=cell
      while(j!==undefined){
        const at=j.index
        if(finish[at]===code&&(code<12||Math.abs(u-uv[2*at])+Math.abs(v-uv[2*at+1])<.035)&&
           normal[3*at]*n.getX(i)+normal[3*at+1]*n.getY(i)+normal[3*at+2]*n.getZ(i)>.63)break
        j=j.next
      }
      if(j){
        remap[i]=j.index
        continue
      }
      const index=remap[i]=finish.length
      grid?.set(key,{index,next:cell})
      if(cell){
        const k=3*cell.index
        xyz.push(xyz[k],xyz[k+1],xyz[k+2])
      }else xyz.push(x,y,z)
      normal.push(n.getX(i),n.getY(i),n.getZ(i))
      color.push(c.getX(i),c.getY(i),c.getZ(i))
      hubs.push(a.getX(i),a.getY(i),a.getZ(i),a.getW(i))
      finish.push(code)
      uv.push(u,v)
    }
    const ix=g.index.array
    const same=(a,b)=>a===b||xyz[3*a]===xyz[3*b]&&xyz[3*a+1]===xyz[3*b+1]&&xyz[3*a+2]===xyz[3*b+2]
    for(let i=0;i<ix.length;i+=3){
      const a=remap[ix[i]],b=remap[ix[i+1]],c=remap[ix[i+2]]
      if(!same(a,b)&&!same(b,c)&&!same(c,a))indices.push(a,b,c)
    }
  }
  const shell=new T.BufferGeometry()
  shell.setIndex(indices)
  for(const [name,data,size] of [['position',xyz,3],['normal',normal,3],['color',color,3],['uv',uv,2],['wheelHub',hubs,4]])
    shell.setAttribute(name,new T.Float32BufferAttribute(data,size))
  shell.setAttribute('finish',new T.Uint8BufferAttribute(finish,1))
  return shell
}

export function axles(spec){
  return spec.hubs.map(([x,r,d],i)=>[-1,1].map(s=>[s*x,r,i?d:-d,i?-1:1]))
}

export function coachModel(spec,parts,map,near=0){
  const grids=spec.patrol?[near,26,12]:[near,18,8]
  const levels=grids.map(scale=>coachShell(parts,scale))
  const trim={imported:true,map,fit:new T.Vector4(),tail:new T.Vector2(...spec.lamps[1])}
  return {spec,levels,packed(parent,capacity,lighting,layer){
    const geometry=levels[layer==='near'?0:layer==='middle'?1:2]
    return packedFleet(parent,geometry,spec,capacity,motorFinish(lighting,layer,trim,spec),layer+' coachwork')
  }}
}

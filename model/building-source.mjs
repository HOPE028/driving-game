// Only for preparing the local, artist-supplied models. Read one GLB
// accessor or embedded image at a time, even for the high-density scans.
import {openSync,closeSync,readSync} from 'node:fs'
import {execFileSync} from 'node:child_process'
import {Matrix4,Vector3,Box3,Quaternion} from '../vendor/three.core.min.js'

export function readBuilding(path){
  const file=openSync(path,'r')
  function bytes(offset,length){
    const data=Buffer.allocUnsafe(length)
    if(readSync(file,data,0,length,offset)!==length)throw Error('Short GLB read')
    return data
  }
  try{
    const head=bytes(0,20)
    if(head.toString('ascii',0,4)!=='glTF'||head.readUInt32LE(4)!==2)throw Error('Expected a GLB 2 file')
    const size=head.readUInt32LE(12)
    const doc=JSON.parse(bytes(20,size))
    function view(k){
      const v=doc.bufferViews[k]
      if(v.buffer!==0)throw Error('Expected embedded buffers')
      return bytes(size+28+(v.byteOffset??0),v.byteLength)
    }
    function access(k){
      const a=doc.accessors[k],b=view(a.bufferView)
      const Type={5121:Uint8Array,5123:Uint16Array,5125:Uint32Array,5126:Float32Array}[a.componentType]
      const width={VEC3:3,VEC2:2,SCALAR:1,VEC4:4}[a.type]
      const stride=doc.bufferViews[a.bufferView].byteStride
      if(stride&&stride!==Type.BYTES_PER_ELEMENT*width)throw Error('Unexpected interleaved data')
      return new Type(b.buffer,b.byteOffset+(a.byteOffset||0),a.count*width)
    }
    const parts=[]
    function visit(id,parent=new Matrix4(),name=''){
      const n=doc.nodes[id],T=parent.clone()
      if(n.matrix)T.multiply(new Matrix4().fromArray(n.matrix))
      else if(n.rotation||n.translation||n.scale)T.multiply(new Matrix4().compose(
        new Vector3(...(n.translation||[])),new Quaternion(...(n.rotation||[])),new Vector3(...(n.scale||[1,1,1]))))
      if(n.mesh!=null)for(const p of doc.meshes[n.mesh].primitives){
        const source=doc.accessors[p.attributes.POSITION]
        const bounds=new Box3(new Vector3(...source.min),new Vector3(...source.max)).applyMatrix4(T)
        const material=doc.materials[p.material]
        const spec=material.extensions?.KHR_materials_pbrSpecularGlossiness
        const attrs=spec??material.pbrMetallicRoughness??{}
        const ref=attrs.baseColorTexture??attrs.diffuseTexture
        function load(){
          const P=access(p.attributes.POSITION)
          const U=p.attributes.TEXCOORD_0!=null?access(p.attributes.TEXCOORD_0):null
          const I=p.indices!=null?access(p.indices):Uint32Array.from({length:source.count},(_,i)=>i)
          const pos=new Vector3()
          for(let j=0;j<P.length;j+=3)pos.fromArray(P,j).applyMatrix4(T).toArray(P,j)
          const transform=ref?.extensions?.KHR_texture_transform
          if(U&&transform){
            const {offset:[x,y]=[0,0],scale:[w,h]=[1,1],rotation:a=0}=transform
            for(let i=0;i<U.length;i+=2){
              const u=w*U[i],v=h*U[i+1]
              U[i]=x+Math.cos(a)*u-Math.sin(a)*v
              U[i+1]=y+Math.sin(a)*u+Math.cos(a)*v
            }
          }
          return {P,U,I}
        }
        parts.push({id,name,material:material.name,index:p.material,texture:ref?.index,
          tint:attrs.baseColorFactor??attrs.diffuseFactor??[1,1,1,1],bounds,load})
      }
      for(const c of n.children||[])visit(c,T,n.name)
    }
    for(const root of doc.scenes[doc.scene??0].nodes)visit(root)
    return {parts,credit:doc.asset.extras,image:t=>view(doc.images[doc.textures[t].source].bufferView),
      close:()=>closeSync(file)}
  }catch(e){
    closeSync(file)
    throw e
  }
}

// Keep conversions single-threaded and in memory. No intermediate models
// or source textures are served or written into the project.
export function rgba(bytes,width,height=width){
  return execFileSync('ffmpeg',['-v','error','-threads','1','-i','pipe:0','-frames:v','1','-filter_threads','1',
    '-vf','scale='+width+':'+height+':flags=lanczos','-pix_fmt','rgba','-f','rawvideo','pipe:1'],
  {input:bytes,maxBuffer:width*height*4+1024})
}

export function webp(pixels,width,height,quality=89){
  return execFileSync('ffmpeg',['-v','error','-threads','1','-s',width+'x'+height,'-pix_fmt','rgba','-f','rawvideo',
    '-i','pipe:0','-frames:v','1','-filter_threads','1','-c:v','libwebp','-quality',String(quality),'-f','webp','pipe:1'],
  {input:pixels,maxBuffer:width*height*4+1024})
}

// Bake a measured elevation from the model, keeping depth for relief,
// contact shadows and fitting actual geometry to the source window bays.
// The angle is the outward normal of the wall, clockwise from positive Z.
export function elevation(source,{x=0,y=0,z=0,w,h,width,height,angle=0,keep=()=>true,
  resolution=1024,shade=true,background=[64,64,64,255]}){
  const pixels=Buffer.alloc(width*height*4)
  const depth=new Float32Array(width*height).fill(-Infinity)
  const textures=new Map()
  const c=Math.cos(angle),s=Math.sin(angle)
  for(let i=0;i<pixels.length;i+=4)pixels.set(background,i)
  for(const part of source.parts){
    if(!keep(part))continue
    if(part.texture!=null&&!textures.has(part.texture))textures.set(part.texture,rgba(source.image(part.texture),resolution))
    const tex=textures.get(part.texture)
    const {P,U,I}=part.load(),tint=part.tint.map(v=>Math.pow(v,1/2.2))
    for(let j=0;j<P.length;j+=3){
      const a=P[j]-x,b=P[j+2]-z
      P[j]=width*(.5+(a*c-b*s)/w)-.5
      P[j+1]=height*(.5-(P[j+1]-y)/h)-.5
      P[j+2]=(b*c+a*s)*height/h
    }
    for(let j=0;j<I.length;j+=3){
      const i0=3*I[j],i1=3*I[j+1],i2=3*I[j+2]
      const u=P[i0],v=P[i0+1],d=P[i0+2]
      const A=P[i1]-u,B=P[i1+1]-v,C=P[i2]-u,D=P[i2+1]-v
      const denom=A*D-B*C
      if(Math.abs(denom)<1e-7)continue
      const u0=Math.max(Math.ceil(u+Math.min(0,A,C)),0),u1=Math.min(Math.floor(u+Math.max(0,A,C)),width-1)
      const v0=Math.max(Math.ceil(v+Math.min(0,B,D)),0),v1=Math.min(Math.floor(v+Math.max(0,B,D)),height-1)
      if(u1<u0||v1<v0)continue
      const p=P[i1+2]-d,q=P[i2+2]-d
      const nx=(B*q-D*p)/denom,ny=(p*C-q*A)/denom
      const key=shade?.71+.38*Math.max(-.51,(.77-.34*nx-.5*ny)/Math.hypot(1,nx,ny)):1
      for(let t=v0;t<=v1;t++)for(let a=u0;a<=u1;a++){
        const l=((a-u)*D-(t-v)*C)/denom,m=((t-v)*A-(a-u)*B)/denom,n=1-l-m
        if(l<-.0001||m<-.0001||n<-.0001)continue
        const distance=d+p*l+q*m,idx=t*width+a
        if(distance<depth[idx])continue
        let k=0
        if(tex&&U){
          const r=n*U[I[j]*2]+l*U[I[j+1]*2]+m*U[I[j+2]*2]
          const b=n*U[I[j]*2+1]+l*U[I[j+1]*2+1]+m*U[I[j+2]*2+1]
          k=4*(Math.floor((r-Math.floor(r))*resolution)+resolution*Math.floor((b-Math.floor(b))*resolution))
          if(tex[k+3]<128)continue
        }
        depth[idx]=distance
        for(let b=0;b<3;b++)pixels[idx*4+b]=Math.min(255,key*(tex?tex[k+b]:255)*tint[b])
      }
    }
  }
  if(shade)for(let r=1;r<height-1;r++)for(let a=1;a<width-1;a++){
    const i=r*width+a,d=depth[i]
    if(!Number.isFinite(d))continue
    let shadow=0
    for(const n of [2,6,13]){
      if(a<n||a+n>=width||r<n||r+n>=height)break
      for(const step of [-width*n,n,-n]){
        shadow+=Math.min(1,Math.max(0,(depth[i+step]-d)/n-.23))*(step< -n?.068:.034)
      }
    }
    for(let b=0;b<3;b++)pixels[i*4+b]*=1-shadow
  }
  return {pixels,depth,width,height}
}

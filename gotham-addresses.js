import {BufferAttribute,BufferGeometry,DoubleSide,Mesh,MeshBasicMaterial,RepeatWrapping,SRGBColorSpace,Texture} from './vendor/three.core.min.js'

// Only the near pass uses the original geometry. The permanent, low-cost
// buildings hold the lights, collision shapes and reflection silhouettes.
export const exteriors=['marlowe','atelier','borough','gasoline','printshop']

export function readExterior(buffer,site){
  if(buffer.byteLength<24)throw Error('Incomplete address')
  const [format,n,count]=new Uint32Array(buffer,0,3)
  const offset=12+10*n,end=offset+2*count
  const wrap=format===0x32304347
  if((!wrap&&format!==0x31304347)||!n||n>65535||!count||count%3||end+16>buffer.byteLength)
    throw Error('Invalid address')
  const source=new Int16Array(buffer,12,n*5),indices=new Uint16Array(buffer,offset,count)
  if(indices.some(i=>i>=n))throw Error('Invalid corner')
  const pos=new Float32Array(n*3),uv=new Uint16Array(n*2)
  const {x,z,rx,rz,depth}=site
  for(let i=0,j=0;i<n;i++,j+=5){
    const u=source[j]/256,v=source[j+2]/256-depth/2
    pos[3*i]=x+rx*u+rz*v
    pos[3*i+1]=source[j+1]/256
    pos[3*i+2]=z+rz*u-rx*v
    uv[2*i]=source[j+3]
    uv[2*i+1]=source[j+4]
  }
  return {pos,uv,wrap,indices:indices.slice(),photo:new Blob([new Uint8Array(buffer,end)],{type:'image/webp'})}
}

function finish(texture,plan){
  const material=new MeshBasicMaterial({map:texture,side:DoubleSide,alphaTest:.36})
  material.onBeforeCompile=shader=>{
    shader.uniforms.pools={value:plan}
    shader.uniforms.poolFrame={value:plan.userData.lightArea}
    shader.fragmentShader='uniform sampler2D pools;uniform vec4 poolFrame;\n'+shader.fragmentShader
  }
  // Compute the night wash from the actual wall, the exposure to the
  // sky, and the same street lamp field that lights the adjacent asphalt.
  material.userData.nightEmission=`
    vec3 normal=normalize(cross(dFdx(nightPosition),dFdy(nightPosition)));
    float sky=.5+.5*dot(normal,vec3(.437,.78,-.441));
    vec2 at=(nightPosition.xz+poolFrame.xy)*poolFrame.zw+vec2(0.,1.);
    vec3 pool=texture2D(pools,at).rgb;
    float rise=1.-smoothstep(3.,19.,nightPosition.y);
    vec3 wash=vec3(.19,.25,.39)*(.61+.78*sky);
    outgoingLight=daylightColor*(wash+pool*rise*1.62);
  `
  return material
}

// The texture and its browser-side bitmap have the same lifetime as the
// shop detail. Do not retain finished requests in a world-wide cache.
export function streamExterior(site,lighting,plan,attach){
  const request=new AbortController()
  let mesh
  async function load(){
    const url=new URL('./models/county/'+site.kind+'.bin',import.meta.url)
    const file=await fetch(url,{signal:request.signal})
    if(!file.ok)throw Error('Address unavailable')
    const stream=file.body.pipeThrough(new DecompressionStream('gzip'))
    const data=await new Response(stream).arrayBuffer()
    if(request.signal.aborted)return
    const {pos,uv,indices,photo,wrap}=readExterior(data,site)
    const image=await createImageBitmap(photo)
    if(request.signal.aborted){image.close();return}
    const texture=new Texture(image)
    texture.colorSpace=SRGBColorSpace
    if(wrap){
      texture.wrapS=RepeatWrapping
      texture.repeat.x=16
    }
    texture.flipY=false
    texture.anisotropy=8
    texture.needsUpdate=true
    const geometry=new BufferGeometry()
    geometry.setAttribute('position',new BufferAttribute(pos,3))
    geometry.setAttribute('uv',new BufferAttribute(uv,2,true))
    geometry.setIndex(new BufferAttribute(indices,1))
    geometry.computeBoundingSphere()
    mesh=new Mesh(geometry,finish(texture,plan))
    mesh.name='Gotham · '+site.name
    mesh.matrixAutoUpdate=mesh.matrixWorldAutoUpdate=false
    lighting.bind(mesh.material)
    attach(mesh)
  }
  load().catch(error=>{
    if(!request.signal.aborted)console.warn('Using street silhouette for '+site.name,error)
  })
  return ()=>{
    request.abort()
    if(!mesh)return
    mesh.removeFromParent()
    mesh.geometry.dispose()
    mesh.material.map.image.close()
    mesh.material.map.dispose()
    mesh.material.dispose()
    mesh=null
  }
}

import {BufferAttribute,BufferGeometry,DoubleSide,Mesh,MeshBasicMaterial,RepeatWrapping,SRGBColorSpace,Texture} from './vendor/three.core.min.js'

// Only the near pass uses the original geometry. The permanent, low-cost
// buildings hold the lights, collision shapes and reflection silhouettes.
export const exteriors=['parkBank','tubeWorks','harborMill','marlowe','atelier','borough','gasoline','printshop']

export function readExterior(buffer,site){
  if(buffer.byteLength<24)throw Error('Incomplete address')
  const [format,n,count]=new Uint32Array(buffer,0,3)
  const wrap=format===0x32304347,wide=format===0x33304347
  const offset=12+10*n+(wide&&n%2?2:0),end=offset+(wide?4:2)*count
  if((!wide&&!wrap&&format!==0x31304347)||!n||n>(wide?262144:65535)||!count||count%3||end+16>buffer.byteLength)
    throw Error('Invalid address')
  const source=new Int16Array(buffer,12,n*5),indices=new (wide?Uint32Array:Uint16Array)(buffer,offset,count)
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

function finish(texture,plan,site){
  const material=new MeshBasicMaterial({map:texture,side:DoubleSide,alphaTest:.36})
  if(site.kind==='tubeWorks'||site.kind==='harborMill')material.defines={FACTORY_BRICK:1}
  material.onBeforeCompile=shader=>{
    shader.uniforms.pools={value:plan}
    shader.uniforms.facadeAxis={value:[site.rx,site.rz,site.x,site.z]}
    shader.uniforms.poolFrame={value:plan.userData.lightArea}
    shader.fragmentShader='uniform sampler2D pools;uniform vec4 poolFrame,facadeAxis;\n'+shader.fragmentShader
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
    #ifdef FACTORY_BRICK
      // Preserve the source colours. Supply scale-correct courses and
      // recessed mortar only on vertical red masonry, below shimmer size.
      vec2 local=nightPosition.xz-facadeAxis.zw;
      vec2 basis=vec2(dot(local,facadeAxis.xy),dot(local,facadeAxis.yx*vec2(1.,-1.)));
      float across=basis.x+basis.y;
      vec2 grid=vec2(across/.24,nightPosition.y/.087);
      vec2 footprint=fwidth(grid);
      float visible=1.-smoothstep(.19,.78,max(footprint.x,footprint.y));
      float brick=smoothstep(.014,.084,daylightColor.r-daylightColor.b);
      brick*=visible*(1.-smoothstep(.04,.42,abs(normal.y)));
      grid.x+=.5*mod(floor(grid.y),2.);
      vec2 q=fract(grid);
      vec2 edges=min(q,1.-q);
      vec2 bevel=1.-smoothstep(vec2(.012,.04),vec2(.035,.084)+footprint*.37,edges);
      float joint=max(bevel.x,bevel.y);
      float noise=fract(37.047*fract(dot(floor(grid),vec2(.18731,.4254))));
      outgoingLight*=1.+brick*((noise-.5)*.263-joint*.49+bevel.y*sign(q.y-.5)*.21);
      outgoingLight*=.56+.44*smoothstep(.0,1.33,nightPosition.y);
    #endif
  `
  return material
}

async function decode(site,signal){
  const url=new URL('./models/county/'+site.kind+'.bin',import.meta.url)
  const file=await fetch(url,{signal})
  if(!file.ok)throw Error('Address unavailable')
  const stream=file.body.pipeThrough(new DecompressionStream('gzip'))
  const data=await new Response(stream).arrayBuffer()
  if(signal.aborted)return
  const {pos,uv,indices,photo,wrap}=readExterior(data,site)
  const image=await createImageBitmap(photo)
  if(signal.aborted){image.close();return}
  return {pos,uv,indices,wrap,image}
}

// A nearby exterior should be part of the loading screen, including
// shader preparation. A distant one still streams with its own tile.
export async function firstAddresses(sites,spawn){
  const ready=new Map()
  const near=sites.filter(p=>exteriors.includes(p.kind)&&
    Math.hypot(p.x-spawn.x,p.z-spawn.z)<605+Math.hypot(p.width,p.depth)/2)
  await Promise.all(near.map(async site=>{
    try{
      const data=await decode(site,AbortSignal.timeout(3500))
      if(data)ready.set(site,data)
    }catch{
      // Retry through the ordinary streaming path, without delaying play.
    }
  }))
  return ready
}

// The texture and its browser-side bitmap have the same lifetime as the
// shop detail. Do not retain finished requests in a world-wide cache.
export function streamExterior(site,lighting,plan,attach,ready){
  const request=new AbortController()
  let mesh
  async function load(){
    const initial=ready?.get(site)
    if(initial)ready.delete(site)
    const data=initial??await decode(site,request.signal)
    if(!data)return
    const {pos,uv,indices,wrap,image}=data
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
    mesh=new Mesh(geometry,finish(texture,plan,site))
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

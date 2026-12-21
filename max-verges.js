import * as T from 'three'
import {sunShader} from './monaco-light.js'
import {edge,sides,tau} from './max-structures.js'

// Tufts of folded blades, stems and seed heads. A shared patch turns in
// the wind around the base of each clump, down to individual grass tips.
function clump(id,random){
  const straw=['mesa','bahrain','kelo'].includes(id),autumn=id==='drift'
  const positions=[],colors=[],indices=[],shade=new T.Color()
  const vertex=(x,y,z,tint,gain)=>{
    positions.push(x,y,z)
    shade.setHex(tint).multiplyScalar(gain)
    colors.push(shade.r,shade.g,shade.b)
    return positions.length/3-1
  }
  for(let j=0;j<19;j++){
    const a=j*2.39996,c=Math.cos(a),s=Math.sin(a),k=j/19
    const r=.07+random()*.74,w=.026+.047*random()
    const x=c*r,z=s*r,y=.53+random()*.72-.31*k
    const tint=straw?(j%2?0x9f784c:0xccab5f):autumn?(j%2?0x958b35:0xd67e2e):j%2?0x829837:0x537b27
    const blade=(t,d,h,light)=>vertex(x+c*t-s*d*w,h,z+s*t+c*d*w,tint,light)
    const base=blade(0,-1,-.19,.23),other=blade(0,1,-.19,.34)
    const l=blade(.19*k,-1,.62*y,.7),u=blade(.19*k,1,.62*y,.93)
    const tip=blade(.61*k,0,y,1.39)
    indices.push(base,l,u,base,u,other,l,tip,u)
    if(j===0||j===7){
      const color=straw?0xe7c180:id==='eifel'?0xe5c448:0xf6ead0
      for(let m=0;m<5;m++){
        const point=t=>vertex(x+c*.61*k+Math.cos(t)*.09,y+.11,z+s*.61*k+Math.sin(t)*.09,color,1.3)
        indices.push(tip,point(m*tau/5),point((m+1)*tau/5))
      }
    }
  }
  const shape=new T.InstancedBufferGeometry()
  shape.setAttribute('position',new T.Float32BufferAttribute(positions,3))
  shape.setAttribute('color',new T.Float32BufferAttribute(colors,3))
  shape.setIndex(indices)
  return shape
}

// Anchor each root to the visible shoulder triangles. Store clusters in
// 32 m cells and stream just the nearby cells in a single instanced draw.
export function verges(scene,b,{randomSequence,occupied,point},ground,sun){
  const {track}=b,{id}=track,random=randomSequence(1263)
  const dry=id==='mesa'||id==='bahrain',stage=!!track.surface
  const size=32,key=(x,z)=>x+z*4096,patches=new Map()
  const shape=clump(id,random)
  for(let s=0;s<track.length;s+=.39+random()*.39){
    const p=track.sample(s)
    if(id==='drift'&&Math.min(s,track.length-s)<142)continue
    for(const side of sides){
      const border=edge(p,side),behind=stage||dry||random()<.26
      if(!behind&&(track.gravel(s,side)||border-p.halfWidth<2.6))continue
      if(!behind&&s<182)continue
      if(dry&&random()<.48||id==='kelo'&&random()<.65)continue
      const width=border-p.halfWidth
      const dist=behind?border+1.9+random()*4.1:p.halfWidth+2+random()*(width-2.42)
      const [x,y,z]=point(p,side*dist,0)
      if(occupied(x,z)||b.sites?.occupied(x,z))continue
      const reach=behind?.28:.12,spread=reach*(.66+random()*1.35)
      const cell=key(Math.floor(x/size),Math.floor(z/size))
      if(!patches.has(cell))patches.set(cell,[])
      const angle=random()*tau
      patches.get(cell).push(x,ground.height(x,z,y)-.012,z,spread,
        Math.sin(angle),Math.cos(angle),.65+.67*random(),random())
    }
  }
  // The densest 5×5 neighbourhood can never exceed the 25 largest
  // cells. Size the stream once, so crossing a seam never drops a cell.
  const capacity=Array.from(patches.values(),p=>p.length).sort((a,c)=>c-a)
    .slice(0,25).reduce((n,k)=>n+k,0)
  const data=new T.InstancedInterleavedBuffer(new Float32Array(capacity),8)
  data.setUsage(T.DynamicDrawUsage)
  shape.setAttribute('root',new T.InterleavedBufferAttribute(data,4,0))
  shape.setAttribute('turn',new T.InterleavedBufferAttribute(data,4,4))
  shape.instanceCount=0
  const time={value:0},eyePos={value:new T.Vector3()}
  const mat=new T.ShaderMaterial({
    side:T.DoubleSide,vertexColors:true,uniforms:{...sun,seconds:time,eyePos},
    vertexShader:`
      attribute vec4 root,turn;
      uniform float seconds;
      uniform vec3 eyePos;
      varying vec3 tint,world;
      void main(){
        float reach=1.-smoothstep(32.,61.,distance(root.xyz,eyePos));
        float breeze=sin(seconds*2.7+dot(root.xz,vec2(.51,.38))+turn.w*.91);
        vec2 u=mat2(turn.y,turn.x,-turn.x,turn.y)*position.xz;
        u+=vec2(.24,.13)*breeze*max(position.y,0.);
        world=root.xyz+root.w*reach*vec3(u.x,position.y,u.y);
        tint=color*turn.z;
        gl_Position=projectionMatrix*viewMatrix*vec4(world,1.);
      }`,
    fragmentShader:sunShader+`
      varying vec3 tint,world;
      void main(){
        gl_FragColor=vec4(tint*irradiance(daylight(world)),1.);
        #include <colorspace_fragment>
      }`
  })
  mat.userData.nightPosition='world'
  const mesh=new T.Mesh(shape,mat)
  mesh.name=b.map.title+' · Windblown verge'
  mesh.frustumCulled=false
  scene.add(mesh)
  let previous
  return {
    update(seconds,eye){
      time.value=seconds
      eyePos.value.copy(eye)
      const x=Math.floor(eye.x/size),z=Math.floor(eye.z/size)
      if(key(x,z)===previous)return
      previous=key(x,z)
      let n=0
      for(let i=x-2;i<=x+2;i++)for(let j=z-2;j<=z+2;j++){
        const items=patches.get(key(i,j))
        if(!items)continue
        data.array.set(items,n)
        n+=items.length
      }
      shape.instanceCount=n/8
      data.clearUpdateRanges()
      if(n)data.addUpdateRange(0,n)
      data.needsUpdate=true
    },
    dispose(){mesh.removeFromParent();shape.dispose();mat.dispose();patches.clear()}
  }
}

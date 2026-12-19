import * as T from 'three'
import {Batch} from './scenery.js'

const seaLevel=-1.85

// The hulls are lofted along the quay's local Z. A flared bow, inset deck
// and sloping glass wrap around each successive level of the superstructure.
function marina(b,{block,point,crowd,randomSequence,frame}){
  const random=randomSequence(5847)
  b.quay=new Batch('Port Hercule · yachts and pontoons')
  const fleet={...b,props:b.quay}, white=0xfff9e9, steel=0xb8c9d3, glass=0x143754
  function yacht(p,scale,guests,sail){
    const color=[0x1b3659,0x307789,0xd5e4ec,0xf8fcff][Math.floor(random()*4)]
    const at=(x,y,z)=>point(p,x*scale,y*scale,z*scale)
    const box=(x,y,z,w,h,d,tint)=>block(fleet,p,x*scale,y*scale,z*scale,w*scale,h*scale,d*scale,tint)
    const ring=(width,y,bow,stern)=>[
      [0,bow],[.75,bow*.57],[1,0],[.96,stern*.87],[.83,stern],[-.83,stern],
      [-.96,stern*.87],[-1,0],[-.75,bow*.57]
    ].map(([x,z])=>at(x*width,y,z))
    const skin=(a,c,tint)=>{
      for(let i=0;i<a.length;i++){
        const j=(i+1)%a.length
        b.quay.quad(a[i],a[j],c[j],c[i],tint,undefined,.86+.24*Math.cos(i*.76))
      }
    }
    const deck=(edge,tint,y)=>skin(edge,edge.map(()=>at(0,y,0)),tint)
    let rim=ring(3.65,-.12,-14,12)
    function layer(w,y,lo,hi,col){
      const next=ring(w,y,lo,hi)
      skin(rim,next,col)
      rim=next
    }
    layer(4.14,2.05,-16,12.6,color)
    layer(4.18,2.26,-16.3,12.6,white)
    layer(4.18,2.45,-16.3,12.6,steel)
    deck(rim,0xc29363,2.45)
    skin(ring(4.18,3.18,-16.3,12.6),ring(4.18,3.26,-16.3,12.6),white)
    for(const [i,a] of rim.entries()){
      const c=rim[(i+1)%rim.length]
      for(let j=0;j<3;j++){
        const x=a[0]+(c[0]-a[0])*j/3,z=a[2]+(c[2]-a[2])*j/3
        b.quay.quad([x-.025,a[1],z],[x+.025,a[1],z],[x+.025,a[1]+.8*scale,z],[x-.025,a[1]+.8*scale,z],white)
      }
    }
    for(const side of [-1,1]){
      box(3.96*side,1.38,3,.26,.37,9,glass)
      for(let z=0;z<8;z+=2.5)box(4.1*side,1.38,z,.06,.4,.2,white)
    }
    const tiers=sail?1:scale>1.25?3:2
    for(let i=0;i<tiers;i++){
      const w=3.55-i*.36,h=2.45+2.31*i,l=-11+i*2,r=9-i*2.5
      rim=ring(w,h,l,r)
      layer(w,h+.55,l+.2,r,white)
      layer(w-.16,h+1.89,l+3.4,r-1,glass)
      layer(w+.14,h+1.96,l+2.5,r+1,steel)
      layer(w+.17,h+2.31,l+2.55,r+1,white)
      deck(rim,white,h+2.31)
      for(const side of [-1,1])for(let j=0;j<4;j++)box(side*(w-.12),h+1.2,(j-1)*2.1,.1,1.43,.13,white)
    }
    const h=2.45+tiers*2.31
    if(b.map&&guests)b.map.topside(b,p,scale,h,at,ring,block,sail)
    box(0,h+1,0,1,2,1,steel)
    box(0,h+2,0,3.1,.28,.78,white)
    box(0,h+2.49,0,.92,.77,.9,white)
    for(const x of [-1,1])box(x,h+2.94,0,.047,2,.047,steel)
    if(sail){
      box(0,h+10,0,.19,24,.19,white)
      for(const y of [8,14])box(0,h+y,0,4.4,.12,.15,white)
      for(const end of [-15,12]){
        b.quay.quad(at(0,h+22,0),at(.065,h+22,0),at(.065,2.45,end),at(0,2.45,end),white)
      }
      box(0,h+.66,5,.6,.59,10,0x244674)
    }else if(guests){
      crowd.row(p,1,3.72*scale,2.45*scale,10*scale)
      crowd.row(p,1,3.43*scale,4.76*scale,5*scale)
      crowd.flag(p,0,2.45*scale,12*scale)
    }
  }
  // Separate basins leave sight lines across the water from the climb,
  // the tunnel exit and the spectator terraces opposite the swimming pool.
  for(const [start,end,step,offset] of [[1820,2090,51,25],[2200,2380,45,19],
    [2426,2525,40,20],[2582,2706,48,26],[2800,2915,43,27]]){
    for(let s=start+step/2;s<end;s+=step){
      const a=b.track.sample(s), [x,,z]=point(a,-offset,0)
      const p={...a,x,z,baseY:seaLevel}
      yacht(p,(.82+.23*random())*step/36,true,random()<.19)
    }
  }
  for(let i=0;i<5;i++){
    const z=-115+79*i
    const dock=frame(234,z)
    block(fleet,dock,0,seaLevel+.41,0,179,.94,3.4,0x9c8472)
    for(let j=0;j<11;j++){
      const x=154+j*16
      const p=frame(x,z+20,.1)
      p.baseY=seaLevel
      yacht(p,.68+random()*.46,false,random()<.35)
    }
  }
  for(const [x,z,k] of [[396,-66,2.4],[459,-122,1.7],[347,113,1.9],[535,55,2.45],[888,-487,1.5]]){
    yacht({...frame(x,z,-.75),baseY:seaLevel},k,false,false)
  }
}

// Draw a rippled mirror of the moored boats under the water on Max.
// It reuses their GPU buffers and costs no second scene render or CPU readback.
function water(scene){
  const clock={value:0},maximum={value:0},overcast={value:0}
  const mat=new T.ShaderMaterial({
    transparent:true,uniforms:{clock,maximum,overcast},
    vertexShader:`
      varying vec3 world;
      void main(){
        world=(modelMatrix*vec4(position,1.)).xyz;
        gl_Position=projectionMatrix*viewMatrix*vec4(world,1.);
      }`,
    fragmentShader:`
      uniform float clock,maximum,overcast;
      varying vec3 world;
      void main(){
        vec3 eye=normalize(cameraPosition-world);
        float d=length(cameraPosition-world);
        vec2 p=world.xz;
        float swell=sin(p.x*2.+p.y*.63+clock)+sin(p.y*3.73-clock*.69);
        float crest=sin(p.x+7.*p.y+swell+clock*2.)*.48+sin(p.y*11.3-p.x*4.1-clock)*.53;
        float glitter=smoothstep(.81,.97,crest)*(1.-smoothstep(40.,230.,d));
        float sky=pow(1.-abs(eye.y),4.);
        vec3 blue=mix(vec3(.006,.19,.25),vec3(.085,.43,.56),sky);
        blue+=.03*swell+.021*crest+glitter*(.28+.5*maximum);
        blue=mix(blue,vec3(.125,.24,.29),overcast*.69);
        blue=mix(blue,vec3(.6,.78,.89),smoothstep(135.,780.,d));
        gl_FragColor=vec4(blue,1.-maximum*.31);
        #include <colorspace_fragment>
      }`
  })
  const mesh=new T.Mesh(new T.PlaneGeometry(3250,3250),mat)
  mesh.name='Mediterranean · sun glitter'
  mesh.rotation.x=-Math.PI/2
  mesh.position.set(400,seaLevel,-130)
  mesh.renderOrder=-1
  scene.add(mesh)
  const mirror=new T.MeshBasicMaterial({vertexColors:true,side:T.DoubleSide})
  mirror.onBeforeCompile=shader=>{
    shader.uniforms.clock=clock
    shader.vertexShader='uniform float clock;\n'+shader.vertexShader.replace('#include <begin_vertex>',`
      vec3 transformed=position;
      transformed.y=${2*seaLevel}-position.y;
      transformed.xz+=.18*vec2(sin(clock*2.+position.y*6.+position.z),cos(position.x*2.+clock));
    `)
  }
  let reflection
  return {
    update(seconds,graphics,wet){
      clock.value=seconds
      maximum.value=+(graphics==='max')
      overcast.value=+wet
      if(!reflection&&maximum.value){
        reflection=scene.getObjectByName('Port Hercule · yachts and pontoons').clone()
        reflection.traverse(o=>{o.material=mirror})
        scene.add(reflection)
      }
      if(reflection)reflection.visible=!!maximum.value
    },
    dispose(){
      reflection?.removeFromParent()
      mesh.removeFromParent()
      mat.dispose();mirror.dispose();mesh.geometry.dispose()
    }
  }
}

// Flocks follow independent ellipses above the outer quay. The two wing
// sections bank and hinge in one small dynamic mesh, only on Max.
function gulls(scene,random){
  const count=32, vertices=new T.BufferAttribute(new Float32Array(count*18),3)
  const geo=new T.BufferGeometry()
  geo.setAttribute('position',vertices)
  const material=new T.MeshBasicMaterial({color:0xfffcf3,side:T.DoubleSide})
  const mesh=new T.Mesh(geo,material)
  mesh.name='Port Hercule · gulls'
  mesh.frustumCulled=false
  scene.add(mesh)
  const flock=Array.from({length:count},(_,i)=>[i%2?94:307,random()*6.28,random()*88+24,11+random()*24])
  return {
    update(time,graphics){
      mesh.visible=graphics==='max'
      if(!mesh.visible)return
      let i=0
      for(const [cx,phase,r,h] of flock){
        const a=phase+time*7/r,u=Math.cos(a),v=Math.sin(a)
        const x=cx+r*u,y=h+Math.sin(phase+time*.7)*3,z=-144+r*v
        const flap=.17+.43*Math.sin(phase+time*8)*Math.max(0,Math.cos(a*5))
        for(const dir of [-1,1]){
          vertices.setXYZ(i++,x-v*.19,y,z+u*.19)
          vertices.setXYZ(i++,x+dir*u,y+flap+.28*dir*u,z+dir*v)
          vertices.setXYZ(i++,x+v*.41,y-.05,z-u*.41)
        }
      }
      vertices.needsUpdate=true
    },
    dispose(){mesh.removeFromParent();geo.dispose();material.dispose()}
  }
}

export function harbour(scene,b,api){
  marina(b,api)
  const sea=water(scene),birds=gulls(scene,api.randomSequence(625))
  return {
    update(seconds,graphics,wet){
      sea.update(seconds,graphics,wet)
      birds.update(seconds,graphics)
    },
    dispose(){sea.dispose();birds.dispose()}
  }
}

import * as T from 'three'
import {Batch} from './scenery.js'
import {harbourGrid,harbourVertex,waterLight} from './wave-light.js'
import {moonDirection,sunDirection} from './effects.js'

const seaLevel=-1.85

// The hulls are lofted along the quay's local Z. A flared bow, inset deck
// and sloping glass wrap around each successive level of the superstructure.
function marina(b,{block,point,crowd,randomSequence,frame}){
  const random=randomSequence(5847)
  b.quay=new Batch('Port Hercule · yachts and pontoons')
  // Max already supplies local glazing coordinates, from -3 at the sill
  // to -2 at the lintel. Use the same interval on the lighter map.
  if(!b.map){
    b.quay.shaderInputs=true
    b.quay.mat.defines={...b.quay.mat.defines,USE_UV:1}
  }
  b.quay.mat.userData.nightEmission=`
    vec2 cabin=${b.map?'streetUV':'vUv'};
    if(cabin.y<-.5){
      float height=cabin.y+3.;
      float trim=smoothstep(.038,.14,min(height,1.-height));
      float blind=smoothstep(.012,.075,.5-abs(fract(cabin.x)-.5));
      float lamp=fract(sin(floor(cabin.x)*3.76)*23.51);
      float interior=.42+.58*smoothstep(.27,.7,height);
      outgoingLight+=vec3(1.,.59,.28)*trim*blind*interior*(.018+.4*lamp*lamp);
    }
  `
  const fleet={...b,props:b.quay}, white=0xfff9e9, steel=0xb8c9d3, glass=0x143754
  const style=randomSequence(1886)
  function yacht(p,scale,guests,sail){
    const color=[0x1b3659,0x307789,0xd5e4ec,0xf8fcff][Math.floor(random()*4)]
    if(b.map)return b.map.yacht(b,p,scale,{point,crowd,guests,sail,paint:color,style:Math.floor(style()*4)})
    const at=(x,y,z)=>point(p,x*scale,y*scale,z*scale)
    const box=(x,y,z,w,h,d,tint)=>block(fleet,p,x*scale,y*scale,z*scale,w*scale,h*scale,d*scale,tint)
    const ring=(width,y,bow,stern)=>[
      [0,bow],[.75,bow*.57],[1,0],[.96,stern*.87],[.83,stern],[-.83,stern],
      [-.96,stern*.87],[-1,0],[-.75,bow*.57]
    ].map(([x,z])=>at(x*width,y,z))
    const skin=(a,c,tint)=>{
      for(let i=0;i<a.length;i++){
        const j=(i+1)%a.length
        let uv
        if(tint===glass){
          const phase=Math.round(p.x*2+a[i][1]*3+i*7)%100
          const count=Math.max(1,Math.round(Math.hypot(a[i][0]-a[j][0],a[i][2]-a[j][2])/2.7))
          uv=[phase,-3,phase+count,-2]
        }
        b.quay.quad(a[i],a[j],c[j],c[i],tint,uv,.86+.24*Math.cos(i*.76))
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
      crowd.row(p,-1,-3.72*scale,2.45*scale,10*scale)
      crowd.row(p,-1,-3.43*scale,4.76*scale,5*scale)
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
      const p=frame(x,z+20,b.map?.13*Math.sin(11*j+i)+.04:.1)
      p.baseY=seaLevel
      yacht(p,.68+random()*.46,false,random()<.35)
    }
  }
  for(const [x,z,k] of [[396,-66,2.4],[459,-122,1.7],[347,113,1.9],[535,55,2.45],[888,-487,1.5]]){
    yacht({...frame(x,z,-.75),baseY:seaLevel},k,false,false)
  }
  // The outer anchorage is visible between the tunnel piers. Leave the
  // approach to the lighthouse and a channel for the regatta clear.
  if(b.map)for(const [x,z,bearing,k] of [[818,-354,.45,1.81],[781,-260,-.49,2.08],
    [664,-181,.26,1.73],[611,-111,-1.11,2.37],[498,-54,.85,1.69],
    [952,-243,-.94,2.61],[1025,-137,-.23,1.76],[838,-72,-1.27,2.13]]){
    yacht({...frame(x,z,bearing),baseY:seaLevel},k,false,false)
  }
}

// Draw a rippled mirror of the moored boats under the water on Max.
// It reuses their GPU buffers and costs no second scene render or CPU readback.
function water(scene){
  const clock={value:0},maximum={value:0},overcast={value:0}
  const night={value:false},haze={value:new T.Color()}
  const mat=new T.ShaderMaterial({
    transparent:true,uniforms:{time:clock,maximum,rain:overcast,night,haze,
      moon:{value:moonDirection},sun:{value:sunDirection('monaco')}},
    vertexShader:harbourVertex,
    fragmentShader:waterLight+`
      uniform float time,maximum,rain;
      uniform bool night;
      uniform vec3 haze,moon,sun;
      varying vec3 world,swellNormal;
      varying float waveHeight;
      void main(){
        vec3 eye=normalize(cameraPosition-world);
        float d=length(cameraPosition-world);
        float footprint=length(fwidth(world.xz));
        vec2 wind=windSlope(world.xz,time,rain,footprint);
        vec3 n=normalize(swellNormal+vec3(wind.x,0.,wind.y));
        vec3 ray=reflect(-eye,n);
        float angle=filmFresnel(dot(eye,n),.0204);
        vec3 horizon=night?haze:mix(vec3(.59,.75,.87),vec3(.39,.48,.54),rain);
        vec3 upper=night?vec3(.002,.006,.017):mix(vec3(.044,.193,.41),vec3(.13,.19,.26),rain);
        vec3 sky=mix(horizon,upper,smoothstep(.01,.57,ray.y));
        float crest=smoothstep(.04,.14,waveHeight);
        vec3 body=waterBody(mix(vec3(.009,.183,.211),vec3(.019,.094,.132),rain),2.7,crest);
        if(night)body*=vec3(.07,.11,.16);
        vec3 blue=mix(body,sky,.12+.88*angle);
        vec3 tint=night?vec3(.16,.23,.34):vec3(1.09,.98,.79);
        blue+=tint*seaGloss(n,eye,night?moon:sun,rain,footprint);
        blue=mix(blue,horizon,smoothstep(135.,780.,d));
        gl_FragColor=vec4(blue,1.-maximum*.31);
        #include <colorspace_fragment>
      }`
  })
  const mesh=new T.Mesh(harbourGrid(false),mat)
  mesh.frustumCulled=false
  mesh.name='Mediterranean · sun glitter'
  mesh.position.y=seaLevel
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
      night.value=!!scene.userData.night
      if(night.value)haze.value=scene.fog.color
      mirror.color.setHex(night.value?0x465b80:0xffffff)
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

// One instanced flock. The wing bends first at the shoulder, then the
// wrist. Banking into the turn is independent of each bird's flapping.
function gulls(scene,random){
  const geo=new T.InstancedBufferGeometry(),clock={value:0}
  const xyz=[],colors=[],faces=[],flight=[],color=new T.Color()
  const white=0xfffbed,grey=0xa6adb5,black=0x282b31
  function vertex(x,y,z,tint,k=1){
    xyz.push(x,y,z)
    color.setHex(tint).multiplyScalar(k)
    colors.push(color.r,color.g,color.b)
    return xyz.length/3-1
  }
  function band(a,b){
    for(let i=0;i<a.length;i++){
      const j=(i+1)%a.length
      faces.push(a[i],a[j],b[j],a[i],b[j],b[i])
    }
  }
  let edge
  for(const [z,w,y,tint] of [[-.39,.016,-.02,grey],[-.12,.101,0,white],[.081,.11,.018,white],
    [.19,.066,.064,white],[.25,.079,.096,white],[.314,.044,.09,white],[.32,.03,.09,0xf7ac38],[.42,.005,.068,0xf7ac38]]){
    const next=[]
    for(let i=0;i<8;i++){
      const a=i*Math.PI/4
      next.push(vertex(Math.cos(a)*w,y+w*.88*Math.sin(a),z,tint,.84+.24*Math.sin(a)))
    }
    if(edge)band(edge,next)
    edge=next
  }
  for(const s of [-1,1]){
    edge=null
    for(const [x,y,z,width,tint] of [[.056,.04,.042,.155,grey],[.31,.156,.081,.137,grey],
      [.48,.14,.097,.111,grey],[.69,.093,.051,.085,white],[.84,.083,-.012,.061,black],[.977,.147,-.134,.004,black]]){
      const at=(h,d)=>vertex(x*s,y+h,z+width*d,tint)
      const next=[at(0,-1),at(.032,-.12),at(0,1),at(-.011,.13)]
      if(edge)band(edge,next)
      edge=next
    }
    for(let j=0;j<4;j++){
      const x=.63+j*.069
      faces.push(vertex(s*x,.081,.013,grey),vertex(s*(x+.097),.082,-.024,black),
        vertex(s*(x+.13),.069,-.149-j*.018,black))
    }
    faces.push(vertex(0,0,-.12,grey),vertex(.153*s,-.03,-.47,grey),vertex(0,-.03,-.501,white))
  }
  geo.setIndex(faces)
  geo.setAttribute('position',new T.Float32BufferAttribute(xyz,3))
  geo.setAttribute('color',new T.Float32BufferAttribute(colors,3))
  geo.instanceCount=32
  for(let i=0;i<geo.instanceCount;i++)flight.push(i%2?94:307,random()*6.28,random()*88+24,11+random()*24)
  geo.setAttribute('flight',new T.InstancedBufferAttribute(new Float32Array(flight),4))
  const material=new T.MeshBasicMaterial({vertexColors:true,side:T.DoubleSide})
  material.onBeforeCompile=shader=>{
    shader.uniforms.portTime=clock
    shader.vertexShader='attribute vec4 flight; uniform float portTime;\n'+
      shader.vertexShader.replace('#include <begin_vertex>',`
      float a=flight.y+portTime*7./flight.z;
      float c=cos(a),s=sin(a);
      vec3 transformed=position;
      float beat=flight.y+portTime*(6.4+flight.y*.33);
      float effort=max(0.,cos(5.*a));
      float span=abs(position.x);
      transformed.y+=effort*(max(0.,span-.084)*.39*sin(beat)+max(0.,span-.49)*.26*sin(beat-1.34));
      transformed.y+=.22*position.x*c;
      transformed.xz=mat2(c,s,-s,c)*transformed.xz;
      transformed+=vec3(flight.x+flight.z*c,flight.w+sin(flight.y+portTime*.7)*3.,-144.+flight.z*s);
    `)
  }
  const mesh=new T.Mesh(geo,material)
  mesh.name='Port Hercule · gulls'
  mesh.frustumCulled=false
  scene.add(mesh)
  return {
    update(time,graphics){
      mesh.visible=graphics==='max'
      clock.value=time
    },
    dispose(){mesh.removeFromParent();geo.dispose();material.dispose()}
  }
}

export function harbour(scene,b,api){
  marina(b,api)
  let sea
  const birds=gulls(scene,api.randomSequence(625))
  return {
    prepare(meshes){sea=b.map?b.map.harbourWater(scene,b,meshes,seaLevel):water(scene)},
    update(seconds,graphics,wet,s){
      sea.update(seconds,graphics,wet,s)
      birds.update(seconds,graphics)
    },
    dispose(){sea.dispose();birds.dispose()}
  }
}

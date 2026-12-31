import * as T from 'three'
import {tank,tankParts} from './gotham-tanker.js'
import {patrolLight,searchlight} from './gotham-searchlight.js'
import {wearNoise} from './paint-wear.js'

const steel=0xb6bcc2,iron=0x52535c,red=0xb73524
const {front,rear,height,width,radius}=tank

function fracture(x,z){
  const v=Math.sin(x*127.1+z*311.7)*43758.5453
  return v-Math.floor(v)-.5
}

// Tear the cylindrical skin along the straps and up two irregular
// seams. Leave the trough, buckled supports and pipework on the frame.
function plate(b,a,end,from,to,attached){
  const rows=attached?32:10,cols=8
  function point(i,j,offset=0){
    const z=from+(to-from)*j/rows
    const theta=a+(end-a)*i/cols
    const edge=i===0||i===cols
    const seam=fracture(theta,z)
    const cut=edge?.095*seam+.038*Math.sin(4*z+theta):0
    const angle=theta+cut
    const curl=edge?.042+.19*seam:.006*seam
    const fold=offset+curl+.014*Math.cos(2*z-5*theta)
    const torn=j===0||j===rows?.15*seam:0
    const lift=attached&&edge?.11*Math.sin(z*3.64):0
    return [(width+fold)*Math.sin(angle),height+(radius+fold)*Math.cos(angle)+lift,z+torn]
  }
  for(let j=0;j<rows;j++)for(let i=0;i<cols;i++){
    const rim=i===0||i===cols-1
    b.face(point(i,j),point(i+1,j),point(i+1,j+1),point(i,j+1),attached?iron:steel,rim?12:8)
    if(i===0||i===cols-1){
      const k=i===0?0:cols
      b.face(point(k,j),point(k,j+1),point(k,j+1,.026),point(k,j,.026),steel,13)
    }
  }
  if(attached)return
  // The barrel bands, painted stripes and torn sections of the walkway
  // travel with their respective sheets, even when seen in a reflection.
  for(const f of [0,.267,.5,.733,1]){
    const z=front+f*(rear-front)
    if(z<from||z>=to&&to!==rear)continue
    const j=(z-from)*rows/(to-from)
    for(let i=0;i<cols;i++)
      b.face(point(i,j,.036),point(i+1,j,.036),point(i+1,j+.24,.036),point(i,j+.24,.036),iron)
  }
  if(a<0&&end>0){
    b.box(0,3.335,(from+to)/2,.52,.088,to-from-.046,iron)
    for(const s of [-1,1])b.box(s*.372,3.373,(from+to)/2,.053,.1,to-from-.06,steel)
  }else{
    for(const y of [height-.283,height+.282])
      b.box(Math.sign(a)*1.1,y,(from+to)/2,.035,.041,to-from,red)
    if(from>front&&to<rear)b.sign(1,Math.sign(a)*1.144,height,(from+to)/2,to-from-.09,.52,Math.sign(a))
  }
}

export function tornTank(b){
  plate(b,2.29,Math.PI*2-2.29,front,rear,true)
  for(const f of [0,.267,.5,.733,1]){
    const z=front+f*(rear-front)
    b.box(0,1.19,z,1.64,.205,.167,iron)
    for(const s of [-1,1])b.box(.82*s,1.47,z,.079,.67,.061,iron,0,-.24*s,0,-s*.45)
  }
  for(const s of [-1,1]){
    b.cylinder(s*.36,1.125,1.1,.05,5.9,'z',iron)
    b.box(s*.98,1.19,1.11,.147,.16,6.1,iron,0,0,s*.021)
  }
  const dome=new T.SphereGeometry(1,28,14)
  const flange=new T.TorusGeometry(1,.032,6,32)
  tankParts.forEach(({kind,pivot,a,b:end,from,to},i)=>{
    const {x,y,z}=pivot
    b.piece(i+1)
    if(kind==='shell')plate(b,a,end,from,to,false)
    if(kind==='cap'){
      b.add(dome,x,y,z,width,radius,.251,steel,8)
      b.add(flange,x,y,z,width,radius,1,iron,13)
      for(let j=0;j<12;j++){
        const angle=j*Math.PI/6
        b.cylinder(width*.95*Math.sin(angle),y+radius*.95*Math.cos(angle),z,.037,.195,'z',iron)
      }
      if(z===rear){
        b.sign(1,0,y+.18,z+.271,1.54,.318)
        b.box(-.14,1.941,z+.291,.474,.474,.018,red,0,0,0,Math.PI*.25)
        b.box(-.14,1.941,z+.306,.42,.096,.015,steel)
      }
    }
    if(kind==='hatch'){
      b.cylinder(x,y,z,.274,.093,'y',steel)
      b.box(x,y+.061,z,.42,.06,.084,iron)
    }
    if(kind==='ladder'){
      for(const u of [.574,.946])b.cylinder(u,y,z,.031,2.326,'y',steel)
      for(let j=0;j<8;j++)b.cylinder(x,1.164+j*.3,z+.02,.026,.375,'x',steel)
    }
    if(kind==='wheel'){
      b.cylinder(x,y,z,.51,.34,'x',0x191b21)
      b.cylinder(x,y,z,.32,.357,'x',iron)
      b.cylinder(x,y,z,.21,.37,'x',steel)
    }
  })
  dome.dispose()
  flange.dispose()
  const mesh=b.finish()
  const {position,section,finish}=mesh.attributes
  // Crumple the cab roof and break the lenses. Scorch marks are fixed to
  // the panels and do not slide through the mesh as it rolls down the road.
  for(let i=0;i<position.count&&section.getX(i)===0;i++){
    const x=position.getX(i),y=position.getY(i),z=position.getZ(i)
    if(z< -2.24&&y>1.12){
      const fold=T.MathUtils.smoothstep(y,1.12,3.06)
      position.setXYZ(i,x+fold*(.18+.12*Math.sin(z*5)),y-fold*(.4+.13*x+.12*Math.cos(7*z)),
        z+fold*(.26-.21*Math.cos(3*x)))
    }
    if(finish.getX(i)===2)finish.setX(i,0)
  }
  mesh.computeVertexNormals()
  mesh.deleteAttribute('wheelHub')
  return mesh
}

// One mesh per visible wreck, including all fifteen independently moving
// parts. The shadow, cab and fragments use the same interpolated frame.
export function wreckFleet(root,reflected,lighting,geometry,map){
  const slots=[]
  let count=0
  function slot(){
    const poses=Array.from({length:tankParts.length+1},()=>new T.Matrix4())
    const tint=new T.Color(),heat={value:0}
    const material=new T.MeshStandardMaterial({map,vertexColors:true,roughness:.78,metalness:.27,side:T.DoubleSide})
    material.customProgramCacheKey=()=>'gotham-rupture'
    material.onBeforeCompile=shader=>{
      Object.assign(shader.uniforms,searchlight(lighting.map),{
        wreckParts:{value:poses},wreckPaint:{value:tint},wreckHeat:heat,
        wreckLamps:{value:lighting.map.userData.elevated??lighting.map},wreckArea:{value:lighting.area}
      })
      const shared='varying vec3 scrapWorld,scrapLocal; flat varying float scrapType;\n'
      shader.vertexShader=shared+`
        attribute float section,finish;
        uniform mat4 wreckParts[${poses.length}];
      `+shader.vertexShader.replace('#include <beginnormal_vertex>',`
        #include <beginnormal_vertex>
        mat4 partPose=wreckParts[int(section+.5)];
        objectNormal=mat3(partPose)*objectNormal;
      `).replace('#include <begin_vertex>',`
        vec3 transformed=(partPose*vec4(position,1.)).xyz;
        scrapWorld=transformed;
        scrapLocal=position;
        scrapType=finish;
      `)
      shader.fragmentShader=shared+patrolLight+wearNoise+`
        uniform float wreckHeat;
        uniform vec3 wreckPaint;
        uniform sampler2D wreckLamps;
        uniform vec4 wreckArea;
      `+shader.fragmentShader.replace('#include <map_fragment>','').replace('#include <color_fragment>',`
        #include <color_fragment>
        vec3 q=scrapLocal;
        vec2 p=q.xy+q.z*vec2(.694,-.73);
        float grain=wearNoise(p*94.);
        float carbon=.59*wearNoise(p*2.6)+.28*wearNoise(p*12.)+.13*grain;
        float soot=smoothstep(.24,.75,carbon);
        vec3 coat=scrapType==1.?wreckPaint:diffuseColor.rgb;
        if(scrapType==10.)coat=texture2D(map,vMapUv).rgb;
        float exposed=.09+.43*soot+.075*grain;
        if(scrapType==12.)exposed*=.41;
        diffuseColor.rgb=mix(vec3(.019,.015,.013),coat,exposed);
        if(scrapType==13.)diffuseColor.rgb=vec3(.42,.35,.27);
      `).replace('#include <roughnessmap_fragment>',`
        #include <roughnessmap_fragment>
        roughnessFactor-=scrapType==8.?.35*soot:scrapType==13.?.41:0.;
      `).replace('#include <metalnessmap_fragment>',`
        #include <metalnessmap_fragment>
        metalnessFactor+=scrapType==8.?.45*soot:scrapType==13.?.55:0.;
      `).replace('#include <opaque_fragment>',`
        vec2 uv=(scrapWorld.xz+wreckArea.xy)*wreckArea.zw+vec2(0.,1.);
        vec3 lights=texture2D(wreckLamps,uv).rgb+searchLight(scrapWorld);
        outgoingLight+=diffuseColor.rgb*(.085+.52*lights);
        float glow=scrapType==13.?.73:scrapType==12.?.095:.0;
        outgoingLight+=vec3(2.6,.28,.012)*wreckHeat*glow*smoothstep(.22,.84,soot);
        #include <opaque_fragment>
      `)
    }
    const mesh=new T.Mesh(geometry,material)
    mesh.name='Gotham · torn fuel tanker'
    mesh.frustumCulled=false
    root.add(mesh)
    const wet=reflected&&mesh.clone()
    if(wet)reflected.add(wet)
    return {mesh,wet,poses,heat,tint}
  }
  const pos=new T.Vector3(),rot=new T.Quaternion(),scale=new T.Vector3()
  const bind=tankParts.map(({pivot,rest})=>new T.Matrix4().compose(pivot,rest,scale.setScalar(1)).invert())
  return {
    write(car,transform,color,fraction,mirror){
      const {pieces,age}=car.wreck
      const {mesh,wet,poses,heat,tint}=slots[count]??=slot()
      count++
      mesh.visible=true
      if(wet)wet.visible=mirror
      tint.copy(color)
      heat.value=Math.exp(-age*.36)
      poses[0].copy(transform)
      for(let i=0;i<pieces.length;i++){
        const p=pieces[i]
        pos.lerpVectors(p.prev,p.pos,fraction)
        rot.slerpQuaternions(p.prior,p.rot,fraction)
        scale.setScalar(p.lost?0:1)
        poses[1+i].compose(pos,rot,scale).multiply(bind[i])
      }
    },
    finish(warm){
      if(warm&&!count){
        const first=slots[0]??=slot()
        first.mesh.visible=true
        count=1
      }
      geometry.setDrawRange(0,warm?0:Infinity)
      for(let i=count;i<slots.length;i++){
        slots[i].mesh.visible=false
        if(slots[i].wet)slots[i].wet.visible=false
      }
      count=0
    },
    dispose(){
      for(const entry of slots)entry.wet?.removeFromParent()
      if(!slots.length)geometry.dispose()
    }
  }
}

import * as T from './vendor/three.core.min.js'
import {replacePrefix} from './buffer-updates.js'
import {peopleGeometry,peopleMaterial} from './monaco-crowd.js'
import {ankleMotion,fanFinish,spectator} from './monaco-spectators.js'
import {waveField} from './city-optics.js'
import {react,stepAside,strideAt} from './city-sidewalks.js'

const colors=list=>list.map(hex=>new T.Color(hex))
const jackets=colors([0x26374a,0xd3c6b2,0x647884,0x2a333b,0xb34f47,0x424450,
  0x114d59,0xd9e5e2,0x425255,0x939b7e,0xe7b062,0x434a69,0x997956,0xe9d4cd])
const complexion=colors([0xe7af89,0xc68965,0xf4c6a4,0xc98357,0xb36c46,0x87533d,0xe6a477])
const hair=colors([0x221d1e,0x40343a,0x653d2c,0x332527,0x715445,0x858984])
const umbrellas=colors([0x344562,0xafc4ce,0xda4944,0xf0af32,0x9fb3c4,0x175460,0x253039,0xebded0])
const pick=(palette,t)=>palette[Math.floor(t*palette.length)%palette.length]

// The raised hand and the handle share the same chest transform. Ribs
// run from the crown to the scalloped edge of each fabric panel.
function streetWear(level,{loft,strap}){
  if(level<3){
    // A cross-body bag sits on the back hip, clear of the swinging arm.
    loft(27,-.094,-.182,[[.84,.138,.052],[.874,.171,.082],[1.08,.165,.073],
      [1.108,.147,.056]],0,level?5:8,1,true)
    strap([-.26,1.05,-.18],[-.236,1.05,-.18],[.16,1.46,-.11],[.126,1.46,-.11],26)
    strap([.126,1.46,-.11],[.16,1.46,-.11],[.16,1.478,.12],[.126,1.478,.12],26)
    strap([.126,1.478,.12],[.16,1.478,.12],[-.184,1.1,.153],[-.218,1.1,.153],26)
    strap([-.218,1.1,.153],[-.184,1.1,.153],[-.206,1.008,-.183],[-.241,1.008,-.183],26)
  }
  const n=level<2?10:7
  function point(i,r,h){
    const a=i*2*Math.PI/n
    return [.08+Math.sin(a)*r,h,.105+Math.cos(a)*r]
  }
  for(let i=0;i<n;i++){
    const id=23+i%2
    const a=point(i,.355,2.063),b=point(i+1,.355,2.063)
    const c=point(i,.638,1.873),d=point(i+1,.638,1.873)
    strap(point(i,.01,2.119),point(i+1,.01,2.119),b,a,id)
    if(level<2){
      const m=point(i+.5,.594,1.907),u=point(i+.5,.34,2.062)
      strap(a,u,m,c,id)
      strap(u,b,d,m,id)
      strap(a,point(i+.02,.35,2.062),point(i+.02,.636,1.871),c,25,0,.62)
    }else strap(a,b,d,c,id)
  }
  if(level<3)loft(25,0,0,[[1.107,.018,.018,.378,.199],[1.31,.013,.013,.333,.182],
    [2.16,.009,.009,.098,.08]],0,level?4:6,1,true)
}

const motion=ankleMotion+`
  attribute vec4 motion,canopy;
  flat varying float clothDetail;
  vec4 walkAt(float time,float phase,float height){
    return vec4(0.,0.,motion.x,motion.y);
  }
`

// Sample the same street shadow and lamp textures as the pavement. The
// detailed material already supplies skin, eye and fabric shading.
function pedestrians(clock,shade,cloth,night,tenants){
  const material=peopleMaterial(clock,{value:1},{street:true,walkingMotion:motion})
  const base=material.onBeforeCompile
  material.customProgramCacheKey=()=>tenants?'city-walk-lit-2':'city-walk-2'
  material.onBeforeCompile=shader=>{
    base(shader)
    Object.assign(shader.uniforms,{crowdNight:night,clothMap:{value:cloth},streetPlan:shade.streetPlan,
      wetStreets:shade.wet,tenantPlan:{value:tenants?.map}})
    shader.fragmentShader=`
      varying vec3 fanWorld,fanLocal,fanNormal;
      varying vec4 fanStyle;
      flat varying float clothDetail;
      uniform float crowdTime,wetStreets;
      uniform sampler2D clothMap,streetPlan,tenantPlan;
      uniform bool crowdNight;
      const vec3 sunAxis=vec3(-.715,.458,-.524);
      float dryCity;
      float daylight(vec3 p){
        return texture2D(streetPlan,.5+p.xz*vec2(1.,-1.)/1600.).r*dryCity;
      }
      vec3 irradiance(float sunlit){
        if(!crowdNight)return vec3(.47,.55,.65)+vec3(.77,.67,.51)*sunlit;
        float pool=texture2D(streetPlan,.5+fanWorld.xz*vec2(1.,-1.)/3600.).r;
        vec3 light=vec3(.126,.157,.227)+pool*vec3(.62,.508,.376);
        ${tenants?'light+=.94*texture2D(tenantPlan,.5+fanWorld.xz/1536.).rgb;':''}
        return light;
      }
    `+shader.fragmentShader.replace('#include <opaque_fragment>',`
      {
        dryCity=crowdNight?0.:1.-wetStreets;
        // Evaluate cloth derivatives on a whole primitive. Branching
        // on each fragment's range made fabric flicker at the cutoff.
        vec3 distant=outgoingLight*irradiance(daylight(fanWorld)*max(0.,dot(fanNormal,sunAxis)));
        if(clothDetail>0.){
          ${fanFinish}
          outgoingLight=mix(distant,outgoingLight,clothDetail);
        }else{
          outgoingLight=distant;
        }
        if(crowdNight){
          vec3 eye=normalize(cameraPosition-fanWorld);
          float edge=pow(clamp(1.-abs(dot(normalize(fanNormal),eye)),0.,1.),2.);
          outgoingLight+=vec3(.015,.021,.031)*edge+.009*max(0.,fanNormal.y);
        }
      }
      #include <opaque_fragment>
    `)
  }
  return material
}

function contacts(){
  return new T.ShaderMaterial({
    transparent:true,depthWrite:false,side:T.DoubleSide,
    vertexShader:`
      attribute vec4 seat,stance,canopy;
      varying vec2 xy;
      void main(){
        xy=position.xy*2.;
        vec2 side=vec2(stance.y,-stance.x);
        vec2 p=seat.xz+(.49*side*xy.x+.64*stance.xy*xy.y)*seat.w*(1.+canopy.w*.25);
        gl_Position=projectionMatrix*modelViewMatrix*vec4(p.x,seat.y+.019,p.y,1.);
      }`,
    fragmentShader:`
      varying vec2 xy;
      void main(){
        float coverage=max(0.,1.-dot(xy,xy));
        gl_FragColor=vec4(.011,.014,.023,.63*coverage*coverage);
      }`
  })
}

// Pack just the people within walking distance. One body draw per level
// also covers clothes, accessories and umbrellas. The wet mirror reuses
// their pose, with no advance of the walk or rebuilding of the figures.
function group(root,reflected,capacity,level,material,contact){
  const data=new T.InstancedInterleavedBuffer(new Float32Array(28*capacity),28)
  data.setUsage(T.DynamicDrawUsage)
  const geometry=peopleGeometry(spectator(level,streetWear),data,null)
  geometry.setAttribute('motion',new T.InterleavedBufferAttribute(data,4,20))
  geometry.setAttribute('canopy',new T.InterleavedBufferAttribute(data,4,24))
  const mesh=new T.Mesh(geometry,material)
  mesh.name='Hikari · pedestrians '+level
  mesh.visible=false
  mesh.frustumCulled=false
  root.add(mesh)
  const mirror=reflected&&level<3?mesh.clone(false):null
  if(mirror)reflected.add(mirror)
  let feet
  if(level<3){
    const base=new T.PlaneGeometry(),g=new T.InstancedBufferGeometry()
    g.setIndex(base.index)
    g.setAttribute('position',base.attributes.position)
    for(const name of ['seat','stance','canopy'])g.setAttribute(name,geometry.attributes[name])
    feet=new T.Mesh(g,contact)
    feet.name='Hikari · pedestrian shadows'
    feet.visible=false
    feet.frustumCulled=false
    root.add(feet)
  }
  let count=0
  return {
    add(p,pose,rain){
      const a=data.array,i=28*count++
      a[i]=pose.x;a[i+1]=.157;a[i+2]=pose.z;a[i+3]=p.height
      a[i+4]=pose.dx;a[i+5]=pose.dz;a[i+6]=p.phase
      a[i+7]=p.span||pose.moving?3:p.role==='phone'?.15:.41
      const shirt=pick(jackets,p.coat)
      shirt.toArray(a,i+8)
      a[i+11]=.82+.28*p.shade
      pick(complexion,p.phase*.91).toArray(a,i+12)
      a[i+15]=p.build
      const hat=p.style>.85
      ;(hat?shirt:pick(hair,p.phase/6.284)).toArray(a,i+16)
      a[i+19]=+hat
      a[i+20]=pose.pace;a[i+21]=pose.stride;a[i+22]=p.style
      a[i+23]=+(p.span>0&&p.coat<.42)
      pick(umbrellas,p.phase*1.73).toArray(a,i+24)
      a[i+27]=+(rain&&!!p.span&&p.style<.92)
    },
    finish(wet){
      mesh.visible=count>0
      geometry.instanceCount=count
      if(feet){feet.visible=mesh.visible;feet.geometry.instanceCount=count}
      if(mirror)mirror.visible=wet&&mesh.visible
      replacePrefix(data,count)
      count=0
    },
    dispose(){
      mesh.removeFromParent()
      mirror?.removeFromParent()
      feet?.removeFromParent()
      feet?.geometry.dispose()
      geometry.dispose()
    }
  }
}

export function cityPeople(root,b,shade,reflected,max){
  const {people}=b.sidewalks
  const clock={value:0},night={value:false},cloth=waveField(96)
  const material=pedestrians(clock,shade,cloth,night,b.tenants),contact=contacts()
  const groups=[0,1,2,3].map(level=>group(root,reflected,people.length,level,material,contact))
  const pose={}
  return {
    update(time,player,traffic,dark,enhanced,low){
      const dt=Math.min(.1,Math.max(0,time-clock.value))
      const radius=low?56:enhanced?195:max?138:91,rain=!!shade.wet.value
      const density=low?.28:enhanced?1:max?.76:.54
      night.value=!!dark
      for(const p of people){
        if(time<clock.value){
          p.move=p.look=p.facing=null
          p.offsetX=p.offsetZ=p.steps=p.delay=0
        }
        if(p.rank>density||rain&&!p.span&&!p.covered)continue
        if(Math.abs(player.x-p.x)>radius+p.span*.5||Math.abs(player.z-p.z)>radius+p.span*.5)continue
        if(time<p.look?.until)p.delay=(p.delay??0)+dt
        strideAt(p,time-(p.delay??0),pose)
        const d=(pose.x-player.x)**2+(pose.z-player.z)**2
        if(d>radius**2)continue
        if(d<110**2)stepAside(p,pose,player,b.solids,time)
        for(const other of traffic.loose)stepAside(p,pose,other,b.solids,time)
        if(p.move||p.look||p.facing!=null)react(p,pose,time,dt)
        const level=!low&&max&&d<16**2?0:!low&&d<32**2?1:d<67**2?2:3
        groups[level].add(p,pose,rain)
      }
      clock.value=time
      for(const g of groups)g.finish(rain&&enhanced)
    },
    dispose(){
      for(const g of groups)g.dispose()
      material.dispose()
      contact.dispose()
      cloth.dispose()
    }
  }
}

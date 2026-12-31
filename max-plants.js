import * as T from './vendor/three.core.min.js'
import {changed} from './buffer-updates.js'
import {spray} from './max-leaves.js'

// A tree is ten local metres tall. Instances scale to the height and
// available setback at each planting site. Keep the trunk, major forks
// and the silhouette of the outer limbs aligned through the LODs.
const turn=2*Math.PI,golden=Math.PI*(3-Math.sqrt(5))
const seasons={
  tsukuba:['cedar','cherry','cherry','zelkova','azalea'],
  monza:['stone pine','oak','chestnut','lime','hazel'],
  bahrain:['date palm','feather palm','yucca','sage'],
  eifel:['spruce','fir','oak','beech'],
  drift:['cedar','copper maple','red maple','ginkgo'],
  kelo:['snow spruce','snow fir','snow pine','silver fir'],
  mesa:['saguaro','yucca','sage','creosote']
}

const colour={
  cherry:[0xd97589,0xf9adc0,0xfbd4d8,0xe99aad],
  azalea:[0x5f8a31,0x827f34,0xc92e61,0xed6284],
  zelkova:[0x4f702c,0x58803e,0x89a849,0x799535],
  oak:[0x2c4a29,0x5a722e,0x667932,0x79923a],
  lime:[0x507630,0x7c9131,0x82a04e,0x5b7b26],
  chestnut:[0x354d20,0x597537,0x546922,0x6f853a],
  hazel:[0x45591e,0x687628,0x728e35,0x849345],
  beech:[0x456129,0x849746,0x5a7536,0x758d43],
  'stone pine':[0x284b36,0x3a5b34,0x415c24,0x637032],
  'red maple':[0x991915,0xcd2e10,0xe94b15,0xcc1617],
  'copper maple':[0x862619,0xc95013,0xcf4117,0xec751c],
  ginkgo:[0xc2750d,0xe2951b,0xfbd137,0xf4b20f],
  creosote:[0x5b653c,0x8b8b32,0xa69843,0xa29c4d],
  sage:[0x415c49,0x6d805a,0x7f986f,0xacb172]
}

function crown(kind,level,H){
  const {branch,offset,random,randomSequence,leaf,vertex,indices}=H
  const near=level===0,far=level===2,pine=kind==='stone pine',pink=kind==='cherry'||kind==='azalea'
  const bush=['azalea','sage','creosote','hazel'].includes(kind)
  const desert=kind==='sage'||kind==='creosote'
  const wood=pink?0x635047:desert?0xac8a68:0x806249
  const palette=colour[kind]
  const axis=[0,0,0],joint=[.21,bush?.94:pine?4.77:2.64,-.16],fork=[-.17,bush?2.77:pine?6.05:4.57,.13]
  const radius=bush?.22:pine?.31:pink?.34:.38
  branch(axis,joint,radius*1.32,radius,wood,near?12:far?4:6)
  branch(joint,fork,radius,radius*.7,wood)
  if(near)for(let j=0;j<6;j++)branch(offset(axis,j*golden,radius*2.3,-.08),offset(axis,j*golden,.18,1.36),.17,.09,wood)
  const n=bush?12:pine?15:14
  for(let i=0;i<n;i++){
    const a=i*golden+random()*.38,t=i/(n-1),shade=Math.floor((t*.42+.58*random())*palette.length)
    const tint=palette[shade]
    const h=(pine?7.43:4.38)+t*(pine?1.52:4.21)+(random()-.3)*(pine?.61:1.23)
    const r=(pine?4.4:3.91)*Math.sqrt(1-.94*t*t)*(.72+.43*random())
    const start=t<.24?joint:fork
    const bend=offset(start,a,r*.55,(h-start[1])*.39,(random()-.5)*.72)
    const end=offset(axis,a,r,h)
    const rng=randomSequence(7511+i*193)
    if(!far){
      branch(start,bend,.154,.103,wood)
      branch(bend,end,.115,.027,wood)
    }else if(i%2===0)branch(start,end,.17,.065,wood,3)
    const width=1.31+random()*.58,thick=(pine?.59:.97)*width
    for(let j=0;j<(far?4:near?17:9);j++){
      const direction=a+j*golden,tilt=((j*1.48)%2)-.76
      const len=width*(far?1.85:1.39)*(.88+rng()*.37)
      const p=offset(end,direction,-len*.24,-len*.16)
      const roll=(j%2?1:-1)*(.23+.96*rng())
      spray(H,p,direction,tilt,roll,len,len*(far?.72:.62),tint,.82+.15*tilt,pink?1:j%2,level)
    }
    if(far)continue
    // Split every scaffold into shoots with a spray of scanned individual
    // leaves. Pink spring trees carry small five-petal rosettes at the ends.
    const shots=near?16:5
    for(let j=0;j<shots;j++){
      const az=j*golden+a,rnd=randomSequence(4753+i*101+j)
      const v=((j*7.37+.7)%shots)/shots*1.87-.85
      const reach=width*(.64+.51*rnd())*Math.sqrt(Math.max(.07,1-v*v))
      const spread=offset(end,az,reach,v*thick)
      const knee=offset(end,az,.57*reach,v*.37*thick-.12)
      if(near){
        branch(end,knee,.045,.026,wood,4)
        branch(knee,spread,.023,.004,wood,3)
      }
      const color=palette[Math.floor(rnd()*4)]
      const len=near?7:3
      for(let k=0;k<len;k++){
        const u=(k+.71)/len
        const pos=spread.map((x,t)=>x*u+knee[t]*(1-u))
        const angle=az+(k%2?-1:1)*(.25+1.32*rnd())
        const size=(near?.31:.49)*(.75+rnd()*.54)
        const light=(.82+.31*v)*(.66+.52*rnd())
        leaf(pos,angle,size,(rnd()-.4)*1.74,color,light,.57,rnd)
        if(pink&&near&&k%3===1){
          const bud=offset(pos,angle,.21,.066)
          const center=vertex(bud,0xf7b343,light,.6)
          for(let m=0;m<5;m++){
            const head=offset(bud,turn*m/5,.073,.024)
            const edge=s=>vertex(offset(head,turn*m/5,.031,s*.46,s),k%2?0xffd3d9:0xfff5ed,light+.12,.63)
            indices.push(center,edge(-.037),edge(.037))
          }
        }
      }
    }
  }
}

// Spruce branches sweep down from a whorl, then curl up again at the
// tip. Narrow fans of needles grow alternately along each side. On the
// winter stage a second, thicker layer of snow sits on the upper surface.
function conifer(kind,level,H){
  const {branch,offset,random,randomSequence,vertex,indices}=H
  const near=level===0,far=level===2
  const snow=kind.startsWith('snow')||kind==='silver fir'
  const pine=kind==='snow pine',slender=kind==='fir'||kind==='snow fir'||kind==='cedar'
  const first=pine?3.32:slender?.71:1.31,step=(9.82-first)/12
  const top=[.1,10,.05]
  const needle=kind==='cedar'?0x476937:slender?0x335235:0x2f5044
  const bark=kind==='silver fir'?0xcfc4b0:0x7b563a
  branch([0,0,0],top,.208,.031,bark,near?10:far?4:5)
  if(near)for(let i=0;i<6;i++)branch(offset([0,0,0],golden*i,.42,-.14),[0,.95,0],.12,.08,bark)
  for(let j=0;j<13;j++){
    const y=first+step*j,t=(y-first)/(10-first),spread=(slender?1.88:2.54)*Math.pow(1-t,.71)+.17
    const origin=[.01*y,y,.005*y],count=6-j%2
    for(let k=0;k<count;k++){
      const angle=turn*k/count+j*golden+random()*.42
      const r=spread*(.71+random()*.47),sag=(.17+.27*random())*(snow?1.28:1)
      const hue=snow?(j%3?0xbacee4:0xdeeefa):needle
      const bright=(.77+t*.31)*(.81+random()*.37)
      const rng=randomSequence(6123+j*317+k*23)
      const limb=(d,w,lift=0)=>offset(origin,angle,r*d,r*(-sag*d+.39*d*d-.29*d)+lift,w*r)
      const span=slender?.51:.61
      const mask=snow?3:2
      const color=snow?hue:needle
      const lean=.064-sag*.78
      for(let layer=0;layer<(far?1:near?3:2);layer++){
        // From the road a horizontal branch is seen edge-on. Bank
        // alternate distant boughs so the crown retains its full volume.
        const roll=far?((j+k)%2?1:-1)*(.69+.23*rng()):layer===0?.13:layer===1?1.03:-1.03
        spray(H,origin,angle,lean+layer*.037,roll,r*(far?1.35:1.23),span*r*(far?1.67:1.24),color,bright,mask,level)
      }
      if(!near)continue
      const stages=4
      for(let q=1;q<=stages;q++){
        const d=q/stages,width=(1-.88*d)*.33*(.75+.41*rng())
        const flex=.24*d*d
        const f=d-1/stages
        branch(limb(f,0),limb(d,0),.043*(1-f)+.009,.039*(1-d)+.007,bark,3)
        for(const side of [-1,1])for(let t=0;t<3;t++){
          const u=f+.31*t/stages,reach=width*(.82+.54*rng())
          const colour=snow?0x385244:rng()<.58?0x3a5c33:0x597744
          const bud=vertex(limb(u,0),colour,bright*.46,flex)
          const tip=vertex(limb(u+.19,side*reach,-r*reach*.31),colour,bright,flex+.14)
          const edge=vertex(limb(u+.076,side*reach*.84,-r*reach*.14),colour,bright*.9,flex+.12)
          const leaf=vertex(limb(u+.18,side*reach*.44,.04),colour,bright*.77,flex+.14)
          indices.push(bud,tip,edge,bud,leaf,tip)
        }
      }
    }
  }
}

function cactus(level,H){
  const {vertex,indices,join,offset,random}=H,near=level===0
  const ribs=near?32:level===1?14:7
  function column(path){
    let last
    for(const [x,y,s,r] of path){
      const ring=[]
      for(let j=0;j<ribs;j++){
        const a=turn*j/ribs
        const u=r*(j%2===0||!near?1:.826)
        const p=[x+u*Math.cos(a)*Math.cos(s),y-u*Math.cos(a)*Math.sin(s),u*Math.sin(a)]
        ring.push(vertex(p,0x708e44,j%2?.55:.96))
        if(near&&j%2===0&&r>.14){
          for(let h=0;h<4;h++){
            const base=offset(p,a,.0,.075*h),edge=offset(base,a,.013,.038),tip=offset(base,a,.083,.023)
            indices.push(vertex(base,0xe0bd68),vertex(edge,0xe9d0a3),vertex(tip,0x685536))
          }
        }
      }
      if(last)join(last,ring)
      last=ring
    }
  }
  const trunk=[]
  for(let j=0;j<=(near?16:6);j++){
    const d=j/(near?16:6)
    trunk.push([-.14*d,d*9.5,0,.37+Math.sin(d*Math.PI)*.12])
  }
  column([...trunk,[-.14,9.77,0,.28],[-.14,9.91,0,.04]])
  for(const [sign,y,reach] of [[1,3.65,2.03],[-1,5.41,1.67]]){
    const arm=[]
    for(let k=0;k<=6;k++){
      const a=.5*Math.PI*k/6
      arm.push([sign*reach*Math.sin(a),y+1.41*(1-Math.cos(a)),sign*(Math.PI/2-a),.37-.01*k])
    }
    const tip=y+2.94+.71*random()
    arm.push([sign*reach,tip,0,.31],[sign*reach,tip+.27,0,.21],[sign*reach,tip+.35,0,.04])
    column(arm)
  }
}

function yucca(level,{branch,vertex,indices,offset,random}){
  branch([0,0,0],[.31,3.42,.11],.68,.51,0x756744)
  const center=[.31,2.47,.11]
  for(let j=0;j<85;j++){
    if(level===2&&j%3)continue
    const a=j*golden,t=j/85,r=(6.74-5.47*t*t)*(.62+.42*random())
    const h=(t-.14)*7.68,w=level===2?.67:.42
    const color=t<.13?0x967945:t<.52?0x5f713e:j%2?0xa3a954:0x7c9450
    const tip=vertex(offset(center,a,r,h),color,1.14,.26)
    const A=vertex(offset(center,a,r*.38,h*.57,-w),color,.81,.11)
    const B=vertex(offset(center,a,r*.38,h*.57,w),color,.67,.11)
    const rib=vertex(offset(center,a,r*.38,h*.58+.21),color,1.31,.12)
    const base=vertex(center,color,.44)
    indices.push(base,A,rib,base,rib,B,rib,A,tip,rib,tip,B)
  }
}

export function botany(id,prefix){
  const names=seasons[id]
  const small=new Set(names.flatMap((name,k)=>['azalea','sage','yucca','creosote','hazel'].includes(name)?[k]:[]))
  function build(k,level,H){
    const species=names[k]
    if(species.endsWith('palm'))return H.palm()
    if(species==='saguaro')return cactus(level,H)
    if(species==='yucca')return yucca(level,H)
    if(colour[species])return crown(species,level,H)
    conifer(species,level,H)
  }
  function plant(gardens,position,species,h,ratio,low=false,gap=Infinity){
    let k=species
    if(id==='bahrain')k=low?2+species%2:species%2
    else if(low)k=4
    const name=names[k]
    const width=name==='saguaro'?.23:name==='yucca'?.65:name.endsWith('palm')?.42:
      colour[name]?.57:.29
    // The outer spray extends beyond the main branch, especially low
    // on the conifers. Keep branches behind the collision barrier.
    const limit=(gap-.51)*(colour[name]?.84:name.endsWith('palm')?.9:.64)
    const spread=Math.min(limit,h*(ratio??(small.has(k)?.79:width)))
    if(spread<=0)return
    const height=h/(name.endsWith('palm')?10.3:10)
    return gardens.place(k,position,height,spread/(10*width))
  }
  return {names,build,plant,small,prefix}
}

// Keep the original instance order and the full tile bounds. Both the
// cockpit and rear camera select from the same unmodified transforms.
// Each instance is a static cluster of seven crowns in world coordinates.
function crownSelection(mesh){
  const {instanceMatrix,instanceColor,count}=mesh
  const matrices=instanceMatrix.array.slice(),colors=instanceColor.array.slice()
  const bounds=new Float32Array(4*count),indices=new Uint32Array(count)
  const matrix=new T.Matrix4(),color=new T.Color(),sphere=new T.Sphere()
  if(!mesh.geometry.boundingBox)mesh.geometry.computeBoundingBox()
  const peak=new Float32Array(count),radiusXZ=new Float32Array(count)
  const open=new Uint32Array(count),ridge=new Uint8Array(count)
  // A ridge must cover the entire horizontal footprint.
  // The frustum still tests the complete three-dimensional sphere.
  const {position}=mesh.geometry.attributes,center=mesh.geometry.boundingSphere.center
  let breadth=0
  for(let i=0;i<position.count;i++){
    breadth=Math.max(breadth,Math.hypot(position.getX(i)-center.x,position.getZ(i)-center.z))
  }
  for(let i=0;i<count;i++){
    mesh.getMatrixAt(i,matrix)
    sphere.copy(mesh.geometry.boundingSphere).applyMatrix4(matrix)
    sphere.center.toArray(bounds,4*i)
    // Woodland clusters only rotate around the vertical axis.
    radiusXZ[i]=breadth*Math.hypot(matrix.elements[0],matrix.elements[2])+.08
    peak[i]=matrix.elements[13]+matrix.elements[5]*mesh.geometry.boundingBox.max.y+.08
    // Keep a margin for floating-point projection on the longest routes.
    bounds[4*i+3]=sphere.radius+.08
    indices[i]=i
  }
  instanceMatrix.setUsage(T.DynamicDrawUsage)
  instanceColor.setUsage(T.DynamicDrawUsage)
  return (frustum,hidden,hiddenCrown,epoch)=>{
    if(!mesh.visible||!frustum.intersectsSphere(mesh.boundingSphere))return
    const planes=frustum.planes
    let visible=0,first=count,end=0
    outer:for(let i=0;i<count;i++){
      const j=4*i,x=bounds[j],y=bounds[j+1],z=bounds[j+2],r=bounds[j+3]
      for(let k=0;k<planes.length;k++){
        const {normal,constant}=planes[k]
        if(normal.x*x+normal.y*y+normal.z*z+constant< -r)continue outer
      }
      if(hiddenCrown){
        sphere.center.set(x,y,z)
        sphere.radius=r
        if(hiddenCrown(sphere))continue
      }
      if(hidden&&open[i]!==epoch){
        if(hidden(x,z,radiusXZ[i],peak[i],ridge,i))continue
        open[i]=epoch
      }
      if(indices[visible]!==i){
        indices[visible]=i
        first=Math.min(first,visible)
        end=visible+1
        mesh.setMatrixAt(visible,matrix.fromArray(matrices,i*16))
        mesh.setColorAt(visible,color.fromArray(colors,i*3))
      }
      visible++
    }
    mesh.count=visible
    if(end>first){
      changed(instanceMatrix,first,end-first)
      changed(instanceColor,first,end-first)
    }
  }
}

// At several hundred metres the outline of a treetop is still discernible
// against the sky. Cluster small, shaded crowns and cull them as a group.
export function woodland(scene,b,groves,randomSequence,cover){
  const random=randomSequence(541),{id}=b.track
  const conifer=id==='kelo'||id==='eifel'
  const palette=id==='kelo'?[0x7493ae,0xa3b7c4,0xe5eef7]:
    id==='drift'?[0x994537,0x604b2b,0xc68132]:[0x274838,0x405f2c,0x65823c]
  const positions=[],colors=[],indices=[],light=[]
  function vertex(x,y,z,light){
    positions.push(x,y,z)
    colors.push(light,light,light)
    return positions.length/3-1
  }
  for(let i=0;i<7;i++){
    const a=i*golden,k=Math.sqrt(i)*3.44,x=k*Math.cos(a),z=k*Math.sin(a)
    const h=6+random()*7,r=conifer?2.45:4.28
    const apex=vertex(x,h,z,1.31),base=vertex(x,-13,z,.17)
    const rings=conifer?[[.58,.31],[.41,.2],[.13,.73],[.06,.48],[-.21,1]]:[[.84,.79],[.31,1]]
    let previous
    for(const [y,width] of rings){
      const start=positions.length/3
      for(let j=0;j<7;j++){
        const t=a+turn*j/7,reach=r*width*(.69+.53*random())
        const lit=(.86-.36*Math.cos(t+.57))*(.63+.7*y)
        vertex(x+Math.cos(t)*reach,h*y-1.41*random(),z+Math.sin(t)*reach,lit)
        const u=start+j,v=start+(j+1)%7
        if(previous)indices.push(u,v,u-7,v,u-7,v-7)
        else indices.push(apex,u,v)
      }
      previous=start
    }
    for(let j=0;j<7;j++)indices.push(previous+j,previous+(j+1)%7,base)
    // The outer woods begin over 200 m away. A second index range
    // keeps every treetop and its tint but skips inner conifer folds
    // and alternate ring vertices when the renderer is under pressure.
    const first=base+1
    for(let j=0;j<7;j+=2){
      const k=j===6?0:j+2
      light.push(apex,first+j,first+k)
      for(let u=first;u<previous;){
        const v=u+(conifer?14:7)
        light.push(v+j,v+k,u+j,v+k,u+j,u+k)
        u=v
      }
      light.push(previous+j,previous+k,base)
    }
  }
  const geo=new T.BufferGeometry(),mat=new T.MeshBasicMaterial({vertexColors:true,side:T.DoubleSide})
  mat.onBeforeCompile=shader=>{
    shader.uniforms.canopyNoise={value:b.textures.cliffs}
    shader.uniforms.crown={value:b.textures.shoot}
    const varying='varying vec3 grovePoint;\n'
    shader.vertexShader=varying+shader.vertexShader.replace('#include <begin_vertex>',`
      #include <begin_vertex>
      grovePoint=(instanceMatrix*vec4(position,1.)).xyz;
    `)
    shader.fragmentShader=varying+'uniform sampler2D canopyNoise,crown;\n'+shader.fragmentShader.replace('#include <opaque_fragment>',`
      vec2 p=vec2(grovePoint.x+.78*grovePoint.z,grovePoint.y+.43*grovePoint.z);
      float leaf=texture2D(canopyNoise,p*.057,-.8).g;
      float twig=texture2D(canopyNoise,p*.22,-.65).r;
      vec2 shoot=fract(p*vec2(.35,.5)+leaf*.041);
      float cover=texture2D(crown,shoot*.5+vec2(0.,.5),-.37).a;
      if(cover<.13&&leaf<.16)discard;
      outgoingLight*=clamp(.34+leaf*2.56+twig*2.3+cover*.62,.53,1.87);
      #include <opaque_fragment>
    `)
  }
  geo.setAttribute('position',new T.Float32BufferAttribute(positions,3))
  geo.setAttribute('color',new T.Float32BufferAttribute(colors,3))
  geo.setIndex(indices.concat(light))
  geo.setDrawRange(0,indices.length)
  const tiles=new Map()
  for(const g of groves){
    const cell=Math.floor(g[0]/494)+128*Math.floor(g[2]/494)
    if(!tiles.has(cell))tiles.set(cell,[])
    tiles.get(cell).push(g)
  }
  const meshes=[],matrix=new T.Matrix4(),scale=new T.Vector3(),color=new T.Color()
  for(const tile of tiles.values()){
    const mesh=new T.InstancedMesh(geo,mat,tile.length)
    mesh.name=b.map.title+' · Woodland'
    for(const [i,[x,y,z,h,density]] of tile.entries()){
      const width=h*(.84+density*.47)
      matrix.makeRotationY(random()*turn).scale(scale.set(width,h,width)).setPosition(x,y-.46,z)
      mesh.setMatrixAt(i,matrix)
      mesh.setColorAt(i,color.setHex(palette[Math.floor(random()*3)]).multiplyScalar(.67+random()*.5))
    }
    mesh.computeBoundingSphere()
    scene.add(mesh)
    meshes.push(mesh)
  }
  // Reuse only the decision to draw a crown. A nearby camera might now
  // have a ridge in front of it, which just adds a few covered triangles.
  // Re-test every hidden crown, including after a reversal or a mirror pass.
  const selections=meshes.map(crownSelection)
  let epoch=0,x=Infinity,y=Infinity,z=Infinity
  return {
    select(frustum,camera,{hiddenCrown}={},scale=1){
      if(scale<=.7)geo.setDrawRange(indices.length,light.length)
      else geo.setDrawRange(0,indices.length)
      const hidden=camera&&cover?.(camera)
      if(hidden){
        const e=camera.matrixWorld.elements
        if((e[12]-x)**2+(e[14]-z)**2>64||Math.abs(e[13]-y)>1){
          x=e[12];y=e[13];z=e[14]
          epoch++
        }
      }
      for(const choose of selections)choose(frustum,hidden,hiddenCrown,epoch)
    },
    update(seconds,eye){
      for(const mesh of meshes){
        const {center,radius}=mesh.boundingSphere
        mesh.visible=center.distanceToSquared(eye)<(radius+1550)**2
      }
    },
    dispose(){
      for(const mesh of meshes){mesh.removeFromParent();mesh.dispose()}
      geo.dispose()
      mat.dispose()
    }
  }
}

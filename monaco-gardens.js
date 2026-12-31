import * as T from './vendor/three.core.min.js'
import {replacePrefix} from './buffer-updates.js'
import {gardenCells} from './gotham-visibility.js'

const tau=Math.PI*2, goldenAngle=Math.PI*(3-Math.sqrt(5))
const up=new T.Vector3(0,1,0)
function offset([x,y,z],a,r,h=0,s=0){
  const c=Math.cos(a),d=Math.sin(a)
  return [x+r*c-s*d,y+h,z+r*d+s*c]
}

// Branches, petals and leaves repeat the same UV, part and wind values.
// Index their original float32 records across species and detail levels.
// Use the bits as keys so that signed zero also survives the round trip.
function leafTable(){
  const values=[],slots=new Map()
  const record=new Float32Array(4),bits=new Uint16Array(record.buffer)
  function add(u,v,part,flex){
    record[0]=u;record[1]=v;record[2]=part;record[3]=flex
    const key=String.fromCharCode(bits[0],bits[1],bits[2],bits[3],bits[4],bits[5],bits[6],bits[7])
    let index=slots.get(key)
    if(index===undefined){
      index=slots.size
      slots.set(key,index)
      values.push(...record)
    }
    return index
  }
  function texture(){
    const height=Math.max(1,Math.ceil(slots.size/256)),data=new Float32Array(256*height*4)
    data.set(values)
    const texture=new T.DataTexture(data,256,height,T.RGBAFormat,T.FloatType)
    texture.needsUpdate=true
    return texture
  }
  return {add,texture}
}

export const leafLookup=`
  uniform highp sampler2D leafTable;
  attribute float botany;
  vec4 leafRecord(){
    int index=int(botany);
    return texelFetch(leafTable,ivec2(index&255,index>>8),0);
  }
`

// The same skeleton is used at all viewing distances. Only the number of
// rings, the leaf margins and the small secondary branches change.
function plant(kind,level,randomSequence,flora,table){
  const near=level===0,far=level===2
  const random=randomSequence(8671+kind*13)
  const positions=[],colors=[],botany=[],indices=[],shade=new T.Color()
  function vertex(p,color,light=1,sway=0,part=3,u=0,v=0){
    botany.push(table.add(u,v,part,sway))
    positions.push(...p)
    shade.setHex(color).multiplyScalar(light)
    colors.push(shade.r,shade.g,shade.b)
    return botany.length-1
  }
  function join(lower,upper){
    for(let i=0;i<lower.length;i++){
      const j=(i+1)%lower.length
      indices.push(lower[i],upper[i],upper[j],lower[i],upper[j],lower[j])
    }
  }
  function branch(p,q,r,s,tint,segments=near?7:4){
    const axis=new T.Vector3().fromArray(q).sub(new T.Vector3().fromArray(p)).normalize()
    const turn=new T.Quaternion().setFromUnitVectors(up,axis)
    const lower=[],upper=[]
    for(let i=0;i<segments;i++){
      const a=tau*i/segments,v=new T.Vector3(Math.cos(a),0,Math.sin(a)).applyQuaternion(turn)
      const edge=(p,w,k)=>vertex([p[0]+w*v.x,p[1]+w*v.y,p[2]+w*v.z],tint,k,0,0)
      lower.push(edge(p,r,i%2?.66:.83))
      upper.push(edge(q,s,i%2?.85:1))
    }
    join(lower,upper)
  }

  // Real blades bend along their midrib, with each half tilted towards
  // the stem. The silhouettes and veins come from eight scanned leaves.
  const atlas=[[8,10,157,422],[162,12,355,410],[362,22,505,377],[521,39,677,380],
    [700,14,844,434],[9,639,196,1008],[209,580,373,1024],[417,611,585,1016]]
  function leaf(from,a,length,tilt,tint,light,sway,rng){
    const [x,y,X,Y]=atlas[Math.floor(rng()*8)]
    const w=length*(X-x)/(Y-y)*.55
    const curl=(rng()-.5)*1.7,across=length*Math.cos(tilt),rise=length*Math.sin(tilt)
    const dl=length*(rng()-.65)*.45
    const p=(t,k)=>{
      const droop=tilt<0?-.12:.14
      const h=rise*t+w*(k*curl-Math.abs(k)*.28)+length*droop*Math.sin(t*Math.PI)
      const u=offset(from,a,across*t-k*w*curl*Math.sin(tilt),h,k*w+dl*t)
      return vertex(u,tint,light*(.66+.51*t-.16*k),sway*(.89+t*.31),1,
        (x+(X-x)*(.5+.5*k))/1024,1-(Y+(y-Y)*t)/1024)
    }
    const l=p(0,-1),r=p(0,1),L=p(1,-1),R=p(1,1)
    if(near){
      const m=p(.48,0)
      indices.push(l,m,r,r,m,R,R,m,L,L,m,l)
    }else indices.push(l,L,r,r,L,R)
  }

  // Distribute woody shoots through a crown, then alternate the leaves
  // down each twig. The same seed places the principal forks at each LOD.
  function canopy(center,r,h,tint,seed,scale=1){
    const rand=randomSequence(seed),rng=randomSequence(seed+417)
    const small=kind===4, emerald=kind===3
    const count=small?(near?8:4):emerald?(near?38:far?10:21):(near?46:far?9:22)
    const n=small?(near?7:4):near?10:far?5:7
    const reach=small?.19:emerald?.43:.46
    const size=reach*(near?.8:far?2.12:1.16)
    for(let i=0;i<count;i++){
      const a=i*goldenAngle+rand()*.29
      const t=((i*.618+rand()*.14)%1)*1.97-.97
      const span=Math.sqrt(Math.max(.08,1-t*t))
      const v=r*span*(.78+.28*rand())
      const k=scale*(.72+t*.35)*(.78+.42*rand())
      const end=offset(center,a,v,t*h)
      const start=offset(center,a,v*.26,t*h*.23-h*.19)
      const elbow=offset(center,a,v*.66,t*h*.63-h*.08,(rng()-.5)*.24*r)
      if(near&&!small){
        branch(center,start,.024,.017,0x53412c,3)
        branch(start,elbow,.018,.01,0x53412c,3)
        branch(elbow,end,.012,.004,0x685539,3)
      }
      const lean=emerald?1.15:small?.31:t*.45-.07
      for(let j=0;j<n;j++){
        const u=(j+rng()*.58)/n
        const base=elbow.map((x,k)=>x+(end[k]-x)*u)
        const direction=a+(j%2?1:-1)*(.24+1.43*rng())
        leaf(base,direction,size*(.61+.63*rng()),lean+(rng()-.5)*1.29,
          tint,k*(.71+.49*u)*(.7+.59*rng()),small?.12:.52,rng)
      }
    }
  }

  function palm(){
    const slender=kind===1,h=slender?7.94:7.32,w=slender?.165:.285
    const stem=t=>[(slender?.55:.32)*t*t, h*t, -.24*Math.sin(3*t)]
    const n=near?11:far?5:7,steps=near?35:far?4:10
    let previous
    // Raised rings from old leaf bases wrap all the way round the stem.
    for(let j=0;j<=steps;j++){
      const t=j/steps,base=stem(t)
      const r=w*(1.08-t*.18+.79*Math.pow(1-t,14)+.66*Math.pow(t,12))
      const shade=.93-.45*t**5
      for(const lip of near&&j>0?[1,0]:[0]){
        const row=[]
        for(let i=0;i<n;i++){
          const a=tau*(i+j*.12)/n
          const p=offset(base,a,r*(1+lip*.061),-.043*lip+.024*Math.sin(i*2+j))
          row.push(vertex(p,slender?0xb5997c:0xa8876a,shade*(lip?1.05:.93)*(.86+random()*.28),
            0,-1,p[0]-base[0],p[2]-base[2]))
        }
        if(previous)join(previous,row)
        previous=row
      }
    }
    const crown=stem(1)
    if(!far){
      for(let i=0;i<15;i++){
        const a=goldenAngle*i
        const p=offset(crown,a,w,-.17)
        const q=offset(crown,a,.36+random()*.13,-.45-random()*(slender?.96:.5))
        branch(p,q,.115,.016,i%3===0?0xb67b37:0x724022,4)
      }
      if(!slender)for(let i=0;i<5;i++){
        const a=i*goldenAngle
        branch(crown,offset(crown,a,.61,-.34),.055,.025,0xc09445)
        branch(offset(crown,a,.61,-.34),offset(crown,a,.59,-.68),.102,.026,0xc46922,6)
      }
    }
    const rand=randomSequence(137+kind)
    const count=slender?33:42,stepsLeaf=near?43:far?7:21
    for(let i=0;i<count;i++){
      const t=i/(count-1),a=i*goldenAngle+rand()*.23
      const length=(slender?2.9:3.58)*(.61+.41*Math.sin(t*Math.PI*1.27+.16))*(.83+rand()*.29)
      const rise=(slender?1.93:2.64)*t+.46*rand()
      const drop=(slender?2.39:2.56)*(1-t)**1.36
      const bend=(slender?3.18:3.64)*(1-.68*t)
      const curl=(rand()-.5)*1.25
      const width=(slender?.58:.54)*(.83+rand()*.32)
      const tint=t<.08?0x95723d:t<.2?0x69703a:t>.89?0x95a951:[0x416c40,0x596f34,0x738644,0x497444,0x648834][i%5]
      if(far&&i%3===1)continue
      const vein=(u,s=0)=>offset(crown,a,length*u,(rise-drop)*u+bend*u*(1-u),curl*u*u+s)
      const span=u=>width*(.055+Math.pow(Math.max(0,Math.sin(Math.PI*u)),.66))
      const scatter=randomSequence(423+kind*317+i)
      let last
      for(let j=0;j<=stepsLeaf;j++){
        const u=j/stepsLeaf,r=span(u),light=(.33+.81*Math.sqrt(u))*(.71+.45*t)
        const row=[]
        for(const side of [-1,0,1]){
          const p=vein(u,side*r*(far?.71:.056))
          if(side)p[1]-=r*(far?.34:.052)
          row.push(vertex(p,far?tint:0xb2a96b,light*(side?.78:1.11),u*u,2,side+1,u))
        }
        if(last)for(let k=0;k<2;k++)indices.push(last[k],last[k+1],row[k],row[k],last[k+1],row[k+1])
        if(j&&!far)for(const sign of [-1,1]){
          if(scatter()<.028)continue
          const side=sign<0?0:2
          const spread=r*(.77+.36*scatter())
          const lean=spread*(.38+.36*scatter())+.13
          const sag=spread*(.32+scatter()*.69)
          const height=spread*(.07+.17*scatter())
          const hue=light*(.71+.66*scatter())
          // Parallel leaflets taper to a point, with a crease and a
          // changing angle of incidence down each arching frond.
          const blade=(along,t,k)=>{
            const pt=vein(u-(1-along)/stepsLeaf)
            const pos=offset(pt,a,lean*t,height*Math.sin(Math.PI*t)-sag*t*t,
              sign*spread*t)
            return vertex(pos,tint,hue*k,.07+.62*u*u+.48*t,2,along,t)
          }
          const l=blade(.02,0,.69),q=blade(.98,0,.81)
          const tip=blade(.53,1,1.16)
          if(near){
            const m=blade(.07,.56,.83),n=blade(.93,.56,1.12)
            indices.push(l,m,q,q,m,n,m,tip,n)
          }else indices.push(l,tip,q)
        }
        last=row
      }
    }
  }

  function broadleaf(){
    const root=[0,0,0],knuckle=[.15,2.6,-.19],fork=[-.24,4.37,.13]
    const bark=0x78573d
    branch(root,knuckle,.36,.252,bark,near?12:6)
    branch(knuckle,fork,.27,.198,bark)
    if(near)for(let i=0;i<6;i++)branch(offset(root,i,.48),[0,1,0],.14,.11,bark)
    for(let i=0;i<12;i++){
      const a=i*goldenAngle,t=i/11
      const p=i<5?[.15-.048*i,2.6+.22*i,-.19+.04*i]:fork
      const elbow=offset(p,a,1.06+.62*random(),1.26+.93*t,random()-.5)
      const tip=offset(fork,a,(2.23+.63*random())*(1-.76*t**3),.96+2.97*t)
      const tint=[0x3b6f33,0x527437,0x3a6732,0x678737,0x506f33][i%5]
      if(near){
        const twist=offset(p,a,.72,.35+.099*i,.22*(i%2?1:-1))
        branch(p,twist,.176,.143,bark)
        branch(twist,elbow,.146,.102,bark)
      }else branch(p,elbow,.166,.102,bark)
      branch(elbow,tip,.111,.052,bark)
      canopy(tip,1.48+random()*.35,1.38+.23*random(),tint,201+i,.88+.22*t)
      if(!far){
        const q=offset(tip,a,.31,.64,1.08)
        branch(elbow,q,.064,.022,bark,4)
        canopy(q,1.04,.88,tint,290+i,1.14)
      }
    }
    canopy([0,6.6,0],2.44,2.05,0x37642c,131)
  }

  function cypress(){
    branch([0,0,0],[.1,8.65,.13],.223,.046,0x73523a)
    for(let i=0;i<21;i++){
      const t=i/20,a=goldenAngle*i,r=1-.79*t**3
      const p=[.1*t,1.96+t*7.44,.13*t]
      const q=offset(p,a,.39*r)
      if(near)branch(offset(p,0,0,-.87),q,.066,.025,0x543e28,4)
      canopy(q,r*.92,.74+.69*r,i%3?0x265544:0x416637,54+i,.75+.51*t)
    }
  }

  function blooms(){
    canopy([0,.15,0],.49,.265,0x427336,415)
    for(let i=0;i<(near?14:7);i++){
      const a=i*goldenAngle,t=i/14
      const p=offset([0,0,0],a,.48*Math.sqrt(t),.47-.16*t+random()*.087)
      const tint=[0xff315e,0xe31851,0xfff4cd,0xef4577][i%4]
      if(near){
        branch(offset(p,a,-.15,-.25),p,.01,.006,0x639632,3)
        const center=vertex(p,0xffb530,1.27,.14)
        for(let j=0;j<5;j++){
          const angle=j*tau/5
          const edge=s=>vertex(offset(p,angle,.085,.026+s*.31,s),tint,1+s*4,.19)
          indices.push(center,edge(.042),edge(-.042))
        }
      }else{
        const tip=vertex(offset(p,a,0,.075),tint)
        let start
        for(let j=0;j<4;j++){
          const v=vertex(offset(p,j*tau/4,.118,-.04),tint,.87)
          if(!j)start=v
          indices.push(v,tip,j===3?start:v+1)
        }
      }
    }
  }

  if(flora)flora.build(kind,level,{random,randomSequence,offset,branch,join,vertex,leaf,indices,palm})
  else if(kind<2)palm()
  else if(kind===2)broadleaf()
  else if(kind===3)cypress()
  else blooms()
  const geometry=new T.BufferGeometry()
  geometry.setAttribute('position',new T.Float32BufferAttribute(positions,3))
  geometry.setAttribute('color',new T.Uint8BufferAttribute(colors.map(x=>Math.min(255,Math.round(x*255))),3,true))
  const Type=botany.every(i=>i<256)?Uint8Array:botany.every(i=>i<65536)?Uint16Array:Float32Array
  geometry.setAttribute('botany',new T.BufferAttribute(new Type(botany),1))
  geometry.setIndex(indices)
  geometry.computeVertexNormals()
  geometry.computeBoundingSphere()
  geometry.boundingSphere.radius+=.23
  return geometry
}

export function createGardens(scene,b,{point,block,randomSequence,indexPlants,sunCopies=true},flora){
  const random=randomSequence(7911),clock={value:0},sunTrees=[],records={value:null}
  const names=flora?.names??['Date palms','Feather palms','Holm oaks','Italian cypresses','Geraniums']
  const beds=names.map((name,kind)=>{
    const shrubs=flora?flora.small.has(kind):kind===4
    return {name,items:[],layers:[],shrubs,range:flora?(shrubs?132:423):shrubs?118:640}
  })
  const material=new T.MeshBasicMaterial({vertexColors:true,side:T.DoubleSide})
  if(flora)material.defines={LEAF_TWIG:1}
  material.onBeforeCompile=shader=>{
    if(flora)shader.uniforms.shootMap={value:b.textures.shoot}
    shader.uniforms.leafTable=records
    shader.uniforms.gardenTime=clock
    shader.uniforms.gardenSun={value:b.sun}
    for(const key of ['wood','leaves','cutout'])shader.uniforms[key+'Map']={value:b.textures[key]}
    const varying='varying vec3 leafData,plantLocal,plantWorld;\n'
    shader.vertexShader=varying+leafLookup+`
      uniform float gardenTime;
      uniform vec3 gardenSun;
    `+shader.vertexShader.replace('#include <begin_vertex>',`
      vec4 leaf=leafRecord();
      float flex=leaf.w;
      vec3 n=normalize(mat3(instanceMatrix)*normal);
      float light=dot(n,gardenSun);
      float translucency=leaf.z>.5 ? .87*max(0.,-light):0.;
      vColor.rgb*=vec3(.53,.61,.74)+vec3(1.08,.93,.66)*(max(0.,light)+translucency);
      vec3 transformed=position;
      if(flex>0.){
        vec3 world=(instanceMatrix*vec4(position,1.)).xyz;
        float phase=gardenTime*1.8+dot(world.xz,vec2(.32,.24));
        float gust=sin(phase)+.36*sin(phase*2.17+.7*world.y);
        vec2 wind=vec2(.062,.039);
        transformed.xz+=flex*gust*vec2(dot(instanceMatrix[0].xz,wind),dot(instanceMatrix[2].xz,wind));
        transformed.y+=flex*.039*sin(phase*1.7);
      }
      leafData=leaf.xyz;
      plantLocal=position;
      plantWorld=(instanceMatrix*vec4(transformed,1.)).xyz;
    `)
    shader.fragmentShader=varying+`
      uniform sampler2D woodMap,leavesMap,cutoutMap;
      #ifdef LEAF_TWIG
        uniform sampler2D shootMap;
      #endif
    `+shader.fragmentShader.replace('#include <color_fragment>',`
      #include <color_fragment>
      if(leafData.z<.5){
        vec2 barkUV=vec2(plantLocal.x+.73*plantLocal.z,plantLocal.y*.5)*.78;
        if(leafData.z<-.5)barkUV=vec2(atan(leafData.x,leafData.y)*.15915494,plantLocal.y*.33);
        vec3 grain=texture2D(woodMap,barkUV).rgb;
        diffuseColor.rgb*=clamp(vec3(.09)+grain*vec3(2.31,3.02,3.64),.21,1.92);
      }else if(leafData.z<1.5){
        float coverage=texture2D(cutoutMap,leafData.xy).r;
        // Keep the alpha channel available for the sun reflection mask.
        if(coverage<.42)discard;
        vec3 pigment=texture2D(leavesMap,leafData.xy).rgb/max(.44,coverage);
        diffuseColor.rgb*=clamp(.27+pigment*vec3(9.4,8.2,21.),.38,2.);
      }else if(leafData.z<2.5){
        float rib=abs(leafData.x-.5);
        float fluting=texture2D(woodMap,vec2(leafData.y*.65,leafData.x*.056)).g;
        diffuseColor.rgb*=.68+.83*fluting;
        diffuseColor.rgb+=vec3(.053,.048,.009)*(1.-smoothstep(.0,.064,rib));
      }
      #ifdef LEAF_TWIG
        if(leafData.z>3.5){
          vec4 shoot=texture2D(shootMap,leafData.xy);
          if(shoot.a<.35)discard;
          diffuseColor.rgb*=clamp(.26+1.32*shoot.rgb/max(.43,shoot.a),.19,1.48);
        }
      #endif
    `)
  }

  const pots=randomSequence(8641)
  function place(k,position,height,width,rng=random){
    const matrix=new T.Matrix4().makeRotationY(rng()*tau)
    matrix.scale(new T.Vector3(width,height,width*(.91+.17*rng())))
    matrix.setPosition(...position)
    const color=new T.Color(.8+rng()*.35,.85+rng()*.28,.8+rng()*.31)
    const item={matrix,color,level:flora?3:2}
    if(beds[k].nearby?.add)return beds[k].nearby.add(item)
    beds[k].items.push(item)
    return item
  }
  function potted(position,height,width){
    place(4,position,height,width,pots)
  }
  function flowers(p,x,z){
    place(4,point(p,x,0,z),.95+random()*.44,1.35+random()*.47)
  }
  function tree(p,x,z,h,k,planter=false){
    const island=!planter&&k===0&&x===0&&z===0
    const foot=planter?.54:island?.15:.03
    const size=(h-foot)/10
    place(k,point(p,x,foot-.025,z),size,size*(.86+.24*random()))
    if(planter){
      // Cap the existing limestone container with a lip and recessed soil.
      block(b,p,x,.51,z,1.97,.112,2.6,0xffe1b6)
      block(b,p,x,.444,z,1.88,.033,2.51,0xa2734e)
      const soil=(dx,dz)=>point(p,x+dx,.569,z+dz)
      b.props.quad(soil(-.8,-1.13),soil(-.8,1.13),soil(.8,1.13),soil(.8,-1.13),0x462d20)
      for(const dx of [-.49,.49])for(const dz of [-.8,0,.8]){
        place(4,point(p,x+dx,.558,z+dz),.75+.38*random(),.92+random()*.17)
      }
    }
    if(island){
      for(const r of [3.5,4.23,5]){
        const n=Math.ceil(r*tau/.76)
        for(let i=0;i<n;i++){
          const a=(i+random()*.25)*tau/n
          place(4,point(p,r*Math.cos(a),.142,r*Math.sin(a)),.81+.63*random(),1.03+random()*.21)
        }
      }
    }
  }

  // Keep independent, low-detail crowns for the sun, wet asphalt and
  // paint. Those cameras can see behind the driver and far beyond a bend.
  function shadowCells(items,geometry){
    const span=flora?112:180,groups=new Map()
    for(const item of items){
      const m=item.matrix.elements
      const key=Math.floor(m[12]/span)+4096*Math.floor(m[14]/span)
      if(!groups.has(key))groups.set(key,[])
      groups.get(key).push(item)
    }
    for(const cluster of groups.values()){
      const shadow=new T.InstancedMesh(geometry,material,cluster.length)
      cluster.forEach(({matrix},j)=>shadow.setMatrixAt(j,matrix))
      shadow.computeBoundingSphere()
      sunTrees.push(shadow)
    }
  }

  function bounds(sphere,geometry,matrix){
    sphere.copy(geometry.boundingSphere).applyMatrix4(matrix)
    // The shader projects the wind onto the local axes, then transforms
    // it back to the world. Both operations scale the displacement.
    sphere.radius+=.04+.16*matrix.getMaxScaleOnAxis()**2
    return sphere
  }

  // Batch by species and level. Keep a stable sorting centre spanning
  // every planting site, even when a mirror sees a different subset.
  function finish(){
    const sphere=new T.Sphere(),table=leafTable()
    for(const [kind,bed] of beds.entries()){
      const {name,items,layers}=bed
      if(!items.length)continue
      bed.nearby=indexPlants?indexPlants(items,bed.range,bed.shrubs):gardenCells(items,bed.range)
      for(let level=0;level<(!flora&&kind===4?2:3);level++){
        const geometry=plant(kind,level,randomSequence,flora,table)
        const mesh=new T.InstancedMesh(geometry,material,bed.nearby?.capacity??items.length)
        mesh.name=(flora?.prefix??'Monaco')+' · '+name
        mesh.matrixAutoUpdate=mesh.matrixWorldAutoUpdate=mesh.frustumCulled=false
        mesh.boundingSphere=new T.Sphere()
        for(const item of items)mesh.boundingSphere.union(bounds(sphere,geometry,item.matrix))
        mesh.instanceMatrix.setUsage(T.DynamicDrawUsage)
        mesh.setColorAt(0,items[0].color)
        mesh.instanceColor.setUsage(T.DynamicDrawUsage)
        mesh.count=0
        mesh.visible=false
        layers.push({mesh,active:[],size:0,rows:[]})
        scene.add(mesh)
        if(sunCopies&&level===2)shadowCells(items,geometry)
      }
    }
    records.value=table.texture()
  }

  // Each camera sees a different part of the active grove. Compact only
  // visible crowns, reusing both instance buffers until their rows change.
  function selectTrees(frustum,camera,{hiddenCrown}={}){
    for(const {layers} of beds)for(const {mesh,active,size,rows} of layers){
      let count=0,changed=false
      for(let i=0;i<size;i++){
        const item=active[i]
        if(!frustum.intersectsSphere(item.bounds)||hiddenCrown?.(item.bounds))continue
        // A falling tree replaces its transform in place in the
        // planting list. Each camera and detail tier owns its cache.
        if(count>=mesh.count||rows[count]!==item.matrix){
          rows[count]=item.matrix
          mesh.setMatrixAt(count,item.matrix)
          mesh.setColorAt(count,item.color)
          changed=true
        }
        count++
      }
      mesh.count=count
      mesh.visible=count>0
      if(changed){
        replacePrefix(mesh.instanceMatrix,count)
        replacePrefix(mesh.instanceColor,count)
      }
    }
  }

  function update(seconds,wet,eye,scale=1){
    clock.value=seconds
    material.color.setHex(wet?0xacbed2:0xffffff)
    if(!eye)return
    for(const bed of beds){
      const {shrubs,range}=bed
      for(const layer of bed.layers)layer.size=0
      for(const item of bed.nearby?.at(eye.x,eye.z)??bed.items){
        const m=item.matrix.elements
        const d=(eye.x-m[12])**2+(eye.z-m[14])**2+(shrubs?(eye.y-m[13])**2:0)
        const close=(shrubs?flora?15:24:flora?31:56)*scale+(item.level===0?5:0)
        const middle=(shrubs?flora?46:109:flora?83:164)*(bed.layers.length===2?1:scale)+(item.level<=1?9:0)
        const level=d<close*close?0:d<middle*middle?1:d<range*range?2:3
        const layer=bed.layers[level]
        if(layer){
          if(level!==item.level||!item.bounds){
            item.bounds??=new T.Sphere()
            bounds(item.bounds,layer.mesh.geometry,item.matrix)
          }
          layer.active[layer.size++]=item
        }
        item.level=level
      }
    }
  }
  function dispose(){
    for(const {layers} of beds)for(const {mesh} of layers){
      scene.remove(mesh)
      mesh.dispose()
      mesh.geometry.dispose()
    }
    for(const mesh of sunTrees)mesh.dispose()
    records.value?.dispose()
    material.dispose()
  }
  return {place,tree,flowers,potted,finish,update,selectTrees,dispose,sunTrees,material,records}
}

import * as T from './vendor/three.core.min.js'

const tau=Math.PI*2, goldenAngle=Math.PI*(3-Math.sqrt(5))
const up=new T.Vector3(0,1,0)
function offset([x,y,z],a,r,h=0,s=0){
  const c=Math.cos(a),d=Math.sin(a)
  return [x+r*c-s*d,y+h,z+r*d+s*c]
}

// The same skeleton is used at all viewing distances. Only the number of
// rings, the leaf margins and the small secondary branches change.
function plant(kind,level,randomSequence){
  const near=level===0,far=level===2
  const random=randomSequence(8671+kind*13)
  const positions=[],colors=[],flex=[],indices=[],shade=new T.Color()
  function vertex(p,color,light=1,sway=0){
    positions.push(...p)
    shade.setHex(color).multiplyScalar(light)
    colors.push(shade.r,shade.g,shade.b)
    flex.push(sway)
    return flex.length-1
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
      const edge=(p,w,k)=>vertex([p[0]+w*v.x,p[1]+w*v.y,p[2]+w*v.z],tint,k)
      lower.push(edge(p,r,i%2?.66:.83))
      upper.push(edge(q,s,i%2?.85:1))
    }
    join(lower,upper)
  }

  // Rough overlapping sprays of foliage. Staggered rims break the rounded
  // profile, with brighter new leaves projecting out of the sunlit edges.
  function spray(center,r,h,tint,seed,scale=1){
    const rand=randomSequence(seed),leaves=randomSequence(seed+417)
    const n=near?10:far?5:7,rows=near?5:far?2:3
    const sway=kind===4?.14:.48
    const bottom=vertex(offset(center,0,0,-h),tint,.33*scale,sway*.4)
    const top=vertex(offset(center,0,0,h),tint,1.32*scale,sway)
    let previous
    for(let j=1;j<=rows;j++){
      const angle=Math.PI*j/(rows+1),row=[]
      for(let i=0;i<n;i++){
        const a=tau*(i+(j%2)*.4)/n
        const p=offset(center,a,r*Math.sin(angle)*(.76+.47*rand()),h*(-Math.cos(angle)+.29*(rand()-.5)))
        const k=scale*(.42+j/(rows+1)*.7)*(.75+rand()*.55)
        row.push(vertex(p,tint,k,sway*.87))
        if(near&&leaves()>.25){
          // Split each outer shoot into a fan of leaves. Oaks have broad
          // drooping tips and cypress sprays point up towards the spire.
          const oak=kind===2
          const rise=oak?-.09+.3*leaves():.12+.24*leaves()
          const base=vertex(offset(p,a,-r*.09,-h*.095),tint,k*.61,sway*.87)
          let last
          const count=oak?5:3
          for(let j=0;j<count;j++){
            const lobe=j%2?1:.35
            const side=(j/(count-1)-.5)*(oak?.39:.21)
            const tip=offset(p,a,r*lobe*(oak?.21:.13),h*(rise*lobe+.11*leaves()),r*side)
            const leaf=vertex(tip,tint,k*(.72+.85*leaves()),sway*1.24)
            if(j)indices.push(base,leaf,last)
            last=leaf
          }
        }
      }
      if(previous)join(previous,row)
      for(let i=0;i<n;i++){
        const next=row[(i+1)%n]
        if(j===1)indices.push(bottom,row[i],next)
        if(j===rows)indices.push(row[i],top,next)
      }
      previous=row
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
          const p=offset(base,a,r*(1+lip*.109),-.043*lip+.024*Math.sin(i*2+j))
          row.push(vertex(p,slender?0xb69169:0x936540,shade*(lip?1.19:.68)*(.86+random()*.24)))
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
        spray(offset(crown,a,.61,-.46),.135,.25,0xe28a20,i+103)
      }
    }
    const rand=randomSequence(137+kind)
    const count=slender?24:29,stepsLeaf=near?17:far?4:8
    for(let i=0;i<count;i++){
      const t=i/(count-1),a=i*goldenAngle+rand()*.19
      const length=(slender?2.75:3.65)*(.69+.34*Math.sin(t*Math.PI*1.33+.25))*(.93+rand()*.13)
      const rise=(slender?1.86:2.49)*t+.38*rand()
      const drop=(slender?2.12:2.27)*(1-t)
      const bend=(slender?2.7:3.2)*(1-.69*t)
      const curl=(rand()-.5)*.92
      const width=(slender?.58:.51)*(.9+rand()*.26)
      const tint=t<.2?0x66833c:t>.83?0xa1be47:[0x52913e,0x5f9f42,0x7aa441,0x438245][i%4]
      if(far&&i%4===1)continue
      // A quadratic central rib bends down at the tip. Each pair of leaves
      // fans forward, folds along its axis and hangs from a separate joint.
      const vein=(u,s=0)=>offset(crown,a,length*u,(rise-drop)*u+bend*u*(1-u),curl*u*u+s)
      const span=u=>width*(.055+Math.pow(Math.max(0,Math.sin(Math.PI*u)),.75))
      let last
      for(let j=0;j<=stepsLeaf;j++){
        const u=j/stepsLeaf,r=span(u),light=(.39+.7*Math.sqrt(u))*(.78+.38*t)
        const row=[]
        for(const side of [-1,0,1]){
          const p=vein(u,side*r*(near?.095:far?.84:.5))
          if(side)p[1]-=r*(near?.04:.36)
          row.push(vertex(p,near&&!side?0xb6b556:tint,light*(side?.85:1.14),u*u))
        }
        if(last)for(let k=0;k<2;k++)indices.push(last[k],last[k+1],row[k],row[k],last[k+1],row[k+1])
        if(j&&!far)for(const side of [-1,1]){
          const k=side<0?0:2
          const spread=r*(.92+.19*random())
          const tip=offset(vein(u),a,.36*spread+.081,-spread*(.36+random()*.38),side*spread)
          const end=vertex(tip,tint,light*(1.11+.34*random()),.24+u*.86)
          const l=side<0?row[k]:last[k],m=side<0?last[k]:row[k]
          if(near){
            const crease=offset(vein(u-.031),a,.13*spread,-.075*spread,side*spread*.63)
            const edge=vertex(crease,tint,light*(.87+.48*random()),.1+u*u)
            indices.push(l,end,edge,l,edge,m,edge,end,m)
          }else indices.push(l,end,m)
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
      const tint=[0x4c8439,0x66923b,0x49803d,0x70983a,0x528e3a][i%5]
      if(near){
        const twist=offset(p,a,.72,.35+.099*i,.22*(i%2?1:-1))
        branch(p,twist,.176,.143,bark)
        branch(twist,elbow,.146,.102,bark)
      }else branch(p,elbow,.166,.102,bark)
      branch(elbow,tip,.111,.052,bark)
      spray(tip,1.48+random()*.35,1.38+.23*random(),tint,201+i,.88+.22*t)
      if(!far){
        const q=offset(tip,a,.31,.64,1.08)
        branch(elbow,q,.064,.022,bark,4)
        spray(q,1.04,.88,tint,290+i,1.14)
      }
    }
    spray([0,6.6,0],2.44,2.05,0x37642c,131)
  }

  function cypress(){
    branch([0,0,0],[.1,8.65,.13],.223,.046,0x73523a)
    for(let i=0;i<17;i++){
      const t=i/16,a=goldenAngle*i,r=1-.79*t**3
      const p=[.1*t,1.96+t*7.44,.13*t]
      const q=offset(p,a,.51*r)
      if(near)branch(offset(p,0,0,-.87),q,.066,.025,0x543e28,4)
      spray(q,r*.86,.72+.67*r,i%3?0x336645:0x47773e,54+i,.75+.51*t)
    }
  }

  function blooms(){
    spray([0,.15,0],.49,.265,0x427336,415)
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

  if(kind<2)palm()
  else if(kind===2)broadleaf()
  else if(kind===3)cypress()
  else blooms()
  const geometry=new T.BufferGeometry()
  geometry.setAttribute('position',new T.Float32BufferAttribute(positions,3))
  geometry.setAttribute('color',new T.Uint8BufferAttribute(colors.map(x=>Math.min(255,Math.round(x*255))),3,true))
  geometry.setAttribute('flex',new T.Float32BufferAttribute(flex,1))
  geometry.setIndex(indices)
  geometry.computeVertexNormals()
  geometry.computeBoundingSphere()
  geometry.boundingSphere.radius+=.23
  return geometry
}

export function createGardens(scene,b,{point,block,randomSequence}){
  const random=randomSequence(7911),clock={value:0},sunTrees=[]
  const names=['Date palms','Feather palms','Holm oaks','Italian cypresses','Geraniums']
  const beds=names.map(name=>({name,items:[],meshes:[]}))
  const material=new T.MeshBasicMaterial({vertexColors:true,side:T.DoubleSide})
  material.onBeforeCompile=shader=>{
    shader.uniforms.gardenTime=clock
    shader.uniforms.gardenSun={value:b.sun}
    shader.vertexShader=`
      uniform float gardenTime;
      uniform vec3 gardenSun;
      attribute float flex;
    `+shader.vertexShader.replace('#include <begin_vertex>',`
      vec3 n=normalize(mat3(instanceMatrix)*normal);
      vColor.rgb*=vec3(.62,.69,.79)+vec3(.71,.61,.45)*max(0.,dot(n,gardenSun));
      vec3 transformed=position;
      if(flex>0.){
        vec3 world=(instanceMatrix*vec4(position,1.)).xyz;
        float phase=gardenTime*1.8+dot(world.xz,vec2(.32,.24));
        float gust=sin(phase)+.36*sin(phase*2.17+.7*world.y);
        vec2 wind=vec2(.062,.039);
        transformed.xz+=flex*gust*vec2(dot(instanceMatrix[0].xz,wind),dot(instanceMatrix[2].xz,wind));
        transformed.y+=flex*.039*sin(phase*1.7);
      }
    `)
  }

  function place(k,position,height,width){
    const matrix=new T.Matrix4().makeRotationY(random()*tau)
    matrix.scale(new T.Vector3(width,height,width*(.91+.17*random())))
    matrix.setPosition(...position)
    const color=new T.Color(.8+random()*.35,.85+random()*.28,.8+random()*.31)
    beds[k].items.push({matrix,color,level:2})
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

  // Reuse one draw per species and level. Changes in camera angle never
  // require a rebuild, so mirrors can cull independently of the main view.
  function repack({items,meshes}){
    for(const mesh of meshes)mesh.count=0
    for(const {matrix,color,level} of items){
      const mesh=meshes[level]
      if(!mesh)continue
      mesh.setMatrixAt(mesh.count,matrix)
      mesh.setColorAt(mesh.count++,color)
    }
    for(const mesh of meshes){
      mesh.visible=mesh.count>0
      if(!mesh.visible)continue
      mesh.instanceMatrix.needsUpdate=true
      mesh.instanceColor.needsUpdate=true
      mesh.computeBoundingSphere()
    }
  }
  function finish(){
    for(const [kind,bed] of beds.entries()){
      const {name,items,meshes}=bed
      if(!items.length)continue
      for(let i=0;i<(kind===4?2:3);i++){
        const geometry=plant(kind,i,randomSequence)
        const mesh=new T.InstancedMesh(geometry,material,items.length)
        mesh.name='Monaco · '+name
        mesh.matrixAutoUpdate=false
        mesh.instanceMatrix.setUsage(T.DynamicDrawUsage)
        meshes.push(mesh)
        scene.add(mesh)
        if(i===2){
          // Keep an independent, complete set of low-resolution crowns for
          // the fixed sunlight pass, unaffected by camera distance.
          const shadow=new T.InstancedMesh(geometry,material,items.length)
          items.forEach(({matrix},j)=>shadow.setMatrixAt(j,matrix))
          sunTrees.push(shadow)
        }
      }
      repack(bed)
    }
  }
  function update(seconds,wet,eye){
    clock.value=seconds
    material.color.setHex(wet?0xacbed2:0xffffff)
    if(!eye)return
    for(const [kind,bed] of beds.entries()){
      let changed=false
      const shrubs=kind===4
      for(const item of bed.items){
        const m=item.matrix.elements
        const d=(eye.x-m[12])**2+(eye.z-m[14])**2
        const close=(shrubs?24:56)+(item.level===0?5:0)
        const middle=(shrubs?109:164)+(item.level<=1?9:0)
        const level=d<close*close?0:d<middle*middle?1:d<640**2?2:3
        if(level!==item.level){
          item.level=level
          changed=true
        }
      }
      if(changed)repack(bed)
    }
  }
  function dispose(){
    for(const {meshes} of beds)for(const mesh of meshes){
      scene.remove(mesh)
      mesh.geometry.dispose()
      mesh.dispose()
    }
    for(const mesh of sunTrees)mesh.dispose()
    material.dispose()
  }
  return {tree,finish,update,dispose,sunTrees}
}

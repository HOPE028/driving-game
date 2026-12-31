import {BufferAttribute,BufferGeometry,Color,DoubleSide,DynamicDrawUsage,Mesh,MeshBasicMaterial,ShaderMaterial} from './vendor/three.core.min.js'
import {replacePrefix} from './buffer-updates.js'
import {randomSequence} from './scenery.js'

// One dynamic draw for all loose material. Leaf litter turns in the air,
// ceramic chips bounce and roll, and hot metal streaks follow velocity.
const leaves=[0xadbb51,0x73803e,0x96b751,0x45552a,0xd99a38]
const autumn=[[0xd14425,0xb83519,0xe8793a,0xfa934b],[0xffd23d,0xcca42a,0xce9322,0xfadc61]]
const splinters=[0x876248,0xbf914d,0x76543e,0xf3c688]
const chips=[0x8b4b2d,0xb07442,0x72402e,0x513626,0xffd65b,0xce424d]
const metal=[0xf5f1d4,0x6d8088,0x292733,0x8398a6]
const concrete=[0x939aa7,0x697181,0x848c9a,0x595f6b,0xb1b1ac,0x676975]
const glass=[0x393f48,0x7ab3ca,0xd0f0ff,0xf2fff4]

export function cityDebris(root,max,ground){
  const capacity=max?480:192,fragments=[]
  const g=new BufferGeometry()
  function attribute(){
    return new BufferAttribute(new Float32Array(36*capacity*3),3).setUsage(DynamicDrawUsage)
  }
  const v=attribute(),colors=attribute()
  g.setAttribute('position',v)
  g.setAttribute('color',colors)
  g.setDrawRange(0,0)
  const mesh=new Mesh(g,new MeshBasicMaterial({vertexColors:true,side:DoubleSide}))
  mesh.name='Hikari · fragments'
  mesh.frustumCulled=false
  mesh.visible=false
  root.add(mesh)
  const contacts=fallenShadows(root,ground)
  const color=new Color()
  let cursor=0,seq=0
  function burst(kind,x,y,z,dx,dz,speed,landed=false,wood,level){
    if(speed<.55)return
    if(landed)emitter.onLand?.(kind,x,y,z,speed)
    const random=randomSequence((x*779+z*113+speed*17+seq++*911)|0)
    const tree=kind==='tree',pot=kind==='planter',electric=kind==='signal'||kind==='lamp'||kind==='crossing'
    const pane=kind==='pane',barrier=kind==='barrier'
    const leafColors=autumn[wood?.tint-2]??leaves
    const paint=barrier?concrete:kind==='wood'?splinters:pot?chips:kind==='bin'?[0xf2e6cf,0xabbdd0,0x64868d,0x354051]:
      kind==='vending'||kind==='meter'||pane||landed&&electric?glass:metal
    const count=pane?(max?73:42):Math.ceil((max?1:.56)*(barrier?41:tree?48:pot?30:landed?18:12)*Math.min(1,.35+speed*.05))
    for(let i=0;i<count;i++){
      const f=fragments[cursor]??={}
      cursor=(cursor+1)%capacity
      const leaf=tree||pot&&random()<.38
      const spark=!leaf&&!pot&&speed>5&&(electric||kind==='rail'||kind==='car')&&random()<.5
      const slab=barrier&&i%6===0
      const size=slab?.193+.13*random():barrier?.036+.108*random()**2:
        leaf?.029+.041*random():spark?.012+.014*random():.024+.075*random()
      const r=random()-.5,a=random()*Math.PI*2
      const e=Math.min(9,speed*.52)*(.18+random()*.66)
      const spray=e*(slab?.52:landed?1.3:.8)
      const push=landed?.14*e:slab?e*.59:e*.77
      const tint=spark?0xffae41:leaf?leafColors[random()*leafColors.length|0]:paint[random()*paint.length|0]
      color.setHex(tint).multiplyScalar(spark?2.4:.74+random()*.57)
      const crown=wood&&!landed?wood.crowns[i%wood.crowns.length]:null
      const origin=crown?crown.y+r*crown.r:y+(tree&&!landed?1.6+random()*2:0)
      const spread=barrier?5.3:pane?1.41:.44
      const lift=slab||landed?1.9:4.3
      Object.assign(f,{level,x:x-dz*r*spread+(crown?.x??0),y:pane?y+(random()-.5)*2.26:origin,z:z+dx*r*spread+(crown?.z??0),
        vx:dx*push+Math.cos(a)*spray,vy:pane?random()*2.1-.6:.8+random()*lift,vz:dz*push+Math.sin(a)*spray,
        chime:pane&&i%14===0,
        life:(spark?.17:leaf?3.4:2.8)*(1+random()*.75),spark,leaf,barrier,slab,size,vein:!!wood,shard:kind==='wood',
        pitch:random()*6,yaw:a,spin:r*(slab?17:26),r:color.r,g:color.g,b:color.b})
    }
  }
  function step(dt){
    for(const f of fragments){
      if(f.life<=0)continue
      f.life-=dt
      const drag=Math.exp(-(f.leaf?1.26:f.spark?.8:.25)*dt)
      f.vx*=drag
      f.vz*=drag
      f.vy=f.vy*drag-9.81*dt
      if(f.leaf)f.vy+=Math.sin(f.pitch)*3.6*dt
      f.x+=f.vx*dt
      f.z+=f.vz*dt
      f.y+=f.vy*dt
      f.yaw+=f.spin*dt*.36
      f.pitch+=f.spin*dt
      // A car can shed fragments on an upper deck. Disambiguate the
      // road beneath, including on a grade, at the point of impact.
      if(f.level!=null||f.y<.3){
        const floor=ground(f.x,f.z,f.level)+.012
        if(f.y<floor){
          if(f.chime){
            emitter.onLand?.('glass',f.x,floor,f.z,-f.vy*.54)
            f.chime=false
          }
          f.y=floor
          f.vy=f.vy<-.72?-f.vy*(f.leaf?.13:.32):0
          f.vx*=.58
          f.vz*=.58
          f.spin*=.53
          if(!f.vy)f.pitch=0
        }
      }
    }
  }
  // Two chipped profiles share the debris batch. Rotate broken slabs
  // around their long axis and let the upward faces catch more light.
  const corners=new Float32Array(24)
  const profiles=[
    [-1.4,0,-.74, 1.24,0,-.66, 1.48,0,.5, -.79,0,.67,
      -.87,.9,-.53, 1.22,.72,-.55, .84,.68,.53, -1.1,1,.38],
    [-.97,0,-.49, 1.16,0,-.5, .74,0,.64, -.81,0,.87,
      -.49,.71,-.55, .97,.32,-.39, .62,.64,.47, -.93,.39,.63]
  ]
  const faces=[0,1,2,0,2,3,4,6,5,4,7,6,0,4,5,0,5,1,1,5,6,1,6,2,2,6,7,2,7,3,3,7,4,3,4,0]
  function rubble(n,f,x,y,z,u,q,w,pitch){
    const profile=profiles[f.slab?0:1]
    const c=Math.cos(pitch),s=Math.sin(pitch)
    for(let i=0;i<24;i+=3){
      const a=profile[i],b=profile[i+1]-.4,d=profile[i+2]
      const r=b*s+d*c
      corners[i]=x+u*a-q*r
      corners[i+1]=y+w*(.4+b*c-d*s)
      corners[i+2]=z+q*a+u*r
    }
    for(let i=0;i<faces.length;i+=3){
      const j=faces[i]*3,k=faces[i+1]*3,l=faces[i+2]*3
      const up=(corners[k+2]-corners[j+2])*(corners[l]-corners[j])-
        (corners[k]-corners[j])*(corners[l+2]-corners[j+2])
      const t=.19+Math.max(-.1,Math.min(.24,up*.105/(w*w)))+(i%2)*.024
      for(let p=n+i;p<n+i+3;p++){
        const h=faces[p-n]*3
        v.setXYZ(p,corners[h],corners[h+1],corners[h+2])
        colors.setXYZ(p,f.r*t,f.g*t,f.b*t)
      }
    }
  }
  function draw(props,x,z){
    if(props)contacts.update(props,x,z)
    if(!fragments.length)return
    let n=0
    for(const f of fragments){
      if(f.life<=0)continue
      const {x,y,z,vx,vy,vz,pitch,yaw,spark}=f
      const w=f.size*Math.min(1,f.life*(spark?14:3))*(f.shard?.39:1)
      const u=w*Math.cos(yaw),q=w*Math.sin(yaw),a=(f.shard?6.4:1.7)*Math.cos(pitch)
      if(f.barrier){
        rubble(n,f,x,y,z,u,q,w,pitch)
        n+=faces.length
        continue
      }
      if(f.vein){
        // Curl the blade around a lighter centre vein as it tumbles.
        const h=w*Math.sin(pitch)*1.31,k=w*.26
        for(const side of [-1,1]){
          v.setXYZ(n,x-q*a,y+h,z+u*a)
          v.setXYZ(n+1,x+u*side,y+k,z+q*side)
          v.setXYZ(n+2,x+q*a*.68,y-h*.68,z-u*a*.68)
          const shade=side===1?.65:1.1
          colors.setXYZ(n,f.r,f.g,f.b)
          colors.setXYZ(n+1,f.r*shade,f.g*shade,f.b*shade)
          colors.setXYZ(n+2,f.r*.76,f.g*.76,f.b*.76)
          n+=3
        }
        continue
      }
      v.setXYZ(n,x-u,y,z-q)
      v.setXYZ(n+1,x+u,y,z+q)
      if(spark)v.setXYZ(n+2,x-vx*.029,y-vy*.029,z-vz*.029)
      else v.setXYZ(n+2,x-q*a,y+w*Math.sin(pitch),z+u*a)
      for(let j=n;j<n+3;j++)colors.setXYZ(j,f.r,f.g,f.b)
      n+=3
    }
    mesh.visible=n>0
    g.setDrawRange(0,n)
    replacePrefix(v,n)
    replacePrefix(colors,n)
    if(!n){fragments.length=0;cursor=0}
  }
  const emitter={burst,step,draw,reset(){
    fragments.length=0
    cursor=seq=0
    mesh.visible=false
    contacts.reset()
    g.setDrawRange(0,0)
  }}
  return emitter
}

// Grounding for loose objects also works at night and inside the shadow
// of a tower. Project several short footprints so a pole straddling the
// curb follows both the road and the higher pavement.
function fallenShadows(root,ground){
  const capacity=192
  const geometry=new BufferGeometry()
  const points=new BufferAttribute(new Float32Array(capacity*18),3).setUsage(DynamicDrawUsage)
  const falloff=new BufferAttribute(new Float32Array(capacity*18),3).setUsage(DynamicDrawUsage)
  geometry.setAttribute('position',points)
  geometry.setAttribute('falloff',falloff)
  const material=new ShaderMaterial({
    transparent:true,depthWrite:false,side:DoubleSide,
    vertexShader:`
      attribute vec3 falloff;
      varying vec3 shade;
      void main(){
        shade=falloff;
        gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
      }`,
    fragmentShader:`
      varying vec3 shade;
      void main(){
        float alpha=max(0.,1.-dot(shade.xy,shade.xy));
        gl_FragColor=vec4(.01,.018,.028,shade.z*alpha*alpha);
      }`
  })
  const mesh=new Mesh(geometry,material)
  mesh.name='Hikari · fallen object shadows'
  mesh.frustumCulled=mesh.visible=false
  root.add(mesh)
  const corners=[-1,-1,1,-1,1,1,-1,-1,1,1,-1,1]
  let count=0,lastX=Infinity,lastZ=Infinity,last=-1
  function patch(x,z,w,d,dx,dz,alpha){
    if(count>=capacity*6||alpha<.03)return
    const y=ground(x,z)+.022
    for(let i=0;i<corners.length;i+=2){
      const u=corners[i],v=corners[i+1]
      points.setXYZ(count,x+dx*w*u-dz*d*v,y,z+dz*w*u+dx*d*v)
      falloff.setXYZ(count++,u,v,alpha)
    }
  }
  return {reset(){last=-1;mesh.visible=false},update({broken,moving},cx,cz){
    if(last===broken.length&&(cx-lastX)**2+(cz-lastZ)**2<36)return
    lastX=cx;lastZ=cz
    last=moving.size?-1:broken.length
    count=0
    for(let i=broken.length-1;i>=0&&count<capacity*6;i--){
      const obj=broken[i],{angle,kind,dx,dz,wood,slide,foot}=obj
      if(!obj.fallen||kind==='pane'||Math.abs(obj.x-cx)>85||Math.abs(obj.z-cz)>85)continue
      if(obj.shards){
        for(const part of obj.shards){
          if(!part)continue
          const {X,Y,Z,c,s}=part
          const w=part.across?part.h:(part.right-part.left)*.5
          const d=part.across?(part.back-part.front)*.5:Math.max(part.h,part.r)
          patch(X,Z,w+.19,d+.19,c,-s,.49/(1+8*Math.max(0,Y-obj.baseY-part.floor)))
        }
        if(kind==='crate')continue
      }
      if(obj.pole){
        for(const {p,radius:r} of obj.pole.patches){
          const high=Math.max(0,p.y-ground(p.x,p.z))
          patch(p.x,p.z,r*1.64,r*1.64,1,0,.65/(1+high*high*6))
        }
        continue
      }
      const x=obj.x+(slide?.x??0),z=obj.z+(slide?.z??0)
      const c=Math.cos(angle),s=Math.sin(angle)
      if(wood){
        if(obj.split)patch(obj.x,obj.z,.49,.49,1,0,.59)
        for(const lobe of wood.crowns){
          const front=lobe.x*dx+lobe.z*dz-foot,side=lobe.z*dx-lobe.x*dz
          const up=lobe.y-.15-obj.split
          const h=up*c-front*s+slide.y-lobe.r
          const along=foot+front*c+up*s
          patch(x+along*dx-side*dz,z+along*dz+side*dx,lobe.r*1.43,lobe.r*1.36,dx,dz,
            .52/(1+Math.max(0,h)*3))
        }
      }
      if(kind==='rail'){
        patch(x+.48*dx,z+.48*dz,Math.max(obj.spec.width,obj.spec.length)*.64,.63,-dz,dx,.49)
      }else{
        const width=wood?.54:kind==='lamp'||kind==='signal'?.42:.91
        const length=obj.height-.15-obj.split
        for(let u=0;u<length;u+=.63){
          const k=s*u+(1-c)*foot
          patch(x+k*dx,z+k*dz,.86,width,dx,dz,.54/(1+3*(u*c+(slide?.y??0))))
        }
      }
    }
    mesh.visible=count>0
    geometry.setDrawRange(0,count)
    replacePrefix(points,count)
    replacePrefix(falloff,count)
  }}
}

import {BufferAttribute,BufferGeometry,Color,DoubleSide,DynamicDrawUsage,Mesh,MeshBasicMaterial} from './vendor/three.core.min.js'
import {replacePrefix} from './buffer-updates.js'
import {randomSequence} from './scenery.js'

// One dynamic draw for all loose material. Leaf litter turns in the air,
// ceramic chips bounce and roll, and hot metal streaks follow velocity.
const leaves=[0xadbb51,0x73803e,0x96b751,0x45552a,0xd99a38]
const chips=[0x8b4b2d,0xb07442,0x72402e,0x513626,0xffd65b,0xce424d]
const metal=[0xf5f1d4,0x6d8088,0x292733,0x8398a6]
const glass=[0x393f48,0x7ab3ca,0xd0f0ff,0xf2fff4]

export function cityDebris(root,max,ground){
  const capacity=max?480:192,fragments=[]
  const g=new BufferGeometry()
  function attribute(){
    return new BufferAttribute(new Float32Array(3*capacity*3),3).setUsage(DynamicDrawUsage)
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
  const color=new Color()
  let cursor=0,seq=0
  function burst(kind,x,y,z,dx,dz,speed,landed=false){
    if(speed<.55)return
    if(landed)emitter.onLand?.(kind,x,y,z,speed)
    const random=randomSequence((x*779+z*113+speed*17+seq++*911)|0)
    const tree=kind==='tree',pot=kind==='planter',electric=kind==='signal'||kind==='lamp'
    const paint=tree?leaves:pot?chips:kind==='vending'||landed&&electric?glass:metal
    const count=Math.ceil((max?1:.56)*(tree?48:pot?30:landed?18:12)*Math.min(1,.35+speed*.05))
    for(let i=0;i<count;i++){
      const f=fragments[cursor]??={}
      cursor=(cursor+1)%capacity
      const leaf=tree||pot&&random()<.38
      const spark=!leaf&&!pot&&speed>5&&(electric||kind==='rail')&&random()<.5
      const size=leaf?.064+.08*random():spark?.012+.014*random():.024+.075*random()
      const r=random()-.5,a=random()*Math.PI*2
      const e=Math.min(9,speed*.52)*(.18+random()*.66)
      const spray=e*(landed?1.3:.8)
      const push=landed?.14*e:e*.77
      const tint=spark?0xffae41:leaf?leaves[random()*leaves.length|0]:paint[random()*paint.length|0]
      color.setHex(tint).multiplyScalar(spark?2.4:.74+random()*.57)
      Object.assign(f,{x:x-dz*r*.44,y:y+(tree&&!landed?1.6+random()*2:0),z:z+dx*r*.44,
        vx:dx*push+Math.cos(a)*spray,vy:.8+random()*(landed?1.9:4.3),vz:dz*push+Math.sin(a)*spray,
        life:(spark?.17:leaf?3.4:2.8)*(1+random()*.75),spark,leaf,size,
        pitch:random()*6,yaw:a,spin:r*26,r:color.r,g:color.g,b:color.b})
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
      if(f.y<.3){
        const floor=ground(f.x,f.z)+.012
        if(f.y<floor){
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
  function draw(){
    if(!fragments.length)return
    let n=0
    for(const f of fragments){
      if(f.life<=0)continue
      const {x,y,z,vx,vy,vz,pitch,yaw,spark}=f
      const w=f.size*Math.min(1,f.life*(spark?14:3))
      const u=w*Math.cos(yaw),q=w*Math.sin(yaw),a=1.7*Math.cos(pitch)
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
    g.setDrawRange(0,0)
  }}
  return emitter
}

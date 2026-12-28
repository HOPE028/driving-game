import {Batch,texture} from './scenery.js'

const sides=[-1,1]
export const shore={x:107,z:-279,w:86,d:143,level:.32}
const lakeRadius=(x,z)=>Math.hypot((x-shore.x)/shore.w,(z-shore.z)/shore.d)
const wall=(p,side)=>side<0?p.left:p.right
const clearing=s=>s<170||s>3630||(s>620&&s<875)||(s>2230&&s<2450)

// The sprites share a single atlas per stage. Draw each bough from the dark
// underside up, then let the upper needles collect a cap of fresh snow.
function foliage(snow,random){
  const canvas=document.createElement('canvas')
  canvas.width=2048;canvas.height=512
  const ctx=canvas.getContext('2d')
  ctx.lineCap='round'
  function stem(x,y,u,v,width,color){
    ctx.beginPath();ctx.moveTo(x,y);ctx.lineTo(u,v)
    ctx.strokeStyle=color;ctx.lineWidth=width;ctx.stroke()
  }
  function crown(x,y,w,h,color){
    ctx.fillStyle=color
    ctx.beginPath();ctx.ellipse(x,y,w,h,0,0,Math.PI*2);ctx.fill()
  }
  for(let i=0;i<4;i++){
    ctx.save();ctx.translate(i*512+256,0)
    ctx.beginPath();ctx.rect(-250,0,500,512);ctx.clip()
    if(snow){
      const bare=[52,96,72,160][i]
      stem(0,500,0,48,17,'#3d3641')
      stem(-5,498,-5,48,7,'#947d76')
      stem(-8,496,-8,48,3,'#dee6ef')
      for(let j=0;j<47;j++){
        const dir=j%2?1:-1,t=(47-j)/47,y=23+(445-bare)*t
        const width=(9+207*t**.8)*(.54+.46*random())
        const drop=(10+t*40)*(.42+random())
        const lit=dir<0||random()<.38
        const capped=random()<[.9,.54,.74,.29][i]
        stem(0,y,dir*width*.9,y+drop,5,'#31414a')
        for(let k=0;k<19;k++){
          const f=k/19,x=dir*width*f,v=y+drop*f
          const len=(14+random()*41)*(.24+t*.87)*(1.1-f*.65)
          const end=x+dir*len*.62
          stem(x,v,end,v+len,4+len*.13,lit?'#27454b':'#193342')
          stem(x,v,end,v+.56*len,4+len*.13,lit?'#416963':'#20434f')
          if(capped){
            const r=2+len*.25
            crown(x,v-1,2*r,r*1.2,lit?'#b8cede':'#7392ac')
            crown(x,v-r,1.7*r,r,lit?'#f0f5ff':'#adc4dd')
          }
        }
      }
    }else if(i===0){
      // Saguaro silhouettes in open stretches of the canyon.
      for(const [x,y,u,v] of [[0,500,0,32],[0,300,-85,291],[-85,291,-130,244],[-130,244,-130,130]]){
        stem(x,y,u,v,41,'#37452f')
        stem(x-6,y,u-6,v,28,'#5b693f')
        stem(x-12,y,u-12,v,7,'#a1924f')
      }
    }else if(i===1){
      for(let j=0;j<95;j++){
        const a=(random()-.5)*2.6,r=160+random()*290
        const x=Math.sin(a)*r*.58,y=485-Math.cos(a)*r
        ctx.fillStyle=['#726438','#41492b','#8a803b','#b39b58'][j%4]
        ctx.beginPath();ctx.moveTo(-10,501);ctx.lineTo(x,y);ctx.lineTo(10,501);ctx.fill()
      }
    }else{
      for(let j=0;j<110;j++){
        const a=(random()-.5)*2.7,r=180+random()*215
        const x=Math.sin(a)*r*.51,y=467-Math.cos(a)*r
        stem(0,508,x,y,6,'#624631')
        for(let k=0;k<17;k++){
          const u=x+random()*67-33,v=y+random()*90-45
          crown(u,v,9+random()*15,12,i===2?'#69532c':'#494631')
          crown(u-3,v-8,13,9,i===2?'#bc913f':'#85804e')
          if(random()<.66)crown(u-6,v-13,8,6,i===2?'#eac16a':'#b3aa65')
        }
      }
    }
    ctx.restore()
  }
  return texture(ctx,1)
}

function plant(b,[x,y,z],species,h,ratio,random){
  if(b.plant)return b.plant([x,y,z],species,h,ratio)
  const u=species*.25,uv=[u+.003,.015,u+.247,.979]
  const a=random()*Math.PI,r=h*ratio,dx=r*Math.cos(a),dz=r*Math.sin(a)
  const light=.75+random()*.34
  function layer(l,w,shade){
    b.trees.quad([x-l,y,z-w],[x+l,y,z+w],[x+l,y+h,z+w],[x-l,y+h,z-w],0xffffff,uv,shade)
  }
  layer(dx,dz,light)
  layer(-dz,dx,light*.88)
}

// Lay the same silhouette over the snow in the sun's direction. Short
// pieces follow the crest of a hill instead of hovering above the slope.
function shade(b,p,x,h,species,point){
  const across=.88*p.nx+.65*p.nz,along=.88*p.nz-.65*p.nx
  if(x*across>0||h*Math.abs(across)<5)return
  const u=species*.25
  function end(t,side){
    const d=t*h*1.42,w=side*h*.21
    const q=b.track.sample(p.s+along*d-across*w)
    return point(q,x+across*d+along*w,.013)
  }
  for(let j=0;j<6;j++){
    const a=j/6,c=(j+1)/6
    b.shade.quad(end(a,-1),end(a,1),end(c,1),end(c,-1),
      0x41628b,[u+.004,a,u+.246,c])
  }
}

// Vary the cross-section beyond each ploughed bank. A second descending
// face sinks below the coarse terrain so no crack shows on a steep grade.
function verges(b,snow,point,random){
  const {centerline:line,length}=b.track
  for(const side of sides){
    const bank=line.map(p=>{
      const d=wall(p,side)
      const phase=2*Math.PI*p.s/length
      const ridge=Math.sin(phase*7+side*1.6)+.6*Math.cos(phase*15+side)
      let h=1.24+1.31*ridge+.31*Math.sin(phase*45)
      if(snow&&b.map&&side>0&&p.s>173&&p.s<369)h=Math.min(.32,h)
      return {h,ridge,foot:point(p,side*(d+2),.08),
        crest:point(p,side*(d+8),h),toe:point(p,side*(d+14),-10)}
    })
    for(let i=0;i<line.length;i++){
      const j=(i+1)%line.length,p=line[i],a=bank[i],c=bank[j]
      const light=.89+side*.04*a.h*(p.nx*.75+p.nz*.55)
      const u=p.s/10,v=(line[j].s||length)/10
      b.grass.quad(a.foot,c.foot,c.crest,a.crest,0xffffff,[u,0,v,.6],light)
      b.grass.quad(a.crest,c.crest,c.toe,a.toe,0xffffff,[u,.6,v,1.88],.74)
      if((snow&&b.map&&side>0&&p.s>173&&p.s<369)||a.ridge<-.75||(snow&&clearing(p.s))||random()>(snow?.42:.23))continue
      const f=.35+.65*random(),setback=2+6*f,x=side*(wall(p,side)+setback)
      const pos=point(p,x,f*a.h-(snow?.7:.1))
      const species=Math.floor(random()*4)
      if(!snow){
        if(species===0&&random()<.68)continue
        const h=species===0?3+random()*3:1+random()*1.7
        plant(b,pos,species,h,[.34,.56,.94,.84][species],random)
        continue
      }
      const h=6+random()*14
      // Keep even the widest branches behind the snowbank.
      plant(b,pos,species,h,Math.min(.17+random()*.13,(setback-1)/h),random)
      if(!b.map)shade(b,p,x,h,species,point)
    }
  }
}

// A single continuous height field supports distant scenery, including the
// valleys visible between successive switchbacks. Keep it under the road,
// even at crests, then let it rise back into undulating hills in the distance.
function terrain(b,snow,random){
  const {centerline:line}=b.track
  const route=line.filter((_,i)=>i%5===0)
  const xs=line.map(p=>p.x),zs=line.map(p=>p.z)
  const candidates=[]
  function site(x,z){
    let best=Infinity,near
    for(const p of route){
      const dist=(x-p.x)**2+(z-p.z)**2
      if(dist<best){best=dist;near=p}
    }
    const gap=Math.sqrt(best)-Math.max(near.left,near.right)
    const t=Math.min(1,Math.max(0,(gap-26)/110))
    // A broad sandstone ridge hides the edge of the ground mesh when
    // looking down from Mesa's high switchbacks. Blend back into the
    // same valley floor on either side of the ridge.
    const ridge=snow?0:Math.max(0,1-((gap-158)/65)**2)
    const hill=15+32*ridge*ridge+9*Math.sin(x*.03+z*.01)+7*Math.cos(z*.026)+5*random()
    const y=near.baseY-4+t*t*(3-2*t)*(hill-near.baseY)
    const v=[x,y,z]
    if(snow&&b.map&&gap>4){
      const distance=lakeRadius(x,z)
      if(distance<1.38){
        v[1]=distance<.93?shore.level-2:
          Math.min(y+2,shore.level+2)+(distance-1.1)*4
        if(distance<1.1)return v
      }
    }
    if(snow&&gap>(clearing(near.s)?52:14)&&gap<130){
      plant(b,[x,v[1]-1,z],Math.floor(random()*4),11+17*random(),.28,random)
    }else if(!snow&&gap>40)candidates.push({x,y,z,gap})
    return v
  }
  const left=Math.min(...xs)-265,right=Math.max(...xs)+265
  const front=Math.min(...zs)-265,rear=Math.max(...zs)+265
  let previous
  for(let z=front;z<=rear;z+=14){
    const row=[]
    for(let x=left;x<=right;x+=14){
      const p=site(x+random()*5,z+random()*5),i=row.length
      if(previous&&i){
        const a=previous[i-1],c=previous[i],d=row[i-1]
        const light=.88+Math.max(-.24,Math.min(.2,((c[1]-a[1])*.75+(d[1]-a[1])*.55)/17))
        b.grass.quad(a,c,p,d,0xffffff,undefined,light)
      }
      row.push(p)
    }
    previous=row
  }
  return candidates
}

// Erosion cuts vertical channels through warm horizontal sandstone beds.
// One repeating tile carries both scales of detail across the cliff faces.
function sandstone(random){
  const canvas=document.createElement('canvas')
  canvas.width=canvas.height=512
  const ctx=canvas.getContext('2d')
  ctx.fillStyle='#f8e6cd';ctx.fillRect(0,0,512,512)
  for(let i=0;i<1400;i++){
    const x=random()*512,y=random()*512
    ctx.fillStyle=i%2?'#6a252610':'#ffffe410'
    for(const offset of [0,-512]){
      ctx.fillRect(offset+x,y,40+random()*330,1+random()**3*12)
      ctx.fillRect(x,offset+y,.4+random()**4*12,15+random()*150)
    }
  }
  return texture(ctx)
}

function mesas(b,sites,random){
  b.rock=new Batch('Sandstone cliffs',sandstone(random))
  function formation(x,y,z,size,height,spire=false){
    const n=b.map?(size<51?24:38):size<51?10:20
    const width=.61+random()*.39,top=.24+random()*.45
    const bench=.18+.12*Math.sin(x*.04)
    const ring=Array.from({length:n},(_,i)=>{
      const angle=Math.PI*2*i/n,r=.63+.37*random()
      return [width*r*Math.cos(angle),r*Math.sin(angle),random()*.06]
    })
    // Cut each interval at the same fault lines from rim to base.
    // Keep the original footprint and random sequence, so the extra
    // fluting never extends toward the course or moves the next pillar.
    const cuts=b.map?3:2
    const ribs=[]
    for(let i=0;i<n;i++){
      const a=ring[i],c=ring[(i+1)%n]
      for(let k=0;k<cuts;k++){
        const f=k/cuts
        const angle=(i+f)*2*Math.PI/n
        const fissure=Math.max(0,Math.sin(11*angle+x*.5)+.56*Math.cos(19*angle+z))**2
        ribs.push({dx:a[0]+(c[0]-a[0])*f,dz:a[1]+(c[1]-a[1])*f,
          dh:a[2]+(c[2]-a[2])*f,angle,fissure})
      }
    }
    let last
    // The smaller formations taper into uneven fins. Shift the upper
    // layers sideways to break the silhouette in groups of neighbours.
    const tip=.6*top, lean=spire ? .16*Math.sin(z*.21) : 0
    const beds=spire ? [[-1,1],[0,.95,0xac5238],[bench,.72,0xe38a52],[bench+.05,.56,0xf4ac6c],
        [.43,.48,0xb9593b],[.49,.47,0xf09559],[.78,tip+.04,0xd26740],[.83,tip,0x963e2e],
        [.87,tip+.05,0x8e3f31],[.97,tip+.04,0xba573e],[1,tip-.04,0xf4975f],[1,0,0xea9357]]
      : [[-2,1],[0,.98,0xcf7953],[bench,.8,0xdb8a5c],
        [bench+.16,top+.08,0xc5744d],[bench+.21,top,0xe18e60],[.69,top-.05,0xbd5d40],
        [.73,top-.08,0xe58b57],[.91,top-.08,0xac5139],[.96,top-.06,0x964231],
        [1,top-.1,0xd98358],[1,0,0xde8759]]
    for(const [h,r,color] of beds){
      const next=ribs.map(({dx,dz,dh,angle,fissure})=>{
        const flake=.5+.5*Math.sin(7*angle+13*h+x)
        const loss=(.06+.054*flake)*fissure+.049*flake
        const radius=r*(1-loss)
        return [x+size*(radius*dx+lean*Math.max(0,h)),y+height*(h+(r?dh:0)),z+size*radius*dz]
      })
      if(last)for(let i=0;i<ribs.length;i++){
        const j=(i+1)%ribs.length,dx=last[j][0]-last[i][0],dz=last[j][2]-last[i][2]
        const sun=(.55*dx-.75*dz)/Math.hypot(dx,dz)
        const shade=.52+Math.max(0,sun)*.78+(h===1||h<.56?.15:0)
        b.rock.quad(last[i],last[j],next[j],next[i],color,[i/(4*cuts),last[i][1]/38,(i+1)/(4*cuts),next[i][1]/38],shade)
      }
      last=next
    }
  }
  const footprints=[]
  for(let attempt=0;attempt<640;attempt++){
    const {x,y,z,gap}=sites[Math.floor(random()*sites.length)]
    const size=attempt<125?65+random()*57:18+random()*32
    if(size>gap-8||gap>size*3+55)continue
    if(footprints.some(a=>(a.x-x)**2+(a.z-z)**2<(.84*(a.size+size))**2))continue
    footprints.push({x,z,size})
    formation(x,y,z,size,size*(.34+random()*.87))
  }
  // A lone pillar opposite the windpump, then groups on the outside of
  // selected bends, visible from the braking zone.
  for(const [s,side,size,height] of [
    [123,1,15,29],[351,-1,10,19],[372,-1,16,27],[387,-1,9,13],
    [1001,-1,12,17],[1020,-1,13,30],
    [1809,-1,15,25],[1821,-1,8,12],
    [2004,1,12,27],[2812,-1,17,39],
  ]){
    const p=b.track.sample(s),d=side*(wall(p,side)+size+5)
    formation(p.x+d*p.nx,p.baseY,p.z+d*p.nz,size,height,true)
  }
}

function cabin(b,p,x,point,block){
  const side=Math.sign(x),snow=0xeaf5ff,wood=x<0?0xa8372d:0x923229,cream=0xffebc5
  block(b,p,x,-.2,0,8,11,10,wood)
  for(const dir of sides){
    const roof=(w,z,dy)=>point(p,x+dir*w,8.28-w*.68+dy,z)
    b.props.quad(roof(0,-5.6,0),roof(4.7,-5.6,0),roof(4.7,5.6,0),roof(0,5.6,0),snow,undefined,dir<0?1:.76)
    b.props.quad(roof(4.7,-5.6,0),roof(4.7,5.6,0),roof(4.7,5.6,-.31),roof(4.7,-5.6,-.31),cream)
    for(const z of [-5.02,5.02]){
      b.props.quad(roof(0,z,-.2),roof(4,z,-.2),point(p,x+dir*4,5,z),point(p,x,5,z),wood)
      const edge=z*1.12
      b.props.quad(roof(0,edge,0),roof(4.7,edge,0),roof(4.7,edge,-.34),roof(0,edge,-.34),cream)
      block(b,p,x+dir*3.97,2.6,z,.21,5,.16,cream)
    }
    const w=x+dir*1.9
    block(b,p,w,3.6,5.05,1.7,1.92,.12,cream)
    block(b,p,w,3.6,5.13,1.42,1.63,.08,0xf09a3d)
    block(b,p,w,3.6,5.19,.09,1.63,.06,0x4a3533)
    block(b,p,w,3.74,5.19,1.42,.09,.06,0x4a3533)
  }
  for(const z of [-3.1,0,3.1]){
    block(b,p,x-side*4,3.65,z,.18,1.75,1.68,cream)
    block(b,p,x-side*4.13,3.65,z,.1,1.52,1.43,0xffac51)
    block(b,p,x-side*4.2,3.65,z,.07,1.52,.09,0x493439)
  }
  block(b,p,x,2.1,5.08,1.74,4.1,.18,cream)
  block(b,p,x,2,5.2,1.48,4,.09,0x683329)
  block(b,p,x,3.53,5.26,1.03,.61,.07,0xf19a49)
  block(b,p,x+.52,2.34,5.35,.18,.18,.19,0xd1b46f)
  block(b,p,x,6.37,5.12,1.03,1.02,.16,cream)
  block(b,p,x,6.37,5.24,.81,.85,.12,0x342d37)
  block(b,p,x+1.85,7.6,-2,.87,3.58,.88,0x503d3d)
  block(b,p,x+1.85,9.41,-2,1.18,.21,1.18,snow)
}

// Open timberwork keeps the forest visible between the tower legs. Sink
// the posts below the valley floor where the bank falls away behind them.
function lookout(b,p,x,point,block){
  const timber=0x513e39,trim=0xffebc5,snow=0xeaf5ff
  for(const i of sides)for(const j of sides){
    block(b,p,x+i*2.4,3.5,j*2.4,.46,21,.46,timber)
  }
  for(const side of sides){
    for(const across of [false,true]){
      const face=(u,y,d)=>across ? point(p,x+u,y,side*d) : point(p,x+side*d,y,u)
      for(let i=0;i<3;i++)for(const dir of sides){
        const y=i*4.6
        const end=(sign,h)=>face(dir*sign*2.4,h,2.43+.08*dir)
        b.props.quad(end(-1,y),end(-1,y+.35),end(1,y+4.95),end(1,y+4.6),timber)
      }
      for(let i=-2;i<=2;i++){
        const u=i*1.19
        b.props.quad(face(u-.07,15.5,2.72),face(u+.07,15.5,2.72),
          face(u+.07,17.5,2.72),face(u-.07,17.5,2.72),trim)
      }
      b.props.quad(face(-3.5,17.905,3.5),face(3.5,17.905,3.5),
        face(.3,20.6,.3),face(-.3,20.6,.3),snow,undefined,side<0?1:.69)
    }
  }
  block(b,p,x,14,0,7.1,.56,7.1,timber)
  block(b,p,x,14.33,0,7.12,.14,7.12,snow)
  block(b,p,x,15,0,5.5,1.3,5.5,0x992d27)
  block(b,p,x,16.55,0,5.4,1.8,5.4,0xffac51)
  block(b,p,x,17.6,0,7,.35,7,timber)
  block(b,p,x,17.83,0,7.02,.15,7.02,snow)
  block(b,p,x,20.6,0,.66,.2,.66,timber)
  block(b,p,x,22,0,.14,2.7,.14,timber)
  block(b,p,x,23.4,0,.32,.43,.32,0xe84325)
}

function windpump(b,p,x,point,block){
  const steel=0x44414a
  for(const side of sides){
    const beam=(y,z=0,w=0)=>point(p,x+side*(.27+(14-y)*.13)+w,y,z)
    b.props.quad(beam(-7),beam(-7,0,.24),beam(14,0,.24),beam(14),steel)
    for(let j=0;j<4;j++){
      const y=2+j*3
      b.props.quad(beam(y),beam(y+.15),point(p,x,y+1.65,0),point(p,x,y+1.5,0),steel)
      block(b,p,x,y,-.18,2*(.32+(14-y)*.13),.21,.38,steel)
    }
  }
  const blade=(a,r)=>point(p,x+Math.cos(a)*r,14+Math.sin(a)*r,.48)
  for(let j=0;j<17;j++){
    const a=j*2*Math.PI/17
    b.props.quad(blade(a,.04),blade(a+.17,.04),blade(a+.09,2),blade(a,2),steel)
    b.props.quad(blade(a,1.67),blade(a+.24,1.67),blade(a+.34,3.65),blade(a+.07,3.65),0xd1bda2)
    b.props.quad(blade(a+.07,3.65),blade(a+.34,3.65),blade(a+.34,3.92),blade(a+.07,3.92),0xb93624)
  }
  block(b,p,x,14,.49,.96,.96,.8,0xb93624)
}

export function stageLandscape(b,{point,block,randomSequence}){
  const snow=b.track.id==='kelo',random=randomSequence(snow?657:378)
  if(!b.map)b.trees=new Batch(snow?'Frosted spruce':'Desert scrub',foliage(snow,random),{alphaTest:.33})
  if(snow&&!b.map)b.shade=new Batch('Spruce shadows',b.trees.mat.map.clone(),{
    transparent:true,depthWrite:false,polygonOffset:true,polygonOffsetFactor:-1,polygonOffsetUnits:-2,opacity:.23,
  })
  const sites=terrain(b,snow,random)
  if(!snow)mesas(b,sites,random)
  verges(b,snow,point,random)
  if(snow&&!b.map)for(const [s,side] of [[143,-1],[2350,1]]){
    const p=b.track.sample(s)
    lookout(b,p,side*(wall(p,side)+12),point,block)
  }
  const landmarks=snow?[[45,-1],[116,1],[-225,1],[684,1],[741,1],[830,-1]]:[[99,-1],[-173,1]]
  for(const [s,side] of landmarks){
    const p=b.track.sample(s)
    const x=side*(wall(p,side)+9)
    if(b.map)b.stageSite(p,x)
    else if(snow)cabin(b,p,x,point,block)
    else windpump(b,p,x,point,block)
  }
}

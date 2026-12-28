import {Batch,texture,packScenery,groundTexture,paintDetail,randomSequence,rubberTexture,treesTexture} from './scenery.js'
import {createShadowGround} from './shadow-ground.js'
import {bindWeather} from './wet-weather.js'
import {cullScenery} from './scenery-culling.js'
import {city} from './city-layout.js'
import {bayWater,cityOptics,tenantLight} from './city-optics.js'
import {localSun} from './city-daylight.js'
import {cityRoads} from './city-roads.js'
import {CityProps} from './city-props.js'
import {cityDebris} from './city-debris.js'
import {sidewalks} from './city-sidewalks.js'
import {cityPeople} from './city-people.js'
import {foliage,plant,rustle} from './city-trees.js'
import {streetLights} from './street-lights.js'
import {exits} from './city-routes.js'
import {buildRoutes} from './city-route-art.js'
import {summitHaze} from './city-summits.js'
import {timberAtlas,lanternGlow,townHouse,festival} from './city-old-town.js'
import {blade,cityAtlas,floors,paving,poster,posterDirectory,shopDirectory,store,vending} from './city-art.js'

const sides=[-1,1]
const dark=0x283544,steel=0x81858a,ivory=0xf9eedb,vermilion=0xf04225

// Sun shadows are painted into a plan of the flat streets. Store one
// coverage value per ground texel so overlapping towers cast a single shade.
function cityShadows(max,blocks){
  const canvas=document.createElement('canvas')
  canvas.width=canvas.height=max?3072:2048
  const c=canvas.getContext('2d')
  const scale=canvas.width/1600
  c.scale(scale,scale)
  c.translate(800,800)
  c.fillStyle='white'
  c.fillRect(-800,-800,1600,1600)
  c.fillStyle='black'
  for(const [x,z,w,d,h] of blocks){
    const a=x-w/2,b=x+w/2,u=z-d/2,v=z+d/2
    const dx=h*.75/.48,dz=h*.55/.48
    c.beginPath()
    c.moveTo(a,u);c.lineTo(b,u);c.lineTo(b+dx,u+dz)
    c.lineTo(b+dx,v+dz);c.lineTo(a+dx,v+dz);c.lineTo(a,v)
    c.fill()
  }
  return texture(c,2)
}

// Local +X points to the right, positive depth away from the viewer.
// This also gives the incoming driver's frame at each intersection.
export function streets(b){
  function frame(x,z,rx,rz){
    const at=(u,y,d)=>[x+rx*u+rz*d,y,z+rz*u-rx*d]
    function wall(batch,u,y,d,w,h,uv,color=0xffffff,light=1){
      const l=u-w/2,r=u+w/2,a=y-h/2,t=y+h/2
      batch.quad(at(l,a,d),at(r,a,d),at(r,t,d),at(l,t,d),color,uv,light)
    }
    function strip(batch,u,d,w,h,y,color,uv){
      const l=u-w/2,r=u+w/2,a=d-h/2,t=d+h/2
      batch.quad(at(l,y,a),at(r,y,a),at(r,y,t),at(l,y,t),color,uv)
    }
    function box(u,y,d,w,h,depth,color,batch=b.props){
      const l=u-w/2,r=u+w/2,a=d-depth/2,t=d+depth/2
      const lo=y-h/2,hi=y+h/2
      const A=at(l,lo,a),B=at(r,lo,a),C=at(r,lo,t),D=at(l,lo,t)
      const E=at(l,hi,a),F=at(r,hi,a),G=at(r,hi,t),H=at(l,hi,t)
      const front=.75*rz-.55*rx,left=.75*rx+.55*rz
      const face=f=>.49+.63*Math.max(0,f)
      batch.quad(A,B,F,E,color,undefined,face(front))
      batch.quad(C,D,H,G,color,undefined,face(-front))
      batch.quad(D,A,E,H,color,undefined,face(left))
      batch.quad(B,C,G,F,color,undefined,face(-left))
      batch.quad(E,F,G,H,color,undefined,1.07)
      if(lo>.17)batch.quad(A,B,C,D,color,undefined,.34)
    }
    function fixture(kind,u,d,w,depth,h,batches,draw){
      const [cx,,cz]=at(u,0,d)
      return b.solids.fixture(kind,cx,cz,rx?w:depth,rx?depth:w,h,batches,draw)
    }
    return {at,box,wall,strip,fixture}
  }
  return frame
}

function shopfront(b,p,u,d,w,id,shadow,max){
  const {at,box,wall}=p
  b.sidewalks.shop(p,u,d,w,id)
  b.tenants?.add(at(u,0,d-1.15),id)
  const color=[0x148261,0xc33024,0x253249,0x764436,0xfdbf35,0x11858a,0xd15179,0x184bad][id]
  const l=u-w/2,r=u+w/2
  if(id===1||id===3||id===6){
    // Folded fabric projects from beneath the fascia. Short scallops and
    // ivory stripes distinguish the florist from the solid ramen awning.
    const n=id===6?19:1
    for(let i=0;i<n;i++){
      const a=l+w*i/n,c=l+w*(i+1)/n
      const fabric=i%2?ivory:color
      b.props.quad(at(a,2.96,d),at(c,2.96,d),at(c,2.61,d-1.6),at(a,2.61,d-1.6),fabric)
      wall(b.props,(a+c)/2,2.49,d-1.6,c-a,.26,undefined,fabric,.79)
    }
    for(const x of [l+.13,r-.13]){
      box(x,1.44,d-1.46,.065,2.66,.065,dark)
    }
    const [x,,z]=at(u,0,d-1)
    const [a,,c]=at(l,0,d-1)
    shadow.push([x,z,2*Math.abs(a-x)||1.6,2*Math.abs(c-z)||1.6,2.8])
  }
  if(id===3||id===6){
    for(const x of [l+1.1,r-1.1]){
      p.fixture('planter',x,d-1.04,1.51,.95,1.15,[b.props,b.relief],()=>{
        box(x,.45,d-1.04,1.38,.6,.78,0xad7958)
        box(x,.86,d-1.04,1.51,.48,.95,0x526d31)
        if(max)for(const i of [-.55,-.14,.25,.54]){
          box(x+i,1.14-Math.abs(i)*.16,d-1,.33,.19,.66,i<0?0xf6c054:0xe17067,b.relief)
        }
      })
    }
  }else if(id===7||id===0){
    const machine=p.fixture('vending',l+.92,d-.42,1,.8,2.16,[b.props,b.city],()=>{
      // Leave room for the sheet metal to deform in front of the case.
      box(l+.92,1.16,d-.34,1,2,.64,0xb92026)
      for(const k of sides)box(l+.92+.485*k,1.16,d-.74,.03,2,.16,0x8a201d)
      for(const y of [.18,2.14])box(l+.92,y,d-.74,.96,.04,.16,0xa9201e)
      const n=max?6:4
      const [x,y,r,t]=vending
      for(let j=0;j<n;j++)for(let i=0;i<4;i++){
        const u=x+(r-x)*i/4,v=y+(t-y)*j/n
        wall(b.city,l+.545+i*.25,.16+(j+.5)*2/n,d-.83,.25,2/n,[u,v,u+(r-x)/4,v+(t-y)/n])
      }
    })
    const [a,,c]=at(0,0,0),[x,,z]=at(0,0,1)
    machine.panel={nx:x-a,nz:z-c}
  }
}

function building(b,p,u,d,w,depth,count,kind,shops,max,random,shadow,address){
  const {at,wall,box,strip}=p
  const l=u-w/2,r=u+w/2,end=d+depth
  const [cx,,cz]=at(u,0,d+depth/2),[x,,z]=at(l,0,d)
  const width=2*Math.abs(cx-x),length=2*Math.abs(cz-z)
  // Draw all lot choices in the original order. Changing a storefront in
  // Shirakawa must not move a tree, signal or building elsewhere in town.
  const tone=.87+random()*.17
  const shop=shops?(address?.shop??(random()*8|0)):null
  const bladeSide=shops&&(address||random()<.62)?(address||random()<.5?1:-1):0
  const bladeId=bladeSide?(address?.sign??(random()*16|0)):null
  const billboard=shops&&random()<.13?(random()*8|0):null
  const rooftop=shops&&billboard===null&&random()<.53
  const old=city.district(cx,cz)
  const h=old?townHouse(b,p,u,d,w,depth,shops,max):4+count*3.3
  b.solids.addBox(cx,cz,width,length,h)
  shadow.push([cx,cz,width,length,h])
  b.occluders.push({x:cx,y:h/2,z:cz,nx:1,nz:0,w:width/2,h:h/2,d:length/2})
  if(old)return
  function side(a,s,c,t,front){
    const A=at(a,.15,s),B=at(c,.15,t),C=at(c,h,t),D=at(a,h,s)
    const span=Math.hypot(c-a,t-s)
    const sun=(.75*(B[2]-A[2])-.55*(B[0]-A[0]))/span
    const light=tone*(.59+.77*Math.max(0,sun))
    const E=at(a,4,s),F=at(c,4,t)
    b.city.quad(E,F,C,D,0xffffff,floors(kind,span,count),light)
    if(!front||!shops){
      b.city.quad(A,B,F,E,0xffffff,floors(kind,span,1),light*.76)
      return
    }
    const n=address?1:Math.max(1,Math.round(w/10)),unit=w/n
    for(let j=0;j<n;j++){
      const centre=l+unit*(j+.5)
      const id=b.business(p,centre,(shop+j*5)%8,!!address)
      wall(b.city,centre,2.075,d,unit,3.85,store(id,1),0xffffff,light*.5+.65)
      shopfront(b,p,centre,d,unit,id,shadow,max)
    }
  }
  side(l,d,r,d,true);side(r,d,r,end,false)
  side(r,end,l,end,false);side(l,end,l,d,false)
  strip(b.props,u,d+depth/2,w,depth,h,0x948e87)
  if(!shops)return
  box(u,4.06,d-.26,w+.04,.2,.63,kind===4?steel:ivory)
  if(bladeSide){
    const off=u+bladeSide*(w/2-.65)
    const size=Math.min(9,h-4)
    const sign=blade(bladeId)
    box(off,4.1+size/2,d-.81,.28,size+.14,1.28,0x383e49)
    for(const side of sides){
      const a=d-.81-side*.6,c=d-.81+side*.6
      const atSign=(v,y)=>at(off+.15*side,y,v)
      b.city.quad(atSign(a,4.1),atSign(c,4.1),atSign(c,4.1+size),atSign(a,4.1+size),0xffffff,sign,1.2)
    }
  }
  if(billboard!==null){
    const height=Math.min(w*.47,6.5)
    box(u,h+height*.5,d+1,height*2+.3,height+.3,.4,dark)
    wall(b.city,u,h+height*.5,d+.78,height*2,height,poster(b.boards(cx,cz,billboard)))
  }else if(rooftop){
    box(u,h+1.2,d+depth*.47,w*.57,2.4,depth*.68,steel)
    if(max)box(u,h+3.8,d+depth*.47,.085,3.6,.085,dark)
  }
  if(max){
    for(const k of sides)box(u+k*(w/2-.15),h/2,d-.08,.24,h,.24,0xbbb6ad,b.relief)
    if(kind===0||kind===6){
      for(let y=4;y<h;y+=3.3)box(u,y,d-.23,w,.18,.48,ivory,b.relief)
    }
  }
}

// A row of shops on either side of the starting avenue. Each tuple
// selects a facade, ground-floor tenant and double-sided blade sign.
const arcadeWest=[[1,0,3],[2,2,0],[6,3,6],[2,1,1],[0,7,5],[4,4,9],[1,5,3]]
const arcadeEast=[[5,2,0],[1,5,3],[6,6,2],[4,0,13],[2,4,14],[0,1,7],[3,7,5]]

function boulevard(b,frame,shadow,max){
  const random=randomSequence(6189)
  // Shadow sampling only needs the horizontal paving faces in the atlas.
  // Index the existing vertices and leave the shop walls out of the grid.
  const walk={pos:b.city.pos,idx:[]}
  function sidewalk(p,w,d,offset=0){
    p.strip(b.city,0,offset,w,d,.15,0xffffff,paving(w,d))
    walk.idx.push(...b.city.idx.slice(-6))
  }
  function street(x,z,rx,rz,length,inset,downtown,park){
    b.sidewalks.street(x,z,rx,rz,length,inset,downtown||!!city.district(x,z),park)
    const p=frame(x,z,rx,rz)
    const {at,box,strip,wall}=p
    wall(b.props,0,.065,0,length,.17,undefined,0x928983)
    strip(b.paint,0,.12,length,.24,.155,0xdfd6c8)
    strip(b.paint,0,2,length-4,.31,.155,0xecc245)
    const span=length-2*inset
    if(!park){
      const n=Math.max(1,Math.round(span/(downtown?13:18)))
      const w=span/n
      const arcade=Math.abs(x)===city.halfWidth&&Math.abs(z)<length*.5?(x<0?arcadeWest:arcadeEast):null
      for(let i=0;i<n;i++){
        const u=(i+.5)*w-span*.5
        const d=4.45+random()*1.6
        const floors=downtown?4+(random()*7|0):2+(random()*6|0)
        const kind=downtown?random()*7|0:[0,1,2,6][random()*4|0]
        const [type,shop,sign]=arcade?.[i]??[]
        building(b,p,u,d,w-.24,13+random()*3,floors,type??kind,true,max,random,shadow,
          shop!=null?{shop,sign}:null)
      }
    }
    const n=Math.max(2,Math.round(length/32))
    for(let i=0;i<n;i++){
      // Keep the path between the shrine gates clear on odd-length rows.
      const u=park&&rz&&2*i+1===n?13:length*((i+.5)/n-.5)
      const fixture=p.fixture('lamp',u,.66,.18,.18,7.6,[b.props],joint=>{
        box(u,.31,.66,.26,.32,.26,0x454b52)
        box(u,.58,.66,.16,.24,.16,0x545a62)
        box(u,1.26,.66,.16,1.12,.16,0x545a62)
        box(u,4.67,.66,.14,5.72,.14,0x646971)
        joint()
        box(u,7.54,-.36,.13,.13,2.16,steel)
        box(u,7.49,-1.44,.43,.22,1.03,steel)
        box(u,7.36,-1.44,.39,.05,.97,0xffedb3)
      })
      b.lamps.push({position:at(u,7.34,-1.44),fixture})
      if(!downtown||i%2===0){
        const [tx,,tz]=at(u+5,0,1.1)
        strip(b.props,u+5,1.1,1.7,1.44,.154,0x544d3e)
        plant(b,tx,tz,5.4+random()*2.2,2+(i%2))
      }
      // Suspend the utility cables on brackets attached to the shops.
      // Knocking down a freestanding lamp never leaves a cable floating.
      if(!downtown&&!park&&max&&!city.district(x,z)){
        const gap=length/n
        box(u,8.18,4.89,.12,.14,3.26,steel,b.relief)
        box(u,8.55,3.36,.085,.88,.085,dark,b.relief)
        if(i>0)for(const high of [8.25,8.96]){
          const cable=t=>at(u-gap*t,high-2.24*t*(1-t),3.36)
          for(let j=0;j<6;j++){
            const a=cable(j/6),c=cable((j+1)/6)
            b.relief.quad(a,c,[c[0],c[1]+.036,c[2]],[a[0],a[1]+.036,a[2]],dark)
          }
        }
      }
      if(i%2===0){
        const off=u-5.7
        p.fixture('rail',off,.43,6.08,.08,1.02,[b.relief],()=>{
          for(const k of [-3,0,3])box(off+k,.58,.43,.08,.88,.08,0xe2e2d7,b.relief)
          // Use continuous beams with intermediate vertices at the posts.
          for(const h of [.56,.95])for(let j=-3;j<3;j++){
            const a=j+off,c=a+1
            wall(b.relief,a+.5,h,.394,1,.067,undefined,0xe4e5dc,.82)
            strip(b.relief,a+.5,.43,1,.072,h+.0335,0xe4e5dc)
            b.relief.quad(at(a,h-.0335,.466),at(c,h-.0335,.466),at(c,h+.0335,.466),at(a,h+.0335,.466),0xa3a8aa)
          }
        })
      }
    }
  }
  function lot(block){
    const {minX:l,maxX:r,minZ:a,maxZ:t,park}=block
    const w=r-l,d=t-a,x=(l+r)*.5,z=(a+t)*.5
    const p=frame(x,z,1,0)
    const central=Math.abs(x)<260&&Math.abs(z)<270
    const lookout=l===-147&&a===-365
    sidewalk(p,w,d)
    street(x,t,1,0,w,4.4,central,park)
    street(x,a,-1,0,w,4.4,central,park)
    street(l,z,0,1,d,22.4,central,park)
    street(r,z,0,-1,d,22.4,central,park)
    if(park){
      p.strip(b.props,0,0,w-10,d-10,.16,0x768a45)
      p.strip(b.props,0,0,w,6,.17,0xcfaf83)
      for(let j=0;j<100;j++){
        const tx=(random()-.5)*(w-18),tz=(random()-.5)*(d-18)
        if(Math.abs(tz)>6&&Math.hypot(lookout?x+tx-r+22:tx,tz)>19)plant(b,x+tx,z+tz,6+random()*10,j%4)
      }
      if(lookout)tower(b,frame(r-22,z,1,0))
      else for(const side of sides){
        const gate=frame(x+side*(w/2-6),z,0,-side)
        for(const k of sides){
          const [gx,,gz]=gate.at(k*3,0,0)
          b.solids.addBox(gx,gz,.87,.87,7.8)
          gate.box(k*3,3.9,0,.7,7.8,.7,vermilion)
          gate.box(k*3,.58,0,.87,1.16,.87,dark)
        }
        gate.box(0,5.62,0,9.4,.49,.6,vermilion)
        gate.box(0,7.2,0,11.4,.6,1,vermilion)
        gate.box(0,7.68,0,12,.45,1.4,dark)
      }
    }else{
      for(const k of sides){
        const count=central||x>260?13+Math.floor(24*random()):5+Math.floor(9*random())
        building(b,p,k*(w-48)/4,-16,Math.min(37,(w-52)/2),32,count,3+(random()*3|0),false,max,random,shadow)
      }
    }
  }
  city.blocks.forEach(lot)
  // Split both the pavement and frontages at the expressway entrances.
  const {minX:l,maxX:r,minZ:a,maxZ:t}=city.bounds
  for(const [x,z,rx,rz,length] of [[(l+r)/2,t,-1,0,r-l],[(l+r)/2,a,1,0,r-l],[l,(a+t)/2,0,-1,t-a],[r,(a+t)/2,0,1,t-a]]){
    const cuts=[-length/2,length/2]
    for(const exit of exits){
      if(exit.dx!==rz||exit.dz!==-rx)continue
      const u=rx*(exit.x-x)+rz*(exit.z-z)
      cuts.push(u-exit.halfWidth,u+exit.halfWidth)
    }
    cuts.sort((a,b)=>a-b)
    for(let j=0;j<cuts.length;j+=2){
      const span=cuts[j+1]-cuts[j],count=Math.ceil(span/145),w=span/count
      for(let i=0;i<count;i++){
        const u=cuts[j]+(i+.5)*w
        const p=frame(x+rx*u,z+rz*u,rx,rz)
        sidewalk(p,w,34,17)
        street(x+rx*u,z+rz*u,rx,rz,w,0,false,false)
      }
    }
  }
  return walk
}

function tower(b,p){
  // Set the observation deck above the roofs, in sight down Hikari Ave.
  const at=(x,y,z)=>p.at(x*.76,y*.68,z*.76)
  const box=(x,y,z,w,h,d,c)=>p.box(x*.76,y*.68,z*.76,w*.76,h*.68,d*.76,c)
  function beam(a,c,size,color){
    for(const axis of [0,2]){
      const high=q=>{const v=q.slice();v[axis]+=size;return v}
      b.props.quad(a,c,high(c),high(a),color)
    }
  }
  const radii=[18,13,9,7,5,4.7,4.5,4.1,3.6,3,2.5,2,1.6,1.3]
  for(const i of sides)for(const j of sides){
    const [x,,z]=at(i*17,0,j*17)
    b.solids.addBox(x,z,2.42,2.42,7)
  }
  for(let i=1;i<radii.length;i++){
    const r=radii[i-1],s=radii[i],y=i*10,c=i%5===0?ivory:vermilion
    for(const k of sides){
      box(k*s,y,0,.66,.7,2*s,c)
      box(0,y,k*s,2*s,.7,.66,c)
      for(const j of sides){
        const base=at(k*r,y-10,j*r)
        beam(base,at(k*s,y,j*s),.99,c)
        beam(base,at(-k*s,y,j*s),.45,c)
        beam(base,at(k*s,y,-j*s),.45,c)
      }
    }
  }
  for(const [h,w] of [[60,22],[112,11]]){
    box(0,h,0,w,5,w,ivory)
    box(0,h,0,w+.3,3.5,w+.3,0x31567b)
    box(0,h+3,0,w+1,1,w+1,vermilion)
  }
  for(let i=0;i<6;i++)box(0,133+i*6,0,1.5-i*.2,6,1.5-i*.2,i%2?vermilion:ivory)
}

// Keep painted markings and pavement in the very same shade as the tar.
// The puddle shader is installed first so all weather uniforms survive.
function shadeStreets(meshes,max,sun){
  const wet={value:0},streetPlan={value:null}
  for(const key of ['city','road','paint','props','timber']){
    const mat=meshes[key].material
    const base=mat.onBeforeCompile
    mat.userData.nightEmission=(mat.userData.nightEmission??'')+`
      vec2 planUv=vec2(.5)+cityPoint.xz*vec2(1.,-1.)/3600.;
      float poolLight=texture2D(blockShadow,planUv).r;
      ${key==='road'||key==='paint'?'':'poolLight*=1.-smoothstep(.25,7.,cityPoint.y);'}
      ${max&&(key==='road'||key==='paint')?`
        // The high span has its own lamps at 17.4 metre intervals.
        if(cityPoint.z< -1408.&&abs(cityPoint.x-750.)<438.&&cityPoint.y>20.){
          vec2 local=vec2(mod(cityPoint.x-750.+8.7,17.4)-8.7,abs(cityPoint.z+1420.)-8.11);
          poolLight=exp2(-dot(local,local)*.027);
        }
      `:''}
      outgoingLight+=diffuseColor.rgb*vec3(.62,.408,.217)*poolLight*${key==='road'?'(rain?1.95:1.)':'1.'};
    `
    mat.customProgramCacheKey=()=>key+'-street-shade'
    mat.onBeforeCompile=(shader,renderer)=>{
      base.call(mat,shader,renderer)
      shader.uniforms.blockShadow=streetPlan
      shader.uniforms.wetSky=wet
      const pos='varying vec3 cityPoint;\n'
      shader.vertexShader=pos+shader.vertexShader.replace('#include <begin_vertex>',
        '#include <begin_vertex>\ncityPoint=position;')
      shader.fragmentShader=pos+`
        uniform sampler2D blockShadow;
        uniform float wetSky;
      `+shader.fragmentShader.replace('#include <opaque_fragment>',`
        if(!night){
          vec2 groundUv=vec2(.5)+cityPoint.xz*vec2(1.,-1.)/1600.;
          float cover=1.-texture2D(blockShadow,groundUv).r;
          cover*=1.-step(800.,max(abs(cityPoint.x),abs(cityPoint.z)));
          float strength=(1.-wetSky*.97)*(1.-smoothstep(.2,7.,cityPoint.y));
          float shade=${sun?'streetShade(cityPoint,cover*strength)':'cover*strength'};
          outgoingLight*=mix(vec3(1.22,1.12,1.),vec3(.53,.66,.89),shade);
        }
        if(abs(cityPoint.x+844.)<8.){
          float tunnel=smoothstep(0.,12.,min(cityPoint.z+211.,-72.-cityPoint.z));
          float amber=.87+.13*cos(.54*cityPoint.z);
          outgoingLight*=mix(vec3(1.),vec3(.48,.34,.20)*amber,tunnel);
        }
        #include <opaque_fragment>
      `)
    }
    sun?.receive(mat,true)
  }
  return {wet,streetPlan}
}

export function cityScenery(root,max,scene,ultra=false){
  const overlay={polygonOffset:true,polygonOffsetFactor:-1,polygonOffsetUnits:-2}
  const b={
    road:new Batch('City · asphalt',groundTexture('road','city')),
    paint:new Batch('City · street markings',null,{...overlay,...paintDetail()}),
    rubber:new Batch('City · tyre wear',rubberTexture(),{...overlay,transparent:true,depthWrite:false}),
    props:new Batch('City · architecture and streetlights'),
    relief:new Batch('City · street furniture'),
    city:cityAtlas(max),timber:timberAtlas(max),bloom:lanternGlow(),
    business:shopDirectory(),craft:shopDirectory(),boards:posterDirectory(),
    trees:new Batch('City · woodland',treesTexture(),{alphaTest:.34}),
    crowns:new Batch('City · street trees',foliage(),{alphaTest:.34}),detailed:max,
    occluders:[],solids:new CityProps(city.heightNear),sidewalks:sidewalks(),lamps:[],tenants:ultra?tenantLight():null
  }
  // Keep the building footprints in paint order. Night drives use
  // the street lamps and never need the daytime shadow canvas.
  const frame=streets(b),shadow=[]
  const lights=cityRoads(b,frame)
  const walk=boulevard(b,frame,shadow,max)
  festival(b,frame,max)
  if(b.tenants)for(const tower of b.occluders)b.tenants.roof(tower)
  buildRoutes(b,frame,max)
  b.sidewalks.clearPaths(b.solids)
  b.solids.tag()
  const shadowGround=createShadowGround({...b,grass:walk}),meshes={}
  for(const [key,batch] of Object.entries(b)){
    if(batch instanceof Batch)meshes[key]=batch.finish(root,true,key==='relief'?120:175)
  }
  const weather=bindWeather(scene,meshes,null,max)
  const horizon=ultra?1450:1080
  summitHaze(meshes.hills.material,horizon)
  if(max)meshes.road.material.defines={DETAILED_PUDDLES:1,HINOKI_TUNNEL:1}
  const sun=ultra?localSun(meshes,b.solids):null
  const shade=shadeStreets(meshes,max,sun)
  const wind=rustle(meshes.crowns.material,shade.wet)
  const optics=ultra?cityOptics(meshes,b.tenants,shade.wet):null
  if(!ultra)bayWater(meshes.bay.material,wind,shade.wet)
  for(const mesh of Object.values(meshes))packScenery(mesh)
  b.solids.bind(meshes)
  b.solids.debris=cityDebris(root,max,city.heightNear)
  const people=cityPeople(root,b,shade,ultra?weather.reflected:null,max)
  const removeCulling=cullScenery(scene,Object.values(meshes))
  const ranges=[]
  for(const [key,mesh] of Object.entries(meshes)){
    const near=key==='relief'||key==='trees'||key==='crowns'||key==='signals'||key==='bloom'
    function add(tile,distance){
      const {center,radius}=tile.geometry.boundingSphere
      ranges.push({tile,x:center.x,z:center.z,range:(radius+distance)**2})
    }
    // Tall islands cross several tiles. Keep their silhouettes intact
    // until the farthest faces have faded all the way into the haze.
    const land=key==='hills'||key==='terrain'
    const reach=near?(ultra?330:max?280:195):land?horizon:ultra?860:535
    mesh.traverse(tile=>add(tile,reach))
    const image=weather.reflected.children.find(m=>m.geometry===mesh.geometry)
    image?.traverse(tile=>add(tile,near?90:200))
  }
  let lastX=Infinity,lastZ=Infinity,lamps,daylight
  return {...weather,meshes,shadowGround,occluders:b.occluders,props:b.solids,
    daylight:sun?.render,people,
    setWet(rain,night=false){
      shade.wet.value=rain?1:0
      meshes.bloom.material.visible=night
      if(night)lamps??=streetLights(root,weather.reflected,b.lamps,b.solids,false,3600)
      lamps?.setNight(night)
      if(night&&daylight){
        daylight.dispose()
        daylight=null
      }
      if(!night)daylight??=cityShadows(max,shadow)
      shade.streetPlan.value=night?lamps.map:daylight
      weather.setWet(rain,night)
      meshes.foundation.material.color.copy(meshes.metal.material.color)
    },
    update(time,x,z,traffic,fraction,enhanced){
      wind.value=time
      meshes.timber.material.userData.breeze.value=time
      lights(time)
      optics?.update(time,x,z,traffic,fraction,enhanced,scene.userData.night)
      lamps?.update()
      b.solids.debris.draw(b.solids,x,z)
      if((lastX-x)**2+(lastZ-z)**2<64)return
      lastX=x;lastZ=z
      for(const entry of ranges){
        const visible=(entry.x-x)**2+(entry.z-z)**2<entry.range
        entry.tile.layers.mask=visible?1:0
      }
    },
    dispose(){
      removeCulling()
      people.dispose()
      weather.dispose()
      daylight?.dispose()
      sun?.dispose()
      optics?.dispose()
      lamps?.dispose()
    }}
}

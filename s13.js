// Velocity's S13 drift build. Coordinates are metres in the same +Z-forward
// chassis frame as the imported cars. Keep body vertices in that frame for
// impact deformation and the reduced meshes used by ghosts and AI opponents.
import * as T from 'three'
import {mergeGeometries} from './vendor/utils/BufferGeometryUtils.js'
import {addInterior} from './s13-interior.js'

const {sin,cos,PI}=Math
const {lerp,clamp,smoothstep}=T.MathUtils
const sides=[-1,1]
const samples=(n,fn)=>Array.from({length:n+1},(_,i)=>fn(i/n))
const between=(a,b,t)=>a.map((v,i)=>lerp(v,b[i],t))

function surface(rows){
  const points=[],uv=[],indices=[],cols=rows[0].length
  rows.forEach((row,j)=>row.forEach((p,i)=>{
    const k=j*cols+i
    points.push(...p)
    uv.push(i/(cols-1),j/(rows.length-1))
    if(i&&j)indices.push(k-cols-1,k-cols,k, k-cols-1,k,k-1)
  }))
  const g=new T.BufferGeometry()
  g.setAttribute('position',new T.Float32BufferAttribute(points,3))
  g.setAttribute('uv',new T.Float32BufferAttribute(uv,2))
  g.setIndex(indices)
  g.computeVertexNormals()
  return g
}

function finish(name,color,metalness=.1,roughness=.45,extra={}){
  return new T.MeshStandardMaterial({name,color,metalness,roughness,side:T.DoubleSide,...extra})
}

function artwork(name,w,h,draw){
  const canvas=document.createElement('canvas')
  canvas.width=w;canvas.height=h
  const ctx=canvas.getContext('2d')
  ctx.textAlign='center'
  draw(ctx)
  const map=new T.CanvasTexture(canvas)
  map.colorSpace=T.SRGBColorSpace
  map.anisotropy=4
  return finish(name,0xffffff,.12,.34,{map,alphaTest:.45})
}

// Batch the many small pieces of trim into one draw per finish and rig part.
function parts(){
  const groups=new Map()
  function add(m,g){
    if(!groups.has(m))groups.set(m,[])
    groups.get(m).push(g)
  }
  return {
    add,
    skin:(m,rows)=>add(m,surface(rows)),
    box(m,x,y,z,w,h,d,rx=0,ry=0,rz=0){
      add(m,new T.BoxGeometry(w,h,d).rotateX(rx).rotateY(ry).rotateZ(rz).translate(x,y,z))
    },
    line(m,r,points){
      const path=new T.CatmullRomCurve3(points.map(p=>new T.Vector3(...p)))
      add(m,new T.TubeGeometry(path,Math.max(2,points.length*2),r,6))
    },
    attach(parent,prefix){
      for(const [material,list] of groups){
        const mesh=new T.Mesh(list.length===1?list[0]:mergeGeometries(list),material)
        mesh.name=prefix+'_'+material.name
        parent.add(mesh)
      }
    }
  }
}

function wheels(model,spec){
  const rubber=finish('Rubber',0x1d1e22,0,.78)
  const alloy=finish('Alloy',0xd3a366,.82,.28)
  const bright=finish('Lip',0xd4d7d9,.9,.19)
  const disc=finish('Disc',0x55565b,.68,.38)
  const paint=finish('Caliper',0xd91620,.32,.31)
  const dark=finish('Hub',0x14161a,.38,.42)
  const radius=spec.wheelRadius
  for(const s of sides){
    const rim=parts(),brake=parts()
    const ring=(m,section)=>rim.skin(m,section.map(([x,r])=>
      samples(64,t=>[s*x,r*cos(2*PI*t),r*sin(2*PI*t)])))
    const barrel=(m,x,r,d)=>rim.add(m,new T.CylinderGeometry(r,r,d,40).rotateZ(PI/2).translate(s*x,0,0))
    // Rounded sidewall, four circumferential grooves, stepped polished lip.
    const tread=[[-.095,radius]]
    for(const x of [-.069,-.023,.023,.069])tread.push([x-.004,radius],[x-.002,radius-.006],[x+.002,radius-.006],[x+.004,radius])
    ring(rubber,[[-.1,.221],[-.113,.243],[-.115,.285],[-.11,.309],...tread,
      [.095,radius],[.11,.309],[.116,.291],[.118,.274],[.116,.257],[.11,.235],[.104,.221]])
    for(const r of [.25,.283,.291])ring(rubber,[[.116,r-.002],[.119,r],[.116,r+.002]])
    ring(bright,[[-.103,.232],[.111,.235],[.116,.23],[.115,.223],[.108,.221],[.061,.22]])
    ring(alloy,[[.065,.22],[.067,.21],[.053,.206]])
    ring(dark,[[.054,.206],[-.101,.206],[-.103,.232]])
    barrel(disc,-.016,.169,.026)
    barrel(dark,.01,.082,.047)
    barrel(alloy,.047,.074,.05)
    barrel(dark,.074,.032,.009)
    barrel(bright,.08,.022,.006)
    for(let i=0;i<6;i++){
      // The faces dish back toward the centre, with bevels along each edge.
      const a=i*PI/3
      rim.skin(alloy,[[.051,.059,.033],[.082,.05,.027],[.171,.082,.022],[.218,.084,.027]].map(([r,x,w])=>
        [[-.027,-w],[0,-w],[.005,-w+.005],[.005,w-.005],[0,w],[-.027,w],[-.027,-w]].map(([dx,z])=>
          [s*(x+dx),r*cos(a)-z*sin(a),r*sin(a)+z*cos(a)])))
    }
    for(let i=0;i<5;i++){
      const a=(i+.5)*2*PI/5
      rim.add(bright,new T.CylinderGeometry(.009,.009,.014,6).rotateZ(PI/2).translate(s*.076,.048*cos(a),.048*sin(a)))
    }
    brake.box(paint,s*.009,.015,-.143,.06,.136,.05,.13)
    for(const end of sides){
      const suffix=(end>0?'F':'R')+(s>0?'L':'R')
      const hub=new T.Group(),wheel=new T.Group()
      hub.name='Hub'+suffix;wheel.name='Wheel'+suffix
      hub.position.set(s*spec.trackWidth/2,radius,end*spec.wheelbase/2)
      hub.add(wheel);model.add(hub)
      rim.attach(wheel,wheel.name)
      brake.attach(hub,hub.name)
    }
  }
}

export function buildSilvia(spec){
  const model=new T.Group()
  const body=parts(),{skin,box,line,add}=body
  const paint=finish('Paint',0xffffff)
  const trim=finish('Trim',0x15161b,.24,.35)
  const black=new T.MeshBasicMaterial({name:'Recess',color:0x080a0e,side:T.DoubleSide})
  const metal=finish('Metal',0xb5bdc4,.8,.28)
  const glass=finish('Glass',0x0f1b26,.22,.15,{transparent:true,polygonOffset:true,polygonOffsetFactor:1,polygonOffsetUnits:2})
  const mirror=finish('Mirror',0xcdd5de,1,.055)
  const amber=finish('Amber',0xff7705,.33,.24,{emissive:0xce4101,emissiveIntensity:.6})
  const head=finish('Headlight',0xe5ebff,.35,.16,{emissive:0xdaecff,emissiveIntensity:1.9})
  const red=finish('Tail',0xc00b1d,.28,.25,{emissive:0xee0012})
  const brake=finish('Brake',0xb60511,.2,.22,{emissive:0xef0006})
  const scarlet=finish('Stripe',0xf21933,.22,.29)

  const axle=spec.wheelbase/2
  const belt=z=>.806-.142*Math.max(0,(z-.75)/1.35)**1.55+.045*Math.max(0,-z/2.1)
  // Each end wraps around the corners. The same profile is sampled by the
  // bonnet, boot, fenders, light clusters, grille and bumper covers.
  function endZ(s,x,y){
    const taper=.05*smoothstep(y,.451,.514)+.046*smoothstep(y,.585,s>0?.694:.859)
    return s*(2.2-.081*x*x-.315*x**8-taper-.024*smoothstep(y,.17,.35))
  }
  const along=(z,x,y)=>z+(endZ(Math.sign(z),x,y)-Math.sign(z)*2.1)*smoothstep(Math.abs(z),1.7,2.1)
  const arch=(z,y)=>Math.hypot(Math.abs(z)-axle,Math.max(0,y-.314))
  function width(z,y){
    const flare=1-smoothstep(arch(z,y),.36,.50)
    const waist=.844-.079*(y-.54)**2+.005*Math.exp(-((y-.559)**2)/.00022)
    const sill=.021*clamp((.255-y)/.14,0,1)
    const shoulder=clamp((y-belt(z)+.082)/.079,0,1)
    const corner=.028*smoothstep(Math.abs(z),1.86,2.1)
    return lerp(waist+sill+.061*flare-corner,.757,shoulder**2)
  }
  const side=(s,z,y,offset=0)=>{
    const x=width(z,y)+offset
    return [s*x,y,along(z,x,y)]
  }
  const skirt=.111
  const flank=[skirt,.125,.163,.19,.21,.25,.307,...samples(12,t=>lerp(.322,.544,t)),
    .555,.56,.567,...samples(14,t=>lerp(.576,.786,t))]
  const levels=z=>[...flank.filter(y=>y<belt(z)-.046),belt(z)-.042,belt(z)-.019,belt(z)-.006,belt(z)]
  const lip=.348
  const positions=[...samples(36,t=>t*(axle-lip)),...samples(48,t=>axle-lip*cos(PI*t)).slice(1),
    ...samples(24,t=>lerp(axle+lip,2.10,t)).slice(1)]
  const stations=[...positions.slice(1).reverse().map(z=>-z),...positions]
  const livery=artwork('Kirisame',1024,116,ctx=>{
    ctx.fillStyle='#161920';ctx.fillRect(0,0,1024,116)
    ctx.fillStyle='#f01835';ctx.transform(1,0,-.48,1,56,0)
    for(const x of [64,119,174])ctx.fillRect(x,0,34,116)
    ctx.fillStyle='#f3f7fa';ctx.font='900 78px Arial'
    ctx.fillText('K I R I S A M E',530,86)
  })
  for(const s of sides){
    // Cut each wheel opening out of the flank, then fold its inner lip
    // into a dark wheelhouse. The closely spaced rows form the belt crease.
    const bottom=z=>Math.abs(Math.abs(z)-axle)<lip-1e-6
      ?.314+Math.sqrt(lip**2-(Math.abs(z)-axle)**2):skirt
    skin(paint,stations.map(z=>{
      const top=belt(z),base=bottom(z)
      return [...flank.map(y=>clamp(y,base,top-.043)),top-.042,top-.019,top-.006,top].map(y=>side(s,z,y))
    }))
    for(const end of sides){
      const arc=samples(48,t=>PI*t)
      const archPoint=(a,r)=>[end*axle+r*cos(a),.314+r*sin(a)]
      skin(black,arc.map(a=>{
        const [z,y]=archPoint(a,lip)
        return [side(s,z,y),[s*.56,y,z],[s*.56,.117,z]]
      }))
      for(const dir of sides){
        const z=end*axle+dir*lip
        skin(black,[skirt,.314].map(y=>[side(s,z,y),[s*.56,y,z]]))
      }
      skin(paint,arc.map(a=>[lip,lip+.008,lip+.018,lip+.045,lip+.051].map((r,i)=>{
        const [z,y]=archPoint(a,r)
        return side(s,z,y,[.001,.012,.014,.006,.001][i])
      })))
      for(const t of samples(8,t=>.05+.9*t)){
        const [z,y]=archPoint(t*PI,lip+.034)
        add(metal,new T.CylinderGeometry(.0065,.0065,.006,8).rotateZ(PI/2).translate(...side(s,z,y,.011)))
      }
    }
    // Door shut lines, pull handle, mirrors and a low two-colour sill stripe.
    for(const z of [-.578,.722]){
      line(trim,.0035,[.196,.267,.44,.555,.67,.756,.792,belt(z)].map(y=>side(s,z+.042*(y-.51),y,.002)))
    }
    line(trim,.003,samples(24,t=>side(s,lerp(-.591,.709,t),.197,.002)))
    box(black,s*.844,.686,-.455,.012,.045,.173)
    box(paint,s*.852,.69,-.455,.018,.024,.157)
    box(trim,s*.841,.11,0,.123,.027,1.778)
    skin(livery,[.216,.333].map(y=>samples(48,t=>side(s,s*(.838-1.676*t),y,.004))))
    skin(scarlet,[.337,.347].map(y=>samples(48,t=>side(s,lerp(-.84,.84,t),y,.004))))
    line(trim,.024,[[s*.759,.817,.66],[s*.84,.864,.62],[s*.933,.88,.61]])
    // Rounded housings terminate on the same plane as the mirror glass.
    const corner=v=>Math.sign(v)*Math.abs(v)**.67
    const mirrorPoint=(u,v,d)=>[s*(.936+u*.11),.91+v*.054,.575+d-u*.022]
    const perimeter=(r,d)=>samples(40,t=>mirrorPoint(corner(cos(2*PI*t))*r,corner(sin(2*PI*t))*r,d))
    skin(paint,[perimeter(1,.019),perimeter(.98,.048),perimeter(.84,.078),perimeter(.52,.101),perimeter(0,.11)])
    skin(trim,[perimeter(1,.019),perimeter(.984,.005),perimeter(.94,0),perimeter(.84,0)])
    const lens=new T.CircleGeometry(1,40)
    const {position,uv}=lens.attributes
    for(let i=0;i<position.count;i++){
      const u=.87*corner(position.getX(i)),v=.87*corner(position.getY(i))
      position.setXYZ(i,...mirrorPoint(u,v,.001))
      uv.setXY(i,.5+s*(.24-u*.29),.5+v*.26)
    }
    lens.computeVertexNormals()
    add(mirror,lens)
  }
  box(black,0,.144,0,1.29,.085,4.16)
  box(black,0,.218,0,1.48,.124,1.78)

  for(const s of sides){
    const hood=(x,t)=>{
      const z=lerp(s>0?.89:-1.62,s*2.1,t)
      const crown=(1-(x/.757)**2)*(.019+.014*sin(t*PI))
      return [x,belt(z)+crown,along(z,x,belt(z))]
    }
    skin(paint,samples(32,t=>samples(36,u=>hood((2*u-1)*.757,t))))
    for(const dir of sides){
      line(trim,.003,samples(28,t=>hood(dir*lerp(.707,.675,t),t)))
      if(s>0){
        // Paired extraction vents follow the slope and crown of the bonnet.
        for(let j=0;j<5;j++){
          const t=.19+.052*j
          skin(trim,[0,.039].map(d=>samples(8,u=>{
            const [x,y,z]=hood(dir*(.265+.218*u+.046*t),t+d)
            return [x,y+(d?.004:.016),z]
          })))
        }
      }
    }
    // Curved bumper covers with a crease below the lamps.
    skin(paint,levels(s*2.1).map(y=>samples(52,t=>{
      const x=(2*t-1)*width(s*2.1,y)
      return [x,y,endZ(s,x,y)]
    })))
    const center=belt(s*2.1)
    skin(paint,[0,1].map(t=>samples(36,u=>{
      const x=(2*u-1)*.757
      return [x,lerp(center,hood(x,1)[1],t),endZ(s,x,center)]
    })))
  }

  // Pillars follow the changing rake and width of the glasshouse. The roof
  // crown and curved screens share their edge vertices at the rain gutters.
  function rail(s,t){
    const z=s>0?lerp(.89,.10,t):lerp(-1.62,-.77,t)
    return [lerp(.757,.592,t)+.023*sin(PI*t),lerp(belt(z),1.223,t)+.026*sin(PI*t),z]
  }
  function screen(s,u,t){
    const [r,y,z]=rail(s,t)
    const k=1-u*u
    return [r*u,y+k*lerp(.019,.032,t),z+s*k*.074*sin(PI*t)]
  }
  function windowPoint(s,u,t){
    const [x,y,z]=between(rail(-1,t),rail(1,t),u)
    return [s*x,lerp(belt(z),1.223,t)+.026*sin(PI*t),z]
  }
  for(const s of sides){
    skin(glass,samples(18,t=>samples(32,u=>screen(s,s*(2*u-1),lerp(.047,.951,t)))))
    for(const [a,b] of [[0,.047],[.951,1]]){
      skin(trim,[a,b].map(t=>samples(32,u=>screen(s,2*u-1,t))))
    }
    skin(glass,samples(18,t=>samples(24,u=>windowPoint(s,lerp(.14,.967,u),lerp(.045,.939,t)))))
    for(const [m,a,b] of [[paint,0,.118],[trim,.118,.14],[trim,.967,.985],[paint,.985,1]]){
      skin(m,samples(18,t=>samples(6,u=>windowPoint(s,lerp(a,b,u),t))))
    }
    for(const [a,b] of [[0,.045],[.939,1]]){
      skin(trim,[a,b].map(t=>samples(24,u=>windowPoint(s,lerp(.14,.967,u),t))))
    }
    line(trim,.016,samples(16,t=>{
      const z=lerp(-.567,-.533,t)
      const start=rail(-1,t)[2]
      return windowPoint(s,(z-start)/(rail(1,t)[2]-start),t)
    }))
    for(const end of sides){
      line(trim,.014,samples(18,t=>screen(end,s*.978,t)))
      line(paint,.019,samples(18,t=>screen(end,s,t)))
    }
    line(trim,.011,samples(32,u=>windowPoint(s,u,0)))
    line(paint,.018,samples(18,u=>windowPoint(s,u,1)))
  }
  skin(paint,samples(16,t=>samples(32,u=>{
    const [x,y,z]=between(screen(-1,2*u-1,1),screen(1,2*u-1,1),t)
    return [x,y+.011*sin(PI*t),z]
  })))
  const banner=artwork('Visor',1024,96,ctx=>{
    ctx.fillStyle='#101217';ctx.fillRect(0,0,1024,96)
    ctx.transform(1,0,-.29,1,13,0)
    ctx.fillStyle='#fc263a'
    for(const x of [253,288])ctx.fillRect(x,19,26,60)
    ctx.fillStyle='#ffffff';ctx.font='900 82px Arial'
    ctx.fillText('VELOCITY',548,79)
  })
  banner.side=T.FrontSide
  skin(banner,[.872,.933,.994].map(t=>samples(36,u=>{
    const [x,y,z]=screen(1,2*u-1,t)
    return [x,y+.004,z+.004]
  })))

  // Trim wrapped across the nose and tail, including the backswept corners.
  function band(m,s,x0,x1,y0,y1,depth,slant=0){
    skin(m,samples(Math.ceil((y1-y0)/.03),t=>samples(32,u=>{
      const y=lerp(y0,y1,t)
      const x=lerp(x0,x1,u)+(t-.5)*slant*(2*u-1)
      return [x,y,endZ(s,x,y)+s*depth]
    })))
  }
  const script=artwork('Silvia',512,84,ctx=>{
    ctx.fillStyle='#e0e7f0';ctx.font='italic 700 70px Georgia'
    ctx.fillText('S i l v i a',256,63)
  })
  band(trim,1,-.816,.816,.502,.654,.008,-.02)
  band(black,1,-.322,.322,.516,.641,.012)
  band(script,1,-.208,.208,.546,.614,.016)
  band(black,1,-.499,.499,.166,.395,.009,-.068)
  band(metal,1,-.424,.424,.182,.375,.012)
  for(let j=0;j<12;j++)band(trim,1,-.419,.419,.186+j*.016,.194+j*.016,.015)
  for(const s of sides){
    // Match the projector rings to the curved light buckets.
    band(black,1,s*.34,s*.742,.511,.645,.013)
    for(const center of [.416,.544,.67]){
      const lens=(r,d)=>samples(32,t=>{
        const x=s*(center+r*cos(2*PI*t)),y=.578+r*sin(2*PI*t)
        return [x,y,endZ(1,x,y)+d]
      })
      skin(metal,[lens(.059,.014),lens(.056,.025),lens(.047,.026)])
      skin(trim,[lens(.047,.026),lens(.035,.021)])
      skin(head,[lens(.035,.021),lens(.03,.028),lens(0,.034)])
    }
    band(amber,1,s*.747,s*.816,.516,.638,.016)
    band(amber,1,s*.571,s*.778,.41,.455,.009)
    // Corner markers continue round the fenders to the side of the car.
    for(const [m,end,a,b,d] of [[trim,1,.501,.65,.143],[amber,1,.516,.633,.126],
      [trim,-1,.567,.759,.212],[red,-1,.664,.733,.18],[amber,-1,.598,.651,.18]]){
      skin(m,samples(10,t=>samples(10,u=>{
        const z=end*(2.1-d*u)
        return side(s,z,lerp(a,b,t),m===trim?.003:.006)
      })))
    }
    band(black,1,s*.565,s*.79,.182,.361,.01,-s*.025)
    for(const y of [.222,.278,.334])band(trim,1,s*.575,s*.78,y,y+.012,.014)
    box(metal,s*.407,.276,2.19,.022,.2,.014,-.13)
    box(trim,s*.846,.116,1.835,.07,.036,.503)
    box(trim,s*.846,.116,-1.836,.07,.036,.514)
  }
  for(const s of sides){
    band(trim,s,-.796,.796,.48,.494,.008)
    skin(trim,[.09,.119].map(y=>samples(56,u=>{
      const x=(u*2-1)*.88
      return [x,y,endZ(s,x,y)+s*.04]
    })))
    skin(trim,[0,.06].map(d=>samples(56,u=>{
      const x=(u*2-1)*.88
      return [x,.119,endZ(s,x,.119)+s*(.04-d)]
    })))
  }

  band(trim,-1,-.827,.827,.567,.759,.009,-.027)
  for(const s of sides){
    band(red,-1,s*.338,s*.791,.664,.733,.014)
    band(brake,-1,s*.338,s*.647,.598,.651,.015)
    band(amber,-1,s*.657,s*.798,.598,.651,.015)
    band(metal,-1,s*.265,s*.328,.598,.65,.015)
    for(const y of [.619,.682,.707])band(trim,-1,s*.337,s*.79,y,y+.003,.017)
  }
  band(script,-1,.223,-.223,.636,.71,.018)
  band(black,-1,-.262,.262,.304,.549,.016,.027)
  const plate=artwork('Plate',480,240,ctx=>{
    ctx.fillStyle='#eff3e8';ctx.fillRect(0,0,480,240)
    ctx.fillStyle='#193e32';ctx.font='bold 52px sans-serif'
    ctx.fillText('群馬  ５１３',240,66)
    ctx.font='bold 134px Arial';ctx.fillText('13-92',265,204,379)
    ctx.font='bold 46px sans-serif';ctx.fillText('せ',44,181)
    for(const x of [52,428])ctx.fillRect(x,34,14,14)
  })
  box(black,0,.424,-2.142,.412,.22,.117)
  add(plate,new T.PlaneGeometry(.384,.192).rotateY(PI).translate(0,.424,-2.202))
  band(trim,-1,-.777,.777,.122,.286,.005,-.092)
  for(const x of [-.412,-.206,0,.206,.412])box(trim,x,.188,-2.186,.014,.15,.105,.32)
  const [x,y,z]=spec.exhausts[0]
  add(metal,new T.CylinderGeometry(.074,.074,.181,40,1,true).rotateX(PI/2).translate(x,y,z+.09))
  add(metal,new T.TorusGeometry(.072,.005,8,40).translate(x,y,z))
  add(black,new T.CircleGeometry(.07,40).translate(x,y,z+.009))

  // Raised drift wing with swept supports, end plates and an airfoil section.
  for(const s of sides){
    box(trim,s*.52,.868,-1.951,.101,.026,.217)
    for(const [bottom,top] of [[-1.87,-1.983],[-2.022,-2.076],[-2.019,-1.983]]){
      line(trim,.017,[[s*.52,.874,bottom],[s*.52,1.113,top]])
    }
    box(trim,s*.871,1.12,-2.04,.018,.122,.323,.119)
    box(scarlet,s*.882,1.095,-2.043,.004,.015,.29,.119)
  }
  skin(trim,samples(32,u=>{
    const x=u*2-1
    return [[-1.906,1.106],[-1.934,1.129],[-2.07,1.141],[-2.189,1.161],
      [-2.183,1.143],[-2.07,1.112],[-1.938,1.093],[-1.906,1.106]].map(([z,y])=>
      [x*.875,y+.014*x*x,z-.011*x*x])
  }))
  body.attach(model,'Body')
  wheels(model,spec)
  addInterior(model)
  return model
}

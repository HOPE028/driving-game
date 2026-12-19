import {sides,tau} from './max-structures.js'
import {steel,alloy} from './max-common.js'

const red=0xd81e36,cream=0xf8efe1,dark=0x233649

function japan(b,{sample,site,point,box,clear,bar,railing,cable,at,cylinder}){
  const mast=at(sample(0),33,0,-177,.16)
  // Instrument balconies and external race-control stair landings.
  for(const y of [1.89,5.58]){
    for(let i=-6;i<=6;i++){
      box(mast,i*2.03,y,7.12,1.94,2.08,.11,0x45688b,b.glass)
      box(mast,i*2.03+.99,y,7.18,.063,2.14,.14,alloy,b.relief)
    }
    box(mast,0,y-1.21,7.68,26.8,.24,1.65,cream)
    railing(mast,0,y-1.09,8.43,25.7,1,alloy,true)
    b.crowd.row(at(mast,0,y-1.09,7.79,Math.PI/2),-1,0,0,18)
  }
  for(const s of [354,507,715,1099,1320,1530,1671]){
    for(const side of sides){
      const p=site(s,side,13.5)
      if(!clear(p,16,24))continue
      b.sites.reserve(p,16,24)
      // White workshops with pitched sheet-metal roofs, deep eaves and
      // partly raised roller doors, varied along the industrial perimeter.
      const height=4.3+(s%3)*1.44
      box(p,0,height/2,0,14,height,21,0xd8d7cf)
      for(const sign of sides){
        const a=(x,y,z)=>point(p,x*sign,y,z)
        b.props.quad(a(7.82,height,-11.1),a(7.82,height,11.1),a(0,height+2,11.1),a(0,height+2,-11.1),
          sign<0?0x5a6b82:0x8c999e)
        for(const z of [-11.1,11.1]){
          bar(p,[7.82*sign,height,z],[0,height+2,z],.13,cream)
        }
      }
      for(let i=-2;i<=2;i++){
        box(p,-side*7.06,2.01,i*4.1,.14,3.94,3.64,dark)
        for(let k=0;k<6;k++)box(p,-side*7.15,3.84-k*.27,i*4.1,.05,.25,3.5,alloy,b.relief)
        if(height>5)box(p,-side*7.112,height-.88,i*4.1,.18,1.01,3.41,0x70909a,b.glass)
      }
      b.crowd.marshal(p,side,-8.37)
      break
    }
  }
  // Power lines follow the edge of a straight, never the track centre.
  for(const [first,last,side] of [[200,335,1],[1376,1656,1],[365,500,-1]]){
    let prior
    for(let i=0;i<=8;i++){
      const p=site(first+i*(last-first)/8,side,6.8)
      if(!clear(p,1.4,1.6)){prior=null;continue}
      b.sites.reserve(p,1.4,1.6)
      cylinder(p,0,0,0,.146,12.3,0x7a7973)
      for(const y of [10.23,11.83]){
        box(p,0,y,0,2.52,.124,.13,steel)
        for(const x of [-1.07,0,1.07]){
          box(p,x,y+.23,0,.127,.45,.137,cream,b.relief)
          if(prior)cable(point(prior,x,y+.43),point(p,x,y+.43),.83,.019)
        }
      }
      prior=p
    }
  }
  for(const [s,side] of [[195,-1],[324,-1],[608,-1],[1138,-1],[1364,-1],[1665,-1],[2005,1]]){
    for(let j=-3;j<=3;j++){
      const p=site(s+j*8.9,side,7)
      if(!clear(p,3,4))continue
      b.sites.reserve(p,4,6)
      b.plant(point(p,0,-.07),1,8.4+Math.sin(j*7+s)*1.6,.52)
      b.plant(point(p,side*1.98,-.07,2.11),3,2.2,.73,true)
    }
  }
}

function italy(b,{sample,point,box,bar,at,cylinder,railing}){
  // Historic banking. Sweep the old, steeply tilted concrete raceway
  // over the modern straight, with cantilever ribs and tricolour fascia.
  const p=sample(3240)
  for(let k=-14;k<=14;k++){
    const A=k*5,B=A+5,curve=x=>x*x*.00149
    const atBank=(x,v,d=0)=>point(p,x,7.42+v*.31+curve(x)*.09+d,curve(x)+v)
    b.props.quad(atBank(A,-6),atBank(B,-6),atBank(B,7),atBank(A,7),0x99917b)
    b.props.quad(atBank(A,-6,-.72),atBank(B,-6,-.72),atBank(B,7,-.72),atBank(A,7,-.72),0x877967,undefined,.56)
    for(const z of [-6,7]){
      b.props.quad(atBank(A,z,-.72),atBank(B,z,-.72),atBank(B,z,.64),atBank(A,z,.64),0xdad7bd)
      const [x,y,Z]=atBank(A,z)
      box({x,z:Z,nx:p.nx,nz:p.nz,baseY:y},0,1.32,0,.079,1.71,.12,steel,b.relief)
      for(const h of [.82,1.44,2.04])b.relief.quad(atBank(A,z,h),atBank(B,z,h),atBank(B,z,h+.065),atBank(A,z,h+.065),steel)
    }
    for(const [j,tint] of [0x168157,cream,red].entries()){
      const y=-.61+j*.41
      b.props.quad(atBank(A,7.034,y),atBank(B,7.034,y),atBank(B,7.034,y+.413),atBank(A,7.034,y+.413),tint)
    }
    if(Math.abs(k)>3&&k%2===0){
      const base=at(p,A,0,curve(A))
      for(const z of [-4,4]){
        box(base,0,3.2,z,1.38,8.12+z*.54,1.65,0xbab19a,b.masonry)
        for(const sign of sides)bar(base,[0,2.44,z],[sign*4.4,6.52+z*.31,z],.46,0xbeb49c,b.props)
      }
    }
  }
  b.sites.reserve(p,151,29)
  for(const side of sides){
    const q=at(p,side*24,0,0)
    for(const i of [-1,0,1])b.crowd.flag(q,i*3.63,10.36,6.51)
  }
  const villa=at(sample(0),39,0,-183,.64)
  for(let j=0;j<6;j++){
    const x=2.6*j-6.5
    cylinder(villa,x,0,8.43,.421,11.98,0xf6dfc7,14)
    for(const h of [.212,10.92,11.33])cylinder(villa,x,h,8.43,.55,.27,cream,14,b.relief)
  }
  for(const s of sides){
    railing(villa,s*14,5.11,6.72,11,1.1,0x314039,true)
    box(villa,s*14,5,6.23,11.25,.25,1.28,cream)
    b.crowd.row(at(villa,s*14,5.14,6.01,Math.PI/2),-1,0,0,9)
  }
  // A Lombard campanile with an open belfry behind the trees.
  const tower=at(sample(0),-87,0,-528)
  b.sites.reserve(tower,19,19)
  box(tower,0,19,0,8,38,8,0xc88660,b.masonry)
  for(const y of [11,21,34,38,46])box(tower,0,y,0,9.12,.71,9.12,cream)
  for(const a of sides)for(const c of sides){
    box(tower,a*3.46,42,c*3.46,1.48,8,1.48,0xd79f78,b.masonry)
    cylinder(tower,a*3.46,46,c*3.46,.36,2.21,cream)
  }
  cylinder(tower,0,41,0,1.61,3.31,0x716a40)
  const tip=point(tower,0,60)
  for(let j=0;j<4;j++){
    const base=k=>point(tower,6.35*Math.sin(Math.PI*.5*k+.785),46.2,6.35*Math.cos(Math.PI*.5*k+.785))
    b.props.quad(base(j),base(j+1),tip,tip,0x56847a,undefined,j%2?1:.61)
  }
}

function gulf(b,{sample,at,point,box,bar,cylinder,lathe,cable,railing}){
  const grid=sample(0),p=at(grid,39,0,-173)
  cylinder(p,0,0,0,11.84,36.3,0x333638,56)
  // Sun louvers, illuminated rings, curtain wall mullions and balconies.
  for(let j=0;j<8;j++){
    const y=j*4.27+.1,r=12.29+Math.cos(j*.63)*.35,R=r+2.46
    cylinder(p,0,y,0,r,4.24,0x305575,64,b.glass)
    lathe(p,0,y,0,[[2.88,r-.12],[3.49,R,0x857970],[3.62,R,cream],[3.62,r,cream]],64)
    cylinder(p,0,y+3.66,0,R,.53,0xe30b26,64,b.lights)
    cylinder(p,0,y+4.21,0,R+.15,.074,0xffb044,64,b.lights)
    for(let k=0;k<48;k++){
      const angle=k/48*tau
      const q=at(p,Math.cos(angle)*r,y,Math.sin(angle)*r,angle)
      box(q,0,1.69,0,.24,3.41,.114,alloy,b.relief)
      if(k%3===0)bar(q,[0,1.27,0],[2.17,3.41,0],.061,cream)
      if(k%4===0)box(q,.14,2.92,0,.16,.08,1.28,0xffd699,b.lights)
    }
  }
  for(let j=0;j<24;j++){
    const rim=k=>point(p,(k%2?13.98:17.8)*Math.cos(k*tau/24),k%2?35.82:42,(k%2?13.98:17.8)*Math.sin(k*tau/24))
    const mid=k=>point(p,4.1*Math.cos(k*tau/24),39.5,4.1*Math.sin(k*tau/24))
    b.props.quad(rim(j),rim(j+1),mid(j+1),mid(j),cream,undefined,j%2?1.31:.87)
    cable(rim(j),mid(j),-.078,.085,alloy)
    if(j%2===0){
      const a=j*tau/24
      bar(p,[Math.cos(a)*11.6,33,Math.sin(a)*11.6],[Math.cos(a)*17.8,42,Math.sin(a)*17.8],.13,alloy)
    }
  }
  cylinder(p,0,35.31,0,4.14,4.42,cream)
  cylinder(p,0,39.73,0,.18,5.36,alloy)
  b.crowd.flag(p,0,44.53,0)
  // Tensioned saddle roof. Stitch the two opposing high corners into a
  // continuous fabric surface and suspend lights beneath each seam.
  for(let j=0;j<20;j++){
    const value=(u,t)=>{
      const shoulder=11+(j%2?u:1-u)*5.5
      const crest=11+(j%2?1-u:u)*4.2
      return point(grid,-12.1-t*15,shoulder+(crest-shoulder)*t-5.1*t*(1-t),34-(j+u)*7)
    }
    for(let k=0;k<6;k++)for(let a=0;a<3;a++){
      const t=k/6,v=(k+1)/6,l=a/3,r=(a+1)/3
      b.props.quad(value(l,t),value(r,t),value(r,v),value(l,v),0xffefce,undefined,1.17+.19*Math.cos(t*6+j*Math.PI))
    }
    const x=j%2?-27.1:-12.1,z=34-j*7,h=j%2?15.2:16.5
    cylinder(grid,x,0,z,.146,h+.88,alloy,8)
    cable(value(0,0),value(0,1),1.34,.065,cream,b.props)
    cable(value(0,0),value(1,0),.03,.067,alloy)
    box(grid,-12.22,10.94,z,.33,.23,3.66,0xffca88,b.lights)
  }
  railing(grid,-26.33,10.67,-36,140)
}

export function build(scene,b,tools){
  const {id,site,clear,point,box,at,bar,railing,cylinder,randomSequence}=tools
  const random=randomSequence(8543)
  if(id==='tsukuba')japan(b,tools)
  else if(id==='monza')italy(b,tools)
  else{
    gulf(b,tools)
    runoffs(b,tools)
    for(const [k,[s,side]] of [[669,-1],[1045,-1],[1451,-1],[2368,1],[3142,-1],[3690,-1],[4206,-1],[4803,1]].entries()){
      const q=site(s,side,33,0,side*.17)
      if(clear(q,29,49))desertClub(b,tools,q,k)
    }
  }
  // Viewing enclosures fill the short gaps between grandstands. Check the
  // full footprint against other track sections before setting the fence.
  for(let s=189;s<b.track.length-83;s+=id==='tsukuba'?57:87){
    const side=random()<.5?-1:1,p=site(s,side,4.91)
    if(!clear(p,6.9,14.8))continue
    b.sites.reserve(p,7,15)
    box(p,0,.105,0,6,.26,14,0x949c9f)
    railing(p,-side*2.94,.232,0,13.87,.98)
    b.crowd.row(p,side,-2.26,.24,12.3)
    b.crowd.row(p,side,-1.22,.24,11.7)
    b.crowd.walk(point(p,side*.51,.24),point(p,side*.51,.24,6))
    for(const k of sides){
      const q=at(p,side*1.65,.238,k*6.6)
      b.crowd.flag(q,0,0,0)
      bar(q,[0,0,0],[-side,1.92,0],.046,steel)
    }
    if(id==='bahrain'){
      cylinder(p,side*2.52,.23,0,.117,18,alloy,9)
      box(p,side*2.49,17.72,0,.43,2.3,4.82,dark)
      for(let k=-2;k<=2;k++)for(const y of [17.19,18.26])
        box(p,side*2.24,y,k*.93,.14,.86,.78,0xfff4d8,b.lights)
    }
  }
}

// Follow the outside edge of the sand traps. Leave the centre of the
// gravel open for the moving tyre tracks, including through the tapers.
function runoffs(b,{point}){
  const {centerline:line,gravel}=b.track
  for(let i=0;i<line.length;i++){
    const p=line[i],q=line[(i+1)%line.length]
    for(const side of sides){
      if(!gravel(p.s,side))continue
      const edge=(p,u)=>{
        const border=side<0?p.left:p.right
        const width=Math.max(0,Math.min(6.43,(border-p.halfWidth-2.63)*.41))
        return point(p,side*(border-.13-u*width),-.004)
      }
      const film=(a,c,tint)=>b.paint.quad(edge(p,a),edge(q,a),edge(q,c),edge(p,c),tint)
      film(0,.12,cream)
      film(.12,.36,0x9a1031)
      film(.36,.39,cream)
      film(.39,.91,0x107381)
      film(.91,1,cream)
      if(i%3!==2){
        const [u,v]=i%3?[.78,.41]:[.41,.78]
        b.paint.quad(edge(p,u),edge(q,v),edge(q,v+.111),edge(p,u+.111),goldStripe)
      }
    }
  }
}
const goldStripe=0xfac266

function desertClub(b,api,q,k){
  const {box,at,lathe,cylinder,railing,point}=api
  const plaster=0xe5be8a,brass=0xbe8341,shadow=0x312a32,turquoise=0x22596a
  b.sites.reserve(q,29,49)
  box(q,0,4.92,0,17,12.52,37,plaster)
  for(const y of [.16,5.63,11.52]){
    box(q,0,y,0,22.06,.49,39.82,cream)
    box(q,0,y-.36,0,22.1,.17,39.87,brass)
  }
  for(const side of sides){
    const face=at(q,0,0,0,side===1?0:Math.PI)
    for(let j=-3;j<=3;j++){
      const p=at(face,0,0,j*5.37)
      for(const y of [.4,5.94]){
        box(p,8.56,y+2.39,0,.19,4.83,4.72,turquoise,b.glass)
        for(const d of [-1.12,0,1.12])box(p,8.71,y+2.27,d,.12,4.54,.07,brass,b.relief)
        cylinder(p,10.33,y,-2.68,.32,3.17,cream,10)
        for(const t of [.13,2.91])cylinder(p,10.33,y+t,-2.68,.46,.23,brass,10)
        // The pointed arch has a recessed inner surface and a separate
        // projecting sandstone keystone above each bay.
        for(const sign of sides){
          const v=(i,x=10.6,top=false)=>{
            const t=i/7
            return point(p,x,y+(top?5.28:3+1.86*Math.sin(t*1.35)),sign*2.69*(1-t**1.59))
          }
          for(let i=0;i<7;i++){
            b.props.quad(v(i),v(i+1),v(i+1,10.6,true),v(i,10.6,true),plaster)
            b.props.quad(v(i),v(i,9.99),v(i+1,9.99),v(i+1),shadow)
          }
        }
        box(p,10.64,y+4.96,0,.24,.66,.38,cream)
      }
      box(p,10.47,11.18,0,.21,.15,4.94,0xffcc76,b.lights)
    }
    cylinder(face,10.33,.4,18.79,.34,10.91,cream)
    railing(face,10.52,6.02,0,37.1,1.23,brass)
    b.crowd.row(face,-1,-9.36,5.93,35.62)
    for(const edge of sides){
      b.crowd.flag(face,10.14,11.86,edge*18.13)
    }
  }
  // Rooftop wind tower, an open parapet and four raised corner fins.
  const tower=at(q,0,0,k%2?11:-11)
  box(tower,0,15.62,0,6.87,8.13,6.87,plaster)
  for(let j=0;j<4;j++){
    const p=at(tower,0,0,0,j*Math.PI/2)
    box(p,3.46,16.6,0,.12,4.6,5.92,shadow)
    for(let i=-2;i<=2;i++)box(p,3.62,16.63,i*1.16,.67,4.89,.16,cream)
    box(p,3.32,16.52,3.32,.83,9.7,.83,cream)
  }
  box(tower,0,19.93,0,7.89,.41,7.89,brass)
  if(k%2===0)lathe(q,0,11.64,4,[[0,6],[1,5.96,brass],[2.94,5.31,cream],
    [4.62,4.15,cream],[5.66,2.41,cream],[6.33,.33,cream],[8.17,.06,brass]],24)
  else{
    api.tent(at(q,0,11.84,-6.27),17.14,22.33,4.46,cream,3.57)
    b.crowd.row(q,1,-8.41,11.83,22)
  }
}

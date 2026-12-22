import {poster,headlamp,rearLens} from './gotham-posters.js'
import {cab,lettering} from './gotham-liveries.js'
import {coachProfile,coachwork} from './gotham-bodywork.js'
import {shadeEdge} from './gotham-finish.js'

const colors=[0xe3e1d6,0x879bae,0x394858,0x254462,0x0c141e,0x752c26,0x0e2526,0x43333c,
  0xaec3ce,0x29262c,0x34454b,0x8b948d,0xcac0af,0x87322b,0x272528,0x496a68]
const rubber=0x101217,alloy=0xb2bcc3,glass=0x1a2837,trim=0x242a31
const sides=[-1,1],tau=Math.PI*2
const styles=[
  // half length, width, height, bonnet break, roof start/end and backlight
  [2.33,.92,1.44,-1.19,-.43,.78,1.62], // sedan
  [2.42,.98,1.96,-1.58,-1.1,2,2.25], // panel van
  [2.36,.98,1.74,-1.33,-.42,1.49,2.18], // tall crossover
  [2.22,.945,1.3,-1.03,-.28,.46,1.73], // fastback
  [1.97,.868,1.455,-1.24,-.29,1.19,1.785], // hatchback
  [2.38,.93,1.57,-1.25,-.55,1.52,2.11] // estate
]
const profiles=[]
const circle=Array.from({length:21},(_,i)=>[Math.cos(tau*i/20),Math.sin(tau*i/20)])

// Wheel openings cut into the lower body. Neither the basic silhouette
// nor the tyre contact depends on the arrival of the brightwork.
function axle(b,f,side,w,z,r,tint,near){
  const mat=near?b.relief:b.props
  const wheel=(i,d,x)=>{
    const [c,s]=circle[i]
    // Flatten the two vertices either side of bottom dead centre. The
    // tyre contact patch rests on the painted asphalt at every distance.
    const y=d===r&&(i===14||i===16)?.014:.014+r+s*d
    return f.at(side*(w+x),y,z+c*d)
  }
  if(!near){
    for(let i=0;i<10;i+=2){
      const a=wheel(i,r+.037,0),c=wheel(i+2,r+.037,0)
      const top=p=>[p[0],r*2+.097,p[2]]
      mat.quad(a,c,top(c),top(a),tint,undefined,.87)
      mat.quad(a,c,wheel(i+2,r+.037,-.17),wheel(i,r+.037,-.17),trim)
    }
    // The shaded sidewall and tread are simple ten-sided rings in the
    // middle distance. Their outer radius stays fixed at every level.
    for(let i=0;i<20;i+=2){
      const j=i+2
      mat.quad(wheel(i,r,-.017),wheel(j,r,-.017),wheel(j,r,-.237),wheel(i,r,-.237),rubber)
      mat.quad(wheel(i,r,-.017),wheel(j,r,-.017),wheel(j,r*.61,-.01),wheel(i,r*.61,-.01),rubber)
      mat.quad(wheel(i,r*.61,-.01),wheel(j,r*.61,-.01),wheel(i,0,-.011),wheel(i,0,-.011),0x4b5560)
    }
    return
  }
  for(let i=0;i<20;i++){
    const j=i+1
    mat.quad(wheel(i,r*.69,.002),wheel(j,r*.69,.002),wheel(j,r*.595,.011),wheel(i,r*.595,.011),
      i<10?0x8a9195:0xc5c9c3)
    mat.quad(wheel(i,r*.595,.003),wheel(j,r*.595,.003),wheel(j,r*.195,.002),wheel(i,r*.195,.002),trim)
    if(i%4===0){
      mat.quad(wheel(i,r*.605,.011),wheel(j,r*.605,.011),wheel(j+1,r*.159,.018),wheel(i,r*.159,.018),alloy)
      mat.quad(wheel(i,r*.235,.019),wheel(i+4,r*.235,.019),wheel(i,0,.024),wheel(i,0,.024),0x7b858e)
    }
    if(i<10)mat.quad(wheel(i,r+.047,.011),wheel(j,r+.047,.011),wheel(j,r+.015,.008),wheel(i,r+.015,.008),tint)
  }
}

export const parkedStyles=styles.length
export const parkedType=seed=>(seed>>>17)%parkedStyles
export const parkedColor=seed=>cab(parkedType(seed),seed)?0xffb211:colors[(seed>>>9)%colors.length]

export function parkedSize(seed){
  const [length,width,height]=styles[parkedType(seed)]
  return [width*2,length*2,height]
}

export function parked(b,f,seed,near,template=false){
  const type=parkedType(seed)
  const [l,w,h,nose,topFront,topBack,tail]=styles[type]
  const van=type===1,suv=type===2,wagon=type===5,tint=parkedColor(seed)
  const r=suv?.372:van?.366:type===4?.304:type===3?.326:.331,belt=2*r+.097
  const hood=belt+(van?.245:suv?.152:type===3?.068:.108)
  const front=-l+(van?.741:.846),rear=l-(wagon?.99:.79)
  // The road owns the shadow, even when many cars share one body.
  if(!near&&!template&&b.contact)for(const s of sides){
    shadeEdge(b,f,0,0,2*w+.94,s*(l+.65),.057,.95)
    shadeEdge(b,f,0,s*(l-.61),2*w+.59,s*1.24,.058,.74)
    for(const z of [front,rear])for(const direction of sides){
      shadeEdge(b,f,s*(w-.107),z,.73,direction*.49,.046,.98)
    }
  }
  if(template||b.sharedCars){
    if(template||near){
      const profile=profiles[type]??=coachProfile(type,styles[type],front,rear,r)
      coachwork(b,f,profile,seed,near,template)
      if(!template)lettering(b,f,profile,seed)
    }
    return
  }
  const width=w-.074,head=w-(van?.157:suv?.236:.258)
  const mat=near?b.relief:b.props
  // Build the glasshouse separately so that its pillars, boot and
  // sloping screens vary independently of the bumper shape.
  function band(W,y,a,c,k){
    return [[-W+k,a],[W-k,a],[W,a+k],[W,c-k],[W-k,c],[-W+k,c],
      [-W,c-k],[-W,a+k]].map(([u,v])=>f.at(u,y,v))
  }
  const base=band(width,hood,nose,tail,.093)
  const roof=band(head,h-.071,topFront,topBack,.105)
  if(!near){
    const high=band(w,belt,-l+.035,l-.046,.212)
    const fairing=band(w,.449,-l+.029,l-.036,.206)
    const low=band(w-.069,.214,-l+.112,l-.134,.128)
    const ridge=band(w-.037,belt+(hood-belt)*.633,-l+.116,l-.108,.182)
    const lid=band(width,hood,-l+.283,l-.245,.195)
    const crown=band(head-.107,h,topFront+.167,topBack-.149,.172)
    const center=f.at(0,h+.016,(topFront+topBack)*.5)
    for(let i=0;i<8;i++){
      const j=(i+1)%8
      if(i!==2&&i!==6){
        mat.quad(low[i],low[j],fairing[j],fairing[i],suv||van?trim:tint,undefined,i%2?.55:.73)
        mat.quad(fairing[i],fairing[j],high[j],high[i],tint,undefined,i%2?.85:.92)
      }
      mat.quad(high[i],high[j],ridge[j],ridge[i],tint,undefined,i%2?1.11:1.37)
      mat.quad(ridge[i],ridge[j],lid[j],lid[i],tint,undefined,i%2?.92:1.05)
      mat.quad(base[i],base[j],roof[j],roof[i],i%2||van&&i===4?tint:glass,undefined,i===0?1.77:.79)
      mat.quad(roof[i],roof[j],crown[j],crown[i],tint,undefined,i%2?.9:1.52)
      mat.quad(crown[i],crown[j],center,center,tint,undefined,1.19)
    }
    for(const i of [7,0,1,3,4,5]){
      const j=(i+1)%8
      mat.quad(lid[i],lid[j],base[j],base[i],tint,undefined,i%2?1:1.18)
    }
    for(const s of sides){
      const p=(z,y)=>f.at(s*(w-(y<.23?.069:0)),y,z)
      for(const [a,c] of [[-l+.244,front-r-.037],[front+r+.037,rear-r-.037],[rear+r+.037,l-.259]]){
        mat.quad(p(a,r+.018),p(c,r+.018),p(c,belt),p(a,belt),tint,undefined,.83)
        mat.quad(p(a,.214),p(c,.214),p(c,r+.018),p(a,r+.018),tint,undefined,.52)
      }
      // A dark inner sill behind the wheel opening prevents daylight
      // leaking across the car when the eye is near the ground.
      const k=s*(w-.252)
      for(const end of [-1,1]){
        const t=end*(l-.245)
        mat.quad(p(t,.214),p(t,r+.018),p(t,.449),p(t,.214),tint)
      }
      mat.quad(f.at(k,.218,-l+.112),f.at(k,.218,l-.112),f.at(k,hood,l-.242),f.at(k,hood,-l+.242),trim)
      f.wall(mat,s*w*.576,hood-.212,-l+.019,w*.485,.164,undefined,0x4b5966)
      f.wall(mat,s*w*.544,hood-.218,l-.024,w*.523,.185,undefined,0x991d20)
    }
    if(!b.contact)f.strip(mat,0,0,w*1.72,l*1.82,.039,0x10131a)
    f.wall(mat,0,hood-.273,-l+.017,w*.819,.268,undefined,rubber)
    f.strip(mat,0,0,w*1.69,l*1.85,.213,rubber)
  }
  for(const side of sides)for(const z of [front,rear])axle(b,f,side,w,z,r,tint,near)
  if(!near)return
  fittings(b,f,{seed,type,tint,w,l,h,hood,head,width,topFront,topBack,nose,tail,base,roof,van,suv,wagon})
}

function fittings(b,f,{seed,type,tint,w,l,h,hood,head,width,topFront,topBack,nose,tail,base,roof,van,suv,wagon}){
  const mat=b.relief
  const part=(u,y,v,W,H,D,c)=>f.box(u,y,v,W,H,D,c,mat)
  const decal=(key,u,y,v,W,H,sign=1)=>{
    let [a,c,d,e]=key==='tailglass'?rearLens(type):poster(key)
    if(key==='license'){
      const id=(seed>>>5)%9,u=(d-a)/3,v=(e-c)/3
      a+=id%3*u;c+=Math.floor(id/3)*v
      d=a+u;e=c+v
    }
    f.wall(b.posters,u,y,v,W,H,sign>0?[a,c,d,e]:[d,c,a,e],0xffffff,.69)
  }
  const front=-l+.011,rear=l-.014
  decal('radiator',0,hood-.262,front,w*.78,.276)
  // Three-quarter bumper corners, a stepped air dam and a boot sill
  // break the outlines of the sides before the reflective inserts.
  part(0,.34,front+.012,w*.853,.132,.084,rubber)
  for(let i=-1;i<=1;i++)part(0,.339+i*.036,front-.032,w*.771,.011,.013,0x4c5d65)
  part(0,.608,rear,w*1.12,.024,.045,alloy)
  if(suv||wagon||type===4)part(0,h-.038,topBack+.092,head*1.94,.053,.256,tint)
  for(const side of sides){
    const u=side*w
    decal(headlamp(type),u*.587,hood-.206,front,w*.475,.187,side)
    decal('tailglass',u*.553,hood-.218,rear,w*.525,.201,side)
    part(u*.605,.393,front,w*.313,.153,.047,rubber)
    part(u*.617,.408,front-.032,.189,.035,.025,alloy)
    part(u*.644,.36,rear,.227,.044,.038,0xb93122)
    part(u*.573,.251,rear,.107,.082,.161,alloy)
    part(u*.573,.251,rear+.085,.085,.056,.009,rubber)
    part(0,.241,side*(l-.079),w*1.546,.082,.139,trim)
    // Wrap the lamp corners and the lower lip into the wing.
    for(const sign of sides){
      const tip=(x,z,y)=>f.at(side*x,y,sign*(l-z))
      const y=hood-.202
      mat.quad(tip(w*.744,.016,y-.081),tip(w-.014,.185,y-.067),
        tip(w-.024,.248,y+.049),tip(w*.756,.048,y+.097),sign<0?0x7f929c:0x8d2126)
      mat.quad(tip(w-.22,.058,.312),tip(w-.029,.198,.312),
        tip(w-.039,.218,.265),tip(w-.22,.061,.234),trim)
    }
    const seam=(x,dz,rise=0)=>f.at(side*x,hood+.008+rise,dz)
    mat.quad(seam(width-.221,front+.284),seam(width-.211,front+.284),
      seam(width-.08,nose-.051),seam(width-.091,nose-.051),trim)
    mat.quad(seam(width-.246,front+.29),seam(width-.32,front+.377,.023),
      seam(width-.19,nose-.048,.047),seam(width-.103,nose-.033),tint,undefined,1.27)
    decal('license',0,.482,l*side,.394,.185,-side)
    const z0=nose+.104,z1=tail-.104,end=van?.31:z1
    // Door skins, waist trim and the shaded rubber window seals.
    const at=(z,t,out=.012)=>f.at(side*(width+(head-width)*t+out),hood+(h-.071-hood)*t,z)
    const y0=topFront+.104,y1=topBack-.104
    mat.quad(at(z0,0),at(y0,1),at(y0+.036,1),at(z0+.064,0),rubber)
    mat.quad(at(z1,0),at(y1,1),at(y1-.126,1),at(z1-.249,0),tint)
    mat.quad(at(y0,.948),at(y1,.948),at(y1,1),at(y0,1),trim)
    const edge=(v,y,o)=>f.at(u+side*o,y,v)
    const start=-l+(van?1.16:1.263),stop=l-(wagon?1.414:1.21)
    mat.quad(edge(start,.36,.009),edge(stop,.36,.009),
      edge(stop,.444,.031),edge(start,.41,.031),tint,undefined,.68)
    mat.quad(edge(start,.41,.031),edge(stop,.444,.031),
      edge(stop,.471,.009),edge(start,.445,.009),tint,undefined,1.54)
    mat.quad(edge(start,.57,.009),edge(stop,.61,.009),
      edge(stop,.637,.014),edge(start,.591,.014),tint,undefined,1.21)
    for(const z of [van?-.34:.143,...(suv||wagon?[1.01]:[])]){
      mat.quad(at(z-.047,0),at(z+.047,0),at(z+.115,1),at(z+.018,1),rubber)
    }
    mat.quad(at(z0,.025),at(z1,.025),at(z1,.06),at(z0,.06),alloy)
    if(van)mat.quad(at(end,0),at(z1,0),at(topBack-.123,1),at(end,1),tint)
    for(const z of [.17,...(van||topBack<.6?[]:[1.09])]){
      part(u+side*.01,hood-.176,z-.143,.033,.034,.169,alloy)
      part(u+side*.006,(hood+.103)/2,z,.013,hood-.351,.016,trim)
    }
    part(u+side*.048,hood+.084,z0+.205,.157,.045,.064,trim)
    part(u+side*.143,hood+.13,z0+.245,.197,.109,.135,tint)
    part(u+side*.143,hood+.13,z0+.316,.17,.075,.014,0xa3b4c2)
    part(u,.244,0,.036,.083,l*1.05,trim)
    if(wagon||suv)part(side*head*.86,h+.053,(topBack+topFront)*.5,.046,.052,topBack-topFront-.168,alloy)
  }
  // Wipers rest on the sloped windscreen. The side windows
  // and front glass inherit the rolling reflection shared with shops.
  const glass=(x,t)=>f.at(x,hood+(h-.071-hood)*t+.011,nose+(topFront-nose)*t-.009)
  for(const side of sides){
    const x=side*width*.397
    mat.quad(glass(x-.267,.11),glass(x+.249,.081),glass(x+.249,.106),glass(x-.267,.135),rubber)
  }
  if(b.panes){
    for(const i of [0,2,4,6]){
      if(i===4&&van)continue
      const j=i+1
      const origin=f.at(0,0,0)
      const glass=p=>[origin[0]+(p[0]-origin[0])*1.006,p[1]+.006,origin[2]+(p[2]-origin[2])*1.006]
      b.panes.quad(glass(base[i]),glass(base[j]),glass(roof[j]),glass(roof[i]),0xc2d6e6)
    }
  }
}

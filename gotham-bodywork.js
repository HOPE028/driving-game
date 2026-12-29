import {poster,headlamp,rearLens} from './gotham-posters.js'

// Local coordinates in metres. U goes across the axle, V runs from
// the front bumper to the tail. The wheel openings, sill and shoulders
// use the same measurements as the tyre contacts and parking boxes.
const rubber=0x101316,well=0x080a0e,glass=0x192737,steel=0x74828c
const satin=0x9fabb2,chrome=0xd1d6d7,trim=0x242b30,paint=0xffffff
const sides=[-1,1],tau=2*Math.PI
const lerp=(a,b,t)=>a+t*(b-a)
const arc=Array.from({length:33},(_,i)=>[Math.cos(i*tau/32),Math.sin(i*tau/32)])

export function finishType(tint){
  if(tint===paint)return 1
  if(tint===glass)return 2
  return tint===steel||tint===satin||tint===chrome?3:0
}

export function coachProfile(type,style,front,rear,r){
  const [l,w,h,nose,roofA,roofB,tail]=style
  const van=type===1,utility=van||type===2
  const waist=r*2+(van?.311:utility?.246:type===3?.189:.21)
  const corner=van?.237:type===3?.372:.313
  const flank=l-corner
  const shoulder=v=>waist+v/l*(van?.018:.048)
  const crown=(u,v)=>shoulder(v)-.011+.069*(1-(u/(w-.041))**4)
  const bottom=w-(van?.068:.099),top=w-(van?.132:type===2?.227:.249)
  const roof=h-.089
  return {type,l,w,h,nose,roofA,roofB,tail,front,rear,r,van,utility,flank,corner,
    shoulder,crown,bottom,top,roof,waist}
}

function wheels(mat,f,p,side,axle,fine,distant,mid){
  const {r,w,type,utility}=p
  const tire=utility?.245:.227
  const rim=type===3?.727:utility?.604:.647
  const at=(i,radius,offset)=>{
    const [a,c]=arc[i%32]
    return f.at(side*(w+offset),Math.max(.014,r+.014+c*radius*r),axle+a*radius*r)
  }
  function band(a,x,b,y,tint,step=2){
    for(let i=0;i<32;i+=step){
      const light=.72+.25*arc[i][1]
      mat.quad(at(i,a,x),at(i+step,a,x),at(i+step,b,y),at(i,b,y),tint,undefined,light)
    }
  }
  if(distant){
    band(1,-tire,1,-.037,rubber,4)
    band(1,-.037,rim,-.018,rubber,4)
    // Match the dark barrel visible before the spokes fade in. Three
    // quads fill the octagon without a fan of collapsed triangles.
    const hub=i=>at(i,rim,-.018)
    for(let i=4;i<28;i+=8)mat.quad(hub(0),hub(i),hub(i+4),hub(i+8),trim)
    return
  }
  if(!fine&&mid){
    band(1,-tire,1,-.032,rubber)
    band(1,-.032,rim,-.022,rubber)
    band(rim,-.022,0,-.055,trim)
    return
  }
  if(!fine){
    band(1,-tire,1,-.057,rubber)
    band(1,-.057,.923,-.025,0x26292a)
    band(.923,-.025,rim,-.022,rubber)
    band(rim,-.022,rim*.92,-.022,steel)
    band(rim*.92,-.022,0,-.055,trim)
    return
  }
  if(mid){
    // The rotor and lug nuts are smaller than a pixel at this range.
    band(rim,-.009,rim*.88,-.011,satin)
    for(let i=0;i<32;i+=4){
      mat.quad(at(i,rim*.91,-.005),at(i+1,rim*.91,-.005),at(i+1,rim*.22,-.005),at(i,rim*.22,-.005),satin)
    }
    return
  }
  // Rolled bead, deep barrel, a ventilated rotor and a floating caliper.
  band(.987,-.034,.936,-.018,0x27282a,1)
  band(.926,-.019,.854,-.011,trim,1)
  band(.854,-.011,rim+.014,-.014,0x181a1e,1)
  band(rim+.014,-.014,rim,-.006,rubber,1)
  band(rim,-.006,rim*.964,-.002,chrome,1)
  band(rim*.964,-.002,rim*.914,-.005,satin,1)
  band(rim*.914,-.005,rim*.893,-.023,steel,1)
  band(rim*.775,-.023,rim*.459,-.023,0x687177)
  const spokes=type===2||type===4?8:type===1?6:5
  const point=(a,radius,d)=>f.at(side*(w+d),.014+r+r*rim*radius*Math.sin(a),axle+r*rim*radius*Math.cos(a))
  for(let i=0;i<spokes;i++){
    const a=tau*i/spokes
    for(const j of [-1,1]){
      const edge=a+.036*j
      const A=point(a,.184,-.004),B=point(a+.167*j,.221,-.004)
      const C=point(edge+j*.158,.946,-.001),D=point(edge+j*.044,.927,.002)
      mat.quad(A,B,C,D,j>0?chrome:satin)
      mat.quad(C,D,point(edge+j*.044,.927,-.017),point(edge+j*.158,.946,-.017),steel)
    }
    mat.quad(point(a,.255,-.003),point(a+tau/spokes,.255,-.003),point(a+tau/spokes,.241,.005),point(a,.241,.005),chrome)
    mat.quad(point(a,.241,.005),point(a+tau/spokes,.241,.005),point(a,0,.005),point(a,0,.005),0x465158)
    const bolt=point(a,.155,.007)
    const dz=.011
    mat.quad([bolt[0],bolt[1]-dz,bolt[2]],[bolt[0],bolt[1],bolt[2]+dz],
      [bolt[0],bolt[1]+dz,bolt[2]],[bolt[0],bolt[1],bolt[2]-dz],satin)
  }
  mat.quad(point(-.35,.86,-.018),point(.49,.86,-.018),point(.49,.61,-.018),point(-.35,.61,-.018),type===3?0xa03729:steel)
}

// The lips turn around the tyre tread and into a dark wheel well.
// Keep the body below the hub on the straight sections between wheels.
function wing(mat,f,p,s,distant,compact){
  const {w,flank,front,rear,shoulder,r,utility}=p
  const at=(z,y,d)=>f.at(s*(w+d),y,z)
  const rail=z=>at(z,shoulder(z)-.075,-.012)
  const mid=r+.014,edge=r+.048,sill=utility?.218:.159
  function skirt(a,b){
    const lower=z=>at(z,sill,-.071),waist=z=>at(z,mid,-.031)
    if(distant)mat.quad(lower(a),lower(b),waist(b),waist(a),paint,undefined,.65)
    else{
      const fold=z=>at(z,sill+.052,-.026)
      mat.quad(lower(a),lower(b),fold(b),fold(a),utility?trim:paint,undefined,.62)
      mat.quad(fold(a),fold(b),waist(b),waist(a),paint,undefined,.68)
    }
    mat.quad(waist(a),waist(b),rail(b),rail(a),paint,undefined,.87)
  }
  skirt(-flank,front-edge)
  skirt(front+edge,rear-edge)
  skirt(rear+edge,flank)
  const step=distant?4:compact?2:1
  for(const center of [front,rear]){
    function lip(i,rad,d){
      const [a,b]=arc[i]
      return at(center+a*rad,mid+b*rad,d)
    }
    const z=j=>center+edge*arc[j][0]
    for(let i=0;i<16;i+=step){
      const j=i+step,a=lip(i,edge,.001),b=lip(j,edge,.001)
      if(distant){
        mat.quad(a,b,rail(z(j)),rail(z(i)),paint)
        continue
      }
      const inner=lip(i,r+.025,.004),next=lip(j,r+.025,.004)
      mat.quad(a,b,next,inner,utility?trim:paint,undefined,1.3)
      mat.quad(inner,next,lip(j,r+.025,-.216),lip(i,r+.025,-.216),well)
      mat.quad(a,b,rail(z(j)),rail(z(i)),paint,undefined,.95+.15*arc[i][1])
    }
    for(const k of [-1,1]){
      const v=center+k*edge
      if(distant){
        mat.quad(at(v,sill,-.071),rail(v),at(v,mid,.001),at(v,sill,-.007),paint)
        continue
      }
      mat.quad(at(v,sill,-.071),at(v,mid,-.031),at(v,mid,.001),at(v,sill,-.007),paint)
      mat.quad(at(v,mid,-.031),rail(v),at(v,mid,.001),at(v,mid,.001),paint)
      mat.quad(at(v,sill,-.007),at(v,mid,.001),at(v,mid,-.224),at(v,sill,-.224),well)
    }
  }
  const line=(z,d,y)=>at(z,shoulder(z)+y,d)
  if(distant){
    const top=z=>line(z,-.041,-.011)
    mat.quad(rail(-flank),rail(flank),top(flank),top(-flank),paint,undefined,1.18)
  }else for(const [a,b] of [[-flank,front],[front,rear],[rear,flank]]){
    mat.quad(rail(a),rail(b),line(b,-.003,-.047),line(a,-.003,-.047),paint,undefined,.74)
    mat.quad(line(a,-.003,-.047),line(b,-.003,-.047),line(b,-.012,-.031),line(a,-.012,-.031),paint,undefined,1.66)
    mat.quad(line(a,-.012,-.031),line(b,-.012,-.031),line(b,-.041,-.011),line(a,-.041,-.011),paint,undefined,1.24)
  }
  mat.quad(at(-flank,.171,-.26),at(flank,.171,-.26),at(flank,.657,-.26),at(-flank,.657,-.26),well)
}

// Wrap the nose and rear valance round the same elliptical shoulder as
// the wings. The outer stations double as mounting points for the lamps.
const slices=[[-1,0],[-.91,.41],[-.71,.71],[-.4,.92],[0,1]]
function bumper(p,end,u,t){
  const {w,flank,corner,utility,shoulder}=p
  const [a,b]=u
  const depth=lerp(0,corner,b),z=end*(flank+depth)
  const height=shoulder(z)
  const low=utility?.218:.159
  const bands=[[low,-.071],[low+.052,-.026],[.36,-.031],[.422,-.009],[.496,-.017],
    [height-.14,-.008],[height-.075,-.012],[height-.047,-.003],[height-.031,-.012],[height-.011,-.041]]
  const [y,d]=bands[t]
  return [(w-corner-a*(corner+d)),y,z+end*d*b]
}
function valance(mat,f,p,end,distant,compact){
  const {w,corner,flank}=p
  const rings=slices.map(pt=>Array.from({length:10},(_,i)=>bumper(p,end,pt,i)))
  const ridge=(s,j)=>rings[j].map(([x,y,v])=>f.at(s*x,y,v))
  const wraps=[0,1,2,3,4].map(j=>ridge(-1,j)).concat([4,3,2,1,0].map(j=>ridge(1,j)))
  const trimHeight=p.utility?3:1
  const sheen=[.56,.76,.95,.62,.83,1.05,.74,1.64,1.29]
  if(distant){
    const path=[0,2,4,5,7,9]
    for(let j=0;j<5;j++){
      const a=wraps[path[j]],b=wraps[path[j+1]]
      mat.quad(a[0],b[0],b[3],a[3],p.utility?trim:paint,undefined,.69)
      mat.quad(a[3],b[3],b[9],a[9],paint,undefined,.91)
    }
  }
  const bands=compact?[0,1,3,6,7,9]:[0,1,2,3,4,5,6,7,8,9]
  if(!distant)for(let i=0;i<wraps.length-1;i++){
    const a=wraps[i],b=wraps[i+1]
    for(let k=1;k<bands.length;k++){
      const j=bands[k-1],h=bands[k]
      mat.quad(a[j],b[j],b[h],a[h],j<trimHeight?trim:paint,undefined,sheen[j])
    }
  }
  const back=end*flank
  for(const s of sides){
    const inside=f.at(s*(w-corner),p.crown(w-corner,back),back)
    for(let i=0;i<4;i++){
      const left=ridge(s,i)[9],right=ridge(s,i+1)[9]
      mat.quad(left,right,inside,inside,paint,undefined,1.16)
    }
  }
  const deck=u=>f.at(u,p.crown(u,back),back)
  const center=f.at(0,rings[4][9][1],rings[4][9][2])
  for(const s of sides){
    const x=s*(w-corner)
    mat.quad(ridge(s,4)[9],center,deck(0),deck(x/2),paint,undefined,1.22)
    mat.quad(ridge(s,4)[9],deck(x/2),deck(x),deck(x),paint,undefined,1.22)
  }
}

function roofLine(p,u,v){
  return p.h-.05*(u/p.top)**4-.039*(2*(v-p.roofA)/(p.roofB-p.roofA)-1)**2
}

function panels(mat,f,p,distant,compact){
  const {flank,nose,tail,w,l,bottom,top,roofA,roofB,corner,crown}=p
  const at=(u,v)=>f.at(u,crown(u,v),v)
  for(const s of sides){
    wing(mat,f,p,s,distant,compact)
    valance(mat,f,p,s,distant,compact)
    const x=s*(w-.041),mid=s*(w-corner)
    const A=at(x,-flank),B=at(x,flank)
    mat.quad(A,B,at(s*bottom,flank),at(s*bottom,-flank),paint,undefined,1.18)
    for(const end of sides){
      const z=end*flank,v=end<0?nose:tail
      const crest=t=>f.at(s*bottom*t,crown(s*bottom*t,v),v)
      const edge=t=>at(mid*t,z)
      mat.quad(crest(0),crest(.5),edge(.5),edge(0),paint,undefined,1.17)
      mat.quad(crest(.5),crest(1),edge(1),edge(.5),paint,undefined,1.19)
      mat.quad(crest(1),at(s*bottom,z),edge(1),edge(1),paint,undefined,1.26)
    }
    // A shallow arc across the crown, with narrow folded rain channels.
    const stations=[0,.57,.86,.95,1]
    const crowns=[roofA,lerp(roofA,roofB,.32),lerp(roofA,roofB,.71),roofB]
    const panel=(i,j)=>{
      const u=s*top*stations[i],v=crowns[j]
      return f.at(u,roofLine(p,u,v),v)
    }
    if(distant){
      for(let j=0;j<3;j++){
        mat.quad(panel(0,j),panel(4,j),panel(4,j+1),panel(0,j+1),paint,undefined,1.18)
      }
      continue
    }
    for(let i=0;i<4;i++)for(let j=0;j<3;j++){
      mat.quad(panel(i,j),panel(i+1,j),panel(i+1,j+1),panel(i,j+1),i===2?trim:paint,undefined,i===3?1.03:1.22)
    }
  }
  f.strip(mat,0,0,(w-.253)*2,2*l-.39,.172,well)
}

// All four edges of the glass meet the same hood, roof and door
// stations. The reflectors sit a few millimetres above the tinted layer.
function greenhouse(b,f,p,detail,distant){
  const {bottom,top,nose,tail,roofA,roofB,crown,van,type}=p
  const mat=b.props
  // Keep every pillar at the same station. Only the curvature of
  // the glazing and the thickness of its seals change with distance.
  const spans=distant?[-1,-.95,0,.95,1]:[-1,-.95,-.86,-.57,0,.57,.86,.95,1]
  for(const s of sides){
    const v=s<0?nose:tail,edge=s<0?roofA:roofB
    const point=(u,t,lift=0)=>{
      const base=u*bottom,cap=u*top
      return f.at(lerp(base,cap,t),lerp(crown(base,v),roofLine(p,cap,edge),t)+lift,lerp(v,edge,t)+s*lift)
    }
    const seal=(a,c,lo,hi,tint,gain=1)=>{
      mat.quad(point(a,lo),point(c,lo),point(c,hi),point(a,hi),tint,undefined,gain)
    }
    if(detail){
      // Share the six curved sections with the seal below. Use byte-sized
      // U coordinates so the rest of the city's panes stay compact. Side
      // windows use 2–3, windscreens 8–108 and backlights 128–228.
      if((s<0||!van)&&b.panes){
        const offset=s<0?8:128
        for(let i=1;i<spans.length-2;i++){
          const a=spans[i],c=spans[i+1]
          const u=x=>offset+Math.round((x+.95)*100/1.9)
          b.panes.quad(point(-s*a,.071,.008),point(-s*c,.071,.008),
            point(-s*c,.93,.008),point(-s*a,.93,.008),0xaabed0,[u(a),0,u(c),1])
        }
      }
    }else if(van&&s>0)seal(-1,1,0,1,paint)
    else{
      for(let i=0;i<spans.length-1;i++){
        const a=spans[i],c=spans[i+1]
        seal(a,c,0,.071,rubber)
        seal(a,c,.071,.93,i===0||i===spans.length-2?paint:glass,1.07)
        seal(a,c,.93,1,rubber)
      }
    }
    const side=(d,t,lift=0)=>{
      const z=lerp(nose,tail,d),q=lerp(roofA,roofB,d)
      return f.at(s*(lerp(bottom,top,t)+lift),lerp(crown(bottom,z),roofLine(p,top,q),t),lerp(z,q,t))
    }
    const posts=van?[0,.021,.394,.435,1]:type===3?[0,.019,.592,.623,.856,.915,1]:
      [0,.021,.462,.499,.814,.84,.927,.952,1]
    for(let i=0;i<posts.length-1;i++){
      const a=posts[i],c=posts[i+1],pillar=i%2===0||van&&i>1
      if(detail){
        const lo=s<0?c:a,hi=s<0?a:c
        if(!pillar)b.panes?.quad(side(lo,.072,.007),side(hi,.072,.007),side(hi,.94,.007),side(lo,.94,.007),0xbdcfe0,[2,0,3,1])
        continue
      }
      const seal=(lo,hi,tint,gain=1)=>mat.quad(side(a,lo),side(c,lo),side(c,hi),side(a,hi),tint,undefined,gain)
      const tint=pillar?(i===2&&!van?rubber:paint):glass
      if(distant)seal(0,1,tint,.94)
      else{
        seal(0,.035,van&&i>1?paint:steel)
        seal(.035,.072,van&&i>1?paint:rubber)
        seal(.072,.94,tint,.94)
        seal(.94,1,pillar?paint:trim)
      }
    }
  }
}

// Sweep the lamp lenses from a flat centre to the curved bumper corners.
// Break the UVs at the same stations as the painted skin underneath.
function lamps(b,f,p,s,end,detail,distant){
  const {w,corner,type,shoulder,l}=p
  const head=end<0
  const uv=head?poster(headlamp(type)):rearLens(type)
  const centers=[w*(head?.363:[.32,.455,.253,.24,.354,.29][type]),w-corner]
  const points=centers.map(x=>[x,l,0])
  for(let i=3;i>=1;i--){
    const [a,d]=slices[i]
    points.push([w-corner-a*corner,p.flank+d*corner,-a])
  }
  const h=head?(p.van?.205:.147):[.142,.224,.198,.161,.178,.129][type]
  function at(i,t,lift){
    const [x,z,edge]=points[i]
    const rise=head?.034:[.054,.009,.022,0,.094,.051][type]
    const y=shoulder(z*end)-(head?.177:.191)+t*h+edge*rise
    return f.at(s*(x+edge*lift),y,end*(z+lift))
  }
  const length=[0]
  for(let i=1;i<points.length;i++){
    const a=points[i-1],c=points[i]
    length.push(length[i-1]+Math.hypot(c[0]-a[0],c[1]-a[1]))
  }
  const widths=length.map(t=>t/length.at(-1))
  const u=i=>lerp(uv[0],uv[2],widths[i])
  for(let i=0;i<4;i++){
    if(detail){
      b.posters.quad(at(i,-.5,.009),at(i+1,-.5,.009),at(i+1,.5,.009),at(i,.5,.009),
        0xffffff,[u(i),uv[1],u(i+1),uv[3]],.69)
    }else{
      const strip=(a,c,d,tint)=>b.props.quad(at(i,a,d),at(i+1,a,d),at(i+1,c,d),at(i,c,d),tint)
      if(distant){
        strip(-.52,.52,.004,head?0x495a6d:0x952023)
        continue
      }
      strip(-.544,.54,.002,trim)
      strip(-.45,.44,.004,head?0x455568:0x952023)
      strip(.48,.544,.007,head?satin:0xc04e42)
    }
  }
}

// Small pressed badges pick up the same light as the surrounding trim.
// Both ends share one design. Keep the nose just proud of the grille art.
function badge(mat,f,type,end,l,y){
  const w=[.057,.073,.046,.066,.04,.06][type],h=type===1?.028:.039
  const facets=[12,8,6,4,12,8][type]
  const at=(a,t,lift)=>f.at(w*Math.cos(a)*t,y+h*Math.sin(a)*t,end*(l+lift))
  for(let i=0;i<facets;i++){
    const a=i*tau/facets,b=(i+1)*tau/facets
    const center=at(0,0,.018)
    mat.quad(center,at(a,.76,.02),at(b,.76,.02),center,type===3?0x7e1815:0x132134)
    mat.quad(at(a,.76,.02),at(a,1,.016),at(b,1,.016),at(b,.76,.02),i<facets/2?chrome:steel)
  }
  for(const s of sides){
    const path=(x,t)=>f.at(s*x*w,y+h*t,end*(l+.021))
    const bend=type%2?.29:-.27
    mat.quad(path(0,bend-.16),path(.63,-bend*.83-.11),path(.59,-bend*.83+.12),path(0,bend+.14),satin)
  }
}

function trunk(b,f,p,seed,detail,distant,compact){
  const {w,l,type,utility,shoulder}=p
  const mat=b.props
  const box=(u,y,v,w,h,d,color)=>{
    // Keep the front surface against the same lens or plate decal
    // when the sides and back are too small to resolve.
    if(distant||compact&&d<.05)f.wall(mat,u,y,v+Math.sign(v)*d*.5,w,h,undefined,color)
    else f.box(u,y,v,w,h,d,color,mat)
  }
  const y=shoulder(-l)-.183
  const full=type===2||type===1
  const gw=w*(full?.662:type===3?.561:.658),gh=full?.28:.212
  for(const end of sides){
    for(const s of sides)lamps(b,f,p,s,end,detail,distant)
    const rear=end>0
    const py=rear?.464:Math.max(.428,y-gh*.5-.088)
    const pw=rear?.361:.368
    if(detail){
      const i=(seed>>>5)%9
      const [a,c,d,e]=poster('license'),u=(d-a)/3,v=(e-c)/3,x=a+i%3*u,z=c+Math.floor(i/3)*v
      f.wall(b.posters,0,py,end*(l+.023),pw,.156,
        rear?[x+u,z,x,z+v]:[x,z,x+u,z+v],0xffffff,.73)
      continue
    }
    box(0,py,end*(l+.001),pw+.044,.194,.035,trim)
    box(0,utility?.268:.209,end*(l-.077),w*1.48,.066,.119,rubber)
    for(const s of sides){
      const u=w*s
      box(u*.533,.389,end*(l-.008),w*.31,.097,.035,trim)
      box(u*.532,.403,end*(l+.012),w*.212,.027,.016,rear?0xa92221:steel)
    }
  }
  if(detail){
    f.wall(b.posters,0,y,-l-.013,gw,gh,poster('radiator'),0xffffff,.61)
    return
  }
  box(0,y,-l+.014,gw+.026,gh+.027,.043,rubber)
  box(0,.331,-l+.006,w*1.02,.094,.033,well)
  for(let i=0;i<3;i++)box(0,.302+i*.029,-l-.011,w*.946,.01,.012,steel)
  if(!distant)badge(mat,f,type,-1,l,y+.004)
  box(0,.612,l-.003,w*(type===3?.43:.682),.018,.026,steel)
  if(!distant)badge(mat,f,type,1,l,shoulder(l)-.182)
  for(const s of sides){
    box(s*w*.55,.243,l-.043,.146,.075,.127,steel)
    box(s*w*.55,.242,l+.022,.12,.056,.012,well)
  }
}

// The closest wheel and trim mesh also carries the cabin. The roof and
// pillars belong to the shell, so their silhouette never changes. Keep
// the seat backs just inside the raked screens, including the fastback.
function cabin(mat,f,p){
  const {nose,tail,top,h,waist,van,type,roofA,roofB,bottom}=p
  const span=h-waist
  const base=waist-.184
  const leather=type===5?0x745441:type===0?0x535363:0x41444b
  f.strip(mat,0,(nose+tail)/2,bottom*2,tail-nose,base,rubber)
  for(const s of sides){
    const a=s<0?nose:tail,r=s<0?nose+.45:tail-.34
    f.strip(mat,0,(a+r)*.5,bottom*2,Math.abs(r-a),p.crown(0,a)-.02,trim)
    const u=s*bottom
    mat.quad(f.at(u,base,nose),f.at(u,base,tail),f.at(u,p.crown(u,tail),tail),
      f.at(u,p.crown(u,nose),nose),trim)
  }
  function seat(u,v,rear){
    // Roll the shoulders into a narrower padded head restraint.
    const scale=rear?.89:1
    const rest=waist+span*(rear?.489:van?.602:.692)
    const shoulder=rest-Math.min(.229,span*(rear?.296:.346))
    const ring=(d,y,z,thick)=>[f.at(u-d,y,v+z),f.at(u+d,y,v+z),
      f.at(u+d,y,v+z+thick),f.at(u-d,y,v+z+thick)]
    const cushion=(a,b,cap=true)=>{
      for(let i=0;i<4;i++){
        const j=(i+1)%4
        mat.quad(a[i],a[j],b[j],b[i],leather,undefined,i%2?.51:.81)
      }
      if(cap)mat.quad(...b,leather,undefined,1.6)
    }
    const lobes=ring(.221*scale,shoulder-.062,-.081,.172)
    cushion(ring(.238*scale,base,-.155,.13),lobes,false)
    cushion(lobes,ring(.159*scale,shoulder,-.036,.151))
    for(const s of sides)f.wall(mat,u+s*.064,shoulder+.018,v+.072,.013,.042,undefined,steel)
    cushion(ring(.126*scale,shoulder+.036,.009,.109),ring(.122*scale,rest-.032,.026,.106),false)
    cushion(ring(.122*scale,rest-.032,.026,.106),ring(.093*scale,rest,.054,.064))
  }
  const front=lerp(roofA,roofB,van?.22:type===3?.43:.345)
  for(const s of sides){
    seat(s*.413,front,false)
    if(!van)seat(s*.4,lerp(roofA,roofB,.804),true)
  }
  const wheel=(i,r)=>{
    const angle=tau*i/14
    return f.at(.415+Math.cos(angle)*r,waist+.049+Math.sin(angle)*r*.91,front-.548-Math.sin(angle)*r*.46)
  }
  for(let i=0;i<14;i++)mat.quad(wheel(i,.178),wheel(i+1,.178),wheel(i+1,.144),wheel(i,.144),rubber)
  f.wall(mat,.415,waist+.049,front-.548,.304,.069,undefined,trim)
  f.wall(mat,0,h-.151,roofA+.082,.214,.067,undefined,trim)
  f.wall(mat,0,h-.099,roofA+.082,.03,.069,undefined,rubber)
  if(van){
    f.wall(mat,0,waist+span*.472,front+.213,top*2.053,span*.94,undefined,trim)
    for(let i=-3;i<=3;i++)f.wall(mat,i*.206,waist+.4,front+.21,.026,.628,undefined,well)
    return
  }
  // High-mounted brake lens, hinge lip and rear wiper.
  const high=h-.047
  if(type===2||type===4||type===5){
    f.box(0,high,roofB+.067,top*1.85,.059,.162,paint,mat)
    f.box(0,high,roofB+.149,.394,.024,.012,0xb52321,mat)
    const at=(u,t)=>f.at(u,lerp(p.crown(u,tail),roofLine(p,u,roofB),t)+.015,lerp(tail,roofB,t)+.024)
    mat.quad(at(-.044,.103),at(.46,.158),at(.46,.201),at(-.044,.144),rubber)
    mat.quad(at(-.162,.114),at(.214,.136),at(.213,.176),at(-.162,.151),trim)
  }else{
    f.box(0,p.crown(0,tail)+.037,tail-.162,.407,.034,.037,0x912321,mat)
  }
}

function brightwork(mat,f,p){
  const {type,w,l,van,utility,nose,roofA,roofB,front,rear,r,shoulder,top,crown,roof}=p
  const box=(...args)=>f.box(...args,mat)
  if(van){
    for(let i=0;i<3;i++)box(0,p.h+.082,-.52+i*.97,w*1.51,.053,.099,steel)
    for(let i=-1;i<=1;i+=2)box(i*.195,p.h+.152,.264,.061,.093,3.417,satin)
    for(let i=0;i<11;i++)box(0,p.h+.141,-1.279+i*.302,.361,.032,.053,steel)
    for(const v of [-.52,1.42])box(0,p.h+.207,v,.487,.024,.071,0xa9692d)
    mat.quad(f.at(-.009,p.waist+.153,p.tail+.009),f.at(.009,p.waist+.153,p.tail+.009),
      f.at(.009,roof,roofB+.015),f.at(-.009,roof,roofB+.015),trim)
  }
  for(const s of sides){
    const first=front+r+.062,last=rear-r-.062
    const panel=(v,y,x)=>f.at(s*(w+x),y,v)
    function cut(v){
      const pt=(z,t)=>panel(z,lerp(r+.014,shoulder(z)-.076,t),lerp(-.025,-.007,t))
      mat.quad(pt(v,.02),pt(v+.008,.02),pt(v+.008,1),pt(v,1),rubber)
    }
    cut(first+.023)
    const divide=lerp(nose,p.tail,type===3?.581:van?.382:.47)
    for(const v of type===3?[divide]:[divide,last-.023]){
      cut(v)
      const y=shoulder(v)-.178
      box(s*(w-.009),y,v-.13,.042,.044,.175,trim)
      box(s*(w+.006),y+.012,v-.131,.042,.036,.159,van?trim:satin)
    }
    box(s*(w-.023),utility?.23:.193,(first+last)*.5,.061,.074,last-first,trim)
    box(s*w,.29,(first+last)*.5,.009,.018,last-first,steel)
    if(van){
      // Sliding cargo door track, split rear shutter and ladder rails.
      box(s*(w-.014),.834,.906,.034,.039,1.52,trim)
      box(s*w,.826,.916,.012,.009,1.43,satin)
      box(s*.36,1.277,l-.191,.117,.046,.035,trim)
      box(s*.594,.924,l-.012,.057,.118,.056,steel)
      box(s*top*.753,p.h+.037,.457,.062,.079,2.66,0x485665)
    }
    // Mirror stalk and tapered shell, followed by a separate glass insert.
    const z=nose+.234,y=shoulder(z)+.13
    box(s*(w+.021),y-.035,z,.236,.039,.061,trim)
    const mirror=(u,t,v)=>f.at(s*(w+u),y+t,z+v)
    const shape=[[.017,-.034],[.038,.044],[.145,.058],[.207,.029],[.198,-.044],[.095,-.063]]
    const at=(i,m)=>mirror(.112+(shape[i][0]-.112)*m,shape[i][1]*m,.062)
    for(let i=0;i<6;i++){
      const j=(i+1)%6,A=at(i,1),B=at(j,1)
      const apex=mirror(.108,.007,-.085)
      mat.quad(A,B,apex,apex,i<3?paint:trim,undefined,i===1?1.38:.95)
      mat.quad(A,B,at(j,.81),at(i,.81),rubber)
      const mid=mirror(.112,0,.065)
      mat.quad(at(i,.81),at(j,.81),mid,mid,steel)
    }
    const cowl=(u,t)=>f.at(s*u,lerp(crown(u,nose),roof,t)+.013,lerp(nose,roofA,t)-.027)
    mat.quad(cowl(.044,.12),cowl(.532,.089),cowl(.531,.118),cowl(.039,.151),rubber)
    if(type===2||type===5)box(s*top*.84,p.h+.014,(roofA+roofB)/2,.043,.056,roofB-roofA-.164,steel)
  }
}

export function coachwork(b,f,profile,seed,near,template){
  const distant=template==='distant',mid=template==='middle'
  if(template){
    const mat=near?b.relief:b.props
    for(const s of sides)for(const z of [profile.front,profile.rear]){
      wheels(mat,f,profile,s,z,near,distant,mid||template==='cabin')
    }
    if(near&&!mid)cabin(mat,f,profile)
    if(near)brightwork(mat,f,profile)
    else panels(mat,f,profile,distant,mid)
  }
  // The base model owns the glasshouse and bumper. The nearby
  // street owns the plate, lens and glass quads on their shared sheets.
  if((template&&!near)||(!template&&near)){
    greenhouse(b,f,profile,near,distant)
    trunk(b,f,profile,seed,near,distant,mid)
  }
}

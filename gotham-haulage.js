import * as T from './vendor/three.core.min.js'
import {packedFleet} from './city-fleet-detail.js'
import {motorFinish} from './gotham-motor-finish.js'
import {truckRows,truckSheet} from './gotham-truck-art.js'
import {heavyVehicles,tractor} from './gotham-trucks.js'
import {tank as vessel} from './gotham-tanker.js'
import {tornTank,wreckFleet} from './gotham-wreckage.js'

const sides=[-1,1]
const rubber=0x191b21,black=0x242833,iron=0x464a53,aluminium=0xc3cbd1,silver=0xabb6bd
const red=0xbd2220,white=0xe2e4df,amber=0xf8911b,paint=0xffffff
const halfTurn=Math.PI/2

// Build each level once in chassis coordinates. Keep wheel bearings
// and trim in the same draw, including the extra axle of a loaded truck.
function workshop(level,wreck=false){
  const pos=[],normals=[],colors=[],codes=[],pivots=[],uv=[],indices=[]
  const tint=new T.Color(),point=new T.Vector3(),n=new T.Vector3(),m=new T.Matrix4(),nm=new T.Matrix3()
  const scratch=new T.Vector3()
  const still=[0,0,0,0]
  let pivot=still
  const pieces=wreck?[]:null
  let section=0
  const cube=new T.BoxGeometry()
  const tube=new T.CylinderGeometry(1,1,1,[8,14,26][level])
  const bolt=new T.CylinderGeometry(1,1,1,6)
  function vertex(x,y,z,nx,ny,nz,code,u=0,v=0){
    if(wreck)pieces.push(section)
    pos.push(x,y,z)
    normals.push(nx,ny,nz)
    codes.push(code)
    colors.push(tint.r,tint.g,tint.b)
    pivots.push(...pivot)
    uv.push(u,v)
  }
  function add(shape,x,y,z,w,h,d,c,code,rx=0,ry=0,rz=0){
    const {position:p,normal:q}=shape.attributes
    const base=pos.length/3
    m.makeRotationFromEuler(new T.Euler(rx,ry,rz)).scale(point.set(w,h,d)).setPosition(x,y,z)
    nm.getNormalMatrix(m)
    tint.setHex(c)
    for(let i=0;i<p.count;i++){
      point.fromBufferAttribute(p,i).applyMatrix4(m)
      n.fromBufferAttribute(q,i).applyMatrix3(nm).normalize()
      vertex(point.x,point.y,point.z,n.x,n.y,n.z,code)
    }
    for(const i of shape.index.array)indices.push(i+base)
  }
  function box(x,y,z,w,h,d,c,code=0,rx=0,ry=0,rz=0){
    add(cube,x,y,z,w,h,d,c,code,rx,ry,rz)
  }
  function cylinder(x,y,z,r,length,axis,c,code=0){
    add(r<.048?bolt:tube,x,y,z,r,length,r,c,code,axis==='z'?halfTurn:0,0,axis==='x'?halfTurn:0)
  }
  function face(a,b,c,d,color,code=0,row=0){
    const base=pos.length/3
    n.fromArray(b).sub(point.fromArray(a)).cross(scratch.fromArray(d).sub(point)).normalize()
    if(code===2)row=Math.abs(n.z)>.8?8:9
    tint.setHex(color)
    let i=0
    for(const p of [a,b,c,d]){
      vertex(...p,n.x,n.y,n.z,code,i===1||i===2?.987:.013,1-(row+(i<2?.95:.05))/truckRows)
      i++
    }
    indices.push(base,base+1,base+2,base,base+2,base+3)
  }
  function sign(row,x,y,z,w,h,dir=0){
    const pt=(u,v)=>[x+(dir?0:u)*w*.5,y+v*h*.5,z-dir*u*w*.5]
    face(pt(-1,-1),pt(1,-1),pt(1,1),pt(-1,1),white,10,row)
  }
  function shell(g){
    const base=pos.length/3,a=g.attributes
    for(const i of g.index.array)indices.push(i+base)
    for(const [dest,attr] of [[pos,a.position],[normals,a.normal],[colors,a.color],[codes,a.finish],
      [pivots,a.wheelHub],[uv,a.uv]])for(const value of attr.array)dest.push(value)
    if(wreck)for(let i=0;i<a.position.count;i++)pieces.push(section)
  }
  function finish(){
    const shell=new T.BufferGeometry()
    shell.setIndex(indices)
    for(const [name,data,size] of [['position',pos,3],['normal',normals,3],['uv',uv,2],
      ['color',colors,3],['finish',codes,1],['wheelHub',pivots,4]])
      shell.setAttribute(name,new T.Float32BufferAttribute(data,size))
    if(wreck)shell.setAttribute('section',new T.Float32BufferAttribute(pieces,1))
    cube.dispose()
    tube.dispose()
    bolt.dispose()
    return shell
  }
  return {add,box,cylinder,face,sign,shell,finish,near:level===2,mid:level>0,level,wreck,
    piece(index){section=index},
    hub(x,y,z,front){pivot=x==null?still:[x,y,z,front?1:-1]}}
}

function chassis(b,spec,carrier){
  const {box,cylinder,near,mid}=b
  const w=spec.width/2,l=spec.length/2
  const dual=spec.hubs.length>2
  box(0,.66,.02,1.63,.56,spec.length-.55,black)
  box(0,.96,.5,1.98,.24,spec.length-1.38,iron)
  for(const [i,[x,r,d]] of spec.hubs.entries()){
    const z=i?d:-d
    if(mid)cylinder(0,r,z,.124,x*2,'x',iron)
    if(carrier&&!b.wreck){
      if(mid&&i>0)for(const s of sides){
        box(s*(w-.277),2*r+.068,z,.606,.074,1.23,iron)
        if(i===2)box(s*(w-.305),.565,z+r+.1,.626,.75,.04,rubber)
      }
      continue
    }
    for(const s of sides){
      if(b.wreck&&i===2&&s<0){
        cylinder(s*(x-.36),r,z,r,.327,'x',rubber)
        cylinder(s*x,r,z,.128,.207,'x',iron)
        continue
      }
      b.hub(x*s,r,z,i===0)
      cylinder(s*x,r,z,r,.34,'x',rubber)
      cylinder(s*(x+.168),r,z,r*.629,.03,'x',silver,8)
      if(mid){
        if(i)cylinder(s*(x-.36),r,z,r,.327,'x',rubber)
        cylinder(s*(x+.187),r,z,r*.53,.02,'x',iron)
        cylinder(s*(x+.194),r,z,r*.427,.03,'x',aluminium,8)
        cylinder(s*(x+.202),r,z,r*.203,.078,'x',silver,8)
      }
      if(near){
        for(let i=0;i<10;i++){
          const a=i*Math.PI/5
          const y=r*Math.cos(a),u=r*Math.sin(a)
          cylinder(s*(x+.207),r+y*.316,z+u*.316,.024,.036,'x',iron)
          cylinder(s*(x+.212),r+y*.309,z+u*.309,.012,.035,'x',silver,8)
        }
        // Separate tread shoulders catch narrow bands of moving light.
        for(const k of [-1,0,1])cylinder(s*x+k*.085,r,z,r+.004,.016,'x',0x0e1115)
      }
      b.hub()
      if(mid){
        box(s*(w-.155),2*r+.068,z,.39,.074,1.23,iron)
        if(i===spec.hubs.length-1||!i)box(s*(w-.171),.565,z+r+.1,.386,.75,.04,rubber)
      }
    }
  }
  if(carrier){
    b.shell(carrier.shells[b.level])
    if(!b.wreck)b.shell(carrier.tires[b.level])
  }
  if(dual)for(const s of sides){
    cylinder(s*(w-.26),.65,-.825,.282,2.14,'z',aluminium,8)
    if(mid)for(const u of [-1.57,-.07])cylinder(s*(w-.26),.65,u,.294,.085,'z',black)
    box(s*(w-.073),.48,-.396,.102,.106,3.13,aluminium,8)
    box(s*(w-.073),.82,-.396,.102,.098,3.13,aluminium,8)
    if(mid)for(let j=0;j<6;j++)box(s*(w-.012),.818,-1.66+j*.51,.03,.069,.46,j%2?white:red)
  }
  box(0,.42,l-.122,spec.width-.1,.181,.224,aluminium,8)
  box(0,.82,l-.18,spec.width-.07,.42,.199,iron)
  for(const s of sides){
    const u=w-.218
    box(s*.637,.647,l-.2,.122,.568,.17,black)
    box(s*u,.81,l-.063,.307,.186,.068,red,4)
    box(s*u,.976,l-.065,.304,.085,.064,amber,6)
    if(mid)for(let i=0;i<4;i++)box(s*(.168+i*.282),.427,l-.006,.251,.105,.025,i%2?white:red)
  }
  b.sign(7,0,.795,l-.061,.58,.151)
}

function cab(b,spec,back){
  const {box,face,near,mid}=b
  const medic=spec.service==='medic',engine=spec.service==='fire'
  const w=spec.width/2-.039,l=spec.length/2
  const top=medic?2.42:engine?2.99:3.06
  const low=medic?1.48:1.82,high=top-.19
  const front=-l+.09
  const hood=medic?.86:0
  const belt=front+hood+.123,visor=belt+(medic?.411:.166)
  const lens=spec.lamps[0][1]
  const tint=engine?red:paint
  // Taper both A pillars and the crown of the windscreen. The sloped
  // glazing shares its sill with the side windows and corner gaskets.
  function ring(h,x,z,trim){
    return [[-x+trim,h,z],[x-trim,h,z],[x,h,z+trim],[x,h,back-.072],
      [x-.072,h,back],[-x+.072,h,back],[-x,h,back-.072],[-x,h,z+trim]]
  }
  const a=ring(spec.wheelRadius*2+.05,w,front+.02,.137)
  const c=ring(low,w-.01,belt,.126),d=ring(high,w-.082,visor,.157)
  const roof=ring(top,w-.12,visor+.074,.16)
  function skin(from,to,kind){
    for(let j=0;j<8;j++){
      const k=(j+1)%8
      const window=kind===2
      face(from[k],from[j],to[j],to[k],window?black:tint,window?(j===0?2:0):kind)
    }
  }
  skin(a,c,1)
  skin(c,d,2)
  skin(d,roof,1)
  face(roof[5],roof[4],roof[1],roof[0],tint,1)
  box(0,top-.075,(back+visor)/2,w*1.67,.151,back-visor-.056,paint,1)
  if(medic)box(0,1.251,front+.55,2*w-.18,.391,1.08,white,1)
  box(0,.89,front+.295,2*w-.051,.512,.625,paint,1)
  box(0,.535,front+.125,2*w+.02,.283,.412,engine?aluminium:iron,engine?8:0)
  const grilleH=medic?.6:.94
  box(0,low-.13-grilleH/2,front+.012,w*1.17,grilleH,.097,silver,8)
  box(0,low-.13-grilleH/2,front-.045,w*1.07,grilleH-.099,.043,black)
  if(mid){
    // The roof lip, rubber pillars and bumper are continuous from
    // medium range so the silhouette stays steady on the approach.
    box(0,high+.074,visor-.017,2*w-.22,.094,.224,paint,1)
    box(0,high+.018,visor-.081,2*w-.25,.027,.091,black)
    box(0,.398,front+.036,2*w-.054,.049,.315,black)
    for(let j=0;j<(near?10:5);j++)box(0,low-.21-j*(grilleH-.15)/(near?10:5),front-.07,w*1.063,.025,.019,aluminium,8)
    box(0,low-.485,front-.094,.223,.122,.05,0x888e99,8)
    box(0,.519,front-.093,.49,.134,.035,white)
    for(let i=-2;i<=2;i++)box(i*.381,top+.018,visor+.241,.125,.061,.175,amber,11)
    if(!medic)box(0,(high+low)*.5,(visor+belt)*.5-.018,.052,high-low+.037,.055,black,0,.192)
  }
  for(const s of sides){
    const x=spec.lamps[0][0]*s
    box(x,lens,front+.04,.43,.283,.142,black)
    box(x,lens,front-.031,.318,.137,.053,white,3)
    box(x,lens+.109,front-.037,.314,.04,.031,amber,6)
    box(s*(w-.158),.51,front-.093,.206,.066,.03,aluminium,3)
    const u=w-.008,v=w-.078
    const divider=engine?back-1.41:back-.18
    face([s*u,low+.053,belt+.205],[s*u,low+.053,divider],[s*v,high-.037,divider],[s*v,high-.037,visor+.186],black,2)
    if(engine)face([s*u,low+.053,divider+.099],[s*u,low+.053,back-.13],[s*v,high-.037,back-.13],[s*v,high-.037,divider+.099],black,2)
    box(s*(w-.059),low-.07,(back+belt+.16)/2,.142,.13,back-belt-.222,iron)
    if(!mid)continue
    const [axleX,r,axle]=spec.hubs[0]
    // Follow the tyre profile with a raised lip around the wheel well.
    const sections=near?12:6
    const edge=(i,radius)=>[s*(axleX+.213),r+radius*Math.sin(i*Math.PI/sections),
      -axle-radius*Math.cos(i*Math.PI/sections)]
    for(let j=0;j<sections;j++){
      face(edge(j,r+.026),edge(j,r+.104),edge(j+1,r+.104),edge(j+1,r+.026),black)
      if(near)face(edge(j,r+.104),edge(j,r+.117),edge(j+1,r+.117),edge(j+1,r+.104),silver,8)
    }
    box(s*(w-.04),low-.019,(back+belt+.18)*.5,.115,.024,back-belt-.228,silver,8)
    box(s*(w-.045),low+.54,back-.116,.117,high-low,.153,paint,1)
    box(s*(w+.108),low+.38,belt+.222,.352,.048,.048,black)
    box(s*(w+.25),low+.338,belt+.218,.191,.418,.112,black)
    box(s*(w+.25),low+.338,belt+.283,.147,.36,.026,aluminium,8)
    box(s*w,low-.243,divider-.132,.039,.075,.187,iron)
    if(engine)box(s*w,low-.243,back-.28,.039,.075,.182,iron)
    for(const dz of [belt+.19,divider+.01,back-.13])box(s*w,1.423,dz,.017,.575,.013,iron)
    if(near){
      const z=front+.3
      if(spec.freight){
        box(s*(w+.004),1.524,back-.72,.025,.035,1.36,aluminium,8)
        box(s*(w+.004),1.443,back-.72,.025,.053,1.36,black)
        for(let j=0;j<4;j++)box(s*w,1.167+j*.056,back-.212,.036,.027,.196,black)
        box(s*(w+.021),1.638,back-.398,.033,.044,.13,silver,8)
      }
      box(s*(w+.259),low+.162,belt+.16,.116,.047,.021,amber,11)
      box(s*(w+.116),low+.546,belt+.223,.333,.028,.038,iron)
      for(const u of [-1,1])box(x+u*.087,lens,front-.062,.116,.071,.026,white,3)
      box(s*w,lens,z,.04,.103,.146,amber,11)
      box(s*.485,low+.112,belt+.003,.787,.032,.033,black,0,0,0,-s*.087)
      box(s*.466,low+.017,belt-.008,.426,.023,.034,black,0,0,0,s*.4)
      for(let i=0;i<2;i++)box(s*(w-.116),.533+i*.258,back-.27,.339,.061,.495,silver,8)
    }
  }
}

function tank(b,spec,carrier){
  const {box,add,mid,near,cylinder,face,sign}=b
  const l=spec.length/2,{front:start,rear:end,height:h,width:w,radius}=vessel
  const centre=(start+end)/2,length=end-start
  const segments=carrier?42:[10,18,32][b.level]
  const barrel=new T.CylinderGeometry(1,1,1,segments,1,true)
  const dome=new T.SphereGeometry(1,segments,Math.ceil(segments*.5))
  if(carrier)b.shell(carrier.barrel)
  else{
    add(barrel,0,h,centre,w,length,radius,aluminium,8,halfTurn)
    for(const z of [start,end])add(dome,0,h,z,w,radius,.251,aluminium,8)
  }
  for(const f of [0,.267,.5,.733,1]){
    const z=start+f*length
    add(barrel,0,h,z,w+.023,.06,1.055,silver,8,halfTurn)
    if(mid){
      add(barrel,0,h,z+.042,w+.012,.028,1.045,iron,0,halfTurn)
      box(0,1.19,z,1.64,.205,.167,black)
    }
  }
  barrel.dispose()
  dome.dispose()
  box(0,3.335,centre,.52,.088,length-.39,iron)
  for(const s of sides){
    box(s*.372,3.373,centre,.053,.1,length-.41,silver,8)
    box(s*1.034,1.322,centre,.157,.198,length+.19,iron)
    box(s*1.12,1.342,centre,.026,.095,length,red)
    const x=s*(w+.032)
    sign(1,x,h,centre,3.1,.524,s)
    for(const y of [h-.283,h+.282])box(s*1.1,y,centre,.035,.041,length,red)
    if(!mid)continue
    for(const z of [start+.33,end-.33])box(s*1.143,1.344,z,.033,.071,.149,amber,11)
    for(let j=0;j<11;j++)box(s*1.144,1.345,start+.23+j*(length-.49)/10,.023,.092,.261,white)
    for(const z of [start+1.25,end-1.25]){
      cylinder(0,3.427,z,.274,.093,'y',silver,8)
      if(near)for(const side of sides)box(side*.214,3.487,z,.054,.049,.112,iron)
    }
  }
  sign(1,0,h+.18,l-.259,1.54,.318)
  const x=-.14,y=1.941,z=l-.24
  const diamond=(r,z,c)=>face([x-r,y,z],[x,y-r,z],[x+r,y,z],[x,y+r,z],c)
  diamond(.338,z,white)
  diamond(.302,z+.009,red)
  box(x,y,z+.017,.42,.096,.015,white)
  if(mid){
    for(const u of [.574,.946]){
      cylinder(u,2.201,l-.137,.031,2.326,'y',aluminium,8)
      for(const y of [1.46,2.83])box(u,y,l-.304,.043,.041,.332,iron)
    }
    for(let j=0;j<8;j++)cylinder(.76,1.164+j*.3,l-.117,.026,.375,'x',silver,8)
    for(const u of [-.416,-.702]){
      cylinder(u,1.185,l-.24,.091,.287,'z',silver,8)
      cylinder(u,1.185,l-.088,.074,.06,'z',red)
    }
    if(near)for(const u of [-.234,.234]){
      cylinder(u,1.21,centre,.058,length-.23,'z',aluminium,8)
      box(u,1.25,end,.19,.086,.132,black)
    }
  }
}

// Three-axle highway tractor. A short sleeper, sloping hood, saddle
// and exposed rear rails keep it distinct from a loaded box truck.
function highwayTractor(b,spec){
  const {box,face,cylinder,mid,near,sign}=b
  const nose=-spec.length/2
  const shell=(x,y,z,u,v,d,w,h)=>{
    // Chamfered sheet metal over the engine and the roof.
    const cross=(s,j,k)=>[s*(x-j*w),y+j*h,z+k*d+j*(k?v:u)]
    for(const s of sides){
      face(cross(s,0,0),cross(s,0,1),cross(s,1,1),cross(s,1,0),paint,1)
      const k=+(s===1)
      face(cross(-1,0,k),cross(1,0,k),cross(1,1,k),cross(-1,1,k),paint,1)
    }
    face(cross(-1,1,0),cross(1,1,0),cross(1,1,1),cross(-1,1,1),paint,1)
  }
  box(0,1.208,-1.651,2.095,1.036,2.042,paint,1)
  shell(1.048,1.701,-2.676,.33,-.043,2.052,.089,1.066)
  shell(.992,2.755,-2.411,.108,-.083,1.829,.126,.166)
  shell(.739,.876,nose+.111,.066,-.054,1.69,.112,.839)
  box(0,1.734,-2.842,1.522,.191,.584,paint,1,.084)
  box(0,.699,nose+.123,2.477,.347,.257,aluminium,8)
  box(0,1.235,nose+.147,1.347,1.002,.167,iron)
  box(0,1.24,nose+.039,1.173,.826,.084,rubber)
  box(0,1.73,nose+.112,1.288,.073,.163,aluminium,8)
  box(0,1.302,nose-.014,.212,.146,.057,iron)
  box(0,1.303,nose-.053,.143,.05,.035,amber)
  sign(7,0,.673,nose-.007,.544,.147)
  box(0,1.173,2.69,1.12,.138,1.301,iron)
  cylinder(0,1.254,2.727,.574,.152,'y',black)
  box(0,2.153,-.608,1.425,.503,.045,black,2)
  for(const s of sides){
    box(s*.643,1.27,nose+.072,.083,.914,.164,aluminium,8)
    box(s*1.004,1.226,-3.241,.561,.208,1.438,paint,1)
    box(s*1.008,1.034,nose+.333,.553,.356,.387,paint,1)
    box(s*.982,1.05,nose+.133,.438,.187,.026,iron)
    box(s*.945,1.061,nose+.114,.298,.128,.029,white,3)
    box(s*1.162,1.053,nose+.102,.092,.11,.045,amber,6)
    const window=(x,y,z)=>[s*x,y,z]
    face(window(.022,1.865,-2.647),window(.914,1.865,-2.647),
      window(.889,2.635,-2.407),window(.022,2.635,-2.407),black,2)
    face(window(1.042,1.864,-2.412),window(1.042,1.864,-1.206),
      window(.974,2.578,-1.207),window(.974,2.578,-2.212),black,2)
    cylinder(s*1.181,2.306,-.768,.083,2.57,'y',silver,8)
    cylinder(s*1.181,1.899,-.768,.124,1.42,'y',iron)
    cylinder(s*1.152,1.664,-2.589,.148,.85,'y',aluminium,8)
    box(s*1.26,2.186,-2.214,.227,.461,.144,iron)
    box(s*1.117,2.104,-2.21,.314,.047,.039,black)
    if(!mid)continue
    cylinder(s*.735,.951,.463,.064,3.28,'z',iron)
    cylinder(s*1.178,3.602,-.768,.062,.013,'y',rubber)
    box(s*1.258,2.186,-2.138,.182,.402,.022,aluminium,8)
    box(s*1.064,1.611,-1.407,.035,.067,.236,black)
    for(const y of [.38,.618,.865])box(s*1.114,y,-1.803,.342,.057,.888,aluminium,8)
    for(let j=0;j<8;j++)box(s*(.055+.073*j),1.239,nose-.006,.018,.804,.027,silver,8)
    for(let i=0;i<3;i++)box(s*(.175+i*.301),2.898,-2.348,.104,.059,.082,amber,11)
    if(near){
      for(let i=0;i<12;i++)box(s*.39,1.816+i*.067,-.605,.643,.029,.081,paint,1)
      for(let j=0;j<4;j++)box(s*1.064,1.07+j*.194,-1.134,.017,.163,.013,black)
      for(let j=0;j<9;j++)cylinder(s*1.152,1.502+j*.042,-2.589,.151,.012,'y',iron)
    }
  }
}

function cargoBox(b,spec,start){
  const {box,near,mid,sign}=b
  const w=spec.width/2,l=spec.length/2,h=spec.height
  const end=l-.11,centre=(start+end)/2,length=end-start
  box(0,(h+1.17)/2,centre,spec.width-.087,h-1.22,length,white)
  box(0,1.192,centre,spec.width-.027,.219,length+.03,iron)
  for(const s of sides){
    const x=w*s
    box(x,1.38,centre,.04,.138,length,0xd4dbdf,8)
    box(x,h-.104,centre,.04,.163,length,aluminium,8)
    for(const z of [start+.044,end-.044]){
      box(x,(h+1.18)*.5,z,.053,h-1.19,.091,aluminium,8)
      box(x*1.014,h-.116,z,.061,.068,.139,amber,11)
    }
    if(mid){
      for(let j=0;j<(near?32:14);j++){
        const u=start+.142+j*(length-.284)/(near?31:13)
        box(x-s*.034,2.563,u,.047,2.204,.026,0xb9c1c8)
      }
      for(let j=0;j<11;j++)box(x+s*.026,1.387,start+.18+j*(length-.36)/10,.013,.071,.242,red)
    }
    sign(0,x,2.704,centre,4.361,.803,s)
    box(x,1.699,centre,.014,.199,length-.149,0x153958)
    box(x,1.854,centre,.016,.063,length-.149,amber)
  }
  box(0,2.464,end+.022,spec.width-.229,2.364,.043,0xbac4cc)
  if(mid)for(let i=0;i<15;i++)box(0,1.383+i*.154,end+.048,spec.width-.27,.017,.019,iron)
  sign(0,0,2.872,l-.047,2.073,.442)
  for(const s of sides){
    box(s*(w-.077),2.42,l-.068,.112,2.48,.121,silver,8)
    box(s*(w-.079),h-.131,l-.014,.134,.09,.034,red,5)
    box(s*.429,1.571,l-.034,.053,.582,.055,black)
  }
  box(0,1.219,l-.086,spec.width,.111,.155,silver,8)
  box(0,1.491,l-.026,1.26,.043,.048,aluminium,8)
}

function rescue(b,spec,start){
  const {box,mid,near,cylinder,sign}=b
  const fire=spec.service==='fire',base=fire?red:white
  const w=spec.width/2,l=spec.length/2,h=spec.height
  const end=l-.109,length=end-start,centre=(start+end)/2
  const top=h-(fire?.479:.117)
  box(0,(top+1.136)*.5,centre,spec.width-.071,top-1.136,length,base,1)
  box(0,top,centre,spec.width,.087,length,aluminium,8)
  box(0,.976,start+.874,spec.width-.093,.48,1.698,base,1)
  box(0,1.173,centre,spec.width,.094,length,silver,8)
  for(const s of sides){
    const x=w*s
    const y=fire?1.54:1.73
    box(x,y,centre,.022,.168,length,fire?white:0xea451a)
    box(x,y-.126,centre,.023,.041,length,fire?0xffc633:0x15529c)
    const stripe=fire?-l+.352:-l+1.238
    box(x-s*.04,fire?1.555:1.229,(start+stripe)/2,.028,.097,start-stripe-.122,fire?white:0xe7461a)
    for(const z of [start+.024,end-.024])box(x,(top+1.16)/2,z,.071,top-1.16,.068,silver,8)
    if(fire){
      const panelWidth=(length-.24)/3
      for(let i=0;i<3;i++){
        const z=start+.12+panelWidth*(i+.5)
        box(x,1.877,z,.064,1.123,panelWidth-.072,black)
        box(x+s*.04,1.885,z,.038,1.052,panelWidth-.14,i===0?iron:aluminium,i===0?0:8)
        if(i===0){
          for(const dz of [-.32,0,.32]){
            cylinder(x+s*.09,1.701,z+dz,.124,.094,'x',silver,8)
            cylinder(x+s*.14,1.701,z+dz,.085,.046,'x',dz===0?amber:red)
            if(mid)for(const y of [2.05,2.229])cylinder(x+s*.074,y,z+dz,.061,.048,'x',white)
          }
        }else if(mid){
          for(let j=0;j<(near?15:7);j++)box(x+s*.064,1.434+j*(near?.064:.133),z,.012,.015,panelWidth-.141,iron)
          box(x+s*.073,1.477,z,.037,.063,.29,black)
        }
      }
      sign(4,x+s*.013,top-.146,centre,3.13,.263,s)
      sign(5,x-s*.008,1.341,start-.879,1.059,.255,s)
      // Twin ladders and a low hose bed on the deck behind the crew cab.
      const q=centre-.305,d=length+.277
      for(const u of [.577,1.023])box(s*u,top+.253,q,.073,.147,d,silver,8)
      for(const z of [start+.164,end-.34])box(s*.799,top+.122,z,.578,.183,.112,iron)
      if(mid)for(let j=0;j<17;j++)box(s*.801,top+.244,q-.481*d+j*d*.06,.398,.043,.049,aluminium,8)
      for(let i=0;i<3;i++)cylinder(s*(.072+i*.137),top+.128,centre,.062,length-.311,'z',0xb67437)
      cylinder(s*.831,3.027,-l+1.671,.082,1.056,'z',aluminium,8)
    }else{
      sign(2,x+s*.012,2.288,centre,3.541,.532,s)
      for(let i=0;i<3;i++){
        const z=start+.52+i*1.285
        box(x,1.389,z,.043,.336,.991,silver,8)
        box(x+s*.021,1.388,z,.018,.305,.938,white)
        box(x+s*.052,1.414,z,.048,.061,.14,iron)
      }
      box(s*.477,top+.076,centre,.69,.088,.846,white)
    }
  }
  box(0,1.986,l-.078,spec.width-.18,1.631,.073,black)
  for(const s of sides){
    box(s*.498,1.971,l-.043,.967,1.51,.048,base,1)
    if(fire){
      for(let i=0;i<4;i++)sign(6,s*.498,1.39+i*.284,l-.013,.931,.286)
    }else{
      box(s*.498,2.075,l-.012,.682,.576,.042,black,2)
      box(s*.498,1.657,l-.01,.964,.132,.038,0xdf4317)
      box(s*.098,1.573,l+.003,.061,.239,.056,iron)
    }
    box(s*(w-.082),1.969,l-.034,.086,1.548,.065,aluminium,8)
  }
  sign(fire?5:3,0,top-.222,l+.004,1.642,.24)
}

export function truckGeometry(spec,level,carrier=null){
  const b=workshop(level)
  const back=-spec.length/2+(spec.service==='fire'?3.43:spec.service==='medic'?2.611:2.407)
  chassis(b,spec,carrier)
  if(spec.freight==='tractor'){
    highwayTractor(b,spec)
    return b.finish()
  }
  if(!carrier)cab(b,spec,back)
  if(spec.freight==='tanker')tank(b,spec,carrier)
  else if(spec.freight==='box')cargoBox(b,spec,back+.156)
  else rescue(b,spec,back+.053)
  return b.finish()
}

export function truckModels(fitted=null){
  let map
  return [...heavyVehicles,tractor()].map(data=>{
    const carrier=data.freight==='tanker'?fitted:null
    const spec={...data,palette:data.colors.map(c=>new T.Color(c))}
    const trim={truck:true,fit:new T.Vector4(),tail:new T.Vector2(...spec.lamps[1])}
    const levels=[]
    function broken(root,reflected,lighting){
      const b=workshop(1,true)
      chassis(b,spec,carrier)
      if(!carrier)cab(b,spec,-spec.length/2+2.407)
      return wreckFleet(root,reflected,lighting,tornTank(b),trim.map)
    }
    return {spec,broken:spec.freight==='tanker'?broken:null,packed(root,count,lighting,layer){
      const level=layer==='near'?2:layer==='middle'?1:0
      trim.map=map??=truckSheet()
      const geometry=levels[level]??=truckGeometry(spec,level,carrier)
      return packedFleet(root,geometry,spec,count,motorFinish(lighting,layer,trim,spec),layer+' road fleet')
    }}
  })
}

import * as T from 'three'
import {mergeGeometries} from './vendor/utils/BufferGeometryUtils.js'

// Keep a broad flat face between the rounded corners of padded surfaces.
function pad(w,h,d,r){
  const g=new T.BoxGeometry(2,2,2,3,3,3)
  const {position,normal}=g.attributes,n=new T.Vector3()
  for(let i=0;i<position.count;i++){
    const x=position.getX(i),y=position.getY(i),z=position.getZ(i)
    n.set(Math.round(x),Math.round(y),Math.round(z)).normalize()
    normal.setXYZ(i,n.x,n.y,n.z)
    position.setXYZ(i,Math.sign(x)*(w/2-r)+n.x*r,Math.sign(y)*(h/2-r)+n.y*r,Math.sign(z)*(d/2-r)+n.z*r)
  }
  return g
}

export function addInterior(model){
  const black=0x090a0d,trim=0x191b22,cloth=0x30323a,red=0xd71729,silver=0xaab1b9
  const cabin=new T.MeshStandardMaterial({name:'Upholstery',vertexColors:true,roughness:.81})
  const alloy=new T.MeshStandardMaterial({name:'Brushed',vertexColors:true,roughness:.43,metalness:.64})
  const pi=Math.PI

  // Bake each set of parts into one draw, keeping the steering spindle
  // separate so the shared rig can turn the whole wheel around its axis.
  const parts=[]
  function put(color,g,x,y,z){
    const tint=new T.Color(color)
    const colors=new Float32Array(g.attributes.position.count*3)
    for(let i=0;i<colors.length;i+=3)tint.toArray(colors,i)
    g.setAttribute('color',new T.BufferAttribute(colors,3))
    parts.push(g.translate(x,y,z))
  }
  function box(color,x,y,z,w,h,d,r=0,pitch=0){
    const g=r?pad(w,h,d,r):new T.BoxGeometry(w,h,d)
    put(color,g.rotateX(pitch),x,y,z)
  }
  function disc(color,x,y,z,r,d,segments=36){
    put(color,new T.CylinderGeometry(r,r,d,segments).rotateX(pi/2),x,y,z)
  }
  function finish(name,material,[x,y,z,pitch]=[0,0,0,0]){
    const mesh=new T.Mesh(mergeGeometries(parts),material)
    mesh.name=name
    mesh.position.set(x,y,z)
    mesh.rotation.x=pitch
    model.add(mesh)
    parts.length=0
  }

  // Bucket seats, shoulder slots and harness webbing.
  for(const x of [-.35,.35]){
    box(trim,x,.326,-.141,.46,.14,.55,.054)
    box(cloth,x,.651,-.388,.371,.61,.132,.05,-.135)
    box(trim,x,1.006,-.439,.265,.242,.133,.055,-.135)
    for(const s of [-1,1]){
      box(trim,x+s*.193,.667,-.334,.102,.534,.218,.047,-.135)
      box(black,x+s*.076,.878,-.327,.107,.051,.036,.017)
      box(red,x+s*.076,.635,-.253,.05,.491,.012,.005,-.256)
    }
  }
  finish('Interior_Seats',cabin)

  box(black,0,.232,0,1.5,.11,1.71)
  box(trim,0,.38,.012,.242,.264,1.044,.052)
  box(black,0,.508,.143,.152,.028,.193,.013)
  put(cloth,new T.CylinderGeometry(.018,.071,.063,18),0,.547,.143)
  put(silver,new T.CylinderGeometry(.009,.009,.093,12),0,.614,.143)
  put(black,new T.SphereGeometry(.03,16,12),0,.658,.143)
  box(trim,0,.586,.716,1.55,.427,.372,.048)
  box(trim,0,.768,.696,1.52,.068,.37,.03)
  box(black,0,.805,.823,1.47,.048,.079,.021)
  const seal=new T.CatmullRomCurve3([
    new T.Vector3(-.72,.814,.825),new T.Vector3(0,.833,.835),new T.Vector3(.72,.814,.825)
  ])
  put(black,new T.TubeGeometry(seal,16,.013,8),0,0,0)
  box(0x93212a,0,.743,.513,1.443,.005,.008)
  for(const side of [-1,1]){
    box(trim,side*.742,.517,-.031,.108,.521,1.61,.038)
    box(black,side*.714,.777,-.031,.086,.06,1.73,.018)
    box(0x93212a,side*.688,.739,-.031,.009,.005,1.43)
    box(cloth,side*.688,.557,-.018,.058,.096,.57,.026)
    for(let i=0;i<3;i++)box(black,side*.321,.802,.763+i*.013,.519,.003,.008)
    const pillar=new T.CatmullRomCurve3([
      new T.Vector3(side*.726,.786,.831),new T.Vector3(side*.661,1.029,.459),
      new T.Vector3(side*.565,1.196,.075)
    ])
    put(trim,new T.TubeGeometry(pillar,16,.027,10),0,0,0)
    box(trim,side*.559,1.194,-.313,.073,.052,.836,.024)
  }
  // Recessed louvers at both ends of the dash and over the center stack.
  for(const x of [-.612,-.064,.064,.612]){
    box(cloth,x,.688,.523,.125,.081,.032,.014)
    box(black,x,.688,.505,.112,.068,.017,.008)
    for(let i=-2;i<=2;i++)box(0x383b42,x,.688+i*.012,.495,.103,.004,.01,0,-.35)
    box(0x83868a,x,.688,.488,.025,.009,.009,.004)
  }
  box(black,0,.571,.526,.236,.121,.055,.019)
  for(const x of [-.072,0,.072]){
    disc(cloth,x,.57,.49,.028,.035)
    box(silver,x,.586,.471,.003,.015,.004)
  }
  // Rear-view mirror stem and case. Crop the tall rear feed to the glass.
  box(trim,-.122,1.204,.147,.022,.077,.018,.008,-.36)
  put(black,pad(.183,.059,.022,.01).rotateY(.24),-.122,1.147,.155)
  finish('Interior_Cabin',cabin)
  const mirror=new T.PlaneGeometry(.169,.047)
  const uv=mirror.attributes.uv
  for(let i=0;i<uv.count;i++)uv.setY(i,.25+.5*uv.getY(i))
  const glass=new T.Mesh(mirror,new T.MeshStandardMaterial({name:'Mirror',metalness:.95,roughness:.11}))
  glass.name='Interior_Mirror'
  glass.position.set(-.125,1.147,.143)
  glass.rotation.y=pi+.24
  model.add(glass)

  // Build the cluster in the plane of the live center dial in vehicle-view.
  const cluster=[-.35,.831,.485,.244]
  box(trim,0,-.016,.094,.439,.23,.18,.054)
  box(black,0,-.007,.019,.389,.179,.036,.017)
  box(trim,0,.088,.018,.372,.023,.11,.011)
  for(const x of [-.117,.117]){
    disc(0x15171e,x,-.02,-.003,.038,.009)
    for(let i=-10;i<=10;i++){
      const a=i*.225
      const tick=new T.BoxGeometry(.002,i%2 ? .004 : .008,.002).translate(0,.03,0).rotateZ(a)
      put(i>=8?red:0xece9dd,tick,x,-.02,-.009)
    }
    put(0xfe4824,new T.BoxGeometry(.003,.036,.002).translate(0,.011,0).rotateZ(x>0 ? .56 : -.21),x,-.02,-.011)
    disc(cloth,x,-.02,-.013,.006,.003,12)
  }
  finish('Interior_Cluster',cabin,cluster)
  for(const x of [-.117,0,.117]){
    put(0x7d8186,new T.TorusGeometry(x ? .039 : .069,.0035,8,48),x,x ? -.02 : 0,-.005)
  }
  finish('Interior_Bezels',alloy,cluster)

  const spindle=model.userData.steering=[-.35,.837,.214,.35]
  put(trim,new T.CylinderGeometry(.045,.034,.265,36).rotateX(pi/2+.22),0,-.025,.183)
  box(black,0,0,.09,.27,.019,.021,.009)
  for(const x of [-.129,.129])box(trim,x,0,.088,.06,.024,.026,.011)
  finish('Interior_Column',cabin,spindle)

  // Dished three-spoke rim with a contrasting alignment stripe at top center.
  put(trim,new T.TorusGeometry(.16,.017,12,80),0,0,0)
  put(0xff2937,new T.TorusGeometry(.16,.0177,12,6,.14).rotateZ(pi/2-.07),0,0,0)
  put(0x951222,new T.TorusGeometry(.146,.0013,6,80),0,0,-.0095)
  disc(black,0,0,.044,.044,.04)
  disc(trim,0,0,.018,.025,.014)
  for(let i=-1;i<=1;i++)put(i===1?red:silver,new T.BoxGeometry(.005,.014,.002).rotateZ(-.39),i*.008,0,.01)
  finish('Steer_Rim',cabin,spindle)

  for(const angle of [-.11,-pi/2,pi+.11]){
    const spoke=pad(.133,.035,.008,.004).rotateY(.23).translate(.092,0,.016).rotateZ(angle)
    put(0x676971,spoke,0,0,0)
    for(const r of [.071,.098,.125]){
      const inset=new T.CircleGeometry(.008,16).rotateY(pi+.23).translate(r,0,.011+(.092-r)*.234)
      put(black,inset.rotateZ(angle),0,0,0)
    }
  }
  disc(0x555960,0,0,.029,.043,.011)
  put(silver,new T.TorusGeometry(.026,.002,8,40),0,0,.016)
  for(let i=0;i<6;i++){
    const x=.034*Math.sin(i*pi/3),y=.034*Math.cos(i*pi/3)
    disc(silver,x,y,.021,.004,.006,12)
    disc(black,x,y,.017,.002,.003,6)
  }
  finish('Steer_Spokes',alloy,spindle)
}

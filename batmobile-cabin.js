// Driver's view for the solid, exterior-only cabin. Keep the hood, lamps,
// mirror pods and front armor of the supplied model in the driver's view.
import * as T from 'three'
import {mergeGeometries} from './vendor/utils/BufferGeometryUtils.js'

function panel(model,indicators){
  const canvas=document.createElement('canvas')
  canvas.width=1024
  canvas.height=320
  const c=canvas.getContext('2d'),map=new T.CanvasTexture(canvas)
  map.colorSpace=T.SRGBColorSpace
  map.generateMipmaps=false
  map.minFilter=T.LinearFilter
  const screen=new T.Mesh(new T.PlaneGeometry(.406,.127),new T.MeshBasicMaterial({map,toneMapped:false}))
  screen.name='Interior_Cluster'
  screen.rotation.set(.22,Math.PI,0)
  screen.position.set(.325,.816,.334)
  model.add(screen)
  const amber='#ffb052',ice='#c8edff',red='#ff4735'
  function text(s,x,y,size,color=ice){
    c.fillStyle=color
    c.font='bold '+size+'px monospace'
    c.fillText(s,x,y)
  }
  function gauge(x,value,label,color){
    const start=.77*Math.PI,span=1.46*Math.PI
    c.lineWidth=10
    for(let i=0;i<32;i++){
      c.strokeStyle=i/32<value?color:'#233543'
      c.beginPath()
      c.arc(x,169,116,start+span*i/32,start+span*(i+.78)/32)
      c.stroke()
    }
    text(label,x,105,24)
  }
  c.textAlign='center'
  let next=0,last
  model.userData.instruments=car=>{
    const now=performance.now(),burn=car.rocketBurn>0,wait=car.rocketCooldown
    const spool=car.rocketSpool,jet=car.spec.rocket
    const state=spool?'SPIN UP':burn?'FIRING':wait?'CHARGING':'READY'
    if(now<next&&state===last)return
    if(state!==last)indicators.color.setHex(burn?0x42caff:spool?0xd1f6ff:0xff9827)
    last=state
    next=now+33
    c.fillStyle='#050a10'
    c.fillRect(0,0,1024,320)
    const rev=car.rpm/car.spec.redline,speed=Math.round(car.speed*3.6)
    gauge(152,rev,'RPM',rev>.88?red:amber)
    text(Math.round(car.rpm),152,193,56,amber)
    text('GEAR  '+(car.gear<0?'R':car.gear),152,247,32)
    const remaining=spool||car.rocketBurn||wait
    const fill=spool?1-spool/jet.spool:burn?car.rocketBurn/jet.seconds:1-wait/jet.recharge
    gauge(872,fill,'ROCKET',burn?'#48bcff':ice)
    text(state,872,184,35,burn?'#48bcff':ice)
    text(remaining?remaining.toFixed(1)+' s':'ARMED',872,235,27,amber)
    for(let i=0;i<20;i++){
      c.fillStyle=i/20<rev?(i>16?red:amber):'#21303c'
      c.fillRect(300+i*22,33,17,16)
    }
    text(speed,515,210,180,burn?amber:'#f4faff')
    text('KM/H',515,253,28)
    c.fillStyle=burn?amber:'#30404d'
    c.fillRect(310,279,405,4)
    map.needsUpdate=true
  }
}

export function fitCockpit(model){
  const buckets=new Map()
  function finish(color,metalness=.32,roughness=.58){
    return new T.MeshStandardMaterial({color,metalness,roughness})
  }
  const rubber=finish(0x171a1e,.03,.82),alloy=finish(0x647080,.8,.27)
  const trim=finish(0x292e36,.47,.35),dark=finish(0x06080c,.14,.62)
  const hot=new T.MeshBasicMaterial({color:0xff9827,toneMapped:false})
  function add(m,g,wheel=false){
    if(!buckets.has(m))buckets.set(m,[[],[]])
    buckets.get(m)[+wheel].push(g)
  }
  function box(m,x,y,z,w,h,d,tilt=0){
    add(m,new T.BoxGeometry(w,h,d).rotateX(tilt).translate(x,y,z))
  }
  function bar(m,a,b,r){
    const start=new T.Vector3(...a),end=new T.Vector3(...b)
    const delta=end.clone().sub(start),mid=start.lerp(end,.5)
    const rotation=new T.Quaternion().setFromUnitVectors(new T.Vector3(0,1,0),delta.clone().normalize())
    add(m,new T.CylinderGeometry(r,r,delta.length(),12).applyQuaternion(rotation).translate(...mid.toArray()))
  }
  // Raked windshield surround, internal roll cage and padded door tops.
  box(rubber,0,1.32,-.065,1.43,.091,.83)
  bar(trim,[-.665,1.259,.307],[.665,1.259,.307],.025)
  box(dark,0,.562,.548,1.65,.291,.429)
  box(rubber,0,.829,.55,1.56,.061,.35,.035)
  box(trim,.325,.803,.409,.455,.192,.088,.22)
  box(dark,.325,.817,.36,.424,.149,.034,.22)
  box(rubber,.325,.904,.421,.47,.018,.216,.06)
  box(alloy,0,.686,.31,1.59,.009,.023)
  for(const side of [-1,1]){
    const x=side*.774
    bar(rubber,[x,.812,.73],[side*.594,1.276,.31],.033)
    bar(alloy,[x*.91,.837,.726],[side*.551,1.249,.292],.011)
    box(rubber,x,.64,0,.115,.414,1.57)
    bar(trim,[x,.81,.576],[x,.81,-.64],.039)
    // Recess the vents in a metal surround and rivet the dash brow.
    box(trim,side*.665,.765,.321,.163,.137,.061)
    box(dark,side*.665,.765,.288,.147,.121,.012)
    for(let i=0;i<7;i++)box(alloy,side*.665,.714+.017*i,.277,.137,.003,.015,-.28)
    box(alloy,.325+side*.217,.815,.331,.005,.147,.013,.22)
    for(const y of [.753,.875]){
      add(alloy,new T.CylinderGeometry(.0045,.0045,.005,6).rotateX(Math.PI/2)
        .translate(.325+side*.218,y,.319+(y-.815)*.22))
    }
  }
  box(trim,-.419,.771,.341,.474,.142,.08)
  box(dark,-.419,.77,.295,.441,.102,.016)
  for(let i=0;i<13;i++)box(alloy,-.617+i*.033,.77,.284,.004,.093,.011)
  box(alloy,.325,.893,.328,.44,.005,.013)
  box(hot,.325,.89,.324,.41,.002,.008)
  box(hot,-.388,.842,.298,.527,.003,.012)
  box(hot,.661,.842,.298,.163,.003,.012)
  for(let i=0;i<7;i++){
    const x=-.158+i*.032
    box(trim,x,.643,.157,.026,.049,.053,.2)
    box(i%3?alloy:hot,x,.65,.126,.016,.008,.015)
  }
  // Local -Z faces the driver. Bake steering parts into chassis space
  // before the common rig attaches them to its rotating spindle.
  model.userData.steering=[.325,.723,.205,.24]
  function wheel(m,g){
    add(m,g.rotateX(.24).translate(.325,.723,.205),true)
  }
  // Open the top of the rim so the instrument display stays readable.
  wheel(rubber,new T.TorusGeometry(.167,.019,12,52,Math.PI+1.24).rotateZ(Math.PI-.62))
  for(const side of [-1,1]){
    wheel(dark,new T.TorusGeometry(.167,.023,12,18,.94).rotateZ(side>0?-.47:Math.PI-.47))
    wheel(hot,new T.TorusGeometry(.167,.021,12,5,.058).rotateZ(side>0?.545:Math.PI-.603))
    wheel(trim,new T.BoxGeometry(.136,.044,.032).rotateZ(side*.145).translate(side*.099,-.008,0))
    for(let i=0;i<3;i++)wheel(i===0?hot:alloy,new T.CylinderGeometry(.007,.007,.005,12)
      .rotateX(Math.PI/2).translate(side*(.08+i*.022),-.011+i*.003,-.018))
    box(alloy,.325+side*.126,.714,.253,.029,.126,.012,.24)
  }
  wheel(trim,new T.BoxGeometry(.046,.13,.024).translate(0,-.103,0))
  for(const [r,z,m] of [[.067,0,alloy],[.061,-.009,dark],[.044,-.016,trim]])
    wheel(m,new T.CylinderGeometry(r,r,.036,12).rotateX(Math.PI/2).translate(0,0,z))
  for(let i=0;i<6;i++){
    const angle=Math.PI*i/3
    wheel(alloy,new T.CylinderGeometry(.004,.004,.007,6).rotateX(Math.PI/2)
      .translate(.052*Math.sin(angle),.052*Math.cos(angle),-.029))
  }
  for(const x of [-.01,.01])wheel(hot,new T.BoxGeometry(.012,.04,.002).rotateZ(-.36).translate(x,0,-.035))
  for(const [material,groups] of buckets)groups.forEach((parts,i)=>{
    if(!parts.length)return
    const mesh=new T.Mesh(mergeGeometries(parts),material)
    mesh.name=(i?'Steer_':'Interior_')+material.color.getHexString()
    model.add(mesh)
  })
  panel(model,hot)
}

// The source has a closed shell. Build the instruments in the space behind
// its hood, with the driver's eye looking along +Z in the car's local frame.
import * as T from 'three'
import {mergeGeometries} from './vendor/utils/BufferGeometryUtils.js'
import {upholstery} from './lamborghini-cabin.js'
import {padded} from './driver-cabin.js'
import {steeringLeather} from './sti-instruments.js'

const pi=Math.PI, rake=.22
const amber='#ffad4c', blue='#50d6ff', ivory='#fff4d9'
const disc=(radius,depth,sides=32)=>new T.CylinderGeometry(radius,radius,depth,sides).rotateX(pi/2)
const lip=(radius,width)=>new T.TorusGeometry(radius,width,8,48)
const face=g=>g.rotateX(rake).translate(.325,.819,.334)

// Print the ticks, legends and dial shading once. Only needles and the
// readouts change during a drive. A single texture serves all three dials.
function panel(model,indicators){
  const canvas=document.createElement('canvas'),print=document.createElement('canvas')
  canvas.width=print.width=960
  canvas.height=print.height=300
  const c=canvas.getContext('2d'),ink=print.getContext('2d')
  const map=new T.CanvasTexture(canvas)
  map.colorSpace=T.SRGBColorSpace
  map.generateMipmaps=false
  map.minFilter=T.LinearFilter
  const glass=new T.Mesh(face(new T.PlaneGeometry(.416,.13).rotateY(pi)),new T.MeshBasicMaterial({map,toneMapped:false}))
  glass.name='Interior_Cluster'
  model.add(glass)
  const start=.76*pi,span=1.48*pi
  function label(ctx,s,x,y,size,color=ivory){
    ctx.fillStyle=color
    ctx.font='bold '+size+'px Arial'
    ctx.textAlign='center'
    ctx.fillText(s,x,y)
  }
  function dial(x,divisions,name){
    const shade=ink.createRadialGradient(x,128,1,x,150,137)
    shade.addColorStop(0,'#141619')
    shade.addColorStop(.83,'#08090c')
    shade.addColorStop(1,'#010204')
    ink.fillStyle=shade
    ink.beginPath()
    ink.arc(x,150,137,0,2*pi)
    ink.fill()
    for(let i=0;i<=divisions*5;i++){
      const a=start+span*i/(divisions*5),u=Math.cos(a),v=Math.sin(a)
      const major=i%5===0,r=major?105:115
      ink.strokeStyle=divisions===7&&i>=32?'#ff4a31':major?ivory:'#98a6b2'
      ink.lineWidth=major?5:2
      ink.beginPath()
      ink.moveTo(x+r*u,150+r*v)
      ink.lineTo(x+124*u,150+124*v)
      ink.stroke()
      if(major)label(ink,divisions===7?i/5:i*4,x+88*u,158+88*v,22)
    }
    label(ink,name,x,213,18,'#b3c2cb')
  }
  function needle(x,t,color){
    c.save()
    c.translate(x,150)
    c.rotate(start+span*T.MathUtils.clamp(t,0,1))
    c.fillStyle=color
    c.beginPath()
    c.moveTo(-22,-6);c.lineTo(119,-2);c.lineTo(119,2);c.lineTo(-22,6)
    c.fill()
    c.restore()
  }
  ink.fillStyle='#06090b'
  ink.fillRect(0,0,960,300)
  dial(157,7,'RPM × 1000')
  dial(803,5,'TURBINE %')
  let next=0,last
  model.userData.instruments=car=>{
    const now=performance.now(),burn=car.rocketBurn,wait=car.rocketCooldown
    const spool=car.rocketSpool
    const state=spool?'SPIN UP':burn?'FIRING':wait?'COOLING':'ARMED'
    if(now<next&&state===last)return
    if(state!==last)indicators.color.setHex(burn?0x42caff:spool?0xc6f4ff:0xff942a)
    last=state
    next=now+33
    c.drawImage(print,0,0)
    const color=burn||spool?blue:amber,remaining=spool||burn||wait||car.spec.rocket.seconds
    needle(157,car.rpm/7000,'#ff5927')
    needle(803,spool?1-spool/car.rocketDelay:burn?1:0,color)
    for(let i=0;i<16;i++){
      c.fillStyle=i/16<car.rpm/car.spec.redline?(i>12?'#ff4125':amber):'#29323a'
      c.fillRect(322+20*i,33,14,15)
    }
    label(c,Math.round(car.speed*3.6),480,168,135,'#f9f8ee')
    label(c,'KM/H    •    '+(car.gear<0?'R':'GEAR  '+car.gear),480,208,28)
    label(c,state+(remaining?'   '+remaining.toFixed(1)+' s':''),480,260,32,color)
    map.needsUpdate=true
  }
}

// Fr3akShow's Batarang lies in the source mesh's XZ plane. Fit the wings
// to the black hub and crown the face so highlights move as the driver turns.
function hubBadge(g){
  g.rotateX(-pi/2).center()
  const scale=.092/(g.boundingBox.max.x-g.boundingBox.min.x)
  g.scale(scale,scale,scale*8)
  const {position,normal}=g.attributes
  for(let i=0;i<position.count;i++){
    const x=position.getX(i),y=position.getY(i),nz=normal.getZ(i)
    position.setZ(i,position.getZ(i)+x*x*1.8+y*y*4)
    normal.setXY(i,normal.getX(i)-3.6*x*nz,normal.getY(i)-8*y*nz)
  }
  g.normalizeNormals()
  return g.translate(0,-.002,-.037)
}

// A small, view-dependent reflection keeps the polished gold readable
// under the dash brow without a new light or a reflection pass.
function polishedGold(){
  const canvas=document.createElement('canvas')
  canvas.width=canvas.height=128
  const c=canvas.getContext('2d'),shine=c.createLinearGradient(41,79,87,103)
  for(const [at,color] of [[0,'#955119'],[.19,'#efad33'],[.32,'#fff4bb'],
    [.4,'#ffe180'],[.57,'#d6911e'],[.65,'#ae6716'],[.83,'#ffdc69'],[1,'#fff0be']])
    shine.addColorStop(at,color)
  c.fillStyle=shine
  c.fillRect(0,0,128,128)
  const matcap=new T.CanvasTexture(canvas)
  matcap.colorSpace=T.SRGBColorSpace
  return new T.MeshMatcapMaterial({name:'Batarang',matcap,toneMapped:false})
}

export function fitCockpit(model,emblem){
  const batches=new Map()
  function finish(color,metalness=.32,roughness=.58){
    return new T.MeshStandardMaterial({color,metalness,roughness})
  }
  const hide=finish(0x121317,.03,.91),alloy=finish(0x67686d,.8,.36)
  const trim=finish(0x292b31,.58,.46),black=finish(0x050508,.12,.75)
  const carbon=finish(0x2a2b30,.31,.43)
  carbon.map=upholstery(true)
  hide.map=upholstery(false)
  const leather=new T.MeshStandardMaterial({color:0xbebec4,map:steeringLeather(),roughness:.84})
  const hot=new T.MeshBasicMaterial({color:0xff942a,toneMapped:false})
  function add(material,geometry,wheel=false){
    if(material===carbon||material===hide){
      const {position:p,uv}=geometry.attributes
      const scale=material===carbon?21:14
      for(let i=0;i<p.count;i++){
        const z=p.getZ(i)
        uv.setXY(i,(p.getX(i)+.61*z)*scale,(p.getY(i)-.72*z)*scale)
      }
    }
    if(!batches.has(material))batches.set(material,[[],[]])
    batches.get(material)[+wheel].push(geometry)
  }
  function box(m,x,y,z,w,h,d,r=0,tilt=0){
    add(m,padded(w,h,d,r).rotateX(tilt).translate(x,y,z))
  }
  function bar(m,a,b,r){
    const start=new T.Vector3(...a),end=new T.Vector3(...b)
    const delta=end.clone().sub(start),mid=start.lerp(end,.5)
    const rotation=new T.Quaternion().setFromUnitVectors(new T.Vector3(0,1,0),delta.clone().normalize())
    add(m,new T.CylinderGeometry(r,r,delta.length(),16).applyQuaternion(rotation).translate(...mid.toArray()))
  }
  // Twin rows of stitching in the dash pad and pillar sleeves.
  function seam(x,y,z,count){
    for(let i=0;i<count;i++)
      add(trim,new T.PlaneGeometry(.005,.0014).rotateY(pi).translate(x+i*.008,y,z))
  }
  // Rolled dash brow, windscreen seal, roll cage and reinforced door cards.
  box(hide,0,1.283,-.018,1.48,.052,.668,.019)
  box(black,0,1.32,-.065,1.43,.091,.83,.025)
  bar(trim,[-.665,1.259,.307],[.665,1.259,.307],.025)
  for(const x of [-.56,-.51,.51,.56]){
    bar(black,[x-.009,1.259,.307],[x+.009,1.259,.307],.029)
    add(alloy,disc(.005,.007,6).translate(x,1.25,.279))
  }
  // Close the footwells even when looking down and across the cabin.
  box(black,0,.31,.593,1.66,.59,.271,.038)
  box(black,0,.249,-.04,1.68,.08,1.65)
  box(hide,-.037,.421,.04,.295,.23,.78,.045)
  box(carbon,-.037,.51,.061,.263,.077,.69,.02)
  box(black,0,.574,.54,1.66,.31,.46,.052)
  box(hide,0,.795,.584,1.58,.126,.411,.043,.052)
  box(trim,0,.753,.425,1.55,.168,.074,.019)
  box(carbon,.663,.75,.357,.202,.15,.117,.016)
  box(carbon,-.455,.75,.357,.535,.15,.117,.016)
  for(const x of [.58,.733,-.224,-.368,-.57,-.704]){
    for(const y of [.699,.802])add(alloy,disc(.004,.008,6).translate(x,y,.297))
  }
  seam(-.71,.831,.38,67)
  seam(.576,.831,.38,20)
  box(black,0,.754,.386,1.526,.14,.017,.007)
  box(alloy,0,.678,.36,1.53,.007,.018,.003)
  box(hide,0,.648,.37,1.56,.047,.102,.019)
  for(const side of [-1,1]){
    const x=side*.774
    bar(hide,[x,.812,.73],[side*.594,1.276,.31],.037)
    bar(trim,[x*.91,.837,.726],[side*.551,1.249,.292],.017)
    for(const t of [.16,.82]){
      const a=new T.Vector3(x,.812,.73),b=new T.Vector3(side*.594,1.276,.31)
      bar(trim,a.clone().lerp(b,t-.018).toArray(),a.lerp(b,t+.018).toArray(),.04)
      add(alloy,disc(.005,.009,6).translate(a.x,a.y,a.z-.036))
    }
    box(hide,x,.525,0,.115,.617,1.57,.043)
    bar(black,[x,.806,.576],[x,.806,-.64],.039)
    bar(alloy,[x*.92,.773,.576],[x*.92,.773,-.64],.005)
    box(carbon,side*.71,.646,.075,.051,.185,.557,.023)
    box(black,side*.689,.686,.166,.034,.091,.26,.014)
    box(trim,side*.712,.688,.171,.045,.062,.244,.015)
    bar(alloy,[side*.68,.688,.245],[side*.68,.688,.095],.009)
    box(black,side*.382,.857,.616,.49,.009,.062,.004)
    for(let i=0;i<3;i++)box(trim,side*.382,.862,.601+i*.014,.47,.003,.004)
  }
  // Recessed metal gauge cups over a common black fascia.
  box(hide,.325,.817,.466,.477,.208,.195,.037,rake)
  box(hide,.325,.913,.415,.469,.03,.206,.014,.044)
  seam(.11,.911,.312,55)
  box(carbon,.325,.819,.371,.456,.168,.053,.019,rake)
  box(black,.325,.819,.355,.437,.151,.032,.014,rake)
  for(const x of [-.14,.14]){
    add(black,face(lip(.066,.006).translate(x,0,-.001)))
    add(trim,face(lip(.062,.006).translate(x,0,-.003)))
    add(alloy,face(lip(.059,.0016).translate(x,0,-.008)))
    add(black,face(disc(.008,.008).translate(x,0,-.006)))
    add(alloy,face(disc(.005,.004,6).translate(x,0,-.011)))
  }
  for(const s of [-1,1])for(const t of [-1,1])
    add(alloy,face(disc(.004,.005,6).translate(s*.213,t*.069,-.004)))
  // Turbine vents and a bank of guarded toggles on the passenger fascia.
  for(const x of [.654,-.294,-.635]){
    add(trim,disc(.069,.042).translate(x,.759,.313))
    add(black,disc(.065,.032).translate(x,.759,.304))
    add(alloy,lip(.065,.0015).translate(x,.759,.29))
    add(trim,lip(.059,.006).translate(x,.759,.285))
    add(alloy,lip(.052,.002).translate(x,.759,.283))
    for(let i=0;i<14;i++)add(trim,new T.BoxGeometry(.043,.003,.014)
      .rotateX(.54).rotateZ(.3).translate(.03,0,0).rotateZ(i*pi/7).translate(x,.759,.287))
    add(alloy,disc(.012,.012).translate(x,.759,.278))
    add(black,disc(.009,.009).translate(x,.759,.272))
  }
  box(trim,-.466,.762,.332,.183,.084,.091,.009)
  for(let i=0;i<5;i++){
    const x=-.534+i*.034
    add(black,disc(.013,.011,6).translate(x,.752,.282))
    add(alloy,disc(.009,.009,6).translate(x,.752,.275))
    bar(alloy,[x,.752,.269],[x,.766,.254],.0035)
    box(i%3?hot:black,x,.79,.285,.018,.005,.006,.002)
  }
  box(hide,-.037,.697,.428,.305,.382,.136,.036,rake)
  box(trim,-.037,.778,.378,.271,.17,.066,.017,rake)
  box(black,-.037,.782,.367,.26,.155,.055,.012,rake)
  // Recessed rotary switch panel below the navigator with knurled
  // bezels, index marks and guards for the ignition toggles.
  box(carbon,-.037,.663,.296,.262,.083,.054,.011,rake)
  for(const x of [-.128,-.037,.054]){
    add(black,disc(.034,.029).translate(x,.664,.268))
    add(alloy,lip(.03,.002).translate(x,.664,.252))
    add(trim,disc(.024,.023).translate(x,.664,.246))
    add(black,disc(.019,.008).translate(x,.664,.234))
    for(let i=0;i<13;i++){
      const a=(i-6)*.37
      add(i===6?hot:alloy,new T.BoxGeometry(.0018,.004,.002)
        .translate(0,.027,0).rotateZ(a).translate(x,.664,.251))
    }
    box(hot,x,.678,.229,.003,.009,.003)
  }
  box(trim,-.037,.568,.229,.243,.081,.082,.011,rake)
  for(let i=0;i<6;i++){
    const x=-.132+i*.038
    box(black,x,.572,.183,.034,.057,.023,.006,rake)
    box(i<2?hot:trim,x,.588,.174,.021,.005,.005)
    box(trim,x,.561,.17,.026,.018,.007,.002,rake)
  }
  box(black,.325,.681,.34,.17,.119,.193,.035,rake)

  // The wheel is open above the thumb rests to keep both gauges visible.
  // Bake the parts into chassis space for the common steering spindle.
  model.userData.steering=[.325,.709,.207,.24]
  function wheel(m,g){
    add(m,g.rotateX(.24).translate(.325,.709,.207),true)
  }
  wheel(leather,new T.TorusGeometry(.165,.021,18,80,pi+1.04).rotateZ(pi-.52))
  for(const s of [-1,1]){
    const arc=s>0?0:pi
    for(const [offset,m] of [[.458,hot],[.497,trim]])
      wheel(m,new T.TorusGeometry(.165,.022,14,4,.038).rotateZ(arc+s*offset-.019))
    wheel(black,disc(.022,.009).rotateX(-pi/2).rotateZ(arc+s*.52)
      .translate(s*.143,.083,0))
    wheel(leather,padded(.045,.074,.047,.021).rotateZ(s*.33).translate(s*.139,.018,.002))
    wheel(trim,padded(.143,.055,.028,.011).rotateZ(s*.18).translate(s*.097,-.004,0))
    wheel(carbon,padded(.092,.041,.015,.007).rotateZ(s*.18).translate(s*.095,-.004,-.014))
    wheel(alloy,padded(.086,.004,.005,.002).rotateZ(s*.18).translate(s*.097,-.026,-.014))
    for(const [x,y,r,m] of [[.082,-.007,.009,trim],[.114,.002,.014,s>0?hot:alloy]]){
      wheel(trim,disc(r+.003,.009).translate(s*x,y,-.023))
      wheel(m,disc(r,.007).translate(s*x,y,-.03))
      wheel(black,disc(r*.6,.006).translate(s*x,y,-.032))
    }
    for(let i=0;i<6;i++)wheel(alloy,disc(.0018,.002,8)
      .translate(s*(.067+.009*i),.013+i*.0016,-.024))
    box(alloy,.325+s*.126,.715,.253,.032,.132,.012,.005,.24)
  }
  wheel(trim,padded(.053,.137,.029,.012).translate(0,-.103,0))
  wheel(carbon,padded(.033,.087,.015,.007).translate(0,-.103,-.014))
  for(const [r,z,m] of [[.068,0,black],[.065,-.009,trim],[.054,-.016,black]])
    wheel(m,disc(r,.036,48).translate(0,0,z))
  wheel(alloy,lip(.064,.0012).translate(0,0,-.027))
  wheel(trim,lip(.052,.002).translate(0,0,-.034))
  for(let i=0;i<6;i++){
    const angle=pi*i/3,x=.059*Math.sin(angle),y=.059*Math.cos(angle)
    wheel(alloy,disc(.004,.007,6).translate(x,y,-.029))
    wheel(black,disc(.002,.004,6).translate(x,y,-.031))
  }
  if(emblem){
    wheel(polishedGold(),hubBadge(emblem))
  }else{
    for(const x of [-.009,.009])wheel(hot,padded(.01,.034,.003,.001).rotateZ(-.36).translate(x,0,-.035))
  }
  for(const [material,groups] of batches)groups.forEach((parts,i)=>{
    if(!parts.length)return
    const mesh=new T.Mesh(mergeGeometries(parts),material)
    mesh.name=(i?'Steer_':'Interior_')+(material.name||material.color.getHexString())
    model.add(mesh)
  })
  panel(model,hot)
}

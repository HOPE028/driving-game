// Left-hand-drive cockpit fitted to the imported 2006 STI shell.
import * as T from 'three'
import {mergeGeometries} from './vendor/utils/BufferGeometryUtils.js'
import {mirrorUV} from './optics.js'
import {decal,stiLegends,steeringLeather} from './sti-instruments.js'

// Roll the edges of the existing dash and trim blocks. The inner pair of
// vertices on each face marks the straight section between the corners.
export function padded(w,h,d,r){
  if(!r)return new T.BoxGeometry(w,h,d)
  const steps=r>.015?5:3,edge=.5/steps
  const g=new T.BoxGeometry(1,1,1,steps,steps,steps)
  const {position:p,normal:n}=g.attributes
  const v=new T.Vector3(),core=new T.Vector3(w/2-r,h/2-r,d/2-r)
  for(let i=0;i<p.count;i++){
    v.fromBufferAttribute(p,i)
    const x=Math.sign(v.x),y=Math.sign(v.y),z=Math.sign(v.z)
    v.set(v.x-edge*x,v.y-edge*y,v.z-edge*z).normalize()
    n.setXYZ(i,v.x,v.y,v.z)
    p.setXYZ(i,x*core.x+r*v.x,y*core.y+r*v.y,z*core.z+r*v.z)
  }
  return g
}

const rubber=0x101116,trim=0x292c33,metal=0x9ea4ac,accent=0x203a7c
const graphite=0x474a52,black=0x060709,red=0xba2039
const quarterTurn=Math.PI/2
const ring=(radius,thickness)=>new T.TorusGeometry(radius,thickness,6,radius<.04?28:44)
const disc=(radius,depth)=>new T.CylinderGeometry(radius,radius,depth,36).rotateX(quarterTurn)
const face=(w,h)=>new T.PlaneGeometry(w,h).rotateY(Math.PI)

export function driverCabin(model,spec){
  const [ex,ey,ez]=spec.eye,x=-ex
  const y=ey-.36,z=-ez+.53
  model.userData.steering=[x,y+.078,z-.05,.29]
  model.userData.dial=[x,y+.099,z+.197,.16,.124]
  const parts=new Map()
  const satin=new T.MeshStandardMaterial({vertexColors:true,metalness:.58,roughness:.37})
  const matte=new T.MeshStandardMaterial({vertexColors:true,roughness:.74})
  const legends=new T.MeshBasicMaterial({map:stiLegends(),toneMapped:false})
  const leather=new T.MeshStandardMaterial({map:steeringLeather(),roughness:.74})
  function put(g,color,steer=false){
    const finish=color===legends?'Legends':color===leather?'Leather':color===metal?'Metal':
      !steer&&color===trim?'Seats':'Trim'
    const key=(steer?'Steer_':'Interior_')+finish
    const material=color.isMaterial?color:color===metal?satin:matte
    if(!parts.has(key))parts.set(key,{geometry:[],material})
    if(material.vertexColors){
      const rgb=new T.Color(color),tint=new Float32Array(g.attributes.position.count*3)
      for(let i=0;i<tint.length;i+=3)rgb.toArray(tint,i)
      g.setAttribute('color',new T.BufferAttribute(tint,3))
    }
    if(steer)g.rotateX(.29).translate(x,y+.078,z-.05)
    parts.get(key).geometry.push(g)
  }
  function box(color,w,h,d,a,b,c,r=0,angle=0){
    put(padded(w,h,d,r).rotateX(angle).translate(a,b,c),color)
  }
  const half=spec.width*.44
  box(trim,2*half,.325,.36,0,y-.093,z+.425,.046)
  box(rubber,2*half,.094,.395,0,y+.068,z+.425,.039,.045)
  box(black,1.38,.07,.12,0,y+.066,z+.557,.012)
  box(rubber,.85,.045,.081,0,y+.105,z+.594,.022)
  box(black,2*half,.08,1.92,0,y-.41,z-.45)
  for(const side of [-1,1]){
    box(rubber,.087,.45,1.86,side*half,y-.15,z-.48,.029)
    box(accent,.044,.174,.95,side*(half-.04),y-.1,z-.162,.021)
    box(graphite,.047,.016,.94,side*(half-.04),y-.002,z-.167,.007)
    box(rubber,.11,.081,.59,side*(half-.089),y-.168,z-.204,.038)
    box(black,.045,.072,.19,side*(half-.064),y-.044,z+.067,.022)
    box(metal,.027,.019,.137,side*(half-.08),y-.039,z+.073,.009)
    box(trim,.42,.56,.15,side*x,y-.07,z-.81,.055,-.16)
    box(accent,.28,.47,.06,side*x,y-.06,z-.747,.029,-.16)
    box(rubber,.444,.13,.502,side*x,y-.308,z-.516,.057,-.06)
    box(accent,.294,.07,.465,side*x,y-.266,z-.519,.032,-.06)
    for(const dx of [-.172,.172])box(trim,.093,.131,.445,side*x+dx,y-.255,z-.521,.046,-.09)
    box(rubber,.24,.185,.135,side*x,y+.266,z-.854,.05)
    // Defroster slots at the base of the glass.
    box(black,.43,.007,.036,side*x,y+.111,z+.488,.003,.045)
    box(trim,.414,.004,.004,side*x,y+.115,z+.488)
  }
  box(rubber,.44,.181,.07,-x,y-.102,z+.272,.022)
  box(trim,.43,.171,.07,-x,y-.102,z+.267,.021)
  box(graphite,.12,.027,.016,-x,y-.054,z+.23,.007)
  box(black,.099,.01,.008,-x,y-.056,z+.221,.003)

  // Recessed triple binnacle and the stepped lips around the live gauges.
  for(const [color,w,h,depth,offset] of [[rubber,.213,.106,.25,.203],[black,.192,.09,.024,.2]]){
    const hood=disc(1,depth).scale(w,h,1).translate(0,0,offset+depth/2-.197)
    put(hood.rotateX(.16).translate(x,y+.099,z+.197),color)
  }
  for(const dx of [-.118,0,.118]){
    const size=dx?.042:.062
    const surround=(g,color)=>put(g.rotateX(.16).translate(x+dx,y+.099,z+.197),color)
    surround(disc(size+.009,.018).translate(0,0,.01),rubber)
    surround(ring(size+.006,.0045),graphite)
    surround(ring(size+.001,.0025).translate(0,0,-.003),metal)
  }
  box(rubber,.19,.075,.245,x,y-.025,z+.111,.036,-.16)

  // Keep the display high enough to clear the lower-right driving HUD.
  // All the switches and legends follow the same rake as the fascia.
  const mount=g=>g.rotateX(.16).translate(0,y+.057,z+.216)
  function panel(color,w,h,d,a,b,c,r=0){
    put(mount(padded(w,h,d,r).translate(a,b,c)),color)
  }
  panel(rubber,.292,.444,.167,0,-.107,.085,.038)
  panel(metal,.259,.355,.052,0,-.07,.02,.022)
  panel(graphite,.232,.248,.018,0,-.096,-.007,.008)
  panel(rubber,.224,.235,.018,0,-.096,-.009,.008)
  for(const cx of [-.64,-.061,.061,.64]){
    const outer=Math.abs(cx)>.5
    const cy=outer?-.018:.064
    panel(outer?graphite:rubber,.104,.068,.061,cx,cy,.02,.016)
    panel(black,.094,.056,.019,cx,cy,-.005,.009)
    for(let i=-2;i<=2;i++){
      panel(trim,.086,.004,.011,cx,cy+i*.01,-.014)
    }
    panel(graphite,.032,.01,.012,cx,cy,-.018,.004)
    panel(metal,.024,.002,.003,cx,cy,-.024)
  }
  panel(rubber,.025,.037,.018,0,.064,-.01,.007)
  put(mount(decal(face(.02,.02),0,320,176,176).translate(0,.064,-.0195)),legends)
  // CD slot, stereo controls and a backlit center-differential display.
  panel(black,.17,.006,.004,0,.005,-.019)
  panel(graphite,.156,.061,.01,0,-.037,-.02,.004)
  const screen=new T.Mesh(mount(face(.148,.055).translate(0,-.037,-.026)),
    new T.MeshBasicMaterial({toneMapped:false}))
  screen.name='Interior_Screen'
  model.add(screen)
  for(const side of [-1,1]){
    const cx=.094*side
    put(mount(disc(.014,.015).translate(cx,-.037,-.023)),trim)
    put(mount(ring(.013,.0018).translate(cx,-.037,-.03)),metal)
  }
  put(mount(decal(face(.216,.104),0,0,768,312).translate(0,-.135,-.019)),legends)
  for(const cx of [-.0675,0,.0675]){
    put(mount(disc(.022,.014).translate(cx,-.122,-.026)),graphite)
    put(mount(ring(.021,.002).translate(cx,-.122,-.033)),metal)
    put(mount(disc(.018,.005).translate(cx,-.122,-.034)),rubber)
    panel(0xe3e6eb,.002,.009,.002,cx,-.11,-.037)
  }
  panel(black,.184,.038,.018,0,-.233,-.009,.008)
  panel(graphite,.105,.006,.01,0,-.226,-.018,.002)

  // Continue the console into the tunnel between the blue seat inserts.
  box(rubber,.242,.21,.99,0,y-.309,z-.27,.04)
  box(graphite,.21,.037,.44,0,y-.208,z-.042,.017)
  box(black,.192,.027,.416,0,y-.2,z-.042,.013)
  box(trim,.186,.084,.36,0,y-.175,z-.434,.041)
  const stick=z-.017
  put(ring(.077,.005).rotateX(quarterTurn).translate(0,y-.185,stick),metal)
  const folds=[[.075,0],[.066,.016],[.052,.023],[.06,.03],[.046,.04],[.035,.047],
    [.041,.055],[.024,.071],[.021,.087],[.012,.087]].map(([r,h])=>new T.Vector2(r,h))
  put(new T.LatheGeometry(folds,28).translate(0,y-.187,stick),rubber)
  put(new T.CylinderGeometry(.012,.012,.038,16).translate(0,y-.083,stick),metal)
  const knob=g=>g.rotateX(1.16).translate(0,y-.053,stick)
  put(knob(new T.SphereGeometry(.032,32,16,0,2*Math.PI,.71,Math.PI-.71).rotateX(-quarterTurn)),rubber)
  put(knob(ring(.021,.002).translate(0,0,-.024)),metal)
  const cap=new T.CircleGeometry(.02,32).rotateY(Math.PI).translate(0,0,-.024)
  put(knob(decal(cap,180,318,192,192)),legends)
  // Park brake, release button and the differential controller.
  box(trim,.043,.054,.14,.067,y-.17,z-.188,.018,-.2)
  box(rubber,.033,.033,.174,.067,y-.134,z-.153,.016,-.23)
  put(disc(.009,.019).rotateX(-.23).translate(.067,y-.113,z-.061),metal)
  box(graphite,.066,.015,.106,-.032,y-.185,z-.173,.007)
  box(rubber,.059,.015,.099,-.032,y-.183,z-.173,.007)
  put(decal(face(.05,.023),640,242,128,70).rotateX(quarterTurn).translate(-.032,y-.175,z-.143),legends)
  put(new T.CylinderGeometry(.017,.017,.031,20).rotateZ(quarterTurn).translate(-.032,y-.18,z-.19),graphite)
  box(metal,.023,.003,.003,-.032,y-.163,z-.19)

  box(rubber,.253,.081,.029,0,ey+.086,z+.01,.014)
  const mirror=new T.Mesh(face(.235,.065).translate(0,ey+.086,z-.006),
    new T.MeshStandardMaterial({name:'Mirror',metalness:1,roughness:.08}))
  mirror.name='Interior_Mirror'
  mirrorUV(mirror,false)
  model.add(mirror)

  // Leather rim, thumb rests, brushed spokes and inset horn badge.
  const wheel=(g,color)=>put(g,color,true)
  wheel(new T.TorusGeometry(.175,.019,14,88),leather)
  wheel(new T.TorusGeometry(.175,.0196,16,8,.1).rotateZ(quarterTurn-.05),red)
  for(const side of [-1,1]){
    wheel(new T.SphereGeometry(1,24,18).scale(.025,.055,.021).translate(side*.164,.026,0),rubber)
  }
  for(const angle of [-.1,Math.PI+.1,-quarterTurn]){
    wheel(padded(.147,.052,.046,.02).translate(.102,0,0).rotateZ(angle),rubber)
    wheel(padded(.11,.032,.012,.005).translate(.101,0,-.022).rotateZ(angle),metal)
    wheel(padded(.086,.021,.008,.003).translate(.107,0,-.026).rotateZ(angle),trim)
  }
  const horn=padded(.142,.124,.064,.031)
  const p=horn.attributes.position
  for(let i=0;i<p.count;i++)p.setX(i,p.getX(i)*(.93+2.4*p.getY(i)))
  wheel(horn.translate(0,-.011,-.01),rubber)
  wheel(ring(.03,.002).scale(1,.63,1).translate(0,0,-.043),metal)
  const badge=new T.CircleGeometry(.029,40).scale(1,.63,1).rotateY(Math.PI)
  wheel(decal(badge,384,320,376,192).translate(0,0,-.044),legends)

  // Bake the small trim pieces together for a single draw per finish.
  for(const [name,{geometry,material}] of parts){
    const mesh=new T.Mesh(mergeGeometries(geometry),material)
    mesh.name=name
    model.add(mesh)
  }
}

// Two live pedal gauges share an atlas. Both remain on the dash when the
// steering column turns. The same controls work with replay telemetry.
export function pedalGauges(model){
  const canvas=document.createElement('canvas')
  canvas.width=256
  canvas.height=128
  const ctx=canvas.getContext('2d'),map=new T.CanvasTexture(canvas)
  map.colorSpace=T.SRGBColorSpace
  map.generateMipmaps=false
  map.minFilter=T.LinearFilter
  const [x,y,z,tilt]=model.userData.dial
  const discs=[0,1].map(i=>{
    const g=new T.CircleGeometry(.042,36).rotateY(Math.PI).rotateX(tilt).translate(x+(i?-.118:.118),y,z)
    const uv=g.attributes.uv
    for(let k=0;k<uv.count;k++)uv.setX(k,(uv.getX(k)+i)/2)
    return g
  })
  const mesh=new T.Mesh(mergeGeometries(discs),new T.MeshBasicMaterial({map,toneMapped:false}))
  mesh.name='Interior_Pedals'
  model.add(mesh)
  ctx.textAlign='center'
  ctx.font='bold 22px Arial'
  return car=>{
    ctx.fillStyle='#11141b'
    ctx.fillRect(0,0,256,128)
    for(const [cx,label,value,color] of [[64,'BRK',car.brake,'#ff493a'],[192,'GAS',car.throttle,'#5de4a3']]){
      ctx.lineWidth=9
      for(let i=0;i<12;i++){
        const a=2.47+.38*i
        ctx.strokeStyle=i<Math.round((value??0)*12)?color:'#464d5c'
        ctx.beginPath()
        ctx.arc(cx,64,51,a,a+.31)
        ctx.stroke()
      }
      ctx.fillStyle='#eef4fa'
      ctx.fillText(label,cx,76)
    }
    map.needsUpdate=true
  }
}

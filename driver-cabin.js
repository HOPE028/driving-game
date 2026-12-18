// Original left-hand-drive interior for exterior-only source models.
// Bake the small trim pieces together for a single draw per finish.
import * as T from 'three'
import {mergeGeometries} from './vendor/utils/BufferGeometryUtils.js'
import {mirrorUV} from './optics.js'

export function driverCabin(model,spec){
  const truck=spec.id==='raptor'
  const [ex,ey,ez]=spec.eye,x=-ex
  const y=ey-.36,z=-ez+.53
  model.userData.steering=[x,y+.078,z-.05,.29]
  model.userData.dial=[x,y+.099,z+.197,.16,.124]
  const parts=new Map()
  const rubber=0x17191e,trim=0x2d3039,metal=0x858b94,accent=truck?0xc05224:0x203a7c
  function put(g,color,steer=false){
    const key=(steer?'Steer_':'Interior_')+color
    if(!parts.has(key))parts.set(key,{color,geometry:[]})
    if(steer)g.rotateX(.29).translate(x,y+.078,z-.05)
    parts.get(key).geometry.push(g)
  }
  function box(color,w,h,d,a,b,c,angle=0){
    put(new T.BoxGeometry(w,h,d).rotateX(angle).translate(a,b,c),color)
  }
  const half=spec.width*(truck?.409:.44)
  box(trim,2*half,.325,.36,0,y-.093,z+.425)
  box(rubber,2*half,.066,.38,0,y+.085,z+.417,.06)
  box(trim,2*half,.08,1.92,0,y-.41,z-.45)
  for(const side of [-1,1]){
    box(rubber,.063,.45,1.86,side*half,y-(truck?.31:.15),z-.48)
    box(metal,.041,.015,.92,side*(half-.04),y+(truck?-.14:.015),z-.17)
    box(trim,.42,.56,.15,side*x,y-.07,z-.81,-.16)
    box(accent,.28,.47,.06,side*x,y-.06,z-.747,-.16)
    box(rubber,.24,.185,.135,side*x,y+.266,z-.854)
  }
  // Cluster binnacle, center stack and air vents
  box(rubber,.35,.178,.158,x,y+.095,z+.288,.16)
  for(const dx of [-.118,0,.118]){
    const size=dx?.043:.064
    put(new T.TorusGeometry(size,.005,6,40).rotateX(.16).translate(x+dx,y+.099,z+.197),metal)
  }
  box(metal,.252,.35,.045,0,y-.068,z+.214,.08)
  box(rubber,.223,.12,.025,0,y-.068,z+.182,.08)
  for(const cx of [-.64,-.058,.058,.64]){
    box(rubber,.105,.064,.056,cx,y+.052,z+.212)
    for(let i=-2;i<=2;i++)box(trim,.094,.005,.011,cx,y+.052+i*.011,z+.182)
  }
  for(const cx of [-.074,0,.074]){
    put(new T.CylinderGeometry(.028,.028,.034,24).rotateX(Math.PI/2).translate(cx,y-.18,z+.186),rubber)
  }
  box(rubber,.253,.081,.029,0,ey+.086,z+.01)
  const mirror=new T.Mesh(new T.PlaneGeometry(.235,.065).rotateY(Math.PI).translate(0,ey+.086,z-.006),
    new T.MeshStandardMaterial({name:'Mirror',metalness:1,roughness:.08}))
  mirror.name='Interior_Mirror'
  mirrorUV(mirror,false)
  model.add(mirror)
  put(new T.TorusGeometry(.175,.019,12,64),rubber,true)
  put(new T.TorusGeometry(.175,.020,10,8,.13).rotateZ(Math.PI/2-.065),0xb01a30,true)
  for(const angle of [0,Math.PI,-Math.PI/2]){
    put(new T.BoxGeometry(.135,.039,.032).translate(.10,0,0).rotateZ(angle),trim,true)
    put(new T.BoxGeometry(.095,.014,.009).translate(.106,-.01,-.017).rotateZ(angle),metal,true)
  }
  put(new T.CylinderGeometry(.054,.057,.048,32).rotateX(Math.PI/2).translate(0,0,-.01),rubber,true)
  put(new T.TorusGeometry(.029,.003,6,32).scale(1,.65,1).translate(0,0,-.036),metal,true)
  for(const [name,{color,geometry}] of parts){
    const mesh=new T.Mesh(mergeGeometries(geometry),new T.MeshStandardMaterial({
      color,metalness:color===metal?.55:.06,roughness:color===metal?.34:.71
    }))
    mesh.name=name==='Interior_'+trim?'Interior_Seats':name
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

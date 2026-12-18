// Samantha Smith's Ford Raptor 2017. See CREDITS.md. Triangle offsets
// below refer to the original GLB, before the chassis is scaled to metres.
import * as T from 'three'
import {mirrorUV} from './optics.js'
import {fit,sections} from './raptor-mesh.js'

// The original centre stack has a separate, untextured 16:9 display.
function display(g){
  const canvas=document.createElement('canvas')
  canvas.width=512
  canvas.height=288
  const ctx=canvas.getContext('2d')
  const shade=ctx.createLinearGradient(0,0,0,288)
  shade.addColorStop(0,'#253c5b')
  shade.addColorStop(.62,'#08121e')
  shade.addColorStop(1,'#14263b')
  ctx.fillStyle=shade
  ctx.fillRect(0,0,512,288)
  ctx.textAlign='center'
  ctx.fillStyle='#e9f5ff'
  ctx.font='italic 900 84px Arial'
  ctx.fillText('RAPTOR',256,164)
  ctx.fillStyle='#ff5227'
  ctx.fillRect(87,181,338,5)
  const map=new T.CanvasTexture(canvas)
  map.colorSpace=T.SRGBColorSpace
  const p=g.attributes.position,uv=new T.BufferAttribute(new Float32Array(p.count*2),2)
  g.computeBoundingBox()
  const {min,max}=g.boundingBox
  for(let i=0;i<p.count;i++){
    uv.setXY(i,(max.x-p.getX(i))/(max.x-min.x),(p.getY(i)-min.y)/(max.y-min.y))
  }
  g.setAttribute('uv',uv)
  return new T.MeshBasicMaterial({map,toneMapped:false,side:T.DoubleSide})
}

function wheelFinish(first){
  // Alignment stripe, paddle shifters, switch legends and centre badge.
  if(first===398||first===456||first===474)return 'Stripe'
  if(first===4758)return 'Badge'
  if(first>=4798)return 'Legends'
  if(first>=4054&&first<4588||first===49)return 'Alloy'
  if(first>=3295)return 'Controls'
  return 'Leather'
}

function dashFinish(first,box){
  // Cluster bezels, outer vents and the four large climate/audio knobs.
  if(first>=1242&&first<1722||first===1832||first===1834)return 'Alloy'
  if(first>=10647&&first<13844&&box.max.z<95)return 'Alloy'
  if(first>=13844||first>=5400&&first<6225)return 'Controls'
  if(first===182||first===277||first===563||first===8164)return 'Graphite'
  return 'Dash'
}

export function raptorCabin(model,parts){
  function finish(color,roughness,metalness=.06){
    return new T.MeshStandardMaterial({color,roughness,metalness,side:T.DoubleSide})
  }
  function add(name,g,m){
    const mesh=new T.Mesh(fit(g),m)
    mesh.name=name
    model.add(mesh)
    return mesh
  }
  const trim={
    Seats:finish(0x32343c,.73),Steps:finish(0x272a30,.72,.32),
    Leather:finish(0x26282f,.58),Controls:finish(0x16191f,.39),
    Dash:finish(0x33363e,.78),Graphite:finish(0x545862,.46,.49),
    Alloy:finish(0xa9b0b9,.31,.73),Stripe:finish(0xfa461a,.51),
    Legends:finish(0xd3dbe3,.44),Badge:finish(0x104083,.25,.38)
  }
  const cabin=sections(parts.interior,(first,box)=>{
    if(box.max.y<0)return 'Steps'
    if(first===6713)return 'Mirror'
    return 'Seats'
  })
  add('Body_Steps',cabin.get('Steps'),trim.Steps)
  add('Body_Wipers',parts.door_hatch_l,trim.Controls)
  add('Interior_Seats',cabin.get('Seats'),trim.Seats)

  // The housing is open towards the driver. Project the rear camera
  // onto the inside of its back panel, leaving the rim dark.
  const mirror=cabin.get('Mirror')
  const rim=mirror.clone()
  rim.setDrawRange(0,260*3)
  mirror.setDrawRange(260*3,60*3)
  add('Interior_Rim',rim,trim.Controls)
  const glass=finish(0xbac7d1,.12,.86)
  glass.name='Mirror'
  mirrorUV(add('Interior_Mirror',mirror,glass),false)

  for(const [role,g] of sections(parts.steeringwheel,wheelFinish))add('Steer_'+role,g,trim[role])
  for(const [role,g] of sections(parts.dashboard,dashFinish))add('Interior_'+role,g,trim[role])
  const screens=sections(parts.emi,first=>first===69?'Screen':'Panel')
  const screen=screens.get('Screen')
  add('Interior_Screen',screen,display(screen))
  add('Interior_Panel',screens.get('Panel'),trim.Controls)
  add('Interior_Dials',parts.dials,trim.Controls)

  // Measured from the rim and the two recessed dials. The live gauge
  // and pedal displays sit just in front of the original dial faces.
  model.userData.steering=[.4583,1.3425,.559,.339]
  model.userData.dial=[.459,1.315,.904,.36,.104]
}

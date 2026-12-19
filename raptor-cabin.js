// Samantha Smith's Ford Raptor 2017. See CREDITS.md. Triangle offsets
// below refer to the original GLB, before the chassis is scaled to metres.
import * as T from 'three'
import {mirrorUV} from './optics.js'
import {fit,sections} from './raptor-mesh.js'
import {screen,switches,wheelPrint} from './raptor-display.js'

function wheelFinish(first){
  // Alignment stripe, paddle shifters, switch legends and centre badge.
  if(first===398||first===456||first===474)return 'Stripe'
  if(first>=4758)return 'Badge'
  if(first>=4054&&first<4588||first===49)return 'Alloy'
  if(first>=3295)return 'Controls'
  return 'Leather'
}

function dashFinish(first,box){
  // Centre tunnel: shifter, satin side plates, tray and cupholder rims.
  if([82,102,122,142,3177,3428,3482].includes(first))return 'Alloy'
  if([24,9,16,2793,2885,4726,4776,5220,5269].includes(first))return 'Graphite'
  if(first===3029||first===4971)return 'Leather'
  if([2316,2322,2360,2829].includes(first))return 'Controls'

  // Raised legends, hazard bank, radio presets, climate keys and knob caps.
  if(first>=9956&&first<=10021||first>=10056&&first<=10076||
    first>=14061&&first<=14141||[2971,11507,11615,11619,13284].includes(first))return 'Switches'
  if(first>=10647&&first<13844&&box.max.z<95){
    if(box.min.x>-5&&box.max.x<5)return 'Switches'
    return 'Alloy'
  }

  // Dial surrounds, vent bezels and satin adjuster tabs.
  if(first>=1242&&first<1722||[288,651,1832,1834,15290,15384,15411,15447].includes(first))return 'Alloy'
  if([182,277,563,8164,10092,16096,16130].includes(first))return 'Graphite'
  if(first>=13844||first>=5400&&first<6225||first===4523||first===4540)return 'Controls'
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
    Alloy:finish(0xa9b0b9,.31,.73),Stripe:finish(0xfa461a,.51)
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

  for(const [role,g] of sections(parts.steeringwheel,wheelFinish))add('Steer_'+role,g,role==='Badge'?wheelPrint(g):trim[role])
  for(const [role,g] of sections(parts.dashboard,dashFinish))add('Interior_'+role,g,role==='Switches'?switches(g):trim[role])
  const screens=sections(parts.emi,first=>first===69?'Screen':'Panel')
  const lcd=screens.get('Screen')
  add('Interior_Screen',lcd,screen(lcd))
  add('Interior_Panel',screens.get('Panel'),trim.Controls)
  add('Interior_Dials',parts.dials,trim.Controls)

  // Measured from the rim and the two recessed dials. The live gauge
  // and pedal displays sit just in front of the original dial faces.
  model.userData.steering=[.4583,1.3425,.559,.339]
  model.userData.dial=[.459,1.315,.904,.36,.104]
}

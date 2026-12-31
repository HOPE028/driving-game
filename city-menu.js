import {chooseVehicles} from './gotham-local.js'
import {city,oldTown} from './city-layout.js'
import {countyLand,countyRoads} from './gotham-atlas.js'
import {baseMap,highways} from './gotham-chart.js'
import {districtsFor,districtFor,layoutForDistrict,trafficChoices,cityForMap,boundsFor,scenicPath,streetPath} from './city-starts.js'

const el=id=>document.getElementById(id)

// Native radios keep keyboard, touch and assistive navigation in sync.
function choices(parent,name,options){
  const box=document.createElement('div')
  const radios=options.map(([value,title])=>{
    const label=document.createElement('label'),text=document.createElement('span')
    const input=document.createElement('input')
    input.type='radio'
    input.name='city-'+name
    input.value=value
    text.textContent=title
    label.append(input,text)
    box.append(label)
    return {input,value}
  })
  parent.append(box)
  return {
    focus(){radios.find(r=>r.input.checked).input.focus()},
    cycle(step){
      const i=radios.findIndex(r=>r.input.checked)
      radios[(i+step+radios.length)%radios.length].input.checked=true
    },
    get value(){return radios.find(r=>r.input.checked).value},
    set value(v){for(const r of radios)r.input.checked=v===r.value}
  }
}

// Downtown has five starts inside a few blocks. Space the buttons in
// map units, keeping the actual spawn at the other end of each leader.
export function districtPins(starts,gap){
  const pins=starts.map(({spawn:{x,z}})=>({x,z}))
  for(let pass=0;pass<24;pass++){
    let moved=false
    for(const [i,p] of pins.entries())for(let j=0;j<i;j++){
      const q=pins[j],x=p.x-q.x,z=p.z-q.z,d=Math.hypot(x,z)
      if(d>=gap)continue
      const shift=(gap*1.01-d)/2
      const dx=d?shift*x/d:shift,dz=d?shift*z/d:0
      p.x+=dx;p.z+=dz;q.x-=dx;q.z-=dz
      moved=true
    }
    if(!moved)break
  }
  return pins
}

export function setupCityMenu(confirm){
  const origin=el('cityOrigin'),atlas=el('cityAtlas'),active=el('atlasActive')
  const time=choices(el('cityTime'),'time',[[false,'Day'],[true,'Night']])
  const weather=choices(el('cityWeather'),'weather',[[false,'Clear'],[true,'Rain']])
  function updateSky(){
    el('cityWeather').querySelector('span').textContent=time.value?'Clear':'Sunny'
  }
  el('cityTime').onchange=updateSky
  chooseVehicles(el('chooseVehicles'),el('clearVehicles'),el('localVehicles'))
  const traffic=choices(el('cityDensity'),'traffic',trafficChoices)
  const action=choices(el('cityStreetAction'),'action',[['off','Off'],['chases','Chases'],['full','Full'],['chaos','Chaos']])
  function updateAction(){
    const empty=traffic.value==='empty'
    const detail=action.value==='off'?'No pursuits or cries':
      empty?action.value==='chases'?'No pursuits with traffic off':'Street crime, no pursuits':
      action.value==='chaos'?'Frequent crime and explosions':
      action.value==='full'?'Chases, gunfire and street crime':'Pursuits and sirens only'
    el('cityActionHelp').textContent='Night drive · '+detail
  }
  el('cityDensity').onchange=el('cityStreetAction').onchange=updateAction
  const graphics=choices(el('cityVisuals'),'visuals',[['performance','Performance'],['max','Max Max Max'],['ultra','Max Max Max +']])
  const switcher=el('cityChoice')
  const buttons=[...switcher.querySelectorAll('button')]
  const chart=atlas.querySelector('svg')
  const help=el('cityVisualsHelp'),dayHelp=help.textContent
  let markers=[],list,layout,hikariTime
  function draw(id){
    if(layout===layoutForDistrict(id))return
    layout=layoutForDistrict(id)
    list=districtsFor(id)
    origin.replaceChildren()
    for(const pin of markers)pin.remove()
    for(const choice of buttons)choice.setAttribute('aria-pressed',choice.dataset.city===layout.id)
    atlas.dataset.city=layout.id
    atlas.toggleAttribute('data-county',!!layout.county)
    if(layout.county)countyLand(el('gothamLand'))
    else if(layout.bay)baseMap(el('gothamLand'),layout)
    chart.setAttribute('viewBox',boundsFor(layout).join(' '))
    el('atlasGrid').setAttribute('d',streetPath(layout))
    el('atlasRoads').setAttribute('d',layout.bay?'':scenicPath(layout.routes))
    if(layout.county)countyRoads(el('atlasHighways'),layout)
    else highways(el('atlasHighways'),layout)
    const [left,top,width,height]=boundsFor(layout)
    let group
    list.forEach((district,i)=>{
      if(layout.bay&&(!group||group.county!==!!district.layout.county)){
        group=document.createElement('optgroup')
        group.county=!!district.layout.county
        group.label=group.county?'Gotham City · County map':'Midtown · Original map'
        origin.append(group)
      }
      const number=String(i+1).padStart(2,'0')
      const bucket=group??origin
      bucket.append(new Option(number+'   '+district.name,district.id))
    })
    const starts=list.filter(d=>layoutForDistrict(d.id)===layout)
    const pins=layout.county?districtPins(starts,width*.082):null
    const leaders=el('atlasLeaders')
    leaders.replaceChildren()
    markers=starts.map(({id,name,spawn},i)=>{
      const number=String(list.findIndex(d=>d.id===id)+1).padStart(2,'0')
      const pin=document.createElement('button'),caption=document.createElement('span')
      pin.type='button'
      pin.title=name
      pin.setAttribute('aria-label',name)
      pin.dataset.district=id
      pin.textContent=number
      caption.textContent=name
      pin.append(caption)
      const p=pins?.[i]??spawn
      pin.style.left=100*(p.x-left)/width+'%'
      pin.style.top=100*(p.z-top)/height+'%'
      if(pins){
        const line=document.createElementNS(chart.namespaceURI,'path')
        line.setAttribute('d','M'+p.x+' '+p.z+'L'+spawn.x+' '+spawn.z)
        leaders.append(line)
        pin.onpointerenter=pin.onfocus=()=>{atlas.dataset.preview=name}
        pin.onpointerleave=pin.onblur=()=>{delete atlas.dataset.preview}
      }
      pin.onclick=()=>select(id)
      atlas.append(pin)
      return pin
    })
  }
  function select(id){
    const district=districtFor(id)
    draw(district.id)
    const locked=!!layout.night
    if(locked&&!el('cityTime').disabled)hikariTime=time.value
    if(locked!==el('cityTime').disabled)time.value=locked?true:hikariTime
    updateSky()
    el('cityTime').disabled=locked
    el('cityTime').hidden=locked
    el('cityStreetAction').hidden=el('cityActionHelp').hidden=!locked
    el('cityLocalFleet').hidden=!locked||!globalThis.crypto?.subtle
    rows[2]=locked?action:time
    updateAction()
    help.textContent=layout.county
      ?'Max Max Max + unlocks Gotham 4K in Driving settings → Display. Zoom the map for exits, piers and freight gates. Stay in the shallows. Deep water ends your drive.'
      :locked?'Max Max Max + reflects traffic on wet roads. Orange shorelines mark open water. Entering it ends the drive.':dayHelp
    origin.value=district.id
    atlas.dataset.selection=district.name
    delete atlas.dataset.preview
    for(const [i,pin] of markers.entries()){
      const on=pin.dataset.district===district.id
      pin.setAttribute('aria-pressed',on)
      if(layout.county)el('atlasLeaders').children[i].classList.toggle('chosen',on)
    }
    el('cityDescription').textContent=district.description
    let lines=layout.county?[]:layout.routes
    if(layout.county)lines=[district.road.line]
    else if(id==='oldtown')lines=oldTown.lines
    else if(layout===city)lines=city.routes.filter(route=>route.name===district.name)
    else if(id==='broadway')lines=[layout.broadway]
    else if(id==='river')lines=[layout.nodes.filter(n=>n.name==='River Drive')]
    else if(id==='cross')lines=[layout.bay.artery.line.filter(p=>p.s<=layout.bay.artery.crossLength)]
    else if(id==='eastend')lines=[layout.river.north.grid.map(row=>row[0])]
    else if(id==='gotham')lines=[layout.nodes.filter(n=>n.i===layout.highway.a.i)]
    else if(id==='civic'||id==='park-south'){
      const row=id==='civic'?layout.highway.b.j:layout.highway.a.j
      lines=[layout.nodes.filter(n=>n.j===row)]
    }
    else if(id==='east-tunnel')lines=[layout.highway.line.filter(p=>p.s>4050)]
    else if(id==='narrows')lines=[layout.highway.line.filter(p=>p.s<2870)]
    else if(id==='aparo')lines=[layout.bay.artery.line.filter(p=>p.s>=layout.bay.artery.crossLength&&p.s<layout.bay.artery.crossLength+2185)]
    else if(id==='dixon')lines=[layout.bay.artery.line.filter(p=>p.s>layout.bay.artery.crossLength+1860&&p.s<layout.bay.artery.crossLength+3650)]
    else lines=layout.routes.filter(route=>route.name===district.name)
    active.setAttribute('d',district.id==='central'?'M0 -697V628':scenicPath(lines))
  }
  function switchCity(button){
    if(button.dataset.city!==layout.id||layout.bay&&!layout.county)select(button.dataset.city==='city'?'central':'trigate')
  }
  buttons.forEach(button=>button.onclick=()=>switchCity(button))
  origin.onchange=()=>select(origin.value)
  el('cityStart').onclick=()=>confirm({
    district:origin.value,traffic:traffic.value,rain:weather.value,
    night:layout.night?hikariTime:time.value,ultra:graphics.value==='ultra'
  },graphics.value==='performance'?'performance':'max',action.value)
  let row,direction
  const rows=[{focus:()=>origin.focus(),cycle(step){
    select(list[(origin.selectedIndex+step+list.length)%list.length].id)
  }},{focus:()=>switcher.querySelector('[aria-pressed=true]').focus(),cycle(){
    switchCity(switcher.querySelector('[aria-pressed=false]'))
  }},time,weather,traffic,graphics]
  function poll(buttons){
    const key=buttons.findIndex((button,i)=>i>=12&&i<=15&&button.pressed)
    if(direction===key)return
    direction=key
    if(key<0)return
    if(key<14)row=(row+(key===12?-1:1)+rows.length)%rows.length
    else rows[row].cycle(key===14?-1:1)
    if(rows[row]===time)updateSky()
    if(rows[row]===action||rows[row]===traffic)updateAction()
    rows[row].focus()
  }
  function show(prefs,spec,paused,id){
    row=0
    direction=-1
    const setup=cityForMap(prefs,id)
    el('cityTime').disabled=false
    time.value=setup.night
    weather.value=setup.rain
    traffic.value=setup.traffic
    action.value=['off','chases','chaos'].includes(prefs.gothamAction)?prefs.gothamAction:'full'
    select(setup.district)
    graphics.value=setup.ultra?'ultra':prefs.mapDetail
    el('cityCar').textContent=spec.displayName
    el('cityStart').querySelector('span').textContent=paused?'Start new drive':'Select map'
  }
  return {show,poll}
}

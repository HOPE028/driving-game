import {city} from './city-layout.js'
import {districts,districtFor,trafficChoices,citySetup,chartBox,scenicPath,streetPath} from './city-starts.js'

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

export function setupCityMenu(start){
  const origin=el('cityOrigin'),atlas=el('cityAtlas'),active=el('atlasActive')
  const time=choices(el('cityTime'),'time',[[false,'Day'],[true,'Night']])
  const weather=choices(el('cityWeather'),'weather',[[false,'Clear'],[true,'Rain']])
  const traffic=choices(el('cityDensity'),'traffic',trafficChoices)
  const graphics=choices(el('cityVisuals'),'visuals',[[false,'Use garage'],[true,'Max Max Max +']])
  el('atlasGrid').setAttribute('d',streetPath())
  el('atlasRoads').setAttribute('d',scenicPath())
  const [left,top,width,height]=chartBox
  const markers=districts.map(({id,name,spawn},i)=>{
    const number=String(i+1).padStart(2,'0')
    origin.add(new Option(number+'   '+name,id))
    const pin=document.createElement('button'),caption=document.createElement('span')
    pin.type='button'
    pin.title=name
    pin.setAttribute('aria-label',name)
    pin.dataset.district=id
    pin.textContent=number
    caption.textContent=name
    pin.append(caption)
    pin.style.left=100*(spawn.x-left)/width+'%'
    pin.style.top=100*(spawn.z-top)/height+'%'
    pin.onclick=()=>select(id)
    atlas.append(pin)
    return pin
  })
  function select(id){
    const district=districtFor(id)
    origin.value=district.id
    for(const pin of markers)pin.setAttribute('aria-pressed',pin.dataset.district===district.id)
    el('cityDescription').textContent=district.description
    active.setAttribute('d',district.id==='central'?'M0 -697V628':
      scenicPath(city.routes.filter(route=>route.name===district.name)))
  }
  origin.onchange=()=>select(origin.value)
  el('cityStart').onclick=()=>start({district:origin.value,traffic:traffic.value,rain:weather.value,night:time.value,ultra:graphics.value})
  let row,direction
  const rows=[{focus:()=>origin.focus(),cycle(step){
    select(districts[(origin.selectedIndex+step+districts.length)%districts.length].id)
  }},time,weather,traffic,graphics]
  function poll(buttons){
    const key=buttons.findIndex((button,i)=>i>=12&&i<=15&&button.pressed)
    if(direction===key)return
    direction=key
    if(key<0)return
    if(key<14)row=(row+(key===12?-1:1)+rows.length)%rows.length
    else rows[row].cycle(key===14?-1:1)
    rows[row].focus()
  }
  function show(prefs,spec,paused){
    row=0
    direction=-1
    const setup=citySetup(prefs.cityDrive,prefs)
    select(setup.district)
    time.value=setup.night
    weather.value=setup.rain
    traffic.value=setup.traffic
    graphics.value=setup.ultra
    el('cityCar').textContent=spec.displayName
    el('cityStart').querySelector('span').textContent=paused?'Start new drive':'Start drive'
  }
  return {show,poll}
}

// The garage and the phone send only a named choice. The game owns the
// actual switches, and infers the highlight from their current values.
export const presets={
  graphicsPreset:{
    low:{label:'Low',settings:{graphics:'performance',mapDetail:'performance',rivalDetail:'performance',automaticPerformance:true,motionBlur:'off'}},
    balanced:{label:'Balanced',settings:{graphics:'adaptive',mapDetail:'performance',rivalDetail:'balanced',automaticPerformance:true,motionBlur:'natural'}},
    high:{label:'High',settings:{graphics:'max',mapDetail:'max',rivalDetail:'quality',automaticPerformance:true,motionBlur:'natural'}},
    max:{label:'Max',settings:{graphics:'max',mapDetail:'max',rivalDetail:'quality',automaticPerformance:false,motionBlur:'natural'}}
  },
  assistPreset:{
    beginner:{label:'Beginner',settings:{transmission:'auto',abs:true,tc:true,steeringAssist:true,drivingLine:true,ghost:true,showPace:true,practiceHints:true}},
    normal:{label:'Normal',settings:{transmission:'auto',abs:true,tc:true,steeringAssist:true,drivingLine:false,ghost:true,showPace:true,practiceHints:true}},
    sport:{label:'Sport',settings:{transmission:'auto',abs:true,tc:false,steeringAssist:false,drivingLine:false,ghost:false,showPace:true,practiceHints:false}},
    expert:{label:'Expert',settings:{transmission:'manual',abs:false,tc:false,steeringAssist:false,drivingLine:false,ghost:false,showPace:false,practiceHints:false}}
  }
}

export const guidanceKeys=['drivingLine','ghost','showPace','practiceHints']

export function presetChoices(group){
  return Object.fromEntries(Object.entries(presets[group]).map(([id,p])=>[id,p.label]))
}

// Map changes rebuild the circuit. Only an idle garage can do that.
// A phone has no shifter. City trips have no timed line or lap reference.
export function presetValues(group,id,{garage=false,phone=false,touring=false,practice=false}={}){
  if(typeof group!=='string'||typeof id!=='string'||!Object.hasOwn(presets,group)||!Object.hasOwn(presets[group],id))return null
  const values={...presets[group][id].settings}
  if(group==='graphicsPreset'){
    if(!garage)delete values.mapDetail
  }else{
    if(phone)delete values.transmission
    if(touring){
      for(const key of guidanceKeys)delete values[key]
    }else if(practice){
      values.practiceLine=values.drivingLine
      delete values.drivingLine
    }
  }
  return values
}

export function currentPreset(group,settings,context){
  for(const id of Object.keys(presets[group])){
    const patch=presetValues(group,id,context)
    if(Object.keys(patch).every(key=>patch[key]===settings[key]))return id
  }
  return 'custom'
}

function graphicsInfo(id,settings,{garage,sceneryPending}){
  const mode={performance:'Performance',adaptive:'Standard',max:'Max'}[settings.graphics]
  const quality={
    low:'Lower rival detail, motion blur off.',
    balanced:'Standard graphics and balanced rival detail.',
    high:'Maximum graphics and rival detail.',
    max:'Maximum graphics and rival detail.',
    custom:mode+' graphics, '+(settings.motionBlur==='off'?'no motion blur':settings.motionBlur+' motion blur')+'.'
  }[id]
  const pace=settings.automaticPerformance?'Targets 60 FPS.':'Fixed resolution.'
  const map=sceneryPending?' Scenery loads when you close settings.':
    garage?'':' Map detail stays fixed.'
  return quality+' '+pace+map
}

function assistInfo(id,settings,{touring,phone,practice}){
  const gears=phone?'The phone shifts automatically.':settings.transmission==='manual'?
    'Manual gears · '+settings.shiftUp+' up / '+settings.shiftDown+' down.':'Automatic gears.'
  if(id==='custom'){
    const active=[]
    if(settings.abs)active.push('ABS')
    if(settings.tc)active.push('traction control')
    if(settings.steeringAssist)active.push('countersteering')
    if(!touring){
      if(practice?settings.practiceLine:settings.drivingLine)active.push('driving line')
      if(settings.ghost)active.push('ghost')
      if(settings.showPace)active.push('live gap')
      if(settings.practiceHints)active.push('braking cues')
    }
    return gears+' '+(active.length?'Enabled · '+active.join(', ')+'.':'All aids off.')
  }
  return {
    beginner:touring?'Automatic gears, ABS, traction control and countersteering.':
      'Automatic gears and all aids, including the driving line.',
    normal:'Automatic gears, ABS, traction control and countersteering. Line off.',
    sport:'Automatic gears and ABS. You control wheelspin and catch slides.',
    expert:'All driving aids off. '+gears
  }[id]
}

export function presetInfo(group,id,settings,context){
  return (group==='graphicsPreset'?graphicsInfo:assistInfo)(id,settings,context)
}

// A tap is still a native click. Once the pointer crosses a segment boundary,
// preview the destination and apply it only on release. Hit testing also works
// with a rotated phone and lets a vertical scroll cancel the gesture.
export function enablePresetDrag(bar){
  let pointer,origin,preview
  const hit=e=>document.elementFromPoint(e.clientX,e.clientY)?.closest('label,button')
  function clear(){
    preview?.classList.remove('preview')
    bar.style.removeProperty('--preview')
    pointer=origin=preview=null
  }
  bar.onpointerdown=e=>{
    if(!e.isPrimary||e.button!==0)return
    clear()
    pointer=e.pointerId
    origin=hit(e)
  }
  bar.onpointerleave=e=>{if(pointer===e.pointerId&&!preview)clear()}
  bar.onpointermove=e=>{
    if(pointer!==e.pointerId||!e.buttons)return
    const item=hit(e)
    if(item?.parentElement!==bar||item===preview||(!preview&&item===origin))return
    if(!preview)bar.setPointerCapture(pointer)
    preview?.classList.remove('preview')
    preview=item
    item.classList.add('preview')
    bar.style.setProperty('--preview',[...bar.children].filter(option=>!option.hidden).indexOf(item))
  }
  bar.onpointerup=e=>{
    if(pointer!==e.pointerId)return
    const target=preview&&hit(e)
    clear()
    if(target?.parentElement!==bar)return
    const input=target.querySelector('input')??target
    input.focus({preventScroll:true})
    input.click()
  }
  bar.onpointercancel=e=>{if(pointer===e.pointerId)clear()}
  bar.onlostpointercapture=e=>{if(e.target===bar&&pointer===e.pointerId)clear()}
}

// Use native radio groups for focus, arrow keys and touch. Manual
// combinations can leave every radio clear without losing any values.
export function setupPresetBars(change){
  const el=id=>document.getElementById(id)
  el('editGraphics').onclick=()=>el('displayTab').click()
  el('editAssists').onclick=()=>el('assistsTab').click()
  for(const group of Object.keys(presets)){
    const bar=el(group)
    enablePresetDrag(bar)
    for(const [id,title] of Object.entries(presetChoices(group))){
      const item=document.createElement('label'),radio=document.createElement('input')
      const caption=document.createElement('span')
      radio.type='radio'
      radio.name=group
      radio.value=id
      radio.onchange=()=>change(group,id)
      caption.textContent=title
      item.append(radio,caption)
      bar.append(item)
    }
    bar.onkeydown=event=>{
      if(!['Home','End','Enter'].includes(event.key))return
      event.preventDefault()
      const inputs=bar.querySelectorAll('label:not([hidden]) input')
      const target=event.key==='Enter'?event.target:inputs[event.key==='Home'?0:inputs.length-1]
      target.focus()
      target.click()
    }
  }
  return (settings,context)=>{
    for(const group of Object.keys(presets)){
      const bar=el(group),id=currentPreset(group,settings,context)
      bar.closest('.presetSection').querySelector('.customPreset').hidden=id!=='custom'
      let count=0
      for(const item of bar.children){
        const radio=item.firstElementChild
        // In a city Beginner and Normal have the same available assists.
        item.hidden=radio.disabled=!!context.touring&&radio.value==='normal'
        radio.checked=radio.value===id
        if(radio.checked)bar.style.setProperty('--selected',count)
        if(!item.hidden)count++
      }
      bar.style.setProperty('--count',count)
      const info=el(group+'Info')
      const text=presetInfo(group,id,settings,context)
      if(info.textContent!==text)info.textContent=text
    }
  }
}

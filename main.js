import * as T from 'three'
import {CARS,garageCars} from './cars.js'
import {studioExposure} from './reflections.js'
import {setupCarMenu} from './car-menu.js'
import {garageStats} from './garage-stats.js'
import {MotorAudio} from './audio.js'
import {Hardware} from './controls.js'
import {CameraControls} from './camera-controls.js'
import {normalizeRivalDetail} from './rival-detail.js'
import {PhoneWheel,phoneResponse} from './phone-wheel.js'
import {WheelCard} from './wheel-card.js'
import {PhoneMenu} from './phone-menu.js'
import {packCar} from './wheel-protocol.js'
import {drivingSettings,isVolume} from './wheel-options.js'
import {lockRange} from './wheel-tilt.js'
import {FramePacing,EnergySaverTip,PauseRate,pauseReport,automaticSize,gpuMeter,levels} from './pacing.js'
import {maxResolution,setMapDetail,gotham4KSize} from './graphics.js'
import {presets,presetValues,guidanceKeys,setupPresetBars} from './settings-presets.js'
import {loadVehicle,finishes,contactShadow} from './vehicle-view.js'
import {downloadVehicle,downloadModel} from './model-loading.js'
import {downloadSilviaCabin} from './silvia-loading.js'
import {showroom} from './showroom.js'
import {prepareCrowdAudio} from './monaco-audio.js'
import {createWorld,Driving} from './driving.js'
import {RaceIntro,introSeconds} from './race-intro.js'
import {RaceFinish} from './race-finish.js'
import {crashHud} from './crash-hud.js'
import {canResetCar,recoveryReason} from './crash-recovery.js'
import {showTracks,displayTrack,displayGarageMap,showMapTitle,focusTrack,previewTrack} from './track-menu.js'
import {setupCityMenu} from './city-menu.js'
import {citySetup,cityForMap,citySettings,districtFor,layoutForDistrict} from './city-starts.js'
import {trackInfo,mapInfo,driftCourse,tourCourse,formatLength} from './tracks.js'
import {Race} from './race.js'
import {defaultLaps,validLaps,lapTime,bestRecording} from './session.js'
import {replayControls} from './replay-controls.js'
import {AIRace} from './ai-race.js'
import {paceHud,showRunTimes} from './pace-hud.js'
import {DrivingLine} from './driving-line.js'
import {carplay} from './carplay.js'
import {CarplayPanel} from './carplay-panel.js'
import {Stereo} from './stereo.js'
import {driverRecords} from './records-ui.js'
import {garageSetup} from './lap-conditions.js'

const el=id=>document.getElementById(id),all=sel=>document.querySelectorAll(sel)
// Reuse text nodes in the live gauges instead of replacing the children
// of each label several dozen times per second.
function label(id,v){
  const e=el(id),text=String(v)
  if(e.textContent===text)return
  if(text&&e.firstChild)e.firstChild.nodeValue=text
  else e.textContent=text
}
const canvas=el('view'),menu=el('menu'),sound=new MotorAudio(new Stereo(carplay))
const mixer=el('soundMixer')
const weatherButton=el('weather'),weatherPicker=el('weatherPicker')
const driftAdvice=el('driftAdvice'),adviceLimit=2
let adviceTimer
const hudPanel=el('hud'),tipKeys=all('#tips kbd')
const introPanel=el('raceIntro')
const reducedMotion=matchMedia('(prefers-reduced-motion: reduce)')
const shiftDefaults={shiftUp:'K',shiftDown:'J'}
const keyDefaults={...shiftDefaults,lookBehind:'V',lookAround:'Z',carplay:'T',lamp:'L',horn:'B'}
const prefs={mapDetail:'max',audio:true,abs:true,tc:true,steeringAssist:true,rain:false,ghost:true,showPace:true,camera:'chase',graphics:'adaptive',transmission:'auto',paint:0,frameRate:false,...keyDefaults}
try{Object.assign(prefs,JSON.parse(localStorage.getItem('apex.prefs.2')))}catch{}
if(!Number.isInteger(prefs.car)||!CARS[prefs.car])prefs.car=CARS.indexOf(garageCars[0])
if(!trackInfo(prefs.track))prefs.track='monaco'
if(!['city','drift'].includes(prefs.soloMap))delete prefs.soloMap
prefs.damageEnabled=prefs.damageEnabled!==false
prefs.crashSimulator=prefs.damageEnabled&&prefs.crashSimulator===true
prefs.aiCrashSimulator=prefs.aiCrashSimulator===true
prefs.drivingLine=prefs.drivingLine===true
prefs.practiceLine=prefs.practiceLine!==false
prefs.practiceHints=prefs.practiceHints!==false
prefs.night=prefs.night===true
prefs.rain=prefs.rain===true
if(prefs.soloMap==='city')prefs.cityDrive=cityForMap(prefs)
if(!['on','off'].includes(prefs.headlights))prefs.headlights='auto'
prefs.phoneFeel=prefs.phoneFeel!==false
prefs.dramaticMode=prefs.dramaticMode!==false
prefs.carplayEnabled=prefs.carplayEnabled!==false
// Keep the selected graphics fixed unless the driver chose automatic
// rendering here or opted into dynamic resolution in an older build.
prefs.automaticPerformance=(prefs.automaticPerformance??prefs.dynamicResolution)===true
delete prefs.dynamicResolution
prefs.diagnostics=prefs.diagnostics===true
prefs.energySaverTips=prefs.energySaverTips!==false
const cameras=Array.from(el('camera').options,option=>option.value)
if(!cameras.includes(prefs.camera))prefs.camera='chase'
if(!['off','natural','strong'].includes(prefs.motionBlur))prefs.motionBlur='natural'
if(prefs.cameraFeel!=='fun')prefs.cameraFeel='simulation'
if(prefs.lookAroundMode!=='toggle')prefs.lookAroundMode='hold'
prefs.rivalDetail=normalizeRivalDetail(prefs.rivalDetail)
// Preserve Display overrides and the pre-Max settings of existing Monaco saves.
if(prefs.beforeMonaco){prefs.beforeMax=prefs.beforeMonaco;delete prefs.beforeMonaco}
if(prefs.mapDetail!=='max')prefs.mapDetail='performance'
else if(!prefs.beforeMax)setMapDetail(prefs,'max')
function save(){try{localStorage.setItem('apex.prefs.2',JSON.stringify(prefs))}catch{}}
let renderer,studio,world,game,view,studioShadow,race,ai,drivingLine,intro,finishShot
let dirty=true,mode='loading',panel='',last=0,showUntil=0,driver
let nextHud=0,nextTelemetry=0,resizePending=false
const pacing=new FramePacing(),pausedRate=new PauseRate()
const energyTip=new EnergySaverTip(navigator,el('energyTip'))
function watchPower(){
  return mode==='drive'&&prefs.energySaverTips&&energyTip.enabled
}
let gpu,gpuMs=0,frameStart=0,work=0,measured=0,lastSample=0
const frameHistory=[]
const held=new Set()
const honk={pointer:null,until:0}
const cruise={pointer:null,key:null}
const cameraControls=new CameraControls(canvas,el('rearButton'),el('lookAroundButton'))
prefs.paints={r35:prefs.paint,laferrari:4,countach:1,aventador:5,gt3rs:1,s13:1,sti:0,raptor:2,f1:4,batmobile:3,...prefs.paints}
const hardware=new Hardware(el('hardware'),(...args)=>{if(!phone.owned)action(...args)})
const viewer=replayControls(exitReplay)
// New tabs, reloading after context loss or a fresh game must
// never inherit a high-memory output mode from a previous visit.
let gotham4K=false
let cityMenu,cityDisplay,drills
const updatePresets=setupPresetBars(choosePreset)
const driveSettings=()=>world.track.tour?citySettings(prefs,cityDisplay):prefs
const crash=crashHud()
let pendingView
function phoneView(view){
  if((mode!=='garage'&&mode!=='loading')||phoneMenu.game.lobby)return
  if(phoneMenu.loadingCar===view.car||phoneMenu.want.car===view.car){pendingView=view;return}
  if(mode!=='garage'||view.car!==game.car.spec.id)return
  if(panel==='tracks'||panel==='cars')closeAll()
  studio.pose(view)
  dirty=true
}
const phone=new PhoneWheel({
  onAction:name=>action(name),
  onPick:pick=>phoneMenu.receive(pick),music:carplay,changed:()=>{
    const connecting=wheelCard.start.open
    wheelCard.refresh()
    if(connecting&&!wheelCard.start.open)openInvitation()
  },
  onView:phoneView,
  onTuning(lock){
    el('phoneAngle').value=lock
    updateSlider(el('phoneAngle'),'°')
  },
  onControl(active){
    clearInputs()
    pendingView=null
    if(!active){
      phoneMenu.cancel()
      el('phoneAngle').value=prefs.phoneAngle
      updateSlider(el('phoneAngle'),'°')
    }
    if(game)game.car.manual=!active&&prefs.transmission==='manual'
    syncTransmission()
    syncPresets()
    if(active&&panel==='phone')back()
    notify(active?'Phone driving · F8 for desktop':'Desktop controls',3)
  }
})
const records=driverRecords(()=>garageSetup(game.trial.track.id,game.car.spec.id,prefs,phone.owned),
  ()=>prefs.drivingLine)
let lookAtCar
// Everything the phone's menu can read and do. It uses the same calls as
// the buttons here, so both screens follow the same rules.
let pauseId=0
const phoneMenu=new PhoneMenu({
  get paused(){
    return mode==='drive'&&menu.open&&phone.owned&&!phone.guide&&!ai?.finish&&!game.trial.water?.ended&&!game.trial.practice?.result
  },
  get pauseId(){return pauseId},
  setting(name,value){
    if(Object.hasOwn(presets,name))return choosePreset(name,value)
    if(game.trial.touring&&guidanceKeys.includes(name))return
    if(name==='damageEnabled'&&(race.active||game.raceCrash))return
    if(name==='crashSimulator'&&game.duel)return
    // The protocol has already checked the setting, value and pause.
    // Use the same controls as a desktop edit, including their side effects.
    if(name==='lock'||name==='dead'||name==='phoneFeel'){
      if(name==='phoneFeel'){
        phone.feel=value
        el(name).checked=value
        el(name).onchange()
      }else{
        if(phone.arrows)return
        phone[name]=value
        phone.onTuning(phone.lock)
      }
      phone.send({type:'tuning',lock:phone.lock,dead:phone.dead,feel:phone.feel})
    }else if(isVolume(name)){
      const slider=el('volumeControls').querySelector('input[name="'+name+'"]')
      slider.value=value
      slider.oninput()
    }else{
      const control=el(name)
      if(control.type==='checkbox')control.checked=value
      else control.value=value
      control.onchange()
    }
  },
  get garage(){return mode==='garage'},
  get loading(){return mode==='loading'},
  get lobby(){return mode==='garage'&&!!race?.net.state&&!race.net.state.setup},
  get choosingRace(){return panel==='ai'&&!!ai?.finish},
  describe(){
    const finished=ai?.finish||race?.active&&(race.finish||race.leaveReason)
    return {
      car:game?.car.spec.id??CARS[prefs.car].id,track:prefs.track,mapDetail:prefs.mapDetail,
      city:cityForMap(prefs),
      rain:prefs.rain,paints:CARS.map(spec=>prefs.paints[spec.id]??0),
      ai:[el('aiDifficulty').querySelector(`[value="${prefs.aiDifficulty}"]`)?prefs.aiDifficulty:'normal',
        validLaps(prefs.aiLaps)?prefs.aiLaps:defaultLaps,prefs.aiContact===true,prefs.aiCrashSimulator],
      raceAgain:this.choosingRace?[el('aiDifficulty').value,
        el('aiLaps').validity.valid?el('aiLaps').valueAsNumber:prefs.aiLaps,
        el('aiContact').value==='on',el('aiCrashSimulator').value==='on']:undefined,
      error:el('loadError').hidden?'':el('loadError').textContent,
      mapError:!el('loadError').hidden&&el('loadError').dataset.source==='map',
      lobby:mode==='garage'?race?.net.state??null:null,
      quick:+!!(race?.active&&race.net.lobby.quick),
      online:+!!(race?.active&&!race.leaveReason),
      settings:this.paused?{...drivingSettings(pauseId,driveSettings(),phone,game),resetCar:resetCarHint()}:undefined,
      repair:mode==='drive'&&!intro&&!finished?recoveryReason(game.trial,game.recovery):'',
      rematchCrash:this.canSetRematch?el('rematchCrashSimulator').value==='on':undefined,
      result:game?.trial.practice?.result?[el('drillOutcome').textContent,1]:game?.trial.water?.ended?[game.trial.water.land?'Drive over · Fatal fall':'Drive over · Gotham Harbor',1]:finished?[el('resultTitle').textContent,+!!(ai||!el('rematch').hidden)]:null
    }
  },
  paint(id,i){
    prefs.paints[id]=i
    if(game?.car.spec.id===id&&mode==='garage')paint(i)
    else save()
  },
  rules(change){
    Object.assign(prefs,change)
    save()
    if(panel==='ai')openPanel('ai')
  },
  editRace(name,value){
    if(name==='startAgain')return el('aiStart').click()
    if(name==='cancelAgain')return back()
    const id={difficulty:'aiDifficulty',laps:'aiLaps',contact:'aiContact',crashSimulator:'aiCrashSimulator'}[name]
    if(!id)return
    el(id).value=typeof value==='boolean'?(value?'on':'off'):value
    if(name==='laps')syncLapButtons()
  },
  look(kind,id){
    if(kind==='car')return lookAtCar(CARS.findIndex(spec=>spec.id===id))
    if(panel!=='tracks')openPanel('tracks')
    focusTrack(document.querySelector(`#trackOptions [data-circuit="${id}"]`))
  },
  async setCar(id){
    closeAll()
    await chooseCar(CARS.findIndex(spec=>spec.id===id))
    if(pendingView?.car===game.car.spec.id&&mode==='garage'){
      studio.pose(pendingView)
      dirty=true
    }
    pendingView=null
  },
  setTrack:selectTrack,
  setRain(on){
    closeAll()
    if(prefs.rain!==on)setConditions(on,prefs.night)
  },
  async go(kind,code,city){
    closeAll()
    if(kind==='city')return startCity(city)
    if(kind==='drift')return startDrift()
    if(kind==='ai'){
      ;[prefs.aiDifficulty,prefs.aiLaps,prefs.aiContact]=this.describe().ai
      save()
      return action('ai')
    }
    if(kind==='solo'){
      delete prefs.soloMap
      save()
      return startCircuit()
    }
    await openLobby()
    if(kind==='quick')return race.net.findMatch()
    race.net.enter(kind==='create',code)
  },
  lobbyAction(name,value){
    const {net}=race
    if(name==='lobbyCar')net.lobby.setCar(...value)
    else if(name==='lobbyTrack')net.lobby.setTrack(...value)
    else if(name==='laps')net.chooseLaps(value)
    else if(name==='contact')net.chooseContact(value)
    else if(name==='crashSimulator')net.chooseCrashSimulator(value)
    else if(name==='race'&&!net.submit.hidden)net.submit.click()
    else if(name==='leave'){net.close();closeAll()}
  },
  resume(){if(mode==='drive'&&menu.open&&!ai?.finish&&!game.trial.water?.ended&&!game.trial.practice?.result){closeAll();syncAudio();audioGesture()}},
  restart(){if(mode==='drive'&&!race.active&&!ai?.finish)restart()},
  repair:resetFromSettings,
  exit(){if(mode==='drive')garage();else if(mode==='replay')exitReplay()},
  get canSetRematch(){
    return !el('rematchCrashRule').hidden&&race?.active&&race.net.lobby.canEditRematch
  },
  rematchCrash(enabled){
    if(!this.canSetRematch)return
    const select=el('rematchCrashSimulator')
    select.value=enabled?'on':'off'
    select.dispatchEvent(new Event('change'))
  },
  again(){
    if(ai?.finish&&!menu.open)openPanel('ai')
    else if(game?.trial.water?.ended||game?.trial.practice?.result)restart()
    else if(race.active&&!el('rematch').hidden)el('rematch').click()
  }
},packet=>phone.send(packet))
const wheelCard=new WheelCard(phone,el('phonePanel'),()=>prefs.phoneAngle)
const carplayPanel=new CarplayPanel(el('carplayPanel'),el('carplayButton'),carplay)
const raycaster=new T.Raycaster(),pointer=new T.Vector2()
let returnTo,timesCondition
function notify(message,seconds=1.6){
  const notice=el('notice')
  notice.replaceChildren()
  showUntil=0
  if(!message)return
  const text=document.createElement('span')
  text.textContent=message
  text.style.setProperty('--duration',seconds+'s')
  notice.append(text)
  showUntil=performance.now()+seconds*1000
}
// Defer canvas changes until the new scene can be drawn in the same
// callback. In particular, a paused settings dialog must keep its backdrop.
function requestSize(){
  resizePending=dirty=true
}
// Display should preview the next drive, even while the smaller garage
// canvas or a paused frame is still on screen.
function fixedSize(full,economy,garage=false,uhd=false){
  const limit=renderer.capabilities.maxTextureSize
  if(uhd)return gotham4KSize(innerWidth,innerHeight,limit)
  const budget=garage?3500000:economy?1440000:2170000
  const ratio=full?maxResolution(innerWidth,innerHeight,devicePixelRatio,limit,game.car.spec.maxRenderPixels).ratio:
    Math.min(devicePixelRatio,1.8,Math.sqrt(budget/(innerWidth*innerHeight)),limit/Math.max(innerWidth,innerHeight))
  return {outputWidth:Math.max(1,Math.round(innerWidth*ratio)),outputHeight:Math.max(1,Math.round(innerHeight*ratio))}
}
function showResolution(settings,garage){
  const detail=garage?prefs.mapDetail:world.track.mapDetail
  const plus=garage&&cityForMap(prefs).ultra
  const graphics=plus?'max':settings.graphics
  const economy=graphics==='performance'
  const full=detail==='max'&&graphics==='max'
  const available=garage?plus&&garageMapId()==='gotham':world.track.county&&world.track.ultra
  const autoOn=settings.automaticPerformance
  const choice=el('gotham4K')
  choice.parentElement.hidden=el('gotham4KHelp').hidden=!available
  choice.disabled=!full||autoOn
  choice.checked=!choice.disabled&&gotham4K
  if(available){
    const {outputWidth:w,outputHeight:h}=gotham4KSize(innerWidth,innerHeight,renderer.capabilities.maxTextureSize)
    label('gotham4KHelp',!full?'Choose Max Max Max graphics to enable 4K in Gotham.':
      autoOn?'Turn off Automatic performance to enable 4K in Gotham.':
      'Render at '+w+' × '+h+' in this window. Uses more GPU memory and may lower FPS. Resets on reload.')
  }
  const fixed=fixedSize(full,economy,false,available&&choice.checked)
  const auto=automaticSize(innerWidth,innerHeight,devicePixelRatio,renderer.capabilities.maxTextureSize,economy,0,false)
  const manual=fixed.outputWidth+' × '+fixed.outputHeight
  const start=auto.width+' × '+auto.height
  const note=plus?'Max Max Max + starts with maximum graphics. ':''
  label('resolutionHelp',note+(settings.automaticPerformance
    ?'Automatic starts at '+start+' and adjusts resolution and effects to target 60 FPS. Turn off for fixed '+manual+'.'
    :'Driving resolution stays at '+manual+'. Turn on to start at '+start+' and adjust resolution and effects to target 60 FPS.'))
}
function resize(){
  resizePending=false
  const active=mode==='drive'||mode==='replay'
  const economy=active&&game.graphics==='performance'
  const full=active&&world.track.mapDetail==='max'&&game.graphics==='max'
  const limit=renderer.capabilities.maxTextureSize
  const auto=active&&prefs.automaticPerformance
  const quality=auto?automaticSize(innerWidth,innerHeight,devicePixelRatio,limit,economy,pacing.level,pacing.boost):null
  const uhd=!!(gotham4K&&full&&!auto&&world.track.county&&world.track.ultra)
  world.scene.userData.gotham4K=uhd
  const {outputWidth:w,outputHeight:h}=quality??fixedSize(full,economy,mode==='garage',uhd)
  if(w!==canvas.width||h!==canvas.height)renderer.setSize(w,h,false)
  if(quality)quality.level=pacing.level
  world.scene.userData.quality=quality
  world.economy=economy||auto&&pacing.level>=3
  if(!active||full&&world.track.streets?.camera)world.scaler.release()
  if(!full)world.track.streets?.camera?.release()
  dirty=true
}
function resetMeter(restart=false){
  energyTip.hide()
  if(restart){
    pacing.reset()
    frameHistory.length=0
    label('fps','')
  }else pacing.pause()
  gpu?.clear()
  lastSample=measured=work=gpuMs=0
}
function setMode(next){
  finishShot=null
  hudPanel.classList.remove('finished')
  phone.nextState=0
  hideDriftAdvice()
  carplayPanel.show(false)
  canvas.style.cursor=''
  mixer.hidePopover?.()
  weatherPicker.hidePopover?.()
  if(next!==mode&&next==='loading')startLoadingTips()
  if(next!=='loading'&&mode==='loading')clearInterval(loadTipTimer)
  if(next!=='garage')studio?.release()
  if(next==='drive'||next==='replay'){
    showMapTitle(world.track.id)
    pendingView=null
    view.releaseLenses(studio.scene)
  }
  mode=next;document.body.dataset.mode=mode
  resetMeter(true)
  lastMotionTime=0
  nextTelemetry=nextHud=0
  requestSize()
  if(next==='loading')resize()
  syncAudio()
}
function syncAudio(){
  // Keep the song going through lobby panels and car / track changes.
  const lobby=mode==='garage'||(mode==='loading'&&sound.scene==='garage')
  const driving=mode==='drive'&&!menu.open&&!ai?.finish&&!(race?.active&&(race.finish||race.leaveReason))
  sound.setEnabled(prefs.audio&&!document.hidden&&(lobby||driving),lobby?'garage':'drive')
  carplay.setMuted(!prefs.audio)
  if(sound.enabled&&!sound.ctx)sound.unlock()
  for(const b of all('[data-sound]')){
    b.querySelector('use').setAttribute('href',prefs.audio?'#sound':'#mute')
    b.title=prefs.audio?'Mute':'Unmute'
  }
  label('muteLabel',prefs.audio?'Mute':'Unmute')
}
function audioGesture(){if(sound.enabled&&sound.ctx?.state!=='running')sound.unlock()}
function updateSlider(slider,unit='%'){
  const percent=slider.value+unit
  if(slider.nextElementSibling.textContent===percent)return
  slider.nextElementSibling.textContent=percent
  slider.setAttribute('aria-valuetext',percent)
  const min=Number(slider.min)
  slider.style.setProperty('--level',100*(slider.valueAsNumber-min)/((slider.max||100)-min)+'%')
}
function setupMixer(){
  // Share one set of controls between Driving settings and the live mixer.
  const controls=el('volumeControls'),sliders=controls.querySelectorAll('input')
  mixer.onbeforetoggle=e=>{
    const parent=e.newState==='open'?mixer:el('settingsAudio')
    parent.append(controls)
  }
  // Let arrow keys adjust a focused slider without steering the car.
  mixer.onkeydown=e=>{if(!e.code.startsWith('Key'))e.stopPropagation()}
  function readLevels(){
    const levels={}
    for(const slider of sliders){
      levels[slider.name]=slider.valueAsNumber
      updateSlider(slider)
    }
    prefs.volumes=levels
    sound.setVolumes(levels)
    save()
  }
  for(const slider of sliders){
    const level=prefs.volumes?.[slider.name]
    if(Number.isFinite(level))slider.value=level
    slider.oninput=readLevels
  }
  el('resetVolumes').onclick=()=>{
    for(const slider of sliders)slider.value=slider.defaultValue
    readLevels()
  }
  readLevels()
}
function syncDamageSettings(){
  const lobby=race?.net.visible,round=mode==='drive'&&game.duel
  const forced=!!(lobby||race?.active||round&&game.raceCrash)
  el('damageEnabled').disabled=forced
  el('damageEnabled').checked=forced||prefs.damageEnabled
  el('crashSimulator').disabled=!!(round||lobby)
  el('crashSimulator').checked=round?game.raceCrash:lobby?!!race.net.state?.crashSimulator:prefs.crashSimulator
  label('crashHelp',race?.active&&race.net.lobby.quick?'Crash simulator is off in quick matches.':
    lobby||race?.active?'The host chooses this rule in the lobby or before a rematch.':
    round?'Choose this rule in AI race setup or before racing again.':
    'Impacts damage individual parts. Red means critical damage. Press R to repair nearby.')
}
function setConditions(rain,night){
  prefs.rain=rain
  prefs.night=night
  applySettings()
  view.cockpit(false)
}
function syncConditions(container,{rain,night},locked=false){
  const dry=container.querySelector('[data-sky=clear]')
  dry.querySelector('span').textContent=night?'Clear':'Sunny'
  dry.querySelector('use').setAttribute('href',night?'#moon':'#sun')
  for(const button of container.querySelectorAll('button')){
    const {sky,time}=button.dataset
    button.disabled=locked&&!!time
    button.setAttribute('aria-pressed',sky?sky===(rain?'rain':'clear'):time===(night?'night':'day'))
  }
}
function syncWeather(){
  const locked=garageMapId()==='gotham'
  const night=locked||prefs.night
  weatherButton.classList.toggle('wet',prefs.rain)
  weatherButton.querySelector('use').setAttribute('href',prefs.rain?'#rain':night?'#moon':'#sun')
  weatherButton.querySelector('span').textContent=conditionsLabel(night)
  syncConditions(weatherPicker,{rain:prefs.rain,night},locked)
}
function conditionsLabel(night=prefs.night){
  return (prefs.rain?'Rain':night?'Clear':'Sunny')+' / '+(night?'Night':'Day')
}
function presetContext(){
  const garage=mode==='garage'&&!race.net.visible
  return {garage,phone:phone.owned,touring:mode==='drive'&&game.trial.touring,
    practice:mode==='drive'&&!!game.trial.practice,
    sceneryPending:garage&&!prefs.soloMap&&world.track.mapDetail!==prefs.mapDetail}
}
function syncTransmission(){
  const transmission=phone.owned?'auto':prefs.transmission
  el('transmission').value=transmission
  el('transmission').disabled=phone.owned
  el('transmissionHelp').hidden=!phone.owned
  return transmission
}
function syncPresets(){
  if(panel==='settings'&&!el('settingsPresets').hidden)updatePresets(driveSettings(),presetContext())
}
function choosePreset(group,id){
  const context=presetContext()
  const values=presetValues(group,id,context)
  if(!values)return
  if(values.mapDetail){
    // Preserve the garage shortcut's restore point before applying overrides.
    setMapDetail(prefs,values.mapDetail)
    if(prefs.soloMap==='city'&&values.mapDetail!=='max')prefs.cityDrive.ultra=false
  }
  if(group==='graphicsPreset'&&world.track.tour&&prefs.cityDrive.ultra){
    // A Plus drive has its own temporary graphics and traffic overrides.
    cityDisplay.graphics=values.graphics
    cityDisplay.rivalDetail=values.rivalDetail
    delete values.graphics
    delete values.rivalDetail
  }
  if('drivingLine' in values)prefs.practiceLine=values.drivingLine
  Object.assign(prefs,values)
  if(group==='graphicsPreset'){
    resetMeter(true)
    requestSize()
    if(context.garage)syncMapDetail()
  }
  applySettings()
  if(group==='assistPreset')syncDrivingLine()
  phone.nextState=0
}
function syncDisplay(settings){
  const garage=mode==='garage'&&!race.net.visible
  if(panel==='settings')showResolution(settings,garage)
  const nightOnly=garage?garageMapId()==='gotham':!!world.track.night
  el('night').checked=nightOnly||settings.night
  el('night').disabled=nightOnly
  el('mapDetail').value=garage?prefs.mapDetail:world.track.mapDetail
  el('graphics').value=settings.graphics
  el('rivalDetail').value=settings.rivalDetail
}
function applySettings(){
  const settings=driveSettings()
  hudPanel.dataset.vehicle=game?.car.spec.id??CARS[prefs.car].id
  hudPanel.classList.toggle('cockpit',prefs.camera==='cockpit')
  hudPanel.classList.toggle('formula-cockpit',prefs.camera==='cockpit'&&!!game?.car.spec.openWheel)
  for(const key of ['camera','cameraFeel','motionBlur','lookAroundMode','headlights'])el(key).value=settings[key]
  const transmission=syncTransmission()
  syncDisplay(settings)
  syncPresets()
  for(const id of Object.keys(keyDefaults)){
    el(id).value=prefs[id]
    label(id+'Key',prefs[id])
    label(id+'Tip',prefs[id])
  }
  cameraControls.bind(prefs)
  el('hornButton').title='Hold for horn ('+prefs.horn+')'
  el('hornButton').setAttribute('aria-keyshortcuts',prefs.horn)
  label('lookAroundLabel','Look around ('+prefs.lookAroundMode+')')
  label('lookAroundHelp',cameraControls.toggle
    ?'Press '+prefs.lookAround+' to look around. Press again to smoothly return to your driving view.'
    :'Hold '+prefs.lookAround+' to look around. Release to smoothly return to your driving view.')
  for(const key of ['audio','dramaticMode','abs','tc','steeringAssist','ghost','showPace','practiceHints','frameRate','energySaverTips','carplayEnabled','phoneFeel','automaticPerformance','diagnostics'])el(key).checked=prefs[key]
  el('drivingLine').checked=showLine()
  drills?.setHints(prefs.practiceHints)
  sound.dramaticMode=prefs.dramaticMode
  syncDamageSettings()
  el('fps').hidden=!prefs.frameRate&&!prefs.diagnostics
  el('fps').classList.toggle('expanded',prefs.diagnostics)
  carplay.setEnabled(prefs.carplayEnabled)
  el('carplayButton').hidden=!prefs.carplayEnabled
  if(!prefs.carplayEnabled){
    carplayPanel.show(false)
    canvas.style.cursor=''
  }
  syncWeather()
  if(mode==='drive'){
    game.configure({...settings,transmission,ghost:prefs.ghost&&!game.duel})
    if(intro){
      intro.configure()
      introPanel.classList.toggle('day',!intro.night)
    }
    crash.configure(game.car)
    crash.update(game.trial)
    records.laps.check(game.trial)
    if(game.trial.drift)driftTip()
  }
  save();syncAudio()
}
function paint(i){
  if(!finishes[i])i=0
  prefs.paint=i;prefs.paints[game.car.spec.id]=i;save()
  const [name,color]=finishes[i]
  view.paint(color)
  label('colorName',name)
  el('swatches').querySelectorAll('button').forEach((b,j)=>b.setAttribute('aria-pressed',j===i))
  dirty=true
}
const loadTips=all('#loadTip > span')
let nextTip=Math.floor(Math.random()*loadTips.length),loadTipTimer
function startLoadingTips(){
  label('loadLookAction',prefs.lookAroundMode==='toggle'?'Press':'Hold')
  label('loadLookAround',prefs.lookAround)
  label('loadLookBehind',prefs.lookBehind)
  function advance(){
    loadTips.forEach((tip,i)=>tip.classList.toggle('current',i===nextTip))
    nextTip=(nextTip+1)%loadTips.length
  }
  advance()
  loadTipTimer=setInterval(advance,6000)
}
// Give the browser a paint before synchronous scene and shader work.
const paintLoading=()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve)))
function loadingStatus(text,car=''){
  label('loadText',text)
  label('loadCar',car)
  el('loadBar').hidden=el('loadPercent').hidden=!car
}
async function downloadCar(spec){
  loadingStatus('Downloading model',spec.name)
  const bar=el('loadBar')
  function progress(percent){
    if(bar.getAttribute('aria-valuenow')===String(percent))return
    bar.setAttribute('aria-valuenow',percent)
    bar.firstElementChild.style.transform='scaleX('+percent/100+')'
    label('loadPercent',percent+'%')
  }
  progress(0)
  const data=await downloadVehicle(spec,progress)
  if(!spec.cabin)return {data}
  loadingStatus('Downloading cockpit',spec.name)
  progress(0)
  try{
    const download=spec.id==='s13'?downloadSilviaCabin:downloadModel
    return {data,cabinData:await download(spec.cabin,progress)}
  }catch(error){
    console.warn('Using the standard cockpit for '+spec.name,error)
    progress(100)
    return {data}
  }
}
function showStats(spec){
  for(const [id,{value,percent}] of Object.entries(garageStats(spec))){
    label(id,value)
    const row=el(id).closest('[role=meter]')
    row.style.setProperty('--level',percent+'%')
    row.setAttribute('aria-valuenow',Math.round(percent))
    row.setAttribute('aria-valuetext',Math.round(percent)+'% of garage best')
  }
}
async function loadCarView(spec,download){
  const {data,cabinData}=await (download??downloadCar(spec))
  loadingStatus('Model downloaded','Preparing '+spec.name)
  await paintLoading()
  return loadVehicle(spec,world.rear.target.texture,data,cabinData)
}
async function chooseCar(index,download){
  const spec=CARS[index]||CARS[0]
  if(game?.car.spec===spec)return
  // The loading screen hides the picker and drops keyboard focus.
  const picker=document.querySelector('.picker :focus')
  setMode('loading')
  if(game)el('loadError').hidden=true
  let next
  try{
    next=await loadCarView(spec,download)
  }catch(error){
    if(!game&&spec!==CARS[0]){
      await chooseCar(0)
    }else if(!game){
      throw error
    }
    el('loadError').dataset.source='car'
    label('loadError','Could not load '+spec.displayName+'. Check your connection and retry.')
    el('loadError').hidden=false
    setMode('garage')
    picker?.focus()
    return
  }
  installCar(spec,next,prefs.paints[spec.id])
  warmup()
  picker?.focus()
}
function installCar(spec,next,finish){
  if(game){
    game.dispose()
    renderer.renderLists.dispose()
  }
  if(studioShadow){
    studioShadow.removeFromParent()
    studioShadow.geometry.dispose()
    studioShadow.material.map.dispose()
    studioShadow.material.dispose()
  }
  studioShadow=contactShadow(spec,next.wheelCenters)
  view=next
  prefs.car=CARS.indexOf(spec)
  el('cars').value=prefs.car
  label('make',spec.id==='batmobile'?'THE BATMAN':spec.name.split(' ')[0].toUpperCase())
  label('chassis',spec.chassis);label('year',spec.year)
  showStats(spec)
  label('mechanical',spec.engine+'   ·   '+spec.drivetrain+'   ·   '+spec.gearRatios.length+'-speed '+spec.transmission)
  label('carNumber',String(garageCars.indexOf(spec)+1).padStart(2,'0')+' / '+String(CARS.length).padStart(2,'0'))
  const nismo=spec.id==='r35'
  el('name').classList.toggle('other',!nismo);el('name').ariaLabel=spec.name
  label('name',nismo?'GT-R':spec.displayName)
  document.querySelector('.nismo').hidden=!nismo
  game=new Driving(world,view,spec,sound,notify)
  records.laps.attach(game.trial)
  game.onKnock=speed=>phone.hit(speed)
  paint(finish);applySettings()
}
// Stay in the same modal while loading. A later choice or a departure
// can supersede a model download without replacing the active car.
let carVisit=0
async function lobbyCar({car,paint:finish}){
  const ticket=++carVisit
  const spec=CARS.find(c=>c.id===car)
  if(game.car.spec!==spec){
    const next=await loadCarView(spec)
    if(ticket!==carVisit){next.dispose();return}
    installCar(spec,next,finish)
    warmup(null,race.net.lobby.players.get(0).rain)
  }else if(finish!==prefs.paint)paint(finish)
  Object.assign(race.net.info,{car,paint:finish})
}
function warmup(rival,rain=prefs.rain,other){
  // A guest can arrive from another circuit or weather setting. Prepare
  // the host's track lights and cameras before drawing any rival, then
  // restore the showroom in the same turn without closing the room.
  if(!rival&&!race.net.visible){
    prepareDrive(rain)
    garage()
    return
  }
  try{
    prepareDrive(rain,rival,other)
  }finally{
    showCar()
    dirty=studio.draw(0,true,game.car.spec)
  }
}
function prepareDrive(rain,rival,other){
  // Monaco and the Max race maps have recorded spectators. Start their
  // requests during warm-up, without holding the grid for a slow clip.
  if(prefs.audio&&world.track.streets&&!world.track.tour&&(!prefs.soloMap||race.net.visible))prepareCrowdAudio()
  // Warm the road and smoke programs under the loading screen. Switching
  // from the material preview should not hitch the first use of Space.
  renderer.toneMapping=T.NoToneMapping
  // Compile the same output colour space used for the driving view.
  if(prefs.automaticPerformance){
    world.scene.userData.quality=automaticSize(innerWidth,innerHeight,devicePixelRatio,
      renderer.capabilities.maxTextureSize,prefs.graphics==='performance',0,false)
    world.scene.userData.quality.level=0
  }else world.scene.userData.quality=null
  game.start({...prefs,rain},{warmup:true})
  game.step(0,{})
  world.tires.prepare()
  if(!game.cockpit)view.exhaust?.prepare()
  game.ghost.group.position.set(0,0,-8)
  game.ghost.group.visible=true
  if(rain)world.track.streets?.spray?.warm()
  if(rival)rival.warm(game,rain,other)
  else game.renderScene()
  // Rendering to a mirror texture uses a different output colour space.
  // Prepare the rear-view ghost and tire plume before the first slide or pass.
  game.ghost.group.position.z=10
  world.rear.invalidate()
  world.rear.update(renderer,world,view,game.car,0,game.cockpit)
  game.ghost.group.visible=false
  // Include the alternate view's glass and gauges in the warm-up. Avoid a
  // first-use shader compile in the middle of a timed lap.
  game.configure({...prefs,camera:game.cockpit?'chase':'cockpit'})
  game.step(0,{})
  if(!game.cockpit)view.exhaust?.prepare()
  game.renderScene()
  world.tires.reset()
}
function garage(){
  closeIntro()
  if(race.active&&race.net.lobby.link&&!race.net.lobby.quick)return race.net.lobby.returnToLobby()
  if(race.active)race.close()
  restoreTrack()
  showGarage()
}
function showGarage(){
  drills?.clear()
  drivingLine?.dispose()
  drivingLine=null
  if(ai){ai.close();ai=null}
  closeAll()
  showCar()
  el('garage').classList.toggle('returning',mode==='drive')
  setMode('garage')
  syncGarageMap()
}
function showCar(){
  // The showroom owns its samples. Keep driving shaders and lighting
  // warm without retaining the full-size driving targets.
  world.track.streets?.camera?.release()
  world.scaler.release()
  world.scene.userData.quality=null
  world.scene.userData.gotham4K=false
  // Max uses the street probe for lamps. A car carried over from a
  // Performance circuit may still own lens buffers for both scenes.
  if(world.track.mapDetail==='max')view.releaseLenses()
  game.trial.reset();view.reset();view.driving(false);view.cockpit(false);view.pose(game.car,0)
  studio.scene.add(view.root,studioShadow)
  renderer.toneMapping=T.ACESFilmicToneMapping;renderer.toneMappingExposure=studioExposure
}
function garageMapId(){
  if(prefs.soloMap==='city')return layoutForDistrict(prefs.cityDrive?.district).id
  return prefs.soloMap??prefs.track
}
function syncGarageMap(){
  el('chooseDrill').hidden=!!prefs.soloMap
  displayGarageMap(garageMapId(),prefs.cityDrive?.district)
  syncWeather()
  syncMapDetail()
}
function startSelected(){
  if(prefs.soloMap==='city')return startCity()
  if(prefs.soloMap==='drift')return startDrift()
  return startCircuit()
}
function confirmCity(setup,detail,action){
  prefs.gothamAction=action
  if(mode==='drive'){
    if(prefs.mapDetail!==detail)setMapDetail(prefs,detail)
    return startCity(setup)
  }
  prefs.cityDrive=setup
  selectMap(layoutForDistrict(setup.district).id,detail,setup)
}
let loadingCity
async function startCity(choice=cityForMap(prefs)){
  if(mode!=='garage'&&!(mode==='drive'&&game.trial.touring&&panel==='city'))return
  const setup=citySetup(choice,prefs),district=districtFor(setup.district)
  const layout=layoutForDistrict(district.id),cityCourse=tourCourse(layout.id)
  const full=setup.ultra||prefs.mapDetail==='max'
  closeAll()
  setMode('loading')
  el('loadError').hidden=true
  previewTrack(cityCourse.id,layout)
  label('mapLoadingDetail',setup.ultra?'Max Max Max +':full?'Max Max Max':'Performance')
  el('mapLoading').hidden=false
  loadingStatus('Preparing '+district.name)
  try{
    loadingCity=layout.id
    const {loadCity}=await import('./city-world.js')
    const build=await loadCity({layout,spawn:district.spawn,traffic:setup.traffic,ultra:setup.ultra,full,
      action:prefs.gothamAction,reducedMotion:reducedMotion.matches})
    loadingStatus('Building '+cityCourse.name)
    phone.nextState=0
    await paintLoading()
    changeTrack(cityCourse.id,full,build)
    // Building Gotham and compiling the night shaders back to back can
    // starve the paired wheel of updates long enough to make it reconnect.
    if(layout.id==='gotham'){
      loadingStatus('Preparing lights and traffic')
      await paintLoading()
    }
    cityDisplay={}
    if(setup.ultra&&prefs.mapDetail!=='max')setMapDetail(prefs,'max')
    prefs.soloMap='city'
    prefs.cityDrive=setup
    prefs.rain=setup.rain
    prefs.night=setup.night
    save()
    start()
  }catch(error){
    console.error('City Driving unavailable',error)
    el('loadError').dataset.source='map'
    label('loadError','Could not load the city. Check your connection and try again.')
    el('loadError').hidden=false
    garage()
  }finally{
    loadingCity=null
    el('mapLoading').hidden=true
  }
}
async function startDrift(){
  setMode('loading')
  const map=await loadMap(driftCourse.id,prefs.mapDetail)
  prefs.soloMap='drift'
  save()
  changeTrack(driftCourse.id,map)
  el('mapLoading').hidden=true
  start()
  // Count visits from the garage, never restarts or resumes.
  if(game.car.parts)return
  const visits=prefs.driftAdviceVisits||0
  if(visits>=adviceLimit)return
  prefs.driftAdviceVisits=visits+1
  save()
  if(!prefs.steeringAssist)return
  driftAdvice.hidden=false
  adviceTimer=setTimeout(()=>{
    if(!driftAdvice.matches(':focus-within'))hideDriftAdvice()
  },10000)
}
function hideDriftAdvice(){
  clearTimeout(adviceTimer)
  driftAdvice.hidden=true
}
function driftTip(){
  const launch=phone.owned?'Hold Gas and steer hard':hardware.pad?'Floor it and steer hard':'Hold W and either A or D'
  label('driftTip',prefs.steeringAssist
    ? launch+' from a stop for a donut. Lift off to straighten.'
    : launch+'. Steer the other way to catch the slide.')
}
function showLine(){
  return mode==='drive'&&game.trial.practice?prefs.practiceLine:prefs.drivingLine
}
function syncDrivingLine(){
  const enabled=mode==='drive'&&showLine()&&!game.trial.drift&&!game.trial.touring
  if(enabled&&drivingLine?.matches(game))return
  drivingLine?.dispose()
  drivingLine=enabled ? new DrivingLine(game) : null
}
function openIntro(){
  const {track}=world,info=trackInfo(track.id)
  if(!info||game.multiplayer||game.trial.practice||reducedMotion.matches)return
  intro=new RaceIntro(game)
  label('introTrack',info.name)
  label('introLocation',info.country+'  /  '+formatLength(track.length))
  introPanel.classList.toggle('day',!intro.night)
  introPanel.style.setProperty('--shade',1)
  introPanel.style.setProperty('--title',0)
  introPanel.style.setProperty('--frame',1)
  hudPanel.inert=true
  introPanel.hidden=false
}
function closeIntro(){
  if(!intro)return
  intro.dispose()
  intro=null
  hudPanel.inert=false
  introPanel.hidden=true
  nextTelemetry=nextHud=phone.nextState=0
}
function drawIntro(dt){
  intro.draw(dt,innerWidth/innerHeight)
  const {time,dive}=intro,{smoothstep}=T.MathUtils
  const title=smoothstep(time,.16,.6)*(1-smoothstep(dive,.02,.22))
  const frame=1-smoothstep(dive,.52,.93)
  // A short dip as the lens passes through the roof conceals the
  // switch from the exterior shell to the fitted interior.
  const roof=game.cockpit?1-smoothstep(Math.abs(dive-.93),.014,.058):0
  const dawn=(world.scene.userData.night?.23:.55)*(1-smoothstep(time,.2,4.5))
  const fade=1-smoothstep(time,0,.32)*(1-dawn)
  introPanel.style.setProperty('--shade',Math.max(fade,roof))
  introPanel.style.setProperty('--title',title)
  introPanel.style.setProperty('--frame',frame)
}
function driveNotice(){
  if(prefs.mapDetail==='max'&&world.track.mapDetail!=='max'){
    notify('Max scenery unavailable · Using Performance for this run',5)
  }else if(phone.owned&&game.car.spec.rocket)notify('Tap Rocket · 2 s spin-up + '+game.car.spec.rocket.seconds+' s boost',4)
  else notify('')
}
function start(duelRain,raceLaps,difficulty,roomCrash=false){
  const options=typeof duelRain==='boolean'?{...prefs,duel:true,aiRace:!!difficulty,raceLaps,rain:duelRain,ghost:false,
    crashSimulator:difficulty?prefs.aiCrashSimulator:roomCrash}:driveSettings()
  return beginDrive(options,difficulty)
}
function beginDrive(options,difficulty){
  const fromGarage=mode==='garage'||mode==='loading'
  closeIntro()
  closeAll()
  renderer.toneMapping=T.NoToneMapping
  records.laps.reset()
  game.start(options)
  const attempt=game.trial.practice
  el('drillHud').hidden=!attempt
  el('lapHud').hidden=!!attempt
  hudPanel.classList.toggle('drilling',!!attempt)
  if(attempt)drills.enter(attempt)
  else{
    drills?.clear()
    if(!game.trial.touring)label('lapLength',world.track.length)
  }
  if(difficulty)ai=new AIRace(game,difficulty,prefs.aiContact===true)
  crash.configure(game.car)
  hudPanel.classList.toggle('practice',!!game.trial.drift)
  hudPanel.classList.toggle('touring',game.trial.touring)
  hudPanel.classList.toggle('rocket',!!game.car.spec.rocket)
  if(game.trial.touring)el('startCue').hidden=true
  if(game.trial.drift){
    el('startCue').hidden=true
    driftTip()
  }
  // Prepare each traffic material before handing over the controls.
  // Cars outside the starting camera can enter view a few metres later.
  const warmCity=mode==='loading'&&game.trial.touring
  setMode('drive');audioGesture()
  if(warmCity){
    resize()
    game.step(0,{})
    world.tires.prepare()
    if(!game.cockpit)view.exhaust?.prepare()
    world.track.warmTraffic(()=>{
      // The paint and rear-view feed renders to a linear target. Its
      // shaders can differ from the sRGB programs used in front.
      world.rear.invalidate()
      world.rear.update(renderer,world,view,game.car,0,game.cockpit)
      game.renderScene()
    })
    world.tires.reset()
    world.rear.invalidate()
    game.renderScene()
  }
  syncDrivingLine()
  openIntro()
  sound.startEngine(game.car,game.cockpit,fromGarage)
  if(!intro){
    driveNotice()
    hud(performance.now())
  }
  last=0
  if(fromGarage)window.dispatchEvent(new Event('velocity:play-start'))
  return game
}
let resetError=''
function canResetFromSettings(){
  return mode==='drive'&&menu.open&&!intro&&!ai?.finish&&!game.trial.practice&&
    !(race.active&&(race.finish||race.leaveReason))&&canResetCar(game.trial)
}
function resetCarHint(){
  if(!canResetFromSettings())return
  if(resetError)return resetError
  const t=game.trial
  if(t.duel)return 'Repair nearby and keep your laps.'
  if(t.touring)return 'Repair nearby and keep your trip distance.'
  if(t.drift)return 'Repair nearby and end your drift chain.'
  return t.approachTicks===null?'Repair nearby. This lap won’t count.':'Repair nearby before the start line.'
}
function showCarReset(){
  const hint=resetCarHint()
  el('carReset').hidden=mode!=='drive'||!!game.trial.water||!!game.trial.practice
  el('resetCar').disabled=!hint
  label('resetCarHelp',hint||'Available after GO.')
}
function resetFromSettings(){
  if(canResetFromSettings())recoverCar()
}
function resetShortcut(){
  if(game.trial.practice||!game.car.parts)return restart()
  if(game.duel&&!game.trial.canRepairRace)return
  recoverCar()
}
function recoverCar(){
  const rivals=race.active?race.recoveryRivals():ai?.field.rivals()
  const repaired=game.recover(rivals)
  if(phone.owned)phone.send({type:'recovery',repaired})
  if(!repaired){
    const message=game.trial.countdown>0?'Wait for GO':'No room nearby · Try again'
    if(menu.open){
      resetError=race.active?message:'No room nearby. Resume and try again.'
      if(panel==='settings')showCarReset()
    }
    notify(message)
    return
  }
  if(race.active)race.recovered()
  if(menu.open)closeAll()
  crash.update(game.trial)
  carplayPanel.show(false)
  nextHud=nextTelemetry=0
  syncAudio()
  notify('Car repaired')
}
function restart(){
  if(race.active)return
  if(game.trial.practice)return drills.start(game.trial.practice.lesson)
  if(!ai)return start()
  ai.close()
  ai=null
  start(prefs.rain,prefs.aiLaps,prefs.aiDifficulty)
}
function watch(clips){
  if(ai||race.active||!clips.length)return
  closeIntro()
  returnTo={mode,panel,condition:panel==='drills'?drills.lesson.drill.index:timesCondition}
  setMode('replay')
  closeAll()
  renderer.toneMapping=T.NoToneMapping
  game.cameraFeel=prefs.cameraFeel
  viewer.open(game,clips,prefs)
}
function exitReplay(){
  viewer.close()
  if(returnTo.mode==='garage'){
    garage()
    openPanel(returnTo.panel,returnTo.condition)
  }else{
    openPanel(returnTo.panel,returnTo.condition)
    setMode('drive')
    resize()
    game.renderScene()
  }
  last=0
}
function showTimes(condition){
  timesCondition=condition
  for(const wet of [false,true]){
    const button=el(wet?'watchWet':'watchDry')
    const match=condition==='all'||condition===(wet?'wet':'dry')
    button.hidden=!!ai||!match||!bestRecording(game.trial.records,wet)
  }
  const {laps,count,temporary}=game.trial.records.leaderboard(condition)
  showRunTimes(mode==='drive'&&!race.active?game.trial:null,condition)
  label('timesCar',game.car.spec.name)
  for(const button of all('[data-condition]')){
    button.setAttribute('aria-pressed',button.dataset.condition===condition)
  }
  el('timesEmpty').hidden=!!laps.length
  el('timesTable').hidden=!laps.length
  const body=el('timesTable').tBodies[0]
  body.replaceChildren()
  const dates=new Intl.DateTimeFormat(undefined,{month:'short',day:'numeric',year:'numeric'})
  for(const [i,lap] of laps.entries()){
    const row=body.insertRow()
    row.insertCell().textContent=i+1
    row.insertCell().textContent=lapTime(lap.time)
    row.insertCell().textContent=i?'+'+(lap.time-laps[0].time).toFixed(3):'Best'
    const wet=lap.weather==='wet'
    row.insertCell().innerHTML=wet?'<svg aria-hidden="true"><use href="#rain"/></svg>Rain'
      :'<svg aria-hidden="true"><use href="#sun"/></svg>Clear'
    row.insertCell().textContent=Number.isFinite(lap.date)&&Math.abs(lap.date)<8.64e15?dates.format(lap.date):'—'
  }
  label('timesCount',count>laps.length?'Top '+laps.length+' of '+count+' laps':count+' timed lap'+(count===1?'':'s'))
  label('timesStorage',temporary?'Session only · Storage unavailable':'Local to this browser')
}
function clearInputs(){
  game?.car.cancelRocket()
  game?.world?.track.quietHorns?.()
  honk.pointer=null;honk.until=0
  cruise.pointer=cruise.key=null
  game?.world?.track?.tour?.cruise?.release()
  el('cruiseButton').classList.remove('held')
  label('cruiseState','Cruise')
  el('hornButton').classList.remove('held')
  held.clear();syncTips();cameraControls.clear()
}
// Only refresh the key hints when inputs or visibility change.
function syncTips(){
  if(mode!=='drive'||hudPanel.dataset.hints==='off')return
  for(const key of tipKeys){
    const code=key.textContent==='Space'?'Space':'Key'+key.textContent
    key.classList.toggle('held',held.has(code)||held.has(key.dataset.arrow))
  }
}
// Load the coach only when requested. A slow import can finish after the
// player closes the picker or changes cars, so recheck the active menu.
async function showDrills(index){
  el('drillLine').checked=prefs.practiceLine
  el('drillPicker').hidden=true
  el('drillLoading').hidden=false
  label('drillLoading','Preparing the coach run…')
  try{
    if(!drills){
      const {PracticeView}=await import('./practice-view.js')
      if(panel!=='drills')return
      drills??=new PracticeView(practice=>beginDrive({...driveSettings(),practice}),watch,prefs.practiceHints)
    }
    drills.open(game,prefs.rain,conditionsLabel(),mode==='drive'?game.trial.road.s:null,index)
  }catch(error){
    console.error(error)
    label('drillLoading','Could not prepare this drill. Close this panel and try again.')
  }
}
function syncLapButtons(){
  const laps=el('aiLaps')
  el('aiFewer').disabled=laps.valueAsNumber<=Number(laps.min)
  el('aiMore').disabled=laps.valueAsNumber>=Number(laps.max)
}
function openPanel(id,condition){
  phone.nextState=0
  if(wheelCard.start.open)return
  if(id==='drills'&&(ai||race?.active||race?.net.visible||!trackInfo(world.track.id)||prefs.soloMap))return
  if(id==='pause'&&game.trial.practice?.result)id='drillResult'
  if(race)race.net.confirm.hidden=true
  hideDriftAdvice()
  carplayPanel.show(false)
  clearInputs()
  if(panel==='phone'&&id!=='phone')wheelCard.close()
  if(id==='detail'&&!condition&&prefs.soloMap==='city')id='city'
  panel=id
  if(id==='ai')menu.setAttribute('aria-labelledby','aiTitle')
  else menu.removeAttribute('aria-labelledby')
  if(id==='water'){
    const drop=game.trial.water
    label('waterPlace',drop.land?'Gotham City':'Gotham Harbor')
    label('waterText',drop.land?'The fall from the elevated road was fatal.':
      drop.fall?'Your car went through the barrier and plunged into the water.':
      'Your car went into the water. Watch for the striped curb along the river and at Dixon Docks.')
    label('waterDistance',(game.trial.distance/1000).toFixed(2)+' km driven')
    phone.nextState=0
  }
  if(id==='phone')wheelCard.open()
  if(id==='city'){
    cityMenu??=setupCityMenu(confirmCity)
    cityMenu.show(prefs,game.car.spec,mode==='drive',condition)
  }
  if(id==='detail')showDetail(condition??garageMapId())
  if(id==='ai'){
    label('aiTitle',ai?.finish?'Race again':'AI race')
    el('aiCancel').hidden=!ai?.finish
    label('aiCar',game.car.spec.displayName)
    label('aiWeather',conditionsLabel())
    el('aiLaps').value=validLaps(prefs.aiLaps)?prefs.aiLaps:defaultLaps
    syncLapButtons()
    const difficulty=el('aiDifficulty')
    difficulty.value=prefs.aiDifficulty
    if(!difficulty.value)difficulty.value='normal'
    el('aiContact').value=prefs.aiContact===true?'on':'off'
    el('aiCrashSimulator').value=prefs.aiCrashSimulator?'on':'off'
  }
  records.panel(id)
  if(id==='times')showTimes(condition??(mode==='garage'?'all':game.car.wetness?'wet':'dry'))
  if(id==='pause'){
    const online=!!race.active
    const pause=el('pausePanel')
    el('pausePace').hidden=true
    pausedRate.reset()
    pause.querySelector('h2').textContent=online?'Race menu':'Paused'
    const reset=pause.querySelector('[data-action="reset"]')
    reset.hidden=online||!!game.car.parts&&!game.trial.practice
    reset.firstChild.nodeValue=game.trial.practice?'Retry drill ':'Restart run '
    const restart=pause.querySelector('[data-action="restart"]')
    restart.hidden=online||!game.car.parts||!!game.trial.practice
    el('pauseDrills').hidden=online||!!ai||!trackInfo(world.track.id)
    el('pauseDrills').firstChild.nodeValue=game.trial.practice?'Choose another corner ':'Corner practice '
    el('pauseGarage').hidden=online
    el('changeDistrict').hidden=!game.trial.touring
    el('liveRace').hidden=el('leaveRace').hidden=!online
    label('leaveRace',online&&race.net.lobby.quick?'Leave match':'Back to lobby')
    el('endRace').hidden=!online||race.net.lobby.quick||!race.net.lobby.host
    const ready=!!(game.trial.lastRecording||game.trial.canReplay)
    pause.querySelector('[data-open="times"]').hidden=online||!!game.trial.drift||game.trial.touring||!!game.trial.practice
    el('watchReplay').hidden=online||!!ai||game.trial.touring
    el('watchReplay').disabled=!ready
    el('watchReplay').title=ready?'Watch this run':game.trial.drift?'Drive to begin recording':'Cross the start line to begin recording'
  }
  for(const e of menu.querySelectorAll(':scope > section'))e.hidden=e.id!==id+'Panel'
  if(!menu.open){
    if(mode==='drive')pauseId++
    menu.showModal()
  }
  if(id==='settings'){
    syncDisplay(driveSettings())
    el('drivingLine').checked=showLine()
    showCarReset()
    el('settingsContent').scrollTop=0
    el('mapDetail').disabled=mode!=='garage'||(race.net.visible&&!race.net.lobby.canEditCar)
    syncDamageSettings()
    for(const setting of guidanceKeys)el(setting).disabled=game.trial.touring
  }
  if(id==='settings')el('presetsTab').click()
  else if(id==='drills')showDrills(condition)
  else if(id==='drillResult')el('drillRetry').focus({preventScroll:true})
  else if(id==='ai'&&ai?.finish)el('aiStart').focus({preventScroll:true})
  else if(id==='water')el('driveAgain').focus()
  else if(id==='tracks')showTracks(race.net.visible?world.track.id:garageMapId(),race.net.visible,pickTrack,prefs.cityDrive?.district)
  else if(id==='city')el('cityOrigin').focus({preventScroll:true})
  else if(id==='detail')menu.querySelector('[data-detail][aria-pressed=true]').focus()
  else if(id==='lobby'&&race.net.lobby.link)race.net.status.focus({preventScroll:true})
  else el('dismiss').focus()
  menu.scrollTop=0
  // The finish shot owns the engine fade while the next grid is being set up.
  if(!ai?.finish)syncAudio()
}
function closeAll(){
  resetError=''
  records.panel('')
  phone.nextState=0
  if(panel==='phone')wheelCard.close()
  clearInputs()
  // Wait for a fresh wheel sample instead of driving with a settings preview.
  if(menu.open&&race?.active)phone.input.release()
  if(menu.open)menu.close()
  if(hardware.recording)hardware.cancel()
  panel='';last=0
}
function back(){
  if(panel==='ai'&&ai?.finish){
    closeAll()
    el('raceAgain').focus({preventScroll:true})
    return
  }
  if(mode==='drive'&&game.trial.practice?.result){
    if(panel==='drillResult')return openPanel('drills')
    return openPanel('drillResult')
  }
  if(mode==='drive'&&game.trial.water?.ended)return openPanel('water')
  if(race&&!race.net.confirm.hidden)return race.net.cancel()
  if(panel==='lobby'&&race.net.lobby.link){
    if(race.net.lobby.quick)return race.net.reset.click()
    return race.net.status.focus()
  }
  if(panel==='credits')openPanel('settings')
  else if(race.net.visible&&panel!=='lobby')openPanel('lobby')
  else if(mode==='drive'&&panel!=='pause')openPanel('pause')
  else {
    // A series of quick preset changes should build only the final map.
    const load=presetContext().sceneryPending
    closeAll();syncAudio();audioGesture()
    if(load)return loadCircuit(prefs.track,prefs.mapDetail,false)
  }
}
function action(name,event){
  if(wheelCard.start.open||mode==='loading')return
  if(mode==='replay')return viewer.action(name)
  if(race.active&&name==='reset'&&(!game.car.parts||race.finish||race.leaveReason)){
    if(!menu.open&&!race.finish&&!race.leaveReason)notify(race.net.lobby.quick?
      'Quick match · Use the race menu to leave':'Multiplayer · Use the race menu to return to the lobby')
    return
  }
  if(menu.open){
    if(panel==='ai'&&ai?.finish){
      if(name==='start')el('aiStart').click()
      if(name==='pause')back()
      return
    }
    if(panel==='drillResult'){
      if(name==='garage')return garage()
      if(name==='start'||name==='reset'||name==='restart')return restart()
      if(name==='pause')return back()
      return
    }
    if(panel==='drills'){
      if(name==='start'&&!el('drillPicker').hidden)drills.start()
      if(name==='pause')back()
      return
    }
    if(panel==='water'){
      if(name==='garage')garage()
      if(name==='start'||name==='restart'||name==='reset')restart()
      return
    }
    if(panel==='city'){
      if(name==='start')el('cityStart').click()
      if(name==='pause')back()
      return
    }
    // Start on the phone drives straight off from its pairing card.
    if(panel==='phone'&&name==='start'){
      if(mode==='garage'&&!race.net.visible){
        closeAll()
        return startSelected()
      }
      back()
      if(!race.net.visible)return back()
      return
    }
    if(panel==='pause'){
      if(name==='garage')garage()
      if(name==='reset')resetShortcut()
      if(name==='restart')restart()
      if(name==='start'||name==='pause')back()
    }
    return
  }
  if(mode==='garage'){
    if(name==='ai')return startCircuit(true)
    if(name==='lobby')return openLobby()
    if(name==='start')return startSelected()
    return
  }
  if(intro){
    if(name==='start')intro.time=introSeconds
    if(name==='pause')openPanel('pause')
    if(name==='garage')garage()
    return
  }
  if(ai&&(name==='garage'||ai.finish&&name==='pause'))return garage()
  if(ai?.finish){
    if(name==='reset'||name==='start')openPanel('ai')
    return
  }
  if(race.active){
    if(name==='garage'||name==='pause'&&(race.finish||race.leaveReason))return garage()
    if(race.finish||race.leaveReason)return
  }
  // A delayed wheel tap must never restart a run or repair a healthy car.
  if(name==='recover'){
    if(recoveryReason(game.trial,game.recovery))recoverCar()
    return
  }
  const c=game.car
  if(name==='rocket'){
    if(!c.spec.rocket||game.trial.water)return
    if(c.rocketSpool||c.rocketBurn){
      c.cancelRocket()
      return notify('Rocket off')
    }
    if(game.trial.countdown>0)return notify('Rocket ready at GO')
    if(c.fireRocket())notify('Thrust in '+c.rocketDelay+' s · '+(phone.owned?'Tap Stop':'Press Left Shift again')+' to cancel',c.rocketDelay)
    else if(!c.rocketCooldown)notify('Release the brakes and face forward')
    return
  }
  if(name==='carplay'&&prefs.carplayEnabled)carplayPanel.show(!carplayPanel.visible)
  if(name==='lights'){
    const on=!game.headlights
    prefs.headlights=on===driveSettings().night?'auto':on?'on':'off'
    applySettings()
    notify('Headlights '+(on?'on':'off')+(prefs.headlights==='auto'?' · Automatic':''))
  }
  if(name==='reset')resetShortcut()
  if(name==='pause')openPanel('pause')
  if(name==='lookAround')cameraControls.press(game.angle,event,true)
  if(name==='camera'){
    cameraControls.center()
    prefs.camera=cameras[(cameras.indexOf(prefs.camera)+1)%cameras.length]
    applySettings();notify(el('camera').selectedOptions[0].text)
  }
  if(name==='transmission'||name==='up'||name==='down'){
    if(game.trial.countdown>0)return
    if(phone.owned)return notify('The phone wheel shifts by itself')
    if(name==='transmission')c.toggleManual()
    else if(c.shift(name==='up'?1:-1))nextTelemetry=0
    prefs.transmission=c.manual?'manual':'auto'
    applySettings();notify(c.manual?`Manual · ${prefs.shiftUp} up / ${prefs.shiftDown} down`:'Automatic')
  }
}

// Find the point on the dash screen under the pointer. With the mouse
// captured by Look around, aim with the middle of the view instead.
function aimScreen(e){
  const screen=view?.screen
  if(!screen||intro||menu.open||cameraControls.behind||ai?.finish||race.active&&(race.finish||race.leaveReason))return
  // Dragging a finger turns the camera while Look around is on.
  if(cameraControls.looking&&e.pointerType!=='mouse')return
  if(document.pointerLockElement)pointer.set(0,0)
  else pointer.set(e.clientX/innerWidth*2-1,1-e.clientY/innerHeight*2)
  raycaster.setFromCamera(pointer,cameraControls.look?cameraControls.camera:world.camera)
  const uv=raycaster.intersectObject(screen.mesh,false)[0]?.uv
  return uv&&{screen,uv}
}
function tapScreen(e){
  const hit=e.button===0&&aimScreen(e)
  if(hit&&hit.screen.tap(hit.uv.x,hit.uv.y)==='expand')carplayPanel.show(true)
}

// Keep decoded images for the garage circuit while a drift session or a
// guest race temporarily owns the world. GPU resources belong to the track.
let garageMap,detailTrack,detailConditions,lobbyDetail,visit=0
function syncMapDetail(){
  syncDisplay(prefs)
  label('detailName',cityForMap(prefs).ultra?'Max Max Max +':el('mapDetail').selectedOptions[0].text)
  for(const button of all('[data-detail]'))button.setAttribute('aria-pressed',button.dataset.detail===prefs.mapDetail)
}
function showDetail(id){
  const info=mapInfo(id)
  detailTrack=id
  detailConditions={rain:prefs.rain,night:prefs.night}
  syncConditions(el('detailConditions'),detailConditions)
  el('detailFlag').dataset.track=id
  label('detailTrack',info.name+' · '+info.layout)
  label('detailPreview',info.preview+' Sets graphics and rival detail to maximum.')
}
function pickTrack(id){
  if(!race.net.visible)return openPanel(tourCourse(id)?'city':'detail',id)
  if(!trackInfo(id))return
  race.net.lobby.setTrack(id)
  openPanel('lobby')
}
async function loadMap(id,detail,show=true,withCar=false){
  // At initial load the progress bar belongs to the car. Keep texture
  // progress on the map itself, including on slow or chunked downloads.
  const status=withCar?text=>label('mapLoadingDetail',text):loadingStatus
  if(show){
    previewTrack(id)
    label('mapLoadingDetail',detail==='max'?'Max Max Max':'Performance')
    el('mapLoading').hidden=false
    status('Preparing scenery')
    await paintLoading()
  }
  if(detail!=='max')return null
  try{
    const progress=show?(done,total)=>status(`Loading textures · ${done} / ${total}`):undefined
    const map=id==='monaco'
      ? await (await import('./monaco-max.js')).loadMaxMap(progress)
      : await (await import('./max-maps.js')).loadMaxMap(id,progress)
    if(show){
      status('Building '+mapInfo(id).name)
      await paintLoading()
    }
    return map
  }catch{
    if(show&&id!==driftCourse.id){
      el('loadError').dataset.source='map'
      label('loadError','Could not load Max Max Max. Using Performance. Check your connection and retry.')
      el('loadError').hidden=false
    }
    return null
  }
}
// An untimed selection changes the shared preset without downloading
// the previous circuit. Prepare that circuit only if it is needed again.
async function startCircuit(aiRace=false){
  if(world.track.mapDetail!==prefs.mapDetail)await loadCircuit(prefs.track,prefs.mapDetail,false)
  if(aiRace)return start(prefs.rain,prefs.aiLaps,prefs.aiDifficulty)
  return start()
}
async function openLobby(){
  if(world.track.mapDetail!==prefs.mapDetail)await loadCircuit(prefs.track,prefs.mapDetail,false)
  race.net.open({track:prefs.track,car:game.car.spec.id,paint:prefs.paint,rain:prefs.rain,...records.multiplayer()})
}
async function nextMatch(){
  garage()
  await openLobby()
  race.net.findMatch()
}
function changeTrack(id,map,build){
  const changed=game.changeTrack(id,map,build)
  if(changed)displayTrack(world.track)
  syncMapDetail()
  return changed
}
async function visitTrack(id){
  const ticket=++visit
  const detail=lobbyDetail??prefs.mapDetail
  const home=id===prefs.track
  const map=home&&!!garageMap===(detail==='max')?garageMap:await loadMap(id,detail,false)
  // A guest keeps their own circuit when leaving. Only a local display
  // change needs to update the saved garage scenery as well.
  const nextHome=home?map:detail!==prefs.mapDetail?await loadMap(prefs.track,detail,false):garageMap
  // Leaving a lobby while artwork is in flight must cancel the track swap.
  if(ticket!==visit)return
  if(lobbyDetail){
    garageMap=nextHome
    setMapDetail(prefs,garageMap?'max':'performance')
    lobbyDetail=null
    save()
  }
  return changeTrack(id,map)
}
function restoreTrack(){
  carVisit++
  lobbyDetail=null
  visit++
  changeTrack(prefs.track,garageMap)
  if(mode==='garage')syncGarageMap()
}
function selectMap(id,detail,conditions){
  if(conditions){
    prefs.rain=conditions.rain
    prefs.night=conditions.night
  }
  if(trackInfo(id)){
    delete prefs.soloMap
    return selectTrack(id,detail)
  }
  closeAll()
  prefs.soloMap=tourCourse(id)?'city':'drift'
  setMapDetail(prefs,detail)
  syncGarageMap()
  save()
  syncAudio()
}
function selectTrack(id,detail=prefs.mapDetail){
  closeAll()
  if(prefs.track===id&&world.track.mapDetail===detail){
    // Re-selecting Max after a manual downgrade must reapply the preset.
    setMapDetail(prefs,detail)
    syncGarageMap()
    save()
    syncAudio()
    return
  }
  return loadCircuit(id,detail,true)
}
async function loadCircuit(id,detail,applyPreset){
  setMode('loading')
  el('loadError').hidden=true
  garageMap=await loadMap(id,detail)
  // Loading a deferred race circuit must preserve manual Display overrides.
  if(applyPreset||!garageMap)setMapDetail(prefs,garageMap?'max':'performance')
  prefs.track=id
  restoreTrack()
  save()
  loadingStatus('Preparing lights and cameras')
  await paintLoading()
  el('mapLoading').hidden=true
  warmup()
}
function setupSensitivity(){
  Object.assign(el('phoneAngle'),{min:lockRange.min,max:lockRange.max,step:lockRange.step})
  el('phoneAngle').value=lockRange.initial
  for(const id of ['phoneAngle','padSensitivity','steeringSensitivity']){
    const slider=el(id),saved=prefs[id]
    if(Number.isFinite(saved)&&saved>=slider.min&&saved<=slider.max)slider.value=saved
    const read=()=>{
      prefs[id]=slider.valueAsNumber
      updateSlider(slider,id==='phoneAngle'?'°':'%')
    }
    slider.oninput=()=>{
      if(id==='phoneAngle'&&phone.owned){
        phone.lock=slider.valueAsNumber
        updateSlider(slider,'°')
      }else{read();save()}
    }
    if(id==='phoneAngle')slider.onchange=()=>{
      if(phone.owned)phone.send({type:'tuning',lock:phone.lock,dead:phone.dead})
    }
    read()
  }
}
// Show what each slider does to the steering while it is being adjusted.
let keyStick=0
function steeringBars(now,pad){
  if(panel!=='settings'||!menu.open||el('settingsControls').hidden)return
  const keys=(held.has('KeyA')||held.has('ArrowLeft'))-(held.has('KeyD')||held.has('ArrowRight'))
  const rate=keys?7.3*prefs.steeringSensitivity/100:12
  keyStick+=(keys-keyStick)*(1-Math.exp(-rate*Math.min(.1,(now-last)*.001)))
  const amounts={phoneBar:phone.sample(now,prefs.phoneAngle).steer,padBar:padSteer(pad),keyBar:keyStick}
  for(const [id,steer] of Object.entries(amounts))el(id).style.transform='scaleX('+(-steer).toFixed(3)+')'
}
function setupSettingsTabs(){
  el('aboutVisits').onclick=()=>{
    el('visitInfo').hidden=!el('visitInfo').hidden
    el('aboutVisits').setAttribute('aria-expanded',!el('visitInfo').hidden)
  }
  const tabs=[...all('#settingsPanel [role=tab]')]
  for(const [index,tab] of tabs.entries()){
    tab.onclick=()=>{
      for(const item of tabs){
        const selected=item===tab
        item.setAttribute('aria-selected',selected)
        item.tabIndex=selected?0:-1
        el(item.getAttribute('aria-controls')).hidden=!selected
      }
      el('settingsContent').scrollTop=0
      if(tab.id==='presetsTab')syncPresets()
      tab.focus()
    }
    tab.onkeydown=e=>{
      const next={ArrowLeft:index-1,ArrowRight:index+1,Home:0,End:tabs.length-1}[e.key]
      if(next===undefined)return
      e.preventDefault()
      tabs[(next+tabs.length)%tabs.length].click()
    }
  }
}
function setupFullscreen(){
  const buttons=all('[data-full]')
  function sync(){
    const full=!!document.fullscreenElement
    for(const button of buttons){
      button.hidden=!document.fullscreenEnabled
      button.title=button.ariaLabel=full?'Exit full screen':'Full screen'
      button.querySelector('use').setAttribute('href',full?'#exitFull':'#full')
    }
  }
  for(const button of buttons)button.onclick=async e=>{
    // Pointer users must still be able to use Space for the handbrake.
    if(e.detail)button.blur()
    try{
      if(document.fullscreenElement)await document.exitFullscreen()
      else await document.documentElement.requestFullscreen()
    }catch{sync()}
  }
  document.addEventListener('fullscreenchange',sync)
  sync()
}
function inputs(){
  setupSensitivity()
  setupMixer()
  setupSettingsTabs()
  setupFullscreen()
  function manualControls(){
    if(phone.connected)phone.desktop()
    wheelCard.warn(false)
    clearInputs()
  }
  el('skipWheel').onclick=()=>{
    wheelCard.dismiss()
    manualControls()
    openInvitation()
  }
  el('useDesktop').onclick=el('desktopWheel').onclick=manualControls
  el('forgetPhone').onclick=()=>{phone.forget();wheelCard.open()}
  el('phoneDrive').onclick=()=>{
    if(race.net.visible)return back()
    const inGarage=mode==='garage'
    closeAll()
    if(inGarage)startSelected()
    else{syncAudio();audioGesture()}
  }
  const keys={ShiftLeft:'rocket',KeyC:'camera',KeyM:'transmission',KeyR:'reset',KeyH:'controls',Escape:'pause',KeyP:'pause',Enter:'start'}
  const driveKeys=['KeyW','KeyA','KeyS','KeyD','Space','ArrowUp','ArrowDown','ArrowLeft','ArrowRight']
  const available=[...'ABCDEFGHIJKLMNOPQRSTUVWXYZ'].filter(k=>!keys['Key'+k]&&!driveKeys.includes('Key'+k))
  // Earlier builds saved J up / K down even when the driver never chose keys.
  const previousDefaults=!prefs.customShifts&&prefs.shiftUp==='J'&&prefs.shiftDown==='K'
  if(previousDefaults||!available.includes(prefs.shiftUp)||!available.includes(prefs.shiftDown)||prefs.shiftUp===prefs.shiftDown){
    Object.assign(prefs,shiftDefaults)
  }
  // Preserve earlier shift and rear bindings, including a custom Z.
  const used=new Set([prefs.shiftUp,prefs.shiftDown])
  for(const id of ['lookBehind','lookAround','carplay','lamp','horn']){
    const free=k=>available.includes(k)&&!used.has(k)
    if(!free(prefs[id]))prefs[id]=[keyDefaults[id],'B','X',...available].find(free)
    used.add(prefs[id])
  }
  const bindings=Object.keys(keyDefaults)
  for(const id of bindings){
    for(const letter of available)el(id).add(new Option(letter,letter))
  }
  for(const [i,[name,color]] of finishes.entries()){
    const b=document.createElement('button')
    b.style.setProperty('--paint',color);b.title=name;b.ariaLabel=name
    b.onclick=()=>paint(i)
    el('swatches').append(b)
  }
  lookAtCar=setupCarMenu(()=>openPanel('cars'),index=>{
    if(race.net.visible){
      const {id}=CARS[index]
      race.net.lobby.setCar(id,prefs.paints[id]??0)
      return openPanel('lobby')
    }
    closeAll()
    chooseCar(index)
  })
  for(const b of all('[data-open]'))b.onclick=()=>openPanel(b.dataset.open)
  for(const group of weatherPicker.children)el('detailConditions').append(group.cloneNode(true))
  for(const b of all('#detailConditions button'))b.onclick=()=>{
    const {sky,time}=b.dataset
    if(sky)detailConditions.rain=sky==='rain'
    if(time)detailConditions.night=time==='night'
    syncConditions(el('detailConditions'),detailConditions)
  }
  for(const b of all('[data-detail]'))b.onclick=()=>selectMap(detailTrack,b.dataset.detail,detailConditions)
  el('openAssists').onclick=()=>{
    openPanel('settings')
    el('assistsTab').click()
    el('steeringAssist').focus()
  }
  el('dismissAdvice').onclick=()=>{
    hideDriftAdvice()
    prefs.driftAdviceVisits=adviceLimit
    save()
  }
  for(const b of all('[data-condition]'))b.onclick=()=>showTimes(b.dataset.condition)
  for(const b of all('[data-action]'))b.onclick=()=>action(b.dataset.action)
  el('repairCar').onclick=()=>action('reset')
  el('resetCar').onclick=resetFromSettings
  el('raceMenu').onclick=()=>action('pause')
  function practiceLine(checked){
    prefs.practiceLine=checked
    if(game.trial.practice)syncDrivingLine()
    syncPresets()
    save()
  }
  el('drillLine').onchange=e=>practiceLine(e.target.checked)
  el('drillLap').onclick=()=>{
    const {drill}=game.trial.practice.lesson
    start()
    drills.follow(game.trial,drill)
  }
  el('skipIntro').onclick=()=>action('start')
  el('leaveRace').onclick=()=>action('garage')
  cameraControls.lookButton.onpointerdown=e=>{
    if(e.button!==0)return
    e.preventDefault()
    action('lookAround',e)
  }
  for(const b of all('[data-sound]'))b.onclick=()=>{
    prefs.audio=!prefs.audio;applySettings();audioGesture()
  }
  for(const b of all('#settingsPanel [role=tabpanel] :is(input[type=checkbox],select)'))b.onchange=()=>{
    if(b.id==='drivingLine'&&mode==='drive'&&game.trial.practice)return practiceLine(b.checked)
    if(b.id==='gotham4K'){
      gotham4K=b.checked&&!b.disabled
      resetMeter(true)
      requestSize()
      return syncDisplay(driveSettings())
    }
    if(b.id==='mapDetail'&&race.net.visible){
      lobbyDetail=b.value
      if(!race.net.lobby.reloadTrack())lobbyDetail=null
      return openPanel('lobby')
    }
    if(b.id==='mapDetail'){
      if(prefs.soloMap==='city')prefs.cityDrive.ultra=false
      return selectMap(garageMapId(),b.value)
    }
    // Selecting an assigned key swaps the two actions.
    if(bindings.includes(b.id)){
      const other=bindings.find(id=>id!==b.id&&prefs[id]===b.value)
      if(other)prefs[other]=prefs[b.id]
      if(b.id in shiftDefaults||other in shiftDefaults)prefs.customShifts=true
    }
    if(b.id==='night'&&world.track.tour)prefs.night=prefs.cityDrive.night=b.checked
    else if(world.track.tour&&prefs.cityDrive.ultra&&['graphics','rivalDetail'].includes(b.id))cityDisplay[b.id]=b.value
    else prefs[b.id]=b.type==='checkbox'?b.checked:b.value
    if(b.id==='crashSimulator'&&b.checked)prefs.damageEnabled=true
    if(b.id==='damageEnabled'&&!b.checked)prefs.crashSimulator=false
    if(b.id==='drivingLine'){
      records.laps.check(game.trial)
      save()
      syncDrivingLine()
      syncPresets()
      return
    }
    if(b.id==='energySaverTips')energyTip.reset()
    if(b.id==='graphics'||b.id==='automaticPerformance'){
      resetMeter(true)
      requestSize()
    }
    applySettings()
  }
  el('watchReplay').onclick=()=>{
    const clip=game.trial.recording()
    if(clip&&game.trial.practice)clip.name='You · '+game.trial.practice.lesson.drill.name
    watch([game.trial.lastRecording,clip].filter(Boolean))
  }
  for(const wet of [false,true]){
    el(wet?'watchWet':'watchDry').onclick=()=>{
      const clip=bestRecording(game.trial.records,wet)
      if(clip)watch([clip])
      else showTimes(timesCondition)
    }
  }
  el('dismiss').onclick=back
  el('aiCancel').onclick=back
  el('aiLaps').oninput=syncLapButtons
  for(const [id,step] of [['aiFewer',-1],['aiMore',1]])el(id).onclick=()=>{
    el('aiLaps').stepUp(step)
    syncLapButtons()
  }
  el('aiStart').onclick=()=>{
    if(!el('aiLaps').reportValidity())return
    prefs.aiDifficulty=el('aiDifficulty').value
    prefs.aiLaps=el('aiLaps').valueAsNumber
    prefs.aiContact=el('aiContact').value==='on'
    prefs.aiCrashSimulator=el('aiCrashSimulator').value==='on'
    save()
    if(ai?.finish)return restart()
    closeAll()
    action('ai')
  }
  el('aiLaps').onkeydown=e=>{
    if(e.key==='Enter'){
      // The same Enter must not reach the new race's Skip intro shortcut.
      e.preventDefault()
      e.stopPropagation()
      if(!e.repeat)el('aiStart').click()
    }
  }
  el('drive').onclick=()=>action('start')
  const pace=el('cruiseButton')
  pace.onpointerdown=e=>{
    if(e.button!==0||phone.owned||cruise.pointer!==null)return
    pace.setPointerCapture(e.pointerId)
    cruise.pointer=e.pointerId
  }
  pace.onlostpointercapture=e=>{if(cruise.pointer===e.pointerId)cruise.pointer=null}
  pace.onkeydown=e=>{
    if(e.code!=='Space'&&e.code!=='Enter')return
    e.stopPropagation()
    e.preventDefault()
    if(!e.repeat&&!phone.owned)cruise.key=e.code
  }
  pace.onblur=()=>cruise.key=null
  pace.onclick=e=>{if(e.detail)pace.blur()}
  const horn=el('hornButton')
  horn.onpointerdown=e=>{
    if(e.button!==0||honk.pointer!==null)return
    horn.setPointerCapture(e.pointerId)
    honk.pointer=e.pointerId
    honk.until=performance.now()+120
  }
  horn.onlostpointercapture=e=>{if(honk.pointer===e.pointerId)honk.pointer=null}
  horn.onclick=e=>{
    if(!e.detail)honk.until=performance.now()+250
    else horn.blur()
  }
  for(const button of weatherPicker.querySelectorAll('button')){
    const {sky,time}=button.dataset
    button.onclick=()=>setConditions(sky?sky==='rain':prefs.rain,time?time==='night':prefs.night)
  }
  if(!weatherPicker.showPopover){
    weatherButton.onclick=()=>weatherPicker.showModal()
    weatherPicker.onclick=e=>{if(e.target===weatherPicker)weatherPicker.close()}
  }
  menu.oncancel=e=>{e.preventDefault();back()}
  menu.onclick=e=>{
    const b=menu.getBoundingClientRect()
    if(e.target===menu&&(e.clientX<b.left||e.clientX>b.right||e.clientY<b.top||e.clientY>b.bottom))back()
  }
  window.addEventListener('keydown',e=>{
    if(e.altKey||e.metaKey||e.ctrlKey||mode==='loading')return
    if(wheelCard.start.open)return
    if(intro&&!menu.open&&e.code==='Enter'){
      e.preventDefault()
      if(!e.repeat)action('start')
      return
    }
    if(e.code==='ShiftLeft'&&(mode!=='drive'||menu.open||!game.car.spec.rocket))return
    if(e.code==='F8'&&(phone.owned||!wheelCard.warning.hidden)){e.preventDefault();manualControls();return}
    // A held key must neither activate the dialog nor reapply a cleared
    // driving input when the dialog closes. Keep arrow navigation in menus.
    if((race.active||ai?.finish)&&e.repeat&&(menu.open?['Escape','Enter','Space']:driveKeys).includes(e.code)){
      e.preventDefault()
      return
    }
    if(phone.owned&&mode==='drive'&&(!menu.open||panel==='pause')&&
      (driveKeys.includes(e.code)||keys[e.code]||e.code===cameraControls.lookCode||
       e.code==='Key'+prefs.shiftUp||e.code==='Key'+prefs.shiftDown)){
      if(!menu.open||!['Enter','Space','Escape'].includes(e.code))e.preventDefault()
      return
    }
    if(weatherPicker.open)return
    if(e.code==='Escape'&&mixer.hidePopover&&(mixer.matches(':popover-open')||weatherPicker.matches(':popover-open')))return
    if(mode==='replay')return viewer.keydown(e)
    if(carplayPanel.visible){
      if(e.code==='Escape'){
        e.preventDefault()
        if(!e.repeat)carplayPanel.show(false)
        return
      }
      // A focused control keeps its own keys. The rest still drive.
      if(e.target.closest?.('#carplayPanel')&&(e.code==='Enter'||e.code==='Space'||e.code.startsWith('Arrow')))return
    }
    if(menu.open){
      if((panel==='pause'||panel==='drillResult')&&!e.repeat&&['KeyP','KeyR'].includes(e.code))action(keys[e.code])
      // Try the keys on the steering bar. Menus keep their own letters.
      if(panel==='settings'&&/^Key[AD]$/.test(e.code)&&!e.target.closest?.('select'))held.add(e.code)
      return
    }
    if(e.target.matches?.('[data-full],#driftAdvice button,#crashHud button,#weather,#weatherPicker button,#hornButton')){
      if(e.code==='Enter'||e.code==='Space'){
        if(e.repeat)e.preventDefault()
        return
      }
      if(driveKeys.includes(e.code))e.target.blur()
    }
    if(e.code===cameraControls.lookCode||(e.target===cameraControls.lookButton&&(e.code==='Enter'||e.code==='Space'))){
      if(mode==='drive'){
        e.preventDefault()
        if(!e.repeat)action('lookAround',e)
      }
      return
    }
    if(e.code===cameraControls.rearCode||(e.code==='Enter'&&e.target===cameraControls.rearButton)){
      if(mode==='drive'){
        e.preventDefault()
        if(!e.repeat){held.add(e.code);syncTips()}
      }
      return
    }
    // Route each arrow press once. A repeat after recentering must not
    // turn a camera pan into a steering or pedal input.
    if(mode==='drive'&&e.code.startsWith('Arrow')&&(cameraControls.looking||e.repeat)){
      e.preventDefault()
      if(!e.repeat)cameraControls.arrows.add(e.code)
      return
    }
    const command=e.code==='Key'+prefs.shiftUp?'up':e.code==='Key'+prefs.shiftDown?'down':
      e.code==='Key'+prefs.carplay?'carplay':e.code==='Key'+prefs.lamp?'lights':keys[e.code]
    if(command==='controls'){if(!race.active&&!ai?.finish)openPanel('controls');return}
    if(e.code==='Space'&&e.target.closest?.('#garage footer button,#result button'))return
    if(e.code==='Enter'&&document.activeElement.matches('a[href],button:focus-visible,select'))return
    const hornKey=mode==='drive'&&game.trial.touring&&e.code==='Key'+prefs.horn
    const cruiseKey=mode==='drive'&&game.trial.touring&&!phone.owned&&(e.code==='Digit1'||e.code==='Numpad1')
    if(!driveKeys.includes(e.code)&&!command&&!hornKey&&!cruiseKey)return
    if(cruiseKey&&e.repeat)return
    if(hornKey&&!e.repeat)honk.until=performance.now()+120
    e.preventDefault()
    if(mode==='garage'&&e.code==='KeyW')action('start')
    if(!e.repeat&&command)action(command)
    if(mode==='drive'&&!menu.open&&!held.has(e.code)){held.add(e.code);syncTips()}
  })
  window.addEventListener('keyup',e=>{
    if(e.code===cruise.key)cruise.key=null
    cameraControls.release(e.code)
    cameraControls.arrows.delete(e.code)
    if(held.delete(e.code))syncTips()
  })
  function loseFocus(){
    clearInputs()
    if(mode==='replay')viewer.pause()
    if(mode==='drive'&&!race.active&&!ai?.finish&&!menu.open)openPanel('pause')
  }
  window.addEventListener('blur',loseFocus)
  document.addEventListener('visibilitychange',()=>{
    resetMeter()
    pausedRate.reset()
    if(document.hidden)loseFocus()
    syncAudio()
  })
  let drag
  canvas.onpointerdown=e=>{
    if(mode!=='garage')return
    drag=e;canvas.setPointerCapture(e.pointerId)
  }
  canvas.onpointermove=e=>{
    if(mode==='drive'&&e.pointerType==='mouse')canvas.style.cursor=aimScreen(e)?'pointer':''
    if(!drag)return
    studio.orbit((drag.clientX-e.clientX)*.009,(e.clientY-drag.clientY)*.005)
    dirty=true;drag=e
  }
  canvas.onlostpointercapture=()=>drag=null
  // A click, not a press, is what lets a phone start playing audio.
  canvas.onclick=e=>{if(mode==='drive')tapScreen(e)}
  canvas.onwheel=e=>{
    if(mode!=='garage')return
    studio.zoom(e.deltaY*.0006);dirty=true
  }
  window.addEventListener('resize',()=>{
    requestSize()
    if(panel==='settings')showResolution(driveSettings(),mode==='garage'&&!race.net.visible)
  })
  window.addEventListener('keydown',audioGesture)
  window.addEventListener('pointerdown',audioGesture)
  window.addEventListener('pointerup',audioGesture)
}

const padSteer=pad=>Math.max(-1,Math.min(1,pad.steer*prefs.padSensitivity/100))
let phoneRear=false
function ticks(pad,now){
  const pressed=(a,b)=>+(held.has(a)||held.has(b))
  const keyboard=pressed('KeyA','ArrowLeft')-pressed('KeyD','ArrowRight')
  const input={
    throttle:Math.max(pad.throttle,pressed('KeyW','ArrowUp')),
    brake:Math.max(pad.brake,pressed('KeyS','ArrowDown')),
    handbrake:Math.max(pad.handbrake,+held.has('Space')),
    steer:keyboard||padSteer(pad),
    analogSteer:!keyboard&&!!hardware.pad,
    directWheel:!keyboard&&pad.directWheel,
    // Thumbs are twitchy, so sticks keep their smoothing. Wheels don't need it.
    steerResponse:keyboard?prefs.steeringSensitivity/100:hardware.pad&&!hardware.standard?phoneResponse:1,
  }
  phoneRear=phone.apply(input,now,prefs.phoneAngle)
  if(game.trial.touring){
    if(!phone.owned)input.cruise=!!(pad.cruise||cruise.pointer!==null||cruise.key||held.has('Digit1')||held.has('Numpad1'))
    input.horn=!!(input.horn||pad.horn||held.has('Key'+prefs.horn)||honk.pointer!==null||now<honk.until)
    el('hornButton').classList.toggle('held',input.horn)
  }
  // The phone has no shifter. Leave the saved transmission for other controls.
  if(phone.owned)game.car.manual=false
  if(records.laps.run && game.car.manual!==records.laps.run.setup.manual)records.laps.check(game.trial)
  return input
}
// Everything the screen on the phone needs, about twenty times a second.
// A kerb can come and go between two updates, so keep the most of it.
let phoneKerb=0
function phoneState(){
  const finished=game?.trial.water?.ended||game?.trial.practice?.result||ai?.finish||race.active&&(race.finish||race.leaveReason)
  const packet={feel:+prefs.phoneFeel,preview:+(panel==='phone'||panel==='settings'),mode:mode==='drive'?finished?'finish':menu.open?'pause':'drive':mode}
  if(loadingCity&&mode==='loading')packet.track=loadingCity
  if(!game||mode==='loading')return packet
  packet.car=game.car.spec.id
  if(game.car.spec.rocket){
    const c=game.car
    packet.rocket=Math.ceil(c.rocketBurn)-Math.ceil(c.rocketCooldown)
    if(c.rocketSpool)packet.spool=Math.ceil(c.rocketSpool)
  }
  packet.paint='#'+view.mats.Paint.color.getHexString()
  packet.track=world.track.id
  if(world.track.county)packet.county=1
  packet.c=packCar(intro?.pose.car??game.car,phoneKerb)
  phoneKerb=0
  if(mode!=='drive')return packet
  const t=game.trial
  if(t.touring)packet.run={trip:Math.floor(t.distance)}
  else if(t.drift)packet.run={chain:Math.floor(t.drift.chain),best:Math.floor(t.drift.best),donuts:t.drift.donuts}
  else{
    const driver=ai?.field.local??race.local
    const gap=t.duel||t.invalid||t.wrong||t.approachTicks!==null?null:t.practice?.delta??t.pace?.gap(t.distance,t.elapsed)
    packet.run={
      lap:t.practice?'Practice':t.duel?Math.min(t.lap,t.raceLaps)+' of '+t.raceLaps:String(t.lap),
      time:Math.round(1000*(race.active?Math.max(0,(performance.now()-race.deadline)*.001):ai?t.raceElapsed:t.elapsed)),
      best:Number.isFinite(t.best)?Math.round(t.best*1000):null,
      gap:Number.isFinite(gap)?Math.round(gap*1000):null,
      wait:intro?0:t.countdown>0?Math.ceil(t.countdown):0,
      place:driver?.place?String(driver.place):'',
      field:ai?ai.order.length:race.order?.length??0
    }
  }
  return packet
}
function flyingStartHud(trial){
  const {countdown}=trial,approaching=countdown!==null
  const approach=el('approach')
  if(approach.hidden===approaching){
    approach.hidden=!approaching
    el('lapInfo').hidden=approaching
  }
  if(approaching)label('toLine',Math.ceil(-trial.distance))
  startSignal(countdown)
  // Keep the speed from the crossing visible while the live gauge climbs.
  const showSpeed=!trial.duel&&!approaching&&trial.lap===1&&trial.elapsed<3
  if(el('lineSpeed').hidden===showSpeed)el('lineSpeed').hidden=!showSpeed
  if(showSpeed)label('entrySpeed',Math.round(trial.telemetry[0].speed*3.6))
}
function startSignal(countdown){
  const cue=el('startCue'),showCue=countdown!==null&&countdown>-.9
  if(cue.hidden===showCue)cue.hidden=!showCue
  if(showCue){
    const go=countdown<=0,text=go?'GO':String(Math.ceil(countdown))
    const count=el('startCount')
    if(count.textContent!==text){
      cue.classList.toggle('go',go)
      label('startCount',text)
      label('startPrompt',go?'Take control':'Auto drive')
      if(!reducedMotion.matches)count.animate([{scale:'1.16',opacity:.6},{}],{duration:200,easing:'ease-out'})
    }
  }
}
function lapHud(t,now){
  flyingStartHud(t)
  records.hud(t)
  label('lap',t.duel?Math.min(t.lap,t.raceLaps)+' / '+t.raceLaps:String(t.lap).padStart(2,'0'))
  label('time',lapTime(race.active?Math.max(0,(now-race.deadline)*.001):ai?t.raceElapsed:t.elapsed))
  label('progress',t.raceFinished?world.track.length:Math.floor(Math.max(0,Math.min(world.track.length,t.distance))))
  label('best',lapTime(t.best))
  const hideLast=t.lastLap===null
  if(el('lastLap').hidden!==hideLast)el('lastLap').hidden=hideLast
  if(t.lastLap)label('lastTime',lapTime(t.lastLap))
  paceHud(t,prefs.showPace&&!race.active&&t.approachTicks===null,label)
  if(t.pace?.focus)drills.splitHud(t,prefs.showPace)
}
function driftHud(c,t){
  const d=t.drift
  if(!driftAdvice.hidden&&t.running)hideDriftAdvice()
  label('chain',Math.floor(d.chain))
  label('bestChain',Math.floor(d.best)+' m')
  label('donuts',d.donuts)
  label('driftZone',d.onPad?'Donut pad':driftCourse.name)
  const active=d.chain>0
  const angle=active||c.forwardSpeed>4?c.driftAngle*180/Math.PI:0
  label('angle',Math.round(Math.abs(angle))+'°')
  el('angleBar').style.transform='scaleX('+Math.max(-1,Math.min(1,-angle/40))+')'
  el('driftHud').classList.toggle('sliding',active)
  el('driftHint').hidden=c.overturned||d.best>0||t.elapsed>6
}
function hud(now){
  const {car:c,trial:t}=game
  // A multiplayer countdown keeps running with the settings dialog open.
  if(panel==='settings'&&race.active&&t.running&&el('resetCar').disabled)showCarReset()
  if(t.touring){
    const pace=world.track.tour.cruise
    el('cruiseButton').classList.toggle('held',pace.active)
    label('cruiseState',pace.blocked?'Release':pace.active?pace.reason:'Cruise')
    world.track.updateHud(c,t.distance)
  }
  else if(t.drift)driftHud(c,t)
  else if(t.practice){
    startSignal(t.countdown??-t.elapsed)
    drills.hud(t,prefs.showPace)
  }else lapHud(t,now)
  const rocketHint=el('rocketHint')
  const waitingForGo=t.duel?!t.running:t.countdown>0
  const showRocket=!phone.owned&&!waitingForGo&&c.canFireRocket
  if(rocketHint.hidden===showRocket)rocketHint.hidden=!showRocket
  label('speed',Math.round(c.speed*3.6))
  const gear=el('gearNum'),number=c.gear<0?'R':String(c.gear)
  if(gear.textContent!==number){
    for(const animation of gear.getAnimations())animation.cancel()
    gear.textContent=number
    if(t.running&&!reducedMotion.matches)gear.animate([{scale:'1.16'},{scale:'1'}],{duration:160,easing:'ease-out'})
  }
  if(c.limiterPhase>=0||now>nextTelemetry){
    label('rpm',Math.round(c.rpm/10)*10)
    nextTelemetry=now+95
  }
  label('auto',c.manual?'MT':'AT')
  el('revs').style.transform='scaleX('+Math.min(1,c.rpm/c.spec.redline)+')'
  el('revs').style.background=c.limiterCut?'#ff7448':c.rpm>c.spec.redline*.89?'#ff3448':'#fff'
  el('brakePressure').style.transform='scaleX('+c.brake+')'
  el('gasPressure').style.transform='scaleX('+c.throttle+')'
  for(const id of ['abs','tc']){
    const node=el(id+'Light'),state=c[id+'Active']?'active':c[id]?'on':''
    if(node.className!==state)node.className=state
  }
  for(const axle of ['front','rear']){
    const key=axle+'Temp',temp=c[key]
    label(key,axle[0].toUpperCase()+' '+Math.round(temp)+'°C')
    el(key).style.color=temp>100?'#ff935f':temp<60?'#a6dfff':''
    const gauge=el(axle+'Usage'), usage=c[axle+'Usage']
    gauge.style.transform='scaleX('+usage+')'
    const state=c[axle+'Slip']>.34?'sliding':usage>.9?'near':''
    if(gauge.className!==state)gauge.className=state
  }
  crash.update(t)
  label('damage',t.damageEnabled?'DMG '+Math.round(c.damage*100)+'%':'DMG OFF')
  el('damage').style.color=c.damage>.3?'#ff7568':''
  const skid=c.frontLock>.65||c.rearLock>.65
    ? (c.frontLock>.65&&c.rearLock>.65?'Wheel lock':c.frontLock>.65?'Front lock':'Rear lock')
    : c.slip>.68?(c.frontSlip>c.rearSlip+.2?'Front slip':c.rearSlip>c.frontSlip+.2?'Rear slip':'Skid'):''
  const slide=t.drift?'':'Drift  '+Math.round(Math.abs(c.driftAngle)*180/Math.PI)+'°'
  const warning=t.multiplayer&&t.wrong&&!t.raceInvalid&&t.backtrack>=5
    ? 'Wrong way · Invalid in '+Math.ceil(t.wrongWayLimit-t.backtrack)+' m':'Wrong way'
  const tipped=c.overturned&&c.speed<2
  const recovery=t.duel?'Overturned · Auto recovery':'Overturned · R to reset'
  label('status',tipped?recovery:t.raceInvalid?'Race invalid · Wrong way':t.wrong?warning:c.drifting?slide:c.handbrake>.5?'Handbrake':t.invalidReason==='Wrong way'?'Lap invalid · Wrong way':skid)
  if(showUntil&&now>showUntil)notify('')
  driver.setAttribute('cx',-c.z);driver.setAttribute('cy',c.x)
  const hints=phone.owned||t.countdown===null||t.countdown<=-4?'off':t.countdown>0?'ready':'driving'
  if(hudPanel.dataset.hints!==hints){
    hudPanel.dataset.hints=hints
    syncTips()
  }
}
function beginFrame(){
  frameStart=performance.now()
  if(!document.hidden&&(prefs.automaticPerformance||prefs.diagnostics||pacing.limited>0&&watchPower()))gpu.begin()
  if(prefs.diagnostics){
    renderer.info.autoReset=false
    renderer.info.reset()
  }
}
function monitor(now){
  gpu.end()
  if(prefs.diagnostics)renderer.info.autoReset=true
  if(document.hidden||(!prefs.frameRate&&!prefs.diagnostics&&!prefs.automaticPerformance&&!watchPower()))return
  const interval=now-lastSample
  if(!lastSample){lastSample=now;return}
  lastSample=now
  work+=performance.now()-frameStart
  measured++
  if(pacing.span+interval>=1000)gpuMs=gpu.read()
  const quality=world.scene.userData.quality
  const gotham=world.track.id==='gotham'
  if(!pacing.record(interval,prefs.automaticPerformance,gpuMs,quality?.canBoost,work/measured,gotham))return
  if(pacing.changed)requestSize()
  if(watchPower()&&!menu.open)energyTip.update(now,pacing)
  if(prefs.frameRate||prefs.diagnostics){
    let message=pacing.fps+' FPS  ·  '+(quality?.width??canvas.width)+' × '+(quality?.height??canvas.height)
    if(prefs.diagnostics){
      const {calls,triangles}=renderer.info.render
      frameHistory.push(pacing.p95)
      if(frameHistory.length>20)frameHistory.shift()
      const chart=frameHistory.map(t=>'▁▂▃▄▅▆▇█'[Math.min(7,Math.floor(t/5))]).join('')
      message+='\n'+(quality?levels[quality.level]:'Fixed')+'  '+chart+
        '\nP95 '+pacing.p95.toFixed(1)+' · Worst '+pacing.worst.toFixed(1)+' ms'+
        '\nCPU '+(work/measured).toFixed(1)+' · GPU '+(gpuMs?gpuMs.toFixed(1):'—')+' ms'+
        '\n'+calls+' draws · '+Math.round(triangles/1000)+'k triangles'
      if(pacing.evenCadence)message+='\nSteady 30 Hz · Check power settings'
      if(race.active)message+='\nMotion '+motionHz.toFixed(1)+' Hz'
    }
    label('fps',message)
  }
  work=measured=0
}
let motionHz=0,lastSent=0,lastMotionTime=0
function motionRate(now){
  const sent=race.net.lobby?.sent??0
  if(!lastMotionTime||sent<lastSent){lastMotionTime=now;lastSent=sent;motionHz=0}
  if(now-lastMotionTime>=1000){
    motionHz=(sent-lastSent)*1000/(now-lastMotionTime)
    lastSent=sent
    lastMotionTime=now
  }
}
function frame(now){
  requestAnimationFrame(frame)
  if(contextLost)return
  const pad=hardware.poll()
  if(panel==='city'&&!phone.owned&&hardware.pad&&hardware.standard)cityMenu.poll(hardware.pad.buttons)
  steeringBars(now,pad)
  wheelCard.update(now)
  // Only the drawing uses this. The tires follow the steering input.
  if(game?.pose)game.pose.car.handAngle=menu.open?null:phone.hands(performance.now())
  if(phone.connected&&game)phoneKerb=Math.max(phoneKerb,game.car.kerbLoad)
  const readAt=performance.now()
  if(last&&now>last&&now-last<40)phone.input.frame+=.15*(now-last-phone.input.frame)
  phone.watch(readAt,mode==='drive'&&!menu.open&&!ai?.finish)
  phone.update(readAt,phoneState)
  phoneMenu.update(now,phone.connected?phone.seat.phone||'phone':'')
  // Online races carry on without the phone, as they do without a window.
  if(phone.dropped(readAt)&&mode==='drive'&&!menu.open&&!race.active&&!ai?.finish){
    openPanel('pause')
    wheelCard.warn(true)
    notify('Controller disconnected · Reconnect or use desktop controls',4)
  }
  if(mode==='garage'){
    if(resizePending&&panel!=='cars')resize()
    if(dirty&&panel!=='cars')dirty=studio.draw((now-last)*.001,reducedMotion.matches||menu.open,game.car.spec)
  }else if(mode==='replay'){
    if(dirty||viewer.needsFrame){
      if(resizePending)resize()
      dirty=false
      beginFrame()
      viewer.draw(last?Math.min(.25,(now-last)*.001):0)
      game.renderScene()
      monitor(now)
    }else if(lastSample)resetMeter()
  }else if(mode==='drive'&&(!menu.open||race.active||ai?.finish)){
    // Resizing clears the canvas. Apply the monitor's decision immediately
    // before drawing, never after presenting a frame or during a pause.
    if(resizePending)resize()
    // Consume short frame stalls as fixed ticks so they don't slow the lap.
    // Limit catch-up after a longer interruption or a suspended browser.
    const elapsed=last?(now-last)*.001:0
    let dt=Math.min(.25,elapsed)
    if(intro){
      // Neither the rolling start nor the AI grid advances under the
      // flyover. Pausing freezes both the shot and its switch cues.
      if(!reducedMotion.matches&&intro.time+elapsed<introSeconds){
        drawIntro(elapsed)
        last=now
        return
      }
      closeIntro()
      driveNotice()
      dt=0
    }
    // Online menus keep simulating with all controls released, in either gear.
    const input=menu.open?{}:ticks(pad,performance.now())
    beginFrame()
    if(race.active&&prefs.diagnostics)motionRate(now)
    if(race.active)race.step(now,dt,input)
    else if(ai)ai.step(dt,input)
    else game.step(dt,input)
    const crossed=ai?.finish||race.active&&race.finish
    const finished=crossed||race.active&&race.leaveReason
    if(finished&&menu.open&&panel!=='ai')closeAll()
    if(finished||menu.open||game.trial.water)cameraControls.clear()
    else cameraControls.update(dt,held,phone.owned?phoneRear:pad.lookBehind)
    if(crossed){
      if(!finishShot){
        finishShot=new RaceFinish(game)
        hudPanel.classList.add('finished')
        // The crossing frame already advanced the car and its effects.
        finishShot.frame(innerWidth,innerHeight,game.car.yaw)
      }else finishShot.step(dt,innerWidth,innerHeight)
    }
    if(cameraControls.behind||cameraControls.look)cameraControls.render(game)
    else if(drivingLine&&!finished){
      // Only the forward view draws guidance. Keep the active camera's rival detail.
      try{
        drivingLine.update(game.trial,world.economy)
        game.render()
      }finally{drivingLine.mesh.visible=false}
    }else game.render()
    if(game.trial.practice?.result){
      drills.complete(game.trial)
      openPanel('drillResult')
    }else if(game.trial.water?.ended)openPanel('water')
    if(finished||game.trial.water||game.trial.practice?.result)carplayPanel.show(false)
    else if(carplayPanel.visible)carplayPanel.update(game.car,world.track,now,'#'+view.mats.Paint.color.getHexString())
    if(now>=nextHud||game.car.limiterPhase>=0){
      if(!finished)hud(now)
      nextHud=now+30
    }
    monitor(now)
  }else{
    if(lastSample)resetMeter()
    if(mode==='drive'&&menu.open&&panel==='pause'&&!race.active&&!document.hidden&&
        (prefs.diagnostics||prefs.frameRate&&pacing.fps<36)){
      const rate=pausedRate.sample(now)
      if(rate){
        const report=pauseReport(pacing.fps,rate,prefs.diagnostics)
        label('pausePace',report)
        el('pausePace').hidden=!report
      }
    }
  }
  last=now
}
let contextLost=false
el('reloadGame').addEventListener('click',()=>location.reload())
el('graphicsRecovery').addEventListener('cancel',event=>event.preventDefault())
canvas.addEventListener('webglcontextlost',event=>{
  event.preventDefault()
  contextLost=true
  clearInputs()
  if(menu.open)menu.close()
  el('graphicsRecovery').hidden=false
  el('graphicsRecovery').showModal()
})
// Static shadow maps and reflection probes cannot reuse the lost textures.
// Re-enter through normal startup and warmup with the saved settings.
canvas.addEventListener('webglcontextrestored',()=>location.reload())
async function init(){
  startLoadingTips()
  // Max already antialiases its own camera. A multisampled canvas here
  // retains another full-size colour and depth buffer behind every frame.
  renderer=new T.WebGLRenderer({canvas,antialias:false,powerPreference:'high-performance'})
  gpu=gpuMeter(renderer.getContext())
  const download=downloadCar(CARS[prefs.car])
  if(prefs.mapDetail==='max'&&!prefs.soloMap){
    // Handle rejection immediately while the scene loads. chooseCar
    // awaits the original promise and owns the usual fallback and retry.
    download.catch(()=>{})
    garageMap=await loadMap(prefs.track,prefs.mapDetail,true,true)
    if(!garageMap)setMapDetail(prefs,'performance')
  }
  studio=showroom(renderer)
  world=createWorld(renderer,prefs.track,garageMap)
  el('mapLoading').hidden=true
  race=new Race(world,openPanel,start,visitTrack,restoreTrack,warmup,showGarage,lobbyCar,nextMatch)
  driver=document.querySelector('#mapbox [data-player]')
  syncMapDetail()
  displayTrack(world.track)
  inputs()
  await chooseCar(prefs.car,download)
  window.addEventListener('hashchange',openInvitation)
  phone.resume()
  if(!menu.open)wheelCard.launch()
  requestAnimationFrame(frame)
}
function openInvitation(){
  if(mode!=='garage'||menu.open)return
  if(location.hash.startsWith('#race='))return action('lobby')
  if(location.hash==='#settings'&&!wheelCard.start.open){
    history.replaceState(history.state,'',location.pathname+location.search)
    return openPanel('settings')
  }
  if(location.hash==='#practice'&&!wheelCard.start.open){
    history.replaceState(history.state,'',location.pathname+location.search)
    return openPanel(prefs.soloMap?'tracks':'drills')
  }
  if(records.enabled&&['#profile','#world'].includes(location.hash)){
    const destination=location.hash.slice(1)
    history.replaceState(history.state,'',location.pathname+location.search)
    openPanel(destination)
  }
}
init().catch(e=>{
  console.error(e)
  clearInterval(loadTipTimer)
  el('loading').classList.add('failed')
  loadingStatus('The game could not start. Check your connection and WebGL 2, then reload the page.')
})

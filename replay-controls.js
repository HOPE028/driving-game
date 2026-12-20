import {Replay} from './replay.js'
import {lapTime} from './session.js'

const el=id=>document.getElementById(id)

// The viewer has its own controls. Neither its camera nor its playback
// rate is written to the driver's preferences.
export function replayControls(exit){
  const laps=el('replayLap'),angle=el('replayCamera'),rate=el('replayRate')
  const seek=el('replaySeek'),play=el('replayPlay')
  let game,clips,replay,ghostVisible,redraw

  function select(){
    redraw=true
    const clip=clips[laps.selectedIndex]
    replay=new Replay(clip,game.car.spec,game.view.wheelCenters,game.world.track)
    el('replayName').textContent=laps.selectedOptions[0].text
    el('replayWeather').textContent=clip.wet?'Rain':'Clear'
    el('replayDuration').textContent=lapTime(clip.duration)
    el('replayInputs').hidden=!clip.telemetry
    el('estimated').hidden=!!clip.telemetry
    seek.max=clip.duration
    game.world.rear.invalidate()
  }
  function jump(seconds){
    redraw=true
    replay.seek(seconds)
    game.world.rear.invalidate()
  }
  function action(name){
    redraw=true
    if(name==='pause')exit()
    if(name==='start')replay.toggle()
    if(name==='camera')angle.selectedIndex=(angle.selectedIndex+1)%angle.length
  }
  laps.onchange=select
  angle.onchange=()=>{redraw=true}
  play.onclick=()=>action('start')
  seek.oninput=()=>{replay.playing=false;jump(seek.valueAsNumber)}
  el('replayBack').onclick=()=>jump(replay.time-5)
  el('replayForward').onclick=()=>jump(replay.time+5)
  el('exitReplay').onclick=exit

  return {
    action,
    keydown(e){
      if(e.code==='Escape'||e.code==='KeyP')action('pause')
      else if(e.code==='KeyC'&&!e.repeat)action('camera')
      else if(e.code==='Space'&&!e.repeat)action('start')
      else if(e.target.matches?.('select'))return
      else if(e.code==='ArrowLeft')jump(replay.time-5)
      else if(e.code==='ArrowRight')jump(replay.time+5)
      else return
      e.preventDefault()
    },
    pause(){replay.playing=false;redraw=true},
    get needsFrame(){return redraw||replay.playing},
    open(driving,recordings){
      game=driving;clips=recordings
      const {world,view,ghost,shadow}=game
      const {wet}=clips[0]
      ghostVisible=ghost.group.visible
      ghost.group.visible=false
      world.tires.visible(false)
      world.scene.add(view.root)
      // Clips have no tire or mirror damage timeline. Clear the visual
      // damage temporarily while keeping the live car's state intact.
      if(game.car.parts)view.showDamage(null)
      view.driving(true);view.cockpit(false)
      view.exhaust?.update(game.fire,game.car,true)
      world.track.setWet(wet);world.weather.set(wet)
      shadow.material.opacity=wet?.54:.76
      el('replayCar').textContent=game.car.spec.name
      laps.replaceChildren()
      for(const [i,clip] of clips.entries()){
        const name=game.trial.drift?(clip===game.trial.lastRecording?'Drift · Previous':'Drift · Current'):
          !clip.lap?'Personal best':'Lap '+clip.lap+(clip===game.trial.lastRecording?' · Last':' · In progress')
        laps.add(new Option(name+(clip.invalid?' · Invalid':''),i))
      }
      laps.hidden=clips.length===1
      el('replayName').hidden=!laps.hidden
      angle.value='trackside';rate.value='1'
      select()
    },
    draw(dt){
      redraw=false
      game.world.camera.aspect=innerWidth/innerHeight
      replay.step(game,angle.value,dt*Number(rate.value))
      const {pose:p,time,playing,clip}=replay
      const label=playing?'Pause':time===clip.duration?'Play again':'Play'
      if(play.ariaLabel!==label){
        play.ariaLabel=label;play.title=label+' (Space)'
        play.querySelector('use').setAttribute('href',playing?'#pause':time===clip.duration?'#reset':'#play')
      }
      seek.value=time
      seek.setAttribute('aria-valuetext',lapTime(time))
      el('replayTime').textContent=lapTime(time)
      el('replaySpeed').textContent=(clip.telemetry?'':'≈ ')+Math.round(p.speed*3.6)
      if(clip.telemetry){
        el('replayGear').textContent=p.gear<0?'R':p.gear
        el('replayGas').style.transform='scaleX('+p.throttle+')'
        el('replayBrake').style.transform='scaleX('+p.brake+')'
      }
    },
    close(){
      const {world,view,ghost,shadow,cockpit,pose:{car,ride}}=game
      world.tires.visible(true)
      ghost.group.visible=ghostVisible
      world.track.setWet(!!car.wetness);world.weather.set(!!car.wetness)
      shadow.material.opacity=car.wetness?.54:.76
      if(game.car.parts)view.showDamage(game.car.parts)
      view.cockpit(cockpit)
      view.exhaust?.update(game.fire,car,cockpit)
      world.rear.invalidate()
      game.drawPose(car,ride,0,cockpit)
      game.liveCamera()
      game=clips=replay=null
    }
  }
}

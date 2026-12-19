// The pop-up head unit. It mirrors the dash screen and works in every
// driving view, with real buttons for keyboards and screen readers.
import {apps,icons,songTime} from './carplay.js'
import {courseName,drawCarPage,drawMap,drawTires,gearLabel,tireState} from './carplay-draw.js'

const svg=path=>`<svg viewBox="0 0 24 24" aria-hidden="true"><path d="${path}"/></svg>`
const cover=song=>`<svg class="cpCover" viewBox="0 0 100 100" aria-hidden="true" style="--a:${song.colors[0]};--b:${song.colors[1]}">${song.art.map(([d,fill])=>`<path d="${d}" fill="${fill}"/>`).join('')}</svg>`
const control=(action,name,icon)=>`<button data-do="${action}" aria-label="${name}" title="${name}">${svg(icon)}</button>`
const controls=`<div class="cpControls">${control('previous','Previous song',icons.previous)}${control('toggle','Play',icons.play)}${control('next','Next song',icons.next)}</div>`
const playing=`<span data-cp="cover"></span><span class="cpTitle"><b data-cp="title"></b><small data-cp="artist"></small></span>`
const seek=`<div class="cpSeek"><input type="range" min="0" max="1000" value="0" aria-label="Song position"><span data-cp="time"></span><span data-cp="length"></span></div>`
const mini=`<div class="cpMini"><button data-do="open" data-value="spootify" aria-label="Open Spootify">${playing}</button>${controls}</div>`

// Each canvas names what it draws, and only the open page is drawn.
const drawings={
  map:(c,box,car,track)=>drawMap(c,box,car,track,{label:false,low:.56}),
  car:(c,box,car,track,paint)=>drawCarPage(c,box,car,paint),
  tires:(c,box,car,track,paint)=>drawTires(c,box,car,paint)
}

// Only the phone wheel passes a dash, as the computer has real gauges.
export class CarplayPanel{
  constructor(root,button,state,dash){
    this.root=root
    this.button=button
    this.state=state
    this.drawings={...drawings,dash}
    root.innerHTML=`
      <div class="cpDock">
        <time data-cp="clock"></time>
        ${dash?`<button data-do="open" data-value="dash" aria-label="Dash" title="Dash" class="cpApp" style="--a:#3a4250;--b:#12161d">${svg(icons.dash)}</button>`:''}
        ${apps.map(app=>`<button data-do="open" data-value="${app.id}" aria-label="${app.name}" title="${app.name}" class="cpApp" style="--a:${app.colors[0]};--b:${app.colors[1]}">${svg(app.icon)}</button>`).join('')}
        <button data-do="home" aria-label="Home" title="Home" class="cpHomeButton">${svg(icons.home)}</button>
        <button data-do="close" class="cpClose" aria-label="Close in-car apps" title="Close (Esc)">${svg('M6 4.5 12 10.5 18 4.5 19.5 6 13.5 12 19.5 18 18 19.5 12 13.5 6 19.5 4.5 18 10.5 12 4.5 6z')}</button>
      </div>
      <div class="cpMain">
        <section data-app="home" class="cpHome" aria-label="Home">
          <button data-do="open" data-value="maps" aria-label="Open Maps"><canvas data-draw="map"></canvas><b data-cp="course"></b></button>
          <div class="cpNow"><button data-do="open" data-value="spootify" aria-label="Open Spootify">${playing}</button>${seek}${controls}</div>
          <button data-do="open" data-value="car" aria-label="Open Car" class="cpTires"><canvas data-draw="tires"></canvas></button>
        </section>
        <section data-app="spootify" class="cpMusic" aria-label="Spootify">
          <div class="cpPlayer">
            ${playing}
            ${seek}
            <div class="cpRow">${control('shuffle','Shuffle',icons.shuffle)}${controls}</div>
          </div>
          <ol class="cpSongs"></ol>
        </section>
        <section data-app="maps" class="cpMaps" aria-label="Maps"><canvas data-draw="map" role="img" aria-label="Course map"></canvas><b data-cp="course"></b>${mini}</section>
        <section data-app="car" class="cpCar" aria-label="Car"><canvas data-draw="car" role="img"></canvas>${mini}</section>
        ${dash?'<section data-app="dash" aria-label="Dash"><canvas data-draw="dash" role="img" aria-label="Dash"></canvas></section>':''}
        <p class="cpStatus" role="status"></p>
      </div>`
    this.pages=[...root.querySelectorAll('[data-app]')]
    this.seeks=[...root.querySelectorAll('input')]
    this.status=root.querySelector('.cpStatus')
    this.carCanvas=root.querySelector('[data-draw=car]')
    const list=root.querySelector('ol')
    this.rows=state.songs.map((song,i)=>{
      const row=document.createElement('li'),b=document.createElement('button')
      b.dataset.do='song';b.dataset.value=i
      b.innerHTML=cover(song)+`<span class="cpTitle"><b></b><small></small></span><time>${songTime(song.seconds)}</time>`
      b.querySelector('b').textContent=song.title
      b.querySelector('small').textContent=song.artist
      row.append(b);list.append(row)
      return b
    })
    root.onclick=e=>{
      const b=e.target.closest('[data-do]')
      if(!b)return
      const {do:action,value}=b.dataset
      if(action==='close')this.show(false)
      else state.dispatch(action,action==='song'?Number(value):value)
      // After a click, Space must still pull the handbrake. Keyboard users
      // keep their place because their clicks carry no detail count.
      if(e.detail)b.blur()
    }
    for(const seek of this.seeks){
      seek.oninput=()=>{this.dragging=true;this.times(seek.value/1000*state.duration)}
      seek.onchange=()=>{
        this.dragging=false
        state.dispatch('seek',seek.value/1000)
      }
      seek.onpointerup=seek.onpointercancel=()=>{this.dragging=false;seek.blur()}
    }
    state.listen(()=>{if(this.visible)this.refresh()})
  }
  get visible(){return !this.root.hidden}
  show(active){
    if(this.visible===active)return
    const held=this.root.contains(document.activeElement)
    if(!active&&held)document.activeElement.blur()
    this.root.hidden=!active
    this.button.setAttribute('aria-expanded',active)
    this.dragging=false
    this.next=0
    if(active)this.refresh()
  }
  set(name,value){
    for(const node of this.root.querySelectorAll(`[data-cp="${name}"]`))
      if(node.textContent!==value)node.textContent=value
  }
  times(position){
    const {duration}=this.state
    this.set('time',songTime(position))
    this.set('length',songTime(duration))
    this.root.style.setProperty('--level',100*Math.min(1,position/duration)+'%')
    for(const seek of this.seeks)seek.setAttribute('aria-valuetext',songTime(position)+' of '+songTime(duration))
  }
  refresh(){
    const {root,state}=this,{song}=state
    for(const page of this.pages)page.hidden=page.dataset.app!==state.app
    for(const b of root.querySelectorAll('.cpDock button')){
      const on=b.dataset.do==='home'?state.app==='home':b.dataset.value===state.app
      if(on)b.setAttribute('aria-current','page')
      else b.removeAttribute('aria-current')
    }
    this.rows.forEach((row,i)=>{
      if(i===state.index)row.setAttribute('aria-current','true')
      else row.removeAttribute('aria-current')
    })
    if(this.shown!==song){
      this.shown=song
      root.style.setProperty('--song',song.tint)
      for(const node of root.querySelectorAll('[data-cp=cover]'))node.innerHTML=cover(song)
    }
    this.set('title',song.title)
    this.set('artist',state.notice||song.artist)
    if(this.status.textContent!==state.notice)this.status.textContent=state.notice
    for(const play of root.querySelectorAll('[data-do=toggle]')){
      play.title=play.ariaLabel=state.playing?'Pause':'Play'
      play.querySelector('path').setAttribute('d',state.playing?icons.pause:icons.play)
    }
    root.querySelector('[data-do=shuffle]').setAttribute('aria-pressed',state.shuffle)
    this.next=this.slow=0
  }
  // Called once per driving frame while open. Gauges refresh at about 30 Hz
  // and everything else ten times a second.
  update(car,track,now,paint){
    if(!this.visible||now<this.next)return
    this.next=now+30
    const {state}=this,page=this.pages.find(page=>!page.hidden)
    for(const canvas of page.querySelectorAll('canvas')){
      const ratio=Math.min(devicePixelRatio,2),{clientWidth,clientHeight}=canvas
      const w=Math.round(clientWidth*ratio),h=Math.round(clientHeight*ratio)
      if(!w||!h)continue
      if(canvas.width!==w||canvas.height!==h){canvas.width=w;canvas.height=h}
      const c=canvas.getContext('2d')
      c.setTransform(ratio,0,0,ratio,0,0)
      c.clearRect(0,0,clientWidth,clientHeight)
      this.drawings[canvas.dataset.draw](c,{x:0,y:0,w:clientWidth,h:clientHeight},car,track,paint)
    }
    if(now<this.slow)return
    this.slow=now+100
    this.set('clock',new Date().toLocaleTimeString([],{hour:'numeric',minute:'2-digit'}).replace(/\s?[AP]M$/i,''))
    this.set('course',courseName(track))
    if(state.app==='car')this.carCanvas.ariaLabel=`Gear ${gearLabel(car)}. Front tires ${tireState(car.frontTemp)}, rear tires ${tireState(car.rearTemp)}. Damage ${Math.round(100*(car.damage??0))}%.`
    if(!this.dragging){
      const value=Math.round(1000*Math.min(1,state.position/state.duration))
      for(const seek of this.seeks)if(seek.valueAsNumber!==value)seek.value=value
      this.times(state.position)
    }
  }
}

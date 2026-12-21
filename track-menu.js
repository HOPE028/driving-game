import {layoutFor} from './layout.js'
import {streetPath,scenicPath,boundsFor,districtsFor,districtFor,layoutForDistrict} from './city-starts.js'
import {corridors} from './gotham-freeways.js'
import {maps,mapInfo,formatLength,driftCourse,tourCourse} from './tracks.js'
import {outline,skyline} from './track-art.js'
import {padRadius} from './drift-layout.js'

const el=id=>document.getElementById(id)
const gameTitle=document.title

export function showMapTitle(id){
  document.title=gameTitle+' · '+mapInfo(id).name
}

export function showTracks(id,racing){
  el('mapsTitle').textContent=racing?'Choose a track':'Choose a map'
  for(const node of document.querySelectorAll('#tracksPanel [data-solo]'))node.hidden=racing
  for(const card of el('trackOptions').querySelectorAll('[data-circuit]')){
    card.setAttribute('aria-pressed',card.dataset.circuit===id)
  }
  focusTrack(el('trackOptions').querySelector('[aria-pressed="true"]'))
}

export function focusTrack(button){
  button.focus({preventScroll:true})
  button.scrollIntoView({block:'nearest'})
}

// Follow the rendered rows so navigation also works after rotating a phone.
function moveFocus(event){
  const {key,target,currentTarget}=event
  if(event.altKey||event.ctrlKey||event.metaKey||!target.matches('[data-circuit]'))return
  const cards=[...currentTarget.querySelectorAll('section:not([hidden]) [data-circuit]')]
  const index=cards.indexOf(target)
  let next
  if(key==='Home')next=cards[0]
  else if(key==='End')next=cards.at(-1)
  else if(key==='ArrowLeft')next=cards[index-1]
  else if(key==='ArrowRight')next=cards[index+1]
  else if(key==='ArrowUp'||key==='ArrowDown'){
    const step=key==='ArrowUp'?-1:1
    for(let i=index+step;cards[i];i+=step){
      const card=cards[i]
      if(card.offsetTop===target.offsetTop)continue
      if(next&&card.offsetTop!==next.offsetTop)break
      if(!next||Math.abs(card.offsetLeft-target.offsetLeft)<Math.abs(next.offsetLeft-target.offsetLeft))next=card
    }
  }else return
  event.preventDefault()
  if(next)focusTrack(next)
}

export function setupTracks(select){
  const groups=new Map(),options=el('trackOptions')
  options.addEventListener('keydown',moveFocus)
  for(const info of maps){
    const city=tourCourse(info.id)
    if(!groups.has(info.group)){
      const section=document.createElement('section')
      section.className='trackGroup'
      section.setAttribute('aria-label',info.group)
      const title=document.createElement('h3')
      title.textContent=info.group
      section.append(title)
      groups.set(info.group,section)
      options.append(section)
      const jump=document.createElement('button')
      if(city||info===driftCourse){
        section.dataset.solo=jump.dataset.solo=''
      }
      if(city)section.classList.add('cityGroup')
      jump.textContent=info.group
      jump.onclick=()=>focusTrack(section.querySelector('[data-circuit]'))
      el('trackJumps').append(jump)
    }
    const starts=city&&districtsFor(info.id)
    const track=city?layoutForDistrict(starts[0].id):layoutFor(info.id)
    const specs=city?'Free roam · '+starts.length+' districts':
      info.layout+' · '+formatLength(track.length)
    const button=document.createElement('button')
    button.dataset.circuit=info.id
    button.innerHTML=`
      <span class="landscape">
        <svg class="skyline" aria-hidden="true" viewBox="0 0 320 180" preserveAspectRatio="none">${skyline[info.id]??''}</svg>
        <svg class="trackPreview" aria-hidden="true">
          ${city?'':'<use class="lapTrace" href="#route-'+info.id+'"/>'}
          <path id="route-${info.id}" pathLength="100"/>
          <g class="startLine"><polyline/><polyline/></g>
        </svg>
        <span class="nation"><i class="flag" data-track="${info.id}"></i>${info.country}</span>
        <svg class="cardAction" viewBox="0 0 24 24" aria-hidden="true">
          <path class="checked" d="M5 12l5 5 9-10"/><path class="pick" d="m9 5 7 7-7 7"/>
        </svg>
      </span>
      <span class="trackTitle">${info.name}</span>
      <span class="trackSpecs">${specs}</span>
      <span class="trackStyle">${info.character}</span>`
    const svg=button.querySelector('.trackPreview')
    if(city)cityPreview(svg,track)
    else outline(svg,track)
    button.onclick=()=>select(info.id)
    groups.get(info.group).append(button)
  }
}

function cityPreview(svg,layout){
  if(svg.hasAttribute('data-county')===!!layout.county&&svg.hasAttribute('viewBox'))return
  svg.toggleAttribute('data-county',!!layout.county)
  const bounds=boundsFor(layout)
  svg.style.setProperty('--metre',bounds[2]/1024)
  svg.setAttribute('viewBox',bounds.join(' '))
  // Trace the expressways without building the county road network in the garage.
  const lines=layout.county?corridors().map(road=>road.control):layout.routes
  svg.querySelector('path').setAttribute('d',streetPath(layout)+scenicPath(lines))
}

function copyRoute(svg,id){
  const route=el('route-'+id)
  svg.style.setProperty('--metre',route.ownerSVGElement.style.getPropertyValue('--metre'))
  svg.setAttribute('viewBox',route.ownerSVGElement.getAttribute('viewBox'))
  svg.querySelector('path').setAttribute('d',route.getAttribute('d'))
  const lines=route.ownerSVGElement.querySelectorAll('polyline')
  svg.querySelectorAll('.startLine polyline').forEach((line,i)=>line.setAttribute('points',lines[i].getAttribute('points')??''))
}

export function previewTrack(id,layout){
  el('mapLoadingName').textContent=mapInfo(id).name
  if(layout)cityPreview(el('route-'+id).ownerSVGElement,layout)
  copyRoute(el('mapLoading').querySelector('svg'),id)
}

// The garage can select a solo map while the last timed circuit stays
// available for lap records, AI races and multiplayer.
export function displayGarageMap(id,district){
  const info=mapInfo(id),city=tourCourse(id),practice=info===driftCourse
  const savedLayout=layoutForDistrict(district)
  const gotham=savedLayout.id==='gotham'?savedLayout:layoutForDistrict(districtsFor('gotham')[0].id)
  cityPreview(el('route-gotham').ownerSVGElement,gotham)
  const button=el('chooseTrack')
  showMapTitle(id)
  button.ariaLabel='Maps, currently '+info.name
  button.querySelector('.flag').dataset.track=id
  button.querySelector('[data-track-name]').textContent=info.name
  el('trackDetail').textContent=city?districtFor(district).name:info.layout+'  ·  '+formatLength(layoutFor(id).length)
  copyRoute(button.querySelector('.map'),id)
  el('driveLabel').hidden=!!city||practice
  el('modeLabel').hidden=!el('driveLabel').hidden
  el('modeLabel').textContent=city?'Drive City':practice?'Drift':''
  el('detailHeading').textContent=city?'City setup':'Map detail'
}

export function displayTrack(track){
  showMapTitle(track.id)
  const cityCourse=tourCourse(track.id)
  if(cityCourse){
    el('pausePanel').querySelector('[data-track-name]').textContent=cityCourse.name
    return
  }
  const practice=track.id===driftCourse.id
  const info=mapInfo(track.id)
  for(const svg of document.querySelectorAll('#mapbox .map,#timesPanel .map'))outline(svg,track)
  if(practice)el('padOutline').style.r=padRadius+'px'
  for(const flag of document.querySelectorAll('#timesPanel .flag'))flag.dataset.track=track.id
  for(const node of document.querySelectorAll('#menu [data-track-name],#replay [data-track-name]'))node.textContent=info.name
  el('lapLength').textContent=track.length
  el('resultTrack').textContent=info.short
}

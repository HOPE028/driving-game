import {layoutFor} from './layout.js'
import {streetPath,scenicPath,boundsFor} from './city-starts.js'
import {tracks,trackInfo,formatLength,driftCourse,tourCourse} from './tracks.js'
import {outline,skyline} from './track-art.js'
import {padRadius} from './drift-layout.js'

const el=id=>document.getElementById(id)
const gameTitle=document.title

export function focusTrack(button=document.querySelector('#trackOptions [aria-pressed="true"]')){
  button.focus({preventScroll:true})
  button.scrollIntoView({block:'nearest'})
}

// Follow the rendered rows so navigation also works after rotating a phone.
function moveFocus(event){
  const {key,target,currentTarget}=event
  if(event.altKey||event.ctrlKey||event.metaKey||!target.matches('[data-circuit]'))return
  const cards=[...currentTarget.querySelectorAll('[data-circuit]')]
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
  for(const info of tracks){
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
      jump.textContent=info.group
      jump.onclick=()=>focusTrack(section.querySelector('[data-circuit]'))
      el('trackJumps').append(jump)
    }
    const track=layoutFor(info.id)
    const button=document.createElement('button')
    button.dataset.circuit=info.id
    button.innerHTML=`
      <span class="landscape">
        <svg class="skyline" aria-hidden="true" viewBox="0 0 320 180" preserveAspectRatio="none">${skyline[info.id]??''}</svg>
        <svg class="trackPreview" aria-hidden="true">
          <use class="lapTrace" href="#route-${info.id}"/>
          <path id="route-${info.id}" pathLength="100"/>
          <g class="startLine"><polyline/><polyline/></g>
        </svg>
        <span class="nation"><i class="flag" data-track="${info.id}"></i>${info.country}</span>
        <svg class="checked" viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12l5 5 9-10"/></svg>
      </span>
      <span class="trackTitle">${info.name}</span>
      <span class="trackSpecs">${info.layout} &nbsp;·&nbsp; ${formatLength(track.length)}</span>
      <span class="trackStyle">${info.character}</span>`
    outline(button.querySelector('.trackPreview'),track)
    button.onclick=()=>select(info.id)
    groups.get(info.group).append(button)
  }
}

export function previewTrack(id){
  const svg=el('mapLoading').querySelector('svg')
  const cityCourse=tourCourse(id)
  if(cityCourse){
    const city=layoutFor(id)
    el('mapLoadingName').textContent=cityCourse.name
    svg.style.setProperty('--metre',1.85)
    svg.setAttribute('viewBox',boundsFor(city).join(' '))
    svg.querySelector('path').setAttribute('d',streetPath(city)+scenicPath(city.routes))
    return
  }
  const info=id===driftCourse.id?driftCourse:trackInfo(id)
  el('mapLoadingName').textContent=info.name
  if(id===driftCourse.id)return outline(svg,layoutFor(id))
  const route=el('route-'+id)
  svg.style.setProperty('--metre',route.ownerSVGElement.style.getPropertyValue('--metre'))
  svg.setAttribute('viewBox',route.ownerSVGElement.getAttribute('viewBox'))
  svg.querySelector('path').setAttribute('d',route.getAttribute('d'))
}

export function displayTrack(track){
  const cityCourse=tourCourse(track.id)
  if(cityCourse){
    document.title=gameTitle+' · '+cityCourse.name
    el('pausePanel').querySelector('[data-track-name]').textContent=cityCourse.name
    return
  }
  const practice=track.id===driftCourse.id
  const info=practice?driftCourse:trackInfo(track.id)
  document.title=gameTitle+' · '+info.name
  for(const svg of document.querySelectorAll('.map'))outline(svg,track)
  if(practice)el('padOutline').style.r=padRadius+'px'
  for(const flag of document.querySelectorAll('#chooseTrack .flag,#timesPanel .flag'))flag.dataset.track=track.id
  for(const node of document.querySelectorAll('[data-track-name]'))node.textContent=info.name
  for(const b of document.querySelectorAll('#trackOptions [data-circuit]'))b.setAttribute('aria-pressed',b.dataset.circuit===track.id)
  el('chooseTrack').ariaLabel='Change track, currently '+info.name
  el('trackDetail').textContent=info.layout+'  ·  '+formatLength(track.length)
  el('lapLength').textContent=track.length
  el('resultTrack').textContent=info.short
}

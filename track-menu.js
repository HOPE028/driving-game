import {layoutFor} from './layout.js'
import {tracks,trackInfo,formatLength,driftCourse} from './tracks.js'
import {padRadius} from './drift-layout.js'

const el=id=>document.getElementById(id)
const gameTitle=document.title

// Keep the live markers in metres, even when switching to much longer circuits.
function outline(svg,track){
  const points=track.centerline.map(p=>[-p.z,p.x])
  const xs=points.map(p=>p[0]),ys=points.map(p=>p[1])
  const l=Math.min(...xs),t=Math.min(...ys)
  const w=Math.max(...xs)-l,h=Math.max(...ys)-t
  const unit=Math.max(w,h)/550,pad=unit*50
  svg.style.setProperty('--metre',unit)
  svg.setAttribute('viewBox',[l-pad,t-pad,w+2*pad,h+2*pad].join(' '))
  const route='M'+points.map(p=>p.map(v=>v.toFixed(1)).join(',')).join(' ')+'Z'
  for(const path of svg.querySelectorAll('path'))path.setAttribute('d',route)
}

// The route cards use inline landscapes. Only the selected track builds
// 3D scenery and full-size textures.
const skyline={
  tsukuba:`<path fill="#4a637b" d="M0 147L51 131 60 132 105 106 116 107 148 87 162 96 175 97 215 125 239 121 320 142V200H0Z"/>
    <path fill="#9eb8c7" d="M105 106L116 107 148 87 162 96 175 97 192 109 169 101 173 106 151 96 140 100 144 94 120 109Z"/>
    <path d="M0 140L31 141V128H56V136H101L129 143 189 136 242 139V103H245V137H266V131H300V140H320V200H0Z"/>
    <path d="M236 108V99H251V108ZM241 98V90H246V98Z"/>`,
  monza:`<path fill="#435c54" d="M0 114Q37 97 80 121Q87 106 120 126Q141 105 189 121Q211 88 263 102Q287 81 320 96V200H0Z"/>
    <path d="M0 109Q15 94 39 110Q59 107 62 119Q91 114 95 132Q114 121 127 138Q158 123 177 133Q211 112 245 134Q263 113 277 128Q290 114 320 117V200H0Z"/>
    <path d="M0 91L319 158V167L0 101ZM34 100H41V154H34ZM96 114H101V151H96ZM162 127H167V149H162Z"/>`,
  bahrain:`<path fill="#ba785d" d="M0 119Q41 139 99 126T217 123T320 118V200H0Z"/>
    <path d="M0 128Q82 120 160 140T320 119V200H0ZM244 135L242 92 235 86 246 86 248 71 249 86H260L262 69 263 86H275L269 92 267 135Z"/>
    <path stroke="#b27459" stroke-width="2" d="M240 96H271M240 103H271M240 110H271M240 117H271M240 124H271"/>`,
  eifel:`<path fill="#527573" d="M0 83Q24 72 59 94T139 113Q166 100 187 108Q212 117 247 94T320 77V180H0Z"/>
    <path fill="#2d5152" d="M0 127Q52 96 113 121T210 122Q242 112 265 108L269 88H272V82H275V88H283V69H281V65H296V69H294V87H301V82H304V88H307V103L320 102V180H0Z"/>
    <path d="M0 120L8 91L14 119L24 82L33 120L41 100L48 129L55 110L65 141Q153 175 224 144L231 119L237 134L244 108L252 132L263 97L270 125L276 111L285 138L297 92L307 124L316 88L320 107V180H0Z"/>`
}
export function setupTracks(select){
  for(const info of tracks){
    const track=layoutFor(info.id)
    const button=document.createElement('button')
    button.dataset.circuit=info.id
    button.innerHTML=`
      <span class="landscape">
        <svg class="skyline" aria-hidden="true" viewBox="0 0 320 180" preserveAspectRatio="none">${skyline[info.id]}</svg>
        <svg class="trackPreview" aria-hidden="true">
          <use class="lapTrace" href="#route-${info.id}"/>
          <path id="route-${info.id}" pathLength="100"/><circle/>
        </svg>
        <span class="nation"><i class="flag" data-track="${info.id}"></i>${info.country}</span>
        <svg class="checked" viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12l5 5 9-10"/></svg>
      </span>
      <span class="trackTitle">${info.name}</span>
      <span class="trackSpecs">${info.layout} &nbsp;·&nbsp; ${formatLength(track.length)}</span>
      <span class="trackStyle">${info.character}</span>`
    outline(button.querySelector('.trackPreview'),track)
    button.onclick=()=>select(info.id)
    el('trackOptions').append(button)
  }
}

export function displayTrack(track){
  const practice=track.id===driftCourse.id
  const info=practice?driftCourse:trackInfo(track.id)
  document.title=gameTitle+' · '+info.name
  for(const svg of document.querySelectorAll('.map'))outline(svg,track)
  if(practice)el('padOutline').style.r=padRadius+'px'
  for(const flag of document.querySelectorAll('#chooseTrack .flag,#timesPanel .flag'))flag.dataset.track=track.id
  for(const node of document.querySelectorAll('[data-track-name]'))node.textContent=info.name
  for(const b of el('trackOptions').children)b.setAttribute('aria-pressed',b.dataset.circuit===track.id)
  el('chooseTrack').ariaLabel='Change circuit, currently '+info.name
  el('trackDetail').textContent=info.layout+'  ·  '+formatLength(track.length)
  el('lapLength').textContent=track.length
  el('resultTrack').textContent=info.short
}

import {layoutFor} from './layout.js'
import {tracks,trackInfo,formatLength,driftCourse,mapStart} from './tracks.js'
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
  const line=mapStart(track,unit*31).join(' ')
  for(const stroke of svg.querySelectorAll('.startLine polyline'))stroke.setAttribute('points',line)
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
    <path d="M0 120L8 91L14 119L24 82L33 120L41 100L48 129L55 110L65 141Q153 175 224 144L231 119L237 134L244 108L252 132L263 97L270 125L276 111L285 138L297 92L307 124L316 88L320 107V180H0Z"/>`,
  monaco:`<path fill="#4d879c" d="M0 102L43 79L63 83L93 64L128 110L169 120L207 101L243 110L276 88L320 95V142H0Z"/>
    <path fill="#d39a82" d="M0 133V105H25V110H34V91H54V131H68V115H97V119H107V108H121V135H195V131H224V108H243V118H252V105H274V87H299V121H320V143Z"/>
    <path d="M0 141V112H15V120H22V99H27Q27 90 32 90L34 76L36 90Q41 90 41 99H45V115H62V99H66Q67 90 72 90L74 76L76 90Q81 90 81 99H85V126H101V137H176V142ZM207 140H320V116H301V129H290V112H262V133H243Z"/>
    <path fill="#fff7e4" d="M207 146H291L276 154H213ZM217 145V139H267L278 145ZM228 137V132H257L263 137ZM240 131V111L242 131ZM105 151H163L158 155H109ZM129 148V108L150 148ZM126 148H114L126 120Z"/>
    <path stroke="#ffe8d8" opacity=".6" d="M44 147H89M175 150H201M221 159H267M109 161H140M63 154H90M248 163H290"/>`,
  mesa:`<path fill="#c96e51" d="M0 82H59L62 93H78L86 116L128 132L191 125L213 114L218 81H225L228 72H258L260 84H266L270 116L320 97V180H0Z"/>
    <path fill="#95413a" d="M0 56H31L35 66H44L50 103L60 108L64 116L130 140L243 129L274 112L283 69H299L302 61H320V180H0Z"/>
    <path fill="#552738" d="M0 95H35L42 108L56 118L76 125L128 153L211 145L268 128L291 119L298 92L320 83V180H0Z"/>
    <path d="M0 116Q41 123 93 148T212 152L282 138L320 119V180H0Z"/>`,
  kelo:`<path fill="#dfeef7" d="M0 100Q37 77 88 99T179 102L238 84Q280 68 320 89V180H0Z"/>
    <path fill="#7394ad" d="M0 122Q50 78 107 113T211 117Q271 90 320 100V180H0Z"/>
    <path fill="#30516b" d="M0 97L12 66L23 102L33 91L47 121L61 76L76 125L87 103L98 129L202 142L219 109L227 119L237 91L250 124L268 75L287 115L304 82L320 110V180H0Z"/>
    <path fill="#bdd6e8" d="M0 134Q47 113 134 135T320 121V180H0Z"/>
    <path d="M0 108L12 82L9 93L28 52L44 99L38 92L53 121L44 115L57 143L80 151L88 124L98 153L136 169L249 143L268 98L277 125L302 46L316 91L310 85L320 104V180H0Z"/>`
}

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

export function displayTrack(track){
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

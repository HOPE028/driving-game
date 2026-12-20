import {CARS,garageCars} from './cars.js'

const el=id=>document.getElementById(id)
const number=n=>String(n).padStart(2,'0')

// The garage button holds the loaded index. Browsing only changes this
// panel's picture and caption, even when an arrow wraps around the fleet.
export function setupCarMenu(open,select){
  const picker=document.querySelector('.picker'),cars=el('cars')
  const preview=el('carPreview'),options=el('carOptions')
  const currentIndex=()=>garageCars.indexOf(CARS[Number(cars.value)])
  const load=i=>select(CARS.indexOf(garageCars[i]))
  let index
  const cards=garageCars.map((spec,i)=>{
    const button=document.createElement('button')
    button.dataset.car=spec.id
    button.ariaLabel=spec.name
    const image=new Image()
    image.alt=''
    image.draggable=false
    button.append(image,spec.displayName)
    button.onpointermove=e=>{
      if(e.pointerType==='mouse'&&index!==i)show(i,false)
    }
    button.onfocus=()=>show(i,false)
    button.onclick=()=>load(i)
    options.append(button)
    return button
  })

  function reveal(){
    cards[index].scrollIntoView({block:'nearest',inline:'nearest'})
  }
  function show(i,scroll=true){
    cards[index]?.classList.remove('previewing')
    index=(i+garageCars.length)%garageCars.length
    const card=cards[index],spec=garageCars[index]
    card.classList.add('previewing')
    if(scroll)reveal()
    const image=card.firstElementChild.cloneNode()
    image.onerror=()=>image.replaceWith('Preview unavailable')
    el('previewArt').replaceChildren(image)
    el('previewNumber').textContent=number(index+1)+' / '+number(cards.length)
    el('previewName').textContent=spec.name
    el('previewSpecs').textContent=[spec.year,spec.horsepower+' HP',spec.drivetrain,
      (spec.topSpeedLabel??spec.topSpeedKph)+' km/h'].join('   ·   ')
    const current=index===currentIndex()
    preview.classList.toggle('current',current)
    el('previewAction').textContent=current?'Keep car':'Load car'
  }
  function fill(){
    const current=currentIndex()
    for(const [i,card] of cards.entries()){
      card.ariaCurrent=String(i===current)
      const image=card.firstElementChild
      if(!image.src)image.src=garageCars[i].preview??'./previews/'+card.dataset.car+'.webp'
    }
  }
  function browse(offset){
    fill()
    open()
    show(currentIndex()+offset)
    preview.focus()
  }
  picker.hidden=garageCars.length===1
  cars.onclick=()=>browse(0)
  el('prevCar').onclick=()=>browse(-1)
  el('nextCar').onclick=()=>browse(1)
  picker.onkeydown=e=>{
    if(e.altKey||e.ctrlKey||e.metaKey)return
    if(e.key===' '||e.key==='Enter')e.stopPropagation()
    if(e.key==='ArrowLeft'||e.key==='ArrowRight'){
      e.preventDefault()
      browse(e.key==='ArrowLeft'?-1:1)
    }
  }
  preview.onclick=()=>load(index)
  el('prevPreview').onclick=()=>show(index-1)
  el('nextPreview').onclick=()=>show(index+1)
  window.addEventListener('resize',()=>{if(options.clientWidth)reveal()})
  el('carsPanel').onkeydown=e=>{
    if(e.altKey||e.ctrlKey||e.metaKey)return
    if(e.key==='ArrowLeft')show(index-1)
    else if(e.key==='ArrowRight')show(index+1)
    else if(e.key==='Home')show(0)
    else if(e.key==='End')show(cards.length-1)
    else return
    e.preventDefault()
    preview.focus()
  }
  // Follow a driver who is browsing on their phone.
  return i=>{
    fill()
    if(el('carsPanel').hidden||!el('menu').open)open()
    show(garageCars.indexOf(CARS[i]))
  }
}

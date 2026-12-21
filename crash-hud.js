import {damageStage} from './crash-damage.js'

const el=id=>document.getElementById(id)
const stages=['good','damaged','critical','failed']
const names=['Engine','Drivetrain','Front right tire','Front left tire','Rear right tire','Rear left tire',
  'Left side','Right side','Left mirror','Right mirror']

// The diagram is a single condition indicator. Expose the same information
// to assistive technology without duplicating it in a list on the screen.
export function crashHud(){
  const panel=el('crashHud'),map=el('partMap'),repair=el('repairCar')
  const reset=document.querySelector('#hud nav [data-action=reset]')
  const zones=['engine','rear','FR','FL','RR','RL','left','right','mirrorL','mirrorR']
    .map(name=>map.querySelector('[data-zone="'+name+'"]'))
  function configure(car){
    panel.hidden=!car.parts
    reset.hidden=el('damage').hidden=!!car.parts
  }
  function update(trial){
    const {parts,overturned}=trial.car
    if(!parts)return
    const values=[parts.engine,parts.rear,...parts.tires,...parts.sides,...parts.mirrors]
    let changed=false
    for(let i=0;i<zones.length;i++){
      const stage=String(damageStage(values[i]))
      if(zones[i].dataset.stage!==stage){
        zones[i].dataset.stage=stage
        changed=true
      }
    }
    if(changed){
      const faults=[]
      zones.forEach((zone,i)=>{
        const level=+zone.dataset.stage
        if(level)faults.push(names[i]+' '+stages[level])
      })
      map.setAttribute('aria-label',faults.join(', ')||'Car in good condition')
    }
    const available=trial.duel?trial.canRepairRace:
      !(trial.countdown>0)&&(overturned||damageStage(parts.worst)>=2)
    if(repair.hidden===available)repair.hidden=!available
  }
  return {configure,update}
}

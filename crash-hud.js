import {damageStage,rearEngine} from './crash-damage.js'

const el=id=>document.getElementById(id)
const tireNames=['FR','FL','RR','RL']
const corners=['Front right','Front left','Rear right','Rear left']
const stages=['Good','Warning','Critical','Failed']
const tireStages=['Good','Low','Very low','Blown']
const groups=[
  ['Engine',['engine'],['','Engine trouble','Engine · limp mode','Engine seized']],
  ['Drivetrain',['rear'],['','Drive slipping','Drive · limp mode','Drive failed']],
  ['Tires',tireNames,['','low','very low','blown']],
  ['Sides',['left','right'],['','Body pulling','Side buckled','Side crushed']],
  ['Mirrors',['mirrorL','mirrorR'],['','Mirror loose','Mirror cracked','Mirror lost']]
]

function location(levels,worst){
  if(levels.length===1||levels.every(level=>level===worst))return ''
  if(levels.length===2)return levels[0]===worst?'L':'R'
  const [fr,fl,rr,rl]=levels
  if((fr===worst&&rl===worst)||(fl===worst&&rr===worst))return ''
  if(fr===worst&&rr===worst)return 'R'
  if(fl===worst&&rl===worst)return 'L'
  if(fr===worst&&fl===worst)return 'Front'
  if(rr===worst&&rl===worst)return 'Rear'
  return tireNames[levels.indexOf(worst)]
}

function tireWarning(levels,worst,stage,fault){
  const count=levels.filter(d=>damageStage(d)===stage).length
  return count>1?count+' tires '+fault:corners[levels.indexOf(worst)]+' tire '+fault
}

function stageColor(node,stage){
  if(node.dataset.stage!==String(stage))node.dataset.stage=stage
}

// The diagram shows every contact patch. Each gauge reports the weakest
// part in its row, including which wheel or side needs attention.
export function crashHud(testImpact){
  const panel=el('crashHud'),status=el('crashStatus'),message=el('crashMessage')
  const icon=status.querySelector('use')
  const reset=document.querySelector('#hud nav [data-action=reset]')
  const pause=document.querySelector('#pausePanel [data-action=restart]')
  const pad=el('impactPad'),test=el('testHit'),repair=el('repairCar')
  const rows=groups.map(([name,zones,faults])=>{
    const row=document.createElement('div')
    row.setAttribute('role','group')
    const part=document.createElement('span'),bar=document.createElement('i'),value=document.createElement('b')
    row.append(part,bar,value)
    el('partRows').append(row)
    const sensors=zones.map(zone=>panel.querySelector('[data-zone="'+zone+'"]'))
    return {name,faults,part,bar,value,row,sensors,labels:zones===tireNames?tireStages:stages}
  })
  function expand(open){
    pad.hidden=!open
    test.setAttribute('aria-expanded',open)
  }
  test.onclick=()=>expand(pad.hidden)
  for(const button of pad.querySelectorAll('button')){
    const [x,z]=button.dataset.hit.split(',').map(Number)
    button.onclick=()=>testImpact(x,z)
  }
  function configure(car){
    const active=!!car.parts
    panel.hidden=!active
    if(!active)expand(false)
    pause.hidden=!active
    el('resetLabel').textContent=active?'Reset car nearby':'Restart run'
    reset.title=reset.ariaLabel=active?'Repair and reset nearby (R)':'Reset run (R)'
    el('damage').hidden=active
    el('partMap').classList.toggle('rearEngine',rearEngine(car.spec))
  }
  function update(trial){
    const p=trial.car.parts
    if(!p)return
    const waiting=trial.countdown>0
    if(test.disabled!==waiting)test.disabled=repair.disabled=waiting
    const values=[[p.engine],[p.rear],p.tires,p.sides,p.mirrors]
    let cause='All systems good',severity=0,symbol='#engineIcon'
    for(let i=0;i<rows.length;i++){
      const {name,part,value,row,bar,sensors,faults,labels}=rows[i],levels=values[i]
      for(let j=0;j<levels.length;j++)stageColor(sensors[j],damageStage(levels[j]))
      const worst=Math.max(...levels)
      const stage=damageStage(worst),health=Math.ceil(100*(1-worst))
      const side=stage&&location(levels,worst)
      const label=side?name+' · '+side:name
      if(row.dataset.health!==String(health)||part.textContent!==label||value.textContent!==labels[stage]){
        part.textContent=label
        value.textContent=labels[stage]
        row.dataset.health=health
        bar.style.transform='scaleX('+health/100+')'
        row.setAttribute('aria-label',label+', '+labels[stage]+', '+health+'% health')
      }
      stageColor(row,stage)
      // A lost mirror should never mask a mechanical fault.
      if(stage>severity&&(i!==4||!severity)){
        const tire=levels===p.tires
        cause=tire?tireWarning(levels,worst,stage,faults[stage]):faults[stage]
        symbol=tire?'#tireIcon':'#engineIcon'
        severity=stage
      }
    }
    const disabled=p.disabled
    if(disabled&&!pad.hidden)expand(false)
    if(test.hidden!==disabled){
      test.hidden=disabled
      el('wrecked').hidden=!disabled
      panel.classList.toggle('disabled',disabled)
    }
    if(message.textContent!==cause)message.textContent=cause
    if(icon.getAttribute('href')!==symbol)icon.setAttribute('href',symbol)
    stageColor(status,severity)
  }
  return {configure,update,close:()=>expand(false)}
}

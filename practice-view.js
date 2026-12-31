import * as T from './vendor/three.core.min.js'
import {Attempt,Consistency,CornerSplit,PracticeRecords,awards,medal,drillsFor,practiceKey,prepareLesson,suggestedDrill,timeAt,speedAt,advice} from './corner-practice.js'
import {outline,skyline} from './track-art.js'
import {trackInfo} from './tracks.js'
import {lapTime,stepSize,cadence} from './session.js'

const el=id=>document.getElementById(id)
const clock=ticks=>lapTime(ticks*stepSize)
const number=i=>String(i+1).padStart(2,'0')
function label(id,text){
  const node=el(id)
  if(node.textContent!==text)node.textContent=text
}

function section(track,drill){
  const points=[track.sample(drill.start)]
  for(const p of track.centerline)if(p.s>drill.start&&p.s<drill.end)points.push(p)
  points.push(track.sample(drill.end))
  return points.map(p=>(-p.z).toFixed(1)+','+p.x.toFixed(1)).join(' ')
}

function highlight(track,drill){
  const trace=el('drillTrace')
  trace.setAttribute('points',section(track,drill))
  trace.removeAttribute('hidden')
}

// A single draw for two timing lines, a pair of braking marks and the
// finish boards. Sample the actual elevation and width on both edges.
function gates(track,{drill,coach},hints){
  const positions=[],colors=[],indices=[],tint=new T.Color()
  const white=0xffffff,black=0x101725,mint=0x43ffd0,amber=0xffaa38
  function quad(a,b,c,d,color){
    const j=positions.length/3
    tint.setHex(color)
    positions.push(...a,...b,...c,...d)
    for(let i=0;i<4;i++)colors.push(tint.r,tint.g,tint.b)
    indices.push(j,j+1,j+2,j,j+2,j+3)
  }
  function edge(s,u,h=0){
    const p=track.sample(s),x=u*(p.halfWidth-.12)
    return [p.x+x*p.nx,(p.baseY??0)+.046+h,p.z+x*p.nz]
  }
  function paint(s,w,a,b,color){
    quad(edge(s,a),edge(s,b),edge(s+w,b),edge(s+w,a),color)
  }
  const start=drill.start,end=drill.end
  paint(start-.5,.13,-1,1,mint)
  paint(start,.32,-1,1,mint)
  for(let i=0;i<24;i++)for(let j=0;j<3;j++)
    paint(end+.37*j,.37,i/12-1,(i+1)/12-1,(i+j)%2?black:white)
  for(const side of [-1,1]){
    const near=side*(1-.61/track.sample(end).halfWidth)
    for(let i=0;i<2;i++)for(let j=0;j<8;j++){
      const u=i?(near+side)*.5:near,v=i?side:(near+side)*.5
      quad(edge(end,u,.32*j),edge(end,v,.32*j),edge(end,v,.32*(j+1)),edge(end,u,.32*(j+1)),(i+j)%2?black:white)
    }
    if(hints&&coach.brake!==null)for(let i=0;i<3;i++)
      paint(start+coach.brake-i*1.45,.4,side*(.72+i*.045),side,amber)
  }
  const geometry=new T.BufferGeometry()
  geometry.setAttribute('position',new T.Float32BufferAttribute(positions,3))
  geometry.setAttribute('color',new T.Float32BufferAttribute(colors,3))
  geometry.setIndex(indices)
  const material=new T.MeshBasicMaterial({vertexColors:true,side:T.DoubleSide,
    polygonOffset:true,polygonOffsetFactor:-2,polygonOffsetUnits:-3})
  const mesh=new T.Mesh(geometry,material)
  mesh.name='Corner practice · timing lines'
  return mesh
}

function comparison(run,lesson){
  const {coach,drill}=lesson
  const max=Math.max(...coach.kph,...run.kph,1)
  const distance=el('drillDistance'),cursor=el('drillCursor')
  const apex=drill.apex-drill.start
  distance.max=drill.length
  distance.value=Math.min(apex,Math.floor(run.metres.at(-1)/10))
  distance.oninput=()=>{
    const m=distance.valueAsNumber
    const player=speedAt(run,m),guide=speedAt(coach,m)
    cursor.style.left=100*m/drill.length+'%'
    el('drillPlayerDot').hidden=player===null
    for(const [id,v] of [['Player',player],['Coach',guide]]){
      label('drill'+id+'Speed',v===null?'—':String(v))
      el('drill'+id+'Dot').style.top=100*(102-98*v/max)/104+'%'
    }
    const delta=timeAt(run,m)-timeAt(coach,m)
    const gap=player===null?'—':Math.abs(delta)<.0005?'Even':(delta>0?'+':'')+delta.toFixed(3)+' s'
    label('drillMetres',(m===apex?'Apex · ':'')+m+' m')
    label('drillGap',gap)
    distance.setAttribute('aria-valuetext',m+' metres. Coach '+guide+' km/h. '+
      (player===null?'Outside your run.':'You '+player+' km/h. '+gap))
  }
  distance.oninput()
  const rows=el('drillComparison').tBodies[0].rows
  for(const [i,p] of [run,coach].entries()){
    const points=p.kph.map((v,k)=>(54*p.metres[k]/drill.length).toFixed(1)+','+(102-98*v/max).toFixed(1))
    el(i?'coachRun':'playerRun').setAttribute('points',points.join(' '))
    const cells=rows[i].cells
    cells[1].textContent=p.brake===null?'—':p.brake+' m'
    cells[2].textContent=p.apex===null?'—':p.apex+' km/h'
    cells[3].textContent=p.reason?'—':p.exit+' km/h'
  }
}

export class PracticeView {
  book=new PracticeRecords()
  constructor(begin,watch,hints=true){
    this.hints=hints
    this.begin=begin
    el('drillStart').onclick=()=>this.start()
    el('drillDemo').onclick=()=>{
      this.showGates(this.lesson)
      watch([this.lesson.demo])
    }
    el('drillReplay').onclick=()=>{
      const {trial}=this.game,{lesson}=trial.practice
      const clip=trial.recording()
      if(clip)watch([{...clip,name:'You · '+lesson.drill.name},lesson.demo])
    }
    el('drillNext').onclick=()=>{
      this.choose((this.game.trial.practice.lesson.drill.index+1)%this.drills.length)
      this.start()
    }
  }
  open(game,wet,conditions,station,index){
    const {world:{track},car}=game
    const current=game.trial.practice?.lesson
    const same=this.track===track&&this.car===car&&this.wet===wet
    if(!same){
      this.clear()
      this.game=game
      this.track=track
      this.car=car
      this.wet=wet
      this.drills=drillsFor(track.id)
      this.cache=[]
      if(game.trial.pace?.focus)highlight(track,game.trial.pace.focus.drill)
    }
    // Returning from a demonstration restores the paused car's section.
    this.showGates(current)
    if(!current)this.suggestion=suggestedDrill(game.trial,this.drills)
    const chosen=index??current?.drill.index??this.suggestion?.index??(station!=null?
      this.drills.find(d=>d.end>station)?.index:same?this.lesson?.drill.index:0)??0
    el('drillFlag').dataset.track=track.id
    label('drillSetup',car.spec.name+'  ·  '+conditions)
    label('drillTrack',trackInfo(track.id).name)
    el('drillSky').innerHTML=skyline[track.id]
    outline(el('drillLayout'),track)
    const choices=el('drillChoices')
    choices.replaceChildren()
    for(const {index,name,length} of this.drills){
      const button=document.createElement('button')
      button.innerHTML='<i>'+number(index)+'</i><strong>'+name+'</strong><span>'+length+' m</span>'
      button.onclick=()=>this.choose(index)
      choices.append(button)
    }
    // Only run an extra coach simulation for a section with a saved time.
    // This also regrades existing bests if the car or physics has changed.
    let completed=0
    for(const drill of this.drills){
      const best=this.book.read({key:practiceKey(drill,car,wet),drill})
      if(best||this.cache[drill.index])this.prepare(drill).best=best
      if(best)completed++
    }
    label('drillProgress',completed+' / '+this.drills.length+' clean')
    this.choose(chosen)
    el('drillLoading').hidden=true
    el('drillPicker').hidden=false
    choices.children[chosen].focus({preventScroll:true})
  }
  prepare(drill){
    const {track,car,wet,cache}=this
    const lesson=cache[drill.index]??=prepareLesson(track,car,wet,drill,this.plan)
    this.plan=lesson.plan
    return lesson
  }
  choose(index){
    const {track,drills,cache}=this,drill=drills[index]
    const lesson=this.lesson=this.prepare(drill)
    for(const [i,b] of [...el('drillChoices').children].entries()){
      b.setAttribute('aria-pressed',i===index)
      const record=cache[i]?.best
      if(record){
        const award=medal(cache[i].goals,record.ticks)??'Clear'
        b.dataset.award=award
        b.setAttribute('aria-label',drills[i].name+', '+drills[i].length+' m, '+award+', '+clock(record.ticks))
        b.title=award+' · '+clock(record.ticks)
      }else delete b.dataset.award
    }
    const layout=el('drillLayout')
    layout.querySelector('polyline').setAttribute('points',section(track,drill))
    const unit=Number(layout.style.getPropertyValue('--metre'))
    for(const [i,node] of [...layout.querySelectorAll('circle')].entries()){
      const p=track.sample(i?drill.end:drill.start)
      node.setAttribute('cx',-p.z)
      node.setAttribute('cy',p.x)
      node.setAttribute('r',unit*13)
    }
    const focus=this.suggestion
    const reason=focus?.index===index?'Lap '+focus.lap+' · You lost '+focus.lost.toFixed(3)+' s here against your prior best. ':''
    label('drillFocus',reason)
    label('drillTip',drill.tip)
    for(const [i,award] of awards.entries())label('drill'+award,clock(lesson.goals[i]))
    label('drillBest',lesson.best?clock(lesson.best.ticks):lapTime(Infinity))
  }
  start(lesson=this.lesson){
    this.lesson=lesson
    lesson.best=this.book.read(lesson)
    this.begin(new Attempt(lesson))
  }
  enter(attempt){
    el('drillDistance').oninput=null
    const {lesson,reference}=attempt,{drill}=lesson
    this.streak.begin(lesson.key)
    this.showGates(lesson)
    highlight(this.track,drill)
    label('drillHudName',number(drill.index)+' · '+drill.name)
    label('drillTarget',clock(reference.ticks))
    label('drillReference',attempt.personal?'Your best':'Coach')
    label('lapLength',String(drill.length))
    el('mapbox').querySelector('.distance').ariaLabel='Practice progress in metres'
  }
  follow(trial,drill){
    trial.pace.focus=new CornerSplit(drill)
    highlight(trial.track,drill)
  }
  splitHud(trial,showPace){
    const {pace:{focus},elapsed,distance,lap}=trial
    const {drill,latest,entry}=focus
    const result=latest&&trial.completedTicks*stepSize+elapsed<latest.until
    const active=entry!=null&&focus.lap===lap&&!focus.complete
    const approaching=distance>=drill.start-100&&distance<drill.start&&!active
    const split=el('focusSplit')
    split.hidden=!showPace||trial.approachTicks!==null||trial.invalid||trial.wrong||!(result||active||approaching)
    if(split.hidden)return
    label('focusName',drill.name)
    label('focusTime',result?lapTime(latest.time):active?lapTime(elapsed-entry):Math.ceil(drill.start-distance)+' m')
    const delta=result?latest.delta:null
    const sign=delta<0?'−':'+'
    label('focusGap',delta==null?'':Math.abs(delta)<.0005?'Even with best lap':sign+Math.abs(delta).toFixed(3)+' s vs best lap')
    el('focusGap').className=delta==null||Math.abs(delta)<.0005?'':delta<0?'ahead':'behind'
  }
  hud(trial,showPace){
    const {practice:{lesson,delta},distance}=trial
    label('drillTime',lapTime(trial.elapsed))
    label('progress',String(Math.min(lesson.drill.length,Math.floor(Math.max(0,distance)))))
    const gap=el('drillDelta')
    gap.hidden=!showPace||delta===null
    if(!gap.hidden){
      // Ignore pose interpolation noise inside half a physics tick.
      const even=Math.abs(delta)<stepSize/2
      gap.classList.toggle('ahead',!even&&delta<0)
      gap.classList.toggle('even',even)
      label('drillDelta',even?'0.000':(delta>0?'+':'')+delta.toFixed(3))
    }
    const {brake}=lesson.coach
    const toBrake=brake-distance,toFinish=lesson.drill.length-distance
    const cue=el('drillCue')
    const mark=this.hints&&brake!==null&&toBrake>=-10&&toBrake<=130
    cue.hidden=trial.approachTicks!==null||(!mark&&toFinish>100)
    if(!cue.hidden){
      cue.classList.toggle('braking',mark)
      label('drillCue',mark?'Coach brakes · '+Math.max(0,Math.ceil(toBrake))+' m':'Finish · '+Math.max(0,Math.ceil(toFinish))+' m')
    }
  }
  complete(trial){
    const {practice:attempt}=trial,{lesson,result:run}=attempt
    const {drill,goals}=lesson
    const improved=this.book.save(lesson,run)
    const award=run.reason?null:medal(goals,run.ticks)
    const outcome=el('drillOutcome')
    outcome.dataset.award=award??''
    label('drillResultName',trackInfo(drill.trackId).short+'  /  '+number(drill.index)+'  /  '+drill.name)
    label('drillOutcome',run.reason??award??'Clean run')
    label('drillFinal',run.reason?'':clock(run.ticks))
    const target=goals.findLast(t=>run.ticks>t)
    const change=improved?(attempt.personal?'New personal best':'First clean run'):'Best '+clock(lesson.best?.ticks)
    const gap=target?((run.ticks-target)*stepSize).toFixed(3)+' s to '+medal(goals,target):
      run.ticks===goals[0]?'Matched the gold target':((goals[0]-run.ticks)*stepSize).toFixed(3)+' s ahead of Gold'
    const local=this.book.temporary.has(lesson.key)?' · Session only':''
    label('drillSummary',run.reason?'No time recorded · '+Math.max(0,Math.floor(trial.distance))+' / '+drill.length+' m':
      change+' · '+gap+local)
    const {count,spread,consistent}=this.streak.finish(run)
    const streak=el('drillStreak')
    streak.hidden=!count
    streak.classList.toggle('consistent',consistent)
    for(let i=0;i<3;i++)streak.children[i].classList.toggle('clean',i<count)
    label('drillSpread',count<2?'Aim for 3 within 0.5 s':
      (consistent?'Consistent · ':count+' runs · ')+spread.toFixed(3)+' s spread')
    streak.ariaLabel=count+' of 3 clean runs. '+el('drillSpread').textContent
    label('drillAdvice',advice(run,lesson))
    el('drillGraphs').hidden=trial.ticks<2*cadence
    el('drillReplay').hidden=!trial.canReplay
    if(!el('drillGraphs').hidden)comparison(run,lesson)
  }
  setHints(hints){
    if(this.hints===hints)return
    this.hints=hints
    const lesson=this.onRoad
    if(lesson){
      this.showGates()
      this.showGates(lesson)
    }
  }
  showGates(lesson=null){
    if(this.onRoad===lesson)return
    if(this.gates){
      this.gates.removeFromParent()
      this.gates.material.dispose()
      this.gates.geometry.dispose()
      this.gates=null
    }
    this.onRoad=lesson
    if(lesson){
      this.gates=gates(this.track,lesson,this.hints)
      this.game.world.scene.add(this.gates)
    }
  }
  clear(){
    this.streak=new Consistency()
    el('drillDistance').oninput=null
    el('focusSplit').hidden=true
    this.showGates()
    el('drillTrace').setAttribute('hidden','')
    el('mapbox').querySelector('.distance').ariaLabel='Lap progress in metres'
    this.track=this.game=this.car=this.lesson=this.cache=this.plan=this.suggestion=null
  }
}

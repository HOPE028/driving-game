import {AIField} from './ai-drivers.js'
import {AIView} from './ai-view.js'
import {rankDrivers} from './standings.js'
import {lapTime,stepSize} from './session.js'

const el=id=>document.getElementById(id)
function write(node,text){
  if(node.textContent!==text)node.textContent=text
}

export class AIRace{
  constructor(game,difficulty,contact){
    this.game=game
    this.field=game.field=new AIField(game.trial,difficulty,contact)
    game.world.rival=new AIView(game.world,game.view,game.car.spec,this.field.bots,contact)
    this.order=this.field.entries.slice()
    this.time=-3
    this.nextBoard=0
    this.finish=null

    // Share the race HUD without changing any multiplayer seat bindings.
    this.original=el('rivals').tBodies[0]
    const body=document.createElement('tbody')
    const player=document.querySelector('#mapbox [data-player]')
    for(const driver of this.order){
      const row=driver.row=body.insertRow()
      row.insertCell().className='place'
      const name=document.createElement('th')
      name.scope='row'
      name.textContent=driver.name
      row.append(name)
      row.insertCell()
      row.insertCell()
      if(driver.me)row.className='local'
      else{
        row.style.setProperty('--accent',driver.color)
        const dot=driver.marker=document.createElementNS(player.namespaceURI,'circle')
        dot.style.fill=driver.color
        dot.classList.add('ai-dot')
        player.before(dot)
      }
    }
    this.original.replaceWith(body)
    document.body.classList.add('ai-racing')
    el('aiPosition').hidden=el('rivals').hidden=el('duel').hidden=false
    el('result').hidden=el('rematch').hidden=el('rematchCrashRule').hidden=true
    const laps=game.trial.raceLaps
    write(el('resultLaps'),laps+(laps===1?' lap':' laps')+' · '+difficulty)
    this.standings()
    write(el('countdown'),'3')
  }

  close(){
    this.game.world.rival.dispose()
    this.game.field=this.game.world.rival=null
    for(const bot of this.field.bots)bot.marker.remove()
    el('rivals').tBodies[0].replaceWith(this.original)
    el('aiPosition').hidden=el('rivals').hidden=el('duel').hidden=el('raceAgain').hidden=true
    el('rematchCrashRule').hidden=true
    document.body.classList.remove('ai-racing','ai-results')
  }

  step(dt,input){
    const {game,field}=this
    if(this.finish){
      if(this.remaining){
        // Keep close finishes at race speed until the line falls out of
        // view. Then fill in the remaining results in bounded batches.
        const player=game.shot.car
        if(player.speed>0&&player.suspension.road.s<22){
          game.accumulator+=dt
          while(game.accumulator>=stepSize){
            if(game.accumulator<2*stepSize)game.world.rival.capture()
            field.step()
            game.accumulator-=stepSize
          }
          game.world.rival.update(player,game.accumulator/stepSize)
        }else for(let i=0;i<32;i++)field.step()
        if(field.bots.filter(b=>!b.finish).length!==this.remaining)this.results()
      }
      return
    }
    // Offline races pause with the game, including during the countdown.
    this.time+=dt
    write(el('countdown'),this.time<0?String(Math.ceil(-this.time)):this.time<.85?'GO':'')
    if(this.time>=0)game.trial.running=true
    game.step(Math.max(0,Math.min(dt,this.time)),input)
    if(game.trial.raceFinished){
      this.finish=field.local.finish={elapsed:game.trial.raceElapsed,invalid:game.trial.raceInvalid}
      this.results()
    }else if(this.time>=this.nextBoard){
      this.nextBoard=this.time+.1
      this.standings()
    }
  }

  standings(){
    for(const driver of this.order){
      driver.speed=Math.round(driver.car.speed*3.6)
      driver.distance=driver.trial.raceDistance
      driver.invalid=driver.trial.raceInvalid
      if(!driver.me){
        const dot=driver.marker
        if(driver.finish)dot.remove()
        else{
          dot.setAttribute('cx',Math.round(-driver.car.z))
          dot.setAttribute('cy',Math.round(driver.car.x))
        }
      }
    }
    rankDrivers(this.order)
    const local=this.field.local
    write(el('aiPosition'),local.invalid?'INV':'P'+local.place+' / '+this.order.length)
    const table=el('rivals').tBodies[0]
    const first=Math.max(0,Math.min(this.order.length-3,this.order.indexOf(local)-1))
    for(let i=0;i<this.order.length;i++){
      const {row,place,speed,gap,invalid,finish}=this.order[i]
      if(table.rows[i]!==row)table.insertBefore(row,table.rows[i])
      row.classList.toggle('out',!!invalid)
      row.classList.toggle('distant',i<first||i>first+2)
      write(row.cells[0],String(place))
      write(row.cells[2],finish?'–':String(speed))
      write(row.cells[3],gap)
    }
  }

  results(){
    this.standings()
    const {local,bots}=this.field
    this.remaining=bots.filter(b=>!b.finish).length
    document.body.classList.add('ai-results')
    el('rivals').hidden=true
    el('result').hidden=el('raceAgain').hidden=false
    // Later finishers redraw the standings. Keep the driver's choice for
    // the next grid even if another car crosses the line while editing.
    if(el('rematchCrashRule').hidden){
      el('rematchCrashSimulator').value=local.car.parts?'on':'off'
      el('rematchCrashValue').hidden=true
      el('rematchCrashSimulator').hidden=el('rematchCrashRule').hidden=false
    }
    const suffix=local.place===2?'nd':local.place===3?'rd':'th'
    let title=local.place+suffix+' place'
    if(local.invalid)title='Race invalid'
    else if(local.place===1)title=this.order[1].place===1?'Tie':'You win'
    write(el('resultTitle'),title)
    const table=el('resultTimes')
    table.replaceChildren()
    for(const driver of this.order){
      const row=document.createElement('div'),name=document.createElement('span'),time=document.createElement('b')
      if(driver.me)row.className='local'
      row.style.setProperty('--accent',driver.color||'var(--red)')
      name.textContent=driver.place+'  '+driver.name
      time.textContent=driver.invalid?'Invalid':driver.finish?lapTime(driver.finish.elapsed):'Racing'
      row.append(name,time)
      table.append(row)
    }
  }
}

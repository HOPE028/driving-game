import * as T from 'three'
import {CARS} from './cars.js'
import {loadVehicle,finishes,contactShadow} from './vehicle-view.js'
import {silhouette} from './driving.js'
import {lapTime} from './session.js'
import {RaceMenu} from './race-menu.js'

const el=id=>document.getElementById(id)
function label(id,value){
  const node=el(id)
  if(node.textContent!==value){
    if(value&&node.firstChild)node.firstChild.nodeValue=value
    else node.textContent=value
  }
}

// Only a draw target. The peer never enters the local vehicle simulation.
// Keep a short buffer of position samples to absorb network jitter.
class Rival{
  constructor(view,spec,color){
    this.view=view;this.spec=spec
    view.paint(color);view.driving(true);view.cockpit(false)
    this.shadow=contactShadow()
    this.far=new T.Mesh(silhouette(view),new T.MeshLambertMaterial({color}))
  }
  grid(x,scene,marker){
    this.marker?.setAttribute('hidden','')
    this.marker=marker
    this.ring=this.mx=this.my=null
    marker.removeAttribute('hidden')
    this.samples=[]
    this.pose={x,z:0,yaw:0,speed:0,frontSpin:0,rearSpin:0,rpm:this.spec.idleRpm,steering:0,braking:false}
    this.last={...this.pose,distance:0,elapsed:0}
    scene.add(this.view.root,this.shadow,this.far)
  }
  receive(state){
    state.received=performance.now()
    const span=state.elapsed-this.last.elapsed
    if(span>.01&&span<.3){
      state.progressRate=T.MathUtils.clamp((state.distance-this.last.distance)/span,-110,110)
      state.acceleration=T.MathUtils.clamp((state.speed-this.last.speed)/span,-20,15)
    }
    this.samples.push(state)
    if(this.samples.length>8)this.samples.shift()
    this.last=state
  }
  mirror(active){
    this.view.root.visible=this.close&&!active
    this.far.visible=this.shown&&!this.view.root.visible
  }
  update(now,dt,car,economy,other){
    const q=this.samples,p=this.pose
    const time=now-85
    while(q.length>2&&q[1].received<time)q.shift()
    if(q.length){
      const a=q[0],b=q[1]||a
      // Limit extrapolation to 80 ms even on a stalled connection.
      const d=Math.max(1,b.received-a.received)
      const k=T.MathUtils.clamp((time-a.received)/d,0,b.finished?1:1+Math.min(1,80/d))
      p.x=a.x+(b.x-a.x)*k;p.z=a.z+(b.z-a.z)*k
      p.yaw=a.yaw+Math.atan2(Math.sin(b.yaw-a.yaw),Math.cos(b.yaw-a.yaw))*k
      p.speed=b.speed;p.braking=b.braking;p.steering=b.steering
      if(!b.finished){
        p.frontSpin+=dt*b.speed/(this.spec.frontWheelRadius??this.spec.wheelRadius)
        p.rearSpin+=dt*b.speed/this.spec.wheelRadius
      }
    }
    const dx=p.x-car.x,dz=p.z-car.z,s=Math.sin(car.yaw),c=Math.cos(car.yaw)
    const distSq=dx*dx+dz*dz
    // During an overtake keep the driver's sight line clear through overlap.
    const overlap=Math.abs(dx*c-dz*s)<1.84&&Math.abs(dx*s+dz*c)<4.5
    this.shown=!overlap&&distSq<340**2
    this.close=this.shown&&distSq<(economy?32**2:46**2)
    this.mirror(false)
    this.shadow.visible=this.shown
    if(this.shown){
      if(this.close)this.view.pose(p)
      this.far.position.set(p.x,.008,p.z);this.far.rotation.y=p.yaw
      this.shadow.position.set(p.x,.013,p.z)
      this.shadow.rotation.set(-Math.PI/2,p.yaw,0,'YXZ')
    }
    // The grid is much narrower than a map dot. Use hollow rings when
    // markers overlap so both opponents and the local car stay visible.
    const packed=other&&(p.x-other.pose.x)**2+(p.z-other.pose.z)**2<46**2
    const ring=packed?other.ring+1:distSq<46**2?1:0
    if(this.ring!==ring){
      this.ring=ring
      this.marker.setAttribute('class',ring===2?'outer':ring?'inner':'')
    }
    const x=Math.round(-p.z),y=Math.round(p.x)
    if(this.mx!==x)this.marker.setAttribute('cx',this.mx=x)
    if(this.my!==y)this.marker.setAttribute('cy',this.my=y)
  }
  dispose(){
    this.marker?.setAttribute('hidden','')
    this.view.dispose()
    this.shadow.material.map.dispose()
    for(const m of [this.shadow,this.far]){
      m.removeFromParent();m.geometry.dispose();m.material.dispose()
    }
  }
}

export class Race{
  constructor(world,openPanel,start){
    this.world=world
    this.rivals=new Map()
    this.net=new RaceMenu({
      openPanel,
      onPeer:(info,seat)=>this.load(info,seat),
      onRemove:seat=>this.remove(seat),
      onCancel:()=>this.clear(),
      onLeave:reason=>{
        this.leaveReason=reason
        this.resultsDirty=true
        this.clear()
      },
      onState:(state,seat)=>{
        const rival=this.rivals.get(seat)
        if(!rival?.entry||rival.entry.finish)return
        rival.car.receive(state)
        if(state.finished){
          rival.entry.finish=state
          this.resultsDirty=true
        }
      },
      onStart:deadline=>{
        const {lobby}=this.net
        const seats=[...lobby.players.keys()].sort((a,b)=>a-b)
        this.active=true
        this.leaveReason=this.finish=null
        this.resultsDirty=true
        this.deadline=this.prev=deadline
        this.lostTime=0
        const game=this.game=start(lobby.players.get(0).rain)
        const {car,trial}=game
        // Seats can have gaps after a disconnect. All clients grid in
        // the same order, independent of the order their models loaded.
        const lanes=seats.length===3?[0,-3.1,3.1]:[-1.65,1.65]
        let count=0
        el('rival2').hidden=seats.length<3
        this.entries=seats.map((seat,index)=>{
          const entry={seat,me:seat===lobby.seat}
          if(entry.me){
            car.x=lanes[index]
            entry.name=car.spec.displayName
            this.local=entry
          }else{
            const rival=this.rivals.get(seat)
            const suffix=count++?'2':''
            rival.suffix=suffix
            rival.entry=entry
            entry.name=rival.spec.displayName
            rival.car.grid(lanes[index],world.scene,el('opponent'+suffix))
            label('rivalSeat'+suffix,'D'+(seat+1))
            label('rivalName'+suffix,entry.name)
          }
          return entry
        })
        trial.road=world.track.locate(car.x,car.z)
        world.rival=this
        document.body.classList.add('racing')
        el('duel').hidden=el('leaveRace').hidden=false
        el('result').hidden=el('rematch').hidden=true
      }
    })
    el('rematch').onclick=()=>this.net.lobby.start()
  }
  load(info,seat){
    const spec=CARS.find(car=>car.id===info.car),color=finishes[info.paint][1]
    const prev=this.rivals.get(seat)
    if(prev?.spec===spec&&prev.color===color)return prev.ready
    if(prev)this.remove(seat)
    const rival={spec,color}
    this.rivals.set(seat,rival)
    return rival.ready=this.loadRival(rival,seat)
  }
  async loadRival(rival,seat){
    // Several large GLBs can arrive together on a three-car grid. Retry
    // interrupted transfers without losing the room or recreating its code.
    for(let attempt=0;this.rivals.get(seat)===rival;attempt++){
      let view
      try{
        view=await loadVehicle(rival.spec,this.world.rear.target.texture)
      }catch(error){
        if(attempt>=2||!(error instanceof TypeError||error.name==='NetworkError'))throw error
        await new Promise(resolve=>setTimeout(resolve,400*3**attempt))
        continue
      }
      // A replacement may now occupy this seat.
      if(this.rivals.get(seat)!==rival){view.dispose();return}
      rival.car=new Rival(view,rival.spec,rival.color)
      return
    }
  }
  mirror(active){
    for(const rival of this.rivals.values())rival.car?.mirror(active)
  }
  remove(seat){
    const rival=this.rivals.get(seat)
    if(!rival)return
    this.rivals.delete(seat)
    if(rival.car){
      rival.car.dispose()
      this.world.renderer.renderLists.dispose()
    }
    // Keep the driver's result, but release the model and sample buffer.
    const {entry,suffix}=rival
    if(entry&&!entry.finish){
      entry.dnf=true
      this.resultsDirty=true
      label('rivalSpeed'+suffix,'–')
      label('gap'+suffix,'DNF')
      label('pace'+suffix,'Driver left')
    }
  }
  clear(){
    for(const seat of this.rivals.keys())this.remove(seat)
    this.world.rival=null
  }
  close(){
    this.active=false
    this.net.close()
    this.clear()
    this.game=this.entries=this.local=null
    document.body.classList.remove('racing')
    el('duel').hidden=el('leaveRace').hidden=true
  }
  step(now,dt,input){
    const {game,deadline,leaveReason}=this,{car,trial}=game,{lobby}=this.net
    const time=(now-deadline)*.001
    label('countdown',leaveReason||time>.85?'':time<0?String(Math.ceil(-time)):'GO')
    if(!leaveReason){
      let other
      for(const rival of this.rivals.values()){
        rival.car.update(now,dt,car,this.world.economy,other)
        other=rival.car
      }
      if(!this.finish){
        // A backgrounded tab cannot pause its race clock or make up a
        // frozen interval using a burst of simulated throttle on return.
        const elapsed=Math.max(0,(now-this.prev)*.001)
        if(time>=0){
          this.prev=now
          this.lostTime+=Math.max(0,elapsed-.25)
          trial.running=true
        }
        game.step(Math.min(.25,elapsed),input)
        const finished=trial.lap>1
        const state={x:car.x,z:car.z,yaw:car.yaw,speed:car.speed,steering:car.steering,braking:car.braking,
          distance:finished?this.world.track.length:trial.distance,lap:1,elapsed:Math.max(0,time),
          invalid:finished?trial.lastLap===null:trial.invalid,finished}
        if(finished){
          this.finish=this.local.finish=state
          this.resultsDirty=true
          if(!state.invalid)state.elapsed=trial.lastLap+this.lostTime
          label('time',lapTime(state.elapsed))
          label('progress',String(state.distance))
          label('notice','')
          game.sound.setEnabled(false)
        }
        lobby.send(state)
      }
      const speed=Math.round(car.speed*3.6)
      label('speed',String(speed))
      for(const rival of this.rivals.values())this.compare(rival.car.last,time,speed,rival.suffix)
    }
    if(leaveReason||this.finish){
      if(this.resultsDirty)this.result(leaveReason)
      const hideRematch=!!leaveReason||!(lobby.host&&lobby.canStart)
      if(el('rematch').hidden!==hideRematch)el('rematch').hidden=hideRematch
    }
  }
  compare(other,time,speed,suffix){
    // Compare samples at the same instant. Do not predict finishes and
    // stop projecting after a short delay if a connection stalls.
    const age=other.finished?0:T.MathUtils.clamp(time-other.elapsed,0,.1)
    const rivalSpeed=Math.max(0,Math.round((other.speed+(other.acceleration??0)*age)*3.6))
    const rivalDistance=other.distance+(other.progressRate??0)*age
    const delta=speed-rivalSpeed
    const gap=Math.round((this.finish?.distance??this.game.trial.distance)-rivalDistance)
    label('rivalSpeed'+suffix,String(rivalSpeed))
    label('gap'+suffix,other.finished?'Rival finished':other.invalid?'Rival lap invalid':gap===0?'Level':Math.abs(gap)+' m '+(gap>0?'ahead':'behind'))
    label('pace'+suffix,delta===0?'Same speed':Math.abs(delta)+' km/h '+(delta>0?'faster':'slower'))
  }
  result(reason){
    this.resultsDirty=false
    const table=el('resultTimes')
    if(reason){
      label('resultTitle','Race ended')
      table.textContent=reason
    }else{
      // Rank on the same millisecond precision as the displayed times.
      const ms=e=>e.finish&&!e.finish.invalid?Math.floor(e.finish.elapsed*1000):Infinity
      const entries=[...this.entries].sort((a,b)=>ms(a)-ms(b))
      const waiting=entries.filter(e=>!e.finish&&!e.dnf).length
      const place=1+entries.filter(e=>ms(e)<ms(this.local)).length
      const pair=entries.length===2
      let title
      if(waiting)title=waiting===1?'Waiting for rival':'Waiting for rivals'
      else if(this.finish.invalid)title=entries.every(e=>e.finish?.invalid)?(pair?'Both laps invalid':'All laps invalid'):'Lap invalid'
      else if(place===1)title=ms(entries[0])===ms(entries[1])?'Tie':'You win'
      else title=pair?'Rival wins':place===2?'2nd place':'3rd place'
      label('resultTitle',title)
      table.replaceChildren()
      for(const entry of entries){
        const row=document.createElement('div'),name=document.createElement('span'),time=document.createElement('b')
        name.textContent='D'+(entry.seat+1)+' · '+entry.name+(entry.me?' (You)':'')
        time.textContent=entry.dnf?'DNF':!entry.finish?'Racing':entry.finish.invalid?'Invalid':lapTime(entry.finish.elapsed)
        if(entry.me)row.className='local'
        row.append(name,time)
        table.append(row)
      }
    }
    el('result').hidden=false
    if(this.game.sound.enabled)this.game.sound.setEnabled(false)
  }
}

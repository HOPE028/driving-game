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
  grid(x,scene){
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
  update(now,dt,car){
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
      p.frontSpin+=dt*b.speed/(this.spec.frontWheelRadius??this.spec.wheelRadius)
      p.rearSpin+=dt*b.speed/this.spec.wheelRadius
    }
    const dx=p.x-car.x,dz=p.z-car.z,s=Math.sin(car.yaw),c=Math.cos(car.yaw)
    const distSq=dx*dx+dz*dz
    // During an overtake keep the driver's sight line clear through overlap.
    const overlap=Math.abs(dx*c-dz*s)<1.84&&Math.abs(dx*s+dz*c)<4.5
    this.shown=!overlap&&distSq<340**2
    this.close=this.shown&&distSq<46**2
    this.mirror(false)
    this.shadow.visible=this.shown
    if(this.shown){
      if(this.close)this.view.pose(p)
      this.far.position.set(p.x,.008,p.z);this.far.rotation.y=p.yaw
      this.shadow.position.set(p.x,.013,p.z)
      this.shadow.rotation.set(-Math.PI/2,p.yaw,0,'YXZ')
    }
    el('opponent').setAttribute('cx',-p.z)
    el('opponent').setAttribute('cy',p.x)
  }
  dispose(){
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
    this.generation=0
    this.net=new RaceMenu({
      openPanel,
      onPeer:async info=>{
        this.clear()
        const generation=this.generation
        const spec=CARS.find(car=>car.id===info.car)
        const view=await loadVehicle(spec,world.rear.target.texture)
        if(this.generation!==generation){view.dispose();return}
        this.rival=new Rival(view,spec,finishes[info.paint][1])
      },
      onCancel:()=>this.clear(),
      onLeave:reason=>{
        this.leaveReason=reason
        this.clear()
        el('opponent').setAttribute('hidden','')
      },
      onState:s=>this.rival?.receive(s),
      onStart:deadline=>{
        const {lobby}=this.net
        this.active=true
        this.leaveReason=this.finish=null
        this.deadline=this.prev=deadline
        this.lostTime=0
        const game=this.game=start(lobby.peer.rain)
        const {car,trial}=game
        car.x=lobby.host?-1.65:1.65
        trial.road=world.track.locate(car.x,car.z)
        trial.frames=[];trial.record()
        world.rival=this.rival
        this.rival.grid(-car.x,world.scene)
        document.body.classList.add('racing')
        label('rivalName',this.rival.spec.displayName)
        el('duel').hidden=el('leaveRace').hidden=false
        el('opponent').removeAttribute('hidden')
        el('result').hidden=true
      }
    })
    if(this.net.invited)label('lobbyText','Join race')
    el('rematch').onclick=()=>this.net.lobby.start()
  }
  clear(){
    this.generation++
    if(this.rival){
      this.rival.dispose()
      this.world.renderer.renderLists.dispose()
    }
    this.rival=this.world.rival=null
  }
  close(){
    this.active=false
    this.net.close()
    this.game=null
    this.clear()
    document.body.classList.remove('racing')
    el('duel').hidden=el('leaveRace').hidden=true
    el('opponent').setAttribute('hidden','')
  }
  step(now,dt,input){
    const {game,rival,deadline,leaveReason}=this,{car,trial}=game,{lobby}=this.net
    const time=(now-deadline)*.001
    label('countdown',leaveReason||time>.85?'':time<0?String(Math.ceil(-time)):'GO')
    if(!leaveReason){
      rival.update(now,dt,car)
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
          this.finish=state
          if(!state.invalid)state.elapsed=trial.lastLap+this.lostTime
          label('time',lapTime(state.elapsed))
          label('progress',String(state.distance))
          label('notice','')
          game.sound.setEnabled(false)
        }
        lobby.send(state)
      }
      this.compare(rival.last,time)
    }
    if(leaveReason||this.finish)this.result(leaveReason,rival?.last)
  }
  compare(other,time){
    // Compare samples at the same instant. Do not predict finishes and
    // stop projecting after a short delay if a connection stalls.
    const age=other.finished?0:T.MathUtils.clamp(time-other.elapsed,0,.1)
    const rivalSpeed=Math.max(0,Math.round((other.speed+(other.acceleration??0)*age)*3.6))
    const rivalDistance=other.distance+(other.progressRate??0)*age
    const speed=Math.round(this.game.car.speed*3.6)
    label('speed',String(speed))
    const delta=speed-rivalSpeed
    const gap=Math.round((this.finish?.distance??this.game.trial.distance)-rivalDistance)
    label('rivalSpeed',String(rivalSpeed))
    label('gap',other.finished?'Rival finished':other.invalid?'Rival lap invalid':gap===0?'Level':Math.abs(gap)+' m '+(gap>0?'ahead':'behind'))
    label('pace',delta===0?'Same speed':Math.abs(delta)+' km/h '+(delta>0?'faster':'slower'))
  }
  result(reason,other){
    const me=this.finish,{lobby}=this.net
    let title='Waiting for rival'
    if(reason)title='Race ended'
    else if(other.finished){
      const gap=me.elapsed-other.elapsed
      title=me.invalid&&other.invalid?'Both laps invalid':me.invalid?'Lap invalid':other.invalid?'You win':
        Math.abs(gap)<.001?'Tie':gap<0?'You win':'Rival wins'
    }
    const time=s=>s.invalid?'Invalid':s.finished?lapTime(s.elapsed):'Racing'
    label('resultTitle',title)
    label('resultTimes',reason||'You  '+time(me)+'   /   Rival  '+time(other))
    const hideRematch=!(lobby.host&&lobby.canStart)
    if(el('rematch').hidden!==hideRematch)el('rematch').hidden=hideRematch
    if(el('result').hidden)el('result').hidden=false
    if(this.game.sound.enabled)this.game.sound.setEnabled(false)
  }
}

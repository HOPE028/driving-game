import * as T from 'three'
import {CARS} from './cars.js'
import {loadRivalVehicle,finishes,contactShadow,ghostFinish,placeOnRoad,placeCrash} from './vehicle-view.js'
import {sunShadow,rivalSunStrength} from './vehicle-shadow.js'
import {silhouette} from './driving.js'
import {remoteExterior,puddleCar} from './ai-view.js'
import {lampGlow} from './headlights.js'
import {lapTime} from './session.js'
import {RaceMenu} from './race-menu.js'
import {driverLabel} from './multiplayer.js'
import {Suspension} from './suspension.js'
import {RivalMotion,crashPose,followRival,predict} from './rival-motion.js'
import {RivalContact,ghostOpacity} from './race-contact.js'
import {finishMs,measureDriver,rankDrivers} from './standings.js'

const el=id=>document.getElementById(id)
function label(id,value){
  const node=el(id)
  if(node.textContent!==value){
    if(value&&node.firstChild)node.firstChild.nodeValue=value
    else node.textContent=value
  }
}

// Remote models share the same motion history in both race modes.
class Rival{
  constructor(view,spec,color){
    this.view=view;this.spec=spec
    view.paint(color);view.driving(true);view.cockpit(false)
    this.shadow=contactShadow(spec,view.wheelCenters)
    this.sun=sunShadow(view,{rigid:true,anchor:this.shadow})
    this.ride=new Suspension(spec,view.wheelCenters)
    this.far=remoteExterior(view,color)
    this.glow=lampGlow(spec)
    this.glow.rotation.y=Math.PI // The distant shell bakes in the rig's half turn.
    this.far.add(this.glow)
    // Preserve the close-range pass-through silhouette independently of LOD.
    this.ghost=new T.Mesh(silhouette(view),ghostFinish(color))
    this.ghost.renderOrder=10
    this.restoreLights=[]
  }
  repaint(color){
    this.view.paint(color)
    this.far.material[1].color.set(color)
    this.ghost.material.dispose()
    this.ghost.material=ghostFinish(color)
  }
  // Run while the lobby is loading, before the host sets a start time.
  // An overlapping car starts as a silhouette. Its first solid frame can
  // otherwise link dozens of programs and upload the whole imported rig.
  warm(game,wet,other){
    const {scene,track,renderer,camera,rear}=game.world
    this.night=!!scene.userData.night
    this.glow.setLights(this.night,false,false)
    this.view.setHeadlights(this.night)
    // A persistent rival can outlive a track's reflection and shadow maps.
    for(const restore of this.restoreLights)restore()
    this.restoreLights.length=0
    const light=track.streets?.lightRival
    if(light){
      const materials=new Set(this.far.material)
      this.far.material[1].name='Paint'
      this.view.model.traverse(m=>{if(m.isMesh)materials.add(m.material)})
      for(const material of materials){
        const restore=light(material)
        if(restore)this.restoreLights.push(restore)
      }
    }
    const root=this.view.root
    const image=wet?puddleCar(track,this.far):null
    root.position.z=this.far.position.z=this.ghost.position.z=-9
    scene.add(root,this.far,this.ghost)
    // On Performance, an STI lens renders the other car's opaque parts
    // into a linear refraction buffer. Warm that combination exactly once
    // when the second rig arrives, whichever one finished loading last.
    const extra=!light&&other&&(this.view.lenses||other.view.lenses)?other.view.root:null
    if(extra)scene.add(extra)
    const saved=renderer.getRenderTarget()
    try{
      game.renderScene()
      // Compile with the offscreen colour space. A mirror never draws
      // the full rig that samples it. The city can also render the whole
      // street through a transmissive lens, including the distant tunnel.
      renderer.setRenderTarget(rear.target)
      if(light)renderer.compile(scene,camera)
      else{
        renderer.compile(this.far,camera,scene)
        renderer.compile(this.ghost,camera,scene)
      }
      if(image)renderer.compile(track.reflected,camera)
      // Three links programs during compile(), but defers the WebGL log
      // checks and uniform lookups until first use. On a busy GPU even a
      // single new surface in a mirror or puddle can then block a frame.
      // Finish those lookups in the lobby. Prior programs return the cache.
      for(const program of renderer.info.programs)program.getUniforms()
    }finally{
      renderer.setRenderTarget(saved)
      scene.remove(root,this.far,this.ghost)
      extra?.removeFromParent()
      image?.removeFromParent()
    }
  }
  grid(x,world,marker,contact,wet){
    const {scene,track}=world
    this.scene=scene
    this.marker?.setAttribute('hidden','')
    this.marker=marker
    // Marker size is proportional to the circuit bounds. Compute the
    // overlap threshold once per grid, in the same metres as the cars.
    const unit=Number(marker.ownerSVGElement.style.getPropertyValue('--metre'))
    this.dotGapSq=(46*unit)**2
    this.ring=this.mx=this.my=null
    marker.removeAttribute('hidden')
    this.pose={x,z:0,yaw:0,speed:0,frontSpin:0,rearSpin:0,rpm:this.spec.idleRpm,steering:0,braking:false}
    this.ride.reset()
    this.pose.tireContacts=this.ride.contacts
    this.repairs=0
    this.motion=new RivalMotion(this.pose)
    this.lod={}
    this.contact=contact?new RivalContact(this.spec,this.motion):null
    this.ghost.visible=false
    this.reflection?.removeFromParent()
    this.reflection=wet?puddleCar(track,this.far):null
    scene.add(this.view.root,this.shadow,this.far,this.ghost)
  }
  get last(){return this.motion.last}
  receive(state,arrival){
    if(state.repairs>this.repairs){
      // The position changed discontinuously. Never interpolate through
      // another car, or carry a pre-repair impulse into the new position.
      this.repairs=state.repairs
      this.motion=new RivalMotion(state)
      this.ride.reset()
      if(this.contact)this.contact=new RivalContact(this.spec,this.motion)
    }else this.motion.receive(state,arrival)
  }
  mirror(active){
    this.shadow.visible=active||this.lod.level!=='hidden'
    this.view.root.visible=this.lod.level==='full'&&!active&&!this.ghost.visible
    this.far.visible=this.shadow.visible&&!this.view.root.visible&&!this.ghost.visible
  }
  prepare(detail){
    detail.select(this.lod,this.shadow.position,true)
    this.mirror(false)
    if(this.view.root.visible)this.view.pose(this.pose,this.ride)
  }
  update(time,dt,car,other,track,racing,fraction,economy){
    const p=this.pose,sample=this.motion.sample(time)
    const solid=racing&&this.contact?.active&&!this.last.finished
    const projected=solid?this.contact.display(sample,car,fraction):sample
    p.x=projected.x;p.z=projected.z;p.yaw=projected.yaw
    p.vx=projected.vx;p.vz=projected.vz
    p.lift=projected.lift;p.pitch=projected.pitch;p.roll=projected.roll
    p.speed=projected.speed;p.steering=projected.steering;p.braking=projected.braking
    p.reversing=projected.reversing
    const roll=-projected.vx*Math.sin(p.yaw)-projected.vz*Math.cos(p.yaw)
    p.frontSpin+=dt*roll/(this.spec.frontWheelRadius??this.spec.wheelRadius)
    p.rearSpin+=dt*roll/this.spec.wheelRadius
    const distSq=(p.x-car.x)**2+(p.z-car.z)**2
    const opacity=solid?0:ghostOpacity(car,p,this.spec,this.ghost.visible)
    this.ghost.visible=opacity>0
    this.ghost.material.opacity=opacity
    this.mirror(false)
    p.wetness=car.wetness
    this.shadow.material.opacity=this.ghost.visible?.28:p.wetness?.54:.76
    // Keep the reconstructed ride and mirror shell current even when the
    // screen camera faces away. Switching views never samples motion twice.
    followRival(this.ride,track,p,dt)
    const shell=this.ghost.visible?this.ghost:this.far
    const night=!!this.scene.userData.night
    if(night!==this.night){
      this.night=night
      this.view.setHeadlights(night)
    }
    this.glow.setLights(night,p.braking,p.reversing)
    this.far.material[2].color.setHex(p.braking?0xff3023:night?0xef0c19:0xad0610)
    if(this.reflection){
      this.reflection.visible=distSq<65**2&&!this.ghost.visible
      if(this.spec.openWheel)this.far.material[2].color.multiplyScalar(p.braking?5:3)
    }
    placeOnRoad(shell,p,this.ride.frame,.008+this.ride.heave,this.ride)
    placeCrash(shell,this.spec,this.ride)
    this.shadow.pose(p,this.ride,track)
    p.road=this.ride.road
    this.sun.pose(p,track,shell,night||this.ghost.visible?0:rivalSunStrength(distSq,economy))
    // The grid is much narrower than a map dot. Use hollow rings when
    // markers overlap so both opponents and the local car stay visible.
    const packed=other&&(p.x-other.pose.x)**2+(p.z-other.pose.z)**2<this.dotGapSq
    const ring=packed?other.ring+1:distSq<this.dotGapSq?1:0
    if(this.ring!==ring){
      this.ring=ring
      this.marker.setAttribute('class',ring===2?'outer':ring?'inner':'')
    }
    const x=Math.round(-p.z),y=Math.round(p.x)
    if(this.mx!==x)this.marker.setAttribute('cx',this.mx=x)
    if(this.my!==y)this.marker.setAttribute('cy',this.my=y)
  }
  park(){
    this.reflection?.removeFromParent()
    this.marker?.setAttribute('hidden','')
    this.marker=null
    for(const m of [this.view.root,this.shadow,this.far,this.ghost])m.removeFromParent()
    this.contact=this.motion=null
  }
  dispose(){
    this.park()
    this.sun.dispose()
    this.view.dispose()
    this.glow.geometry.dispose()
    this.glow.material.dispose()
    this.shadow.material.map.dispose()
    for(const m of [this.shadow,this.far,this.ghost]){
      m.removeFromParent();m.geometry.dispose()
      for(const material of [m.material].flat())material.dispose()
    }
  }
}

export class Race{
  constructor(world,openPanel,start,changeTrack,restoreTrack,warmup,returnToLobby,changeCar,nextMatch){
    this.world=world
    this.warmup=warmup
    this.rivals=new Map()
    this.loaded=new Map()
    this.net=new RaceMenu({
      openPanel,
      onTrack:async id=>{
        if(!await changeTrack(id))return
        for(const rival of this.loaded.values()){
          if(rival.car)this.warmup(rival.car,this.net.lobby.players.get(0).rain)
        }
      },
      onCar:changeCar,
      onPeer:(info,seat)=>this.load(info,seat),
      onRemove:seat=>this.remove(seat),
      onWithdraw:seat=>this.withdraw(seat),
      onReturn:()=>{
        this.stop()
        returnToLobby()
      },
      onCancel:()=>{this.clear();restoreTrack()},
      onLeave:reason=>{
        // Quick matches have no persistent host. Either driver can move
        // on after finishing without taking the other's finish away.
        if(!this.net.lobby.quick||!this.entries.some(entry=>entry.finish))this.leaveReason=reason
        this.resultsDirty=true
        label('resultExit','Garage')
        this.clear()
      },
      onState:(state,seat)=>{
        const rival=this.rivals.get(seat)
        if(!rival?.entry||rival.entry.finish)return
        rival.car.receive(state,(performance.now()-this.deadline)*.001)
        if(state.finished){
          rival.entry.finish=state
          this.resultsDirty=true
          this.nextBoard=0
        }
      },
      onStart:(deadline,laps)=>{
        const {lobby}=this.net
        const seats=[...lobby.players.keys()].sort((a,b)=>a-b)
        this.active=true
        this.rivals=new Map(this.loaded)
        this.leaveReason=this.finish=null
        this.resultsDirty=true
        this.deadline=this.prev=deadline
        this.lostTime=0
        this.repairs=0
        label('resultLaps',laps+(laps===1?' lap':' laps'))
        const game=this.game=start(lobby.players.get(0).rain,laps,undefined,lobby.crashSimulator)
        const {car,trial}=game
        // Seats can have gaps after a disconnect. All clients grid in
        // the same order, independent of the order their models loaded.
        const lanes=seats.length===3?[0,-3.1,3.1]:[-1.65,1.65]
        let count=0
        el('rival2').hidden=seats.length<3
        this.entries=seats.map((seat,index)=>{
          const entry={seat,me:seat===lobby.seat}
          const profile=driverLabel(lobby.players.get(seat))
          if(entry.me){
            car.x=lanes[index]
            entry.name=profile||car.spec.displayName
            this.local=entry
            label('myName',entry.name)
            entry.row=el('myRow')
          }else{
            const rival=this.rivals.get(seat)
            const suffix=count++?'2':''
            entry.row=el('rival'+suffix)
            rival.entry=entry
            entry.name=profile||rival.spec.displayName
            rival.car.grid(lanes[index],world,el('opponent'+suffix),lobby.contact,car.wetness)
            label('rivalSeat'+suffix,'D'+(seat+1))
            label('rivalName'+suffix,entry.name)
          }
          entry.position=entry.row.querySelector('.place')
          entry.row.classList.toggle('named',!!profile)
          entry.row.querySelector('th').title=entry.name
          entry.row.classList.remove('out')
          return entry
        })
        this.order=this.entries.slice()
        if(lobby.contact){
          // Stable grid order even when models loaded in a different order.
          // A departed driver is removed from the map immediately.
          trial.vehicleContacts=elapsed=>{
            for(const seat of seats){
              this.rivals.get(seat)?.car.contact.step(trial,elapsed+this.lostTime)
            }
          }
        }
        this.nextBoard=0
        el('rivals').hidden=false
        trial.road=world.track.locate(car.x,car.z)
        world.rival=this
        document.body.classList.add('racing')
        label('resultExit',lobby.quick?'Garage':'Back to lobby')
        label('rematch',lobby.quick?'Find new match':'Rematch')
        el('duel').hidden=el('raceMenu').hidden=false
        el('result').hidden=el('rematch').hidden=el('rematchCrashRule').hidden=true
      }
    })
    el('rematch').onclick=()=>this.net.lobby.quick?nextMatch():this.net.lobby.start()
    el('rematchCrashSimulator').addEventListener('change',event=>{
      if(this.active)this.net.lobby.setCrashSimulator(event.target.value==='on')
    })
  }
  recoveryRivals(){
    const cars=[]
    for(const {car,spec,entry} of this.rivals.values()){
      if(!entry||entry.finish)continue
      // Prefer the actual contact proxy, otherwise predict the rival on
      // the current race clock rather than using the delayed drawing.
      const p=car.contact?.active?car.contact.body:{}
      if(!car.contact?.active)predict(car.last,this.time,p)
      cars.push({spec,x:p.x,z:p.z,yaw:p.yaw,vx:p.vx,vz:p.vz})
    }
    return cars
  }
  recovered(){
    this.repairs++
    for(const {car} of this.rivals.values()){
      if(car.contact)car.contact.active=false
    }
  }
  load(info,seat){
    const spec=CARS.find(car=>car.id===info.car),color=finishes[info.paint][1]
    const prev=this.loaded.get(seat)
    if(prev?.spec===spec){
      if(prev.color!==color){
        prev.color=color
        prev.car?.repaint(color)
      }
      return prev.ready
    }
    if(prev)this.remove(seat)
    const rival={spec,color}
    this.loaded.set(seat,rival)
    return rival.ready=this.loadRival(rival,seat)
  }
  async loadRival(rival,seat){
    // Several large GLBs can arrive together on a three-car grid. Retry
    // interrupted transfers without losing the room or recreating its code.
    for(let attempt=0;this.loaded.get(seat)===rival;attempt++){
      let view
      try{
        view=await loadRivalVehicle(rival.spec,this.world.rear.target.texture)
      }catch(error){
        if(attempt>=2||!(error instanceof TypeError||error.name==='NetworkError'))throw error
        await new Promise(resolve=>setTimeout(resolve,400*3**attempt))
        continue
      }
      // Fetch models in parallel with the guest's scenery. Warm the lights
      // and weather against the host's course once it has finished loading.
      try{await this.net.lobby.trackLoad}
      catch(error){view.dispose();throw error}
      // A replacement may now occupy this seat.
      if(this.loaded.get(seat)!==rival){view.dispose();return}
      rival.car=new Rival(view,rival.spec,rival.color)
      const other=[...this.loaded.values()].find(r=>r!==rival&&r.car)
      this.warmup(rival.car,this.net.lobby.players.get(0).rain,other?.car)
      return
    }
  }
  mirror(active){
    for(const rival of this.rivals.values())rival.car?.mirror(active)
  }
  prepare(detail){
    for(const {car} of this.rivals.values())car.prepare(detail)
  }
  // A withdrawal drops contact, motion and the marker immediately. Keep
  // the imported model warm until its owner actually leaves the room.
  withdraw(seat){
    const rival=this.rivals.get(seat)
    if(!rival)return
    this.rivals.delete(seat)
    rival.car.park()
    const {entry}=rival
    if(entry&&!entry.finish){
      entry.dnf=true
      this.resultsDirty=true
      this.nextBoard=0
    }
  }
  remove(seat){
    this.withdraw(seat)
    const rival=this.loaded.get(seat)
    this.loaded.delete(seat)
    if(rival?.car){
      rival.car.dispose()
      this.world.renderer.renderLists.dispose()
    }
  }
  clear(){
    if(this.game)this.game.trial.vehicleContacts=null
    for(const seat of this.loaded.keys())this.remove(seat)
    this.world.rival=null
  }
  stop(){
    this.active=false
    this.game.trial.vehicleContacts=null
    this.world.rival=null
    for(const seat of this.rivals.keys())this.withdraw(seat)
    this.game=this.order=this.entries=this.local=null
    this.signal=null
    document.body.classList.remove('racing')
    label('resultExit','Garage')
    el('rivals').hidden=el('duel').hidden=el('raceMenu').hidden=el('rematchCrashRule').hidden=true
  }
  close(){
    this.net.close()
    this.stop()
    this.clear()
  }
  update(player,fraction,dt){
    let other
    for(const {car} of this.rivals.values()){
      car.update(this.time,dt,player,other,this.world.track,!this.game.trial.raceFinished,fraction,this.world.economy)
      other=car
    }
  }
  forEachSolid(emit){
    for(const {car,entry} of this.rivals.values()){
      if(car&&entry&&!entry.finish&&!car.ghost.visible&&!car.ride.airborne)emit(car.pose,car.ride)
    }
  }
  step(now,dt,input){
    const {game,deadline,leaveReason}=this,{car,trial}=game,{lobby}=this.net
    const time=this.time=(now-deadline)*.001
    const signal=leaveReason||time>.85?'':time<0?String(Math.ceil(-time)):'GO'
    // Each beat follows the shared race clock, even if a frame was missed.
    if(signal!==this.signal){
      this.signal=signal
      const countdown=el('countdown')
      countdown.replaceChildren()
      if(signal){
        const beat=document.createElement('span')
        beat.textContent=signal
        if(signal==='GO')beat.className='go'
        countdown.append(beat)
      }
    }
    if(!leaveReason){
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
        const finished=trial.raceFinished
        // Timestamp the last completed 120 Hz physics tick, including
        // suspended time. The animation frame can be between ticks.
        const state={x:car.x,z:car.z,yaw:car.yaw,vx:car.vx,vz:car.vz,yawRate:car.yawRate,
          speed:car.speed,steering:car.steering,braking:car.braking,
          distance:trial.raceDistance,lap:Math.min(trial.lap,trial.raceLaps),
          elapsed:trial.raceElapsed+this.lostTime,invalid:trial.raceInvalid,finished,crash:crashPose(car)}
        if(car.gear<0)state.reversing=true
        if(this.repairs)state.repairs=this.repairs
        if(finished){
          this.finish=this.local.finish=state
          this.resultsDirty=true
          label('lap',trial.raceLaps+' / '+trial.raceLaps)
          label('time',lapTime(state.elapsed))
          label('progress',String(this.world.track.length))
          label('notice','')
        }
        lobby.send(state)
      }
      const speed=Math.round(car.speed*3.6)
      label('speed',String(speed))
      if(!this.finish && now>=this.nextBoard){
        this.nextBoard=now+95
        this.standings(time,speed)
      }
    }
    if(leaveReason||this.finish){
      if(this.resultsDirty)this.result(leaveReason)
      this.showRematch(lobby,!leaveReason&&lobby.canStart)
    }
  }
  showRematch(lobby,ready){
    const button=el('rematch'),rule=el('rematchCrashRule')
    if(lobby.quick){
      button.hidden=false
      return
    }
    const show=ready&&lobby.host
    if(button.hidden===show)button.hidden=!show
    if(rule.hidden===ready)rule.hidden=!ready
    if(!ready)return
    const edit=lobby.canEditRematch,select=el('rematchCrashSimulator'),value=el('rematchCrashValue')
    if(select.hidden===edit)select.hidden=!edit
    if(value.hidden!==edit)value.hidden=edit
    const choice=lobby.crashSimulator?'on':'off'
    if(select.value!==choice)select.value=choice
    label('rematchCrashValue',lobby.crashSimulator?'On':'Off')
  }
  standings(time,speed){
    this.local.speed=speed
    this.local.distance=this.game.trial.raceDistance
    this.local.invalid=this.game.trial.raceInvalid
    for(const rival of this.rivals.values())measureDriver(rival.entry,rival.car.last,time)
    rankDrivers(this.order)
    const table=el('rivals').tBodies[0]
    for(let i=0;i<this.order.length;i++){
      const entry=this.order[i],row=entry.row
      if(table.rows[i]!==row)table.insertBefore(row,table.rows[i])
      row.classList.toggle('out',!!entry.dnf||entry.invalid)
      const place=String(entry.place),speedText=entry.dnf?'–':String(entry.speed)
      if(entry.position.textContent!==place)entry.position.textContent=place
      if(row.cells[2].textContent!==speedText)row.cells[2].textContent=speedText
      if(row.cells[3].textContent!==entry.gap)row.cells[3].textContent=entry.gap
    }
  }
  result(reason){
    this.resultsDirty=false
    el('rivals').hidden=true
    const table=el('resultTimes')
    if(reason){
      label('resultTitle','Race ended')
      table.textContent=reason
    }else{
      // Rank on the same millisecond precision as the displayed times.
      const ms=finishMs
      const entries=[...this.entries].sort((a,b)=>ms(a)-ms(b))
      const waiting=entries.filter(e=>!e.finish&&!e.dnf).length
      const place=1+entries.filter(e=>ms(e)<ms(this.local)).length
      const pair=entries.length===2
      let title
      if(waiting)title=waiting===1?'Waiting for rival':'Waiting for rivals'
      else if(this.finish.invalid)title=entries.every(e=>e.dnf||e.finish?.invalid)?'No valid finish':'Race invalid'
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
    if(reason&&this.game.sound.enabled)this.game.sound.setEnabled(false)
  }
}

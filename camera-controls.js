import {PerspectiveCamera} from 'three'
import {drivingCamera,lookPitchLimit,rearCamera} from './cameras.js'

const behind={yaw:Math.PI,pitch:0}
const clamp=(x,limit)=>Math.max(-limit,Math.min(limit,x))
const returnSeconds=.38

// Both overrides borrow the interpolated pose. The selected driving camera
// keeps tracking the car, including its wall clearance and suspension.
export class CameraControls {
  constructor(canvas,rearButton,lookButton){
    this.canvas=canvas
    this.rearButton=rearButton
    this.lookButton=lookButton
    this.camera=new PerspectiveCamera(78,1,.1,1150)
    this.pointers=new Set()
    this.lookHolds=new Set()
    this.arrows=new Set()
    this.behind=false
    this.waitForRelease=false
    this.look=null
    rearButton.onpointerdown=e=>{
      if(e.button!==0)return
      e.preventDefault()
      rearButton.setPointerCapture(e.pointerId)
      this.pointers.add(e.pointerId)
    }
    rearButton.onpointerup=rearButton.onpointercancel=rearButton.onlostpointercapture=e=>{
      this.pointers.delete(e.pointerId)
    }
    rearButton.oncontextmenu=e=>e.preventDefault()
    lookButton.oncontextmenu=e=>e.preventDefault()
    lookButton.onpointerup=lookButton.onpointercancel=lookButton.onlostpointercapture=e=>{
      this.release(e.pointerId)
    }
    // A quick tap can finish before the browser grants pointer lock.
    document.addEventListener('pointerlockchange',()=>{
      const locked=document.pointerLockElement===canvas
      if(locked&&!this.looking)document.exitPointerLock()
      if(!locked&&this.locked&&this.looking)this.returnHome()
      this.locked=locked
    })
    canvas.addEventListener('pointerdown',e=>{
      if(!this.looking||e.pointerType==='mouse'||this.drag)return
      canvas.setPointerCapture(e.pointerId)
      this.drag=e
    })
    canvas.addEventListener('lostpointercapture',e=>{
      if(e.pointerId===this.drag?.pointerId)this.drag=null
    })
    const move=e=>{
      if(!this.looking)return
      if(e.pointerId===this.drag?.pointerId){
        this.turn((this.drag.clientX-e.clientX)*.009,(this.drag.clientY-e.clientY)*.006)
        this.drag=e
      }else if(e.pointerType==='mouse')this.turn(-e.movementX*.005,-e.movementY*.005)
    }
    canvas.addEventListener('pointermove',move)
    lookButton.onpointermove=move
  }
  bind({lookBehind,lookAround,lookAroundMode}){
    this.rearCode='Key'+lookBehind
    this.lookCode='Key'+lookAround
    this.toggle=lookAroundMode==='toggle'
    this.rearButton.title='Hold to look behind ('+lookBehind+')'
    this.rearButton.setAttribute('aria-keyshortcuts',lookBehind)
    this.lookButton.title=(this.toggle?'Toggle look around':'Hold and drag to look around')+' ('+lookAround+')'
    this.lookButton.setAttribute('aria-keyshortcuts',lookAround)
  }
  get looking(){return !!this.look&&!this.returning}
  press(angle,e,lockMouse){
    if(this.toggle&&this.looking)return this.returnHome()
    if(!this.toggle)this.lookHolds.add(e.code??e.pointerId)
    // Grabbing the camera mid-return keeps the angle already on screen.
    this.returning=null
    this.look??={yaw:0,pitch:0}
    this.mounted=angle==='cockpit'||angle==='hood'
    this.lookButton.setAttribute('aria-pressed','true')
    if(e.pointerId!==undefined){
      this.lookButton.setPointerCapture(e.pointerId)
      this.drag=e
    }else if(lockMouse)this.canvas.requestPointerLock?.()?.catch(()=>{})
  }
  release(source){
    if(source===this.drag?.pointerId)this.drag=null
    if(this.lookHolds.delete(source)&&!this.lookHolds.size)this.returnHome()
  }
  returnHome(){
    this.stopInput()
    const {yaw,pitch}=this.look
    // Take the short arc home even after several complete orbits.
    if(yaw||pitch)this.returning={yaw:Math.atan2(Math.sin(yaw),Math.cos(yaw)),pitch,elapsed:0}
    else this.look=null
  }
  stopInput(){
    this.drag=null
    this.lookHolds.clear()
    this.arrows.clear()
    this.lookButton.setAttribute('aria-pressed','false')
    // A delayed unlock event must not cancel a new press.
    this.locked=false
    if(document.pointerLockElement===this.canvas)document.exitPointerLock()
  }
  center(){
    if(!this.look)return
    this.stopInput()
    this.look=this.returning=null
  }
  clear(){
    this.center()
    this.pointers.clear()
    // Gamepads are polled even in menus. Require release after interruption.
    this.waitForRelease=true
    this.setBehind(false)
  }
  setBehind(active){
    if(this.behind===active)return
    this.behind=active
    this.rearButton.setAttribute('aria-pressed',String(active))
  }
  turn(yaw,pitch){
    if(this.behind)return
    const look=this.look
    // Limit head turns around a fixed seat. Exterior views can orbit freely.
    look.yaw=this.mounted?clamp(look.yaw+yaw,Math.PI*.55):look.yaw+yaw
    look.pitch=clamp(look.pitch+pitch,lookPitchLimit)
  }
  update(dt,held,padDown){
    if(!padDown)this.waitForRelease=false
    const keyDown=held.has(this.rearCode)||(held.has('Enter')&&document.activeElement===this.rearButton)
    this.setBehind(keyDown||this.pointers.size>0||(padDown&&!this.waitForRelease))
    if(this.returning){
      const from=this.returning
      from.elapsed+=dt
      const t=Math.min(1,from.elapsed/returnSeconds)
      const remaining=1-t*t*(3-2*t)
      this.look.yaw=from.yaw*remaining
      this.look.pitch=from.pitch*remaining
      if(t===1)this.look=this.returning=null
    }else if(this.looking&&this.arrows.size){
      const left=this.arrows.has('ArrowLeft')-this.arrows.has('ArrowRight')
      const up=this.arrows.has('ArrowUp')-this.arrows.has('ArrowDown')
      this.turn(left*dt*2.6,up*dt*1.25)
    }
  }
  render(game){
    const {world,pose:{car,ride},view,angle}=game
    const camera=this.camera
    camera.aspect=world.camera.aspect
    camera.far=world.camera.far
    const hide=this.behind&&(angle==='cockpit'||angle==='hood')
    if(hide)rearCamera(camera,car,view.root)
    else drivingCamera(camera,angle,car,ride,view.root,this.behind?behind:this.look,world.track)
    camera.updateProjectionMatrix()
    if(!hide)return game.render(camera)
    const visible=view.root.visible
    const jet=game.cockpit&&car.rocketBurn
    if(jet)view.exhaust.rear(world.scene,true)
    view.root.visible=false
    try{game.render(camera)}
    finally{
      view.root.visible=visible
      if(jet)view.exhaust.rear(world.scene,false)
    }
  }
}

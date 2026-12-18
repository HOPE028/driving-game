import {PerspectiveCamera} from 'three'
import {drivingCamera,lookPitchLimit,rearCamera} from './cameras.js'

const behind={yaw:Math.PI,pitch:0}
const clamp=(x,limit)=>Math.max(-limit,Math.min(limit,x))

// Both overrides borrow the interpolated pose. The selected driving camera
// keeps tracking the car, including its wall clearance and suspension.
export class CameraControls {
  constructor(canvas,rearButton,lookButton){
    this.canvas=canvas
    this.rearButton=rearButton
    this.lookButton=lookButton
    this.camera=new PerspectiveCamera(78,1,.1,1150)
    this.pointers=new Set()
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
    // Keep Space available for the handbrake after a mouse or touch click.
    lookButton.addEventListener('click',e=>{if(e.detail)lookButton.blur()})

    // Keyboard users can keep turning past the edge of the window. Leave
    // the cursor available when toggled from the HUD, or if lock is denied.
    document.addEventListener('pointerlockchange',()=>{
      if(document.pointerLockElement===canvas){
        if(!this.look)document.exitPointerLock()
      }else if(this.locked)this.center()
      this.locked=document.pointerLockElement===canvas
    })
    canvas.addEventListener('pointerdown',e=>{
      if(!this.look||e.pointerType==='mouse'||this.drag)return
      canvas.setPointerCapture(e.pointerId)
      this.drag=e
    })
    canvas.addEventListener('lostpointercapture',e=>{
      if(e.pointerId===this.drag?.pointerId)this.drag=null
    })
    canvas.addEventListener('pointermove',e=>{
      if(!this.look)return
      if(e.pointerType==='mouse'){
        this.turn(-e.movementX*.005,-e.movementY*.005)
      }else if(e.pointerId===this.drag?.pointerId){
        this.turn((this.drag.clientX-e.clientX)*.009,(this.drag.clientY-e.clientY)*.006)
        this.drag=e
      }
    })
  }
  bind({lookBehind,lookAround}){
    this.rearCode='Key'+lookBehind
    this.lookCode='Key'+lookAround
    this.rearButton.title='Hold to look behind ('+lookBehind+')'
    this.rearButton.setAttribute('aria-keyshortcuts',lookBehind)
    this.lookButton.title='Look around ('+lookAround+')'
    this.lookButton.setAttribute('aria-keyshortcuts',lookAround)
  }
  toggle(angle,lockMouse){
    if(this.look)return this.center()
    this.look={yaw:0,pitch:0}
    this.mounted=angle==='cockpit'||angle==='hood'
    this.lookButton.setAttribute('aria-pressed','true')
    if(lockMouse)this.canvas.requestPointerLock?.()?.catch(()=>{})
  }
  center(){
    if(!this.look)return
    this.look=this.drag=null
    this.arrows.clear()
    this.lookButton.setAttribute('aria-pressed','false')
    if(document.pointerLockElement===this.canvas)document.exitPointerLock()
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
    if(this.look&&this.arrows.size){
      const left=this.arrows.has('ArrowLeft')-this.arrows.has('ArrowRight')
      const up=this.arrows.has('ArrowUp')-this.arrows.has('ArrowDown')
      this.turn(left*dt*2.6,up*dt*1.25)
    }
  }
  render(game){
    const {world,pose:{car,ride},view,angle}=game
    const camera=this.camera
    camera.aspect=world.camera.aspect
    const hide=this.behind&&(angle==='cockpit'||angle==='hood')
    if(hide)rearCamera(camera,car)
    else drivingCamera(camera,angle,car,ride,view.root,this.behind?behind:this.look,world.track)
    camera.updateProjectionMatrix()
    if(!hide)return game.render(camera)
    const visible=view.root.visible
    view.root.visible=false
    try{game.render(camera)}
    finally{view.root.visible=visible}
  }
}

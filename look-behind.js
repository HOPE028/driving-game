import {PerspectiveCamera} from 'three'

// This is a momentary override of the screen view. The selected driving
// camera keeps tracking the car, including its wall clearance and suspension.
export class LookBehind {
  constructor(button){
    this.button=button
    this.camera=new PerspectiveCamera(78,1,.1,1150)
    this.pointers=new Set()
    this.active=false
    this.waitForRelease=false
    button.onpointerdown=e=>{
      if(e.button!==0)return
      e.preventDefault()
      button.setPointerCapture(e.pointerId)
      this.pointers.add(e.pointerId)
    }
    button.onpointerup=button.onpointercancel=button.onlostpointercapture=e=>{
      this.pointers.delete(e.pointerId)
    }
    button.oncontextmenu=e=>e.preventDefault()
  }
  bind(letter){
    this.code='Key'+letter
    this.button.title='Hold to look behind ('+letter+')'
    this.button.setAttribute('aria-keyshortcuts',letter)
  }
  clear(){
    this.pointers.clear()
    // Gamepads are polled even in menus. Require release after interruption.
    this.waitForRelease=true
    this.setActive(false)
  }
  setActive(active){
    if(this.active===active)return
    this.active=active
    this.button.setAttribute('aria-pressed',String(active))
  }
  update(keyDown,padDown){
    if(!padDown)this.waitForRelease=false
    this.setActive(keyDown||this.pointers.size>0||(padDown&&!this.waitForRelease))
  }
  render({world,pose:{car},view}){
    // Stay inside the car's footprint at barriers. A stable, wide field of
    // view makes closing distances readable regardless of the driver's speed.
    const camera=this.camera
    if(camera.aspect!==world.camera.aspect){
      camera.aspect=world.camera.aspect
      camera.fov=Math.min(88,Math.max(54,78/camera.aspect**.44))
      camera.updateProjectionMatrix()
    }
    const offset=car.spec.length*.36,s=Math.sin(car.yaw),c=Math.cos(car.yaw)
    const road=car.suspension.road
    const slope=road?.grade?road.grade*(s*road.nz-c*road.nx):0
    const y=(road?.baseY??0)+offset*slope+1.48+car.suspension.heave
    camera.position.set(car.x+offset*s,y,car.z+offset*c)
    camera.rotation.set(Math.atan(slope)-.105,car.yaw+Math.PI,0,'YXZ')
    // Keep spoilers and cockpit trim out of the sight line on every car.
    const visible=view.root.visible
    view.root.visible=false
    try{world.renderer.render(world.scene,camera)}
    finally{view.root.visible=visible}
  }
}

// The head unit on the dash. The card and progress styles began with
// enhanced-carplay-dashboard (MIT, see vendor/carplay-dashboard-LICENSE).
import * as T from 'three'
import {apps,icons,songTime} from './carplay.js'
import {screenLayout,screenSize,hitButton} from './carplay-layout.js'
import {palette,glyph,rounded,text,appIcon,drawCover,drawMap,drawCarPage} from './carplay-draw.js'

// One canvas per fitted screen. `native` is the display the car already
// had, kept as the matching app and drawn from its own canvas.
export class CarScreen{
  constructor(mesh,state,native){
    this.mesh=mesh
    this.state=state
    this.native=native
    const {width,height}=mesh.geometry.userData.screen??bounds(mesh.geometry)
    const [w,h]=screenSize(width/height)
    const canvas=this.canvas=document.createElement('canvas')
    canvas.width=w;canvas.height=h
    this.ctx=canvas.getContext('2d')
    this.map=new T.CanvasTexture(canvas)
    this.map.colorSpace=T.SRGBColorSpace
    this.map.anisotropy=4
    this.old=mesh.material.map
    this.show()
    this.page=0
    this.next=0
  }
  // With the apps off, the car shows its original display. A screen that
  // the game added disappears along with its mount.
  show(){
    const on=this.on=this.state.enabled
    if(this.native){
      this.mesh.material.map=on?this.map:this.old
      this.mesh.material.needsUpdate=true
    }else{
      this.mesh.material.map=this.map
      this.mesh.parent.visible=on
    }
    this.drawn=''
  }
  get paged(){return this.native?.app==='car'&&this.state.app==='car'}
  get layout(){return screenLayout(this.canvas.width,this.canvas.height,this.state.app,{paged:this.paged})}
  tap(u,v){
    const button=hitButton(this.layout,u*this.canvas.width,(1-v)*this.canvas.height)
    if(!button)return
    if(button.action==='page'){this.page^=1;this.next=0}
    else if(button.action!=='expand')this.state.dispatch(button.action,button.value)
    return button.action
  }
  update(car,track,paint){
    const {state}=this,now=performance.now()
    if(state.enabled!==this.on)this.show()
    if(!this.on)return this.native?.update(car,track)
    const live=state.app!=='spootify'
    const signature=[state.revision,Math.floor(state.position)].join()
    if(signature===this.drawn&&(!live||now<this.next))return
    this.drawn=signature
    this.next=now+(state.app==='car'?50:100)
    this.draw(car,track,paint)
    this.map.needsUpdate=true
  }
  draw(car,track,paint){
    const {ctx:c,state,layout}=this,{width:w,height:h}=this.canvas,{body}=layout
    c.fillStyle=palette.ground
    c.fillRect(0,0,w,h)
    const own=this.native?.app===state.app&&!(this.paged&&this.page)
    if(own){
      this.native.update(car,track)
      const image=this.native.canvas,fit=Math.min(body.w/image.width,body.h/image.height)
      const iw=image.width*fit,ih=image.height*fit
      c.drawImage(image,body.x+(body.w-iw)/2,body.y+(body.h-ih)/2,iw,ih)
    }
    else if(state.app==='maps')drawMap(c,body,car,track)
    else if(state.app==='car')drawCarPage(c,body,car,paint)
    else if(state.app==='spootify')this.player(c,layout)
    else this.home(c,layout,car,track)
    this.dock(c,layout)
  }
  dock(c,{buttons,kind}){
    for(const b of buttons.slice(0,kind==='strip'?1:4)){
      const cx=b.x+b.w/2,cy=b.y+b.h/2,size=Math.min(b.w,b.h)*.68
      const active=b.action==='home'?this.state.app==='home':b.value===this.state.app
      c.fillStyle=active?'#33456b':palette.dock
      c.fillRect(b.x,b.y,b.w,b.h)
      if(b.action==='home')glyph(c,icons.home,cx,cy,size*.86,palette.text)
      else appIcon(c,apps.find(app=>app.id===b.value),cx,cy,size)
    }
  }
  home(c,{kind,buttons},car,track){
    const {state}=this,{song}=state
    const bar=(x,y,w)=>{
      rounded(c,x,y,w,7,3.5,'#ffffff38')
      const part=Math.min(1,state.position/state.duration)
      if(part>.02)rounded(c,x,y,w*part,7,3.5,'#fff')
    }
    for(const b of buttons.slice(kind==='strip'?1:4)){
      const cx=b.x+b.w/2
      if(kind==='strip'){
        const app=apps.find(item=>item.id===b.value),size=Math.min(b.w*.7,b.h*.56)
        appIcon(c,app,cx,b.y+b.h*.4,size)
        text(c,app.name,cx,b.y+b.h*.84,b.h*.17)
      }else if(b.value==='maps')drawMap(c,b,car,track,{label:false})
      else if(b.value==='spootify'){
        const size=Math.min(b.h*.62,b.w*.66),wide=b.w/b.h>1.5
        if(wide){
          drawCover(c,song,b.x+b.h*.14,b.y+b.h*.14,b.h*.72)
          const room=b.w-b.h,big=Math.min(b.h*.24,room/5.5)
          text(c,song.title,b.x+b.h,b.y+b.h*.42,big,palette.text,700,'left',room)
          text(c,state.notice||song.artist,b.x+b.h,b.y+b.h*.64,big*.72,palette.muted,500,'left',room)
          bar(b.x+b.h,b.y+b.h*.8,room-b.h*.08)
        }else{
          drawCover(c,song,cx-size/2,b.y+b.h*.08,size)
          bar(b.x+b.w*.12,b.y+b.h*.96,b.w*.76)
          text(c,state.notice||song.title,cx,b.y+b.h*.83,Math.min(b.h*.13,30),palette.text,700,'center',b.w*.9)
        }
      }else{
        const s=Math.min(b.w*.3,b.h*.42)
        c.beginPath();c.arc(cx,b.y+b.h*.46,s,0,2*Math.PI);c.fillStyle=palette.play;c.fill()
        glyph(c,state.playing?icons.pause:icons.play,cx,b.y+b.h*.46,s*1.05,'#06230f')
      }
    }
  }
  player(c,{kind,body:b,buttons}){
    const {state}=this,{song}=state,[cover,...controls]=buttons.slice(kind==='strip'?1:4)
    c.fillStyle=song.tint
    c.fillRect(b.x,b.y,b.w,b.h)
    const tall=kind==='portrait',pad=cover.h*.1
    const size=tall?Math.min(cover.h*.66,b.w*.6):cover.h-2*pad
    const left=tall?b.x+(b.w-size)/2:b.x+pad
    drawCover(c,song,left,cover.y+(tall?pad*.5:pad),size)
    const tx=tall?b.x+b.w/2:left+size+pad*1.5,room=tall?b.w*.9:b.x+b.w-tx-12,align=tall?'center':'left'
    const big=Math.min(cover.h*(kind==='strip'?.4:tall?.12:.2),42,room/5.5)
    text(c,song.title,tx,cover.y+cover.h*(tall?.78:.38),big,palette.text,700,align,room)
    text(c,state.notice||song.artist,tx,cover.y+cover.h*(tall?.9:.66),big*.68,state.error?'#ffab9f':'#d5def0',500,align,room)
    const y=cover.y+cover.h-4,part=Math.min(1,state.position/state.duration)
    rounded(c,b.x+16,y,b.w-32,8,4,'#ffffff38')
    if(part>.005)rounded(c,b.x+16,y,(b.w-32)*part,8,4,'#fff')
    if(kind==='landscape')text(c,songTime(state.position)+' / '+songTime(state.duration),b.x+b.w-18,y-20,19,'#d5def0',600,'right')
    for(const control of controls){
      const main=control.action==='toggle',path=main?state.playing?icons.pause:icons.play:icons[control.action]
      const s=Math.min(control.w,control.h)*(main?.6:.48)
      const cx=control.x+control.w/2,cy=control.y+control.h*.56
      if(main){c.beginPath();c.arc(cx,cy,s*.8,0,2*Math.PI);c.fillStyle='#fff';c.fill()}
      glyph(c,path,cx,cy,main?s*.86:s,main?palette.ground:'#fff')
    }
  }
  dispose(){
    this.map.dispose()
    this.old?.dispose()
  }
}
function bounds(g){
  g.computeBoundingBox()
  const {min,max}=g.boundingBox
  return {width:max.x-min.x,height:Math.hypot(max.y-min.y,max.z-min.z)}
}

// Cars without a usable display get one, in metres in the chassis frame.
// +X is the driver's left, +Z points forward and pitch tilts the face up.
// The GT-R's sits flush over the static picture on its own console.
const mounts={
  r35:{at:[-.004,.928,.283],size:[.193,.1],pitch:.437,yaw:.125},
  laferrari:{at:[-.155,.752,.80],size:[.2,.12],pitch:.16,yaw:-.12,bezel:true},
  gt3rs:{at:[-.045,.85,.376],size:[.165,.094],pitch:.07,yaw:0,bezel:true},
  s13:{at:[.118,.838,.60],size:[.18,.106],pitch:.2,yaw:.08,bezel:true}
}
export function fitScreen(spec,plain){
  const mount=mounts[spec.id]
  if(!mount)return null
  const {at,size:[w,h],pitch,yaw,bezel}=mount
  const group=new T.Group()
  group.name='Carplay_Mount'
  group.position.fromArray(at)
  // The Silvia's simple stand-in dash is a little taller.
  if(plain)group.position.y+=.025
  group.rotation.set(pitch,yaw,0,'YXZ')
  const face=new T.PlaneGeometry(w,h).rotateY(Math.PI)
  face.userData.screen={width:w,height:h}
  const screen=new T.Mesh(face,new T.MeshBasicMaterial({toneMapped:false}))
  screen.name='Interior_Screen'
  if(bezel){
    const shell=new T.Mesh(new T.BoxGeometry(w+.012,h+.012,.012),
      new T.MeshStandardMaterial({color:0x0b0c10,roughness:.35,metalness:.3}))
    shell.position.z=.0075
    group.add(shell)
  }
  group.add(screen)
  return {group,screen}
}

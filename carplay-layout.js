import {apps} from './carplay.js'

// A short, wide stereo, an upright console or a regular tablet.
export function screenKind(aspect){
  return aspect>2.2?'strip':aspect<1?'portrait':'landscape'
}
export function screenSize(aspect){
  return screenKind(aspect)==='portrait'?[Math.round(560*aspect),560]:[640,Math.round(640/aspect)]
}

// Drawing and taps share these rectangles. Buttons are oversized because
// the whole screen can be under 150 pixels wide in the cockpit view.
export function screenLayout(w,h,app,{paged}={}){
  const kind=screenKind(w/h),buttons=[]
  const add=(action,x,y,bw,bh,value)=>buttons.push({action,value,x,y,w:bw,h:bh})
  let body
  if(kind==='portrait'){
    const bar=Math.round(h*.18),cell=w/4
    body={x:0,y:0,w,h:h-bar}
    add('home',0,h-bar,cell,bar)
    apps.forEach((item,i)=>add('open',cell*(i+1),h-bar,cell,bar,item.id))
  }else if(kind==='strip'){
    const bar=Math.round(h*.5)
    body={x:bar,y:0,w:w-bar,h}
    add('home',0,0,bar,h)
  }else{
    const bar=Math.round(w*.15),cell=h/4
    body={x:bar,y:0,w:w-bar,h}
    add('home',0,0,bar,cell)
    apps.forEach((item,i)=>add('open',0,cell*(i+1),bar,cell,item.id))
  }
  const {x,y,w:bw,h:bh}=body
  if(app==='home'){
    // The dock already holds every app, so Home shows the map and the song.
    if(kind==='strip')apps.forEach((item,i)=>add('open',x+bw/3*i,y,bw/3,bh,item.id))
    else if(kind==='portrait'){
      add('open',x,y,bw,bh*.62,'maps')
      add('open',x,y+bh*.62,bw*.7,bh*.38,'spootify')
      add('toggle',x+bw*.7,y+bh*.62,bw*.3,bh*.38)
    }else{
      add('open',x,y,bw*.56,bh,'maps')
      add('open',x+bw*.56,y,bw*.44,bh*.66,'spootify')
      add('toggle',x+bw*.56,y+bh*.66,bw*.44,bh*.34)
    }
  }else if(app==='spootify'){
    const top=kind==='strip'?bh*.46:bh*.6,third=bw/3
    add('expand',x,y,bw,top)
    ;['previous','toggle','next'].forEach((action,i)=>add(action,x+third*i,y+top,third,bh-top))
  }else if(paged)add('page',x,y,bw,bh)
  return {kind,body,buttons}
}
export function hitButton(layout,x,y){
  return layout.buttons.find(b=>x>=b.x&&x<b.x+b.w&&y>=b.y&&y<b.y+b.h)
}

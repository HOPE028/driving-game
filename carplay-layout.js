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
    // The same page as the pop-up: the course, the song and the tires.
    const song=(sx,sy,sw,sh)=>{
      add('open',sx,sy,sw,sh*.52,'spootify')
      ;['previous','toggle','next'].forEach((action,i)=>add(action,sx+sw/3*i,sy+sh*.52,sw/3,sh*.48))
    }
    if(kind==='strip'){
      add('open',x,y,bw*.28,bh,'maps')
      song(x+bw*.28,y,bw*.48,bh)
      add('open',x+bw*.76,y,bw*.24,bh,'car')
    }else if(kind==='portrait'){
      add('open',x,y,bw,bh*.4,'maps')
      song(x,y+bh*.4,bw,bh*.35)
      add('open',x,y+bh*.75,bw,bh*.25,'car')
    }else{
      add('open',x,y,bw*.5,bh,'maps')
      song(x+bw*.5,y,bw*.5,bh*.62)
      add('open',x+bw*.5,y+bh*.62,bw*.5,bh*.38,'car')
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

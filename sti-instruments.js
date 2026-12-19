// Printed controls for the STI's in-game cockpit. Only the small amber
// readout changes while driving. The rest of the fascia shares one atlas.
import * as T from 'three'

function surface(width,height){
  const canvas=document.createElement('canvas')
  canvas.width=width;canvas.height=height
  const ctx=canvas.getContext('2d'),map=new T.CanvasTexture(canvas)
  map.colorSpace=T.SRGBColorSpace
  ctx.textAlign='center';ctx.textBaseline='middle'
  return {ctx,map}
}

function label(c,text,x,y,size,color='#e6e8ec'){
  c.fillStyle=color
  c.font='bold '+size+'px Arial'
  c.fillText(text,x,y)
}

// One wrap around the original torus. Its inner seam sits just inside
// the driver's view of the rim, with perforations on both side grips.
export function steeringLeather(){
  const {ctx:c,map}=surface(2048,224)
  c.fillStyle='#17181d';c.fillRect(0,0,2048,224)
  for(const x of [0,1024,2048]){
    c.fillStyle='#0c0e12';c.fillRect(x-213,0,426,224)
    c.fillStyle='#1d1e22';c.fillRect(x-210,0,420,224)
    c.beginPath()
    for(let y=0;y<224;y+=8){
      for(let i=x-206+y%16/2;i<x+209;i+=8){
        c.moveTo(i+2,y);c.arc(i,y,2,0,2*Math.PI)
      }
    }
    c.fillStyle='#050509';c.fill()
  }
  c.fillStyle='#07080b';c.fillRect(0,81,2048,10)
  c.beginPath()
  for(let x=0;x<2048;x+=16){
    c.moveTo(x,81);c.lineTo(x+10,90)
    c.moveTo(x,90);c.lineTo(x+10,81)
  }
  c.lineWidth=2;c.strokeStyle='#aa3948';c.stroke()
  map.anisotropy=4
  return map
}

export function stiDisplay(model,spec){
  const screen=model.getObjectByName('Interior_Screen')
  const {ctx:c,map}=surface(384,144)
  screen.material.map=map
  // The physics model selects the front axle share each tick. Before
  // the first tick the clutch is at the rear-biased end of its range.
  let lastShare,lastBars
  function update(car){
    const front=Math.round(100*(car.frontShare||spec.frontDriveRange[0]))
    const bars=Math.round(32*car.rpm/spec.redline)
    if(front===lastShare&&bars===lastBars)return
    lastShare=front;lastBars=bars
    c.fillStyle='#170d0e';c.fillRect(0,0,384,144)
    const amber='#ff9864'
    label(c,'D C C D',69,26,24,amber)
    label(c,'A U T O',313,26,24,amber)
    label(c,'F',47,75,34,amber)
    label(c,front+' : '+(100-front),192,68,68,'#ffbd89')
    label(c,'R',337,75,34,amber)
    for(let i=0;i<32;i++){
      c.fillStyle=i>=bars?'#48241e':i>=28?'#ff3823':amber
      c.fillRect(17+i*11,110,8,17)
    }
    map.needsUpdate=true
  }
  update({rpm:spec.idleRpm})
  return update
}

export function stiLegends(){
  const {ctx:c,map}=surface(768,512)
  map.anisotropy=4
  c.fillStyle='#16171b';c.fillRect(0,0,768,512)
  // Three rotary controls, printed temperature scale and switch legends.
  for(let i=0;i<3;i++){
    const cx=144+240*i
    for(let j=0;j<21;j++){
      c.save();c.translate(cx,118);c.rotate(-2.2+j*.22)
      c.fillStyle=i!==1?'#d9dadc':j<10?'#4dacf5':j>10?'#f65045':'#ffffff'
      c.fillRect(-2,-110,5,j%5===0?17:10)
      c.restore()
    }
    label(c,['FAN','TEMP','MODE'][i],cx,222,22)
  }
  for(let i=0;i<6;i++){
    const cx=64+i*128
    c.fillStyle='#050609';c.fillRect(cx-63,244,126,64)
    c.fillStyle='#303138';c.fillRect(cx-58,248,116,54)
    label(c,['DISP','TRIP','SET','–','+','AUTO'][i],cx,277,i===3||i===4?38:24)
  }
  // Hazard switch, leather shift knob and steering boss.
  c.strokeStyle='#ff4d42';c.lineWidth=12
  c.beginPath();c.moveTo(88,356);c.lineTo(156,476);c.lineTo(20,476);c.closePath();c.stroke()
  c.strokeStyle='#dedfe2';c.lineWidth=4
  c.beginPath();c.moveTo(219,414);c.lineTo(333,414)
  for(let j=0;j<4;j++){
    const x=219+38*j
    c.moveTo(x,j===3?414:391);c.lineTo(x,437)
    if(j<3)label(c,1+2*j,x,373,28)
    label(c,j===3?'R':2+2*j,x,454,28,j===3?'#fa404b':undefined)
  }
  c.stroke()
  c.fillStyle='#e83157';c.font='italic 900 148px Arial'
  c.fillText('STI',565,426,296)
  return map
}

// Sample just the printed section needed by each control.
export function decal(g,x,y,w,h){
  const uv=g.attributes.uv
  for(let i=0;i<uv.count;i++){
    uv.setXY(i,(x+w*uv.getX(i))/768,1-(y+h*(1-uv.getY(i)))/512)
  }
  return g
}

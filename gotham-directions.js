// All the lettering and symbols for the freeway panels occupy the first
// eight rows of the same sheet as street names, liveries and transit.
// A numeral can be used at both the fork and on the approach, at any size.
export const directionRows=8
const green='#075746',blue='#143f6c',red='#842e25',amber='#934810'
const colors=[green,blue,red,amber]
const header='#edf8ef',gold='#ffcb49'

function alphabet(c,uv,y,h,chars,base,rows=1){
  const list=[...chars],cols=Math.ceil(list.length/rows)
  const pitch=c.canvas.width/cols
  c.fillStyle=base
  c.fillRect(0,y,c.canvas.width,h*rows)
  c.fillStyle=base===header?'#092431':'#fffefa'
  c.textAlign='center'
  c.textBaseline='alphabetic'
  c.font='bold '+h*.818+'px "Helvetica Neue",Arial,sans-serif'
  const letters=new Map()
  for(const [i,ch] of list.entries()){
    const x=(i%cols+.5)*pitch,t=y+Math.floor(i/cols)*h
    const w=Math.min(c.measureText(ch)?.width??.49*h,pitch-.181*h)
    c.fillText(ch,x,t+.766*h,w)
    const width=w+.038*h
    letters.set(ch,{step:width/(h*.948),uv:uv(x-width*.5,t+.026*h,width,h*.948)})
  }
  return letters
}

// One edge tile per background and one tile per arrow. Split the edge
// into corners and straight runs so the outline stays the same thickness.
function symbols(c,uv,y,h){
  const frames=[],icons=new Map(),d=h*2
  let x=0
  for(const bg of colors){
    c.fillStyle=bg
    c.fillRect(x,y,d,d)
    c.lineWidth=10
    c.strokeStyle='#f3fbef'
    c.beginPath()
    c.roundRect(x+28,y+28,d-56,d-56,27)
    c.stroke()
    const edges=[16,52,d-52,d-16]
    const border=edges.slice(0,3).map((a,i)=>edges.slice(0,3).map((v,j)=>
      uv(x+v,y+a,edges[j+1]-v,edges[i+1]-a)))
    frames.push(border)
    x+=d
  }
  function icon(key,color,angle,count=1){
    c.save()
    c.translate(x+d/2,y+d/2)
    c.fillStyle=color
    c.fillRect(-d/2,-d/2,d,d)
    c.fillStyle=key==='exit'?gold:'#fffefa'
    if(key==='closed'){
      c.strokeStyle=c.fillStyle
      c.lineWidth=33
      c.beginPath()
      c.moveTo(65,68)
      c.lineTo(65,-6)
      c.arc(10,-6,55,0,-Math.PI,true)
      c.lineTo(-45,27)
      c.stroke()
      c.beginPath()
      c.moveTo(-89,18)
      c.lineTo(-45,76)
      c.lineTo(-1,18)
      c.fill()
    }else if(key==='sand'){
      c.font='900 176px Arial'
      c.fillText('!',0,64,68)
    }else for(let k=0;k<count;k++){
      c.save()
      if(count===2){
        c.translate(k===0?-45:45,0)
        c.scale(.59,.59)
      }
      c.rotate(angle)
      c.beginPath()
      c.moveTo(0,-79)
      c.lineTo(61,-9)
      c.lineTo(18,-9)
      c.lineTo(18,78)
      c.lineTo(-18,78)
      c.lineTo(-18,-9)
      c.lineTo(-61,-9)
      c.closePath()
      c.fill()
      c.restore()
    }
    c.restore()
    const row=icons.get(key)??[]
    row.push(uv(x+10,y+10,d-20,d-20))
    icons.set(key,row)
    x+=d
  }
  for(const n of [1,2]){
    icon('exit',green,Math.PI/4,n)
    icon('through',green,0,n)
  }
  icon('drop',amber,-Math.PI/4)
  icon('bridge',blue,0)
  icon('closed',red,0)
  icon('sand',amber,0)
  return {frames,icons}
}

// Partition the face itself. No text stickers coplanar with the board,
// no alpha discard in mirrors, and the same vertices at every distance.
function writer(b,f,x,y,z,width,height,W,H){
  const tile=(u,v,w,h,uv,tint=0xffffff)=>{
    if(w<.0001||h<.0001)return
    f.wall(b.boards,x+((u+w*.5)/W-.5)*width,y+(.5-(v+h*.5)/H)*height,
      z,w*width/W,h*height/H,uv,tint,1.28)
  }
  function text(u,v,w,h,letters,line,tint){
    const parts=[...line].map(ch=>letters.get(ch))
    const advance=parts.reduce((s,p)=>s+p.step,0)
    const size=Math.min(h,w*.926/advance)
    const pad=(w-size*advance)/2,space=letters.get(' ').uv
    tile(u,v,pad,h,space,tint)
    let edge=u+pad
    for(const part of parts){
      const span=size*part.step
      tile(edge,v,span,h,part.uv,tint)
      edge+=span
    }
    tile(edge,v,pad,h,space,tint)
  }
  return {tile,text}
}

function bank(type){
  if(type==='closed')return 2
  if(type==='sand'||type==='drop')return 3
  return type==='beach'||type==='bridge'?1:0
}

export function directionSheet(b,c,h,signs,describe){
  const W=c.canvas.width,H=c.canvas.height
  const uv=(x,y,w,t)=>[x/W,1-(y+t)/H,(x+w)/W,1-y/H]
  const chars=colors.map(()=>new Set(' '))
  const titles=new Set(' ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789')
  for(const {faces} of signs)for(const face of faces){
    const {title,distance}=describe(face)
    for(const ch of title)titles.add(ch)
    for(const ch of face.name+distance)chars[bank(face.type)].add(ch)
  }
  const fonts=chars.map((set,i)=>alphabet(c,uv,i?(i+1)*h:0,h,set,colors[i],i?1:2))
  const plaque=alphabet(c,uv,5*h,h,titles,header)
  const {frames,icons}=symbols(c,uv,6*h,h)
  function tab(f,y,number){
    const {text}=writer(b,f,0,y,-.08,1.98,.42,128,27)
    text(0,0,128,27,plaque,'EXIT '+number,0xffd358)
  }
  function panel(f,x,y,w,face){
    const {title,distance,lines}=describe(face)
    const {type,lanes}=face,exit=type==='exit',k=bank(type)
    const {text,tile}=writer(b,f,x,y,-.41,w,2.69,256,112)
    const edge=frames[k],letters=fonts[k]
    // A narrow sliver must never select a mip that includes the white rim.
    const [l,v,r,t]=edge[1][1]
    const fill=[(l+r)/2,(v+t)/2,(l+r)/2,(v+t)/2]
    // The strip ends meet longer edges. Matching paint keeps subpixel
    // gaps in the printed face from flashing black as the car moves.
    f.wall(b.boards,x,y,-.207,w,2.69,fill,0xffffff,1.28)
    const X=[0,9,247,256],Y=[0,9,103,112]
    for(let i=0;i<3;i++)for(let j=0;j<3;j++)if(i!==1||j!==1)
      tile(X[j],Y[i],X[j+1]-X[j],Y[i+1]-Y[i],edge[i][j])
    text(9,9,distance?148:238,27,plaque,title,exit?0xffd358:k===2?0xffdfaf:0xffffff)
    if(distance)text(157,9,90,27,letters,distance)
    const key=k===1?'bridge':(k||exit)?type:'through'
    const pair=lanes===2&&k===0,span=pair?66:53,start=exit?247-span:9
    const gap=(67-span)/2
    tile(start,36,span,gap,fill)
    tile(start,36+gap,span,span,icons.get(key)[pair?1:0])
    tile(start,103-gap,span,gap,fill)
    const a=exit?9:start+span,len=238-span
    if(lines.length===1){
      tile(a,36,len,9,fill)
      text(a,45,len,49,letters,lines[0])
      tile(a,94,len,9,fill)
    }else for(const [i,line] of lines.entries())text(a,36+i*33.5,len,33.5,letters,line)
  }
  return {tab,panel}
}

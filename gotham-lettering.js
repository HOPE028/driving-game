// The name panels share three existing rows of the road sign texture.
// One row per typeface gives every letter the full row height, even on
// the 40 metre stadium sign. Layout is computed once per landmark.
export const typeRows=3
const alphabet=' ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789&-.'
const carved=new Set(['hall','cathedral','library','courthouse','museum','college',
  'observatory','gatehouse','customs','borough','estate','asylum','pavilion'])
const gilt=new Set(['wayne','uptown','plaza','heights','bank','exchange','state','diamond','news',
  'opera','orpheum','parkBank','yacht','glass','marlowe','atelier','club'])
const transit=new Set(['central','ferryHall','station','elevated','airport','control'])
const stage=new Set(['opera','orpheum','club','square','arcade','wheel'])

function finish(kind){
  if(carved.has(kind))return [0,kind==='cathedral'?0xfff1da:0xfff7e7,kind==='cathedral'?.412:.463]
  if(gilt.has(kind))return [1,stage.has(kind)?0xffdbc3:0xfff2d8,1.33]
  if(transit.has(kind))return [2,0xa7ffe6,1.37]
  if(stage.has(kind))return [2,0xffb9ce,1.67]
  if(['hospital','police'].includes(kind))return [2,0xbcddff,1.33]
  return [2,0xffcf86,1.12]
}

function alphabetRow(c,row,y,h){
  const W=c.canvas.width,H=c.canvas.height,pitch=W/alphabet.length
  const stone=row===0,metal=row===1
  const band=(pos,thick,ink)=>{
    c.fillStyle=ink
    c.fillRect(0,Math.round(y+h*pos),W,Math.max(1,Math.round(h*thick)))
  }
  band(0,1,stone?'#d6c9b7':metal?'#21171a':'#102130')
  if(stone){
    for(const t of [.063,.912]){
      band(t,.028,'#938677')
      band(t+.028,.008,'#fff8e5')
    }
    for(let i=1;i<31;i++)band(i/32,.006,i%2?'#341b1408':'#ffffff09')
  }else if(metal){
    for(const t of [.075,.121,.865,.911])band(t,.018,'#bb8c49')
  }else{
    for(const t of [.06,.917])band(t,.028,'#6c898b')
  }
  c.textAlign='center'
  c.textBaseline='alphabetic'
  c.font=(row===2?'800 ':'bold ')+h*(metal?.738:.788)+'px '+
    (stone?'"Times New Roman",serif':metal?'Georgia,serif':'"Helvetica Neue",Arial,sans-serif')
  const letters=new Map()
  const uv=(x,w)=>[(x-w/2)/W,1-(y+.965*h)/H,(x+w/2)/W,1-(y+.035*h)/H]
  for(const [i,ch] of [...alphabet].entries()){
    const x=(i+.5)*pitch
    const width=Math.min(c.measureText(ch)?.width??h*.54,pitch-.194*h)
    const paint=(dy,hue)=>{
      c.fillStyle=hue
      c.fillText(ch,x,y+h*(.78+dy),width)
    }
    // For incised lettering the bottom lip catches the light. Brass
    // stands proud of the backing with a small shadow underneath.
    if(stone){
      paint(.031,'#fffbe3')
      paint(-.018,'#756253')
      paint(0,'#352a26')
    }else if(metal){
      paint(.038,'#040307')
      paint(.023,'#bf7832')
      paint(-.012,'#fffbe6')
      paint(0,'#ffe8ae')
    }else paint(0,'#fffbf4')
    const step=width+.118*h
    letters.set(ch,{step,uv:uv(x,step)})
  }
  return letters
}

export function nameplates(b,c,top,h){
  const faces=[],names=new Map()
  c.save()
  for(let i=0;i<typeRows;i++)faces.push(alphabetRow(c,i,top+i*h,h))
  c.restore()
  b.caption=(frame,site,y,d,width)=>{
    if(!names.has(site)){
      const [row,tint,gain]=finish(site.kind)
      const face=faces[row],pad=face.get(' ')
      const letters=Array.from(site.name.toUpperCase(),ch=>face.get(ch)??pad)
      const total=letters.reduce((n,g)=>n+g.step,0)
      const scale=Math.min(.921/total,1/(h*(row===2?10:9.5)))
      const side=(1-total*scale)/2
      const glyphs=letters.map(({step,uv})=>({span:step*scale,uv}))
      const end={span:side,uv:pad.uv}
      names.set(site,{pieces:[end,...glyphs,end],tint,gain})
    }
    const {pieces,tint,gain}=names.get(site)
    let edge=-width/2
    for(const {span,uv} of pieces){
      const w=span*width
      frame.wall(b.boards,edge+w/2,y,d,w,width/12,uv,tint,gain)
      edge+=w
    }
  }
}

// Deep interiors seen through the street doors. A bank of doors shares
// one perspective and one floor level, including the narrow sidelights.
// The door leaves and street reflections are in front of these images.
export function vestibule({c,label,line,random},style){
  const hall=style==='bank',residence=style==='home'
  const dark=hall?'#182637':residence?'#25151a':'#1a1820'
  const light=hall?'#b1e5f9':residence?'#ffd9a2':'#ffe0aa'
  const trim=hall?'#617e91':residence?'#aa724a':'#c39960'
  const stone=hall?'#365271':residence?'#5b3325':'#72533d'
  const paint=(x,y,w,h,color)=>{
    c.fillStyle=color
    c.fillRect(x,y,w,h)
  }
  const polish=(a,b,...stops)=>{
    const g=c.createLinearGradient(0,a,0,b)
    stops.forEach((v,i)=>g.addColorStop(i/(stops.length-1),v))
    return g
  }
  const spot=(x,y,r,hue)=>{
    const g=c.createRadialGradient(x,y,0,x,y,r)
    g.addColorStop(0,hue)
    g.addColorStop(1,hue.slice(0,7)+'00')
    paint(x-r,y-r,r*2,r*2,g)
  }
  paint(0,0,512,256,polish(0,250,dark,stone,dark))
  paint(0,0,512,90,polish(0,88,stone,dark,stone))
  for(let i=-6;i<=6;i++){
    const l=256+i*73
    line([l,0,256+(l-256)*.285,94],dark,6)
    line([l+7,0,256+(l-249)*.285,94],trim,1.8)
  }
  for(const y of [8,44,66,80]){
    paint(0,y,512,4,dark)
    paint(0,y+4,512,1,light)
    for(let i=-6;i<6;i++){
      const x=256+(i+.5)*73*(1-(y+8)/130)
      spot(x,y+11,26,light+'65')
      paint(x-6,y+9,12,3,light)
    }
  }
  paint(0,167,512,89,polish(166,256,dark,trim,stone,dark))
  for(let i=-6;i<=6;i++)line([256+i*33,167,256+i*113,256],dark+'ae',1.6)
  for(const y of [171,182,204,241])paint(0,y,512,1,dark)
  // Two galleries with diminishing piers and reflected downlights.
  for(const side of [-1,1]){
    for(let j=3;j>=0;j--){
      const r=1/(1+.43*j),w=42*r,x=256+side*222*r,y=119-87*r
      paint(x-w/2,y,w,179*r,dark)
      paint(x-w*.43,y,w*.66,179*r,stone)
      paint(x-w*.43,y,w*.11,179*r,trim)
      paint(x-w*.34,y+8*r,w*.46,2.6*r,light)
      paint(x-w*.34,y+156*r,w*.46,4*r,trim)
      spot(x,123,42*r,light+'81')
      paint(x-w*.17,119-19*r,w*.21,34*r,light)
      paint(x-w*.17,131+54*r,w*.22,62*r,light+'51')
      spot(x,127+74*r,32*r,light+'6c')
    }
    const u=256+side*46
    paint(u-31,93,62,77,dark)
    paint(u-26,106,52,63,polish(107,167,stone,trim,stone))
    paint(u-1,106,2,63,dark)
    paint(u-7,98,14,3,light)
    if(residence){
      // Mail slots behind the concierge.
      for(let j=0;j<6;j++)for(let i=0;i<5;i++){
        paint(u-24+i*10,107+j*9,9,8,dark)
        paint(u-23+i*10,108+j*9,5,2,light)
      }
    }
    const x=256+side*156
    paint(x-8,149,16,47,dark)
    paint(x-13,151,26,4,trim)
    for(let i=0;i<54;i++){
      const a=random()*6.28,r=Math.sqrt(random())
      const X=x+Math.sin(a)*27*r,Y=132+Math.cos(a)*32*r
      line([x,154,X,Y,X+6,Y-1],i%3?'#19261d':'#485231',2.5)
    }
  }
  paint(162,153,188,41,dark)
  for(let i=0;i<37;i++)paint(164+5*i,157,2,30,trim)
  paint(160,153,192,5,light)
  paint(166,186,180,3,light)
  spot(244,163,85,light+'82')
  for(const x of [201,295]){
    paint(x-11,139,23,12,dark)
    paint(x-1,151,2,3,trim)
  }
  if(hall){
    paint(151,55,210,37,dark)
    for(let i=0;i<45;i++){
      const h=4+random()*21
      paint(159+i*4.3,85-h,2,h,i%4?'#80dfce':'#df6a6c')
    }
  }else{
    for(let i=-4;i<=4;i++){
      const x=256+i*13,y=67-Math.abs(i)*6
      paint(x-1,0,2,y,trim)
      spot(x,y,20,light+'ca')
      paint(x-3,y-8,6,18,light)
    }
  }
  label(residence?'RESIDENTS':hall?'EXCHANGE':'RECEPTION',256,179,10,light,100,'bold Georgia')
  // A faint second image of the lobby in the polished floor.
  paint(168,196,177,4,light+'6c')
  paint(180,205,145,2,light+'53')
}

// Subdivide a single print into two ticker tapes and three brass
// directories. Use the same pixel boxes for drawing and for sampling.
export const marques={
  quoteA:[0,0,512,48],quoteB:[0,48,512,48],
  wayne:[0,96,116,160],heights:[116,96,116,160],
  plaza:[232,96,116,160],diamond:[348,96,164,160]
}

export function directory({c,fill,line,label}){
  fill('#07101b')
  for(const [i,row] of [
    ['GTX 417.24','WW 23.12','FAL 19.50'],
    ['TRI  51.03','AN 73.41','PLZ 105.25']
  ].entries()){
    for(const [j,value] of row.entries()){
      const x=j*166+12,y=i*48+24,rise=i===0?j!==2:j===1
      const ink=rise?'#62edc4':'#ff7a63',t=rise?-1:1
      line([x,y-6*t,x+14,y-6*t,x+7,y+6*t],ink,1,true)
      label(value,x+87,y+1,24,ink,124,'bold monospace')
    }
    for(let j=2;j<=46;j+=4){
      c.fillStyle='#101b2988'
      c.fillRect(1,i*48+j,510,1)
    }
  }
  for(const [name,mark,title,lines,bg] of [
    ['wayne','W','WAYNE',['TOWER','GOTHAM CITY'],'#101c21'],
    ['heights','H','HEIGHTS',['RESIDENCES','U P T O W N'],'#10362f'],
    ['plaza','GP','GOTHAM',['P L A Z A','H O T E L'],'#421628'],
    ['diamond','◇','DIAMOND',['FINE JEWELRY','G A L L E R Y'],'#171c2c']
  ]){
    const [x,y,w,h]=marques[name],half=x+w/2
    c.fillStyle=bg
    c.fillRect(x,y,w,h)
    c.strokeStyle='#d8b675'
    for(const d of [6,9]){
      c.lineWidth=d===6?2:1
      c.strokeRect(x+d,y+d,w-2*d,h-2*d)
    }
    label(mark,half,y+49,51,'#ffde9d',w-36,'bold Georgia')
    label(title,half,y+90,21,'#fff0c6',w-30,'bold Georgia')
    label(lines[0],half,y+108,13,'#ddbe8d',w-28,'bold Georgia')
    label(lines[1],half,y+132,11,'#ffda91',w-28,'bold Arial')
  }
}

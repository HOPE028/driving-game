// Draw the borough's five-tower crest and the civic departments' devices
// as woven emblems. The brass finials and the folds are modelled separately.
const linen='#ffe4ae',foil='#cb9e54'
export const authorities=['hall','courthouse','library','bank']

function crest({c,line},name,x,y,r){
  function circle(X,Y,R,ink,stroke=0){
    c.beginPath()
    c.arc(X,Y,R,0,Math.PI*2)
    if(stroke){
      c.strokeStyle=ink
      c.lineWidth=stroke
      c.stroke()
    }else{
      c.fillStyle=ink
      c.fill()
    }
  }
  circle(x,y,r+6,foil,2)
  circle(x,y,r,'#091930')
  circle(x,y,r,linen,2)
  if(name==='hall'){
    for(let j=-2;j<=2;j++){
      const a=x+6*j,h=y-15+Math.abs(j)*6
      line([a-2.5,y+11,a-2.5,h,a,h-4,a+2.5,h,a+2.5,y+11],linen,1,true)
    }
    line([x-12,y+15,x+12,y+15],foil,2)
  }else if(name==='library'){
    for(const d of [-1,1]){
      const a=x+18*d
      line([x,y+14,x,y-9,x+8*d,y-14,a,y-14,a,y+10,x+9*d,y+10],linen,1,true)
      for(let j=0;j<4;j++)line([x+5*d,y-6+j*4,x+15*d,y-9+j*4],foil,1)
      line([x+1*d,y+14,x+10*d,y+13,x+21*d,y+13,x+21*d,y-9],foil,1.5)
    }
  }else if(name==='courthouse'){
    line([x,y-18,x,y+14],foil,3)
    line([x-9,y+15,x+9,y+15],linen,3)
    line([x-15,y-9,x+15,y-9],linen,2)
    for(const sign of [-1,1]){
      const X=x+sign*13
      line([X-7,y+5,X,y-10,X+7,y+5],linen,1.4)
      line([X-8,y+4,X+8,y+4,X+4,y+9,X-5,y+9],foil,1,true)
    }
    circle(x,y-13,4,linen)
  }else{
    circle(x,y,19,foil,2)
    for(let j=0;j<10;j++){
      const a=Math.PI*j/5
      line([x,y,x+18*Math.sin(a),y+18*Math.cos(a)],linen,2.3)
    }
    circle(x,y,6,foil)
  }
}

export function standards(p){
  const {c,label,line}=p
  for(const [i,id] of authorities.entries()){
    const x=i*128,t=x+64
    c.fillStyle=['#0c2845','#551c26','#10433f','#1d2436'][i]
    c.fillRect(x,0,128,256)
    c.strokeStyle=foil
    for(const d of [8,12]){
      c.lineWidth=d===8?3:1
      c.strokeRect(x+d,d,128-2*d,256-2*d)
    }
    for(const y of [26,214,221])line([x+19,y,x+109,y],foil,2)
    crest(p,id,t,91,37)
    label('GOTHAM',t,163,19,linen,94,'bold Georgia')
    label(['C I T Y   H A L L','J U S T I C E','L I B R A R Y','NATIONAL BANK'][i],t,185,14,linen,92,'bold Georgia')
    for(let j=4;j<251;j+=3)line([x+4,j,x+124,j],'#21181823',1)
  }
}

export function bookcases({c,fill,line,random}){
  fill('#150f15')
  const palette=['#804129','#573236','#1a3643','#907257','#37504d','#392e28','#5f3721','#857258','#34516b']
  for(let tier=0;tier<6;tier++){
    const y=38+tier*41
    for(let x=4;x<503;){
      const w=4+Math.floor(random()*10),h=17+Math.floor(random()*16)
      const offset=random()>.91?4:0
      line([x,y,x+offset,y-h,x+offset+w-1,y-h,x+w-1,y],palette[Math.floor(random()*palette.length)],1,true)
      for(const t of [4,6,h-4])line([x+offset*t/h,y-t,x+offset*t/h+w-1,y-t],random()<.53?foil:'#31211f',1)
      line([x+1,y,x+1+offset,y-h],'#f1c88045',1.4)
      x+=w+offset
    }
    line([0,y+2,512,y+2],'#542817',6)
    line([0,y-.6,512,y-.6],'#e2a261',1.25)
  }
  for(const x of [5,128,256,384,507]){
    line([x,1,x,255],'#37231c',9)
    line([x-1,1,x-1,255],'#9a7344',1.4)
  }
  for(const x of [64,192,320,448]){
    const glow=c.createRadialGradient(x,1,7,x,1,171)
    glow.addColorStop(0,'#ffcb74b8')
    glow.addColorStop(.53,'#febd621c')
    glow.addColorStop(1,'#08061226')
    c.fillStyle=glow
    c.fillRect(x-64,1,128,254)
  }
}

export function lintels(p){
  const {c,line,label}=p
  for(const [i,name] of authorities.entries()){
    const y=32+i*64
    c.fillStyle=['#0e263c','#392129','#1a3233','#192632'][i]
    c.fillRect(0,y-32,512,64)
    for(const h of [-26,-23,23,26])line([6,y+h,506,y+h],foil,1.4)
    for(const x of [44,468]){
      c.save()
      c.translate(x,y)
      c.scale(.52,.52)
      crest(p,name,0,0,33)
      c.restore()
    }
    label(['OFFICE OF THE MAYOR','COURTS OF JUSTICE','THE READING ROOM','NIGHT DEPOSIT'][i],256,y+1,
      27,linen,339,'bold Georgia')
  }
}

// Oak panels on the secondary doors in the colonnade. Keep the recessed
// panels and the gilded borders in one print across the pair of leaves.
export function carvedDoors({c,fill,line,random}){
  fill('#24181b')
  for(let i=0;i<2;i++){
    const u=i*256
    for(let k=0;k<120;k++){
      const x=u+9+random()*238
      line([x,2,x+random()*4,255],'#6738215c',1+random()*3)
    }
    for(const x of [u+22,u+137])for(const y of [12,101,190]){
      const h=y===190?54:79
      c.fillStyle='#48281d'
      c.fillRect(x,y,97,h)
      for(const a of [1,6,11]){
        line([x+a,y+h-a,x+a,y+a,x+97-a,y+a],a===1?'#180f15':'#b57747',2.7)
        line([x+a,y+h-a,x+97-a,y+h-a,x+97-a,y+a],a===1?'#a27643':'#130f16',2.8)
      }
      line([x+48,y+16,x+77,y+h/2,x+48,y+h-16,x+18,y+h/2,x+48,y+16],foil,1.7)
    }
  }
  for(const x of [6,254,505])line([x,0,x,256],'#0e1014',7)
}

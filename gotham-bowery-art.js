// Glass separates these interiors from the pavement. Paint the back
// wall once, leaving the fixtures closest to the glass in real relief.
function painter(c){
  function rect(x,y,w,h,color){
    c.fillStyle=color
    c.fillRect(x,y,w,h)
  }
  function grad(y,Y,...ink){
    const g=c.createLinearGradient(0,y,0,Y)
    ink.forEach((color,i)=>g.addColorStop(i/(ink.length-1),color))
    return g
  }
  function spot(x,y,r,color){
    const g=c.createRadialGradient(x,y,.3,x,y,r)
    g.addColorStop(0,color)
    g.addColorStop(1,'transparent')
    rect(x-r,y-r,r*2,r*2,g)
  }
  return {rect,spot,grad}
}

const nearBlack='#0f0b1b',gold='#ffdd9c',ruby='#ff3554',brass='#b8784f'

// Amber bottle shelves and the icy blue mirrors of the old cold store.
export function backbar({c,fill,line,random}){
  const {rect,spot,grad}=painter(c)
  fill(grad(0,241,'#120b17','#50102c','#110c15'))
  for(let j=0;j<4;j++){
    const x=23+119*j
    rect(x,20,107,132,grad(23,150,'#211430','#45213d','#24627b','#e8a379'))
    for(let i=0;i<3;i++){
      const y=65+i*39
      rect(x,y-35,107,34,grad(y-35,y,'#130e2400',j%3?'#ff9a48':'#5de2ff'))
      for(let k=0;k<10;k++){
        const a=x+7+k*10+random()*2,h=14+random()*11,r=2+random()*2
        const hue=['#48192b','#381922','#292330','#792f12','#073039'][Math.floor(random()*5)]
        rect(a-r,y-.67*h,r*2,h*.67,hue)
        rect(a-1.54,y-h,3.1,h,hue)
        rect(a-r+.72,y-.57*h,.93,.43*h,'#ffcea9b9')
        rect(a-r+1,y-.48*h,r*2-1.8,h*.27,k%4?'#dfb479':'#ecd7ce')
        rect(a-1.68,y-h,3.4,2.1,gold)
      }
      rect(x-2,y,111,5,nearBlack)
      rect(x,y+2,107,1.32,gold)
    }
    for(const p of [x-6,x+111]){
      rect(p,17,5,136,nearBlack)
      rect(p+2,18,1,131,brass)
    }
    spot(x+45,133,66,'#ff6c3357')
  }
  for(const y of [12,17,152,158])rect(0,y,512,2,ruby)
  rect(0,164,512,92,grad(164,251,'#221421','#06050f','#6a1525'))
  for(let i=0;i<63;i++)rect(i*8,183,2,51,'#9f4840')
  rect(0,160,512,14,grad(160,174,gold,'#5b3241',nearBlack))
  for(let i=0;i<26;i++){
    const x=12+random()*484,y=144+random()*9
    line([x-4,y,x,y+6,x,y+11,x-3,y+11,x+4,y+11,x,y+11,x,y+6,x+4,y],'#ffe0afa8',1)
  }
  for(const x of [66,171,275,373,464]){
    const h=41+Math.sin(x)*16
    line([x,0,x,h],nearBlack,3)
    spot(x,h+4,49,'#ff874ba6')
    line([x-17,h+5,x-7,h-9,x+7,h-9,x+17,h+5],nearBlack,2,true)
    rect(x-17,h+5,34,3,gold)
    spot(x,h+8,21,'#ffe3accc')
  }
}

// A red velvet stair leading down to the dance floor. The highlights
// turn inwards with the handrails so the vanishing point stays visible.
export function velvet({c,fill,line,label}){
  const {rect,spot,grad}=painter(c)
  fill(grad(0,256,'#190d16','#670a2f','#2d0c19','#060513'))
  for(let i=-27;i<28;i++){
    const x=256+i*10
    rect(x,0,6,180,'#f52a3c34')
    rect(x+5,0,3,180,'#10081a77')
  }
  for(let i=0;i<7;i++){
    const half=221-i*23,h=28+i*12.5
    rect(256-half,h,half*2,4,i%2?'#f06144':ruby)
    for(const dir of [-1,1]){
      const x=256+dir*half
      rect(x-3,h,5,162,brass)
      rect(x,h,2,151,gold)
      spot(x,h,33,'#ff73476d')
    }
  }
  rect(177,110,158,86,nearBlack)
  label('DOWNSTAIRS',256,128,16,gold,121,'bold Georgia')
  for(let i=-5;i<=5;i++){
    const x=256+i*11
    rect(x,140,4,40,i%2?'#eb305e':'#7935d4')
  }
  spot(251,168,70,'#ff1f6288')
  for(let i=0;i<11;i++){
    const y=158+i*4+i*i*.56,r=73+15*i
    rect(256-r,y,r*2,16,i%2?'#51132a':'#461020')
    rect(256-r,y,r*2,1.6,'#ff6c52')
    for(const dir of [-1,1])rect(254+dir*r*.86,y,6,14,brass)
  }
  for(const dir of [-1,1]){
    for(const dy of [0,7])line([256+dir*73,145+dy,256+dir*245,206+dy],dy?brass:gold,3)
    for(let j=0;j<6;j++)rect(256+dir*(82+28*j),149+j*10,3,57,gold)
  }
}

export const clubPrints={
  blade:[0,0,48,256],afters:[48,0,208,128],staff:[48,128,208,64],
  ice:[48,192,208,64],frost:[256,0,256,160],stage:[256,160,256,96]
}

export function iceHouse({c,fill,line,label,random}){
  fill('#100f1b')
  const {rect,spot,grad}=painter(c)
  for(const x of [5,42])rect(x,5,1.6,246,ruby)
  for(const [j,ch] of [...'ICEBERG'].entries()){
    spot(23,33+j*32,21,'#fb093caa')
    label(ch,24,33+j*32,26,'#ffccb5',27,'bold Georgia')
  }
  rect(53,5,198,118,grad(5,123,'#0e131f','#263046','#0c0a19'))
  c.lineJoin='round'
  for(const width of [4,1.2])for(const x of [138,148,158]){
    line([x-61,68,x,18,x+61,68,x,54,x-61,68],width===4?'#1a86b9':'#b6fbff',width)
  }
  label('POLAR',151,82,28,'#beedff',173,'italic bold Georgia')
  label('S A T U R D A Y    /    1 0   P M',151,106,10,'#95cce4',165)
  rect(53,133,198,54,'#661729')
  label('STAGE DOOR',152,154,19,'#ffd9ae',172)
  label('S T A F F   O N L Y',152,174,11,'#ffa592')
  rect(53,197,198,54,'#104652')
  label('COLD STORAGE',152,218,21,'#d5eee6',166,'bold Georgia')
  label('TRIBUNE ST.   •   1926',152,239,12,'#9ccdd3')
  // A weathered advertisement survives on the side of the cold store.
  rect(260,4,248,152,'#4b302a')
  for(let j=0;j<19;j++)for(let k=-1;k<11;k++){
    const x=260+k*23+j%2*11,y=4+j*8
    rect(Math.max(260,x),y,Math.min(508,x+22)-Math.max(260,x),7,random()<.5?'#873d31':'#76372b')
  }
  c.save()
  c.globalAlpha=.86
  rect(267,12,234,136,'#133943')
  for(const dy of [0,121])rect(276,19+dy,217,2,'#d5bd98')
  label('EST.  1926',384,34,11,'#fbca9e',130,'bold Georgia')
  label('TRIBUNE',384,61,35,'#ffdda5',204,'bold Georgia')
  label('ICE CO.',384,98,44,'#a7f3fb',197,'italic bold Georgia')
  label('C O L D   S T O R A G E',384,126,13,'#ffdec1',187)
  c.globalAlpha=.35
  for(let j=1;j<19;j++)rect(261,j*8+3,245,1.5,'#26191a')
  for(let i=0;i<730;i++)rect(265+random()*238,8+random()*133,random()*5,random()*2,'#b47c5e')
  c.restore()
  rect(261,165,246,86,'#32131f')
  for(const h of [172,242])rect(269,h,230,1.5,brass)
  label('THE   ICE   ROOM',384,199,22,'#ffd497',211,'bold Georgia')
  label('LIVE    •    EVERY  NIGHT',384,224,13,'#ff9a81',196)
}

// A continuous wall of pantry goods is visible behind the stalls.
// Vary the cooler doors, shelf lengths and stock rather than repeating a
// single crate across the shop. The nearer slatted counters are separate.
export function pantry({c,fill,line,random}){
  const {rect,spot,grad}=painter(c)
  fill(grad(1,251,'#48312a','#171614','#795038'))
  const stock=['#da6136','#aba143','#7f9039','#ddab4a','#ddcfac','#782828','#ec9156']
  for(let k=0;k<5;k++){
    const x=7+k*101
    for(let j=0;j<5;j++){
      const y=71+j*34
      rect(x,y-32,94,31,grad(y-32,y,'#f7aa4d','#774726','#2a201c'))
      const jars=(k+j)%3
      const cols=jars?8:5
      for(let i=0;i<cols;i++){
        const w=93/cols,u=x+1+i*w,a=stock[(k*3+j+Math.floor(i/3))%stock.length]
        const h=(jars?16:21)+random()*8
        rect(u,y-h,w-2,h,a)
        if(jars)rect(u+.8,y-h-2,w-3,3,k%2?'#ddd1a9':'#94321b')
        else line([u+1,y-h-2,u+w-2,y-h-2,u+w-4,y-h+6,u+3,y-h+6],'#e4bf77',1,true)
        rect(u+w*.42,y-h,w*.45,h,'#20091344')
        rect(u+1,y-h*.7,w-4,h*.43,jars?'#f8e4b2':'#5b2913')
        rect(u+2,y-h*.5,w-6,2,jars?'#93341e':gold)
        rect(u+1,y-h+3,1.2,h-4,'#ffe77f8a')
      }
      rect(x-1,y,96,5,'#21170e')
      rect(x,y+1.5,94,1.6,'#b8845d')
      for(let i=0;i<3;i++)rect(x+14+31*i,y+1,7,4,'#fff2bf')
    }
    rect(x-4,27,4,199,'#152321')
    rect(x-3,31,1.3,191,'#d7a65f')
    rect(x,31,94,5,'#fff9bc')
    spot(x+46,38,48,'#ffda7696')
    for(let j=0;j<31;j++){
      const u=x+random()*93
      line([u,31,u+random()*28-15,5+random()*25],j%3?'#416434':'#809038',3)
    }
    rect(x,212,96,44,'#104338')
    rect(x+4,219,87,37,'#0e3129')
  }
}

const goods=[
  ['ORCHARD','APPLES','2.49'],['CITRUS','LEMONS','1.80'],['GARDEN','GREENS','2.75'],
  ['HEIRLOOM','TOMATOES','3.50'],['STONE FRUIT','PEACHES','2.30'],['VINEYARD','GRAPES','4.20']
]
export function greenGrocer({c,fill,label,line}){
  const {rect}=painter(c)
  fill('#1e2823')
  for(const [j,[sign,produce,cost]] of goods.entries()){
    const y=7+j*41
    const ink=['#732920','#254747','#25573d'][j%3]
    rect(6,y,257,37,ink)
    for(const v of [y+3,y+33])rect(10,v,248,1.5,'#eac688')
    label(sign,135,y+19,23,'#ffedbf',219,'bold Georgia')
    rect(267,y,111,37,'#172521')
    label(produce,322,y+18,19,'#def5cc',104,'italic bold Georgia')
    rect(382,y,123,37,'#fff0cc')
    label('$'+cost,426,y+19,25,'#34160b',75)
    label('/lb',485,y+23,16,'#763727',26)
    line([269,y+33,375,y+33],'#9e997b',1.4)
  }
}

// Shelf ends shrink towards a common vanishing point on the back wall.
// At the threshold the bronze frames and reflected street move separately.
export function marketHall({c,line,label,fill,random}){
  const {rect,grad,spot}=painter(c)
  const dark='#19372e',trim='#edbc77'
  fill(grad(0,256,'#201915','#824b27','#fff0a9','#502b1e','#e49144'))
  rect(0,152,512,110,grad(152,244,'#cab892','#7b5737','#ad8153'))
  for(let i=-5;i<=5;i++)line([256+i*9,152,256+i*60,256],'#5d4229',1)
  for(const y of [154,160,169,183,204,235])rect(0,y,512,1.6,'#573b20')
  rect(194,87,124,73,dark)
  for(let i=0;i<11;i++)rect(199+10.5*i,97,7,62,i%2?'#e2ad70':'#f8e4a0')
  for(let j=7;j>=0;j--){
    const k=1/(1+j*.47),y=126-95*k,h=196*k
    for(const dir of [-1,1]){
      const x=256+204*dir*k,w=143*k
      rect(x-w/2,y,w,h,'#361e16')
      rect(x-w/2,y+h*.12,w,h*.816,'#582719')
      rect(x-w*.5,y+h*.093,w,h*.102,dark)
      for(let n=0;n<5;n++){
        const Y=y+h*(.359+n*.14)
        rect(x-w*.5,Y,w,5*k,trim)
        rect(x-w*.47,Y-23*k,w*.94,23*k,grad(Y-23*k,Y,'#d78933','#341c14'))
        for(let i=0;i<11;i++){
          const hue=['#c44724','#d89f51','#82914b','#f8c77f','#9d732c','#395a27'][(i+j+n)%6]
          const x0=x-w*.452+i*11.49*k,H=(11+random()*10)*k
          rect(x0,Y-H,10*k,H,hue)
          rect(x0+1*k,Y-.76*H,8*k,H*.37,'#edd39e')
          rect(x0+2*k,Y-.5*H,4*k,H*.088,'#8a4829')
        }
      }
      const u=x-dir*w*.5
      rect(u-4*k,y-11*k,8*k,h+15*k,dark)
      rect(u-2*k,y-11*k,2*k,h+15*k,trim)
      line([u,y+19*k,256,y-48*k],trim,4*k)
      if(j===0){
        label(dir<0?'PANTRY':'BAKERY',x,y+28,15,gold,124,'bold Georgia')
        rect(x-53,y+43,105,2,gold)
      }
    }
    rect(256-53*k,y+7*k,106*k,22*k,dark)
    label(j?'AISLE '+j:'OPEN LATE',256,y+18*k,15*k,gold,95*k)
    for(const dir of [-1,1]){
      const x=256+dir*87*k
      rect(x-k,y-26*k,2*k,49*k,nearBlack)
      line([x-15*k,y+22*k,x,y+9*k,x+15*k,y+22*k],dark,1,true)
      spot(x,y+25*k,41*k,'#ffd791b2')
      rect(x-11*k,y+23*k,22*k,4*k,'#fff3c8')
      spot(x,128+89*k,26*k,'#fff4b85e')
    }
  }
}

// The four unused cells of the county sign atlas carry the supporting
// acts on the approach. These slots still have other uses in Old Gotham.
// Facing the round tower, keep the crossing and its side streets distinct.
const slots=[11,6,3,1,14,7,5,4,13,0,2,15]
const square=new Map([
  ['384:-1:80',[11,14]],['313:-1:161',[6]],       // Cab and airport rail at Third
  ['384:1:74',[13]],['384:1:73',[5,15]],['384:1:72',[14,6]],
  ['384:1:64',[3,0]],['384:-1:105',[15,5]],['384:-1:112',[4]],
  ['384:-1:113',[6]],['384:-1:120',[13,14]],
  // Give each block its own programme. The corner at Grand Circus
  // looks across Times Square onto both Garment and Fashion.
  ['384:1:272',[1,14]],['384:-1:280',[7]],['384:-1:281',[3]],['384:1:280',[4,0]],['384:1:281',[2]],
  ['384:-1:288',[11]],['384:-1:289',[4]],['384:1:288',[13]],['384:1:289',[1,14]],
  ['384:1:297',[7,2]],['384:1:304',[5]],['384:1:313',[3,4]],
  ['336:1:25',[13]],['370:-1:80',[6]],['337:-1:1',[11]],['384:-1:328',[14,0]],
  ['384:1:336',[13,1]],['384:1:337',[15]],['338:-1:1',[7]],['338:-1:2',[2]],
  ['384:1:344',[11,3]],['384:1:345',[6,4]],['384:1:352',[7,15]],['384:-1:353',[11,1]],
  ['384:1:361',[4,11]],['339:1:9',[15]]
])

export function programme({address,seed,neon},upper=false){
  const booking=square.get(address)
  if(booking?.[+upper]!=null)return booking[+upper]
  const k=((seed>>>9)+(seed%17))%slots.length
  const main=booking?.[0]??slots[k]
  if(!upper||!neon)return main
  const next=slots[(k+5)%slots.length]
  return main===next?slots[(k+6)%slots.length]:next
}

const colors=[0xff5541,0x69adff,0xff3271,0x4ddfff,0xbf59ff,0xffbd64,0xffac41,0x2be8ba,
  0,0,0,0xffb61c,0,0xdf85ff,0x4b9bff,0xff5324]
export const spillColor=id=>colors[id]

// Fit a cabinet to the podium, leaving a real ledge at a setback.
// Broad cinemas take several separate screens, each with its own film.
export function screens(lot){
  const top=lot.baseHeight-.88,w=lot.width*.86
  const first=Math.min(22,top-5.9,w*1.22)
  if(first<3)return []
  const rows=[[5.9,first,programme(lot)]]
  if(lot.neon&&top>5.9+first+6.4)rows.push([6.52+first,Math.min(19,w*1.22,top-6.52-first),programme(lot,true)])
  const screens=[],used=new Set(rows.map(r=>r[2]))
  for(const [base,h,main] of rows){
    const n=Math.min(3,Math.ceil(w/(1.61*h)))
    const step=Math.min(w/n,h*1.6)
    for(let j=0;j<n;j++){
      let id=main
      if(j!==Math.floor((n-1)/2)){
        let k=slots.indexOf(id)
        do{
          k=(k+slots.length-1)%slots.length
          id=slots[k]
        }while(used.has(id))
        used.add(id)
      }
      screens.push({u:(j+.5-n*.5)*step,y:base+h*.5,w:step-.48,h,id})
    }
  }
  return screens
}

// Draw once, next to the clock and the news ribbon. Use the same
// graphics in the mirror, bodywork and water reflection cameras.
export function cityScreens({c,rect,gradient,disc,text,patch,random}){
  const pi=Math.PI,tau=2*pi,ivory='#fff5db',dark='#090e1e'
  const path=(ink,points,weight=0)=>{
    c.beginPath()
    c.moveTo(...points[0])
    for(let i=1;i<points.length;i++)c.lineTo(...points[i])
    if(weight){
      c.lineWidth=weight
      c.strokeStyle=ink
      c.stroke()
    }else{
      c.fillStyle=ink
      c.fill()
    }
  }
  const fade=(u,v,r,...colors)=>{
    const g=c.createRadialGradient(u,v,1,u,v,r)
    colors.forEach((color,i)=>g.addColorStop(i/(colors.length-1),color))
    return g
  }
  const shine=(u,v,r,ink)=>disc(u,v,r,fade(u,v,r,ink,ink.slice(0,7)+'00'))
  const ring=(x,y,r,w,ink,a=0,b=tau)=>{
    c.strokeStyle=ink
    c.lineWidth=w
    c.beginPath()
    c.arc(x,y,r,a,b)
    c.stroke()
  }
  const title=(brand,by,ink=ivory,font='900 Arial')=>{
    text(brand,256,395,76,456,ink,font)
    text(by,256,457,22,436,ivory)
  }
  const dots=(count,y,size)=>{
    for(let i=0;i<count;i++){
      const x=random()*512,v=random()*y
      disc(x,v,.3+random()*size,i%3?'#fff9dd9e':'#9ae7ffbf')
    }
  }

  // A floodlit forged wheel with a drilled rotor, lugs and red caliper.
  patch(0,()=>{
    gradient(0,0,512,512,'#570118','#ff3823','#31011d')
    for(let j=0;j<42;j++){
      const y=random()*415
      path(j%3?'#ffcc742f':'#33091a44',[[0,y],[512,y-134],[0,y+random()*15]])
    }
    c.save()
    c.translate(285,126)
    c.rotate(.28)
    c.scale(1.16,1)
    disc(0,0,216,fade(-66,-94,249,'#5c6073','#191a26','#010615'))
    for(const r of [181,186,202,208])ring(0,0,r,1.7,'#696979')
    disc(0,0,167,fade(-92,-129,275,'#ffd5bd','#424662','#0a0f1e','#8d2926'))
    disc(0,0,157,dark)
    disc(0,0,129,fade(91,-83,225,'#c5b4ae','#66616c','#211d28'))
    for(let j=0;j<46;j++){
      c.rotate(tau/46)
      for(const r of [95,109,121])disc((r-105)*.26,r,2.86,'#100d1c')
    }
    ring(0,0,121,55,'#ee331a',3.67,4.87)
    for(let j=0;j<10;j++){
      c.rotate(tau/10)
      path('#131729',[[-26,33],[-7,165],[19,161],[12,38]])
      path('#858a9a',[[-21,33],[-8,164],[6,161],[-5,47]])
      path('#ffebd0',[[1,49],[9,157],[5,157]])
      disc(0,41,6,dark)
      disc(-1,40,4,ivory)
    }
    disc(0,0,32,dark)
    for(const x of [-12,2])path('#ff463e',[[x-4,12],[x+4,-12],[x+13,-12],[x+5,12]])
    c.restore()
    gradient(0,252,512,260,'#d3191900','#c81216','#640921')
    c.save()
    c.transform(1,0,-.18,1,69,0)
    for(const x of [31,61])rect(x,363,21,59,ivory)
    text('VELOCITY',298,397,79,363,ivory,'900 Arial')
    c.restore()
    text('M I D N I G H T    S E R I E S',256,459,18,425,ivory)
  })
  patch(1,()=>{
    gradient(0,0,512,512,'#07132c','#1a4a92','#0c072b')
    dots(365,500,1.84)
    shine(233,166,219,'#5af1ffcc')
    disc(242,175,132,fade(135,107,224,'#f4ffff','#95dced','#366492','#171135'))
    c.save()
    c.beginPath()
    c.arc(242,175,131,0,tau)
    c.clip()
    for(let i=0;i<320;i++){
      const x=111+random()*262,y=43+random()*262,r=1+random()**4*15
      disc(x,y,r,'#1725531d')
      ring(x,y,r,r/5,'#ffffff26',.27,2.53)
    }
    c.restore()
    c.beginPath()
    c.ellipse(242,175,219,52,-.45,.14,pi+.45)
    c.strokeStyle=ivory
    c.lineWidth=2.67
    c.stroke()
    shine(439,81,44,'#70faff')
    disc(439,81,7,ivory)
    title('O R B I T','GOTHAM   •   PLANETARIUM','#b9f6ff')
  })

  patch(2,()=>{
    gradient(0,0,512,512,'#fc7434','#f72d6b','#80143d')
    for(let j=0;j<30;j++){
      const a=tau*j/30
      path('#ffe48d36',[[236,164],[236+520*Math.cos(a),164+520*Math.sin(a)],[236+520*Math.cos(a+.078),164+520*Math.sin(a+.078)]])
    }
    disc(230,179,151,'#470929')
    const vinyl=c.createConicGradient?.(-.33,225,169)??c.createLinearGradient(56,18,373,236)
    const inks=['#0d0716','#9c5369','#18101f','#0e0814','#463955','#120c18','#161526','#bb6586','#10081a','#0d0716']
    inks.forEach((ink,i)=>vinyl.addColorStop(i/(inks.length-1),ink))
    disc(225,169,151,vinyl)
    for(let r=62;r<150;r+=2.3)ring(225,169,r,.8,r%8<3?'#07091cc9':'#ffcca137')
    disc(225,169,54,'#ffb94f')
    disc(225,169,48,'#ff403f')
    text('LIVE',225,150,19,68,ivory)
    disc(225,169,6,ivory)
    ring(225,169,38,2.7,ivory,.63,2.52)
    for(const [r,ink] of [[42,dark],[34,'#d38c86'],[28,ivory],[23,'#281124']])disc(441,65,r,ink)
    for(const [w,ink] of [[13,'#350c21'],[9,'#ffe9b6'],[3,'#ae7581']]){
      path(ink,[[441,65],[398,198],[330,239]],w)
    }
    path(dark,[[314,245],[350,214],[369,235],[329,259]])
    title('SUNDOWN','LIVE AT THE PALACE',ivory,'bold Georgia')
  })
  patch(3,()=>{
    gradient(0,0,512,512,'#012343','#55d7ea','#121937')
    dots(124,141,1.23)
    disc(370,123,77,'#ffebc3')
    for(let j=0;j<5;j++){
      let y=244
      const ridge=[]
      for(let x=0;x<=512;x++){
        const raw=180+j*43-98*Math.abs(Math.sin(x*.009+j*.642))+
          15*Math.sin(x*.036+j*1.42)+6*Math.sin(x*.195-j)+random()*6
        y=y*.53+raw*.47
        ridge.push([x,y])
      }
      path(['#c6f3ff','#7abcd7','#337393','#1c4673','#0b2044'][j],[...ridge,[512,512],[0,512]])
      if(j>0&&j<4)for(let x=2;x<512;x+=2){
        const y=ridge[x][1],len=32*(random()+.86)*Math.max(.2,1+ridge[x-2][1]-y)
        path('#eaffff49',[[x,y],[x+2,y],[x-len*.42,y+len*.43]])
      }
    }
    text('N O R T H',256,390,71,442,ivory,'bold Georgia')
    text('A L P I N E    /    N º   0 7',256,454,20,406,'#a2f8ff')
  })

  patch(4,()=>{
    gradient(0,0,512,512,'#0f1245','#79369e','#ff6ca6','#552b7a','#0e1138','#150d33')
    dots(152,136,1.2)
    shine(249,181,189,'#fff183dd')
    disc(249,181,75,'#ffdfad')
    for(let j=0;j<3;j++){
      const ink=['#7f3c7a','#431958','#210d39'][j]
      for(let x=-14;x<512;){
        const width=11+random()*29
        const y=116+random()*110+j*29+Math.cos(x*.031)*19
        rect(x,y,width,273-y,ink)
        if(random()<.61){
          rect(x+width*.17,y-14,width*.66,15,ink)
          rect(x+width*.34,y-31,width*.32,18,ink)
          rect(x+width*.48,y-47,1.52,26,ink)
          disc(x+width*.48,y-46,1.67,ivory)
        }
        for(let u=x+3;u<x+width-3;u+=4)for(let v=y+4;v<268;v+=6){
          if(random()<.37)rect(u,v,1.92,2.83,j===1?'#edae8f':'#ff89c2')
        }
        x+=width-1
      }
    }
    // Suspension towers, a lit cable and their broken reflection.
    rect(0,261,512,67,'#221138')
    for(let j=0;j<860;j++){
      const x=random()*512,h=random()*65
      rect(x,261+h,1+random()*12,1,'#faa0eb5e')
    }
    for(let x=0;x<512;x+=5){
      const f=Math.min(1,Math.abs(x-246)/177)
      const y=231-139*f*f
      rect(x,y,1.2,244-y,'#242443')
      disc(x,y,1.72,ivory)
    }
    rect(0,243,512,11,dark)
    rect(0,241,512,2,ivory)
    for(const x of [66,421]){
      for(const j of [0,24]){
        rect(x+j-11,79,11,185,dark)
        rect(x+j-11,70,9,5,ivory)
      }
      for(let y=93;y<235;y+=51)rect(x-1,y,26,10,dark)
      shine(x,247,20,'#ffffb3')
    }
    title('G O T H A M','THE CITY NEVER SLEEPS','#ffb3e1')
  })

  patch(5,()=>{
    gradient(0,0,512,512,'#211525','#894b24','#1f1017','#130f19')
    shine(256,150,283,'#ffc88e')
    c.save()
    c.translate(256,164)
    c.rotate(.18)
    for(let j=-6;j<=5;j++){
      const y=33*j
      gradient(-91,y,182,33,'#f9d496','#814222','#3c2118','#ffcb6a')
      gradient(-37,y,74,33,'#543428','#f4bc63','#fff7bb','#4d3824')
    }
    const gold=c.createLinearGradient(-141,-45,152,19)
    const finishes=['#562613','#ffcd74','#fbf4ce','#ad5923','#583025','#ffe884','#fff9eb','#622919']
    finishes.forEach((ink,i)=>gold.addColorStop(i/(finishes.length-1),ink))
    rect(133,-14,31,28,gold)
    disc(2,7,154,'#321422')
    disc(0,0,151,gold)
    disc(0,0,135,fade(-91,-112,253,'#455271',dark,'#0f1b2c'))
    ring(0,0,131,2,'#fff4d9')
    for(let j=0;j<60;j++){
      c.rotate(tau/60)
      if(j%5===4)rect(-4,-125,8,21,'#ffe5a8')
      else rect(-1,-125,2,7,'#fff4d3')
    }
    for(const [x,y] of [[-57,21],[0,62],[57,21]]){
      c.save()
      c.translate(x,y)
      ring(0,0,29,3,gold)
      for(let i=0;i<24;i++){
        c.rotate(pi/12)
        rect(-1,-25,2,5,ivory)
      }
      c.rotate(x*.042)
      rect(-1,-21,2,29,'#ffe193')
      c.restore()
    }
    text('ATLAS',0,-72,21,107,ivory,'bold Georgia')
    text('AUTOMATIC',0,-52,9,91,ivory)
    for(const [a,h,w,ink] of [[-1.04,79,10,ivory],[1.1,111,7,'#fad687'],[1.84,119,2,'#fe3624']]){
      c.save()
      c.rotate(a)
      path(ink,[[-w/2,14],[-w/2,-h+11],[0,-h],[w/2,-h+11],[w/2,14]])
      c.restore()
    }
    disc(0,0,9,gold)
    c.restore()
    gradient(0,285,512,227,'#20162700','#190f12','#0d1021')
    title('A T L A S','S W I S S    /    M A D E    1 9 2 4','#ffeab4','bold Georgia')
  })

  // A brass tenor in the spotlight outside the jazz club.
  patch(6,()=>{
    gradient(0,0,512,512,'#043958','#3a2770','#170e3a','#120914')
    for(let j=1;j<=5;j++){
      c.beginPath()
      c.moveTo(0,86+j*11)
      c.bezierCurveTo(166,430+j*11,365,-37+j*11,512,226+j*11)
      c.strokeStyle='#f490b977'
      c.lineWidth=2
      c.stroke()
    }
    dots(123,346,2)
    shine(240,162,213,'#fa646ba3')
    c.save()
    c.translate(260,176)
    c.rotate(.45)
    // Neck, bow and bell.
    for(const [w,ink] of [[53,'#5a2113'],[46,'#e57422'],[33,'#ffce51'],[17,'#6c3611'],[10,ivory]]){
      c.beginPath()
      c.moveTo(-37,-112)
      c.lineTo(-37,81)
      c.bezierCurveTo(-37,163,93,163,93,67)
      c.lineTo(93,26)
      c.lineWidth=w
      c.strokeStyle=ink
      c.stroke()
      c.beginPath()
      c.moveTo(-37,-110)
      c.bezierCurveTo(-37,-190,-101,-96,-156,-119)
      c.lineWidth=w*.47
      c.stroke()
    }
    path(dark,[[-144,-127],[-157,-106],[-206,-120],[-205,-129]])
    const bell=c.createLinearGradient(21,0,165,0)
    const inks=['#d8551b','#ffcf50','#fffbd5','#b86314','#522221','#db7630','#ffdf68']
    inks.forEach((ink,i)=>bell.addColorStop(i/(inks.length-1),ink))
    path(bell,[[18,-34],[166,-34],[117,44],[69,44]])
    for(const [a,b,ink] of [[76,31,ivory],[70,27,'#ff9628'],[66,24,'#602531'],[59,21,dark]]){
      c.fillStyle=ink
      c.beginPath()
      c.ellipse(92,-34,a,b,0,0,tau)
      c.fill()
    }
    rect(-19,-95,5,209,ivory)
    for(let j=0;j<9;j++){
      const y=-88+j*22,x=-52+j%2*10
      rect(x,y,-5-x,4,'#e57427')
      disc(x,y,11,'#c05520')
      disc(x,y-2,9,'#ffdc75')
      disc(x-3,y-5,4,ivory)
    }
    c.restore()
    title('AFTER HOURS','J A Z Z    /    S E V E N T H    A V E','#ffbe55')
  })

  patch(7,()=>{
    gradient(0,0,512,512,'#5bffee','#09a98a','#052a47','#031b2c')
    for(let i=1;i<=12;i++){
      c.beginPath()
      c.moveTo(0,260+i*5)
      c.bezierCurveTo(280,12+i*12,279,500-i*11,512,56+i*10)
      c.lineWidth=i%3?1.2:4
      c.strokeStyle='#afffe878'
      c.stroke()
    }
    for(let j=0;j<210;j++){
      const x=random()*512,y=random()*340,r=2+random()**4*12
      disc(x,y,r,fade(x,y,r,'#2bdad100','#ebfbff58'))
      ring(x,y,r,1.4,'#dfffff90',3.68,5.19)
    }
    c.save()
    c.translate(237,176)
    c.rotate(.34)
    const can=c.createLinearGradient(-88,0,88,0)
    for(const [p,t] of [[0,'#0b423d'],[.12,'#5ecfac'],[.23,'#f8ff9c'],[.35,'#63fdb3'],[.7,'#059e84'],[.88,'#086c71'],[1,'#45ffcd']])can.addColorStop(p,t)
    path(can,[[-69,-157],[69,-157],[83,-135],[83,122],[66,149],[-66,149],[-83,122],[-83,-135]])
    for(const y of [-156,145])gradient(-71,y,142,11,ivory,'#7f9299',ivory)
    for(let i=0;i<175;i++){
      const x=-78+random()*154,y=-125+random()*240
      disc(x,y,random()*2.8,'#0344504d')
      disc(x-.6,y-1,.96,ivory)
    }
    c.rotate(-pi/2)
    text('TIDAL',0,2,80,242,'#003657','900 Arial')
    text('S P A R K L I N G',0,50,14,168,dark)
    c.restore()
    title('TIDAL','LIME    /    SPARKLING WATER','#99ffdd')
  })

  patch(11,()=>{
    gradient(0,0,512,512,'#ffdf72','#f39912','#ffba1c')
    for(const y of [11,461])for(let j=0;j<26;j++)rect(j*20,y+j%2*20,20,20,dark)
    text('CAB  CO.',256,133,113,478,dark,'900 Arial')
    text('G O T H A M   •   2 4   H R',256,209,23,435,dark)
    for(let i=0;i<38;i++)rect(i*14,284+random()*91,13,90,'#e4811a')
    path(dark,[[0,384],[0,347],[111,330],[173,266],[325,266],[397,328],[512,341],[512,385]])
    for(const [a,b] of [[175,237],[244,317]]){
      path('#efba21',[[a,274],[b,274],[b+(b>300?65:0),328],[a-(a<200?49:0),328]])
      path('#fff7c998',[[a+15,274],[a+30,274],[a+9,328],[a-6,328]])
    }
    rect(212,239,79,28,ivory)
    text('TAXI',251,254,22,67,dark)
    for(const x of [97,419]){
      disc(x,379,49,dark)
      disc(x,379,31,ivory)
      disc(x,379,21,'#353e52')
      disc(x,379,14,dark)
    }
    for(let j=0;j<22;j++)rect(159+9*j,344+9*(j%2),9,9,ivory)
    rect(0,424,512,6,dark)
  })

  patch(13,()=>{
    gradient(0,0,512,512,'#270b30','#af4bc1','#411448','#0d1022')
    shine(256,186,222,'#fff5e7')
    for(let j=1;j<7;j++){
      const e=j*9
      path('#f2af83b3',[[72-e,325],[72-e,142-e],[256,38-e],[440+e,142-e],[440+e,325]],2)
    }
    gradient(198,34,116,55,'#b3819b','#550944','#1b1422')
    gradient(214,89,84,20,ivory,'#a46642',ivory)
    gradient(142,110,228,215,'#ffbaeb','#5b0d6e','#291d39','#f0a4d2')
    for(const x of [144,156,352,364])rect(x,111,3,214,'#fff9f4ce')
    rect(175,163,162,105,'#291732')
    c.lineWidth=2
    c.strokeStyle='#f6cc8f'
    c.strokeRect(179,167,154,97)
    text('N° 8',256,212,53,119,ivory,'bold Georgia')
    text('V I O L A',256,246,12,114,ivory)
    title('V I O L A','EAU DE PARFUM','#ffe0cd','bold Georgia')
  })

  patch(14,()=>{
    gradient(0,0,512,512,'#0a1331','#175ac2','#00409d','#161944')
    for(let j=0;j<85;j++){
      const x=random()*512,y=255+random()*105
      path('#76e1ff42',[[x,y],[x+201,y-191],[x+215,y-195]])
    }
    // Elevated rail lines converge at the airport.
    for(const x of [12,68,298,354,406])path('#80eaff',[[x,333],[492,79]],2)
    function car(x,y,k){
      c.save()
      c.translate(x,y)
      c.scale(k,k)
      path(dark,[[0,177],[220,177],[337,50],[339,-17],[169,-11]])
      for(const [a,b,ink] of [[189,177,'#ffc635'],[161,259,'#1a91c3'],[116,50,ivory]]){
        path(ink,[[218,a],[337,(a-177)*.53+50]],2+b*.023)
      }
      for(let j=0;j<6;j++){
        const dx=224+j*18,dy=43-j*11
        path('#ffeccc',[[dx,dy],[dx+13,dy-8],[dx+13,dy+28-j*3],[dx,dy+38-j*3]])
      }
      gradient(0,-30,220,209,'#a7f5ff','#f9ffff','#4965a0')
      rect(10,-20,200,119,dark)
      for(const u of [21,113])gradient(u,11,86,77,'#436d9f','#19284c')
      text('A    AIRPORT',110,-3,18,171,'#fff665')
      rect(0,108,220,25,'#ffbf0f')
      for(const u of [27,193]){
        disc(u,147,16,dark)
        shine(u,146,44,'#aff6ff')
        disc(u,147,11,ivory)
      }
      c.restore()
    }
    for(let j=3;j>=0;j--)car(50+328*(1-.55**j),108-46*(1-.55**j),.55**j)
    title('AIRLINK','G O O D W I N    /    E X P R E S S','#ffc035')
  })
  patch(15,()=>{
    gradient(0,0,512,512,'#470b1d','#fe4a2c','#ab0726','#240e26')
    for(let j=-18;j<=18;j++){
      c.save()
      c.translate(263,181)
      c.rotate(j*tau/37)
      rect(-6,15,12,387,'#ff994d76')
      c.restore()
    }
    for(let j=0;j<64;j++){
      const x=random()*244,y=random()*316
      path(ivory,[[x,y],[x-64*random(),y+34]],.6)
    }
    c.save()
    c.translate(268,164)
    c.rotate(.78)
    disc(6,6,151,dark)
    disc(0,0,147,fade(-77,-90,261,'#fffdef','#ffeecf','#cd8f78','#621e2b'))
    for(const x of [-151,151]){
      const a=x>0?pi:0
      ring(x,0,98,3,'#682129',a-1.14,a+1.14)
      for(let j=-12;j<=12;j++){
        c.save()
        c.translate(x,0)
        c.rotate(a+j*.093)
        path('#860a19',[[88,-3],[98,2],[108,-3]],3.36)
        c.restore()
      }
    }
    c.restore()
    title('GAME NIGHT','GOTHAM   •   CITY STADIUM',ivory,'bold Georgia')
  })
}

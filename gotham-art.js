import {cityScreens} from './gotham-broadcast.js'
import {Batch,randomSequence,texture} from './scenery.js'

// Sixteen independently repeating swatches. Integer bands select a swatch
// while the fractional coordinates repeat floors without extra draw calls.
export function panel(id,w=1,h=1,x=0,y=0){
  const u=32*(id%4)+x,v=32*(3-(id>>2))+y
  return [u,v,u+w,v+h]
}

// Choose whole bays and floors. Leave plenty of the 32-unit band for
// continuous runs around a curved wall or up a high-rise shaft.
export function windowPanel(id,w,h,seed,first=0){
  const phase=Math.imul(seed,0x9e3779b1)
  const x=(phase>>>18)&31,y=phase>>>26
  return panel(id,w,h,x*.25+first,y*.125)
}

// A solid case with a single emitting disc. The cockpit's 35 mm near
// plane can quantize several centimetres of depth into one step. Keep
// the dial well clear of the tower and share edges with the brass lip.
export function clockFace(f,signs,body,u,y,v,w,gain=1){
  const n=48,step=2*Math.PI/n,front=v-Math.max(.84,w*.08)
  const [x,z]=panel(10)
  const point=(i,r,d=front)=>f.at(u+w*r*Math.cos(step*i),y+w*r*Math.sin(step*i),d)
  const uv=i=>[x+.5+.442*Math.cos(step*i),z+.5+.442*Math.sin(step*i)]
  const center=f.at(u,y,front),corners=signs.uv
  for(let i=0;i<n;i+=2){
    signs.quad(center,point(i,.442),point(i+1,.442),point(i+2,.442),0xffffff,undefined,gain)
    corners.splice(corners.length-8,8,x+.5,z+.5,...uv(i),...uv(i+1),...uv(i+2))
  }
  for(let i=0;i<n;i++){
    const ring=(r,d,R,D,c,k=1)=>body.quad(point(i,r,d),point(i+1,r,d),
      point(i+1,R,D),point(i,R,D),c,undefined,k)
    ring(.442,front,.466,front-.16,0x785238)
    ring(.466,front-.16,.487,front-.16,0xe2b566)
    ring(.487,front-.16,.495,front-.075,0x8a7043)
    ring(.495,front-.075,.495,v+.04,0x37404c,.74+.24*Math.sin(step*i))
  }
}

// County backs the windows with the same room, but mounts a separate
// sign above it. The top quarter of each display holds four nameplates.
export const shop=i=>panel(8+(i>>1),1,.364,0,i%2?.004:.503)

export function storefront(b,p,u,y,v,w,h,style,color=0xffffff,light=1){
  // Keep a double-width unit on the quays from stretching its doorway.
  const count=Math.max(1,Math.round(w/12)),span=w/count
  for(let j=0;j<count;j++){
    const cx=u+span*(j+.5-count/2),i=(style+j*3)&7
    const [x,,z]=p.at(cx,0,v)
    // Adjacent narrow buildings can have the same use. Give their
    // tenants a stable identity, even around angled street corners.
    const id=Math.floor((x+z)/6)&3
    const label=panel(8+(i>>1),.488,.054,.006+.5*(id&1),
      (i%2?0:.5)+.379+.0625*(id>>1))
    const foot=y-h*.5,room=h*.744,board=h-room
    const glow=.76+(Math.round(x*17+z*7)&7)*.055
    p.wall(b.city,cx,foot+room*.5,v,span,room,shop(i),color,light*glow)
    p.wall(b.city,cx,foot+room+board*.5,v,span,board,label,color,light)
    // Bake the same colour and intensity into the pavement and paint
    // reflections. Each tenant has its own pool across long facades.
    if(i===7)continue
    b.spill(p.at(cx,0,v-1.62),Math.min(8.5,span*.69),shopLight[i],.45*light*glow)
    // The door sits back between two projecting display cases.
    // The glass finishes below the sign.
    if(!b.panes)continue
    const mid=foot+.353*h,height=h*.62,front=v-.29,door=v-.054
    const pane=(x,d,w)=>p.wall(b.panes,x,mid,d,w,height,undefined,0xbcd8f2)
    pane(cx,door,.302*span)
    for(const side of [-1,1]){
      const frame=cx+side*.153*span
      pane(cx+side*.307*span,front,.302*span)
      const edge=(a,t)=>p.at(frame,mid+t*height*.5,a)
      b.relief.quad(edge(door,-1),edge(front,-1),edge(front,1),edge(door,1),0x41393a)
      p.wall(b.relief,frame-side*.012,mid,front-.012,.072,height,undefined,0x212331)
      p.wall(b.relief,frame+side*.034,mid,front-.012,.02,height,undefined,0xb89668)
      p.wall(b.relief,cx+side*.307*span,foot+h*.053,front-.012,.308*span,h*.088,undefined,0x17202c)
    }
  }
}

export const blade=i=>panel(13,.119,1,(i%8)/8+.003)
export const streetSign=id=>panel(14,.244,.117,(id%4)*.25+.003,.879-(id>>2)*.125)
function atlasShader(shader){
  shader.fragmentShader=shader.fragmentShader.replace('#include <map_fragment>',`
    vec2 cell=floor(vMapUv/32.);
    vec2 du=dFdx(vMapUv)*.2485,dv=dFdy(vMapUv)*.2485;
    #ifdef GOTHAM_WINDOWS
      // Two rooms share a strip of blinds and lamps. Choose one per
      // address and storey, preserving the continuous wall derivatives.
      if(cell.y>=2.&&cell.x<4.){
        vec2 strips=vec2(cell.x==2.&&cell.y==2.?2.:4.,8.);
        vec2 suite=vMapUv*strips;
        vec3 h=fract(floor(suite).xyx*vec3(.1031,.1030,.0973));
        h+=dot(h,h.yzx+33.33);
        vec2 pick=floor(fract((h.xx+h.yz)*h.zy)*strips);
        vec2 local=(pick+fract(suite))/strips;
        vec4 art=textureGrad(map,(cell+.003+local*.994)*.25,du,dv);
        // A pixel on a cut would otherwise read an unrelated neighbour
        // in the atlas. Soften only that edge into the frame or, when
        // an entire bay fits in a pixel, into the average emitted light.
        vec2 span=(abs(du)+abs(dv))/.2485;
        vec2 border=(.5-abs(fract(suite)-.5))/max(vec2(.001),span*strips);
        float inside=smoothstep(0.,.33,min(border.x,border.y));
        bool office=(cell.y==3.&&cell.x==3.)||(cell.y==2.&&cell.x<2.);
        vec3 middle=office?vec3(.084,.086,.106):vec3(.059,.047,.045);
        middle*=mix(.22,1.,smoothstep(.04,.76,max(span.x,span.y)*8.));
        diffuseColor*=vec4(mix(middle,art.rgb,inside),art.a);
      }else
    #endif
    if(vMapUv.x<128.){
      vec2 texel=(cell+.003+fract(vMapUv)*.994)*.25;
      diffuseColor*=textureGrad(map,texel,du,dv);
    }
  `)
}

function atlas(name,res,seed){
  const canvas=document.createElement('canvas')
  canvas.width=canvas.height=res
  const c=canvas.getContext('2d'),random=randomSequence(seed)
  c.scale(res/2048,res/2048)
  function rect(x,y,w,h,color){
    c.fillStyle=color
    c.fillRect(x,y,w,h)
  }
  function gradient(x,y,w,h,...colors){
    const g=c.createLinearGradient(0,y,0,y+h)
    colors.forEach((color,i)=>g.addColorStop(i/(colors.length-1),color))
    rect(x,y,w,h,g)
  }
  function disc(x,y,r,color){
    c.fillStyle=color;c.beginPath();c.arc(x,y,r,0,2*Math.PI);c.fill()
  }
  function text(label,x,y,size,width,color,font='bold Arial, sans-serif'){
    c.fillStyle=color
    c.textAlign='center';c.textBaseline='middle'
    c.font=font.replace(' ', ' '+size+'px ')
    c.fillText(label,x,y,width)
  }
  function patch(i,draw){
    c.save()
    c.translate(i%4*512,(i>>2)*512)
    c.beginPath();c.rect(0,0,512,512);c.clip()
    draw()
    c.restore()
  }
  const batch=(onBeforeCompile=atlasShader)=>new Batch(name,texture(c,8),{onBeforeCompile})
  return {c,random,rect,gradient,disc,text,patch,batch}
}

const storefronts=[
  [['A T L A S   •   B A N K','CIVIC TRUST','Mercer & Co.','UNION SAVINGS'],'#1d2532','#ffc878'],
  [['L U N A   C A F É','CORNER DINER','Hazel Bakery','DAWN COFFEE'],'#4e141d','#ffb48d'],
  [['24  /  7   MARKET','FRESH FOODS','Grove Grocery','QUICK MART'],'#184544','#a7fff0'],
  [['O R P H E U M','AFTER HOURS','Velvet Room','MARQUEE JAZZ'],'#201832','#ff79af'],
  [['BROADWAY HOTEL','THE MONARCH','Hotel Crescent','REGENT SUITES'],'#11213b','#ffdaa0'],
  [['N O R T H   S T A R','CITY RECORDS','Westside Books','PAPER & INK'],'#2d283d','#cabaff'],
  [['G R A N D   L O B B Y','PARK GALLERY','Crown House','ARTS CENTER'],'#242939','#deedf8'],
  [['P A R K I N G   ↓','CITY GARAGE','Night Parking','AUTO PARK'],'#182434','#9be6ff']
]
const shopLight=storefronts.map(([,,ink])=>parseInt(ink.slice(1),16))
const blades=['HOTEL','PALACE','DINER','PARK','JAZZ','GOTHAM','METRO','PLAZA']
const signs=['9 AV','8 AV','7 AV','6 AV','5 AV','RIVER DR','QUAY ST','EXPWY ↑',
  'PARK S','58 ST','57 ST','56 ST','55 ST','54 ST','53 ST','52 ST',
  '51 ST','50 ST','49 ST','48 ST','47 ST','46 ST','45 ST','MARKET ST',
  'DOCK ST','ADAMS AV','EAST TUNNEL','TIMES SQ  ↑','CROWN ST','FOUNDRY','SHIPWRIGHT','WESTPORT ST']

function shopDoor({c,gradient,rect,disc},x,right,i,base,ink,streetFront){
  // Keep an aisle clear through the middle. The floor joins
  // and ceiling lights narrow towards the back entrance.
  c.save()
  c.translate(x+(right?76:0),0)
  if(right)c.scale(-1,1)
  gradient(0,108,76,72,'#554538','#322d35',ink,base)
  gradient(0,180,76,50,'#795c45','#bb9265','#362d32')
  for(let j=0;j<4;j++){
    const a=10+j*12
    rect(a,116+8*j-j*j*.6,71-a,2,'#fff5d5')
    rect(a,223-j*17+j*j*2,76-a,1,'#191b287b')
  }
  c.save()
  c.beginPath()
  c.moveTo(0,107)
  c.lineTo(49,141)
  c.lineTo(49,181)
  c.lineTo(0,227)
  c.clip()
  gradient(0,108,50,120,base,ink,'#744436','#191820')
  for(const a of [7,24,36,44]){
    rect(a,120,3,105,'#271e26b3')
    rect(a+3,132,1,67,'#fdce8c')
  }
  c.restore()
  rect(49,141,27,40,'#47323d')
  gradient(54,144,22,31,ink,base,'#191a23')
  if(!right){
    rect(23,169,39,28,'#352126')
    rect(23,168,39,3,'#f7c18a')
  }
  if(i===2||i===5){
    for(let s=0;s<3;s++){
      rect(3,151+9*s,21,3,'#4c2a22')
      rect(5,145+9*s,16,6,ink)
    }
  }else if(i===1||i===3){
    rect(29,112,1,32,'#482424')
    disc(29,145,4,'#ffdca6')
  }
  gradient(0,111,76,114,'#151d3085','#1722394a','#1b233295')
  for(const a of [25,74])rect(a,108,3,119,'#101522')
  rect(0,106,76,5,'#171c28')
  if(streetFront){
    rect(60,160,6,34,'#12131e')
    rect(61,161,3,32,ink)
  }
  rect(1,225,74,6,'#373640')
  c.restore()
}

function shopDisplays(sheet,streetFront){
  const {c,random,gradient,rect,disc,text,patch}=sheet
  // Warm storefronts sit behind their own mullions and display plinths.
  for(let i=0;i<8;i++)patch(8+(i>>1),()=>{
    c.translate(0,i%2*256)
    const [names,base,ink]=storefronts[i]
    gradient(0,0,512,256,'#131723','#494849','#181e2d')
    // Two rows of two, from the bottom like panel(). Leave enough
    // space around the letters for the lower mip levels and trim.
    if(streetFront)for(let j=0;j<4;j++){
      const x=(j&1)*256,y=j<2?32:0
      rect(x,y,256,32,base)
      if(j===0||j===2)for(const edge of [8,29])rect(x+6,y+edge,244,1,ink+'b0')
      else for(const edge of [10,246])for(let k=0;k<3;k++)disc(x+edge,y+13+k*6,1.34,ink)
      c.shadowBlur=2
      c.shadowColor=ink
      text(names[j],x+128,y+20.5,j===2?14.8:13.6,210,ink,j===2?'italic Georgia':j%2?'bold Arial':'bold Georgia')
      c.shadowBlur=0
    }
    if(i===7){
      gradient(20,76,472,160,'#131b25','#202330','#0b111c')
      for(let y=80;y<230;y+=8)rect(20,y,472,2,'#60768c58')
      for(const x of [30,454])rect(x,98,26,5,'#ffa75b')
      if(streetFront)text('P',256,151,64,50,'#a6c9dd')
      return
    }
    for(let k=0;k<6;k++){
      const x=19+79*k
      const doorway=k===2||k===3
      const right=k>=3,outer=k===0||k===5
      gradient(x,78,76,163,'#181824','#735449',ink,base,'#101524')
      if(i===2||i===5){
        // Shelves recede into a dark case. Bright chips pick up the
        // strip lights at the front of each shelf.
        for(let j=0;j<4;j++){
          const y=112+j*25
          gradient(x,y-1,76,22,'#48383b','#201d24')
          for(let n=0;n<10;n++){
            const h=5+random()*14,lit=random()
            rect(x+7*n+2,y+19-h,5,h,lit>.72?ink:lit>.4?'#b17552':'#494557')
            rect(x+7*n+2,y+22-h,5,1.4,'#e8c691a6')
          }
          rect(x,y+18,76,4,'#231f2c')
          rect(x,y+18,76,1,'#d5a773')
        }
      }else if(i===4||i===6||i===0||!streetFront&&i===3){
        // See the length of a lobby across several panes. A reception
        // desk and a single clock sit between the end columns.
        gradient(x,97,76,136,ink,'#996548','#3d3037',base,'#271b23')
        if(outer){
          const col=right?49:2
          gradient(x+col,88,25,142,'#1d1a22','#867157','#362832')
          rect(x+col+3,90,3,126,ink)
          rect(x+col+16,90,5,137,'#18151e73')
          const art=x+(right?5:34)
          rect(art,122,35,46,'#2e1d19')
          rect(art+3,125,29,40,'#b47a4d')
          gradient(art+5,127,25,35,base,'#ceb99c','#503033')
        }else{
          rect(x,171,76,27,'#30232a')
          rect(x,170,76,3,ink)
          rect(x,175,76,1,'#96775f')
          for(let t=3;t<76;t+=8)rect(x+t,179,2,17,'#60483b')
          if(k===1){
            c.save()
            c.translate(x+35,129)
            c.scale(.78,1)
            disc(0,0,15,'#482c24')
            disc(0,0,13,ink)
            c.restore()
            rect(x+34,119,2,11,'#302536')
            rect(x+34,128,7,2,'#302536')
          }else if(k===4){
            for(const y of [117,124,131,138,145])rect(x+15,y,45,2,'#331f246e')
            rect(x+20,158,24,13,'#1f202d')
          }
        }
        for(let j=0;j<4;j++)rect(x,209+j*j*2,76,1,'#e7b8824d')
      }else{
        // Tables, pendant shades and a backlit counter behind the glass.
        gradient(x,98,76,137,base,ink,'#6c3836','#1c151d')
        for(let j=0;j<3;j++){
          for(let t=0;t<9;t++){
            const q=(k*7+t*11+j*9)%5
            rect(x+t*9,142+j*11+q,5,8-q,'#301c27aa')
            rect(x+t*9+1,139+j*11+q,2,4,'#301c27aa')
          }
          rect(x,150+j*11,76,2,'#332031')
        }
        const lamp=outer?123:131
        rect(x+36,87,2,lamp-87,'#121927')
        disc(x+37,lamp+7,8,'#ffe1ad')
        gradient(x+21,lamp-4,32,10,base,'#513139')
        rect(x+13,185,51,5,'#27131b')
        rect(x+30,190,12,38,'#18111c')
        for(const u of [1,53]){
          rect(x+u,176,20,52,'#170f17')
          rect(x+u,177,20,4,'#ac5b51')
        }
      }
      if(doorway){
        shopDoor(sheet,x,right,i,base,ink,streetFront)
      }else if(streetFront&&k===4&&(i===2||i===1)){
        rect(x+6,121,64,26,'#181524')
        rect(x+7,122,62,1,ink)
        rect(x+7,145,62,1,ink)
        text('OPEN',x+38,135,16,52,'#ffcb8a')
      }
      for(const y of [89,100])rect(x+12,y,52,2,'#fff1d7')
      rect(x,78,76,163,'#11223d33')
      rect(x+4,80,3,159,'#f5e6ca42')
      gradient(x,78,76,16,'#090c18','#07101900')
      rect(x-4,76,4,166,'#1b1c2d')
      rect(x+16,105,1,128,'#c9e9ff4a')
    }
    for(const x of [0,494])gradient(x,64,18,192,base,'#736455','#2a2734')
    for(let x=36;x<510;x+=44)disc(x,72,2,'#ffddae')
    rect(0,241,512,15,'#161d2f')
  })
}

// In the county, the model supplies the shop signs and door handles.
// These same rooms sit behind the glass on both layouts.
export function nightAtlas(max,streetFront=false){
  const sheet=atlas('Gotham · masonry and glass',max?3072:2048,2109)
  const {c,random,rect,gradient,disc,text,patch,batch}=sheet
  const stone=['#343746','#463239','#5b5554','#203044','#253343','#162134','#524b43','#393c50']
  for(let type=0;type<8;type++)patch(type,()=>{
    const glass=type>=3&&type<=5,rows=8,cols=type===6?4:8
    const w=512/cols,h=512/rows
    rect(0,0,512,512,stone[type])
    if(!glass){
      const brick=type===1
      for(let y=0;y<512;y+=brick?4:16){
        rect(0,y,512,1,'#0b101b5e')
        for(let x=0;x<512;x+=brick?12:36){
          const u=x+((y/(brick?4:16))%2?0:brick?6:18)
          rect(u,y,1,brick?4:16,'#0b152340')
          rect(u+1,y+1,brick?11:35,brick?3:15,random()<.5?'#0e14250a':'#e7dfc005')
        }
      }
    }
    for(let j=0;j<rows;j++){
      const y=j*h
      const bright=random()<.18
      if(glass)gradient(0,y,512,h,'#405063',stone[type],'#0e1928')
      else gradient(0,y,512,16,'#070c18a0','#070c1800')
      for(let k=0;k<cols;k++){
        const x=k*w,u=x+(glass?2:type===6?31:11),v=y+(glass?2:9)
        const a=w-2*(u-x),b=glass?(type===3?46:57):40
        const heat=type===1||type===2||type===6||random()>.64
        const lit=random()<(bright?.76:glass?.31:.23)
        const dim=random()<.36
        rect(u-2,v-2,a+4,b+5,'#131929')
        if(lit){
          if(heat)gradient(u,v,a,b,'#ae7149','#ffe1a6','#e7a473','#926153','#513c45')
          else gradient(u,v,a,b,'#607382','#e0f2ff','#8eb8cd','#4c697f','#243047')
          // Suspended luminaires, rooms in partial darkness, interior silhouettes.
          rect(u+a*.13,v+5,a*.67,2,heat?'#fff7cd':'#edffff')
          for(let m=0;m<6;m++){
            const hh=(.05+.33*random())*b
            rect(u+m*a/6,v+b-hh,a/6+1,hh,'#0d111d77')
          }
          if(dim)rect(u,v,a,b,'#0913297e')
        }else{
          gradient(u,v,a,b,'#090e19',glass?'#18273d':'#101927',glass?'#2a384c':'#242939','#0a1221')
          if(random()<.6)rect(u,v,a,b,'#040b1a67')
          if(random()<.32)rect(u,v+a*.14,a,1,'#b5dfff33')
        }
        const panes=type===6?4:2
        for(let l=0;l<panes;l++){
          const px=u+a*l/panes
          if(random()<.29){
            const shade=b*(.16+random()*.78)
            rect(px,v,a/panes,shade,lit?'#dbcca65e':'#b6c9ed12')
            for(let i=3;i<shade;i+=3)rect(px,v+i,a/panes,.65,'#0d172764')
          }
          rect(px,v,1.8,b,'#0b141f')
          rect(px+1.5,v,.75,b,'#c7dcf747')
        }
        if(!glass||type===4)rect(u,v+b*.31,a,2,'#111a27')
        if(!glass){
          rect(u-5,v+b+1,a+10,2,'#81776e')
          gradient(u-5,v+b+3,a+10,6,'#101320','#131a2b00')
        }
        if(type===0||type===2||type===6){
          rect(x+1,y,4,h,'#1419249f')
          rect(x+5,y,2,h,type===6?'#cca16d':'#9197a0')
        }
        if(type===7&&k%2){
          rect(x-16,y+54,w+32,3,'#101423')
          for(let i=0;i<10;i++)rect(x-14+i*10,y+41,1.2,14,'#171b25')
          rect(x-16,y+40,w+32,2,'#222634')
        }
      }
    }
  })

  shopDisplays(sheet,streetFront)
  patch(12,()=>{
    rect(0,0,512,512,'#383f4e')
    for(let j=0;j<8;j++)for(let k=0;k<4;k++){
      const x=k*128,y=j*64
      rect(x,y,126,62,random()>.45?'#69717b':'#666b74')
      rect(x,y,126,1,'#8c939c')
      rect(x,y,1,62,'#888b90')
    }
    for(let i=0;i<13000;i++)rect(random()*512,random()*512,random()*2,1,random()<.5?'#261c2739':'#d6d1ab44')
  })
  patch(13,()=>{
    blades.forEach((word,i)=>{
      const x=64*i,ink=storefronts[i][2]
      rect(x,0,64,512,'#0c1221')
      rect(x+4,5,56,502,ink)
      rect(x+6,7,52,498,storefronts[i][1])
      for(let j=0;j<word.length;j++){
        c.shadowColor=ink;c.shadowBlur=8
        text(word[j],x+32,54+(j+.5)*405/word.length,52,44,ink)
      }
      for(let j=0;j<4;j++){
        disc(x+14+j*12,36,3,'#ffeac0')
        disc(x+14+j*12,476,3,'#ffeac0')
      }
    })
  })
  patch(14,()=>{
    signs.forEach((label,i)=>{
      const x=i%4*128,y=(i>>2)*64
      rect(x,y,128,64,'#18312e')
      rect(x+3,y+3,122,58,'#d7e7e7')
      rect(x+5,y+5,118,54,i>23?'#124b3d':'#186050')
      text(label,x+64,y+33,23,110,'#fbfffe')
    })
  })
  patch(15,()=>{
    gradient(0,0,512,512,'#272a33','#686258','#282635')
    for(let x=64;x<512;x+=128){
      for(let j=0;j<3;j++){
        const r=55-j*7
        c.beginPath()
        c.moveTo(x-r,462)
        c.lineTo(x-r,170)
        c.quadraticCurveTo(x-r,105,x,36+j*15)
        c.quadraticCurveTo(x+r,105,x+r,170)
        c.lineTo(x+r,462)
        c.fillStyle=['#998876','#322f31','#ffbe6f'][j]
        c.fill()
      }
      for(let i=-1;i<=1;i++)rect(x+i*20,118,4,350,'#40393a')
      for(let y=161;y<459;y+=36)rect(x-42,y,84,4,'#5f493d')
      rect(x-48,246,96,9,'#272734')
      rect(x-52,467,104,4,'#caa77a')
    }
  })
  return batch()
}

// Times Square screens. Original graphics share a single texture, including
// the theatre bulbs, station clock, LED headlines and subway roundels.
export function screenAtlas(max,clock,county=false){
  const {c,random,rect,gradient,disc,text,patch,batch}=atlas('Gotham · theatre district',max?2048:1536,45123)
  const posters=[
    ['VELOCITY','MIDNIGHT SERIES','#f63628','#39091e','#fff1c2'],
    ['O R B I T','LUNAR   •   OBSERVATORY','#2563b5','#071041','#97f9ff'],
    ['SUNDOWN','LIVE AT THE PALACE','#ff4f76','#601031','#ffe9bc'],
    ['NORTH','WINTER COLLECTION','#00b5be','#102c64','#c0fffa'],
    ['GOTHAM','THE CITY NEVER SLEEPS','#6338b5','#0b103b','#ff89d0'],
    ['A T L A S','EST.   1 9 2 4','#76511c','#0d1421','#fff3ba'],
    ['AFTER HOURS','JAZZ   •   SEVENTH AVE','#3149a2','#131934','#ffb760'],
    ['TIDAL','SOUND OF THE BAY','#02b89d','#152843','#f1ffcf']
  ]
  if(!county)posters.forEach(([brand,line,hi,lo,ink],i)=>patch(i,()=>{
    gradient(0,0,512,512,hi,lo)
    if(i===0){
      for(let j=0;j<11;j++){
        c.beginPath();c.moveTo(0,61+j*23);c.lineTo(512,15+j*8);c.lineTo(0,70+j*23)
        c.fillStyle='#ffe5b037';c.fill()
      }
      c.transform(1,0,-.34,1,75,0)
      for(const x of [143,260])rect(x,93,79,181,ink)
      c.transform(1,0,.34,1,-75,0)
    }else if(i===1||i===5){
      for(let j=7;j>=0;j--)disc(256,181,141+j*15,ink+'0a')
      disc(256,181,134,ink);disc(256,181,131,lo)
      for(let j=0;j<60;j++){
        c.save();c.translate(256,181);c.rotate(j*Math.PI/30)
        rect(-1,-126,2,j%5?6:16,ink);c.restore()
      }
      if(i===1){
        disc(256,181,99,ink);disc(288,161,91,lo)
        for(let j=0;j<60;j++)disc(random()*512,random()*335,random()*1.6,'white')
      }else{
        for(const [a,h] of [[-.8,68],[1.1,96]]){
          c.save();c.translate(256,181);c.rotate(a);rect(-3,-h,6,h,ink);c.restore()
        }
        text('XII',256,91,27,80,ink,'bold Georgia')
        text('AUTOMATIC',256,238,12,90,ink)
      }
    }else if(i===3){
      disc(340,146,89,ink)
      for(let j=0;j<3;j++)for(let x=0;x<512;x++){
        const y=234+j*46-94*Math.abs(Math.cos(x*.013+j*.65))+random()*4
        rect(x,y,1,345-y,[ink,'#3173a7',lo][j])
      }
    }else if(i===4||i===2){
      disc(256,181,124,ink)
      for(let j=0;j<14;j++)rect(122,173+j*11,268,2+j*.62,hi)
      for(let x=0;x<512;x+=16){
        const y=184+random()*115
        rect(x,y,17,343-y,lo)
        for(let v=y+8;v<330;v+=8)if(random()<.45)rect(x+3,v,8,2,ink)
      }
    }else{
      for(let j=0;j<72;j++){
        const h=16+Math.abs(Math.sin(j*.185)+Math.cos(j*.093))*121*random()
        rect(42+j*6,191-h/2,4,h,ink)
      }
      for(const y of [52,328])rect(42,y,428,1,ink)
    }
    text(brand,256,390,77,455,ink,i===5?'bold Georgia':'900 Arial')
    text(line,256,458,21,460,'#fff')
    for(let y=0;y<512;y+=4)rect(0,y,512,1,'#09112824')
  }))
  patch(8,()=>{
    rect(0,0,512,512,'#291526')
    for(const x of [8,24,480,496])for(let y=14;y<512;y+=23)disc(x,y,4,'#ffd872')
    c.shadowBlur=26;c.shadowColor='#ff374a'
    for(let j=0;j<6;j++)text('GOTHAM'[j],256,52+j*81,85,330,'#ffe6c5','bold Georgia')
  })
  patch(9,()=>{
    gradient(0,0,512,512,'#f8b65f','#fff3cf','#ffce85')
    for(const [i,title] of ['THE   ORPHEUM','MIDNIGHT','SHOW   •   12 AM'].entries()){
      rect(0,39+i*153,512,6,'#9b734b')
      text(title,256,113+i*153,96,475,'#271c2b')
    }
    for(const x of [11,501])for(let y=14;y<512;y+=28)disc(x,y,7,'#fffcdd')
  })
  patch(10,()=>{
    rect(0,0,512,512,'#0c1017')
    for(let j=0;j<6;j++)disc(256,256,252-j*9,j%2?'#191c25':'#aea286')
    disc(256,256,205,'#ffda8f')
    for(let j=0;j<60;j++){
      c.save();c.translate(256,256);c.rotate(j*Math.PI/30)
      rect(-3,-198,6,j%5?11:28,'#231e1b');c.restore()
    }
    for(let j=1;j<=12;j++)text(String(j),256+145*Math.sin(j*Math.PI/6),256-145*Math.cos(j*Math.PI/6),39,48,'#211b1b','bold Georgia')
    for(const [a,h] of [[-.28,101],[-.88,144]]){
      c.save();c.translate(256,256);c.rotate(a);rect(-6,-h,12,h+27,'#262023');c.restore()
    }
    disc(256,256,15,'#1a1924')
  })
  if(!county)patch(11,()=>{
    rect(0,0,512,512,'#0e1623')
    for(const [row,title,crest,ink] of [
      [0,'GOTHAM CITY POLICE','GCPD','#a5deff'],
      [1,'GOTHAM NATIONAL','BANK','#ffce7a']
    ]){
      const y=row*128
      gradient(0,y,512,128,'#090f15',row?'#463325':'#193c58','#080c14')
      for(const offset of [11,17,109,115])rect(15,y+offset,482,2,ink)
      text(title,256,y+67,50,451,ink,'bold Georgia')
      const x=row*256
      rect(x,256,256,128,row?'#433120':'#104886')
      for(const v of [267,372])rect(x+10,v,236,4,ink)
      text(crest,x+128,322,68,219,'#fff','bold Georgia')
    }
    rect(0,384,512,5,'#fff')
    text('Subway',126,449,60,231,'#fff')
    for(let j=0;j<3;j++){
      disc(288+84*j,448,36,['#246dda','#d7293e','#eda42b'][j])
      text(['A','1','N'][j],288+84*j,451,44,54,'#fff')
    }
  })
  patch(12,()=>{
    rect(0,0,512,512,'#0b1116')
    for(let i=0;i<4;i++){
      const y=i*128
      rect(0,y,512,8,'#a70f36')
      text(['GCN   /   GOTHAM CITY NEWS','EAST TUNNEL   •   OPEN','GOTHAM   •   AFTER HOURS','LIVE   /   TIMES SQUARE'][i],256,y+65,76,480,i%2?'#7ee6ff':'#fcbe66')
    }
  })
  if(!county)patch(13,()=>{
    gradient(0,0,512,512,'#000814','#1e2631')
    for(let j=0;j<10;j++){
      const x=11+j*50
      rect(x,28,34,456,'#424750')
      rect(x,33,29,450,'#131e2a')
      rect(x,43,25,430,'#070e18')
    }
    for(const v of [18,159,351,491])rect(6,v,500,8,'#545760')
  })
  if(!county)patch(14,()=>{
    rect(0,0,512,512,'#313949')
    for(let j=0;j<5;j++)disc(256,256,249-j*13,j%2?'#596173':'#202737')
    for(let j=0;j<25;j++)for(let k=0;k<25;k++){
      if(Math.hypot(j-12,k-12)>11)continue
      rect(j*16+59,k*16+59,10,10,'#484f5d')
    }
    rect(128,218,256,76,'#1e2833')
    text('G C W',256,259,58,205,'#687179')
  })
  if(!county)patch(15,()=>{
    rect(0,0,512,512,'#172030')
    for(let j=0;j<5;j++)for(let k=0;k<5;k++){
      const x=52+102*j,y=52+102*k
      for(const r of [47,36,26])disc(x,y,r,'#ffbf442d')
      disc(x,y,18,'#fff6c9')
    }
  })
  if(county)cityScreens({c,rect,gradient,disc,text,patch,random})
  // Scroll the news strips on the simulation clock. The atlas stays on
  // the GPU and the same time drives the wet road and the rear mirrors.
  return batch(shader=>{
    shader.uniforms.broadcast=clock
    atlasShader(shader)
    shader.fragmentShader='uniform float broadcast;\n'+shader.fragmentShader.replace('fract(vMapUv)',
      'fract(vMapUv+vec2(cell.x==0.&&cell.y==0.?broadcast*.17:0.,0.))')
    // One pass for all the video walls. Filter out the LED mesh as it
    // approaches a pixel, including in oblique views and reflections.
    if(county)shader.fragmentShader=shader.fragmentShader.replace('#include <color_fragment>',`
      #include <color_fragment>
      float channel=(3.-cell.y)*4.+cell.x;
      vec2 pitch=fwidth(vMapUv);
      if(channel<8.||channel==11.||channel>12.){
        vec2 p=fract(vMapUv);
        vec2 m=abs(fract(p*vec2(18.,14.))-.5);
        vec2 grid=(1.-smoothstep(vec2(.456),vec2(.482),m));
        vec2 sharpness=1.-smoothstep(vec2(.0005),vec2(.0041),pitch);
        diffuseColor.rgb*=1.-dot(1.-grid,sharpness)*.145;
        float closeup=1.-smoothstep(.0012,.0026,pitch.y);
        diffuseColor.rgb*=1.+closeup*.095*sin(1256.637*p.y);
        float gleam=fract(broadcast*.124+channel*.197)*4.6-1.2;
        float light=max(0.,1.-abs(gleam-p.x-.35*p.y)*5.);
        if(channel==2.){
          vec2 q=p-vec2(.4395,.67);
          vec2 dir=vec2(sin(broadcast*1.65),cos(broadcast*1.65));
          light=(1.-smoothstep(.005,.048,abs(dot(q,dir))))*
            (1.-smoothstep(.11,.13,abs(length(q)-.195)));
        }
        diffuseColor.rgb+=light*light*.118*vec3(1.,.86,.76);
      }
    `)
  })
}

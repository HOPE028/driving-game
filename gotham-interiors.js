// Eight occupied offices and eight homes. Each has a distant wall and
// a transparent layer of furniture two or three metres in front of it.
// The shader supplies the floor, ceiling and return walls in perspective.
// One sheet covers the county. Never add a node or light per window.
export const roomSize=2048
export const roomCount=16

export function furnishRooms(sheet=document.createElement('canvas')){
  sheet.width=sheet.height=roomSize
  const c=sheet.getContext('2d')
  const ink='#131519',steel='#353b42',walnut='#54433b'
  function rect(x,y,w,h,color){
    c.fillStyle=color
    c.fillRect(x,y,w,h)
  }
  function oval(x,y,w,h,color,a=0){
    c.fillStyle=color
    c.beginPath()
    c.ellipse(x,y,w,h,a,0,Math.PI*2)
    c.fill()
  }
  function shade(x,y,w,h,a,b){
    const g=c.createLinearGradient(0,y,0,y+h)
    g.addColorStop(0,a)
    g.addColorStop(1,b)
    rect(x,y,w,h,g)
  }
  function pool(x,y,w,h,strength){
    c.save()
    c.translate(x,y)
    c.scale(w,h)
    const g=c.createRadialGradient(0,0,.08,0,0,1)
    g.addColorStop(0,'rgba(255,251,235,'+strength+')')
    g.addColorStop(1,'rgba(255,246,210,0)')
    rect(-1,-1,2,2,g)
    c.restore()
  }
  function chair(x,y,r,base){
    rect(x-3,y,6,base-y,ink)
    rect(x-r,y-25,r*2,33,ink)
    oval(x,y-25,r,7,ink)
    rect(x-r-3,y+9,r*2+6,8,steel)
    rect(x-r-8,y+4,5,12,ink)
    rect(x+r+3,y+4,5,12,ink)
  }
  function plant(x,y,h){
    // Split into three shoots so adjacent pots have different profiles.
    for(let stem=0;stem<3;stem++){
      const length=h*(.56+.44*((x+stem*11)%17)/16)
      const lean=(stem-1)*h*.135
      c.lineWidth=1.5
      c.strokeStyle='#212a21'
      c.beginPath()
      c.moveTo(x,y-8)
      c.lineTo(x+lean,y-length)
      c.stroke()
      for(let j=1;j<=12;j++){
        const side=j%2?1:-1
        const t=.17+j*.069
        const w=h*(.05+.016*((j*17+stem+x)%8))*side
        const a=x+lean*t,z=y-length*t
        const tip=z-h*(.11-.023*((x+j*11)%7))
        c.fillStyle=['#394335','#536046','#2e3b32','#202e2c'][(j+stem)%4]
        c.beginPath()
        c.moveTo(a,z)
        c.bezierCurveTo(a+w*.61,z-h*.06,a+w*.68,tip-h*.04,a+w,tip)
        c.quadraticCurveTo(a+w*.64,z+h*.023,a,z)
        c.fill()
      }
    }
    shade(x-11,y-17,22,17,steel,ink)
    rect(x-13,y-18,26,3,ink)
  }
  function shelves(x,y,w,h,seed){
    rect(x,y,w,h,'#483c35')
    for(let j=0;j<5;j++){
      const v=y+(j+1)*h/5-4
      rect(x+4,v-h/5+8,w-8,h/5-8,'#24252b')
      for(let k=0;k<10;k++){
        const n=(seed+k*17+j*23+k*j)%13
        if(n<4)continue
        const H=h*(.05+n*.007)
        rect(x+6+(w-12)*k*.1,v-H,(w-14)*.093,H,
          ['#786962','#a59278','#cca669','#9b836e','#b8bdb6','#756051'][n%6])
      }
    }
  }
  function picture(x,y,w,h,seed){
    rect(x,y,w,h,ink)
    rect(x+3,y+3,w-6,h-6,'#ddd9c7')
    rect(x+9,y+9,w-18,h-18,seed%2?'#42627f':'#a68154')
    oval(x+w*.35,y+h*.56,h*.19,h*.22,'#cfbeb3')
    rect(x+w*.52,y+12,w*.29,h*.57,'#384859')
  }
  function desk(x,y,w){
    rect(x,y,w,7,walnut)
    rect(x+4,y+7,w-8,4,ink)
    for(const s of [x+8,x+w-13])rect(s,y+11,5,80,steel)
  }
  function display(x,y,on){
    rect(x-3,y-22,6,22,steel)
    rect(x-15,y-3,30,3,ink)
    rect(x-26,y-44,52,33,ink)
    if(on){
      shade(x-23,y-41,46,26,'#589ecb','#2d5167')
      for(let n=0;n<5;n++)rect(x-20,y-38+4*n,21+n%3*8,2,'#9acadb')
    }
  }
  function lamp(x,y,h){
    rect(x-2,y-h,4,h,walnut)
    rect(x-17,y-4,34,4,ink)
    c.fillStyle='#ffefbc'
    c.beginPath()
    c.moveTo(x-12,y-h)
    c.lineTo(x+12,y-h)
    c.lineTo(x+22,y-h+28)
    c.lineTo(x-22,y-h+28)
    c.fill()
    pool(x,y-h+24,71,61,.45)
  }

  function office(i){
    const board=i%4===2
    shade(0,0,512,256,'#a7abb3','#595c65')
    // A glazed corridor, a row of private offices, or a conference room.
    if(i===0||i===4||i===7){
      for(let j=0;j<5;j++){
        const x=4+102*j
        shade(x,12,98,245,j%4?'#9d9e92':'#4f555e','#484955')
        rect(x,12,98,33,'#cbd2ce')
        rect(x,43,96,4,steel)
        rect(x+7,7,7,249,'#454b56')
        rect(x+67,49,24,207,'#2e333a')
        if((j+i)%3!==0){
          pool(x+37,62,62,141,.85)
          rect(x+16,20,39,6,'#fff')
        }
        rect(x,100,94,50,'#d8e5e071')
        for(let k=0;k<4;k++)rect(x,90+20*k,96,3,'#dad9d572')
      }
    }else{
      for(const x of [79,256,437])pool(x,68,126,193,.8)
      for(let x=60;x<512;x+=86)rect(x,0,2,256,'#22283337')
      const side=i%2===0?32:391
      rect(side,36,89,220,ink)
      shade(side+6,42,77,214,'#748089',board?'#272b35':'#dcd8b9')
      rect(side+13,147,17,4,walnut)
      if(board||i===3){
        rect(139,45,216,101,'#343741')
        shade(145,51,204,89,board?'#6f97b1':'#c8ccca','#d0dfde')
        for(let x=159;x<306;x+=29){
          const h=15+(x+i*23)%42
          rect(x,130-h,21,h,board?'#3a698c':'#9b987e')
        }
      }else{
        shelves(163,46,105,210,i)
        picture(i%2?62:326,61,97,63,i)
      }
    }
    for(const x of [58,231,388]){
      rect(x,6,89,4,'#e4eff6')
      pool(x+44,10,84,54,.58)
    }
    if(i%2===0)plant(484,243,126)
    if(i%3!==1){
      desk(68,179,381)
      for(let j=0;j<3;j++){
        display(129+122*j,179,j===i%3&&!board)
        chair(145+122*j,193,24,248)
      }
    }
    rect(0,245,512,11,steel)
  }
  function home(i){
    shade(0,0,512,256,i%2?'#9b8f82':'#959396','#766d67')
    const side=i%3?34:378
    pool(side===34?338:138,126,212,178,.82)
    rect(0,8,512,5,'#e7dfcb')
    if(i===6){
      // An open loft with built-in bookcases and a turntable cabinet.
      for(const x of [41,346])shelves(x,13,118,243,i+x)
      picture(197,35,110,103,i)
      desk(171,177,169)
      for(const x of [174,304]){
        rect(x,132,32,45,ink)
        oval(x+16,163,9,9,steel)
        oval(x+16,143,4,4,walnut)
      }
      rect(222,168,61,9,steel)
      oval(247,166,20,3,ink)
      rect(282,160,2,8,ink)
    }else if(i===2){
      for(let x=40;x<500;x+=88){
        shade(x,25,86,75,'#c7bfb4','#978b82')
        rect(x+76,79,3,14,walnut)
        rect(x,100,86,4,'#ffdda8')
        rect(x,175,86,81,walnut)
        rect(x+11,182,61,3,steel)
        pool(x+45,116,57,52,.68)
      }
      rect(23,166,464,10,steel)
      rect(107,13,105,78,ink)
      rect(87,81,146,19,steel)
      for(const x of [329,345,353,383,410])rect(x,137+x%11,8,24,walnut)
    }else{
      if(i%2===0)shelves(side,29,110,227,i)
      else{
        rect(side,25,101,231,walnut)
        rect(side+7,31,87,225,'#998b7a')
        rect(side+13,147,19,4,'#352e2d')
      }
      if(i===7){
        // A gridded interior door onto a lit landing.
        rect(161,25,162,231,walnut)
        for(let j=0;j<2;j++)for(let k=0;k<4;k++){
          shade(168+j*78,31+k*55,69,49,'#f8e7c5','#87908d')
        }
        rect(228,141,29,6,ink)
        picture(55,49,75,95,i)
      }else if(i===4||i===5){
        rect(191,61,150,83,ink)
        shade(196,66,140,73,'#6686aa','#212f47')
        pool(256,88,127,91,.35)
      }else{
        for(let j=0;j<2;j++)picture(177+84*j,57+j*8,66,81,i+j)
      }
      desk(167,180,192)
      if(i%2)lamp(309,180,62)
      else plant(316,180,60)
      if(side===34)plant(436,251,132)
    }
  }
  function furniture(i){
    if(i<8){
      if(i%4===2){
        rect(0,178,512,16,walnut)
        for(const x of [56,177,319,460])chair(x,180+(x%17),29,260)
        if(i===6){
          rect(238,149,38,29,ink)
          rect(231,176,52,2,steel)
          for(const x of [32,104,324,401]){
            rect(x,158,9,20,'#536b72')
            rect(x+2,151,5,7,'#627988')
          }
        }
      }else{
        const x=i%3*45
        desk(x,185,373)
        for(let k=0;k<2;k++){
          const at=81+x+k*174
          display(at,185,(k+i)%4===0)
          if(i%2)display(at+55,185,false)
          chair(at-24,190,25,252)
          rect(at+34,166,11,19,walnut)
        }
        if(i===0||i===5)plant(x?52:431,259,131+i*5)
        if(i===3||i===7){
          shade(406,95,95,161,'#636d77','#343847')
          for(let k=0;k<4;k++){
            rect(410,98+k*40,88,32,steel)
            rect(435,103+k*40,36,4,ink)
          }
        }
      }
      if(i===4||i===7)rect(i===4?177:360,0,28,256,steel)
    }else if(i===14){
      desk(30,196,434)
      for(const x of [139,294,434])chair(x,198,32,259)
      plant(190,197,65)
      for(const x of [180,319]){
        rect(x,0,3,69,ink)
        oval(x+2,77,29,14,walnut)
        oval(x+2,86,25,5,'#fffae2')
        pool(x+2,97,56,67,.63)
      }
    }else if(i%4===1){
      desk(190,184,269)
      display(305,184,i===13)
      chair(260,193,29,256)
      lamp(401,184,77)
      plant(88,255,181)
    }else{
      const x=i%2?86:211
      rect(x,173,219,87,walnut)
      for(let j=0;j<3;j++)shade(x+j*73+3,166,66,73,'#645755','#322e32')
      for(const end of [x-8,x+211])rect(end,186,17,70,ink)
      oval(x+42,185,24,21,'#a99484',.3)
      oval(x+177,181,21,21,'#6e7076',-.3)
      if(i%3)lamp(i%2?354:153,252,151)
      else plant(i%2?369:153,255,149)
      if(i===10){
        rect(257,0,2,56,ink)
        oval(258,54,26,19,walnut)
        rect(232,54,52,7,'#edc58e')
        pool(258,65,81,79,.87)
      }
    }
  }
  for(let j=0;j<roomCount*2;j++){
    const i=j%roomCount
    c.save()
    c.translate((j%4)*512,(j>>2)*256)
    c.beginPath()
    c.rect(0,0,512,256)
    c.clip()
    if((i%5===0)!==(j>=roomCount)){
      c.translate(512,0)
      c.scale(-1,1)
    }
    if(j>=roomCount)furniture(i)
    else if(i<8)office(i)
    else home(i-8)
    c.restore()
  }
  return sheet
}

// Coordinates are physical fractions of a suite. A pair of office bays
// looks into one wide room. Private homes have a wall on either side.
// Work in lit linear light, with enough mip bias for the oblique slats.
export const occupiedSuite=`
#ifdef COUNTY_SUITES
uniform sampler2D suiteSheet;
vec3 throughGlass(vec2 p,vec2 ray,vec2 cell,float key,vec3 light,float office,float pixel){
  float business=step(.67,office);
  float offsetX=mod(cell.y,2.);
  vec2 unit=cell;
  unit.x=floor((cell.x+offsetX)*.5);
  vec2 code=mix(cell,unit,business);
  float index=mod(dot(mod(code,8.),vec2(3.,5.))+floor(mod(code.x,17.)*.32),8.);
  index+=8.*(1.-business);
  vec2 centre=vec2(.5,.5);
  vec2 pos=centre+(p-.5)*mix(vec2(.426,.68),vec2(.446,.819),business);
  pos.x+=business*(mod(cell.x+offsetX,2.)-.5)*.5;
  vec2 dir=ray*mix(vec2(.74,1.36),vec2(.91,1.8),business);
  // Hit walls analytically, so a lamp never drifts outside its room.
  vec2 faces=mix(pos,1.-pos,step(vec2(0.),dir))/max(abs(dir),vec2(.0001));
  float reach=min(1.,min(faces.x,faces.y));
  vec2 hit=pos+dir*reach;
  float aa=clamp(pixel*(1.+length(dir)*.31),.003,.26);
  float lod=clamp(log2(aa*198.),.0,4.1);
  vec2 corner=vec2(mod(index,4.),floor(index*.25));
  vec2 wall=clamp(hit,vec2(.022,.044),vec2(.978,.956));
  vec2 scale=vec2(.25,.125);
  vec3 back=textureLod(suiteSheet,(corner+vec2(wall.x,1.-wall.y))*scale,lod).rgb;
  vec3 paint=back*back*1.37;
  float depthFade=.63+.37*smoothstep(.0,.21,reach);
  float rear=smoothstep(.947-aa*.31,1.,reach);
  float ceiling=step(0.,dir.y);
  float side=smoothstep(-.033-aa*.34,.033+aa*.34,faces.y-faces.x);
  float leading=step(0.,dir.x);
  float panel=1.-smoothstep(.009,.017+aa,abs(reach-.53));
  float lamp=1.-smoothstep(.04,.26+aa,distance(vec2(reach,hit.y),vec2(.39,.87)));
  vec3 wing=vec3(.238+.232*hit.y+.152*leading-.246*panel+lamp*.46);
  // The forward row of recessed office fixtures should remain readable
  // from a low chase camera. Soften the grid before it reaches one pixel.
  vec2 panelUV=vec2(hit.x*2.,reach*(2.+step(3.5,index)));
  vec2 offset=abs(fract(panelUV)-.5);
  float focus=1.-smoothstep(.048,.23,aa);
  float lum=(1.-smoothstep(.066,.096+aa*1.24,offset.y))*
    (1.-smoothstep(.237,.261+aa,offset.x));
  float seam=1.-smoothstep(.0,.025+aa,.5-max(offset.x,offset.y));
  float plaster=.65+.2*reach+.12*(1.-focus);
  float lampRow=(lum*3.13-seam*.23)*focus;
  float fixture=distance(vec2(hit.x,reach),vec2(.36+fract(index*.381)*.3,.38));
  float pendant=(1.-smoothstep(.04,.12+aa,fixture))*focus;
  float pool=1.-smoothstep(.0,.51,fixture);
  vec3 home=vec3(1.08,.965,.829)*(.57+pool*.67+pendant*1.44);
  vec3 top=mix(home,vec3(plaster+lampRow),business);
  vec3 floorLight=vec3(.16,.155,.15)*(.68+.38*reach);
  paint=mix(mix(mix(floorLight,top,ceiling),wing,side),paint,rear);
  float depth=mix(.21,.29,business);
  vec2 nearUV=pos+dir*depth;
  vec2 front=clamp(nearUV,vec2(.022,.044),vec2(.978,.956));
  vec4 objects=textureLod(suiteSheet,(corner+vec2(front.x,5.-front.y))*scale,lod);
  float coverage=objects.a*smoothstep(depth-.011-aa*.35,depth+.011+aa*.35,reach);
  paint=mix(paint,objects.rgb*objects.rgb*1.86,coverage);
  vec3 result=light*paint*depthFade;
  // Individual roller blinds and their weighted hem live at the glass.
  float height=mix(.14,1.84,fract(key*137.));
  float shade=smoothstep(height-.016-aa*.37,height+.016+aa*.37,p.y);
  float louvre=cos(p.y*118.)*(1.-smoothstep(.014,.037,pixel));
  result=mix(result,light*(.258+.11*louvre),shade*.89);
  float rail=1.-smoothstep(.006,.021+aa*.43,abs(height-p.y));
  return result*(1.-.66*rail*focus);
}
#endif
`

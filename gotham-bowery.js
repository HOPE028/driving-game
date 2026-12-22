import {iron,slate,coal,brass,ice,both,gold,limestone,bronze,tau} from './gotham-masonry.js'
import {counter,marketWindow,marketTruss,valance} from './gotham-produce.js'
import {clubSigns,openClub} from './gotham-nightclub.js'

const red=0xff2639,clay=0x874837,steel=0x697483

// Reused cold store. Keep the red crown visible from the overpass.
export function club(s){
  const {w,d,far,near,max,box,level,wall,lit,beam,drum,art,glow,ground,window,doors,solid}=s
  if(!near){
    level(0,w,18,d,1,0xe1ad97)
    box(-4,19.1,d*.59,w*.64,2.24,d*.6,iron)
    for(const side of both){
      const u=side*19
      drum(u,17,d-7,2.1,15,clay,1.56,12)
      drum(u,31.2,d-7,1.76,.42,red,1.76,12,lit)
      box(side*13,23,2,.39,10,1.3,slate)
    }
    box(0,24.9,2,25.7,12.05,1.1,coal)
    if(far)return
    solid(0,d*.5,w,d,18)
    art('iceberg',0,24.9,1.39,25,11.75,1.63)
    for(let i=-3;i<=3;i++){
      const u=i*3.35
      beam([u,18,2],[u,26,2],.35,iron)
      s.wash(u,20.6,1.21,5.57,red,.41)
    }
    // Deep brick piers and iron-framed canopy facing Tribune Street.
    for(let i=-4;i<=4;i++){
      const u=i*6.4
      box(u,9,-.26,1,18.12,.87,clay)
      box(u,18.13,-.36,1.3,.49,1.35,steel)
    }
    for(const y of [5.2,11.4,17.38])box(0,y,-.54,w+.48,.42,.58,iron)
    box(0,3.1,-.66,w-.8,6.2,.76,0x292531)
    box(0,6.14,-3,22,.88,6.12,coal)
    for(const y of [5.86,6.14,6.42])wall(0,y,-6.12,21.92,.082,red,lit,1.6)
    for(const side of both){
      box(side*10.42,3,-5.6,.41,6,.41,iron)
      solid(side*10.42,-5.6,.44,.44,6)
      box(side*10.42,3,-5.85,.15,5.72,.09,red,lit)
      s.wash(side*10.42,3,-5.96,3.9,red)
      glow(side*10.42,3,-5.9,14,red,1)
      glow(side*20,4,-3,13,ice,.51)
      if(!s.b.ultra)art('admission',side*7.48,2.44,-1.21,4.45,2.27,1.14)
      box(side*16,10,-.32,5.67,7.65,.71,iron)
      for(let j=0;j<6;j++)wall(side*16,7.2+j*1.07,-.73,5.18,.33,j%2?red:0x84112e,lit)
    }
    if(s.b.ultra)clubSigns(s)
    glow(0,3,-3,14,0xff6146,.93)
    ground(0,-8,w+2,16,0x595564)
    return
  }
  if(s.b.ultra)openClub(s)
  for(const side of both){
    if(!s.b.ultra)doors(side*2.16,.14,-1.34,3.51,steel,red)
    for(const y of [7,12.37])for(const u of [3.18,9.58,22.4]){
      window(side*u,y,-.46,4.13,4.26,0,iron,y>8)
      s.art(u===9.58?'furnace':'twilight',side*u,y+(y>8?1.34:2.09),-.52,3.82,y>8?2.45:3.97)
      if(max)for(const dx of [-1.66,1.66]){
        box(side*u+dx,y+1.1,-.69,.06,2.16,.058,iron)
        for(let k=0;k<3;k++)wall(side*u+dx,y+.18+k*.87,-.74,.13,.09,steel)
      }
    }
    for(let i=s.b.ultra?1:0;i<2;i++){
      const u=side*(14.2+7.88*i)
      box(u,2.59,-1.08,7.2,5.12,.17,iron)
      for(let k=1;k<=(max?24:9);k++)wall(u,.26+4.53*k/(max?24:9),-1.19,7.1,.054,steel)
      box(u,4.73,-1.57,2.31,.2,.84,slate)
      wall(u,4.62,-1.99,2.14,.078,ice,lit)
      for(const dx of [-2.95,2.95])drum(u+dx,.08,-1.92,.14,1.1,brass)
    }
    for(let i=0;i<4;i++){
      const u=side*4.86,v=-3-i*2.33
      drum(u,.08,v,.16,.07,brass)
      drum(u,.15,v,.047,.92,brass)
      drum(u,1.07,v,.088,.11,brass)
      if(i<3)for(let j=0;j<7;j++){
        const p=k=>s.at(u,1-.31*Math.sin(k*Math.PI/7),v-k*2.33/7)
        const lo=k=>{const a=p(k);a[1]-=.096;return a}
        s.body.quad(p(j),p(j+1),lo(j+1),lo(j),0x992033)
      }
    }
    for(let i=0;i<5;i++){
      const a=i*1.17
      box(side*(6+a*.79),5.56,-3.51,.1,.14,4.97,red,lit)
    }
    for(const u of [11.86,24.08]){
      drum(side*u,.22,-1,.15,16.83,steel)
      for(let j=0;j<8;j++)drum(side*u,.74+j*2,-1,.19,.09,iron)
    }
  }
  ground(0,-5.95,8.6,9.3,0x68172e,.09,s.body)
  for(const u of [-4.09,4.09])ground(u,-5.95,.065,9.21,brass,.105,lit)
  box(0,6.97,-5.77,11.94,1.1,.41,coal)
  s.sign(0,6.97,-6.01,11.83)
  for(let i=-10;i<=10;i++){
    box(i*.87,5.61,-5.68,.053,.37,.063,steel)
    wall(i*.87,5.39,-5.72,.13,.12,0xffce88,lit,1.41)
  }
}

// Pair a riveted market shed with striped produce stalls. The short
// aprons at the ends of the market stay open for deliveries.
function market(s){
  const {w,d,far,near,max,box,level,wall,lit,beam,drum,art,halo,glow,ground,solid,body,at}=s
  const green=0x226053,linen=0xf8d399
  if(!near){
    level(0,w,12,d,1,0xe2af89)
    for(const sign of both){
      const roof=(x,y,v)=>at(x*sign,y,v)
      body.quad(roof(29,11,-1),roof(6,20,-1),roof(6,20,38),roof(29,11,38),green)
      body.quad(roof(29,11,-1),roof(6,20,-1),roof(0,20,-1),roof(0,11,-1),clay)
    }
    box(0,20,18.5,12,5,39,green)
    box(0,22.95,18.5,15,.82,40,iron)
    if(far)return
    solid(0,18.5,w,d,22,11)
    for(const sign of both){
      if(s.b.ultra)glow(sign*13.84,3.37,-6.276,14,0xffc580,1.07)
      glow(sign*15,3.96,-4,19,0xffa65e)
      solid(sign*14,-3.38,17.37,2.2,1.24)
    }
    for(let i=-3.5;i<=3.5;i++){
      box(i*7.82,6,-.21,.72,12.1,.76,iron)
      box(i*7.82,11.42,-.61,1.24,.66,1.39,linen)
    }
    box(0,14.37,-1.16,12.59,6.54,.46,iron)
    art('produce',0,14.37,-1.43,12,6,1.42)
    box(0,4.27,-2.66,55,.49,5.95,green)
    glow(0,7,-4,16,gold)
    return
  }
  if(s.b.ultra)marketTruss(s)
  for(let i=-3;i<=3;i++){
    const x=i*7.82
    if(s.b.ultra)marketWindow(s,x,i)
    else if(i===0)s.doors(0,.14,-.35,6,bronze)
    else s.art(i%3?'hearth':'furnace',x,2.16,-.13,7.61,3.89,1.5)
    s.window(x,5.22,-.31,6.29,5.38,0,limestone,true)
    s.art('hearth',x,6.49,-.49,5.92,2.26)
    for(let j=0;j<5;j++){
      const u=x-3.91+1.564*j,c=(j+i+3)%2?linen:i%2?green:0xa33431
      body.quad(at(u,5.25,-.66),at(u+1.56,5.25,-.66),at(u+1.56,4.27,-5.72),at(u,4.27,-5.72),c)
      wall(u+.78,4.05,-5.72,1.56,.47,c)
      if(s.b.ultra)valance(s,u,c)
      box(u+.78,3.77,-5.57,.106,.21,.106,gold,lit)
    }
    box(x,3.97,-3.61,4.87,.06,.31,0xffd789,lit)
    if(i%2===0)halo(x,3.74,-3.78,6.43,gold,.41)
  }
  for(const sign of both){
    beam([sign*29,11,-1.19],[sign*6,20,-1.19],.53,green)
    beam([sign*29,11.43,-1.27],[sign*6,20.44,-1.27],.09,gold,lit)
    const face=s.flank(sign)
    for(let j=-2;j<=2;j++){
      face.window(7*j,1,-.27,5.61,9.54,0,green,true)
      face.art('hearth',7*j,4.47,-.49,5.25,6.48,1.33)
    }
    for(let i=0;i<3;i++){
      const x=sign*(8.41+i*5.65)
      if(s.b.ultra){
        counter(s,x,sign<0?2-i:i+3)
        continue
      }
      box(x,.52,-3.43,5.54,.98,2.12,0x715339)
      for(let j=0;j<5;j++)box(x,.161+j*.17,-4.51,5.49,.126,.076,0x99704b)
      for(let j=0;j<4;j++){
        const u=x+(j-1.5)*1.32
        box(u,1.01,-3.45,1.31,.28,1.86,bronze)
        const tint=[0xe6a850,0xc13f34,0x6b9548,0xeef276,0x6d3449][(i+j+(sign+1))%5]
        if(!max){box(u,1.2,-3.45,1.22,.19,1.7,tint);continue}
        for(let k=0;k<8;k++){
          const a=u+.57*(k%2-.5),v=-4.1+.43*Math.floor(k/2)
          drum(a,1.11,v,.207,.21,tint,.09,6)
        }
      }
    }
    for(const u of [5.96,22.19])box(sign*u,2.53,-4.21,.083,3.21,.083,green)
    for(let j=0;j<9;j++)box(sign*6,20.96,1+4.44*j,.124,2.56,3.87,0xb7decd,lit)
    for(let j=0;j<5;j++)beam([sign*(7+j*4.28),12,-1.17],[sign*(7+j*4.28),19.57-j*1.67,-1.17],.19,bronze)
  }
}

// A paved right turn under the gate connects 4th Street with 4th
// Avenue. The arch is clear over the middle, including its collision.
function gate(s){
  const {near,far,body,lit,at,box,wall,beam,drum,solid,glow,halo,art}=s
  const lacquer=0xb42921,tile=0x21615b,stone=0xb4aca2
  function roof(u,y,r,v,d){
    const n=near?24:12
    function point(i,j){
      const a=i/n*2-1
      return at(u+(r+j*.79)*a,y+Math.pow(Math.abs(a),4)*r*.153-Math.abs(j)*1.17,v-j*d)
    }
    for(let i=0;i<n;i++){
      const a=point(i,0),b=point(i+1,0)
      for(const sign of both){
        const c=point(i+1,sign),p=point(i,sign)
        if(!near){
          body.quad(a,b,c,p,tile)
          body.quad(p,c,[c[0],c[1]-.29,c[2]],[p[0],p[1]-.29,p[2]],brass)
        }else{
          const lift=p=>[p[0],p[1]+.088,p[2]]
          body.quad(a,lift(a),lift(p),p,0x4d9487)
          lit.quad([p[0],p[1]-.126,p[2]],[c[0],c[1]-.126,c[2]],
            [c[0],c[1]-.18,c[2]],[p[0],p[1]-.18,p[2]],gold)
        }
      }
    }
  }
  roof(0,17.29,9.12,0,3.21)
  roof(0,12.59,8.48,0,2.69)
  for(const sign of both)roof(sign*10.34,9.47,3.47,0,2.44)
  if(!near){
    for(const dir of both){
      for(const u of [7.26,13.39]){
        const x=dir*u,h=u<9?16.91:9.89
        box(x,.69,0,1.58,1.32,2.23,stone)
        drum(x,1.3,0,.52,h-1.3,lacquer)
        if(!far)solid(x,0,1.64,2.25,h)
      }
      box(dir*10.29,7.21,0,6.42,2.04,1.4,tile)
      glow(dir*6,4,-1,13,0xff6136,.91)
      drum(dir*11.43,0,-7,.93,.67,stone,1.16)
      drum(dir*11.43,.65,-7,1.19,.14,lacquer)
      solid(dir*11.43,-7,2.21,2.21,7.83,.76)
    }
    box(0,10.37,0,15.8,2.12,1.69,lacquer)
    box(0,14.46,0,14.49,3.8,1.9,tile)
    if(far)return
    art('gate',0,14.28,-.998,8.14,3.71,1.57)
    s.flank(0).art('gate',0,14.28,s.d-.998,8.14,3.71,1.57)
    // An inset field of dark setts edged with brass. Stop the edge
    // courses at the curb and leave a clear throat at both ends.
    const path=[[0,-19.9],[0,2]]
    for(let i=1;i<=16;i++){
      const a=i*Math.PI/32
      path.push([11*(1-Math.cos(a)),2+11*Math.sin(a)])
    }
    path.push([15,13],[20,15])
    const row=(i,q)=>{
      const [x,z]=path[i],a=path[Math.max(i-1,0)],b=path[Math.min(i+1,path.length-1)]
      const dx=b[0]-a[0],dz=b[1]-a[1],r=q/Math.hypot(dx,dz)
      return at(x+r*dz,.083,z-r*dx)
    }
    for(let i=1;i<path.length;i++){
      for(const [a,b,t] of [[-3.55,3.55,0x79544d],[3.55,3.76,brass],[-3.76,-3.55,brass]]){
        s.b.walk.quad(row(i-1,a),row(i-1,b),row(i,b),row(i,a),t)
      }
    }
    for(let j=0;j<6;j++){
      s.ground(-2.9+j*1.16,-18.62,.71,.29,limestone,.096)
      s.ground(17.61,11.05+j*1.14,.3,.76,limestone,.096)
    }
    return
  }
  for(const dir of both){
    for(const x of [dir*7.26,dir*13.39]){
      for(const y of [1.36,1.77,5.87,6.41,7.12,8.12])drum(x,y,0,.655,.14,brass)
      box(x,4.04,-.54,.22,3.36,.115,gold,lit)
      for(let i=0;i<4;i++)box(x,7.7+i*.24,0,1.49+i*.39,.21,1.43+i*.32,i%2?tile:lacquer)
    }
    for(let i=0;i<5;i++){
      const x=dir*(8.4+i*.92)
      wall(x,7.26,-.734,.46,1.4,bronze)
      for(const side of both)beam([x,6.67,-.78],[x+side*.37,7.33,-.78],.064,brass)
    }
    for(let i=0;i<6;i++){
      const x=dir*(1.16+i*2.02),y=i<3?7.73:5.21
      const v=-(i<3?1.47:1.22)
      box(x,y+1.18,v,.046,1.68,.046,iron)
      drum(x,y-.47,v,.34,.23,red,.52,12,lit)
      drum(x,y-.24,v,.52,.59,0xff5631,.52,12,lit)
      drum(x,y+.35,v,.52,.21,red,.32,12,lit)
      for(const j of [-1,0,1])drum(x,y+.06+j*.23,v,.533,.034,lacquer,.533,12)
      drum(x,y-.53,v,.32,.12,brass)
      box(x,y-.83,v,.071,.56,.071,gold,lit)
      halo(x,y,v-.53,3.74,red,.48)
    }
  }
  for(let i=-11;i<=11;i++){
    const x=i*.64
    box(x,10.31,-.92,.18,1.6,.24,brass)
    beam([x,9.67,-1],[x+.63,10.94,-1],.089,tile)
  }
}

// Steel sawtooth factory with a loading dock, newsroom windows,
// exhaust trunks, iron water tank and twin brick chimneys.
function press(s){
  const {w,d,far,near,box,level,wall,lit,beam,drum,art,halo,glow,solid,body,at}=s
  if(!near){
    level(0,w,17,d,1,0xd39177)
    level(17,17,20,25,1,0xc79883,-24.5,12.5)
    for(const x of [15,26]){
      drum(x,16,42,3.18,x===15?51:41,clay,2.28,14)
      const h=x===15?67:57
      drum(x,h-.97,42,2.49,1.2,iron)
      drum(x,h+.27,42,2.28,.19,red,2.28,12,lit)
    }
    for(let j=0;j<5;j++){
      const u=-15+j*9.62
      body.quad(at(u,17,0),at(u+9.62,23,0),at(u+9.62,23,37),at(u,17,37),steel)
      body.quad(at(u,17,0),at(u+9.62,23,0),at(u+9.62,17,0),at(u,17,0),clay)
      body.quad(at(u,17,37),at(u+9.62,23,37),at(u+9.62,17,37),at(u,17,37),clay)
      box(u+9.37,19.86,18.5,.43,5.8,36.67,0xb5d7cf,lit)
      beam([u,17,-.064],[u+9.62,23,-.064],.21,steel)
    }
    if(far)return
    solid(0,d/2,w,d,67,17)
    solid(7.76,-1.96,47,3.94,1.29)
    box(7.76,.66,-1.96,47,1.26,3.94,steel)
    box(7.76,7.71,-3.15,47,.47,6.31,iron)
    art('tribune',-24.35,11,-.26,15.83,8,1.5)
    for(const u of [-23,2,21])glow(u,3,-5,18,gold,.78)
    for(let j=0;j<=8;j++)box(-15+j*5.8,8.51,-.28,.63,17.18,.74,clay)
    for(const y of [8.1,16.93,36.46])box(y>20?-24.5:0,y,-.51,y>20?18:66.5,.37,1,iron)
    s.sign(7.76,8.29,-6.34,26.2)
    return
  }
  for(let i=0;i<8;i++){
    const x=-12.13+5.8*i
    s.window(x,8.91,-.27,4.88,7.41,0,steel,true)
    art(i%3?'hearth':'furnace',x,11.38,-.44,4.38,4.31,1.36)
    box(x,4.29,-.11,5.24,6.55,.37,iron)
    for(let j=0;j<22;j++)wall(x,1.43+j*.265,-.34,4.83,.223,slate)
    for(const sign of both)wall(x+sign*2.47,3.64,-.41,.14,4.57,brass)
    beam([x,5.93,-.12],[x,7.53,-5.52],.19,steel)
    box(x,7.39,-5.02,2.97,.06,.39,ice,lit)
    if(i%2)halo(x,7.32,-5.09,4,ice,.51)
    for(let j=0;j<5;j++)wall(x+(j-2)*1.11,.94,-3.95,.48,.28,brass)
    if(i===1||i===6||i===7){
      // Strapped bundles, two pallet sizes. Keep them on the raised dock.
      box(x,1.41,-2.42,3.88,.26,1.81,bronze)
      for(let j=0;j<3;j++)for(let k=0;k<2+(i+j)%4;k++){
        const X=x+1.22*(j-1),Y=1.69+.31*k
        box(X,Y,-2.42,1.15,.289,1.41,k%2?limestone:0xafa28a)
        for(const side of both)wall(X+.38*side,Y,-3.135,.074,.29,iron)
      }
    }
  }
  for(const x of [15,26])for(let j=0;j<(x===15?8:6);j++)drum(x,22+6*j,42,3.19-.111*j,.39,iron)
  for(let j=0;j<3;j++){
    const y=18+j*5.83
    box(-24.5,y,-1.7,14,.19,3.53,iron)
    for(let i=-9;i<=9;i++)box(-24.5+i*.71,y+.62,-3.36,.074,1.16,.074,iron)
    box(-24.5,y+1.21,-3.36,14,.082,.082,iron)
    beam([-29,y,-2.49],[-19,y+5.83,-2.49],.23,steel)
  }
  for(const x of [-28,-21])s.doors(x,.21,-.42,4.28,iron)
  for(const dir of both){
    const face=s.flank(dir)
    for(let i=-3;i<=3;i++){
      if(i<3)face.box((i+.5)*7.51,8.5,-.19,1.09,17.4,.94,clay)
      face.window(i*7.51,3.42,-.24,4.13,7.11,0,iron,true)
      face.art('hearth',i*7.51,5.85,-.39,3.75,4.48,1.13)
    }
  }
  drum(-19,42,17,3.69,6.61,0x74533d)
  drum(-19,48.61,17,3.95,2,iron,.07)
  for(let i=0;i<8;i++){
    const a=i*tau/8
    box(-19+3.27*Math.sin(a),39.5,17+3.27*Math.cos(a),.22,5,.22,iron)
  }
  for(const y of [42.54,45,48])drum(-19,y,17,3.77,.23,iron)
}

export const bowery={club,market,gate,press}

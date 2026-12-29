import {fanlight} from './gotham-ornament.js'
import {banner,inscription,serviceDoor,lampMetal,pilaster,cityRelief} from './gotham-regalia.js'
import {carpetStair,doorBank,lantern,runner,balustrade as stairRail} from './gotham-portals.js'
import {poster} from './gotham-posters.js'
import {clockFace} from './gotham-art.js'
import {iron,slate,coal,brass,bronze,limestone,ice,gold,both,tau} from './gotham-masonry.js'

const granite=0x83828b,copper=0x477875,carved=0xf3dbbc
const warm=0xffcf83

function pediment(s,u,y,v,w,h){
  const {body,at,box,beam}=s
  const top=at(u,y+h,v)
  body.quad(at(u-w/2,y,v),at(u+w/2,y,v),top,top,0x9f886d)
  box(u,y,v,w+.74,.48,.87,limestone)
  for(const sign of both){
    const a=u+sign*w/2
    beam([a,y,v-.08],[u,y+h,v-.08],.53,limestone,body,.86)
    beam([a-sign*1.94,y+.48,v-.02],[u,y+h-.58,v-.02],.153,brass,body,.21)
    for(let j=0;j<w/1.8;j++)box(u+sign*(.49+j*.88),y-.39,v,.42,.44,.41,carved)
  }
}

// Centreline of each column carries a shadowed, narrower flute. Keep the
// mouldings in the close pass so the dome remains lightweight at a distance.
function colonnade(s,n,span,y,v,h,r=.7,tint=limestone){
  for(let i=0;i<n;i++){
    const u=span*(i/(n-1)-.5)
    s.column(u,v,y,h,r,tint)
    if(s.max)for(let j=-2;j<=2;j++){
      const a=j*.43,loc=(R,Y)=>[u+Math.sin(a)*R,Y+y,v-Math.cos(a)*R]
      s.beam(loc(r+.02,.68),loc(r*.867,h-.81),r*.078,0x907f72,s.body,0)
    }
  }
}

function balustrade(s,from,to,v,y){
  const {box}=s
  box((from+to)/2,y+1.07,v,to-from,.2,.41,limestone)
  box((from+to)/2,y+.12,v,to-from,.25,.54,granite)
  const count=Math.ceil((to-from)/.72)
  for(let i=0;i<=count;i++){
    const w=i%6?.14:.46
    box(from+(to-from)*i/count,y+.54,v,w,.98,w,limestone)
  }
}

// Low, warm lamps cast small pools on the court instead of adding
// individual point lights. The plinth stays solid if the detail unloads.
function stairLight(s,u,v,y=0){
  if(!s.near){
    s.solid(u,v,1.76,1.76,y+2.21)
    s.box(u,.87+y*.5,v,1.76,1.74+y,1.76,granite)
    s.box(u,1.85+y,v,2.02,.26,2.02,limestone)
    s.glow(u,4,v,12,warm,.78)
    return
  }
  if(s.b.ultra)lampMetal(s,u,y,v)
  s.drum(u,1.97+y,v,.46,1.21,bronze,.18)
  s.drum(u,3.11+y,v,.25,1.03,gold,.49,12,s.lit)
  s.drum(u,4.1+y,v,.61,.35,bronze,.05)
  for(const a of both)s.box(u+a*.33,y+3.61,v,.07,1.1,.07,bronze)
  s.halo(u,y+3.82,v,5.71,gold,.96)
}

// Turn the portico around the wings. Match the bands to the front
// elevation and continue the same bays along the rear of each block.
function civicWings(s,H,extension){
  const {w,d,near,far,box,site}=s
  const hall=site.kind==='hall',library=site.kind==='library'
  const floor=hall?6.31:library?4.56:3.6,top=hall?21.92:library?18.18:15.61
  const tint=hall?carved:library?limestone:0xb65f4b
  if(far){
    box(0,H/2,d/2,w,H,d,tint)
    return
  }
  if(!near){
    s.ground(0,d/2,w,d,slate,H,s.body)
    s.wall(0,H*.5,0,w,H,tint)
  }
  for(const k of [-1,0,1]){
    const face=s.flank(k)
    const length=face.w+(k?extension:0),mid=-k*extension*.5
    const n=2*Math.floor(length/(library?16:11.8))+1,step=(length-2)/n
    const moulding=hall?[1,floor,top,25.37,H+.27]:library?[1.34,floor,top,H]:[floor,top,19.86,H]
    if(!near){
      face.stone(mid,H*.5,-.126,length,H,0xfff8f3,hall||library?'ashlar':'kiln')
      for(const y of moulding){
        if(!k&&y<3.94){
          for(const dir of both)face.box(dir*(length*.25+1),y,-.3,length*.5-1.75,.43,1.11,limestone)
        }else face.box(mid,y,-.3,length+.98,.43,1.11,limestone)
        if(y>4)face.box(mid,y-.36,-.27,length+.72,.21,.81,granite)
      }
      if(k)for(const end of both){
        const u=mid+end*(length/2-.12)
        face.box(u,H*.5,-.17,.91,H,.69,limestone)
        for(const y of moulding)face.box(u,y,-.45,1.29,.51,1.09,carved)
      }
      for(const a of both)face.glow(mid+a*length*.32,4,-2,18,hall?warm:0xffcd92,.73)
      if(!k){
        face.box(0,4,-.67,step*2.85,.69,1.82,bronze)
        face.box(0,3.71,-1,step*2.59,.21,.89,gold,s.lit)
        const width=Math.min(15,step*2.43)
        face.box(0,5.09,-.79,width+.45,1.51,1.78,bronze)
        face.sign(0,5.09,-1.79,width)
      }
    }
    const pane=step*(library?.79:.61)
    for(let i=0;i<n;i++){
      const x=mid+(i-(n-1)/2)*step
      const main=i===(n-1)/2,lamp=(i*17+k*4+17)%7
      const lit=lamp===0?null:lamp>2?'hearth':'twilight'
      if(k||!main){
        const bottom=hall?1.5:library?1.87:.48
        fanlight(face,x,bottom,-.34,library?3:pane*.88,floor-bottom-.48,
          lamp%3===0?'twilight':null,granite,.82)
      }else if(near)face.doors(x,.04,-.62,3.33,bronze)
      fanlight(face,x,floor+.84,-.36,pane,top-floor-1.62,lit,limestone,lit==='hearth'?1.18:1)
      if(!near){
        if(hall){
          face.box(x,16,-.75,pane+.45,.4,1.2,granite)
          face.box(x,23.66,-.21,pane,.67,.33,limestone)
        }else if(!library){
          for(let j=-1;j<=1;j++)face.wall(x+j,17.59,-.34,.63,2.48,0x402b2b)
        }
        continue
      }
      if(library)for(let j=-1;j<=1;j++)face.box(x+j*pane*.3,9.81,-.52,.103,8.84,.23,bronze)
      if(hall&&s.max){
        for(let a=-2;a<=2;a++)face.box(x+a*.9,24.91,-.45,.43,.32,.6,carved)
      }
      if(i===0)continue
      const u=x-step*.5
      if((i%3===0||i===1||i===n-1)&&!library){
        face.box(u,H*.5,-.36,.98,H,.68,limestone)
        for(const h of moulding)face.box(u,h,-.74,1.35,.52,.67,carved)
        for(const j of [-1,0,1])face.wall(u+j*.21,(floor+top)*.5,-.72,.052,top-floor-1.5,granite)
      }
    }
    if(near&&hall)balustrade(face,mid-length/2,mid+length/2,-.6,H+.49)
  }
}

function* hall(s){
  const {w,d,near,far,level,box,art,drum,dome,beam,lit,solid,glow}=s
  const centre=24
  civicWings(s,26,3.42)
  if(!near){
    level(26,69,7,42,2)
    drum(0,32,centre,19,2.5,limestone,19,20)
    drum(0,34,centre,16.5,11,slate,16.5,20)
    drum(0,45,centre,17.8,2,limestone,17.8,20)
    dome(0,47,centre,17.14,18,copper)
    drum(0,63.4,centre,3.9,5.6,brass)
    dome(0,69,centre,4.15,4.01,copper,4)
    drum(0,73,centre,.71,5,gold,.064,6,lit)
    for(const side of both){
      box(side*38,13.8,-1.42,20,27.6,4,limestone)
      box(side*38,28,-1.53,20.9,.91,5.63,granite)
    }
    if(far)return
    solid(0,d*.5,w,d,26)
    solid(0,-6,56,12,3.8)
    solid(0,-13,52,2,1)
    for(const side of both)solid(side*38,-1.7,20,3.42,27.6)
    for(let j=0;j<20;j++){
      const a=j*tau/20
      box(17*Math.sin(a),39.41,centre-17*Math.cos(a),.88,11.14,.88,limestone)
      box(16.73*Math.sin(a+.157),39.5,centre-16.73*Math.cos(a+.157),.95,7.14,.95,gold,lit)
      for(let i=0;i<6;i++){
        function rib(j){
          const t=j*Math.PI/12,r=17.32*Math.cos(t)
          return [r*Math.sin(a),47+18.08*Math.sin(t),centre-r*Math.cos(a)]
        }
        beam(rib(i),rib(i+1),.18,bronze)
      }
    }
    box(0,12,-.28,57,24,.69,0x66584d)
    box(0,22.96,-3.76,57,3.35,7.68,limestone)
    box(0,22.89,-7.63,28,2.49,.26,s.b.ultra?limestone:iron)
    s.sign(0,22.89,-7.78,27.82)
    pediment(s,0,24.74,-7.61,57.1,7.35)
    if(!s.b.ultra)art('seal',0,27.55,-7.96,7.12,3.65,1.18)
    else glow(0,5,-13,23,0xffd590,.78)
    for(const side of both){
      glow(side*13,8,-12,29,0xffcb85,.88)
      glow(side*34,4,-11,22,0xffe792,.72)
    }
    s.ground(0,-18,w,36,0x968980)
    for(const side of both)for(const u of [25,37]){
      const a=u*side
      box(a,.46,-24,9.7,.76,11.87,granite)
      box(a,.92,-24,10,.16,12.22,limestone)
      box(a,1,-24,9.34,.07,11.56,0x3f3529)
      solid(a,-24,9.73,11.98,1.12)
      solid(a,-24,.55,.55,8)
    }
  }else{
    // A flight split by a broad landing under the portico.
    yield
    if(s.b.ultra)carpetStair(s,-5.97,55.6,22,.17,.375,9.17,0x162e4b,-21.324,.107)
    else s.stairs(0,-5.97,55.6,22,.17,.375)
    box(0,1.88,-3,55.8,3.76,6.05,limestone)
    if(s.b.ultra)hallCourt(s)
    yield
    colonnade(s,10,49.95,3.72,-5.27,17.71,.944)
    for(let j=-4;j<=4;j++){
      const u=j*5.55
      if(!s.b.ultra)s.doors(u,3.75,-.94,3.3,bronze)
      s.window(u,8.19,-.94,3.61,10.84,0,limestone,true)
      art('hearth',u,12.61,-1,3.23,8.59,1.37)
    }
    for(const sign of both){
      const u=sign*38
      s.stone(u,13.72,-3.61,19.97,27.3)
      for(const y of [1,6.31,21.92,25.37])box(u,y,-3.69,20.53,.45,1.12,carved)
      for(let i=-1;i<=1;i++){
        const a=u+5.45*i
        s.window(a,1.52,-3.73,3.48,4.31,0,granite,true)
        s.window(a,7.25,-3.88,3.67,13.61,0,limestone,true)
        art(i?'hearth':'twilight',a,12.95,-3.94,3.34,11.19,1.18)
        box(a,16,-4.38,3.97,.46,1.22,granite)
      }
      balustrade(s,u-9.47,u+9.47,-4.38,28.37)
      for(const x of [5.55,16.65,26.84]){
        const a=x*sign
        beam([a,4.68,-6.14],[a,1,-14.19],.116,brass)
        for(let j=0;j<6;j++)box(a,4.16-j*.726,-6.2-j*1.58,.079,1.01,.08,bronze)
      }
    }
  }
  for(const side of both)for(const [x,v] of [[26,-14],[14.6,-30]])stairLight(s,side*x,v)
}


function hallCourt(s){
  const {box,beam,wall,lit}=s
  cityRelief(s)
  s.stone(0,12.61,-.703,55.4,17.22,0x998879)
  doorBank(s,0,3.78,-1.065,3,5.29)
  // Bronze screens stand within the outer bays. Leave the center
  // clear so the reception desk is visible from across the street.
  for(let i=-4;i<=4;i++){
    const x=i*5.55
    if(Math.abs(i)>1)serviceDoor(s,x,3.77,-1.056,3.466)
    if(i<4){
      pilaster(s,x+2.775,3.77,-.874,.762,17.38)
      lantern(s,x+2.775,7.19,-1.59,1.389)
    }
    for(const X of [-.818,0,.818])wall(x+X,12.628,-1.139,.081,8.522,bronze)
    for(const y of [10.36,14.408,16.89])wall(x,y,-1.162,3.334,.097,bronze)
    box(x,21.02,-3.154,3.021,.346,2.099,bronze)
    s.ground(x,-3.154,2.758,1.825,0xffd28b,20.835,lit)
  }
  for(const sign of both){
    banner(s,sign*25.137,14.98,-6.917,3.43,10.644)
    for(const x of [31.54,44.596])pilaster(s,sign*x,6.63,-3.887,.483,14.91)
    for(const x of [28.866,47.291]){
      lantern(s,sign*x,4.21,-4.42,1.54)
      for(const h of [7.14,20.58])box(x*sign,h,-3.937,.939,.543,.633,granite)
    }
    for(const x of [16.611,22.353]){
      const X=x*sign
      for(const y of [22.138,23.613])wall(X,y,-7.683,4.89,.103,bronze)
      for(let i=-2;i<=2;i++){
        const a=X+i*.957
        for(const k of both)beam([a,22.36,-7.706],[a+.392*k,23.348,-7.706],.086,limestone)
      }
    }
    for(const u of [25,37])for(const d of [-1,1]){
      const x=u*sign+4.698*d
      box(x,1.043,-24,.524,.181,12.34,limestone)
      for(const Z of [-18.4,-29.623]){
        box(x,.961,Z,.816,1.641,.816,granite)
        box(x,1.794,Z,.904,.156,.88,limestone)
        box(x,2.073,Z,.441,.441,.441,warm,lit)
        box(x,2.343,Z,.533,.152,.533,bronze)
      }
    }
  }
  inscription(s,0,8.301,-1.562,4.51,.678)
  // The city seal in the approach paving points toward the dome.
  const point=(j,r)=>s.at(Math.sin(j*tau/48)*r,.113,-26.31+r*Math.cos(j*tau/48))
  for(let j=0;j<48;j++){
    const ring=(r,R,color)=>s.body.quad(point(j,r),point(j+1,r),point(j+1,R),point(j,R),color)
    ring(3.978,4.473,0x5b534f)
    ring(3.827,3.978,brass)
    ring(4.496,4.672,0x463e36)
    if(j%6===0){
      const r=j%12===0?3.642:2.831
      const tip=point(j,r),centre=point(j,0)
      s.body.quad(centre,point(j-3,1.18),tip,tip,0xc7ac72)
      s.body.quad(centre,tip,tip,point(j+3,1.18),0x645248)
    }
  }
}

// A cockpit eye 56 m to either side must see the dial above the
// cornice of the long brick wing. A louvred belfry raises all three
// clocks together. Keep the rim projection independent of this height.
export const courthouseDial=46.6
function courthouse(s){
  const {w,d,near,far,box,art,lit,solid,glow,wall,drum,sign,ground}=s
  const brick=0x875140
  civicWings(s,21,.75)
  if(!near){
    box(0,16.1,4.1,23.1,32.22,16.22,brick)
    box(0,34.944,4.1,18.32,7.39,15.37,0x54463f)
    box(0,courthouseDial+.06,4.1,17.42,16.34,14.83,0x655557)
    box(0,courthouseDial-8.17,4.1,19.361,.807,16.942,limestone)
    for(const [y,W,h,color] of [[23,24,.67,bronze],[31,23,1.5,limestone],[courthouseDial+8.2,19.4,1.31,limestone]]){
      box(0,y,4.12,W,h,17,color)
    }
    drum(0,courthouseDial+8.4,4,10,13.3,copper,1.34,8)
    drum(0,courthouseDial+20.4,4,1.32,7.8,brass,.19,8)
    drum(0,courthouseDial+28.21,4,.51,.46,gold,.48,6,lit)
    if(far)return
    s.stone(0,15.67,-4.089,23.08,31.32,0xfff7e9,'kiln')
    for(const j of both){
      s.flank(j).stone(j*(4.1-d/2),16.08,(w-23.1)/2-.18,16.21,32.2,0xfff3de,'kiln')
    }
    solid(0,d/2,w,d,21)
    solid(0,-2.2,23.09,4.42,32)
    solid(0,-7.6,22.1,6.5,2)
    for(const j of both){
      s.stone(23.96*j,10,-.75,25,20,0xfff8f3,'kiln')
      box(23.96*j,21,-.67,25,1.6,2.14,limestone)
      for(const y of [3.6,15.61,19.86])box(23.96*j,y,-.94,24.83,.42,1.08,limestone)
      const frame=s.b.frame(s.site.x,s.site.z,j*s.site.rz,-j*s.site.rx)
      clockFace(frame,s.b.signs,s.body,j*(4.1-d/2),courthouseDial,-8.71,12.86,1.15)
      glow(16*j,3,-9,26,0xffb98c,.76)
      glow(4*j,5,-12,17,warm,.83)
    }
    clockFace(s.f,s.b.signs,s.body,0,courthouseDial,-3.315,12.86,1.26)
    box(0,13,-4.63,22.98,2.23,1.32,s.b.ultra?limestone:coal)
    sign(0,13,-5.32,22.74)
    ground(0,-12,w,24,0xaf9491)
  }else{
    s.stairs(0,-4.11,22,12,.177,.56)
    if(s.b.ultra)courtClock(s)
    for(const j of both){
      for(let k=0;k<5;k++){
        const a=j*(14.6+k*4.77)
        s.window(a,4.2,-1.06,3.27,10.66,0,limestone,true)
        art(k%3?'twilight':'hearth',a,8.66,-1.12,3,8.64,1.23)
        s.window(a,.4,-1.06,2.83,2.64,0,granite)
        art('twilight',a,1.65,-1.12,2.62,2.12,.74)
        for(let i=0;i<3;i++)wall(a-1+i,17.6,-1.08,.67,2.45,0x432f29)
      }
      for(const x of [8.11,10.74]){
        box(x*j,16.4,-4.32,1,30,1,limestone)
        box(x*j,31.82,-4.32,1.65,1.18,1.65,granite)
      }
      for(let i=0;i<6;i++)box(6.75*j+i*.77*j,1.94,-4.44,.19,3.87,.34,granite)
      s.beam([9*j,3.18,-4.46],[9*j,1.07,-10.81],.13,brass)
      for(let i=0;i<6;i++)box(9*j,2.62-i*.412,-4.62-i*1.21,.087,1.08,.1,bronze)
    }
    for(let i=-1;i<=1;i++){
      const u=i*4.81
      s.window(u,2.2,-4.11,4.23,9.35,0,limestone,true)
      art('hearth',u,6.03,-4.18,3.93,6.41,1.18)
      if(!s.b.ultra)s.doors(u,2.13,-4.41,3.72)
      else if(i===0)doorBank(s,0,2.13,-4.427,1,3.792)
      else serviceDoor(s,u,2.13,-4.427,3.715)
      s.window(u,14.92,-4.12,3.92,7.55,0,limestone)
      art('hearth',u,18.6,-4.18,3.62,6.99,.86)
    }
    for(let i=-2;i<=2;i++){
      s.window(i*2.62,24,-4.16,1.94,5.72,0,limestone,true)
      wall(i*2.62,26.41,-4.27,1.66,4.45,gold,lit)
    }
  }
  const stage=s.wing(0,4.1,18.32,15.37)
  for(const end of [stage,stage.flank(-1),stage.flank(1),stage.flank(0)]){
    const span=end.w/5.22
    for(let j=-2;j<=2;j++){
      const x=span*j
      if(!near){
        end.wall(x,34.792,-.297,span*.616,4.151,gold,lit,.64)
      }else{
        end.box(x,34.921,-.119,span*.781,4.83,.288,iron)
        for(let k=-4;k<=4;k++)end.box(x,34.823+k*.477,-.424,span*.791,.244,.295,bronze)
        end.box(x+.464*span,34.924,-.163,.36,6.224,.509,limestone)
      }
    }
  }
  for(const a of both)stairLight(s,11*a,-11.21)
}

function courtClock(s){
  const {box,wall,lit}=s
  runner(s,0,-10.85,-15.73,5.12,0x711629,brass,.113)
  inscription(s,0,6.441,-4.912,5.251,.776)
  for(const y of [11.816,14.197]){
    box(0,y,-5.234,23.192,.212,.372,bronze)
    wall(0,y,-5.469,23.112,.086,brass)
  }
  for(let j=-2;j<=2;j++){
    const x=2.62*j
    wall(x,26.483,-4.331,.094,4.55,bronze)
    for(const y of [25.557,27.693])wall(x,y,-4.348,1.68,.112,bronze)
  }
  for(const side of both){
    banner(s,side*9.529,7.586,-5.638,2.414,7.551)
    lantern(s,side*7.376,5.659,-4.816,1.139)
    stairRail(s,side*2.415,-4.715,1.953,6.077)
    const x=side*23.96
    // A brick architrave with inlaid pale stone and a raised eave.
    for(const h of [15.967,19.412,21.766]){
      box(x,h,-1.126,25.019,.146,.85,granite)
      wall(x,h,-1.579,24.926,.047,brass)
    }
    for(let i=0;i<5;i++){
      const u=side*(14.6+i*4.77)
      box(u,4.026,-1.131,3.697,.36,.919,limestone)
      for(const a of [-1,0,1]){
        wall(u+a*.778,8.566,-1.241,.08,8.577,iron)
        box(u+a*1.03,17.678,-1.096,.863,2.552,.251,granite)
        wall(u+a*1.03,17.657,-1.251,.573,2.313,0x492c27)
      }
      for(const y of [7.417,10.911])wall(u,y,-1.302,3.024,.145,bronze)
      box(u,14.71,-1.294,.526,.689,.568,limestone)
      if(i<4){
        const X=u+side*2.421
        pilaster(s,X,3.858,-1.129,.392,11.452)
        lantern(s,X,4.727,-1.66,.919)
      }
    }
    for(const u of [8.09,10.74]){
      for(const y of [14.42,22.521,30.006])box(side*u,y,-4.349,1.445,.418,1.42,granite)
      box(side*u,29.571,-4.974,.706,.089,.217,gold,lit)
    }
    // Keep new masonry outside the swept dial and the three clock rims.
    if(side>0)for(const y of [courthouseDial-7.153,courthouseDial+7.272])box(0,y,-3.644,18.162,.491,.741,limestone)
    box(side*7.967,courthouseDial+.031,-3.649,.882,13.921,.781,limestone)
    wall(side*7.967,courthouseDial+.035,-4.058,.281,13.223,bronze)
  }
}

function library(s){
  const {w,d,near,far,level,box,wall,lit,art,solid,glow,ground}=s
  const marble=0xf1e1ce
  civicWings(s,19,2.3)
  if(!near){
    level(19,48,10,d-9,1)
    box(0,29.44,d/2,50,1.1,d-7,limestone)
    // North-light reading room
    for(let j=-2;j<=2;j++){
      const u=j*8.95
      box(u,31,d/2,7.86,2.88,d-12,slate)
      s.beam([u-4.47,32,28],[u+2.74,36.34,28],.36,copper,s.body,42)
      box(u+2.74,34.02,28,.34,4.21,41,ice,lit)
    }
    if(far)return
    solid(0,d/2,w,d,19)
    solid(0,-5,30,10,2.9)
    box(0,8.85,-.37,w,17.67,.87,granite)
    box(0,18.28,-.61,w+.9,.71,2.42,limestone)
    box(0,19.46,-2.88,34,2.68,6.77,limestone)
    box(0,19.47,-6.31,26.3,2.28,.17,s.b.ultra?limestone:iron)
    s.sign(0,19.47,-6.43,26.18)
    for(const a of both){
      box(a*26.44,10,-1,18.12,20,2.6,limestone)
      solid(a*26.44,-1,18.12,2.6,20)
      glow(a*19,4,-10,21,0xffdb98,.71)
    }
    glow(0,6,-7,24,gold,.94)
    ground(0,-11,w,22,0xb09b81)
    return
  }
  if(s.b.ultra)libraryCourt(s)
  s.stone(0,9.51,-.84,37,18.67)
  colonnade(s,6,28.9,2.29,-4.61,15.98,.86,marble)
  s.stairs(0,-4.88,30,14,.165,.37)
  box(0,1.14,-2.44,30,2.3,4.93,limestone)
  for(let i=-2;i<=2;i++){
    const u=i*5.78
    s.window(u,3.14,-1.14,4.61,13.68,0,carved,true)
    art('hearth',u,8.62,-1.21,4.3,10.77,1.22)
    if(!s.b.ultra&&Math.abs(i)<2)s.doors(u,2.31,-1.43,3.6,bronze)
  }
  for(const dir of both){
    const u=dir*26.44
    s.stone(u,9.87,-2.45,18,19.64)
    s.window(u,4.74,-2.54,11.93,13.11,0,limestone,true)
    if(s.b.ultra)readingRoom(s,u)
    else art('hearth',u,8.27,-2.62,11.56,6.73,1.19)
    for(let j=-2;j<=2;j++)box(u+j*2.05,8.42,s.b.ultra?-3.546:-2.79,.19,7.16,.36,bronze)
    for(const y of [1.34,4.56,18.18,19.98])box(u,y,-2.54,18.6,.51,1.1,marble)
    balustrade(s,u-8.73,u+8.73,-2.7,20.17)
    if(!s.b.ultra){
      art('seal',u,2.99,-2.54,5,2.48)
      wall(dir*16.26,11.48,-1.33,1.73,10.91,gold,lit,.93)
    }
  }
}

// Shelves sit behind a continuous glass screen. Warm shaded lamps along
// the desks break up the books without hiding them from the pavement.
function readingRoom(s,x){
  const {box,wall,lit}=s
  const [u,v,U,V]=poster('bookcases')
  for(const k of both)for(const a of both){
    const uv=k*a>0?[u,v,U,V]:[U,v,u,V]
    s.f.wall(s.b.posters,x+k*2.88,8.474+a*1.714,-2.643,5.758,3.426,uv,0xffffff,a<0?1.154:.897)
  }
  if(s.b.panes)s.f.wall(s.b.panes,x,8.474,-3.46,11.48,6.854,undefined,0x9fb3be)
  for(const y of [5.042,8.474,11.924]){
    box(x,y,-2.824,11.595,.219,.386,bronze)
    wall(x,y+.056,-3.041,11.555,.064,brass)
  }
  for(const j of [-2,-1,1,2]){
    const X=x+j*2.24-Math.sign(j)*1.054
    for(const y of [5.13,8.582]){
      box(X,y+.36,-2.952,.094,.72,.106,brass)
      s.drum(X,y+.72,-2.95,.444,.236,0x42715c,.292,10)
      s.drum(X,y+.659,-2.95,.452,.063,0xffd991,.452,10,lit)
      s.halo(X,y+.599,-3.092,1.52,warm,.46)
    }
  }
  for(const y of [4.984,8.459,11.994])box(x,y,-3.281,11.794,.189,.759,bronze)
  s.arch(x,12.604,-2.742,2.646,2.201,.162,bronze)
  s.arch(x,12.604,-2.762,2.38,1.96,.078,brass)
  for(const y of [12.26,12.561])box(x,y,-2.732,11.82,.126,.22,bronze)
  for(const sign of both){
    box(x+sign*5.813,8.459,-3.052,.245,7.184,1.183,bronze)
    pilaster(s,x+sign*7.297,4.847,-2.765,.873,13.02)
    for(let i=0;i<=6;i++){
      const a=i*Math.PI/14
      box(x+sign*5.93*Math.cos(a),12.61+5.202*Math.sin(a),-2.774,.399,.429,.378,limestone)
    }
    lantern(s,x+sign*6.24,2.916,-3.023,.972)
  }
  box(x,17.691,-2.902,.747,1.331,.619,carved)
  inscription(s,x,2.957,-2.728,9.69,1.254)
  for(const h of [1.833,4.017])wall(x,h,-2.556,13.01,.074,bronze)
}

function libraryCourt(s){
  const {box,wall,lit}=s
  for(const y of [18.259,20.681])box(0,y,-6.251,34.211,.183,.476,bronze)
  for(const side of both){
    const u=side*16.23
    banner(s,u,11.984,-3.496,2.38,8.139)
    box(u,12.281,-2.396,.699,11.346,1.92,limestone)
    lantern(s,side*16.251,4.671,-1.856,1.41)
    stairRail(s,side*8.691,-4.966,2.326,5.084)
    stairRail(s,side*14.56,-4.966,2.326,5.084)
    for(let j=0;j<4;j++){
      const a=side*(13.63+.911*j)
      box(a,19.473,-6.294,.44,1.686,.419,limestone)
    }
    // A pair of old-fashioned return slots at the foot of each wing.
    for(const x of [18.7,34.423]){
      const X=side*x
      box(X,1.491,-2.713,1.273,2.326,.481,bronze)
      wall(X,1.629,-2.971,1.002,.541,iron)
      box(X,1.993,-3.052,1.114,.178,.26,brass)
    }
  }
  for(let j=-2;j<=2;j++){
    const x=j*5.78
    if(Math.abs(j)<2)doorBank(s,x,2.307,-1.45,1,3.823)
    else s.art('bookcases',x,4.713,-1.311,4.11,3.131,1.27)
    for(const y of [6.544,9.949,13.728])box(x,y,-1.445,4.484,.107,.173,bronze)
    for(const i of [-1,0,1])wall(x+i*1.084,10.13,-1.356,.111,7.656,bronze)
    box(x,17.996,-3.901,3.874,.163,1.737,bronze)
    s.ground(x,-3.901,3.665,1.542,0xffebc7,17.895,lit)
  }
}

export const municipal={hall,courthouse,library}

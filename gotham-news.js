import {panel} from './gotham-art.js'
import {doorBank,lantern,runner,soffit} from './gotham-portals.js'
import {iron,slate,coal,brass,bronze,ice,gold,both} from './gotham-masonry.js'

const patina=0x48766e,ash=0xc6bba6,red=0xff2840,blue=0x57cfff

// The offsets of the corner piers follow each setback. Keep the same
// outline and the same illuminated lantern even in the skyline pass.
function transmitter(s){
  const {box,level,far,lit,drum}=s
  for(const [y,h,w,d,k] of [[7.5,30,32,18,7],[37.5,52.5,26,16,5],[90,22.5,18,13,3]]){
    level(y,w,h,d,k,0xfff1d8)
    const top=y+h
    box(0,top-.45,9,w+.78,.86,d+.81,patina)
    box(0,top-.9,9,w+.92,.13,d+.91,brass)
    for(const side of both)for(const end of both){
      const u=(w/2-.41)*side,v=9+(d/2-.35)*end
      box(u,top-h*.5,v,1.33,h,1.25,ash)
      box(u,top+.47,v,1.48,1.09,1.44,patina)
      box(u,top-.059,v,1.51,.12,1.47,gold,lit)
      if(!far)box(u,top-h*.43,v+end*.648,.132,h*.7,.095,gold,lit)
    }
  }
  drum(0,112.5,9,6.83,5.01,iron,5.57,8)
  drum(0,117.5,9,5.48,4.94,gold,4.72,12,lit)
  for(let i=0;i<12;i++){
    const a=i*Math.PI/6
    box(5.3*Math.sin(a),120,9-5.3*Math.cos(a),.69,5.28,.69,patina)
  }
  drum(0,122.41,9,5.81,5.7,patina,1.19,12)
  drum(0,128,9,1.19,24,slate,.12,6)
  for(const y of [128,138,151.4]){
    const r=y===128?1.55:y===138?.93:.43
    drum(0,y,9,r,.61,red,r,8,lit)
  }
}

// A news crawl on each street. Each pair of corners shares an integer
// number of panel repeats. The wet pavement sees the same moving copy.
function crawl(face,row){
  const {w,b,box,wall,lit}=face
  face.f.wall(b.signs,0,6.623,-.733,w+1.32,1.124,panel(12,w>20?2:1,.229,0,.01+row*.25),0xffffff,1.6)
  if(face.far)return
  for(const y of [5.96,7.28]){
    box(0,y,-.69,w+1.55,.172,.263,bronze)
    wall(0,y-.038,-.834,w+1.49,.052,ice,lit)
  }
}

function skyscraper(s){
  const {box,w,d,lit}=s
  transmitter(s)
  if(s.far)return
  // Leave a real recess behind the studio glass. The lobby wings,
  // booth and the service frontage on Sixth close all the sight lines.
  box(0,2.83,12.39,w,5.66,11.22,slate)
  for(const side of both)box(side*12.85,2.83,3.36,6.3,5.66,6.85,slate)
  box(0,5.64,d/2,w+2,.42,d+2,ash)
  box(0,6.629,d/2,w+1.39,1.69,d+1.39,coal)
  box(0,7.612,d/2,w+1.93,.28,d+1.93,ash)
  crawl(s,0)
  for(const side of both)crawl(s.flank(side),side<0?2:3)
  crawl(s.flank(0),1)
  box(0,8.854,-.251,18.16,2.22,.96,coal)
  s.sign(0,8.86,-.815,17.79)
  // The three main vertical bays frame the studio and the two entries.
  for(const side of both){
    box(side*9.6,22.34,-.194,.89,29.18,.84,ash)
    box(side*9.6,22.37,-.656,.197,28.09,.091,gold,lit)
    s.glow(side*11,3,-4.56,19,0xffc57c,.82)
  }
  s.glow(0,4,-4,24,blue,.86)
  s.solid(0,d/2,w,d,37.5)
}

// A camera on a three-legged pedestal, including the teleprompter hood,
// viewfinder, red tally and a pair of low pan handles.
function camera(s,x,z,turn){
  const {box,drum,beam,lit}=s.wing(x,z,1,0,turn)
  for(const side of both){
    beam([side*.43,.16,-.29],[0,1.12,0],.058,slate)
    beam([side*.139,1.45,-.15],[side*.23,1.28,-.681],.042,iron)
    box(side*.43,.123,-.29,.123,.13,.123,coal)
  }
  beam([0,.16,.395],[0,1.12,0],.058,slate)
  drum(0,1.05,0,.107,.42,iron,.095,8)
  box(0,1.602,0,.46,.384,.734,coal)
  box(0,1.634,.398,.67,.439,.23,iron)
  box(0,1.69,-.385,.294,.19,.074,slate)
  box(0,1.68,-.428,.255,.144,.026,blue,lit)
  box(0,1.868,-.29,.142,.053,.084,red,lit)
}

// Keep the desk and backdrop in the shell, with a clear view
// from the kerb even before the individual cameras come in.
function backdrop(s){
  const {b,box,drum,lit,f}=s
  box(0,.06,3.25,19.5,.11,6.63,coal)
  f.wall(b.signs,0,2.677,6.681,14.02,4.876,panel(4,.994,.635,.003,.35),0xffffff,1.14)
  f.wall(b.signs,0,4.596,6.58,13.98,.872,panel(12,1,.23,0,.764),0xffffff,1.56)
  for(const [y,r,h,tint,mat] of [[.126,3.49,.12,slate],[.247,3.26,.12,blue,lit],
    [.366,2.96,.72,iron],[1.085,3.06,.06,ice,lit],[1.144,3.12,.105,bronze]]){
    drum(0,y,3.96,r,h,tint,r,24,mat,.406)
  }
  for(const side of both)box(side*7.16,2.788,6.341,.32,5.3,.74,blue,lit)
}

function studio(s){
  const {b,box,f}=s
  const banks=[[0,15,14,6,1,7],[5,3,1,13,14,2]]
  for(const side of both){
    // The walls of the control room turn in towards the set.
    const face=s.wing(side*8.311,5.62,2.98,0,-side*.712)
    for(let i=0;i<3;i++)for(let j=0;j<2;j++){
      const id=banks[side===1?1:0][i*2+j]
      face.f.wall(b.signs,(j-.5)*1.448,1.083+i*1.42,-.07,1.374,1.334,panel(id),0xffffff,1.17)
    }
    face.box(0,2.56,.05,3,5.04,.15,coal)
    for(let i=0;i<8;i++){
      const z=.366+i*.531
      box(side*9.681,2.84,z,.224,5.21,.184,iron)
      box(side*9.554,2.84,z,.053,4.836,.061,i%3?blue:ice,s.lit)
    }
    box(side*1.04,1.31,5.34,.84,1.11,.18,coal)
    box(side*.986,1.304,4.19,.506,.101,.329,slate)
    box(side*1.08,1.513,3.53,.617,.38,.087,coal)
    camera(s,side*4.82,1.161,side*.908)
    camera(s,side*1.622,.661,side*.28)
  }
  if(b.panes)f.wall(b.panes,0,2.751,-.045,19.41,5.352,undefined,0x9dcbef)
}

// A stone return at every corner. Use opaque prints for the lit rooms
// along Sixth, leaving the Times Square window open all the way in.
function streetWall(face,front=false){
  const {b,w,box,lit,wall}=face
  const n=w===32?7:4,step=(w-.91)/n
  for(let i=0;i<=n;i++){
    const x=(i-n/2)*step
    if(front&&i!==0&&i!==n)continue
    box(x,2.74,-.217,.59,5.43,.5,ash)
    for(const h of [.291,5.01,5.26])box(x,h,-.279,.785,h===.291?.56:.137,.59,patina)
    if(b.ultra)wall(x,2.64,-.482,.203,3.87,bronze)
    if(i===n||front)continue
    const u=x+step/2
    if(i===3&&w===32){
      if(b.ultra){
        doorBank(face,u,.075,-.34,2,1.941,'vestibule')
        soffit(face,4.49,4.2,-1.578,-.32,patina,gold,3)
        for(const side of both)lantern(face,side*2.21,2.68,-.769,.81)
      }else face.doors(u,.075,-.39,3.28,patina,ice)
    }else{
      face.art(i%3?'twilight':'hearth',u,2.74,-.124,step-.58,4.92,1.26)
      box(u,2.67,-.218,.121,4.81,.094,iron)
      box(u,3.88,-.21,step-.55,.163,.13,iron)
      wall(u,4.978,-.193,step-.7,.053,gold,lit)
      box(u,.2,-.16,step-.56,.409,.26,patina)
    }
  }
  if(b.ultra){
    // The office windows above the crawl follow a different bay count
    // than the doors. Anchor the flutes in the masonry between them.
    const bays=Math.round(w/3.28)
    for(let j=1;j<bays;j++){
      const x=w*(j/bays-.5)
      if(front&&Math.abs(j-5)===3)continue
      box(x,19.94,-.177,.312,19.55,.41,ash)
      box(x,29.96,-.172,.512,.45,.47,patina)
      box(x,10.25,-.1,.52,.32,.74,bronze)
      wall(x,20.11,-.399,.087,18.71,0x786046)
      if(j%2===1){
        wall(x,10.44,-.484,.267,.138,gold,lit)
        face.wash(x,10.63,-.524,1.84,0xffcf8d,.51)
      }
    }
    box(0,9.992,-.245,w+.85,.34,.8,patina)
    box(0,30.31,-.26,w+.84,.24,.71,ash)
    box(0,30.52,-.241,w+.78,.14,.72,bronze)
    wall(0,30.264,-.641,w,.061,gold,lit)
  }
}

function entrance(s){
  const {box,lit,wall,b}=s
  for(const face of [s,s.flank(1),s.flank(-1),s.flank(0)])streetWall(face,face===s)
  for(const side of both){
    const x=side*12.644
    if(b.ultra)doorBank(s,x,.084,-.427,2,2.181,'atrium')
    else s.doors(x,.08,-.397,4.28,bronze,ice)
    const entry=s.wing(x,0,5.188,0)
    soffit(entry,5.414,4.21,-2.471,-.32,patina,gold,4)
    for(const t of both){
      s.beam([x+t*1.886,4.31,-2.24],[x+t*1.886,5.46,-.27],.088,bronze)
    }
    runner(s,x,-.718,-4.6,3.88,0x322d39)
    box(side*9.818,2.694,-.23,.77,5.46,.84,ash)
    lantern(s,side*9.818,2.78,-.935,1.13)
  }
  for(const h of [.266,4.702,5.227]){
    box(0,h,-.087,19.32,h<1?.504:.138,.296,patina)
    wall(0,h+.019,-.248,19.3,.034,brass)
  }
  for(let i=-3;i<=3;i++){
    const x=i*2.368
    if(!i)continue
    box(x,2.838,-.152,.099,4.921,.144,iron)
    wall(x+.023,2.831,-.236,.017,4.17,brass)
  }
  box(0,5.349,3.084,19.71,.135,6.71,coal)
  for(let k=-4;k<=4;k++){
    const x=k*2
    box(x,5.219,3.81,.09,.116,5.37,slate)
    for(const z of [1.95,4.83]){
      box(x,5.044,z,.681,.31,.391,iron)
      wall(x,5.008,z-.209,.551,.194,k%3?ice:gold,lit)
    }
  }
  for(const h of [7.79,9.847])box(0,h,-.812,18.49,.082,.153,brass)
  for(const side of both)for(let i=0;i<3;i++){
    const x=side*(10.82+i*1.835)
    box(x,8.82,-.252,1.622,2.111,.631,patina)
    for(let j=-2;j<=2;j++)wall(x+j*.264,8.82,-.592,.061,1.919,bronze)
    box(x,8.848,-.67,.648,.637,.222,bronze)
    wall(x,8.848,-.801,.445,.445,ice,lit)
  }
  if(b.ultra)studio(s)
}

// The two raised beds also serve as seats. Keep an open camera lane
// down the middle and a separate clear path to each lobby door.
function plaza(s){
  const {near,b,box,ground,drum,wall,lit,solid,body,at}=s
  for(const side of both){
    const x=side*7.424
    if(!near){
      box(x,.315,-5.63,4.92,.591,1.48,slate)
      box(x,.618,-5.63,5.044,.142,1.531,ash)
      box(x,.687,-5.63,4.721,.086,1.282,0x2c2924)
      box(x,.256,-6.551,4.689,.448,.511,iron)
      solid(x,-5.872,5.04,2.011,.742)
      s.glow(x,1,-6.458,5.64,gold,.59)
    }else{
      for(let i=0;i<4;i++)box(x,.503,-6.421-i*.138,4.745,.07,.107,0x966343)
      for(const u of [-1.96,0,1.96]){
        box(x+u,.532,-6.621,.058,.25,.476,bronze)
        box(x+u,.68,-6.573,.07,.05,.647,brass)
      }
      wall(x,.306,-6.825,4.523,.077,gold,lit)
      s.wash(x,.256,-6.863,1.406,0xffbd64,.34)
    }
  }
  for(const x of [-3.82,-1.91,1.91,3.82]){
    if(!near){
      drum(x,.046,-8.57,.134,.775,iron,.131,10)
      solid(x,-8.57,.269,.269,.836,0)
    }else{
      drum(x,.818,-8.57,.14,.053,brass,.14,10)
      drum(x,.862,-8.57,.122,.08,ice,.106,10,lit)
      drum(x,.943,-8.57,.119,.062,patina,.098,10)
    }
  }
  if(!near||!b.ultra)return
  // An eight-point brass inlay in a single, joint-free inset.
  ground(0,-4.41,5.283,5.283,0x384551,.042,body)
  const p=(k,r,y)=>at(r*Math.sin(k*Math.PI/32),y,-4.41-r*Math.cos(k*Math.PI/32))
  for(let k=0;k<64;k++){
    for(const r of [2.176,2.34])body.quad(p(k,r,.062),p(k+1,r,.062),
      p(k+1,r+.048,.062),p(k,r+.048,.062),brass)
    if(k%8)continue
    const r=k%16?1.45:2.083
    const center=at(0,.068,-4.41),tip=p(k,r,.068)
    body.quad(center,p(k-4,.566,.068),tip,tip,bronze)
    body.quad(center,tip,tip,p(k+4,.566,.068),brass)
  }
}

export function news(s){
  if(!s.far)plaza(s)
  if(s.near)return entrance(s)
  skyscraper(s)
  if(!s.far)backdrop(s)
}

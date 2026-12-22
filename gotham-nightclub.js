import {printWindow} from './gotham-posters.js'
import {clubPrints} from './gotham-bowery-art.js'
import {both,brass,bronze,coal,gold,iron,slate} from './gotham-masonry.js'
import {fireEscape} from './gotham-brick.js'
import {doorBank,lantern,soffit} from './gotham-portals.js'

const neon=0xff243a,lipstick=0xa51330,steel=0x626c78,copper=0xc98352

function print(id){
  const [x,y,w,h]=clubPrints[id]
  return printWindow('iceHouse',x+3,y+3,w-6,h-6)
}

function panel(s,id,x,y,z,w,h,light=1){
  s.f.wall(s.b.posters,x,y,z,w,h,print(id),0xffffff,light)
}

// Signs face the approaches from Tribune Street in both directions.
// They stay on the brick shell while the foreground trim fades in.
export function clubSigns(s){
  const {at,box,lit}=s
  for(const side of both){
    const u=23.87*side
    for(const y of [8.47,14.71]){
      box(u,y,-1.64,.26,.31,3.17,iron)
      box(u,y,-1.038,.63,.69,.182,steel)
    }
    box(u,11.642,-2.874,.719,9.783,1.871,coal)
    for(const dir of both){
      const p=(a,b)=>at(u+dir*.38,11.642+b*4.815,-2.874+dir*a*.892)
      s.b.posters.quad(p(-1,-1),p(1,-1),p(1,1),p(-1,1),0xffffff,print('blade'),1.86)
      box(u+.214*dir,11.642,-3.84,.085,9.489,.072,neon,lit)
      box(u,11.642+dir*4.93,-2.874,.812,.14,2.026,bronze)
    }
    s.halo(u,11.49,-3.925,8.2,neon,.32)
    const face=s.flank(side)
    face.box(-side*2,10.953,-.296,12.87,8.203,.513,iron)
    panel(face,'frost',-side*2,10.953,-.584,12.606,7.838,1.14)
    face.glow(-side*2,4,-3.12,11.5,0xffad6f,.76)
    face.glow(side*12.19,3.26,-1.36,10.2,neon,.82)
    s.flank(0).glow(side*6.52,3.74,-2.2,13.3,side<0?0xace4ff:0xffb56c,.87)
    s.glow(side*14.2,2.31,-1.776,10.986,0xff8a45,.98)
  }
}

function saloon(s,side){
  const {box,wall,lit,beam,b,drum}=s
  const u=side*14.2
  box(u,2.744,-1.105,7.214,5.186,.187,coal)
  s.art('backbar',u,2.56,-1.245,6.734,3.825,1.39)
  // Rail and upholstered stools between the shelf and the window.
  box(u,1.625,-1.319,6.746,.118,.106,copper)
  for(let i=-2;i<=2;i++){
    const x=u+i*1.251
    box(x,1.36,-1.427,.635,.471,.125,0x741b31)
    box(x,1.166,-1.496,.74,.177,.104,lipstick)
    wall(x,.883,-1.437,.097,.472,brass)
    for(const h of [1.235,1.586])wall(x,h,-1.502,.616,.029,copper)
  }
  if(b.panes)s.f.wall(b.panes,u,2.54,-1.537,6.702,3.799,undefined,0xffc8be)
  for(const j of [-3,-2,-1,0,1,2,3]){
    const x=u+j*1.133
    box(x,2.512,-1.644,j%3===0?.239:.074,4.196,.186,iron)
    if(j===3)continue
    const y=3.577
    for(const dir of both)beam([x+.567,y+.438*dir,-1.721],[x+.567+.537*dir,y,-1.721],.052,copper,s.body,.027)
  }
  for(const y of [.57,3.568,4.346])box(u,y,-1.654,7.064,.153,.286,iron)
  box(u,.357,-1.341,7.117,.587,.658,0x371d29)
  box(u,4.831,-1.563,7.278,.924,.716,iron)
  for(const y of [.687,4.357,5.295])wall(u,y,-1.948,7.132,.062,neon,lit,1.454)
  if(side<0)panel(s,'stage',u,4.84,-1.957,3.116,.875,1.28)
  else s.art('iceberg',u,4.801,-1.973,2.192,.862,1.35)
  for(const dir of both){
    const x=u+dir*3.577
    box(x,2.793,-1.566,.309,5.44,.66,iron)
    for(const z of [.77,4.56,5.338])drum(x,z,-1.598,.301,.11,bronze,.301,8)
  }
}

function backstage(s,dir){
  const f=s.flank(dir)
  const {box,wall,lit}=f
  // Low, continuous plinth below the original factory casements.
  box(0,2.43,-.145,39.63,4.803,.367,0x4b3332)
  f.stone(0,2.353,-.345,39.527,4.398,0x835650)
  for(const y of [.69,4.711])box(0,y,-.293,39.756,.242,.53,iron)
  for(let i=-3;i<=3;i++){
    const x=(i*5.414+1.076)*dir
    box(x,9.842,-.27,.373,16.264,.287,0x763f33)
    if(i===-3||i===1||i===2)continue
    box(x+dir*2.284,2.49,-.438,3.326,2.273,.164,iron)
    for(let j=-5;j<=5;j++)wall(x+dir*2.284,2.51+j*.179,-.549,3.053,.076,steel)
  }
  const u=dir*12.19
  box(u,1.702,-.422,3.32,3.411,.221,coal)
  for(const side of both){
    const x=u+.76*side
    box(x,1.622,-.552,1.483,3.014,.116,slate)
    box(x,1.25,-.655,1.084,.146,.093,iron)
    wall(x,2.306,-.646,.402,.681,0xffc07b,lit,.38)
    for(let k=-2;k<=2;k++)wall(x+.081*k,2.306,-.681,.027,.681,iron)
  }
  box(u,3.952,-.51,3.245,.939,.338,iron)
  panel(f,'staff',u,3.942,-.721,2.908,.826,1.18)
  box(u,3.405,-1.047,3.538,.167,1.59,iron)
  wall(u,3.326,-1.881,3.386,.092,neon,lit,1.345)
  // Cargo bay, rail and shutter on the alley side.
  const q=-dir*12.628
  box(q,2.274,-.383,4.912,4.531,.28,iron)
  for(let j=0;j<23;j++)wall(q,.27+j*.173,-.563,4.484,.091,steel)
  for(const k of both)box(q+k*2.34,2.326,-.643,.187,4.563,.256,bronze)
  panel(f,'ice',q,2.674,-.604,3.946,1.169)
  // The sign painters' narrow catwalk and floodlights.
  const a=-dir*2
  for(const y of [6.786,15.089])box(a,y,-.399,13.161,.24,.587,iron)
  for(let j=-1;j<=1;j++){
    const x=a+4.761*j
    box(x,14.979,-.938,.063,.102,1.552,iron)
    box(x,14.91,-1.697,1.213,.271,.369,iron)
    wall(x,14.798,-1.896,.981,.064,gold,lit)
  }
}

// The right shutter carries a stencil of the ridge on the roof sign.
// Separate the paint from the ribs to keep the edge crisp at a distance.
function ridge(s,u){
  const {wall,at,body}=s
  const p=(x,y)=>at(u+x,y,-1.285)
  wall(u,2.564,-1.234,6.829,3.891,0x183643)
  const ice=[[-3.3,1.9],[-2.16,2.65],[-1.66,3.181],[-1.286,3],
    [-.245,4.16],[.242,3.92],[1.38,2.787],[1.81,2.998],[2.56,2.281],[3.3,1.9]]
  for(let i=1;i<ice.length;i++){
    const [x,y]=ice[i-1],[X,Y]=ice[i]
    const a=p(x,y),b=p(X,Y),d=p(x*.89,1.845),c=p(X*.89,1.845)
    body.quad(a,b,c,c,i%2?0xc7eded:0x5d9cb8)
    body.quad(a,d,c,c,i%2?0x5296af:0x285a79)
    body.quad(d,c,p(.66*X,.952+.191*(i%3)),p(.66*x,.952+.191*((i-1)%3)),i%2?0x275269:0x36718f)
  }
  for(let j=0;j<22;j++)wall(u,.791+.168*j,-1.304,6.835,.028,0x1a2733)
}

function loadingDock(s){
  const f=s.flank(0)
  const {box,wall,lit}=f
  box(0,2.489,-.142,53.92,5,.424,0x3c363c)
  for(const y of [.612,4.903])box(0,y,-.29,53.988,.239,.553,iron)
  // The brackets on the Marlowe ironwork finish 3.67 m into its frame.
  // Put those brackets at the warehouse wall.
  fireEscape(f.wing(0,0,f.w,7.34),-13.173)
  for(const dir of both){
    const x=dir*6.41
    box(x,2.306,-.437,6.169,4.59,.236,coal)
    for(let j=0;j<19;j++)wall(x,.333+.204*j,-.599,5.774,.095,steel)
    box(x,4.392,-1.019,6.836,.276,1.615,slate)
    wall(x,4.316,-1.853,2.86,.122,dir<0?0xace4ff:0xffb56c,lit,1.34)
    for(const end of both){
      const u=x+end*3.011
      box(u,2.19,-.601,.377,4.321,.173,iron)
      for(let k=0;k<4;k++)wall(u,.26+k*.443,-.714,.34,.186,0xe6a138)
    }
    for(const u of [1.46,22.37])box(dir*u,9.08,-.374,.292,17.941,.384,iron)
    for(const h of [1,4.621,8.57,12.95,17.488]){
      box(dir*22.37,h,-.394,.487,.133,.443,steel)
    }
  }
  panel(f,'ice',-6.41,2.486,-.624,3.98,1.217,1.09)
  for(let j=0;j<5;j++){
    const x=12.5+j*1.57
    box(x,2.862,-.469,1.517,2.386,.247,iron)
    for(let i=0;i<10;i++)wall(x,1.899+.218*i,-.629,1.316,.094,steel)
  }
}

export function openClub(s){
  const {box,wall,lit,beam}=s
  loadingDock(s)
  doorBank(s,0,.138,-1.323,2,4.044,'velvet')
  soffit(s,20.579,5.677,-5.808,-1.096,iron,0xff945f,15)
  // Turn the old delivery canopy into a fan of light over the doors.
  for(let i=-6;i<=6;i++){
    const p=i*.743
    const a=s.at(p*.38,5.525,-1.442),b=s.at(p,5.525,-5.533)
    const c=s.at(p+.067,5.525,-5.533),d=s.at(p*.38+.067,5.525,-1.442)
    s.lit.quad(a,b,c,d,i%2?neon:gold,undefined,1.43)
  }
  box(0,4.662,-1.36,8.554,1.006,.392,coal)
  for(const y of [4.217,5.115])wall(0,y,-1.579,8.488,.036,brass)
  for(let j=-7;j<=7;j++){
    const x=j*.526
    for(const dir of both)beam([x,4.979,-1.572],[x+.25*dir,4.341,-1.572],.043,copper)
  }
  for(const dir of both){
    saloon(s,dir)
    backstage(s,dir)
    for(const x of [4.552,10.05])lantern(s,dir*x,2.646,-1.352,.96,0xffbb77)
    const u=dir*7.48
    box(u,2.442,-1.124,4.667,2.491,.157,bronze)
    if(dir>0)panel(s,'afters',u,2.44,-1.255,4.45,2.27,1.16)
    else s.art('admission',u,2.44,-1.254,4.45,2.27,1.16)
    box(u,1.096,-1.245,4.76,.149,.568,coal)
    for(const j of [-1,1]){
      const x=dir*10.42+j*.164
      box(x,3.1,-5.872,.053,5.613,.115,copper)
    }
    for(const y of [.431,5.391])box(dir*10.42,y,-5.6,.599,.495,.57,bronze)
    wall(dir*4.424,2.684,-1.206,.106,5.136,neon,lit,1.43)
    // The surviving loading doors of the old warehouse.
    const x=dir*22.08
    for(const side of both){
      box(x+side*3.582,2.61,-1.147,.277,5.012,.39,slate)
      for(const h of [.56,1.459,4.031])wall(x+side*3.582,h,-1.371,.24,.29,bronze)
    }
    if(dir<0)panel(s,'ice',x,2.731,-1.241,4.352,1.287,.92)
    else ridge(s,x)
  }
}

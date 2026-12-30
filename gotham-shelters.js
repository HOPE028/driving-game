import {shopPrint} from './gotham-posters.js'
import {shadeEdge} from './gotham-finish.js'

const steel=0x667783,frame=0x203144,blue=0x214985,rail=0xa8b9b8,black=0x11161b,white=0xffffff
const sides=[-1,1]

// The local +u axis points back at approaching traffic. Drivers see
// the programme poster first and the stop name through the windbreak.
function flag(b,s,f,cross,u,separate){
  const v=-.72
  const mat=b.hardware
  f.box(u,.128,v,.217,.261,.217,steel,mat)
  f.box(u,.279,v,.151,.044,.151,black,mat)
  f.box(u,1.03,v,.076,2.06,.076,steel,mat)
  separate()
  f.box(u,2.69,v,.09,1.298,.493,blue,mat)
  f.box(u,3.36,v,.125,.065,.506,rail,mat)
  if(!b.stopArt)return
  const {bus,numbers,name,card}=b.stopArt
  for(const dir of sides){
    const d=-dir*u-.051
    const g=cross(dir),x=dir*v
    g.wall(b.boards,x,3.084,d,.454,.454,bus,white,1.31)
    g.wall(b.boards,x,2.668,d,.46,.357,name,white,1.27)
    for(let i=0;i<3;i++){
      g.wall(b.boards,x+(i-1)*.152,2.277,d,.152,.325,numbers[s.route[i]],white,1.76)
    }
    const panel=d-.026
    g.box(x,1.38,panel+.042,.344,.541,.073,frame,mat)
    g.wall(b.boards,x,1.38,panel,.305,.488,card,white,.89)
    for(const h of [1.724,1.056])g.box(x,h,d+.043,.122,.034,.085,rail,mat)
  }
}

function seat(b,f,u,width,separate){
  const mat=b.hardware
  for(const a of [-.36,.36])f.box(u+a*width,.241,.36,.112,.482,.42,frame,mat)
  f.box(u,.437,.36,width,.067,.458,steel,mat)
  for(let j=0;j<=3;j++){
    const x=u+width*(j/3-.5)
    f.box(x,.688,.648,.045,.454,.042,frame,mat)
    f.box(x,.61,.168,.04,.248,.045,frame,mat)
    f.box(x,.748,.394,.045,.043,.506,steel,mat)
  }
  for(let i=0;i<6;i++){
    separate()
    f.box(u,.485,.134+i*.088,width+.025,.047,.078,i%2?0xbd845c:0x9d623c,mat)
  }
  for(let i=0;i<3;i++){
    separate()
    f.box(u,.65+i*.098,.59+i*.021,width,.081,.055,0x996345,mat)
  }
}

function glass(b,g,u,v,w){
  for(const y of [1.182,1.226])g.wall(b.hardware,u,y,v,w,.022,undefined,rail)
  if(!b.panes)return
  // The shop material is front-sided. Both sides of the same glass
  // reflect the street, without two overlapping transparent passes.
  const l=u-w*.5,r=u+w*.5
  const a=g.at(l,.178,v),d=g.at(r,.178,v),e=g.at(r,2.466,v),h=g.at(l,2.466,v)
  b.panes.quad(a,d,e,h,white)
  b.panes.quad(d,a,h,e,white)
}

// Register each breakable with the same block as the nearby lamps.
// The roof, corner posts and display frame remain on the building layer.
export function stopFurniture(b,s,items){
  const {x,z,rx,rz}=s,f=b.frame(x,z,rx,rz)
  const L=s.long?3.08:2.31,u=s.local?-1.79:-L-.769
  const cross=k=>b.frame(x,z,k*rz,-k*rx)
  const yaw=Math.atan2(-rz,rx)
  function part(kind,a,v,w,d,h,batches,draw){
    const [X,,Z]=f.at(a,0,v)
    const obj=b.solids.fixture(kind,X,Z,w,d,h,batches.filter(Boolean),draw,yaw)
    obj.streetId='stop/'+s.seed+'/'+kind+'/'+a+'/'+v
    obj.baseY=0
    obj.pending=obj.bolted=true
    items.push(obj)
  }
  part('sign',u,-.72,.172,.174,3.34,[b.hardware,b.boards],
    (_,obj,separate)=>flag(b,s,f,cross,u,separate))
  const w=s.long?3.278:2.137,a=s.local?.02:-.403
  part('bench',a,.35,w,.535,.87,[b.hardware],(_,obj,separate)=>seat(b,f,a,w,separate))
  if(s.local)return
  const n=s.long?4:3,width=2*L/n
  for(let j=0;j<n;j++){
    const at=(j+.5)*width-L
    part('pane',at,.772,width-.092,.048,2.466,[b.hardware,b.panes],
      ()=>glass(b,f,at,.772,width-.092))
  }
  part('pane',-L,.025,.048,1.425,2.466,[b.hardware,b.panes],
    ()=>glass(b,cross(-1),-.025,-L,1.425))
}

function enclosure(b,s,f,cross,L,detail){
  const n=s.long?4:3,width=2*L/n
  const mat=detail?b.hardware:b.props
  const box=(...args)=>f.box(...args,mat)
  const arm=L-.066
  if(!detail){
    box(0,2.643,0,2*L+.23,.214,2.03,frame)
    box(0,2.815,0,2*L+.09,.13,1.862,steel)
    for(let j=0;j<=n;j++)box(j*width-L,1.27,.772,.109,2.55,.112,frame)
    box(arm,1.292,.005,.124,2.46,1.368,frame)
    box(arm,.093,.005,.166,.185,1.37,black)
    box(-L,1.27,-.725,.11,2.55,.109,frame)
    return
  }
  for(const k of sides){
    box(0,2.763,k*.997,2*L+.241,.083,.086,rail)
    box(0,2.538,k*.89,2*L+.146,.069,.113,blue)
    box(0,2.584,k*1.017,2*L+.217,.03,.024,rail)
    box(0,2.476,k*.564,2*L-.22,.086,.138,black)
    f.box(0,2.42,k*.564,2*L-.25,.03,.103,0xffefd0,b.lights)
  }
  box(0,2.521,0,2*L-.18,.06,1.48,0xc8cabf)
  for(let j=0;j<=n;j++){
    const u=j*width-L
    box(u,2.461,-.06,.103,.095,1.76,steel)
    box(u,.096,.772,.189,.19,.17,steel)
    box(u,2.294,.772,.142,.397,.14,steel)
    if(j<n)for(const y of [.156,2.431])box(u+width/2,y,.772,width-.092,.032,.055,steel)
  }
  for(const y of [.156,2.431])box(-L,y,.025,.055,.032,1.425,steel)
  // The shaded end carries a lit advertisement, the inside the route map.
  const outward=cross(1)
  for(const k of sides){
    box(arm,1.34,k*.679,.174,2.44,.071,steel)
    box(arm,1.34+k*1.072,0,.169,.093,1.363,steel)
  }
  const print=shopPrint((s.seed>>>10)%4,s.seed%2?'film':'album')
  outward.wall(b.posters,0,1.343,-arm-.07,1.19,1.997,print,white,1.65)
  if(!b.stopArt)return
  const inward=cross(-1)
  const v=arm-.073
  const p=(u,y)=>inward.at(u,y,v)
  b.boards.quad(p(.493,.33),p(.493,2.316),p(-.493,2.316),p(-.493,.33),white,b.stopArt.map,1.31)
  // Reflective name rail and an amber line indicator are readable from
  // the opposite curb. Smaller side-facing flags work along the avenue.
  const w=Math.min(2*L-1.11,Math.max(1.46,s.cross.length*.173))
  box(0,2.481,-.931,w+.932,.43,.22,frame)
  b.stopName(f,.345,2.48,-1.051,w,.344,s.cross,1.39)
  for(let i=0;i<3;i++){
    f.wall(b.boards,-w/2-.265+i*.202,2.48,-1.052,.202,.344,b.stopArt.numbers[s.route[i]],white,1.81)
  }
}

// Split geometry by the same distance bands as buildings. Keep the
// support posts and all collision volumes independent of the preset.
export function shelter(b,s,detail){
  const {x,z,rx,rz}=s,f=b.frame(x,z,rx,rz)
  const L=s.long?3.08:2.31,u=s.local?-1.79:-L-.769
  const cross=k=>b.frame(x,z,k*rz,-k*rx)
  if(!s.local)enclosure(b,s,f,cross,L,detail)
  if(!detail){
    function solid(a,v,w,d,h){
      const [X,,Z]=f.at(a,0,v)
      b.solid(X,Z,w,d,h,Math.atan2(-rz,rx))
    }
    if(s.local)return
    const n=s.long?4:3
    for(let j=0;j<=n;j++)solid(j*2*L/n-L,.772,.109,.112,2.66)
    solid(L-.064,.032,.178,1.458,2.66)
    solid(-L,-.725,.11,.109,2.55)
    b.spill(f.at(0,2.47,-.364),5.36,0xffe7bd,.92)
    b.spill(f.at(L+.37,1.4,-.28),3.75,s.seed%2?0xffb590:0x8fe5ff,.74)
    return
  }
  // Short ridged panels lead from the flag to the door position.
  // They stop behind the kerb and do not paint over the running lane.
  for(let i=0;i<4;i++){
    const du=u+.769-i*.413
    f.strip(b.hardware,du,-1.118,.397,.338,.009,0xc99b4c)
    if(b.ultra)for(let j=0;j<6;j++){
      f.box(du-.155+.062*j,.015,-1.118,.028,.012,.296,0xe6bf76,b.hardware)
    }
  }
  if(!s.local){
    shadeEdge(b,f,0,.846,L*2+.434,2.05,.018,.58)
    for(const dx of [-L,L])shadeEdge(b,f,dx,.725,.718,1.866,.02,.8)
  }
  shadeEdge(b,f,u,-.566,.51,.459,.016,.81)
}

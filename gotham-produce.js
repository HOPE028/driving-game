import {both,bronze,brass,gold,iron,tau} from './gotham-masonry.js'
import {printWindow} from './gotham-posters.js'
import {doorBank} from './gotham-portals.js'

const paint=0x215246,oak=0xb58048,wood=0x784328,lamp=0xffdf94
// Keep the order in sync with the six slates in greenGrocer.
const fruit=[
  [0xc53026,0xc64524,0xe2642f],[0xffd236,0xe8b729,0xecad28],
  [0x508537,0x85a536,0x498947],[0xe34924,0xc83416,0xc64b27],
  [0xf4ae56,0xe88548,0xf29b53],[0x875170,0x7e405b,0x452a50]
]

function board(s,x,y,z,w,h,id,lo,span){
  s.box(x,y,z,w+.116,h+.119,.106,wood)
  s.f.wall(s.b.posters,x,y,z-.076,w,h,printWindow('greenGrocer',lo,id*41+8,span,35),0xffffff,1.27)
}

function basket(s,x,z,id,bay){
  const {at,box,body}=s
  // Sloping boards and produce run towards the street. Keep the back
  // edges high enough for the third row to show from the driver's seat.
  const lift=v=>1.227+.341*(v-z)
  const p=(u,v)=>at(x+u,lift(z+v),z+v)
  body.quad(p(-.617,-.882),p(.617,-.882),p(.617,.882),p(-.617,.882),0x352828)
  for(const i of both){
    const v=z+.879*i,y=lift(v)
    box(x,y-.071,v,1.238,.323,.071,oak)
    const a=x+.615*i
    body.quad(at(a,lift(z-.88)-.181,z-.88),at(a,lift(z+.88)-.181,z+.88),
      at(a,lift(z+.88)+.106,z+.88),at(a,lift(z-.88)+.106,z-.88),wood)
  }
  for(let j=0;j<5;j++)for(let i=0;i<4;i++){
    const n=bay*31+i*5+j*11+id*27
    const x0=x+(i-1.5)*.288+.021*Math.sin(n)
    const v=z+(j-2)*.344+.024*Math.cos(n)
    const y=lift(v),r=.147+.012*Math.sin(n*5.9),h=r*(id===2?2.22:id===1?1.23:1.46)
    const hue=fruit[id][n%3]
    const point=(k,R,Y)=>{
      const a=n+.8+k*tau/5
      return at(x0+R*Math.cos(a),y+Y,v+R*Math.sin(a))
    }
    const top=at(x0,y+h,v)
    for(let k=0;k<5;k++){
      const a=point(k,r,h*.62),t=point(k+1,r,h*.62)
      if(id===2){
        body.quad(point(k,.019,0),point(k+1,.019,0),point(k+1,r,h*.82),point(k,r,h),hue,undefined,k%2?.8:1.37)
      }else{
        body.quad(point(k,r*.8,0),point(k+1,r*.8,0),t,a,hue,undefined,.69+.174*Math.cos(n+k*tau/5))
        body.quad(a,t,top,top,hue,undefined,1.14+.206*Math.cos(n+k*tau/5))
      }
    }
    if(id===3||id===0&&n%4===0)body.quad(top,point(0,.033,h+.054),point(1,.089,h+.031),point(1,.051,h),0x628c37)
  }
}

export function counter(s,x,id){
  const {box,wall,drum,lit,beam}=s
  box(x,.489,-3.43,5.52,.844,2.104,wood)
  for(let j=0;j<5;j++)box(x,.177+j*.15,-4.489,5.493,.126,.083,j%2?0x845432:0xa36c3e)
  for(let j=-2;j<=2;j++)box(x+1.321*j,.516,-4.541,.108,.885,.086,oak)
  box(x,.895,-4.383,5.559,.125,.443,oak)
  for(const dir of both){
    const u=x+dir*2.735
    const {at}=s
    s.body.quad(at(u,.872,-4.461),at(u,.872,-2.366),at(u,1.639,-2.366),at(u,1.018,-4.461),wood)
    box(u,1.209,-2.427,.102,.879,.091,oak)
  }
  box(x,1.186,-2.482,5.459,.748,.104,wood)
  for(let j=0;j<4;j++){
    const u=x+1.313*(j-1.5)
    basket(s,u,-3.43,id,j)
    for(const dir of both)wall(u+.484*dir,.714,-4.547,.063,.044,bronze)
  }
  for(const dir of both){
    const a=x+dir*1.549
    box(a,3.717,-5.301,.034,.994,.034,iron)
    box(a,3.683,-3.159,.071,.94,.074,iron)
    drum(a,3.174,-3.159,.312,.237,paint,.096,12)
    drum(a,3.123,-3.159,.311,.057,brass,.312,12)
    box(a,3.057,-3.159,.246,.148,.23,lamp,lit)
    box(a,.486,-4.587,1.424,.535,.102,paint)
    for(const x0 of [-.6,.6])wall(a+x0,.476,-4.661,.059,.253,brass)
  }
  board(s,x,3.215,-5.302,4.542,.654,id,7,254)
  board(s,x,.515,-4.645,1.155,.383,id,268,108)
  board(s,x+1.549,.504,-4.678,1.133,.363,id,382,121)
  // A small price card above the crates.
  const u=x-1.549
  beam([u,1.067,-4.17],[u,1.773,-4.17],.061,wood)
  board(s,u,1.633,-4.22,.862,.263,id,382,121)
}

export function marketWindow(s,x,index){
  const {box,lit,wall}=s
  if(index===0){
    doorBank(s,0,.128,-.331,2,3.529,'marketHall')
    box(0,3.221,-5.337,5.853,.761,.163,paint)
    s.f.wall(s.b.posters,0,3.221,-5.448,4.611,.55,
      printWindow('produce',39,151,434,54),0xffffff,1.281)
    for(const u of both){
      box(u*2.422,3.739,-5.322,.063,.992,.055,bronze)
      wall(u*2.465,3.239,-5.451,.16,.146,lamp,lit)
      box(3.646*u,2.119,-.291,.287,4.092,.509,paint)
      wall(3.646*u,2.119,-.581,.041,3.726,gold,lit)
    }
    return
  }
  const warm=index%3===0
  box(x,2.313,-.157,7.795,4.442,.263,iron)
  s.art('pantry',x,2.052,-.342,7.446,3.749,warm?1.28:.96)
  if(s.b.panes)s.f.wall(s.b.panes,x,2.026,-.371,7.371,3.747,undefined,0xcbcbb5)
  for(let j=-2;j<=2;j++){
    const u=x+j*1.504
    box(u,1.169,-.488,.126,2.219,.126,paint)
    box(u,3.482,-.453,.109,.867,.107,paint)
    if(j%2===0)wall(u,3.698,-.558,.086,.21,lamp,lit)
  }
  for(const y of [.37,2.325,3.041,3.928])box(x,y,-.485,7.792,.093,.222,paint)
  box(x,2.689,-.398,7.559,.719,.206,wood)
  for(let j=-5;j<=5;j++){
    const u=x+(.634*j)
    box(u,2.711,-.576,.588,.54,.231,j%3===0?0xbe713a:0x8a4e2a)
    wall(u,2.681,-.705,.217,.176,j%3===0?0xe0c490:0xecb451)
    wall(u,2.874,-.705,.312,.066,0x281d1b)
  }
}

export function valance(s,x,ink){
  const {body,at}=s
  for(let k=0;k<2;k++){
    const u=x+.39+k*.78
    const top=i=>at(u+.39*Math.cos(i*Math.PI/8),3.882,-5.739)
    const hem=i=>at(u+.39*Math.cos(i*Math.PI/8),3.861-.202*Math.sin(i*Math.PI/8),-5.739)
    const trim=i=>at(u+.39*Math.cos(i*Math.PI/8),3.92-.202*Math.sin(i*Math.PI/8),-5.752)
    for(let i=0;i<8;i++){
      body.quad(top(i),hem(i),hem(i+1),top(i+1),ink)
      body.quad(hem(i),trim(i),trim(i+1),hem(i+1),gold)
    }
  }
}

// The central ventilator sits above the roof. Set the roof ties back
// from the sign and keep the braces clear of the lettering below.
export function marketTruss(s){
  const {box,wall,lit,beam}=s
  box(0,20.279,-1.161,10.662,3.432,.384,iron)
  for(let i=-5;i<=5;i++)wall(0,20.262+.275*i,-1.411,10.21,.133,paint)
  for(const x of [-5.137,-2.623,0,2.623,5.137])box(x,20.248,-1.416,.146,3.134,.181,bronze)
  for(const h of [18.592,21.983])box(0,h,-1.374,11.238,.24,.533,paint)
  for(const sign of both){
    for(let i=0;i<5;i++){
      const u=i*4.28+7
      beam([u*sign,19.56-i*1.667,-1.322],[(u+4.28)*sign,11.54,-1.322],.142,oak)
    }
    for(let j=0;j<12;j++){
      const u=6.577+j*1.926
      box(u*sign,19.982-j*.755,-1.343,.141,.139,.124,lamp,lit)
    }
  }
  for(const h of [11.093,17.721])box(0,h,-1.618,12.91,.142,.574,oak)
  for(let i=-2;i<=2;i++){
    box(i*2.41,17.69,-1.996,.117,.162,1.582,iron)
    box(i*2.41,17.58,-2.727,.94,.277,.373,paint)
    wall(i*2.41,17.463,-2.953,.742,.066,lamp,lit)
  }
}

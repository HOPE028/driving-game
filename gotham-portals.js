import {printWindow} from './gotham-posters.js'
import {marques,hallSigns} from './gotham-lobby-art.js'
import {both,bronze,brass,iron,slate,ice,gold} from './gotham-masonry.js'

export function plaque(s,id,u,y,z,w,h){
  const [x,t,W,H]=marques[id]
  const quotes=id==='quoteA'||id==='quoteB'
  s.box(u,y,z+.052,w+.19,h+.19,.17,quotes?iron:bronze)
  const uv=printWindow('directory',x+3,t+3,W-6,H-6)
  s.f.wall(s.b.posters,u,y,z-.062,w,h,uv,0xffffff,quotes?1.32:1)
}

export function hallSign(s,name,u,y,z,w,h){
  const i=hallSigns.indexOf(name)
  if(i<0)throw Error('Unknown entrance sign '+name)
  const rect=printWindow('wayfinding',i%2*256+3,(i>>1)*64+3,250,58)
  s.box(u,y,z+.065,w+.136,h+.133,.18,bronze)
  s.f.wall(s.b.posters,u,y,z-.063,w,h,rect,0xffffff,1.27)
}

// Put continuous hall artwork behind the bronze framework. Street
// glass uses the same reflection as shops facing the opposite pavement.
export function doorBank(s,x,y,z,n,pitch,id='vestibule',left=6,span=500){
  const {box,wall,b,lit}=s
  const cool=id==='atrium',trim=cool?slate:bronze,rim=cool?ice:brass
  const w=pitch*n
  box(x,y+1.96,z+.09,w+.17,3.92,.36,iron)
  s.f.wall(b.posters,x,y+1.92,z-.126,w-.16,3.63,printWindow(id,left,5,span,246),
    0xffffff,cool?.9:id==='foyer'?.82:1.11)
  if(b.panes)s.f.wall(b.panes,x,y+1.91,z-.161,w-.14,3.62,undefined,cool?0x92bdd9:0x95989f)
  for(const [h,H] of [[.188,.243],[2.94,.117],[3.78,.146]]){
    box(x,y+h,z-.21,w+.13,H,.15,trim)
    wall(x,y+h+H*.28,z-.3,w+.12,.024,rim)
  }
  box(x,y+3.922,z-.129,w+.31,.136,.65,trim)
  wall(x,y+3.89,z-.474,w,.044,cool?ice:gold,lit,.73)
  for(let i=0;i<=2*n;i++){
    const u=x+(i-n)*pitch/2
    if(i%2===0){
      box(u,y+1.94,z-.206,.159,3.83,.223,trim)
      wall(u,y+2.02,z-.336,.044,3.27,rim)
      continue
    }
    box(u,y+1.511,z-.198,.075,2.84,.125,trim)
    for(const dir of both){
      const p=u+.19*dir
      box(p,y+1.36,z-.421,.043,.973,.062,rim)
      for(const h of [.912,1.81])box(p,y+h,z-.28,.054,.059,.259,trim)
      wall(u+dir*pitch*.25,y+1.113,z-.195,pitch*.5-.19,.049,0xd5e4ef,lit,.52)
    }
  }
}

// Recessed lamps catch the upper edge of the valance. The light pools
// on the pavement come from the corresponding long-lived shell.
export function soffit(s,width,y,front,back,ink,light,count){
  const d=back-front,mid=front+d*.5
  s.box(0,y,mid,width,.097,d,ink)
  s.box(0,y-.042,front,width+.09,.23,.098,ink)
  s.wall(0,y-.076,front-.067,width,.056,light,s.lit,.82)
  for(let i=0;i<count;i++){
    const x=((i+.5)/count-.5)*width
    for(const z of [front+d*.14,back-d*.14]){
      s.box(x,y-.091,z,.42,.116,.42,iron)
      s.ground(x,z,.326,.326,light,y-.159,s.lit)
    }
  }
}

export function lantern(s,x,y,z,w=1,color=gold){
  const {box,wall,lit}=s
  box(x,y,z+.24,w*.47,w*1.63,w*.25,iron)
  box(x,y,z,w*.43,w*1.13,w*.26,color,lit)
  for(const sign of both){
    box(x,y+sign*.615*w,z,w*.54,w*.11,w*.34,bronze)
    box(x+sign*.193*w,y,z-w*.13,w*.051,1.19*w,.061,bronze)
  }
  wall(x,y,z-w*.149,w*.045,w*1.14,bronze)
  s.wash(x,y,z-w*.254,w*2.7,color,.41)
}

// Border a flat runner with narrow metal strips on the threshold.
export function runner(s,u,start,end,w,hue,edging=brass,y=.058){
  const length=start-end,z=(start+end)*.5
  s.ground(u,z,w,length,hue,y,s.body)
  for(const dir of both){
    s.ground(u+dir*(w*.5-.148),z,.075,length,edging,y+.022,s.body)
    s.ground(u+dir*(w*.5-.281),z,.032,length,edging,y+.022,s.body)
  }
}

export function balustrade(s,x,v,rise,run,tint=bronze){
  const {box,at,body}=s
  const n=Math.max(2,Math.ceil(run/1.39))
  for(let i=0;i<=n;i++){
    const z=v-run*i/n,h=rise*(1-i/n)
    box(x,h+.394,z,.091,1.29,.094,tint)
    box(x,h+.938,z,.154,.13,.154,brass)
  }
  for(const [h,r] of [[1.01,.112],[.56,.056]]){
    const a=h+rise
    for(const dir of both){
      const X=x+dir*r*.5
      body.quad(at(X,a,v),at(X,h,v-run),at(X,h+r,v-run),at(X,a+r,v),tint)
    }
    body.quad(at(x-r/2,h+r,v-run),at(x+r/2,h+r,v-run),
      at(x+r/2,a+r,v),at(x-r/2,a+r,v),brass)
  }
}

// Cut the carpet into the stair, sharing every tread and riser edge.
// Two overlapping sheets would leave hairlines at oblique view angles.
export function carpetStair(s,v,width,count,rise,run,w,hue,end,base=.058){
  const side=(width-w)*.5,r=w*.5
  for(const dir of both)s.stairs(dir*(r+side*.5),v,side,count,rise,run)
  const cuts=[-r,.107-r,.19-r,.266-r,.304-r,r-.304,r-.266,r-.19,r-.107,r]
  const strip=(z,h,Z,H,front)=>{
    for(let i=1;i<cuts.length;i++){
      const l=cuts[i-1],r=cuts[i]
      // Baked fabric colour keeps the polished stone highlight off the pile.
      s.lit.quad(s.at(l,h,z),s.at(r,h,z),s.at(r,H,Z),s.at(l,H,Z),
        i%2?hue:brass,undefined,front?.74:1.05)
    }
  }
  for(let j=0;j<count;j++){
    const y=(count-j)*rise+.021,z=v-run*j,next=z-run
    strip(z,y,next,y,false)
    strip(next,y,next,j===count-1?base:y-rise,true)
  }
  strip(v-count*run,base,end,base,false)
}

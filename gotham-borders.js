import {hash} from './gotham-design.js'
import {insideCourt,onWalk} from './gotham-courts.js'
import {shadeEdge} from './gotham-finish.js'

const iron=0x2d393e,basalt=0x5b5d59,cut=0xb4a796,brass=0xc79e5e,ivory=0xf8ddaa
const sides=[-1,1]
const palettes=[
  [0xffe7de,0xea9189,0xc75b64],
  [0xd7cbf4,0xa999db,0xeab1c9],
  [0xe4842c,0xffc161,0xffeca3],
  [0xd1dab9,0xe4e5c6,0xffeee0]
]

// Coordinates in the survey plane, relative to the centre of the plot.
// Test both edges of each bank so a taper never pinches the footpath.
export function beds(site){
  const out=[]
  for(const {x,z,rx,rz,len} of site.fronts??[]){
    const n=Math.ceil(len/.49),step=len/n
    const at=(u,v)=>[x+rx*u+rz*v,z+rz*u-rx*v]
    function clear(u){
      for(const v of [.19,.96,1.69]){
        const [X,Z]=at(u,v)
        if(!insideCourt(site,X,Z)||onWalk(site,X,Z,.69))return false
        if(inBed(out,X,Z,.48))return false
      }
      return true
    }
    let start
    for(let i=1;i<=n;i++){
      if(i<n&&clear(i*step)){
        start??=i
        continue
      }
      if(start==null)continue
      const l=start*step,r=(i-1)*step,w=r-l
      start=undefined
      if(w<3.02)continue
      const [X,Z]=at((l+r)*.5,0)
      const gate=sides.find(s=>onWalk(site,...at((s<0?l:r)+s*.52,.71),2.1))??0
      out.push({x:X,z:Z,rx,rz,w,gate})
    }
  }
  return out
}

export function inBed(rows,x,z,pad){
  return rows?.some(b=>{
    const dx=x-b.x,dz=z-b.z,v=dx*b.rz-dz*b.rx
    return v>-pad&&v<1.69+pad&&Math.abs(dx*b.rx+dz*b.rz)<b.w/2+pad
  })
}

// Stone piers are set back from the mouth of the path. A bronze leaf
// medallion and a warm glazed lantern identify the illuminated entrance.
function pier(b,bed,f,near){
  const u=bed.gate*(bed.w/2-.51),v=.65
  if(!near){
    f.box(u,.67,v,.66,1.31,.66,basalt)
    f.box(u,1.28,v,.79,.15,.8,cut)
    f.box(u,1.62,v,.42,.56,.423,ivory,b.lights)
    f.box(u,1.93,v,.567,.089,.564,iron)
    b.spill(f.at(u,1.58,v),10.8,ivory,1.12)
    for(const s of sides)b.halo(f.at(u,1.62,v+s*.242),2.23,ivory,.46)
    const [x,,z]=f.at(u,0,v)
    b.solid(x,z,.8,.8,2.14,Math.atan2(-bed.rz,bed.rx))
    return
  }
  const box=(x,h,z,w,d,t,c)=>f.box(u+x,h,v+z,w,d,t,c,b.relief)
  box(0,.15,0,.84,.28,.84,basalt)
  box(0,.31,0,.77,.078,.77,cut)
  box(0,1.15,0,.716,.094,.716,brass)
  box(0,1.388,0,.531,.076,.528,iron)
  for(const s of sides)for(const t of sides){
    box(.22*t,1.652,.22*s,.036,.501,.036,iron)
    const point=f.at(u,2.166,v)
    b.relief.quad(f.at(u+s*.279,1.972,v+t*.279),f.at(u-t*.279,1.972,v+s*.279),point,point,iron)
  }
  box(0,2.178,0,.064,.126,.064,brass)
  box(0,1.844,0,.468,.027,.468,iron)
  box(0,1.43,0,.473,.043,.473,brass)
  for(const s of sides){
    box(0,.766,.34*s,.52,.595,.031,iron)
    for(const t of sides){
      box(t*.238,.76,.362*s,.013,.551,.011,brass)
      box(0,.76+t*.275,.362*s,.487,.014,.011,brass)
      box(t*.08,1.63,.216*s,.013,.438,.012,iron)
    }
    const p=(x,h)=>f.at(u+x,.789+h,v+.361*s)
    for(const t of sides){
      b.relief.quad(p(0,-.131),p(.169*t,-.027),p(.143*t,.102),p(.055*t,.037),brass)
      b.relief.quad(p(0,-.131),p(.072*t,.061),p(0,.221),p(0,.06),brass)
    }
    box(0,.652,.362*s,.024,.236,.012,brass)
  }
}

// Long beds use the same soil and stone in the distance. A loose ribbon
// of leaves hides the planting seam between shorter drifts of flowers.
function drift(b,f,at,length,k,near,colors){
  const n=Math.ceil(length/(near?.144:.72))
  if(!near){
    const point=(i,s)=>{
      const h=.35+.081*Math.sin(i*.78+k)+.034*Math.sin(i*2.15)
      return f.at(at+(i/n-.5)*length,s?h*.58:h,.95+s*(.465+.082*Math.cos(k+i)))
    }
    const step=Math.max(1,Math.ceil(n/14))
    for(let i=0;i<n;i+=step){
      const j=Math.min(i+step,n)
      for(const s of sides)b.props.quad(point(i,s),point(j,s),point(j,0),point(i,0),i%3?0x476132:0x465a36)
    }
    return
  }
  const mat=b.relief
  for(let i=0;i<n;i++){
    const seed=hash(k,i),w=(i+.5)/n
    const x=at+(w-.5)*length,z=.88+Math.sin(w*length*1.817+k)*.279
    const h=.488+Math.sin(w*length*1.45)*.095+(seed%19)*.008
    const p=(u,y,v)=>f.at(x+u,y,z+v)
    const tint=colors[seed%3]
    for(const s of sides){
      const a=.14*s,c=.206*s,leaf=seed%3?0x608349:0x789346
      mat.quad(p(-.024,.21,0),p(.035,.24,-.04),p(a,h-.075,c),p(a*.79,h-.116,c*.64),leaf)
      mat.quad(p(-.047,.23,0),p(a*.58,.398,-c),p(a*1.61,.371,-c*1.78),p(.025,.194,-c*.61),0x426431)
    }
    if((seed&7)===1)continue
    mat.quad(p(-.013,.262,.004),p(.013,.262,-.004),p(.047,h,0),p(.026,h,0),0x658444)
    const r=.064+((seed>>>4)%7)*.008
    mat.quad(p(-r,h+.02,0),p(.032,h-.055,r),p(.032+r,h+.025,0),p(.032,h+.062,-r),tint)
    mat.quad(p(-r,h+.041,-r*.53),p(.024,h-.041,-r),p(.03+r,h+.042,r*.53),p(.028,h+.072,r),tint)
    if((seed&3)===0)mat.quad(p(-.031,h+.04,-.04),p(.078,h+.03,-.031),p(.068,h+.07,.04),p(-.015,h+.068,.034),ivory)
  }
}

export function verge(b,site,bed,near){
  const {x,z,rx,rz,w,gate}=bed
  const f=b.frame(site.x+x,site.z+z,rx,rz)
  const runs=Math.ceil((w-Math.abs(gate))/9)
  const step=(w-Math.abs(gate))/runs
  for(let i=0;i<runs;i++){
    const k=hash(site.seed,i+418)
    const span=step-.18,at=-.5*gate+step*(i+.5-.5*runs)
    if(!near){
      // A planted swale is low enough to cross. Only the gate columns
      // and existing tree trunks can stop a car.
      f.strip(b.props,at,.96,span,1.38,.041,0x483c32)
      f.box(at,.093,.354,span,.155,.168,cut)
      shadeEdge(b,f,at,.25,span+.24,.52,.039,.65)
    }else{
      const n=Math.ceil(span/1.21)
      for(let j=0;j<n;j++){
        const u=at+span*((j+.5)/n-.5)
        f.box(u,.175,.354,span/n-.021,.083,.204,j%4?cut:0xa69784,b.relief)
      }
    }
    drift(b,f,at,span-.29,k,near,palettes[(site.zone>>>4)%palettes.length])
  }
  if(gate)pier(b,bed,f,near)
}

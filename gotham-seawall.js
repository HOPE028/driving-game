import {castPanels} from './gotham-viaduct.js'
import {courtSlabs} from './gotham-stone.js'
import {shadeEdge} from './gotham-finish.js'

const oil=0x1b2832,iron=0x404e59,salt=0x919396,copper=0xa8774a,wood=0x8f684b
const orange=0xe86030,yellow=0xe9b84e,cream=0xeae6c8
const sides=[-1,1]

// At most one short railing per bay on a working quay. The rest of
// the edge has a low flush coping so a car can still enter the water.
// Keep the lamp, life ring and steps within that same solid footprint.
export function railBounds({width,seed,works}){
  const length=Math.min(width*.59,works?8.4:17.9)
  const centre=width*((seed&32)?.19:-.19)
  return {length,centre}
}

function lifeRing(b,f,x,y,z){
  const n=24,r=.342
  const p=(i,d,k)=>f.at(x+Math.cos(i*Math.PI*2/n)*d,y+Math.sin(i*Math.PI*2/n)*d,z+k)
  for(let i=0;i<n;i++){
    const c=i%6<1?cream:orange
    const row=(a,d,h,k,light)=>b.relief.quad(p(i,a,h),p(i+1,a,h),p(i+1,d,k),p(i,d,k),c,undefined,light)
    row(.222,.24,.013,-.049,.81)
    row(.24,r,-.049,-.049,1.17)
    row(r,.36,-.049,.014,.91)
    row(.36,r,.014,.061,.69)
    row(r,.222,.061,.053,.81)
  }
  for(const s of sides)f.box(x+s*.205,y-.222,z+.032,.056,.139,.209,oil,b.relief)
}

function light(b,f,u,works,detail){
  const h=works?4.37:3.44,z=-.551
  const col=works?0xffc086:0xffddaf
  if(!detail){
    f.box(u,h/2,z,.126,h,.125,oil,b.hardware)
    f.box(u,.56,z,.276,1,.275,iron,b.hardware)
    if(works){
      f.box(u,h,z-.581,.097,.111,1.348,iron,b.hardware)
      f.box(u,h-.087,z-1.143,.494,.177,.77,oil,b.metal)
      f.box(u,h-.184,z-1.143,.41,.062,.666,col,b.lights)
    }else{
      f.box(u,h,z,.312,.513,.308,col,b.lights)
      f.box(u,h+.29,z,.47,.116,.47,oil,b.hardware)
      f.box(u,h-.307,z,.409,.122,.41,oil,b.hardware)
    }
    const p=f.at(u,h-(works?.24:0),z-(works?1.17:0))
    b.halo(p,works?4.17:3.02,col,works?.74:.51,works)
    b.spill(p,works?15.9:13.5,col,works?.94:.69)
    return
  }
  for(const [y,w,d] of [[.194,.347,.144],[.41,.304,.12],[.98,.306,.075],[1.122,.192,.148],[h-.51,.204,.17]]){
    f.box(u,y,z,w,d,w,y===.98?copper:iron,b.relief)
  }
  if(works){
    for(const s of sides){
      const v=(y,d)=>f.at(u+s*.049,h+y,z+d)
      b.relief.quad(v(-.831,0),v(-.761,0),v(-.088,-.761),v(-.088,-.857),iron)
      f.box(u+s*.145,h-.212,z-1.143,.019,.029,.69,iron,b.relief)
    }
  }else{
    for(const s of sides)for(const t of sides){
      f.box(u+s*.152,h,z+t*.152,.032,.553,.035,iron,b.relief)
    }
    const base=(i,y,len)=>f.at(u+Math.sin(i*Math.PI/2+.7854)*len,h+y,z+Math.cos(i*Math.PI/2+.7854)*len)
    for(let i=0;i<4;i++)b.relief.quad(base(i,.338,.335),base(i+1,.338,.335),base(i+1,.539,.047),base(i,.539,.047),iron)
    f.box(u,h+.56,z,.097,.133,.092,copper,b.relief)
  }
}

function seat(b,f,x,detail){
  if(!detail){
    f.box(x,.426,-.994,2.31,.081,.516,wood,b.hardware)
    f.box(x,.724,-.782,2.3,.356,.067,wood,b.hardware)
    for(const s of sides)f.box(x+s*.886,.207,-.97,.113,.43,.444,oil,b.hardware)
    return
  }
  for(const s of sides){
    f.box(x+s*.887,.512,-.765,.063,.884,.081,iron,b.relief)
    f.box(x+s*.887,.642,-.993,.063,.061,.521,oil,b.relief)
    f.box(x+s*.887,.538,-1.218,.052,.239,.061,iron,b.relief)
    f.box(x,.71+s*.073,-.824,2.32,.021,.019,oil,b.relief)
  }
  for(let i=0;i<4;i++)f.strip(b.relief,x,-1.15+i*.106,2.32,.011,.474,oil)
  shadeEdge(b,f,x,-.99,2.29,1.14,.042,.69)
}

export function seawall(b,site,detail){
  const {x,z,rx,rz,seed,width:w,works}=site
  const f=b.frame(x,z,rx,rz),angle=Math.atan2(-rz,rx)
  const {centre:u,length:l}=railBounds(site)
  const lamp=u-l/2+.22,v=-.456
  const solid=(a,d,width,depth,h)=>{
    const [X,,Z]=f.at(a,0,d)
    b.solid(X,Z,width,depth,h,angle,0)
  }
  const walk=works?0xaab0ad:0xcdbda7
  const bench=!works&&w>19&&seed%4!==0
  const {reach}=site
  for(const {width,depth,u:a,v:d,seed:k} of site.beds){
    if(!detail){
      f.strip(b.lawn,a,d,width,depth,.052,works?0x718d61:0x8aaa76)
      for(const s of sides){
        f.box(a,.053,d+s*depth/2,width,.075,.133,0x989387,b.props)
        f.box(a+s*width/2,.053,d,.124,.075,depth,0x989387,b.props)
      }
      const x=a+(k%2?1:-1)*(width*.5+.34),z=d+.08
      f.box(x,.394,z,.14,.771,.155,oil,b.hardware)
      f.box(x,.811,z,.209,.129,.227,cream,b.lights)
      f.box(x,.923,z,.264,.066,.279,iron,b.hardware)
      b.spill(f.at(x,.81,z),10.64,works?0xffbc78:0xffdd93,.76)
      b.halo(f.at(x,.81,z),1.97,0xffebbc,.53)
      solid(x,z,.167,.168,.936)
    }else if(b.ultra){
      shadeEdge(b,f,a,d,width,depth*.5,.065,.39)
      for(const s of sides){
        const p=d+s*depth*.5
        f.strip(b.relief,a,p,width,.037,.097,0xb6af9b)
        for(let i=.6;i<width;i+=1.2)f.strip(b.relief,a-width*.5+i,p,.023,.14,.101,iron)
      }
    }
  }
  if(!detail){
    f.strip(b.walk,0,-reach/2,w,reach,.023,walk,b.ultra?courtSlabs(0,-reach/2,w,reach):undefined)
    f.wall(b.props,0,-.016,-reach,w,.085,undefined,iron)
    f.box(0,-.015,-.139,w,.175,.381,works?iron:salt,b.metal)
    // The tie plates and lit reflectors are visible over the water, too.
    f.box(u,.574,v,l,.064,.069,iron,b.hardware)
    f.box(u,1.086,v,l,.096,.09,works?yellow:iron,b.hardware)
    const panels=Math.ceil(l/2.51)
    for(let j=0;j<=panels;j++){
      const a=u+l*(j/panels-.5)
      f.box(a,.563,v,.097,1.113,.098,oil,b.hardware)
    }
    solid(u,v-.09,l+.158,.427,1.16)
    solid(lamp,-.551,.297,.297,works?4.4:4.05)
    if(bench)solid(u,-.972,2.32,.622,.91)
    if(w>16&&b.ultra){
      const a=-u
      f.box(a,.107,-.327,.81,.113,.61,oil,b.hardware)
      f.box(a,.236,-.327,.68,.198,.492,iron,b.hardware)
      f.box(a,.39,-.327,.593,.137,.482,works?0xffbe74:0xffd49b,b.lights)
      f.box(a,.495,-.327,.752,.087,.579,oil,b.hardware)
    }
    const count=Math.ceil(w/3.4)
    if(b.ultra)for(let i=0;i<count;i++){
      const d=w/count
      f.wall(b.metal,(i+.5)*d-w/2,-1.08,.011,d-.012,2.076,castPanels[(i+seed)%2],salt)
    }
  }else{
    if(!b.ultra)return
    const panels=Math.ceil(l/2.51)
    for(let j=0;j<=panels;j++){
      const a=u+l*(j/panels-.5)
      f.box(a,.112,v,.238,.18,.233,iron,b.relief)
      f.box(a,1.151,v,.147,.072,.132,works?oil:copper,b.relief)
      if(j===panels)continue
      if(works){
        f.wall(b.lights,a+.079,.838,v-.058,.109,.047,undefined,cream)
      }else{
        const d=l/panels
        for(let k=1;k<5;k++)f.box(a+d*k/5,.587,v,.039,.922,.043,iron,b.relief)
        f.box(a+d/2,.164,v,d,.051,.062,oil,b.relief)
      }
    }
    const rung=u+l/2-.84
    for(const side of sides){
      f.box(rung+side*.276,-.822,.234,.069,3.1,.061,salt,b.relief)
      f.box(rung+side*.276,.69,.062,.091,.11,.499,works?yellow:iron,b.relief)
    }
    for(let j=0;j<8;j++)f.box(rung,-.21-j*.294,.236,.593,.063,.081,iron,b.relief)
    if(works||seed%3===1)lifeRing(b,f,rung,.77,-.577)
    if(works){
      const count=Math.floor(w/2.26)
      for(let j=0;j<count;j++){
        const p=(t,d)=>f.at(w*(j+.5)/count-w/2+t,.084,d)
        b.relief.quad(p(-.29,-.295),p(.124,-.295),p(.29,.033),p(-.124,.033),yellow)
        const a=w*(j+.5)/count-w/2
        f.box(a,-.837,.108,.512,1.566,.26,oil,b.relief)
        for(const h of [-.313,-1.372])f.box(a,h,.103,.548,.16,.318,iron,b.relief)
      }
      f.strip(b.relief,0,-.884,w,.065,.034,0xcca04e)
      f.strip(b.relief,0,-.769,w,.021,.034,oil)
    }else{
      f.strip(b.relief,0,-2.91,w,.099,.035,0x624a3c)
      f.strip(b.relief,0,-.81,w,.058,.035,0x624a3c)
    }
    shadeEdge(b,f,u,v,l,.88,.043,.55)
  }
  light(b,f,lamp,works,detail)
  if(bench)seat(b,f,u,detail)
}

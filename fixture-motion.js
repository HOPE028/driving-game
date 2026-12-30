import {changed} from './buffer-updates.js'
import {branchClearance,releaseTree} from './tree-contact.js'
import {advancePole,releasePole} from './pole-physics.js'
import {scatter,scatterPose} from './gotham-fragments.js'

// Each prop has a different anchor, centre of mass and stopping surface.
// Values are in kg, metres and seconds. Yield speed is for a normal hit
// from a 1.5 tonne car. Spring constants below are mass-normalized.
const fixtures={
  pylon:  {mass:1.85,bounce:.22,drag:.32,loose:true},
  bin:    {mass:9.5,bounce:.24,drag:.38,loose:true,fracture:44000},
  barrel: {mass:17,bounce:.28,drag:.26,loose:true},
  crate:  {mass:6.3,bounce:.18,drag:.53,loose:true,fracture:72000},
  hurdle: {mass:13,bounce:.14,drag:.45,loose:true,fracture:104000},
  sack:   {mass:3.8,bounce:.09,drag:.82,loose:true},
  sign:   {mass:28,yield:3.8,bounce:.25,hz:4.1,drag:.26,post:true,fracture:143000},
  meter:  {mass:44,yield:5.1,bounce:.19,hz:4.8,drag:.24,post:true,fracture:188000},
  bollard:{mass:63,yield:7.5,bounce:.13,hz:5.2,drag:.31,post:true},
  crossing:{mass:58,yield:4.6,bounce:.16,hz:3.9,drag:.25,post:true},
  bench:  {mass:72,yield:5.8,bounce:.11,hz:4.4,drag:.29,post:true,fracture:115000},
  pane:   {mass:13,yield:1.75,bounce:0,hz:6,drag:.35},
  lamp:   {mass:115,yield:1.5, bounce:.19,hz:3.8,drag:.17},
  signal: {mass:245,yield:2.75,bounce:.11,hz:2.7,drag:.23},
  tree:   {mass:190,yield:3.5, bounce:.07,hz:1.9,drag:.18},
  rail:   {mass:52, yield:.85, bounce:.09,hz:7.5,drag:.30},
  planter:{mass:84, yield:1.2, bounce:.05,hz:4.2,drag:.27},
  vending:{mass:280,yield:2.25,bounce:.14,hz:3.5,drag:.22}
}
const G=9.81
const clamp=(x,lo,hi)=>Math.max(lo,Math.min(x,hi))
const footHeight=.15

// Resolve the foot and the head separately. A released post can skid out
// from under its head. A nearby wall redirects the swing along the street.
function release(props,obj,car,speed,nx,nz,offset,lean){
  const {x,z,height:h,kind}=obj
  const wall=props.clipCamera(obj,{x:x+nx*(h+6),z:z+nz*(h+6)})
  const space=Math.hypot(wall.x-x,wall.z-z)
  const post=kind==='lamp'||kind==='signal'||fixtures[kind].post
  const tree=kind==='tree'
  const drag=post?4.6:tree?8.5:kind==='planter'?6.4:7.3
  const launch=speed*(kind==='lamp'?.92:kind==='signal'?.68:tree?.57:kind==='planter'?.72:.59)
  // Released assemblies travel farther under their own momentum once
  // clear of the mounting, so the shoe only needs the initial kick.
  const push=Math.min(launch*launch/(2*drag),obj.jointed?3.4:post?5.7:tree?2.3:3.7,(post?.62:.92)*space)
  // A glancing strike sends a pole out past the near corner of the car.
  // A square strike has little lateral bias unless the head hits a wall.
  const skew=clamp(offset/(car.spec.width*.5)+lean,-1,1)
  const across=post||tree?Math.min(push,car.spec.width*(.65+.51*Math.abs(skew))+.12*push):0
  let best
  for(const k of [Math.sign(skew)||1,-Math.sign(skew)||-1]){
    const base=props.clipCamera(obj,{x:x+push*nx-across*k*nz,z:z+push*nz+across*k*nx})
    const forward=post||tree?clamp((space-push-.18)/h,0,.93-.42*Math.abs(skew)):1
    const tangent=Math.sqrt(1-forward*forward)*k
    const dx=forward*nx-tangent*nz,dz=forward*nz+tangent*nx
    const tip=props.clipCamera(base,{x:base.x+dx*h,z:base.z+dz*h})
    const reach=clamp(Math.hypot(tip.x-base.x,tip.z-base.z)/h,0,1)
    const length=Math.hypot(base.x-x,base.z-z)
    if(!best||reach>best.reach+.01)best={base,dx,dz,reach,length}
    if(reach>.99)break
  }
  const {base,dx,dz,reach,length}=best
  const velocity=post||tree?launch:Math.min(Math.sqrt(2*drag*length),launch)
  // Broken bolts give the shoe a small kick. A cabinet stays in contact
  // with the ground, losing energy to sliding friction from the outset.
  const lift=post?Math.min(1.9,.095*speed):tree?Math.min(.83,.042*speed):0
  const slide={x:0,y:0,z:0,vy:lift,v:velocity,travel:0,length,
    u:(base.x-x)/(length||1),w:(base.z-z)/(length||1),drag}
  return {dx,dz,slide,limit:Math.asin(reach)}
}

function slideFoot(p,dt){
  const v=p.v
  p.y+=dt*(p.vy-G*dt*.5)
  p.vy-=G*dt
  if(p.y<0){
    p.y=0
    p.vy=p.vy<-.6?-.24*p.vy:0
  }
  // As the anchor drags and the head digs in, brake over the final
  // third of the skid instead of hitting a hard travel stop.
  const remaining=p.length-p.travel
  const drag=remaining<p.length*.33?v*v/(2*Math.max(remaining,.001)):0
  p.v=Math.max(0,v-Math.max(drag,p.y?0:p.drag)*dt)
  p.travel=Math.min(p.length,p.travel+(p.v+v)*dt*.5)
  if(p.travel>=p.length)p.v=0
  p.x=p.u*p.travel
  p.z=p.w*p.travel
  return p.v>0||p.y>0||p.vy>0
}

function save(obj){
  if(obj.instance)obj.upright??=obj.instance.matrix
  for(const piece of obj.pieces){
    const {position,first,count}=piece
    piece.rest??=position.array.slice(3*first,3*(first+count))
  }
}

export function restoreFixture(obj){
  if(obj.upright){
    obj.instance.matrix=obj.upright
    obj.instance.bounds=null
    obj.upright=null
  }
  for(const piece of obj.pieces){
    const {position,first,count,rest,lens,display}=piece
    if(!rest)continue
    position.array.set(rest,3*first)
    changed(position,first,count)
    if(piece.lit){
      lens.array.set(piece.lit,2*first)
      changed(lens,first,count)
      piece.lit=null
    }
    if(piece.intact){
      display.array.set(piece.intact,2*first)
      changed(display,first,count)
      piece.intact=null
    }
    piece.rest=piece.travel=null
  }
  obj.fallen=false
  obj.shards=null
  obj.rubble=null
  obj.dent=null
  obj.pole=null
  obj.slide=null
  obj.landing=null
  obj.split=0
  obj.span=0
  obj.angle=obj.rate=obj.flex=obj.twist=0
}

// A broken circuit should never show a green signal lying in the road.
// Each head has its own UVs, while the texture is shared across a junction.
function knockOut(obj){
  for(const piece of obj.pieces){
    const {first,count,lens}=piece
    if(!lens)continue
    piece.lit=lens.array.slice(2*first,2*(first+count))
    for(let i=first;i<first+count;i++)lens.setX(i,-1-lens.getX(i))
    changed(lens,first,count)
  }
}

// A cabinet backed against masonry can absorb a hard blow without
// tipping through the wall. Crush the door at bumper height and break
// its glass. The case still blocks the car, even after the rocking stops.
function crushPanel(props,obj,hit,car,speed){
  const {panel:{nx,nz},x,z}=obj
  const force=speed*Math.max(0,hit.nx*nx+hit.nz*nz)
  if(force<4.6)return
  const along=clamp(nx*((hit.z??z)-z)-nz*((hit.x??x)-x),-.31,.31)
  const depth=Math.min(.145,(force-2.6)*.013)
  if(depth<=(obj.dent?.depth??0))return
  const column=along<-.13?1:along>.13?3:2
  obj.dent={along,depth,height:clamp(car.spec.cgHeight,.43,.84)}
  if(!obj.anchor&&!props.broken.includes(obj))props.broken.push(obj)
  for(const piece of obj.pieces){
    const {display,first,count}=piece
    if(!display)continue
    piece.intact??=display.array.slice(2*first,2*(first+count))
    display.array.set(piece.intact,2*first)
    for(let i=first;i<first+count;i++)display.setX(i,display.getX(i)+.25*column)
    changed(display,first,count)
  }
  props.debris?.burst('vending',x-.43*nx-along*nz,1.29,z-.43*nz+along*nx,-nx,-nz,force,true)
}

function fracture(props,obj,energy,speed){
  if(energy>=fixtures[obj.kind].fracture){
    obj.shards=scatter(props,obj,speed)
    // Shadows can be drawn on the contact tick, before advanceFixture.
    scatterPose(obj,0)
    const wood=obj.kind==='crate'||obj.kind==='bench'
    props.debris?.burst(wood?'wood':obj.kind,obj.x,obj.baseY+.47,obj.z,obj.dx,obj.dz,speed)
  }
}

function strikeLoose(props,obj,car,hit,closing,energy){
  const {mass}=fixtures[obj.kind],post=obj.kind==='pylon'
  // Only the normal component can crush a panel. A sideswipe still
  // drags it along the curb, with less lift and a little extra spin.
  const tangent=car.vx*hit.nz-car.vz*hit.nx
  const slide=clamp(tangent*.22,-closing,closing)
  const length=Math.hypot(closing,slide)
  const dx=length?(hit.nx*closing+hit.nz*slide)/length:hit.nx
  const dz=length?(hit.nz*closing-hit.nx*slide)/length:hit.nz
  const speed=Math.min(46,Math.hypot(Math.sqrt(2*energy/1500),slide*.67))
  const v=Math.min(post?6:9,.41*speed)*(post?1:1.22-mass*.033),drag=post?7:5+mass*.28
  save(obj)
  const spin=post?0:clamp(((hit.x??obj.x)-obj.x)*dz-((hit.z??obj.z)-obj.z)*dx,-1,1)*Math.min(6,speed*.34)
  Object.assign(obj,{dx,dz,foot:post?.225:Math.min(obj.spec.length,obj.spec.width)*.5,
    split:0,angle:0,age:0,rate:clamp(1.55+speed*.7,1.8,14),
    limit:post?1.74:Math.PI*.5,omega:0,twist:0,twistRate:spin,flex:0,flexRate:0,fallen:true,landed:false,resting:false,
    slide:{x:0,y:0,z:0,vy:Math.min(2.6,speed*.068),v,travel:0,length:v*v/(2*drag),u:dx,w:dz,drag}})
  fracture(props,obj,energy,speed)
  props.moving.add(obj)
  props.broken.push(obj)
  return mass
}

// Keep a tiny final transform when the containing tile goes away. Never
// retain positions or materials from the discarded geometry in this map.
export function loosePose(obj){
  if(obj.kind==='pane')return {shattered:true}
  return {dx:obj.dx,dz:obj.dz,foot:obj.foot,angle:obj.limit,twist:obj.twist,shards:obj.shards,
    x:obj.slide.v>0?obj.slide.length*obj.slide.u:obj.slide.x,
    z:obj.slide.v>0?obj.slide.length*obj.slide.w:obj.slide.z}
}
export function replaceLoose(obj,state){
  save(obj)
  if(state.shattered)return shatter(obj)
  if(obj.kind==='signal'||obj.kind==='crossing')knockOut(obj)
  Object.assign(obj,{dx:state.dx,dz:state.dz,angle:state.angle,limit:state.angle,
    twist:state.twist,foot:state.foot,split:0,flex:0,fallen:true,resting:true,landed:true,shards:state.shards,
    slide:{x:state.x,z:state.z,y:0,length:Math.hypot(state.x,state.z),u:state.dx,w:state.dz}})
  pose(obj)
  if(obj.shards)scatterPose(obj,Infinity)
}

// Toughened glass drops in small pieces. Retire the two faces and
// their safety stripes, keeping the original buffer for a tour reset.
function shatter(obj){
  obj.fallen=true
  for(const {position,first,count} of obj.pieces){
    for(let i=0;i<count;i++)position.setXYZ(first+i,obj.x,obj.baseY,obj.z)
    changed(position,first,count)
  }
}

export function strikeFixture(props,hit,car,closing){
  const obj=hit.object,{x,z,kind,height:h,spec}=obj
  const body=fixtures[kind]
  if(!body||obj.fallen||closing<.08)return Infinity
  const energy=.5*(car.spec?.massKg??1500)*closing**2
  if(body.loose)return strikeLoose(props,obj,car,hit,closing,energy)
  if(closing<.25)return Infinity
  const post=kind==='lamp'||kind==='signal'||body.post,cabinet=kind==='planter'||kind==='vending'
  // Variation in root stiffness and which mounting bolt tears first.
  // Tie it to the fixture, so replays of a hit give the same result.
  const lean=Math.sin(13.21*x+27.47*z)
  const stiffness=1+(kind==='tree'?.18:post?.075:0)*Math.sin(5.16*x-3.19*z)
  const massFactor=clamp(Math.sqrt((car.spec.massKg??1500)/1500),.68,1.32)
  const speed=closing*massFactor
  const size=obj.wood||obj.avenue?spec.width/.27:1
  const strength=obj.avenue?1.54*size**1.91:obj.wood?1.18*size**1.86*obj.wood.strength:kind==='tree'?h/6:1
  const mount=obj.bolted&&kind==='lamp'?6.4:obj.bolted&&kind==='signal'?9.2:body.yield
  const threshold=mount*stiffness*strength
  if(kind==='pane'&&speed>=threshold){
    props.moving.delete(obj)
    save(obj)
    shatter(obj)
    props.broken.push(obj)
    props.debris?.burst(kind,x,1.27,z,hit.nx,hit.nz,speed,false,null,0)
    return body.mass
  }
  const tangent=hit.nx*car.vz-hit.nz*car.vx
  const off=hit.nx*(z-car.z)-hit.nz*(x-car.x)
  const skim=clamp(.24*tangent/closing,-1.5,1.5)
  let dx=(hit.nx-hit.nz*skim)/Math.hypot(1,skim)
  let dz=(hit.nz+hit.nx*skim)/Math.hypot(1,skim)
  if(kind==='rail'){
    const alongX=spec.width>spec.length
    dx=alongX?0:Math.sign(x-car.x)||1
    dz=alongX?Math.sign(z-car.z)||1:0
  }
  let limit=Math.PI/2,slide=null,landing=null,split=0
  if(obj.wood&&speed>=threshold){
    const offset=clamp((off+.045*tangent)/(car.spec.width*.5)+.14*lean,-1,1)
    ;({dx,dz,limit,slide,landing,split}=releaseTree(props,obj,speed,threshold,dx,dz,offset))
  }else if((post||cabinet||kind==='tree')&&speed>=threshold){
    const motion=release(props,obj,car,speed,dx,dz,off+.045*tangent,.18*lean)
    ;({dx,dz,limit,slide}=motion)
  }else{
    const tip=props.clipCamera(obj,{x:x+dx*h,z:z+dz*h})
    limit=Math.asin(Math.min(1,Math.hypot(tip.x-x,tip.z-z)/h))
  }
  const yields=speed>=threshold&&limit>.15
  if(!yields&&props.moving.has(obj))return Infinity
  save(obj)
  if(yields&&obj.wood)branchClearance(props,obj,dx,dz)
  if(obj.panel)crushPanel(props,obj,hit,car,speed)
  const foot=obj.wood?spec.width*.5:(Math.abs(dx)*spec.width+Math.abs(dz)*spec.length)*.5
  // Keep each cantilever and signal head clear of the ground. Simple
  // background trees without separate branches use a single envelope.
  if(kind==='tree'&&!obj.wood)limit=Math.min(limit,Math.atan2(.77,.29))
  if(kind!=='tree'&&!obj.jointed)for(const {rest:v} of obj.pieces)for(let i=0;i<v.length;i+=3){
    const reach=(v[i]-x)*dx+(v[i+2]-z)*dz-foot
    const base=obj.baseY??footHeight
    if(reach>0&&v[i+1]>base+(h-base)*.5)limit=Math.min(limit,Math.atan2(v[i+1]-base,reach))
  }
  const lever=post?h*(kind==='lamp'?.48:.38):cabinet?Math.min(h*.5,car.spec.cgHeight*.82):h*.28
  const rate=Math.min(8,3*speed*lever/(h*h*stiffness)*(obj.wood?(split?1.2:.77):1))
  const omega=2*Math.PI*body.hz*Math.sqrt(stiffness)
  const contactX=hit.x??x,contactZ=hit.z??z
  const impact=dx*(contactZ-z)-dz*(contactX-x)
  Object.assign(obj,{dx,dz,foot,limit,omega,twist:0,flex:0,flexRate:0,age:0,
    split:yields?split:0,landing:yields?landing:null,
    slide:yields?slide:null,angle:0,rate:yields?rate:Math.min(omega*.065,speed*.6),
    twistRate:post?clamp((.28*tangent-off*1.6)/h+.22*lean,-2,2):0,
    impact,fallen:yields,landed:false,resting:false})
  props.moving.add(obj)
  if(!yields){
    if(speed>5)props.debris?.burst(kind,contactX,Math.min(h*.6,.8),contactZ,dx,dz,speed)
    return Infinity
  }
  if(kind==='rail'){
    // The posts closest to a bumper fold first, with some springback.
    obj.fold=Math.min(limit,clamp(.21+speed*.113,.35,1.53))
    obj.span=clamp(1.45+speed*.23,1.8,5)
  }
  if(!obj.anchor&&!obj.dent)props.broken.push(obj)
  if(kind==='signal'||kind==='crossing')knockOut(obj)
  fracture(props,obj,energy,speed)
  if(obj.jointed)obj.pole=releasePole(props,obj,speed,car)
  if(split)props.debris?.burst('wood',x,footHeight+split,z,dx,dz,speed)
  props.debris?.burst(kind,contactX,Math.min(h*.6,.8),contactZ,dx,dz,speed,false,obj.wood)
  return obj.wood||obj.avenue?body.mass*clamp(size*size*h/6,.58,5.6)*(split?.91:1.28):body.mass
}

// A cabinet pivots around the far edge. If it has too little energy
// to raise its centre of mass over that edge it rocks back onto its feet.
function tip(obj,dt,debris){
  const {angle:a,height:h,foot,kind}=obj,body=fixtures[kind]
  const cabinet=kind==='planter'||kind==='vending'
  const L=h-(obj.baseY??footHeight)-obj.split
  const arm=cabinet?L*.5:kind==='signal'?L*.67:obj.wood?L*.61:L*.5
  const heel=cabinet?foot:0
  const inertia=(L*L+4*heel*heel)/3
  const torque=G*(arm*Math.sin(a)-heel*Math.cos(a))
  // Roots resist a fall until torn clear. The heavier signal head has a
  // longer lever arm, but stores more of the initial impulse in flex.
  const resistance=kind==='tree'?(obj.split?.37:1.5)*Math.exp(-2.6*a):body.drag
  const before=obj.rate
  obj.rate+=(torque/inertia-resistance*obj.rate)*dt
  obj.angle+=obj.rate*dt
  if(obj.angle<=0||obj.angle>=obj.limit){
    const down=obj.angle>=obj.limit
    obj.angle=down?obj.limit:0
    const impact=Math.abs(obj.rate)*L
    if(!obj.landed&&down){
      const reach=obj.landing?.along??L*Math.sin(obj.limit),across=obj.landing?.across??0
      const x=obj.x+(obj.slide?.x??0)+obj.dx*reach-obj.dz*across
      const z=obj.z+(obj.slide?.z??0)+obj.dz*reach+obj.dx*across
      if(body.loose){
        // A shattered crate has no shell left to produce a second thud.
        if(kind!=='crate'||!obj.shards)debris?.onLand?.(kind,x,(obj.baseY??footHeight)+.08,z,impact)
      }
      else debris?.burst(kind,x,obj.landing?.height??.27,z,obj.dx,obj.dz,impact,true,obj.wood)
      obj.landed=true
    }
    obj.rate*=-body.bounce
    if(!down||Math.abs(obj.rate)<.14||obj.rate**2*inertia>=2*G*arm*(1-Math.cos(obj.angle))){
      obj.rate=0
      obj.resting=true
    }
  }
  if(kind==='tree'||kind==='lamp'||kind==='signal'){
    // A second damped mode lets the crown and head lag the trunk, then
    // spring back. The impulse on landing is felt even after the foot stops.
    const k=obj.omega
    obj.flexRate+=clamp((before-obj.rate)*.38,-3.5,3.5)
    obj.flexRate-=(k*k*obj.flex+.49*k*obj.flexRate)*dt
    obj.flex=clamp(obj.flex+obj.flexRate*dt,-.18,.18)
  }
}

export function advanceFixture(obj,dt,debris){
  const {omega:w,kind}=obj
  obj.age+=dt
  if(obj.pole){
    if(obj.pole.hinged)slideFoot(obj.slide,dt)
    return advancePole(obj,dt,debris)
  }
  const sliding=obj.slide&&slideFoot(obj.slide,dt)
  if(!obj.fallen||kind==='rail'){
    const target=obj.fallen?obj.fold:0
    obj.rate+=((target-obj.angle)*w*w-2*w*fixtures[kind].drag*obj.rate)*dt
    obj.angle+=obj.rate*dt
    if(obj.angle>obj.limit){obj.angle=obj.limit;obj.rate*=-.18}
    if(Math.abs(obj.rate)+w*Math.abs(obj.angle-target)<.005){
      obj.angle=target
      obj.rate=0
      obj.resting=true
    }
  }else if(!obj.resting)tip(obj,dt,debris)
  else if(obj.flex||obj.flexRate){
    obj.flexRate-=(w*w*obj.flex+.49*w*obj.flexRate)*dt
    obj.flex+=obj.flexRate*dt
  }
  obj.twistRate*=Math.exp(-3.7*dt)
  obj.twist+=obj.twistRate*dt
  const done=obj.resting&&!sliding&&Math.abs(obj.twistRate)+Math.abs(obj.flexRate)+w*Math.abs(obj.flex)<.01
  if(done){
    obj.flex=obj.flexRate=obj.twistRate=0
    if(!obj.fallen&&!obj.anchor&&!obj.dent){restoreFixture(obj);return true}
  }
  pose(obj)
  const scattering=obj.shards&&scatterPose(obj,obj.age,debris)
  return done&&!scattering
}

// Use the packed rest pose on every tick. The lower pole can bend below
// its rigid arm. A rail wrinkles locally instead of pivoting as one unit.
function pose({x,z,dx,dz,kind,height,baseY=footHeight,foot,angle,flex,twist,pieces,slide,span,impact,anchor,panel,dent,split,wood,limit,instance,upright,bolted,fallen}){
  const ox=slide?.x??0,oy=slide?.y??0,oz=slide?.z??0
  if(instance){
    const bend=clamp(angle+flex,-.11,limit)
    instance.matrix=upright.clone().makeRotationAxis({x:dz,y:0,z:-dx},bend).multiply(upright)
    instance.matrix.setPosition(x+ox,baseY+oy+foot*Math.sin(bend),z+oz)
    instance.bounds=null
  }
  const ax=anchor?.x??x,az=anchor?.z??z
  const cr=Math.cos(twist),sr=Math.sin(twist)
  for(const {position,rest,first,count,display,stump,travel,bulb} of pieces){
    if(bolted&&fallen&&bulb){
      for(let i=0;i<count;i++)position.setXYZ(first+i,x,baseY,z)
      changed(position,first,count)
      continue
    }
    if(split&&stump){
      position.array.set(rest,3*first)
      changed(position,first,count)
      continue
    }
    for(let i=0;i<count;i++){
      let u=rest[3*i]-ax,v=rest[3*i+2]-az
      const h=rest[3*i+1]-baseY-split
      if(dent&&display){
        const lateral=v*panel.nx-u*panel.nz
        const k=Math.max(0,1-4*lateral*lateral)
        const compression=dent.depth*k*Math.exp(-5*(lateral-dent.along)**2-3.5*(h-dent.height)**2)
        u+=compression*panel.nx
        v+=compression*panel.nz
      }
      const right=dx*v-dz*u,front=dx*u+dz*v
      const across=cr*right+sr*front
      const t=clamp(h/height,0,1)
      const fold=span?1/(1+((across-impact)/span)**2):1
      const a=wood?Math.min(limit,angle+flex*t*t):angle*fold+flex*t
      const along=cr*front-sr*right-foot
      let forward=foot+Math.cos(a)*along+Math.sin(a)*h
      if(travel)forward=Math.min(forward,front+travel[i]-slide.travel)
      const y=h*Math.cos(a)-along*Math.sin(a)
      position.setXYZ(first+i,x+ox+dx*forward-dz*across,
        baseY+(fixtures[kind].loose?oy+Math.max(-.04,y):Math.max(-.04,oy+y)),z+oz+dz*forward+dx*across)
    }
    changed(position,first,count)
  }
}

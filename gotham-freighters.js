import {tide} from './gotham-geography.js'
import {roomMap} from './gotham-facades.js'
import {castPanels} from './gotham-viaduct.js'
import {container,containerHeight,hardware} from './gotham-freight.js'

const sides=[-1,1],iron=0x454853,steel=0x728192,tar=0x192332,white=0xd8d7cc
const blue=0xb4e1fd,gold=0xffd183,vermilion=0xd45825,warn=0xf2a648
const deck=tide+4.8,beam=17.84,pitch=12.5
const names=new Map([
  [31,'Eastgate'],[37,'Northwind'],[40,'Adams Star'],[49,'Bristol Bay'],
  [55,'Resolve'],[76,'Mariner'],[82,'Meridian']
])

export const cranePier=(pier,i)=>pier.width>=23&&pier.length>96&&i%3===1

// Shallow-draft feeders lie on the crane side, bows towards the channel.
// Reserve room for the aft house, a full number of 40 ft bays, the
// tapered bow and the mooring dolphins beyond both ends.
export function feeder(pier,i){
  if(!cranePier(pier,i))return
  const {x,z,nx,nz,width}=pier
  const bays=Math.floor((pier.length-51)/pitch)
  const length=36+pitch*bays
  const start=(pier.length-length)*.5
  const side=width*.5+beam*.5+1.19
  return {x:x+nx*start+nz*side,z:z+nz*start-nx*side,nx,nz,length,beam,bays,start,
    name:names.get(i)??'Gotham '+(i+1),paint:[0x264663,0x953c29,0x22635d,0x3e4b66][i%4],seed:i}
}

// Lifted forecastle, raked waterline, narrow stem and squared transom.
// Each row is station, fraction of beam, deck rise and underwater rake.
function shell(b,f,{length:L,paint}){
  const profile=[
    [0,.66,.15,2],[.95,.79,.12,1.44],[3,.9,.08,.72],[7,.974,.02,.1],[13,1,0,0],
    [L-16,1,0,0],[L-10,.977,.24,-.18],[L-7,.91,.73,-.44],[L-4,.71,1.47,-.89],
    [L-1.8,.42,1.86,-1.41],[L-.5,.17,2.05,-1.67],[L,0,2.11,-1.84]
  ]
  const at=(row,side,y,k)=>{
    const [u,r,h,rake]=row
    return f.at(u+rake*(1-k),y+k*h,side*beam/2*r*(.9+.1*k))
  }
  for(let i=1;i<profile.length;i++){
    const a=profile[i-1],c=profile[i]
    for(const dir of sides){
      const p=(y,k)=>at(a,dir,y,k),q=(y,k)=>at(c,dir,y,k)
      const tint=(dir>0?.77:.94)*(.79+.21*c[1])
      b.metal.quad(p(tide-2.6,0),q(tide-2.6,0),q(tide+1.31,.23),p(tide+1.31,.23),0x963f33,undefined,tint)
      const n=Math.ceil((c[0]-a[0])/9.4)
      for(let j=0;j<n;j++){
        const mix=k=>a.map((v,m)=>v+(c[m]-v)*k/n)
        const r=mix(j),s=mix(j+1)
        b.metal.quad(at(r,dir,tide+1.31,.23),at(s,dir,tide+1.31,.23),
          at(s,dir,deck-.22,.99),at(r,dir,deck-.22,.99),paint,castPanels[j%2],tint*1.48)
      }
      b.metal.quad(p(deck-.22,.99),q(deck-.22,.99),q(deck,1),p(deck,1),tar,undefined,tint)
    }
    b.metal.quad(at(a,-1,deck,1),at(c,-1,deck,1),at(c,1,deck,1),at(a,1,deck,1),0x454e55)
  }
  for(const [base,k,top,h,color] of [[tide-2.6,0,tide+1.31,.23,0x963f33],[tide+1.31,.23,deck,1,paint]]){
    const end=(s,y,t)=>at(profile[0],s,y,t)
    b.metal.quad(end(-1,base,k),end(1,base,k),end(1,top,h),end(-1,top,h),color)
  }
}

function manifest(b,f,ship,near){
  const {bays,seed}=ship
  for(let j=0;j<bays;j++){
    const x=21+pitch*(j+.5)
    const rows=2+((j*7+seed)%3)
    if(!near)f.box(x,deck+.25,0,12.37,.5,15.91,steel,b.metal)
    for(let i=0;i<6;i++){
      const v=(i-2.5)*2.49
      const height=rows-((i*3+seed+j)%7<2?1:0)
      for(let k=0;k<height;k++){
        const y=deck+.51+k*containerHeight
        const code=seed*73+j*149+i*87+k*11
        const small=code%7<2
        const side=i===0?-1:i===5?1:0
        // Enclosed faces stay out of the mesh. A shorter neighbouring
        // stack can expose a side on any of the three upper levels.
        if(!side&&k===0&&rows>2&&j>0&&j<bays-1)continue
        for(const t of small?sides:[0]){
          const u=x+3.068*t,id=small?8+(code+13*t)%10:code%8
          if(!near)container(b,f,u,y,v,id,k===height-1,t||true,side)
          else if(side||j===0||j===bays-1){
            const end=j===0&&t<=0?-1:j===bays-1&&t>=0?1:0
            hardware(b,f,u,y,v,id,end,side)
          }
        }
      }
    }
  }
}

// Windows have a metal reveal even on unlit cabins. The same interior
// atlas that supplies the city changes perspective as the driver passes.
function cabins(b,f,ship,near){
  const [x,,z]=f.at(11,0,0)
  const across=b.frame(x,z,-ship.nz,ship.nx)
  for(const s of sides)for(const end of [false,true]){
    const face=end?across:f,dir=end?-s:s,base=end?0:11
    const d=dir*(end?7.02:6.28)
    for(let j=0;j<3;j++){
      const y=deck+j*3+1.94
      if(near){
        face.box(base,y+.86,d+.13*dir,end?12.47:13.89,.066,.161,0x727874,b.relief)
        face.box(base,y+1.13,d+.14*dir,end?12.68:14.2,.129,.286,tar,b.relief)
      }else face.wall(b.metal,base,y-.43,d,end?12.41:13.98,2.89,castPanels[j%2],0xe2e0d7)
      for(let i=0;i<5;i++){
        const u=base+(i-2)*(end?2.34:2.62)
        const seed=i*7+j*13+ship.seed*31+(end?5:17)+s*3
        const lit=seed%7<3
        if(!near){
          face.box(u,y,d+.052*dir,1.45,1.38,.123,iron,b.metal)
          if(b.fabric)face.wall(b.city,u,y,d+.14*dir,1.23,1.16,roomMap(seed),lit?seed%2?gold:blue:0x243c59,lit?.91:.32)
          else face.wall(lit?b.lights:b.metal,u,y,d+.14*dir,1.21,1.16,undefined,lit?gold:tar)
        }else{
          face.box(u,y-.701,d+.18*dir,1.57,.092,.26,steel,b.relief)
          face.box(u,y+.29,d+.165*dir,1.34,.067,.08,iron,b.relief)
          face.box(u-.144,y,d+.163*dir,.053,1.19,.067,iron,b.relief)
        }
      }
    }
  }
}

function bridge(b,f,ship,near){
  const box=(u,y,v,w,h,d,c,mat=near?b.relief:b.metal)=>f.box(u,deck+y,v,w,h,d,c,mat)
  const at=(u,y,v)=>f.at(u,deck+y,v)
  cabins(b,f,ship,near)
  if(!near){
    box(11,4.56,0,13.97,9.12,12.48,white)
    box(12.55,10.39,0,10.88,2.77,10.48,0xbac5c6)
    box(13.76,12.19,0,10.24,.69,16.93,white)
    box(13.76,13.52,0,9.63,2.48,12.94,0xc4c6ba)
    box(13.76,14.87,0,10.42,.34,13.97,0xd3d4c8)
    // Uptake, soot cap, funnel stripe and aft mast.
    box(5.72,11.18,0,3.34,4.28,4.18,ship.paint)
    box(5.72,12.24,0,3.44,.34,4.22,vermilion)
    box(5.72,13.47,0,3.49,.56,4.34,tar)
    for(const s of sides)box(5.31,14.16,s*.97,.73,1.13,.77,tar)
    box(13.77,18.11,0,.3,6.38,.29,steel)
    for(const h of [3.06,6.06,9.06])box(11,h,0,14.34,.17,14.72,steel)
    for(const h of [16.3,18.87])box(13.77,h,0,.24,.13,5.66,white)
    box(13.77,21.4,0,.29,.31,.31,0xff5c28,b.lights)
    b.halo(at(13.77,21.47,0),3.4,0xff5d3e)
    for(const s of sides){
      const colour=s>0?0xff4733:0x4effc5
      box(16.29,12.63,s*8.27,.41,.27,.22,colour,b.lights)
      b.halo(at(16.29,12.69,s*8.36),1.74,colour,.58)
      for(let i=0;i<7;i++){
        const c=(i+ship.seed)%4===0?blue:0x294860
        box(13.72+(i-3)*1.34,13.76,6.51*s,1.23,1.21,.1,c,c===blue?b.lights:b.metal)
        box(13.76+4.86*s,13.76,(i-3)*1.81,.11,1.19,1.66,c,c===blue?b.lights:b.metal)
      }
      for(const u of [7,16.6])box(u,6.04,s*7.02,1.12,.094,.39,blue,b.lights)
    }
    const [x,,z]=at(3.86,0,0)
    const stern=b.frame(x,z,-ship.nz,ship.nx)
    for(const s of sides)stern.box(s*3.56,deck+9.57,-.44,.23,2.64,.99,iron,b.metal)
    stern.box(0,deck+10.47,-.92,9.6,1.47,.27,tar,b.metal)
    b.harborName?.(stern,0,deck+10.47,-1.1,9.31,1.26,ship.name.toUpperCase(),1.45)
    stern.box(0,deck+11.28,-.92,9.91,.16,.64,steel,b.metal)
    for(const y of [2.99,5.99,8.99])stern.box(0,deck+y,.12,12.88,.15,1.46,steel,b.metal)
    b.spill(at(10,6,-8),23,0xffd89a,.84)
    b.halo(at(7,6.04,-7.08),3.12,gold,.69)
    return
  }
  for(const s of sides){
    for(let j=0;j<3;j++){
      const h=3.14+j*3
      for(let k=0;k<=7;k++)box(4.11+k*1.97,h+.53,7.22*s,.087,1.01,.076,white)
      for(const dy of [.54,1])box(11,h+dy,7.22*s,13.86,.064,.061,white)
      box(17.81,h+1.5,6.38*s,.138,2.94,.129,iron)
    }
    for(const dx of [4.89,17.19])box(dx,4.58,7.16*s,.212,9.19,.22,white)
    box(8.65,15.99,s*4.63,.074,3.12,.086,white)
    box(17.26,15.89,s*3.43,.42,1.68,.47,steel)
    box(17.26,16.71,s*3.43,.47,.26,1.84,white)
  }
  const [x,,z]=at(3.41,0,0)
  const stern=b.frame(x,z,-ship.nz,ship.nx)
  for(const y of [3.02,6.02,9.02]){
    for(let j=-4;j<=4;j++)stern.box(1.5*j,deck+y+.54,-.11,.07,1.08,.07,white,b.relief)
    for(const h of [.48,1.05])stern.box(0,deck+y+h,-.11,12.14,.066,.069,white,b.relief)
  }
  for(const t of sides){
    for(let j=0;j<5;j++)box(6.01,10.21+.21*j,2.13*t,2.07,.12,.14,iron)
    for(let i=-1;i<=1;i++)box(11+i*2.5,8.85,t*6.82,1.14,.083,.18,gold,b.lights)
  }
  box(11.88,10.49,-6.25,6.87,1.46,1.91,vermilion)
  box(11.88,11.31,-6.25,5.51,.49,1.57,0xff842c)
  for(const x of [9.49,14.31]){
    box(x,10.72,-5.68,.257,3.16,.23,steel)
    box(x,12.12,-6.66,.346,.21,2.39,steel)
    box(x,11.11,-7.61,.06,2.04,.06,tar)
  }
}

function deckGear(b,f,ship,near){
  const {length:L}=ship
  const box=(u,y,v,w,h,d,c,mat=near?b.relief:b.metal)=>f.box(u,deck+y,v,w,h,d,c,mat)
  if(!near){
    // Foremast and forward deck lights.
    box(L-6,5.36,0,.223,9,.223,white)
    box(L-6,8.33,0,.15,.143,3.61,white)
    box(L-6,9.9,0,.266,.18,.28,gold,b.lights)
    b.halo(f.at(L-6,deck+9.91,0),2.45,gold,.84)
    for(let j=0;j<ship.bays;j+=2){
      const x=20.67+j*pitch
      box(x,1.54,-8.24,.14,3.12,.13,steel)
      box(x,3.12,-8.37,.42,.32,.59,tar)
      box(x,3.12,-8.68,.39,.28,.046,blue,b.lights)
      b.halo(f.at(x,deck+3.1,-8.82),2.11,blue,.67)
      b.spill(f.at(x,deck+3.06,-9.19),18.7,blue,.92)
    }
    return
  }
  // Rails and stanchions, draft marks, inspection hatches and port fenders.
  for(const dir of sides){
    const n=Math.ceil((L-27)/2.4)
    for(let i=0;i<=n;i++)box(12+i/n*(L-27),.51,8.59*dir,.069,1.05,.077,white)
    for(const h of [.48,1.03])box((L-3)/2,h,8.59*dir,L-27,.065,.069,white)
    for(let x=14;x<L-17;x+=17.41){
      box(x,-.19,8.91*dir,2.3,.487,.14,tar)
      for(const d of [-.77,.77])box(x+d,-.14,8.983*dir,.16,.46,.16,warn)
    }
    for(const x of [15,L-19]){
      for(let j=0;j<11;j++)box(x,-4.35+.356*j,(8.08+.073*j)*dir,j%2?.42:.87,.107,.159,white)
      box(x+3.08,-.89,8.77*dir,1.11,.56,.19,tar)
    }
    box(L-9.61,.92,dir*3.79,3.07,.65,2.39,steel)
    box(L-9.61,1.33,dir*3.79,2.83,.26,2.19,tar)
  }
  for(let x=18;x<L-13;x+=18){
    box(x,-2,-9.18,1.33,3.18,.63,tar)
    for(const y of [-1,-3])box(x,y,-9.21,1.49,.21,.68,0x51525b)
  }
}

// Sag the fore and aft spring lines between the real paired cleats
// and the fairleads. Both attachment points stay off the driving lane.
function ropes(b,f,pier,ship){
  const end=pier.length-4
  for(const dir of sides){
    const eye=dir<0?15:ship.length-19
    for(const span of [7.5,22]){
      const target=eye+ship.start+dir*span
      const bollard=Math.min(Math.floor((end-9)/12.7),Math.max(0,Math.round((target-9)/12.7)))
      const foot=9+12.7*bollard-ship.start
      const line=t=>f.at(eye+(foot-eye)*t,deck-.14+t*(.33-deck)-3.18*t*(1-t),
        -8.97-t*(beam*.5+1.19+.72-8.97))
      for(let i=0;i<9;i++){
        const a=line(i/9),c=line((i+1)/9)
        const lift=p=>[p[0],p[1]+.095,p[2]]
        b.relief.quad(a,c,lift(c),lift(a),0xb0a494)
      }
    }
  }
}

export function freighter(b,pier,ship,near){
  const f=b.frame(ship.x,ship.z,ship.nx,ship.nz)
  if(!near)shell(b,f,ship)
  else ropes(b,f,pier,ship)
  manifest(b,f,ship,near)
  bridge(b,f,ship,near)
  deckGear(b,f,ship,near)
  dockCrane(b,f,pier,ship,near)
}

// Stand on the four existing dock feet. Across the reach of the jib,
// the hoist stops above the highest possible stack of four containers.
function dockCrane(b,f,pier,ship,near){
  const x=pier.length*.73-ship.start,v=-beam/2-1.19-2.56
  const ink=0xc05328,ochre=0xffb14c,mat=near?b.relief:b.metal
  const box=(u,h,d,w,H,D,c,m=mat)=>f.box(x+u,h,v+d,w,H,D,c,m)
  const at=(u,y,d)=>f.at(x+u,y,v+d)
  // Box-section truss in a vertical plane parallel to the boom.
  function link(u,y,d,Y,D,w,c){
    const l=Math.hypot(d-D,Y-y)
    const h=w*(d-D)/l*.5,k=w*(Y-y)/l*.5
    const side=sign=>[at(u+w*sign*.5,y+h,d+k),at(u+w*sign*.5,y-h,d-k),
      at(u+w*sign*.5,Y-h,D-k),at(u+w*sign*.5,Y+h,D+k)]
    const a=side(-1),q=side(1)
    mat.quad(...a,c)
    mat.quad(...q,c,undefined,.78)
    if(w>.11)for(const i of [1,3]){
      const j=(i+1)%4
      mat.quad(a[i],a[j],q[j],q[i],c,undefined,.55)
    }
  }
  const drop=13.81+(ship.seed%4)*1.36
  if(!near){
    box(0,19.11,0,2.86,3.63,2.77,ink)
    box(0,20.62,-6.51,3.51,3.64,4.29,iron)
    box(0,20.65,-6.53,3.58,.71,4.34,warn)
    box(-1.83,19.07,1.48,2.18,2.96,2.53,ink)
    box(-1.83,19.24,1.47,2.27,1.68,2.6,0x365669)
    box(-1.83,20.62,1.47,2.46,.27,2.83,white)
    for(const s of sides){
      const u=s*1.3
      for(const h of [21.07,23.01])box(u,h,7.5,.46,.39,32,ink)
      for(let i=0;i<16;i++){
        const d=i*2-8.5
        link(u,i%2?23:21,d,i%2?21:23,d+2,.22,ochre)
      }
      link(u,23,-3.1,30,.32,.44,ink)
      link(u,23,3.8,30,.32,.44,ink)
      for(const j of [-8,13,23])link(u,30,.32,23,j,.105,steel)
      box(u,30.44,.32,.284,.38,.28,0xff391b,b.lights)
      for(const j of [1.8,21.1]){
        box(u,20.77,j,.86,.28,.94,tar)
        box(u,20.58,j,.77,.16,.84,blue,b.lights)
      }
    }
    for(let j=-8;j<=23;j+=3.1)box(0,22.99,j,2.61,.21,.22,ink)
    box(0,30.13,.32,3.12,.41,.65,ink)
    box(0,21.03,drop,4.24,.78,2.69,iron)
    box(0,18.94,drop,6.11,.43,2.57,warn)
    for(const dir of sides)for(const side of sides){
      box(dir*1.67,19.89,drop+side,.079,1.79,.078,tar)
    }
    container(b,f,x,16.04,v+drop,8+ship.seed%10)
    b.halo(at(-1.5,30.53,.33),4.1,0xff561f,.87)
    b.halo(at(-1.31,20.57,1.82),4.61,blue,.76)
    b.spill(at(0,19.4,.71),33,0xb6d7ff,1.22)
    return
  }
  for(const s of sides){
    const u=s*1.92
    for(let j=0;j<4;j++){
      link(u,1.29+3.21*j,-1.46,4.5+3.21*j,1.46,.153,ink)
      link(u,1.29+3.21*j,1.46,4.5+3.21*j,-1.46,.153,ink)
    }
    for(const d of [-1.46,1.46]){
      box(u,.62,d,1.02,1.26,.93,iron)
      for(let i=0;i<3;i++)box(u,.24+i*.39,d,1.04,.16,.95,warn)
    }
    box(u,15.34,-2.18,.81,.23,.52,gold,b.lights)
    hardware(b,f,x,16.04,v+drop,8+ship.seed%10,s,s)
    box(s*.43,7.59,-1.86,.085,15,.09,iron)
    box(s*1.3,21.91,7.5,.126,.11,32.03,white)
  }
  for(let i=0;i<5;i++)box(-2.99,19.26,.26+i*.61,.095,1.69,.07,white)
  for(let h=.35;h<15;h+=.38)box(0,h,-1.84,.89,.058,.072,steel)
  for(let u=-2.55;u<2.64;u+=1.03)box(u,15.66,-2.61,.072,1.24,.076,warn)
  for(const h of [15.77,16.22])box(0,h,-2.61,5.16,.067,.061,warn)
}

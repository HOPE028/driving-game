// Loaded only when the driver requests Monaco's full city.
import {Batch} from './scenery.js'
import {createGardens} from './monaco-gardens.js'
import {createArchitecture} from './monaco-architecture.js'
import {lighting} from './monaco-light.js'
import {portier,overlook} from './monaco-portier.js'
import {hills} from './monaco-hills.js'
import {cityCamera} from './monaco-post.js'
import {harbourWater} from './monaco-water.js'
import {tireSpray} from './monaco-spray.js'
import {yacht,moorings} from './monaco-yachts.js'
import {spectator,seatBanks,walkingMotion,footShadows} from './monaco-spectators.js'
import {loadImages} from './monaco-textures.js'
import * as T from 'three'

const steel=0x667481,alloy=0xdce0df,navy=0x1b3048,red=0xe51332,stone=0xebdfbc
const sides=[-1,1]

// The front lobes follow the exact collision plane. The corrugations,
// folded rear lip and posts occupy the pavement behind the barrier.
function rail(b,{a,c,d,f,side,strip,wall,fence,i,tunnel,point,block}){
  if(wall){
    strip(b.props,d,f,-.05,d,f,1.12,tunnel?0x76695d:0xbab7af)
    strip(b.props,d,f,1.12,d+.44,f+.44,1.12,0xf0eee5)
    strip(b.props,d+.44,f+.44,1.12,d+.44,f+.44,-.04,0x868784)
    strip(b.props,d-.01,f-.01,.07,d-.01,f-.01,.2,0x41474e)
    if(i%3===0)block(b,a,side*d,.55,0,.027,1.11,.034,0x444042)
    return
  }
  const light=.86-.16*side*(-a.nx-.7*a.nz)
  for(let k=0;k<3;k++){
    const y=.03+.29*k
    let start=.088,h=y
    for(const [u,v,tint] of [[.056,.081,.5],[.011,.122,.8],[0,.162,1],[.005,.193,.89],[.088,.29,1.16]]){
      strip(b.metal,d+start,f+start,h,d+u,f+u,y+v,0xffffff,[i/2,k/3,(i+1)/2,k/3+.01],light*tint)
      h=y+v;start=u
    }
  }
  strip(b.props,d+.088,f+.088,.9,d+.26,f+.26,.9,alloy)
  strip(b.props,d+.23,f+.23,.9,d+.23,f+.23,.03,0x6d7375)
  if(i%2)return
  const x=side*(d+.17),ht=fence?3.46:1.06
  block(b,a,x,ht/2,0,.115,ht,.124,steel)
  for(let k=0;k<3;k++)block(b,a,side*d,.19+.29*k,0,.04,.058,.059,0x737777)
  if(fence){
    const top=point(a,x-side*.56,4),low=point(a,x,3.42)
    beam(b.props,low,top,.063,steel)
    block(b,a,x,1.37,0,.15,.16,.15,alloy)
    block(b,a,x,3.38,0,.15,.14,.15,alloy)
  }else if(i%8===(side===1?0:4)){
    block(b,a,x,1.13,0,.17,.47,.11,alloy)
    block(b,a,x,1.16,.06,.154,.224,.026,0xff7f22)
  }
}

// A four-sided diagonal steel spar with lit upper and shaded lower faces.
function beam(batch,a,c,r,tint){
  const dx=c[0]-a[0],dy=c[1]-a[1],dz=c[2]-a[2]
  const d=Math.hypot(dx,dz),l=Math.hypot(dx,dy,dz)
  const u=d?dz*r/d:r,v=d?-dx*r/d:0
  const corner=([x,y,z],i,j)=>[x+u*i+v*dy/l*j,y+r*d/l*j,z+v*i-u*dy/l*j]
  const ring=p=>[corner(p,1,1),corner(p,-1,1),corner(p,-1,-1),corner(p,1,-1)]
  const A=ring(a),B=ring(c)
  for(let i=0;i<4;i++){
    const j=(i+1)%4
    batch.quad(A[i],A[j],B[j],B[i],tint,undefined,[1.18,.84,.53,.71][i])
  }
}

function balcony(b,p,side,k,{point,block}){
  const target={props:b.relief,occluders:b.occluders}
  const box=(x,y,z,w,h,d,color)=>block(target,p,3+side*x,3*k+y,z,w,h,d,color)
  for(const y of [.51,1.19])box(10.9,y,0,.083,.072,56,navy)
  for(let j=-27;j<28;j+=2)box(10.9,.69,j,.088,1.13,.095,alloy)
  for(let j=-26;j<28;j+=4){
    if((j+2*k)%6===0)continue
    const awning=(k+j)%3===0?0x196472:0xe4c292
    const at=(x,y,z)=>point(p,3+side*x,3*k+y,j+z)
    for(let i=0;i<8;i++){
      const a=.46*i-1.84,z=a+.46,col=i%2?0xfff9e9:awning
      b.relief.quad(at(9.63,2.75,a),at(9.63,2.75,z),at(11.3,2.33,z),at(11.3,2.33,a),col)
      b.relief.quad(at(11.3,2.33,a),at(11.3,2.33,z),at(11.3,2.15,z),at(11.3,2.15,a),col,undefined,.83)
    }
    if(k%2)continue
    box(10.91,.82,j,.48,.37,2.31,0xb15c40)
    box(10.91,1.08,j,.56,.29,2.33,0x458337)
    for(let t=-1;t<=1;t++)box(11.12,1.26,j+t*.72,.24,.27,.48,t?red:stone)
  }
}

// Keep the service hardware in the near detail batch. Recess it behind
// the barrier line, including the little brass fittings on the hose reels.
function galleryDetails(b,{point,block}){
  const panel={props:b.relief,occluders:b.occluders}
  for(const [i,p] of b.track.centerline.entries()){
    if(p.s<=1610||p.s>=1758||i%3)continue
    // Deep sills, pier caps and the two conduits along the open gallery.
    block(panel,p,-6.63,4.77,0,.81,.32,1.56,0xb2a28e)
    block(panel,p,-6.63,1.29,0,.69,.36,1.44,0x938579)
    block(panel,p,-6.39,1.78,0,.12,.44,.18,0x4d5353)
    for(const y of [1.68,1.86])block(panel,p,-6.32,y,0,.044,.096,.13,0xffe296)
    // Straights use longer segments than bends. Anchor each span to the
    // actual next pier even where the curve starts halfway along a bay.
    const q=b.track.centerline[i+3]
    for(const h of [1.29,1.56])beam(b.relief,point(p,-6.88,h),point(q,-6.88,h),.039,steel)
    for(const shift of [-.67,.67]){
      block(panel,p,-6.88,1.44,shift,.14,.44,.09,steel)
      for(const h of [1.29,1.56])block(panel,p,-6.81,h,shift,.047,.094,.095,alloy)
    }
  }
  for(let s=1534.5;s<1781;s+=36){
    const p=b.track.sample(s)
    const box=(x,y,z,w,h,d,c)=>block(panel,p,x,y,z,w,h,d,c)
    // Fire cabinet with a painted frame, glass cover and coiled hose.
    box(6.55,2.34,0,.148,1.94,1.14,0x472e2d)
    box(6.48,2.34,0,.085,1.84,1.06,0xc73024)
    box(6.43,2.33,0,.046,1.39,.87,0x292930)
    for(const r of [.29,.222,.158,.094]){
      const at=i=>point(p,6.396,2.51+r*Math.sin(i*Math.PI/8),r*Math.cos(i*Math.PI/8))
      for(let i=0;i<16;i++)beam(b.relief,at(i),at(i+1),.032,0xe63019)
    }
    box(6.39,2.51,0,.05,.127,.127,alloy)
    box(6.388,1.91,.113,.054,.14,.36,0xd2a04a)
    box(6.403,2.31,.49,.072,.22,.041,alloy)
    for(const y of [1.56,3.12])box(6.42,y,-.49,.044,.15,.061,steel)
    // Luminous evacuation chevron. Its two strips share the lamp shade
    // and colour treatment of the ceiling fixtures.
    box(6.52,3.86,0,.19,.61,1.14,navy)
    const at=(y,z)=>point(p,6.406,3.86+y,z)
    b.gallery.quad(at(-.235,-.49),at(-.235,.49),at(.235,.49),at(.235,-.49),0x0ecc81,[s,7.1,s+1,7.2])
    const toward=s<1650?1:-1
    for(const side of sides){
      const a=(y,z)=>point(p,6.39,3.86+side*y,toward*z)
      b.gallery.quad(a(0,-.14),a(.18,-.32),a(.18,-.15),a(0,.04),0xfff6e4,[s,7.1,s+1,7.2])
      b.gallery.quad(a(0,.14),a(.18,-.04),a(.18,.13),a(0,.32),0xfff6e4,[s,7.1,s+1,7.2])
    }
  }
}

// Build the two floors behind the pit wall. The sun can reach under the
// awnings, and the upper windows let the driver see past the mullions.
function pitLane(b,{point,block,panel,crowd}){
  const grid=b.track.sample(0)
  const glass=b.club
  const furniture={props:b.relief,occluders:b.occluders}
  const white=0xefefeb,black=0x131923
  block(b,grid,17.56,3.58,0,4.89,.32,151,white)
  block(b,grid,17.87,.016,0,4.52,.073,151,0x7d8185)
  for(const end of sides)block(b,grid,17.95,3,end*75,4.15,6,.49,white)
  for(let i=-9;i<=9;i++){
    const z=i*7.9
    const box=(x,y,v,w,h,d,c)=>block(furniture,grid,x,y,z+v,w,h,d,c)
    const kit=[red,0xe19727,0x24639a,0x12a897,0x34364e][(i+9)%5]
    const closed=i%4===0
    block(b,grid,17.89,3,z+3.91,4.27,6,.19,0xb6c1c7)
    block(b,grid,19.93,1.71,z,.16,3.4,7.75,navy)
    block(b,grid,19.93,4.84,z,.16,2.2,7.75,0x4f6673)
    // A partially rolled shutter and a dark recess behind the header.
    box(15.74,2.91,0,.22,.99,7.1,black)
    panel(b,i%2?'velocity':'garage',grid,15.59,2.91,z,6.61,.94,Math.PI/2)
    box(15.68,2.4,0,.34,.08,6.93,kit)
    if(closed){
      block(b,grid,16.11,1.32,z,.14,2.65,7.47,0x5d656a)
      for(let j=1;j<=17;j++)box(16.03,.133*j,0,.068,.035,7.38,0x343e45)
    }else{
      // Back benches with segmented cupboards and hanging displays.
      box(19.41,.51,0,.91,.94,7.56,kit)
      box(19.36,1.03,0,1.08,.108,7.59,alloy)
      for(let j=-3;j<=3;j++){
        box(18.94,.52,j,.05,.87,.045,navy)
        box(18.88,.86,j+.33,.06,.062,.42,alloy)
      }
      for(const side of sides){
        box(19.65,2.1,side*2.28,.19,1.19,2.05,black)
        box(19.54,2.1,side*2.28,.07,.97,1.86,0x204561)
        for(let k=0;k<6;k++)box(19.49,1.78+.136*k,side*2.28,.037,.044,
          .6+Math.sin(k*i+side)*.41,k%2?0x5eacd6:0x61d5be)
        box(17.71,3.27,side*2.35,3.4,.14,.17,0xfff0ca)
      }
    }
    // A counter, narrow downlights and a second line of guests behind
    // individually sloped, blue-tinted panes.
    box(16.77,4.16,0,.38,.85,7.32,kit)
    box(16.77,4.61,0,.66,.091,7.42,0x372f32)
    for(const side of sides){
      box(18.17,5.94,side*1.93,.22,.09,3.18,0xffefce)
      box(19.76,5.1,side*1.93,.083,1.22,1.55,0xc09a68)
    }
    const [x,,Z]=point(grid,0,0,z)
    crowd.row({...grid,x,z:Z},1,17.52,3.75,i%3?4.84:2.92)
    const pane=(u,v)=>point(grid,15.91-.27*v,3.72+v*2.29,z+u)
    const width=7.9/5
    for(let j=0;j<5;j++){
      const a=(j-2.5)*width,c=a+width
      glass.quad(pane(a,0),pane(c,0),pane(c,1),pane(a,1))
      beam(b.relief,pane(a,0),pane(a,1),.043,navy)
      beam(b.relief,pane(a,.7),pane(c,.7),.028,steel)
    }
    for(const y of [.016,.989])beam(b.relief,pane(-3.95,y),pane(3.95,y),.062,black)
    // Steel parapet around the spectator terrace.
    for(const y of [7.11,7.46])box(14.22,y,0,.064,.069,7.9,alloy)
    for(let j=0;j<5;j++)box(14.22,7.16,(j-2)*width,.055,.68,.061,steel)
  }
}

function dress(b,{point,frame,block,panel,randomSequence,gardens,city,crowd}){
  const {sample}=b.track,random=randomSequence(996)
  hills(b,{city,frame})
  portier(b,{point,frame,block,randomSequence,gardens,city,crowd,beam})
  overlook(b,{point,block,crowd,beam,gardens})
  const props=b.props
  // Trussed backing for each gantry. Mark out the top catwalk, ladders,
  // bolt plates and the signal heads on the start straight.
  for(const s of [28,164,442,851,1046,1212,1396,2033,2323,2510,2880,2991]){
    const p=sample(s),w=s===28?10.75:Math.max(p.left,p.right)+.91
    const y=s===28?9.17:7.56,x=s===28?-.8:0
    const at=(u,h,z)=>point(p,x+u,y+h,z)
    const n=Math.ceil(w*1.45),step=2*w/n
    for(const sign of sides){
      const z=sign*.38
      for(const h of [.06,.83])beam(props,at(-w,h,z),at(w,h,z),.037,steel)
      for(let i=0;i<n;i++){
        const a=-w+i*step
        beam(props,at(a,.06,z),at(a+step,.83,z),.036,alloy)
        beam(props,at(a,.83,z),at(a+step,.06,z),.038,steel)
      }
      for(let j=0;j<14;j++)block(b,p,x+sign*(w-.32),.3+j*.35,.4,.59,.063,.074,alloy)
      for(const h of [.1,.84])beam(props,at(sign*w,h,-.38),at(sign*w,h,.38),.046,steel)
    }
  }
  pitLane(b,{point,block,panel,crowd})
  // Equipment cases and the pit-wall timing stands.
  const grid=sample(0)
  for(let i=-9;i<=9;i++){
    const z=7.9*i
    for(const side of sides){
      block(b,grid,15.36,1.6,z+side*3.54,1.09,3.22,.23,alloy)
      block(b,grid,15.24,1.36,z+side*3.48,1.2,.23,.28,red)
      block(b,grid,14.96,3.34,z+side*1.67,.74,.09,2.92,0xffefbb)
    }
    for(const dz of [-2.47,2.41]){
      block(b,grid,14.55,.59,z+dz,1.08,1.14,1.46,i%2?red:steel)
      for(let j=0;j<4;j++)block(b,grid,13.992,.32+.21*j,z+dz,.056,.043,1.3,navy)
      block(b,grid,14.55,1.2,z+dz,1.12,.1,1.51,navy)
    }
    if(i%3!==0)continue
    block(b,grid,10.58,2.71,z,2.45,.136,5.4,navy)
    for(const dz of [-2.53,2.53])block(b,grid,10.67,1.42,z+dz,.128,2.84,.128,steel)
    for(let j=-2;j<=2;j++){
      block(b,grid,10.15,1.72,z+j*.96,.14,.52,.84,0x1e293a)
      for(let t=0;t<4;t++)block(b,grid,10.06,1.57+.094*t,z+j*.96,.054,.04,.31+random()*.42,t===1?0x96e7ce:0x62849d)
    }
  }
  // Hotel tunnel service conduit, suspended fluorescent housings, and
  // illuminated ventilation slats give the inner wall depth at speed.
  galleryDetails(b,{point,block})
  for(let s=1512;s<1789;s+=3){
    const p=sample(s),q=sample(s+3)
    for(const side of sides){
      for(const x of [1.84,3.67,4.93]){
        beam(props,point(p,side*x,5.92),point(q,side*x,5.92),.052,0x857664)
      }
      if((s-1512)%12===0)block(b,p,side*3.38,5.82,0,3.47,.082,.15,steel)
    }
    if(s%9===0){
      block(b,p,6.5,3.11,0,.13,1.48,2.31,0x4b4641)
      for(let k=0;k<7;k++)block(b,p,6.414,2.56+k*.18,0,.083,.07,2.26,0xbfa785)
    }
  }
  // Terraces facing the sea and the Casino gardens.
  for(const s of [309,353,401,445,514,551,590,614,663,691,725,817,843,892,932,1015,1055,1842,1882,1913,1951,2001,2232,2293]){
    const p=sample(s)
    gardens.tree(p,p.right+3.74,0,7.6+4*random(),3)
  }
  // The city attaches its shaders after packing. They read UVs even on
  // untextured materials, e.g. the tunnel lights and shop windows.
  for(const batch of Object.values(b))if(batch instanceof Batch)batch.shaderInputs=true
  b.berths.identify(b)
}

const tiles={hills:1100,pier:53,relief:78,quay:90,props:101,metal:112,club:100}
const tileSize=key=>tiles[key]??210

export async function loadMaxMap(progress){
  const images=await loadImages(progress)
  function textures(){
    const maps={}
    for(const [key,image] of Object.entries(images)){
      const tex=maps[key]=new T.Texture(image)
      tex.name='Monaco · '+key
      if(key!=='aggregate'&&key!=='cutout')tex.colorSpace=T.SRGBColorSpace
      tex.wrapS=T.RepeatWrapping
      if(key!=='sky')tex.wrapT=T.RepeatWrapping
      tex.anisotropy=key==='sky'?1:key==='asphalt'||key==='aggregate'?8:4
      tex.needsUpdate=true
    }
    return maps
  }
  return {tileSize,rail,spectator,seatBanks,walkingMotion,footShadows,createGardens,createArchitecture,
    dress,lighting,balcony,yacht,moorings,harbourWater,cityCamera,tireSpray,textures}
}

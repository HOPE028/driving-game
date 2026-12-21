import {both,tau,slate,glass,coal,iron,brass,ice,gold} from './gotham-masonry.js'
import {poster} from './gotham-posters.js'
import {cladding,lunette} from './gotham-ornament.js'

const shell=0xd2dbe0,alloy=0x748599,blue=0x154773,cyan=0x53ddff,red=0xff3927,yellow=0xffbb27
const mint=0x57e5bf,midnight=0x112233

// A flared glazed cab sits on a tapering service shaft, above the
// octagonal operations room. Align both gallery rails to the same facets.
function control(s){
  const {near,far,box,lit,drum,solid}=s
  const n=far?8:16
  if(!near){
    drum(0,0,11,5.67,38,alloy,3.88,n)
    drum(0,37.86,11,4.02,6.16,alloy,9.41,n)
    drum(0,43.89,11,9.53,1.49,iron,9.41,n)
    drum(0,45.36,11,8.07,2.56,blue,8.07,n)
    drum(0,47.92,11,10.76,.65,shell,10.76,n)
    drum(0,48.55,11,7.81,5.49,0x5896a4,9.44,n,lit)
    drum(0,54,11,10.5,.92,iron,10.5,n)
    drum(0,54.92,11,9.32,1.83,alloy,4.21,n)
    drum(0,56.67,11,1.13,1.45,slate,1.13,8)
    s.dome(0,58,11,2.22,2.24,shell,4)
    for(const k of both){
      box(k*5,58.47,11,.26,7.04,.26,coal)
      box(k*5,62.16,11,.41,.48,.41,red,lit)
    }
    if(far)return
    solid(0,11,9.43,9.43,54,36)
    box(0,4.19,11,17.93,8.38,18,alloy)
    solid(0,11,17.93,18,8.39)
    box(0,8.62,11,18.79,.66,18.94,iron)
    box(0,1.1,11,18.47,2.2,18.54,iron)
    box(0,7.29,1.49,13.21,1.37,1.22,midnight)
    s.sign(0,7.29,.832,12.66)
    for(const k of both){
      s.halo(k*5,62.16,11,4.7,red)
      s.glow(k*6,6,0,15,cyan,.85)
      s.glow(k*6,6,22,17,ice,.77)
    }
    return
  }
  cladding(s,0,0,11,5.71,3.92,38,16,0xbcc5d4)
  for(let i=0;i<16;i++){
    const a=i*tau/16,X=Math.sin(a),Z=-Math.cos(a)
    s.beam([X*5.44,8.95,11+Z*5.44],[X*4.04,37.9,11+Z*4.04],.35,i%2?slate:shell)
    if(i%4===0)s.beam([X*5.68,9.1,11+Z*5.68],[X*4.28,37.37,11+Z*4.28],.14,cyan,lit)
    s.beam([X*7.85,48.54,11+Z*7.85],[X*9.48,54.05,11+Z*9.48],.31,iron)
    box(X*10.39,49.21,11+Z*10.39,.11,1.32,.11,alloy)
    const b=a+Math.PI/16
    const panel=(x,y,r)=>s.at(Math.sin(x)*r,y,11-Math.cos(x)*r)
    const next=a+tau/16
    s.b.posters.quad(panel(a,48.61,7.91),panel(next,48.61,7.91),
      panel(next,53.93,9.53),panel(a,53.93,9.53),shell,poster(i%5?'twilight':'hearth'),1.62)
    s.beam([6.61*X,41,11+6.61*Z],[9.61*X,43.88,11+9.61*Z],.28,slate)
    s.beam([8.07*X,46,11+8.07*Z],[10.16*X,47.98,11+10.16*Z],.26,alloy)
    const t=s.wing(8*Math.sin(b),11-8*Math.cos(b),3.16,.46,b)
    t.wall(0,46.64,.06,2.6,1.73,i%4?gold:ice,lit,.77)
  }
  for(const h of [49.28,49.88])drum(0,h,11,10.4,.086,alloy,10.398,16)
  for(const [y,r] of [[38,4.21],[39,5.33],[43,8.93],[45.23,9.54],[47.76,10.37],[53.93,10.46]]){
    drum(0,y,11,r,.18,y>45?cyan:iron,r-.006,16,y>45?lit:s.body)
  }
  const base=s.wing(0,11,17.93,18)
  for(const f of [base,base.flank(0),base.flank(-1),base.flank(1)]){
    f.stone(0,5.24,-.04,f.w,6.08,0xc0cddd)
    for(let i=-2;i<=2;i++){
      if(i===0&&f===base){
        f.doors(0,0,-.53,3.03,iron,ice)
        f.art('aerodrome',0,5.38,-.17,3.29,1.65)
      }else{
        f.art((i+(f===base))%3?'twilight':'hearth',3.42*i,4.21,-.13,3.12,3.64,1.4)
        f.box(i*3.42,2.33,-.24,3.38,.17,.63,iron)
        f.box(i*3.42,4.38,-.21,.091,3.78,.11,iron)
      }
      f.box(i*3.42+1.68,4.14,-.21,.29,8.23,.41,alloy)
    }
    f.box(0,6.32,-.32,18.32,.3,.86,slate)
    f.box(0,6.23,-.79,16.73,.11,.084,cyan,lit)
  }
}

// Stainless luggage carts nested between the numbered drop-off doors.
function luggage(s,u){
  const {box,lit}=s
  const v=-4.07
  if(!s.near){
    box(u,.23,v,3.66,.16,1.02,slate)
    s.solid(u,v,3.66,1.05,1.23,0)
    return
  }
  for(let j=0;j<6;j++){
    const x=u-1.32+j*.51
    for(const k of both){
      box(x,.84,v+.34*k,.037,1.13,.04,shell)
      box(x-.21,.4,v+.34*k,.53,.052,.052,alloy)
      box(x,.21,v+k*.36,.16,.21,.16,coal)
    }
    box(x,1.39,v,.092,.087,.8,cyan)
    box(x,1.08,v,.044,.38,.71,alloy)
    box(x-.033,1.08,v,.028,.17,.62,blue)
    s.wall(x,1.08,v-.38,.06,.15,ice,lit)
  }
}

// The terminal roof is a pair of cantilevered shells. Sample one curve
// for the glass, the roof, the ribs and the fascia to avoid light leaks.
const vault=x=>15.48+6.21*(x/58)**2+2.81*Math.cos(x*.135)
function terminalRoof(s,f,X,Y){
  const {body,lit}=s
  const h=vault(X),H=vault(Y)
  const u=(X+Y)*.5
  const setback=(x)=>-4.4-7.85*(Math.abs(x)/58)**1.4
  const p=(x,y,v)=>f.at(x,y,v)
  if(!s.near){
    body.quad(p(X,h,-.1),p(X,h,setback(X)),p(Y,H,setback(Y)),p(Y,H,-.1),shell)
    body.quad(p(X,h,-.1),p(X,h,33.52),p(Y,H,33.52),p(Y,H,-.1),alloy)
    const a=p(X,h,setback(X)),b=p(Y,H,setback(Y))
    body.quad(a,b,p(Y,H-.96,setback(Y)),p(X,h-.96,setback(X)),shell)
    body.quad(p(X,h-.88,-.05),p(X,h-.96,setback(X)),p(Y,H-.96,setback(Y)),p(Y,H-.88,-.05),0x9bafbc)
    lit.quad(p(X,h-.58,setback(X)-.058),p(Y,H-.58,setback(Y)-.058),
      p(Y,H-.75,setback(Y)-.058),p(X,h-.75,setback(X)-.058),cyan)
    body.quad(p(X,5.5,0),p(Y,5.5,0),p(Y,H-.86,0),p(X,h-.86,0),midnight)
    f.box(X,2.92,-.11,.61,5.88,.91,alloy)
    f.box(X,5.88,-.11,.42,.56,1.06,bronzeBlue)
    f.beam([X,5.97,-.11],[X,h-.93,-.11],.25,alloy,body,.64)
    return
  }
  const top=Math.min(h,H)-1.05
  const glassPanel=(mat,z,tint,uv)=>{
    mat.quad(p(X+.12,6.1,z),p(Y-.12,6.1,z),p(Y-.12,H-1.05,z),p(X+.12,h-1.05,z),tint,uv,1.25)
  }
  glassPanel(s.b.posters,-.092,0xffffff,poster(Math.round(X*4)%5?'twilight':'hearth'))
  if(s.b.panes)glassPanel(s.b.panes,-.131,0xb2daf8)
  f.beam([X,6.15,-.53],[u,top,-.53],.13,alloy)
  f.beam([Y,6.15,-.53],[u,top,-.53],.13,alloy)
  for(let i=0;i<2;i++)f.box(u,7.79+i*2.22,-.235,Y-X,.118,.31,iron)
  f.box(u,(6.1+top)/2,-.177,.112,top-6.06,.15,iron)
  f.box(X,h+.12,16.5,.24,.26,34,slate)
  f.box(X,h-1.11,setback(X)*.46,.18,.48,-setback(X)*.9,bronzeBlue)
  if(s.max)for(let i=0;i<4;i++){
    const a=(i+.5)/4,x=X+(Y-X)*a,y=h+(H-h)*a
    f.box(x,y+.019,(33.52+setback(x))*.5,.043,.08,33.38-setback(x),shell)
  }
}

const bronzeBlue=0x345273
function terminal(s){
  const {w,d,near,box,solid,lit}=s
  const n=28,bay=w/n
  if(!near){
    solid(0,d/2,w,d,14.3,11.5)
    box(0,2.83,d/2,w,5.68,d,iron)
    box(0,5.67,d/2,w+.53,.59,d+2.19,shell)
    box(0,5.41,d/2,w+.58,.086,d+2.24,cyan,lit)
    // Parallel arrivals lanes between the terminal and the island.
    s.ground(0,-12.54,w+2.18,15.4,0x3e4655,.089)
    for(const k of both){
      const f=s.flank(k)
      const h=vault(w/2)
      f.box(0,h*.5,.22,d,h,.44,midnight)
      f.box(0,h-.45,.26,d+24.51,.89,.75,shell)
      for(const i of [-1,0,1])f.glow(i*23,9,-1.06,20,ice,.86)
    }
  }
  for(const f of [s,s.flank(0)]){
    const front=f===s
    for(let i=0;i<n;i++){
      const x=(i-n/2)*bay
      terminalRoof(s,f,x,x+bay)
      const u=x+bay/2
      if(!near){
        f.wall(u,2.64,-.075,bay-.31,4.86,glass)
        if(i%3===1)f.glow(u,3.36,-1.36,16,i%2?ice:gold,.9)
        continue
      }
      const door=front?[2,8,13,14,19,25].includes(i):i%7===3
      if(door){
        f.doors(u,0,-.29,bay-.84,iron,ice)
        f.box(u,4.08,-.9,bay,.24,1.82,alloy)
        f.box(u,3.91,-1.24,bay-.51,.11,.24,ice,lit)
      }else{
        f.art(i%5===0?'hearth':'twilight',u,2.64,-.123,bay-.53,4.88,1.34)
        f.box(u,2.66,-.195,.16,5.26,.12,alloy)
        for(const y of [1.22,1.49,3.88])f.wall(u,y,-.286,bay-.17,.093,y===1.49?cyan:iron)
      }
      f.box(x,2.72,-.58,.11,4.94,.11,shell)
    }
    if(!near){
      f.box(0,11.96,-1.06,28,3.81,1.2,midnight)
      f.sign(0,11.96,-1.76,26.5)
    }else{
      for(const a of [-1,1]){
        f.box(0,11.96+1.72*a,-1.76,27.54,.11,.11,brass)
        f.art('aerodrome',a*18.5,10.43,-.74,6.97,3.49,1.31)
      }
    }
  }
  for(const k of both){
    const f=s.flank(k)
    if(near)for(let i=0;i<12;i++){
      const n=d/12,u=-d/2+n*(i+.5)
      for(let j=0;j<3;j++){
        const y=3.93+6.77*j
        f.art((j+i)%3?'twilight':'hearth',u,y,-.079,n-.47,6.44,1.04)
        f.box(u,y+3.34,-.11,n,.28,.51,alloy)
        f.box(u,y,-.161,.12,6.46,.091,iron)
      }
      f.box(u-n/2,10.54,-.21,.43,21.08,.68,alloy)
      if(i%3===1)f.box(u-n/2,7.2,-.61,.13,13.94,.11,ice,lit)
    }
    // Flower-shaped steel bents hold curved ends clear of the road.
    for(const x of [44,54]){
      const u=x*k,h=vault(x)
      if(!near){
        s.beam([u,0,-2.84],[u,h-.77,-9.19],.86,shell,s.body,.92)
        s.beam([u,5,-4.17],[u,h-.73,-1.12],.74,shell,s.body,.72)
        solid(u,-3.21,1.01,1.71,5,0)
      }
    }
    // Two roofed pedestrian bridges connect the apron gate rooms.
    const gate=s.wing(34*k,d+5,10,10)
    if(!near){
      gate.box(0,4.03,5,9.41,4.25,10,alloy)
      gate.box(0,6.41,5,10,.62,10,shell)
      gate.box(0,3.06,8.83,11.31,6.12,4.11,blue)
      gate.solid(0,8.47,11.31,4.87,6.12)
      gate.glow(0,4,12,14,cyan)
    }else{
      gate.flank(0).art('aerodrome',0,3.55,-1,6.66,3.33)
      for(const a of both)gate.flank(a).art('twilight',0,4.6,.19,8.45,2.7)
    }
  }
  for(const k of both)for(const offset of [6.31,30.76])luggage(s,k*offset)
  for(let j=-1;j<=1;j++){
    const u=j*25
    if(!near){
      box(u,5.48,-6.21,24.62,.51,6.14,shell)
      box(u,5.35,-9.36,24.62,.25,.23,cyan,lit)
      box(u,4.56,-9.47,12.1,1.98,.36,midnight)
      for(const k of both){
        box(u+k*9.8,2.53,-6.7,.43,5.09,.43,alloy)
        solid(u+k*9.8,-6.7,.52,.52,5.48,0)
      }
      s.glow(u,4.5,-9.86,16,ice,.82)
    }else{
      for(const k of both){
        const a=u+9.8*k
        s.beam([a,3.84,-6.7],[a-2.51,5.27,-6.7],.21,alloy)
        s.beam([a,3.84,-6.7],[a+2.51,5.27,-6.7],.21,alloy)
        box(a,2.43,-6.98,.12,4.59,.086,cyan,lit)
        for(let i=0;i<2;i++)box(u+k*(2.96+6.59*i),5.13,-8.3,3.49,.086,.18,ice,lit)
      }
      const [a,b,c,e]=poster('gates')
      const top=e-(e-b)*(j+1)/3
      s.f.wall(s.b.posters,u,4.56,-9.72,11.71,1.81,[a,top-(e-b)/3,c,top],0xffffff,1.13)
    }
  }
  // Lit flight information totems face the car as it pulls in.
  for(const k of both){
    const x=k*13.24
    if(!near){
      box(x,1.74,-7.37,1.94,3.48,.79,midnight)
      solid(x,-7.37,1.94,.79,3.48)
      s.glow(x,2,-8.1,7,cyan,.72)
    }else{
      box(x,.26,-7.37,2.32,.51,1.05,slate)
      box(x,3.61,-7.37,2.11,.18,.95,alloy)
      s.art('aerodrome',x,2.93,-7.79,1.61,.81,1.17)
      for(let i=0;i<8;i++){
        const y=2.29-i*.208
        s.wall(x-.24,y,-7.81,.69,.029,i%4?ice:yellow,lit)
        s.wall(x+.48,y,-7.81,.34,.029,i%5?mint:red,lit)
      }
    }
  }
  if(near){
    for(const v of [-9.89,-18.79])s.ground(0,v,w,.13,yellow,.119,s.body)
    for(let i=-7;i<=7;i++)s.ground(i*7.6,-14.38,3.84,.13,shell,.121,s.body)
    for(const i of [-1,1])for(let a=-5;a<=5;a++)s.ground(i*36.28+a*.59,-14.38,.29,8.28,shell,.135,s.body)
  }
}

// Cross-sections of a short-haul twin jet, measured from its nose.
// Keep the silhouette and all three gear assemblies in the street mesh.
function airliner(s,start){
  const {body,near,lit,box,at}=s
  const n=24
  if(!near&&s.b.contact){
    const shade=(u,v,width,depth,power)=>{
      const p=(x,z)=>at(u+width*x/2,.143,start+v+depth*z/2)
      s.b.contact.quad(p(-1,-1),p(1,-1),p(1,1),p(-1,1),0xffffff,[-1,-1,1,1],power)
    }
    shade(0,16.52,8.84,38,.56)
    shade(0,16.48,35.84,14,.38)
    for(const k of both){
      shade(k*5.67,13.37,4.47,6.24,.46)
      shade(k*2.71,15.36,2.08,2.48,.84)
    }
    shade(0,4,1.92,1.83,.8)
  }
  const sections=[[0,3.68,.1],[.42,3.84,.71],[1.48,4.01,1.24],[3.53,4.31,1.69],
    [5.74,4.42,1.81],[25,4.42,1.81],[27,4.51,1.72],[30.9,4.87,1.28],[34.6,5.37,.73],[36,5.55,.19]]
  const ring=([v,h,r],a,extra=0)=>at((r+extra)*Math.sin(a),h+(r+extra)*Math.cos(a),start+v)
  for(let j=1;j<sections.length;j++){
    const p=sections[j-1],q=sections[j]
    if(!near)for(let i=0;i<n;i++){
      const a=tau*i/n,c=tau*(i+1)/n
      const color=i>=8&&i<=15?blue:shell
      body.quad(ring(p,a),ring(q,a),ring(q,c),ring(p,c),color,undefined,.76+.29*Math.cos(a+.39))
    }
    for(const k of both){
      if(!near&&j===3){
        // Make the wraparound windshield follow the curvature of the nose.
        for(let i=0;i<4;i++){
          const a=(i*.29+.016)*k,c=a+.262*k
          body.quad(ring(p,a,.063),ring(p,c,.063),ring(q,c,.069),ring(q,a,.069),0x172b42)
        }
      }
      if(!near||j<3)continue
      for(const [off,r,h,color] of [[1.66,.062,.053,red],[1.78,.06,.131,blue]]){
        body.quad(ring(p,off*k,r),ring(q,off*k,r),ring(q,(off+h)*k,r),ring(p,(off+h)*k,r),color)
      }
    }
  }
  // Swept wing skins, up-turned tips and a high horizontal stabilizer.
  for(const k of both){
    const pt=(u,y,v)=>at(k*u,y,start+v)
    const panel=(a,b,c,d,tint,shading)=>body.quad(pt(...a),pt(...b),pt(...c),pt(...d),tint,undefined,shading)
    if(!near){
      const A=[1.37,3.86,11.4],B=[17.2,4.51,18.43],C=[17.2,4.32,19.82],D=[1.35,3.44,19.9]
      const E=[1.35,3.38,12.04],F=[17.25,4.31,18.6]
      panel(A,B,C,D,shell)
      panel(E,F,C,D,alloy)
      panel(A,E,F,B,0xfaf4de)
      panel(B,C,[17.83,6.43,20.21],[17.75,6.48,19.42],blue)
      panel([.39,5.86,30.44],[6.59,6.45,34.61],[6.5,6.45,35.59],[.38,5.9,34.07],shell)
      panel([.21,5.74,26.4],[.11,13.06,33.56],[.11,13.06,35.42],[.19,5.74,34.11],blue)
      box(k*17.25,4.49,start+18.56,.22,.22,.39,k>0?red:mint,lit)
    }else{
      s.halo(k*17.22,4.49,start+18.51,2.77,k>0?red:mint)
      panel([.26,6.59,30.37],[.2,12.25,33.67],[.2,12.25,34.18],[.26,6.59,31.39],cyan)
      // The windows curve with the fuselage, inset into a silver frame.
      const f=s.wing(0,start+15.36,3.65,19.21).flank(k)
      for(let i=-10;i<=10;i++){
        const u=i*.82
        f.wall(u,4.96,.018,.39,.58,alloy)
        f.wall(u,4.96,-.024,.32,.49,i%5?glass:gold,i%5?body:lit)
      }
      for(const u of [-9.05,9.06]){
        f.wall(u,4.5,-.028,.93,1.72,alloy)
        f.wall(u,4.5,-.058,.81,1.62,shell)
        f.wall(u,4.98,-.083,.4,.4,blue)
      }
    }
    // An intake lip, separate spinner and swept fan blades are visible
    // through the hangar entrance at headlamp height.
    const u=k*5.67,d=start+11.27
    if(!near){
      const skin=[[0,1.18],[.26,1.29],[2.35,1.26],[3.35,.94],[4.01,.71]]
      for(let j=1;j<skin.length;j++){
        const R=(i,l)=>at(u+Math.cos(i*tau/n)*skin[l][1],2.29+Math.sin(i*tau/n)*skin[l][1],d+skin[l][0])
        for(let i=0;i<n;i++)body.quad(R(i,j-1),R(i+1,j-1),R(i+1,j),R(i,j),
          j===1?shell:j===4?iron:blue,undefined,.74+.26*Math.sin(i*tau/n))
      }
      s.arch(u,2.29,d+.32,1.17,1.17,1.17,coal,body,24,0,tau)
      s.arch(u,2.29,d+4,.71,.71,.71,coal,body,24,0,tau)
      s.arch(u,2.29,d+4.03,.73,.73,.1,alloy,body,24,0,tau)
      box(u,3.41,d+2.75,.52,.93,2.53,slate)
      s.solid(u,d+1.71,2.55,3.54,3.48,0)
    }else{
      const p=(a,r,z=.283)=>at(u+Math.cos(a)*r,2.29+Math.sin(a)*r,d+z)
      for(let i=0;i<24;i++){
        const a=i*tau/24,c=a+tau/24
        body.quad(p(a,1.11,0),p(c,1.11,0),p(c,1.07,.34),p(a,1.07,.34),slate)
        body.quad(p(a,.26,.172),p(c,.26,.172),p(c,.12,-.046),p(a,.12,-.046),iron,undefined,1+.61*Math.sin(a))
      }
      for(let i=0;i<28;i++){
        const a=i*tau/28
        const blade=(j,r)=>p(a+.62*r*r+j,r,.15+.11*r)
        for(const [r,R] of [[.23,.55],[.55,.81],[.81,1.07]]){
          body.quad(blade(0,r),blade(.161,r),blade(.161,R),blade(0,R),slate,undefined,.79+.32*Math.sin(a))
          body.quad(blade(0,r),blade(.021,r),blade(.021,R),blade(0,R),alloy)
        }
      }
      s.arch(u,2.29,d-.047,.12,.12,.12,slate,body,16,0,tau)
      for(let i=0;i<12;i++)s.arch(u,2.29,d-.063,.051+i*.011,.051+i*.011,.023,shell,body,3,i*.52,(i+1)*.52)
      s.arch(u,2.29,d+4.045,.28,.28,.28,slate,body,20,0,tau)
      s.arch(u,2.29,d-.055,1.19,1.19,.11,alloy,body,32,0,tau)
    }
  }
  for(const [u,v,r] of [[0,4,.39],[-2.71,15.36,.58],[2.71,15.36,.58]]){
    const z=start+v
    if(!near){
      box(u,1.94,z,.23,2.93,.26,alloy)
      s.solid(u,z,1.16,2*r,3.36,0)
      for(const k of both){
        const t=s.wing(u+k*.32,z,.43,r*2).flank(k)
        const pt=(a,v)=>t.at(r*Math.cos(a),r+r*Math.sin(a),v)
        for(let i=0;i<14;i++){
          const a=i*tau/14,c=(i+1)*tau/14
          body.quad(pt(a,0),pt(c,0),pt(c,.43),pt(a,.43),coal)
        }
        t.arch(0,r,0,r,r,r,iron,body,16,0,tau)
        t.arch(0,r,-.02,r*.45,r*.45,r*.45,alloy,body,12,0,tau)
      }
    }else{
      for(const k of both){
        s.beam([u,r,z],[u+k*.94,3.33,z+.92],.084,shell)
        box(u,.22,z+k*(r+.15),1.18,.39,.24,yellow)
      }
      box(u,1.49,z,.31,.65,.35,slate)
      for(const k of both){
        const f=s.wing(u+k*.32,z,.438,r*2).flank(k)
        f.arch(0,r,-.027,r*.37,r*.37,r*.31,slate,body,16,0,tau)
        for(let i=0;i<8;i++)f.wall(r*.27*Math.cos(i*tau/8),r+r*.27*Math.sin(i*tau/8),-.038,.042,.042,shell)
      }
    }
  }
}

function hangarBay(t,open){
  const {w,d,box,near,lit,body,solid,at}=t
  const R=w/2,rise=15.44,y=15.64,segments=28
  const roof=(i,v,r=0)=>at(Math.cos(i*Math.PI/segments)*(R+r),y+Math.sin(i*Math.PI/segments)*(rise+r),v)
  for(let i=0;i<segments;i++){
    if(!near){
      body.quad(roof(i,-1.13),roof(i,d+1.13),roof(i+1,d+1.13),roof(i+1,-1.13),alloy,undefined,.77+.22*Math.sin(i*.23))
    }else{
      for(const v of [0,d/2]){
        body.quad(roof(i,v,.13),roof(i,v+d/2,.13),roof(i+.15,v+d/2,.13),roof(i+.15,v,.13),shell)
      }
    }
  }
  for(const k of both){
    const f=t.flank(k)
    if(!near){
      f.box(0,y*.5,.52,d,y,1.04,slate)
      f.solid(0,.52,d,1.04,y)
      for(let i=0;i<5;i++){
        const u=d*(i/5-.4)
        f.box(u,y/2,.77,.71,y,2.21,iron)
        f.glow(u,7,-1.76,13,ice,.62)
      }
    }else{
      f.stone(0,y*.5,-.056,d,y,0xa4b9cc)
      for(let j=0;j<12;j++){
        const pitch=d/12,u=pitch*(j-5.5)
        f.art('twilight',u,10.32,-.11,pitch-.53,6.08,1.65)
        f.box(u+pitch/2,7.76,-.14,.46,y,.89,iron)
        f.box(u,10.13,-.24,pitch,.16,.25,alloy)
        f.box(u,7.27,-.24,pitch,.19,.62,shell)
        if(j%4===1)f.doors(u,0,-.31,3.25,iron,ice)
        else f.wall(u,2.43,-.101,pitch-.33,3.71,blue)
      }
      if(open){
        const inner=t.wing(k*(R-.52),d/2,1.04,d).flank(-k)
        for(let j=0;j<8;j++){
          const u=(j-3.5)*d/8
          inner.art(j%2?'twilight':'hearth',u,10.44,-.068,d/8-.72,6,1.27)
          inner.wall(u,5.44,-.06,d/8,.39,yellow)
          inner.box(u,3.29,-.24,.31,6.58,.86,alloy)
        }
      }
    }
  }
  for(const f of [t,t.flank(0)]){
    const bay=open&&f===t
    if(!near){
      lunette(f,'twilight',0,y,-.096,R,rise,28)
      f.arch(0,y,-1.21,R+.17,rise+.14,1.33,shell,body,28)
      f.box(0,y,-.44,w,.89,1.61,iron)
      f.box(0,y-.38,-1.32,w-.42,.17,.18,ice,lit)
      if(!bay){
        f.box(0,y/2,.57,w,y,1.14,alloy)
        f.solid(0,.57,w,1.14,y)
      }
      for(const k of both){
        f.box(k*(R-2.31),y*.5,.28,4.62,y,1.87,blue)
        f.solid(k*(R-2.31),.28,4.62,1.87,y)
        f.glow(k*15,11,-1.86,29,ice,.81)
      }
    }else{
      for(let i=0;i<=18;i++){
        const a=i*Math.PI/18
        f.beam([0,y,-.29],[R*Math.cos(a),y+rise*Math.sin(a),-.29],.28,iron)
      }
      for(const r of [.41,.77])f.arch(0,y,-.54,R*r,rise*r,.29,iron,body,26)
      f.box(0,20.04,-.84,18.22,7.91,.93,midnight)
      f.art('aerodrome',-4.44,20.05,-1.35,8.19,4.1)
      const [a,b,c,e]=poster('maintenance')
      f.f.wall(f.b.posters,4.26,20.06,-1.34,8.91,6.79,open?[a,b,(a+c)*.5,e]:[(a+c)*.5,b,c,e],0xffffff,1.27)
      if(!bay)for(let j=0;j<10;j++){
        const u=(j-4.5)*4.48
        f.box(u,y/2,-.25,4.32,y-.56,.41,j%2?blue:bronzeBlue)
        for(let n=0;n<12;n++)f.wall(u,.78+n*1.24,-.49,4.18,.067,alloy)
        f.art('twilight',u,9.27,-.56,3.98,4.68,1.51)
        f.wall(u,1.86,-.55,4.36,.21,yellow)
        f.wall(u,9.27,-.63,4.14,.14,iron)
        f.wall(u,9.27,-.63,.17,4.81,iron)
      }
      for(const k of both){
        const u=k*(R-2.31)
        f.doors(u,0,-1.02,2.88,alloy,ice)
        f.box(u,7.8,-.79,3.58,6.61,.21,midnight)
        f.wall(u,7.8,-.94,.22,5.9,bay?mint:red,lit)
        f.halo(u,7.8,-1.15,3.17,bay?mint:red)
      }
    }
  }
  if(open){
    airliner(t,15.27)
    const back=t.wing(0,d-.57,w,1.14)
    if(near){
      back.stone(0,7.82,-.051,w,15.56,0xb3c2d1)
      for(let i=-4;i<=4;i++){
        const x=i*5.67
        back.box(x,13.34,-.28,5.33,4,.34,iron)
        back.art(i%3?'twilight':'hearth',x,13.3,-.49,5.19,3.58,1.49)
        back.box(x+2.76,7.61,-.41,.56,15.22,1.33,alloy)
        back.box(x,11.19,-.79,5.41,.43,1.69,alloy)
        back.box(x,10.84,-1.26,4.57,.23,.38,ice,lit)
        if(!i){
          back.art('aerodrome',0,7.24,-.11,5.19,2.61,1.17)
          back.doors(0,0,-.41,3.72,blue)
        }else{
          back.wall(x,5.26,-.127,5.1,9.24,slate)
          for(let j=0;j<3;j++){
            back.box(x,3.71+3*j,-.57,5.17,.34,1.19,yellow)
            back.art('twilight',x,2.22+3*j,-.15,4.87,2.57,1.59)
            back.box(x,2.22+3*j,-.28,.21,2.57,.35,iron)
          }
        }
      }
    }
    if(!near){
      t.ground(0,d*.5,w,d,0x64696e,.088)
      for(let i=0;i<7;i++){
        const v=5+i*10
        t.box(0,y+1.66,v,w-1.57,.68,.61,iron)
        t.arch(0,y,v,R-.26,rise-.27,.69,alloy,body,28)
        for(const k of both){
          box(k*11,16.86,v,7.63,.29,.59,ice,lit)
          t.glow(k*11,6,v,20,ice,1.08)
          t.halo(k*11,16.74,v,7.48,ice,.74)
        }
      }
    }else{
      for(let i=0;i<7;i++){
        const v=5+i*10
        for(let j=-5;j<=5;j++){
          const u=j*4.34
          const top=y+rise*Math.sqrt(1-(u/R)**2)
          t.beam([u,17,v],[u,top-.34,v],.21,alloy)
          t.beam([u,17,v],[u-Math.sign(j)*4.34,top-.47,v],.16,alloy)
        }
      }
      t.ground(0,8,.31,40,yellow,.128,body)
      for(const k of both){
        t.ground(k*19.19,30,.23,71,yellow,.118,body)
        t.ground(k*10,10,18,.18,shell,.123,body)
        t.ground(k*10,57,18,.18,shell,.123,body)
      }
    }
  }
}

function hangar(s){
  for(const k of both)hangarBay(s.wing(k*27.5,37,54.8,73),k<0)
  if(!s.near){
    s.box(0,8.01,1.18,2.41,16.02,3.89,iron)
    s.solid(0,1.18,2.41,3.89,16.02)
    s.box(0,16.97,-1.14,23,2.76,1.32,midnight)
    s.sign(0,16.97,-1.86,22.1)
  }
}

export const airfield={control,airport:terminal,hangar}

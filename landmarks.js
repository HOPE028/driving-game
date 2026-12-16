// Original trackside architecture. All faces join the circuit's existing
// static batches, including the mirror pass. Dimensions are in metres.
export function landmarks(b, {
  id,length,sample,locate,point,frame,block,panel,shadow,sides,randomSequence,corners
}) {
  const desert=id==='bahrain', park=id==='monza'
  const white=0xf6f3e9, silver=0xb8c3c8, ink=0x172032, red=0xd6293a, steel=0x607083
  const random=randomSequence(597)
  const face=(a,c,d,e,color,light=1)=>b.props.quad(a,c,d,e,color,undefined,light)
  const box=(p,...args)=>block(b,p,...args)
  const ground=sample(0)
  const zones=[]

  // Keep the tree line out of buildings. Use track-aligned rectangles
  // rather than broad circles that would clear both sides of the road.
  function reserve(p,width,depth) {
    zones.push({p,w:width*.5+2,d:depth*.5+2})
  }
  function occupied(x,z) {
    return zones.some(({p,w,d})=>{
      const a=x-p.x,c=z-p.z
      return Math.abs(a*p.nx+c*p.nz)<w && Math.abs(c*p.nx-a*p.nz)<d
    })
  }
  function offset(p,x,z=0) {
    const [X,,Z]=point(p,x,0,z)
    return {x:X,z:Z,nx:p.nx,nz:p.nz}
  }
  // Check the complete frontage as well as the back corners. At a hairpin
  // there may be another section of track immediately behind the wall.
  function site(s,side,width,depth,gap=1.8) {
    const a=sample(s)
    const p=offset(a,side*((side<0?a.left:a.right)+gap+width*.5))
    for(const dx of [-width*.5,0,width*.5])for(const dz of [-depth*.5,0,depth*.5]){
      const [x,,z]=point(p,dx,0,dz)
      if(occupied(x,z))return
      const q=locate(x,z)
      if(Math.abs(q.lateral)<q.barrier+.6)return
    }
    reserve(p,width,depth)
    return p
  }

  // Flat web members stay thin even many metres above the car.
  function web(p,x,y,X,Y,z,w,color) {
    const k=.5*w/Math.hypot(X-x,Y-y), dx=(Y-y)*k,dy=(x-X)*k
    face(point(p,x+dx,y+dy,z),point(p,X+dx,Y+dy,z),
      point(p,X-dx,Y-dy,z),point(p,x-dx,y-dy,z),color)
  }
  function shade(a,c) {
    b.shadows.quad([a[0],.006,a[2]],[c[0],.006,c[2]],shadow(c),shadow(a),0x0b1623)
  }

  // Small pit crews, helmets and high-visibility bands. The open space
  // under the shoulders makes the figures legible through the pit fence.
  function marshal(p,x,y,z,color) {
    const q=offset(p,x,z)
    for(const d of sides) {
      box(q,d*.105,y+.4,0,.169,.8,.21,ink)
      web(q,d*.18,y+1.31,d*.3,y+.87,.04,.13,color)
    }
    box(q,0,y+1.02,0,.425,.72,.28,color)
    box(q,0,y+1.08,0,.431,.085,.287,0xffe170)
    box(q,0,y+1.51,.01,.225,.26,.233,0x8e6653)
    box(q,0,y+1.64,.03,.27,.14,.295,white)
  }

  function pitLane() {
    // Wheeled service cabinets, canopies and crew at selected garage doors.
    for(let i=0;i<6;i++) {
      const p=offset(ground,16.9,20-i*22.5)
      const color=[0xd92636,0x1968c8,0xf7ba2c,0x288f87][i%4]
      box(p,0,.53,0,1.03,.94,1.46,color,true)
      box(p,0,1.02,0,1.13,.09,1.53,ink)
      box(p,0,.09,0,.9,.22,1.28,ink)
      for(let j=0;j<4;j++)box(p,-.53,.4+j*.14,0,.025,.028,1.26,steel)
      marshal(p,-.18,0,1.32,color)
      if(i%2)marshal(p,.68,0,-1.45,color)
      // Pit wall telemetry rack facing the fast lane.
      const rack=offset(p,-6.07,1.03)
      box(rack,0,1.06,0,.78,2.13,2,steel,true)
      box(rack,0,2.23,0,1.82,.23,3.65,color,true)
      box(rack,-.4,1.62,0,.06,.58,1.85,0x101722)
      panel(b,'glass',rack,-.44,1.62,0,1.7,.42,Math.PI/2)
    }
  }

  function scoreboard() {
    const p=frame(-19,-139,.29)
    reserve(p,7,6)
    box(p,0,2.15,0,2.65,4.45,2.5,steel)
    box(p,0,10.45,0,5.95,12.8,1.7,ink,true)
    box(p,0,16.39,0,6.09,1.56,1.85,0x171d26)
    panel(b,'velocity',p,0,16.38,.94,6,1.18)
    box(p,0,17.3,0,6.3,.25,2.1,red,true)
    for(const d of sides) {
      box(p,2.91*d,9.8,.88,.12,11.62,.2,silver)
      box(p,2.27*d,17.98,0,.16,1.36,.16,steel)
      box(p,2.27*d,18.72,0,.28,.22,.28,0xff5534)
    }
    // Seven-segment row numbers with coloured class LEDs and signal bars.
    const digits=[6,91,79,102,109,125,7,127]
    const segments=[[0,.38,.43,.08],[.22,.19,.08,.34],[.22,-.19,.08,.34],
      [0,-.38,.43,.08],[-.22,-.19,.08,.34],[-.22,.19,.08,.34],[0,0,.43,.08]]
    const led=(x,y,w,h,c)=>face(point(p,x-w/2,y-h/2,.87),point(p,x+w/2,y-h/2,.87),
      point(p,x+w/2,y+h/2,.87),point(p,x-w/2,y+h/2,.87),c)
    for(let j=0;j<digits.length;j++) {
      const y=14.74-j*1.34
      for(const [i,[x,h,w,d]] of segments.entries())if(digits[j]&(1<<i))led(x-2.05,y+h,w,d,0xffc155)
      led(-1.28,y,.21,.8,[0x349bc9,0xed4639,0x63e1a2][j%3])
      led(.01,y,.1,.84,steel)
      for(let i=0;i<7;i++)led(.46+i*.323,y,.215,.43,i<6-(j*3)%5?0xf5d555:0x384151)
      led(.02,y-.64,5.46,.035,steel)
    }
  }

  function van(p) {
    // A compact service van, with inset glazing, beacon, lamps and wheel hubs.
    box(p,0,.35,0,1.91,.3,5.17,0x2a3139)
    box(p,0,.87,0,2.03,.92,5.21,white,true)
    box(p,0,1.72,-.3,2.03,1.06,4.58,white)
    box(p,0,1.72,1.53,2.045,.77,.96,0x29404d)
    box(p,0,2.33,1.13,1.49,.12,.36,0x2456aa)
    for(const d of sides){
      box(p,d*.67,2.4,1.13,.31,.18,.32,0x49a8ef)
      box(p,d*1.024,1.17,0,.032,.27,5.21,red)
      box(p,.73*d,.92,2.621,.38,.19,.04,0xffefc7)
      for(const z of [-1.61,1.64]) {
        for(let i=0;i<4;i++) {
          const a=i*Math.PI/4,c=a+Math.PI/4
          const tire=t=>point(p,d*1.058,.38+.38*Math.cos(t),z+.38*Math.sin(t))
          face(tire(a),tire(c),tire(-c),tire(-a),0x171f25)
        }
        box(p,d*1.07,.38,z,.028,.33,.33,silver)
      }
    }
  }

  function post(p,side) {
    box(p,0,.62,0,2.68,1.26,4,white,true)
    box(p,0,1.24,0,2.77,.12,4.08,ink)
    for(const x of [-1.18,1.18])for(const z of [-1.82,1.82])
      box(p,x,2.57,z,.12,2.67,.12,steel)
    box(p,0,3.98,0,3.06,.27,4.62,red,true)
    box(p,0,4.16,0,3.17,.12,4.76,white)
    box(p,side*1.18,2.41,0,.14,2.21,3.65,0x475769)
    box(p,-side*1.23,2.22,0,.08,.084,3.7,silver)
    marshal(p,-side*.67,1.33,-.62,0xff6e24)
    panel(b,'velocity',p,-side*1.36,.73,0,3.44,.77,side*Math.PI/2)
    for(let i=0;i<3;i++)box(p,-side*1.29,2.13,.5+.32*i,.08,.76,.285,[red,0xffd040,0x429852][i])
  }

  function stations() {
    let vans=0
    for(const [s,side] of corners) {
      const p=site(s-20,side,3.5,5)
      if(p)post(p,side)
      if(vans>=3)continue
      const vanSite=site(s-41,side,3,6,3.8)
      if(vanSite){van(vanSite);vans++}
    }
  }

  // Three adjoining team tents. Leave the track-facing sides open and
  // fold the peaked roofs into lighter and darker fabric panels.
  function tents(s,side) {
    const siteFrame=site(s,side,6.2,19,4)
    if(!siteFrame)return
    for(let j=-1;j<=1;j++) {
      const p=offset(siteFrame,0,j*6.16)
      const cloth=j<0?red:j>0?0x315894:white
      const tip=point(p,0,5.1,0)
      const rim=[[-3,-3],[3,-3],[3,3],[-3,3]].map(([x,z])=>{
        box(p,x*.94,1.51,z*.94,.08,3.02,.08,silver)
        return point(p,x,3.36,z)
      })
      for(let i=0;i<4;i++) {
        const a=rim[i],c=rim[(i+1)%4]
        face(a,c,tip,tip,cloth,[1.07,.75,.88,1.16][i])
        face(a,c,[c[0],2.87,c[2]],[a[0],2.87,a[2]],cloth,.72)
      }
      b.shadows.quad(...rim.map(shadow),0x0b1623)
      box(p,side*2.81,1.46,0,.07,2.92,5.7,cloth)
      box(p,0,.62,0,1.12,1.24,4.68,ink)
      panel(b,j<0?'kaze':j>0?'velocity':'circuit',p,-side*.58,.64,0,4.5,.94,side*Math.PI/2)
    }
    box(siteFrame,0,3.43,8.96,.11,6.88,.11,silver)
    panel(b,'flag',siteFrame,1.16,6.11,9.19,2.49,1.48,.2)
  }

  // Two-storey cream villa with tiled hip roofs, pilasters, an Italian
  // tricolour on the pediment and tall forest-green paired shutters.
  function villa() {
    const p=frame(39,-183,.64)
    reserve(p,45,21)
    const tile=0xaa593d,stucco=0xffe6bb
    for(const j of [-1,0,1]){
      const x=14*j,w=j?12:16,h=j?10:13,d=j?11:15
      box(p,x,h*.5,0,w,h,d,stucco,true)
      for(const y of [.6,h*.5-.63,h-.26])
        box(p,x,y,0,w+.56,.53,d+.47,white)
      // Roof hips meet in a short ridge along the front elevation.
      for(const side of sides) {
        const roof=(u,v,t)=>point(p,x+u,h+t,v)
        const ridge=roof(side*(w*.5-3),0,2.9)
        const A=roof(-w*.5-.66,side*(d*.5+.66),0),B=roof(w*.5+.66,side*(d*.5+.66),0)
        face(A,B,roof(w*.5-3,0,2.9),roof(3-w*.5,0,2.9),tile,side<0?1:.7)
        face(roof(side*(w*.5+.66),-d*.5-.66,0),roof(side*(w*.5+.66),d*.5+.66,0),
          ridge,ridge,tile,side>0?.6:.95)
      }
      for(let i=-1;i<=1;i++)for(const storey of [.24,.71]){
        const X=x+i*w*.29,y=h*storey,z=d*.5+.06
        box(p,X,y,z,1.85,2.75,.11,0xf7f3dd)
        box(p,X,y,z+.09,1.46,2.42,.09,0x295047)
        box(p,X,y,z+.15,.088,2.42,.04,0x8ea999)
        box(p,X,y+1.45,z,2.16,.21,.48,white)
      }
    }
    for(let j=0;j<6;j++)box(p,j*2.6-6.5,5.93,8.43,.55,11.86,.57,white,true)
    box(p,0,11.92,8.15,15.7,.88,2.36,white,true)
    const tip=point(p,0,15,9.31)
    face(point(p,-8,12.3,9.31),point(p,8,12.3,9.31),tip,tip,0xe3c092)
    for(const s of sides)web(p,s*8,12.32,0,15,9.35,.48,white)
    panel(b,'flag',p,0,13.41,9.38,2.49,1.41)
  }

  // Eight stacked glazed decks with projecting sunshades and scalloped
  // fabric crown. Glass and fascia share the existing circuit atlas.
  function sakhirTower() {
    const p=frame(39,-173),n=24
    reserve(p,43,43)
    const polar=(i,r,y)=>point(p,r*Math.cos(i*2*Math.PI/n),y,r*Math.sin(i*2*Math.PI/n))
    const [u,v,U,V]=b.regions.glass
    for(let i=0;i<n;i++) {
      const dir=(i+.5)*2*Math.PI/n
      const light=.52+.59*Math.max(0,-.8*Math.cos(dir)-.6*Math.sin(dir))
      function ring(y,r,Y,R,color,shade=1) {
        face(polar(i,r,y),polar(i+1,r,y),polar(i+1,R,Y),polar(i,R,Y),color,light*shade)
      }
      for(let j=0;j<8;j++) {
        const y=j*4.3,r=10+j*.18,R=j?r+2.9:18
        const a=u+(U-u)*((i%6)/6),c=a+(U-u)/6
        b.signs.quad(polar(i+1,r,y),polar(i,r,y),polar(i,r,y+4),polar(i+1,r,y+4),
          0xedf4fa,[a,v,c,V],light*1.14)
        ring(y+2.84,r,y+3.24,R,0xa79b91,.83)
        ring(y+3.24,R,y+3.61,R,white)
        ring(y+3.61,R,y+4.28,R,j%3?0xcc2330:0xf13f50,1.22)
        ring(y+4.28,R,y+4.33,r+.21,0xf3e0c9)
      }
      const crest=k=>polar(k,k%2?13.8:17.6,k%2?35.2:40.23)
      face(crest(i),crest(i+1),polar(i+1,4.23,38.2),polar(i,4.23,38.2),white,1.31*light)
      if(i%2===0) {
        const [x,,z]=polar(i,15.2,0)
        box(frame(x,z),0,37.45,0,.22,7.05,.22,white)
      }
      shade(polar(i,13,34.3),polar(i+1,13,34.3))
    }
    box(p,0,36.42,0,6.7,4,6.7,steel)
    box(p,0,41.1,0,.33,7.1,.33,white)
    panel(b,'flag',p,2.1,43.35,0,4.6,2.38,.35)
  }

  // A different height at each corner gives the white tensile roof a
  // saddle profile. The start grandstand supports its track-facing edge.
  function sailRoof() {
    for(let j=0;j<20;j++) {
      const z=34-j*7
      const a=k=>point(ground,-12,k%2?11:16.24,34-k*7)
      const c=k=>point(ground,-27,k%2?14.83:11.36,34-k*7)
      face(a(j),a(j+1),c(j+1),c(j),white,j%2?.84:1.1)
      b.shadows.quad(shadow(a(j)),shadow(a(j+1)),shadow(c(j+1)),shadow(c(j)),0x202035)
      if(j%2===0)box(ground,-12.3,13.7,z,.17,6.28,.18,silver)
      else box(ground,-26.4,7.63,z,.2,15.41,.2,white)
    }
  }

  function floodlight(p) {
    box(p,0,11.3,0,.24,22.6,.24,steel)
    box(p,0,22,0,5.2,2.51,.41,ink)
    box(p,0,20.6,0,5.57,.28,1.16,silver)
    for(let i=0;i<5;i++)for(let j=0;j<2;j++){
      const x=i-2,y=21.46+j*1.1
      face(point(p,x-.43,y-.48,.17),point(p,x+.43,y-.48,.17),
        point(p,x+.43,y+.48,.48),point(p,x-.43,y+.48,.48),0xfff4c8,1.55)
    }
    shade(point(p,-.16,23,0),point(p,.16,23,0))
  }

  // A low race service building and thin lattice antenna in the infield
  // between the pit exit and return leg at Tsukuba.
  function raceOffice() {
    const p=frame(33,-177,.16)
    reserve(p,29,21)
    box(p,0,3.72,0,26,7.54,14,0xdadbd7,true)
    for(let j=0;j<2;j++) {
      const y=1.88+3.69*j
      panel(b,'glass',p,0,y,7.07,25.2,2.18)
      panel(b,'glass',p,-13.04,y,0,13.1,2.17,-Math.PI/2)
      box(p,0,y+1.71,0,27,.29,15.1,silver)
    }
    box(p,0,8.68,6.27,20.14,2.74,.78,ink,true)
    panel(b,'circuit',p,0,8.76,6.69,19.94,2.33)
    const mast=offset(p,6,-2)
    for(let i=0;i<6;i++) {
      const y=7.5+i*3.1,w=1.46-i*.2,c=i%2?red:white
      box(mast,0,y,0,2*w,.2,2*w,c)
      for(const side of sides) {
        web(mast,side*w,y,side*(w-.2),y+3.1,0,.14,c)
        web(mast,side*w,y,side*(.2-w),y+3.1,0,.072,c)
      }
    }
    box(mast,0,27.6,0,.14,3.42,.14,silver)
    box(mast,0,29.3,0,.28,.35,.28,0xff3926)
    for(let j=0;j<4;j++)box(mast,0,25.76+j*.44,0,2.63-j*.37,.075,.11,steel)
  }

  function gantry(s,cable=false) {
    const p=sample(s),left=-p.left-2.5,right=p.right+2.5,w=right-left,m=(left+right)*.5
    for(const x of [left,right]) {
      const q=offset(p,x)
      reserve(q,3.7,5)
      for(const z of [-1,1])box(q,0,3.27,z,.49,6.54,.48,steel)
      box(q,0,1.07,0,1.14,2.17,3.37,silver,true)
    }
    box(p,m,6.72,0,w+1.6,.72,3.35,steel,true)
    box(p,m,8.55,0,w+1.6,.24,3.35,white)
    for(const z of [-1.41,1.41])for(let i=0;i<24;i++)
      web(p,left+i*w/24,i%2?6.98:8.5,left+(i+1)*w/24,i%2?8.5:6.98,z,.18,white)
    if(cable) {
      for(const x of [left,right]) {
        const side=x<m?1:-1
        for(const z of [-1.4,1.4]){
          web(p,x,8.5,x+side*2.12,18.14,z,.66,white)
          for(let i=0;i<6;i++)web(p,x+side*2,17.73,x+side*w*(.13+i*.072),8.56,z,.093,steel)
        }
      }
      for(const [i,color] of [0x13824a,white,0xcc1d2c].entries())
        box(p,left+(i+.5)*w/3,6.55,1.721,w/3,.45,.17,color)
    }
    const width=Math.min(w*.7,21)
    box(p,m,7.72,0,width,2.25,3.47,ink)
    panel(b,cable?'tsukuba':'velocity',p,m,7.72,1.76,width,2.24)
    panel(b,'kaze',p,m,7.72,-1.76,width,2.24,Math.PI)
  }

  reserve(frame(24,-55),28,205)
  reserve(frame(-20,-36),17,141)
  pitLane()
  scoreboard()
  if(desert) {
    sakhirTower()
    sailRoof()
    gantry(4510)
    for(let s=233;s<length;s+=171) {
      const p=site(s,random()>.45?1:-1,5.8,2.2,2)
      if(p)floodlight(p)
    }
  } else if(park) {
    villa()
    gantry(265,true)
    gantry(3582)
  } else {
    raceOffice()
    gantry(1510)
    for(const [s,w] of [[835,13],[1826,18]])reserve(offset(sample(s),-20-w),14,63)
  }
  stations()
  if(park) {
    tents(560,-1)
    tents(1725,1)
    tents(4480,-1)
  } else if(!desert) {
    tents(252,-1)
    tents(616,1)
    tents(1220,-1)
    tents(1600,1)
  }
  return occupied
}

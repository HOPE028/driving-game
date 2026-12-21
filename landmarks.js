import { observationWheel } from './observation-wheel.js'
import { terrace } from './terraces.js'

// Wave only the national flag tile in the existing sign atlas. The pole
// edge stays pinned and every pass sees the same cloth, including mirrors.
function wind({signs,regions}) {
  const time={value:0}
  signs.mat.onBeforeRender=()=>{time.value=performance.now()*.001}
  signs.mat.onBeforeCompile=shader=>{
    shader.uniforms.flagTime=time
    shader.uniforms.flagBounds={value:regions.flag}
    shader.vertexShader='uniform float flagTime; uniform vec4 flagBounds;\n'+
      shader.vertexShader.replace('#include <begin_vertex>',`
        #include <begin_vertex>
        vec2 cloth = (uv - flagBounds.xy) / (flagBounds.zw - flagBounds.xy);
        if (all(greaterThanEqual(cloth, vec2(0.))) && all(lessThanEqual(cloth, vec2(1.)))) {
          float phase = cloth.x * 8.5 - flagTime * 5.4 + cloth.y * .75 + position.z * .15;
          float ripple = sin(phase) + .37 * sin(1.65 * phase + flagTime);
          transformed += cloth.x * vec3(-.13 * ripple, .12 * sin(phase - .8), .25 * ripple);
          vColor.rgb *= .87 + .23 * cos(phase);
        }
      `)
  }
}

// Original trackside architecture. Dimensions are in metres.
export function landmarks(b, {
  id,length,sample,locate,point,frame,block,panel,shadow,sides,randomSequence,corners
}) {
  const desert=id==='bahrain', park=id==='monza'
  const white=0xf6f3e9, silver=0xb8c3c8, ink=0x172032, red=0xd6293a, steel=0x607083
  const random=randomSequence(597)
  const face=(a,c,d,e,color,light=1)=>b.props.quad(a,c,d,e,color,undefined,light)
  const box=(p,...args)=>block(b,p,...args)
  const ground=sample(0)
  const zones=[], approaches=[]

  // Keep the tree line out of buildings. Use track-aligned rectangles
  // rather than broad circles that would clear both sides of the road.
  function reserve(p,width,depth) {
    zones.push({p,w:width*.5+2,d:depth*.5+2})
  }
  function occupied(x,z,pad=0) {
    return zones.some(({p,w,d})=>{
      const a=x-p.x,c=z-p.z
      return Math.abs(a*p.nx+c*p.nz)<w+pad && Math.abs(c*p.nx-a*p.nz)<d+pad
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
    const steps=Math.max(2,Math.ceil(depth/3))
    for(const dx of [-width*.5,0,width*.5])for(let i=0;i<=steps;i++){
      const dz=depth*(i/steps-.5)
      const [x,,z]=point(p,dx,0,dz)
      if(occupied(x,z))return
      const q=locate(x,z)
      if(Math.abs(q.lateral)<q.barrier+.6)return
    }
    reserve(p,width,depth)
    // Keep the view along the fence open on approach to larger sites.
    // Apply these clearings after all buildings have been placed.
    if(width>=6)approaches.push(offset(p,-side*width*.65,depth/2+10))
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
    if(b.crowd)return b.crowd.marshal({...q,baseY:y},1,0)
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
    for(const [i,[s,side]] of corners.entries()) {
      const p=site(s-20,side,3.5,5)
      if(p)post(p,side)
      if(i>=3 && i%3!==0)continue
      const vanSite=site(s-41,side,3,6,3.8)
      if(!vanSite)continue
      if(b.crowd)b.crowd.row(vanSite,side,0,0,4.7)
      else van(vanSite)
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
    b.lamps.push({position:point(p,0,22,.35)})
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

  function gantry(s,style) {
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
    if(style==='cable') {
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
    if(style==='arch') {
      // A pair of red bowstrings and vertical hangers over the back straight.
      for(const z of [-1.35,1.35])for(let j=0;j<20;j++) {
        const x=left+w*j/20,y=i=>8.62+.097*i*(20-i)
        web(p,x,y(j),x+w/20,y(j+1),z,.69,red)
        if(j%2)web(p,x,8.6,x,y(j),z,.12,silver)
      }
    }
    const width=Math.min(w*.7,21)
    box(p,m,7.72,0,width,2.25,3.47,ink)
    panel(b,style?'tsukuba':'velocity',p,m,7.72,1.76,width,2.24)
    panel(b,'kaze',p,m,7.72,-1.76,width,2.24,Math.PI)
  }

  // Give the back row some height against the trees. Hoists face the
  // same prevailing wind around the entire circuit.
  function flags(p,x,count,height) {
    for(let i=0;i<count;i++) {
      const z=(i-(count-1)/2)*12, h=height+(i%2)*.9
      box(p,x,h/2,z,.12,h,.12,silver)
      const [X,,Z]=point(p,x,0,z)
      const pole=frame(X,Z,.5), [u,v,U,V]=b.regions.flag
      const edge=(t,y)=>point(pole,3.8*t,h+y-.31*t*t,.18*Math.sin(9*t))
      for(let j=0;j<9;j++) {
        const a=j/9,c=(j+1)/9
        b.signs.quad(edge(a,-2.45),edge(c,-2.45),edge(c,-.18),edge(a,-.18),
          0xffffff,[u+(U-u)*a,v,u+(U-u)*c,V])
      }
    }
  }

  function spectators(s,side,bays,covered=false,gap=5) {
    const p=site(s,side,12,bays*14,gap)
    if(!p)return
    if(b.crowd)return b.crowd.stand(p,side,-5.5,bays*14,11,covered)
    terrace(b,{point,block,panel,shadow},p,side,bays,covered)
    flags(p,side*5.55,bays,covered?(desert?17:13):11)
  }

  // Mobile broadcast lift. The telescoping boom carries the camera
  // operator above the catch fence, looking back at approaching cars.
  function camera(s,side,h) {
    const p=site(s,side,11,5,2)
    if(!p)return
    const amber=0xf9a020, x=-4*side
    box(p,-x*.8,.6,0,4.4,1.1,2.6,ink,true)
    box(p,-x*.8,1.54,0,3.5,1.03,2.14,amber)
    for(const k of sides) {
      const z=k*.36
      web(p,-x,1.74,x*.22,h*.68,z,.83,amber)
      web(p,0,h*.56,x,h,z,.48,silver)
      web(p,-x*.57,1.79,x*.05,h*.55,z,.16,steel)
      box(p,x,h+.94,k*.92,2.32,.09,.08,amber)
      for(const j of sides)box(p,x+j*1.11,h+.5,k*.92,.08,.99,.08,amber)
    }
    box(p,x,h,0,2.39,.41,2.02,amber,true)
    marshal(p,x+side*.45,h+.21,-.28,0x365586)
    box(p,x-side*.48,h+.75,.3,.15,1.07,.15,ink)
    box(p,x-side*.48,h+1.46,.3,.77,.61,1.42,0x282d34)
    box(p,x-side*.48,h+1.49,1.1,.55,.44,.34,0x0b1424)
    box(p,x-side*.48,h+1.85,.3,.18,.16,.23,red)
  }

  // Glass viewing suites with deep cantilevered eaves and a roof deck.
  function clubhouse(s,side) {
    const p=site(s,side,13,32,6)
    if(!p)return
    const trim=desert?0xd59d58:park?red:0x2462a4
    const floors=desert?3:2
    box(p,0,1.3,0,11,2.65,30,white)
    for(let i=0;i<floors;i++) {
      const y=2.63+i*3.42
      box(p,0,y+1.63,0,10.5,3.3,30,ink)
      box(p,0,y,0,12.76,.48,31.7,white)
      box(p,0,y+.35,0,12.76,.24,31.7,trim)
      for(const k of sides) {
        panel(b,'glass',p,k*5.3,y+1.86,0,29.9,2.74,-k*Math.PI/2)
        panel(b,'glass',p,0,y+1.86,k*15.05,10.43,2.74,k<0?Math.PI:0)
      }
    }
    const top=2.63+floors*3.42
    for(let j=-3;j<=3;j++)box(p,-side*5.68,top/2,j*4.89,.47,top,.39,white)
    box(p,0,top,0,12.9,.56,31.95,white,true)
    box(p,0,top+1,0,12.68,1.54,31.64,ink)
    panel(b,'circuit',p,0,top+1,15.84,8.5,1.44)
    panel(b,'tsukuba',p,-side*6.37,top+1,0,8.5,1.44,side*Math.PI/2)
    box(p,0,top+1.91,0,12.87,.28,31.91,trim)
    flags(p,side*2,3,top+6)
  }

  // A low, weathered concrete crossing breaks the long forest sightline
  // between the second Lesmo and Ascari.
  function overpass() {
    const p=sample(3240), concrete=0xaaa993
    for(const k of sides) {
      reserve(offset(p,k*27),13,18)
      box(p,k*27,3.3,0,12,6.7,15,concrete)
      for(const z of [-7,7])
        web(p,k*21,2.9,k*16,7,z,1.47,concrete)
    }
    box(p,0,7.64,0,66,2.23,15,concrete,true)
    for(const k of sides) {
      box(p,0,8.71,k*7.52,66,.53,.37,white)
      for(let j=-15;j<=15;j++)box(p,2.1*j,9.76,k*7.52,.1,1.67,.1,steel)
      for(const y of [9.57,10.54])box(p,0,y,k*7.52,66,.09,.09,steel)
      for(const [i,color] of [0x078649,white,0xcf202a].entries())
        box(p,0,6.93+i*.56,k*7.54,41.8,.56,.11,color)
    }
    panel(b,'circuit',p,0,7.5,7.62,10.7,2)
  }

  reserve(frame(24,-55),28,205)
  reserve(frame(-20,-36),17,141)
  if(!b.map)pitLane()
  scoreboard()
  if(desert) {
    if(b.map)reserve(frame(39,-173),46,46)
    else {sakhirTower();sailRoof()}
    const wheel=frame(-36,542,.9)
    reserve(wheel,58,24)
    observationWheel(b,{point,block,shadow},wheel)
    gantry(4510)
    gantry(2990)
    for(let s=233;s<length;s+=171) {
      const p=site(s,random()>.45?1:-1,5.8,2.2,2)
      if(p)floodlight(p)
    }
  } else if(park) {
    villa()
    gantry(265,'cable')
    if(!b.map)overpass()
    gantry(3582)
    gantry(4395,'arch')
  } else {
    raceOffice()
    gantry(1510)
    for(const k of sides)reserve(offset(sample(895),k*17),5,3)
    for(const [s,w] of [[835,13],[1826,18]]) {
      const p=offset(sample(s),-20-w,-7)
      reserve(p,14,58)
      flags(p,-5.6,4,11)
    }
  }
  stations()
  if(park) {
    tents(560,-1)
    tents(1725,1)
    tents(4480,-1)
    spectators(1856,1,4)
    spectators(2365,-1,4)
    spectators(2698,-1,3)
    spectators(3740,1,5,true)
    spectators(3920,-1,4)
    spectators(4040,1,4)
    spectators(4705,-1,5)
    spectators(4990,-1,6,true)
    spectators(5100,-1,4)
    spectators(5235,-1,6)
    spectators(5495,-1,5,true)
    camera(2421,-1,12)
    camera(2950,1,10)
    camera(3862,-1,13)
    camera(4300,1,9)
    camera(5140,-1,12)
    clubhouse(4540,1)
  } else if(desert) {
    spectators(1545,-1,4,true)
    spectators(1858,-1,3,true)
    spectators(2190,-1,3,true,8)
    spectators(2580,1,3,true)
    spectators(2890,-1,4)
    spectators(3380,1,5,true)
    spectators(3470,1,4,true)
    spectators(3820,-1,4)
    spectators(4105,-1,5,true)
    spectators(4465,1,4)
    spectators(4860,-1,5,true)
    spectators(4950,-1,3,true)
    clubhouse(2360,1)
    clubhouse(3170,1)
    clubhouse(4745,-1)
    camera(1755,1,11)
    camera(2505,1,10)
    camera(3265,1,13)
    camera(3914,-1,11)
    camera(4610,-1,10)
    tents(2020,1)
    tents(2820,1)
    tents(3620,-1)
    tents(4310,1)
    tents(5080,-1)
  } else {
    tents(252,-1)
    tents(616,1)
    tents(1220,-1)
    tents(1600,1)
    spectators(650,1,2)
    spectators(978,-1,2)
    spectators(1198,-1,3,true)
    spectators(1410,-1,3)
    spectators(1762,-1,2,true,8)
    clubhouse(1547,-1)
    camera(937,1,8)
    camera(1283,-1,9)
    camera(1898,-1,10)
  }
  for(const p of approaches)reserve(p,15,26)
  wind(b)
  return {occupied,reserve}
}

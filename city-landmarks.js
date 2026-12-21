import {Batch,randomSequence,texture} from './scenery.js'

const tau=Math.PI*2,sides=[-1,1]

// Four strips share a draw call at each landmark. Keep an unpainted
// border around each strip so distant mip levels don't light the eaves.
function finishes(max){
  const canvas=document.createElement('canvas')
  canvas.width=canvas.height=max?1024:512
  const c=canvas.getContext('2d'),rand=randomSequence(9732)
  c.scale(canvas.width/1024,canvas.width/1024)
  function rect(x,y,w,h,color){
    c.fillStyle=color
    c.fillRect(x,y,w,h)
  }
  function gradient(x,y,w,h,colors,across=false){
    const g=c.createLinearGradient(x,y,across?x+w:x,across?y:y+h)
    for(const [stop,color] of colors)g.addColorStop(stop,color)
    rect(x,y,w,h,g)
  }
  // Round ridge tiles with courses staggered along the fall of the roof.
  rect(0,0,1024,256,'#364455')
  for(let i=0;i<16;i++){
    const x=i*64
    for(let j=0;j<5;j++){
      const y=4+49*j
      gradient(x,y,64,49,[[0,'#1c242c'],[.14,'#434f59'],[.82,'#536574'],[.97,'#708697'],[1,'#242f3c']])
      rect(x+4,y+7,54,37,rand()>.5?'#ffefe40a':'#08091312')
    }
    gradient(x,4,21,245,[[0,'#25303a'],[.34,'#84959c'],[.66,'#50616d'],[1,'#1d2733']],true)
    for(let j=0;j<5;j++)rect(x,18+49*j,21,3,'#1a21306e')
  }
  // Four timber bays with overlapping paper screens. The posts, beams
  // and balconies in front cast a second layer of real parallax.
  rect(0,256,1024,256,'#34221e')
  for(let i=0;i<4;i++){
    const x=i*256
    gradient(x+12,263,232,226,[[0,'#492821'],[.3,'#d9a265'],[.72,i===1||i===2?'#ffdfa2':'#e3bb83'],[1,'#986135']])
    for(let j=0;j<12;j++)rect(x+12+19*j,263,3,219,'#663925')
    for(let j=0;j<8;j++)rect(x+12,291+26*j,232,3,'#502b1f')
    for(const u of [13,126,236])rect(x+u,258,8,238,'#4d2922')
    rect(x+9,304,239,12,'#5a2618')
    rect(x+8,316,240,7,'#461e1a66')
    gradient(x+10,454,236,50,[[0,'#43231c'],[.16,'#944426'],[.98,'#652c20'],[1,'#281918']])
    for(let j=0;j<7;j++)rect(x+24+31*j,462,26,32,'#38171561')
  }
  rect(0,512,1024,256,'#323538')
  for(let j=0;j<4;j++){
    let x=j%2?-72:0
    while(x<1024){
      const w=99+68*rand(),y=512+j*64
      const shade=Math.floor(89+rand()*35)
      rect(x+1,y+1,w-2,61,'rgb('+shade+','+(shade+1)+','+(shade-3)+')')
      rect(x+2,y+1,w-4,3,'#dbd8b68c')
      rect(x+2,y+4,3,54,'#f0edd72b')
      rect(x+2,y+56,w-3,6,'#22231e6b')
      x+=w
    }
  }
  // Weathered boards, shaded between the rafters.
  gradient(0,768,1024,256,[[0,'#41261d'],[.35,'#844320'],[.85,'#b56434'],[1,'#66321c']])
  for(let j=0;j<1650;j++)rect(rand()*1024,769+rand()*253,rand()*125,1,
    rand()>.5?'#34191233':'#e484451d')
  for(let j=0;j<16;j++){
    rect(j*64,768,17,256,'#301b19a8')
    rect(j*64,768,3,256,'#da833d')
  }
  const grain=max?1:2
  for(let j=0;j<62000/(grain*grain);j++)rect(rand()*1024,rand()*1024,grain*(1+rand()*3),grain*(1+rand()*2),
    rand()>.5?'#fff4d621':'#120e151f')
  return texture(c,max?8:2)
}

// One local frame keeps the gates, pagodas and the waterborne shrine
// scaled consistently. The far islands share the same geometry budget.
function joinery(b,frame,x,y,z,size,angle=0){
  const {box,at}=frame(x,z,Math.cos(angle),Math.sin(angle))
  const p=(u,h,d)=>at(u*size,y+h*size,d*size)
  function beam(u,h,d,w,t,l,color,batch=b.metal){
    box(u*size,y+h*size,d*size,w*size,t*size,l*size,color,batch)
  }
  function turned(u,h,d,r,t,top,color,batch=b.metal,n=b.detailed?12:8){
    const rim=(i,h,r)=>p(u+Math.cos(tau*i/n)*r,h,d+Math.sin(tau*i/n)*r)
    for(let j=0;j<n;j++){
      const light=.68+.32*Math.sin(tau*(j+.5)/n+.73)
      batch.quad(rim(j,h,r),rim(j+1,h,r),rim(j+1,h+t,top),rim(j,h+t,top),color,undefined,light)
    }
  }
  function lamp(u,h,d,r){
    turned(u,h-.68*r,d,r,1.35*r,.79*r,0xffbb60,b.accent,8)
    turned(u,h+.67*r,d,1.25*r,.36*r,.18*r,0x253337)
    turned(u,h-1.06*r,d,.22*r,.4*r,r,0x343029)
    beam(u,h+1.3*r,d,.1*r,.8*r,.1*r,0x423326)
    for(const side of sides)beam(u+side*.89*r,h,d,.095*r,1.38*r,.12*r,0x553815)
  }
  return {p,beam,turned,lamp}
}

export function landmarkFinish(b,max){
  const batch=b.shrines=new Batch('Hikari · shrines and gates',finishes(max))
  // The smaller roofs still span more than two kilometres as a batch.
  // Cull the windows with the local woodwork even on Performance.
  batch.forceTiles=true
  batch.mat.userData.nightEmission=`
    if(vMapUv.y>.51&&vMapUv.y<.74){
      float paper=smoothstep(.03,.29,diffuseColor.g);
      outgoingLight+=diffuseColor.rgb*mix(.18,1.23,paper)*vec3(1.,.78,.48);
    }
  `
}

const stone=[.005,.26,.995,.49],screen=[.005,.51,.995,.74]
const bronze=0xc88639,charcoal=0x293536,iron=0x1f2525,vermillion=0xb73b1d

export function pagoda(b,frame,x,y,z,scale){
  const {p,turned,beam,lamp}=joinery(b,frame,x,y,z,scale)
  const walls=b.shrines,wood=b.metal
  const tower=scale>.9
  const tiers=tower?5:3
  const paint=tower?0xc04228:scale>.8?0x85271f:0x74412b
  const glaze=tower?0xb6e1db:scale>.8?0xdcd4c5:0xb0b7cb
  const plinth=6.68
  beam(0,.15,0,13.8,.34,13.8,0x525151)
  beam(0,1.37,0,13.75,.32,13.75,0x978e7d)
  for(const side of sides)for(const swap of [true,false]){
    const point=(u,h,r)=>swap?p(u,h,r*side):p(r*side,h,u)
    const light=(swap?side:-side)>0?1.07:.74
    // Projecting beams and cantilevers need their full depth. Narrow
    // balusters, bolt heads and mouldings share a single face apiece.
    function bar(u,h,d,w,t,l,col){
      if(l<=.2||t<=.2||w<.45&&t<.35){
        const a=u-w/2,c=u+w/2,v=h-t/2,r=h+t/2,z=d+l/2
        wood.quad(point(a,v,z),point(c,v,z),point(c,r,z),point(a,r,z),col,undefined,light)
      }else if(swap)beam(u,h,d*side,w,t,l,col)
      else beam(d*side,h,u,l,t,w,col)
    }
    function face(w,r,a,d,color,uv){
      walls.quad(point(-w,a,r),point(w,a,r),point(w,d,r),point(-w,d,r),color,uv,light)
    }
    face(plinth,plinth,.3,1.22,0xe1e0d9,stone)
    for(let i=0;i<6;i++)bar(0,1.09-i*.19,6.8+i*.34,3.8,.37,.41,i%2?0x7a7973:0x75736f)
    for(const k of sides){
      bar(k*2.02,.32,7.46,.22,.61,2,0x74716d)
      bar(k*2.02,.89,7.04,.22,.58,1.15,0x88847c)
    }

    for(let i=0;i<tiers;i++){
      const w=5.15-.58*i,h=1.48+i*5.45,top=i===tiers-1
      const balcony=w+1
      face(w,w,h,h+3.55,0xfff4df,screen)
      bar(0,h+.1,w+.38,2*balcony,.23,1.36,0x482b20)
      // Alternating caps on two half-lapped head beams. The ends sit
      // proud of the wall so the joins read in silhouette from below.
      bar(0,h+3.16,w,2*w+1.44,.39,.58,paint)
      bar(0,h+3.49,w+.29,2*w+2.2,.24,.46,0x761f18)
      bar(0,h+3.67,w+.34,2*w+2.66,.15,.54,0xf5dcac)
      bar(0,h+3.84,w+.77,2*w+2.74,.24,.64,paint)
      for(let j=-2;j<=2;j++){
        const u=j*w*.5
        if(swap||Math.abs(j)<2)bar(u,h+1.72,w,.37,3.43,.37,paint)
        bar(u,h+3.02,w+.29,.79,.2,.67,0x72241a)
        bar(u,h+3.35,w+.59,.42,.24,.69,paint)
        if(b.detailed){
          bar(u,h+3.07,w+.63,.22,.14,.04,bronze)
          bar(u,h+3.6,w+.65,.81,.18,.53,0x48251c)
          bar(u,h+.27,w,.42,.33,.42,iron)
        }
      }
      if(i){
        for(const up of [.56,1.08])bar(0,h+up,balcony,2*balcony+.4,.105,.13,paint)
        bar(0,h+1.17,balcony,2*balcony+.46,.085,.16,charcoal)
        const n=b.detailed?6:3
        for(let j=-n;j<n;j++)bar(j*balcony/n,h+.69,balcony,.115,1.14,.12,0x872b1e)
      }else{
        for(const k of sides){
          const u=k*(w-.64)
          const d=w+.78
          lamp(swap?u:d*side,h+2.68,swap?d*side:u,.39)
          bar(u,h+3.39,d,.06,.54,.06,iron)
        }
      }
      const n=b.detailed?12:8,steps=b.detailed?3:2
      const eave=w+2.61,inset=top?.31:w-.73
      function roof(k,v,dy=0){
        const a=2*k/n-1,r=eave+(inset-eave)*v
        const upsweep=.97*a**4*(1-v)**2
        return point(r*a,h+4.19+upsweep+(top?3.45:1.58)*v**1.68+dy,r)
      }
      for(let k=0;k<n;k++){
        const run=4*(k%(n/4))/n
        for(let j=0;j<steps;j++){
          const a=j/steps,d=(j+1)/steps
          const uv=[.004+.992*run,.756+a*.237,.004+.992*(run+4/n),.756+d*.237]
          walls.quad(roof(k,a),roof(k+1,a),roof(k+1,d),roof(k,d),glaze,uv,light*(1.14+.12*a))
          // Each hipped corner carries a raised ridge with a turned end.
          if(k===0||k===n-1){
            const end=k===0?0:n
            const lip=v=>roof(end,v,.24+.2*(1-v)**5)
            const foot=v=>roof(end+(end?-.14:.14),v,.018)
            wood.quad(foot(a),foot(d),lip(d),lip(a),charcoal,undefined,light)
          }
        }
        const rim=(k,dy)=>roof(k,0,dy)
        for(const [a,d,color] of [[0,-.16,0x222c31],[-.16,-.23,0xc89859],[-.23,-.39,0x622518]]){
          wood.quad(rim(k,a),rim(k+1,a),rim(k+1,d),rim(k,d),color,undefined,light)
        }
        // Close the underside above the beams and exposed rafter tails.
        const back=k=>point((w-.04)*(2*k/n-1),h+3.66,w-.04)
        walls.quad(rim(k,-.39),rim(k+1,-.39),back(k+1),back(k),0xfecd9e,
          [.005,.008,.995,.24],light*.62)
      }
    }
  }
  const base=1.48+(tiers-1)*5.45+7.52
  turned(0,base-.45,0,.84,.79,.24,charcoal)
  turned(0,base+.29,0,.17,5.6,.11,bronze)
  for(let i=0;i<9;i++){
    const r=.96-i*.073,h=base+.72+i*.49
    turned(0,h,0,.2,.13,r,0x946229)
    turned(0,h+.13,0,r,.1,.19,0xe0b356)
  }
  turned(0,base+5.43,0,.22,.41,.39,bronze)
  turned(0,base+5.84,0,.39,.71,.01,0xffce71)
}

export function torii(b,frame,x,y,z,size,angle){
  const {p,beam,turned,lamp}=joinery(b,frame,x,y,z,size,angle)
  const wood=b.metal
  const paint=size>2?0xdb4620:vermillion
  for(const k of sides){
    const u=k*4
    turned(u,-.04,0,.66,1.51,.58,iron)
    turned(u,1.46,0,.57,8.36,.445,paint)
    turned(u,1.48,0,.62,.15,.57,bronze)
    turned(u,9.18,0,.53,.28,.75,0x9b2814)
    beam(u,9.54,0,1.67,.37,1.61,0x7d2719)
    beam(u,9.72,0,1.83,.14,1.7,bronze)
    for(const v of sides){
      beam(u+.71*v,7.31,0,.68,.18,.33,0x7c2210)
      beam(u,7.02,.54*v,.37,.47,.06,bronze)
    }
    beam(5.7*k,7.05,0,.22,.66,.59,iron)
    lamp(5.13*k,6.04,0,.43)
    b.lamps.push({position:p(5.13*k,6.04,0)})
  }
  beam(0,7,0,12,.58,.54,paint)
  beam(0,8.44,0,1.48,2.72,.6,bronze)
  beam(0,8.44,0,1.28,2.51,.68,0x292b30)
  // A double-sided enamel plaque. An eight-petal crest and the
  // character 光 are inlaid by hand so they need no installed font.
  for(const side of sides){
    const face=(u,h)=>p(-side*u,h,side*.352)
    const gild=(a,c,d,e,tint=0xf7c866)=>b.accent.quad(a,c,d,e,tint)
    for(let j=0;j<8;j++){
      const a=tau*j/8
      const petal=(r,t)=>face(r*Math.cos(a)-t*Math.sin(a),9.04+r*Math.sin(a)+t*Math.cos(a))
      gild(petal(.055,0),petal(.28,.09),petal(.41,0),petal(.28,-.09),j%2?0xd89839:0xf1b94d)
    }
    const stroke=(x,y,u,v,r=.044)=>{
      const t=r/Math.hypot(x-u,y-v),dx=(v-y)*t,dy=(x-u)*t
      gild(face(x-dx,y-dy),face(x+dx,y+dy),face(u+dx,v+dy),face(u-dx,v-dy))
    }
    stroke(0,8.51,0,8.02)
    stroke(-.39,8.39,-.22,8.12)
    stroke(.39,8.41,.2,8.13)
    stroke(-.5,8.02,.5,8.02)
    stroke(-.13,8.02,-.2,7.73)
    stroke(-.18,7.75,-.46,7.53)
    stroke(.13,8.02,.13,7.53)
    stroke(.13,7.57,.44,7.57)
    stroke(.41,7.54,.47,7.77)
  }
  // A continuous flared lintel, with the dark copper cap turning up at
  // both ends. Every span joins at the same height and depth.
  const n=b.detailed?18:10
  for(const [span,h,t,d,color] of [[7.55,9.76,.7,.64,paint],[7.82,10.46,.16,.71,0xe6bc77],
      [8,10.62,.38,.86,charcoal],[8.08,11,.1,.9,iron]]){
    const at=(i,k,up=0)=>{
      const u=(i*2/n-1)*span
      return p(u,h+up+.93*(u/8)**4,k*d)
    }
    for(let i=0;i<n;i++){
      for(const k of sides)wood.quad(at(i,k),at(i+1,k),at(i+1,k,t),at(i,k,t),color,undefined,k>0?1:.87)
      wood.quad(at(i,1,t),at(i+1,1,t),at(i+1,-1,t),at(i,-1,t),color,undefined,1.28)
      wood.quad(at(i,1),at(i+1,1),at(i+1,-1),at(i,-1),color,undefined,.41)
    }
    for(const i of [0,n])wood.quad(at(i,1),at(i,-1),at(i,-1,t),at(i,1,t),color,undefined,.72)
  }
  if(!b.detailed)return
  // A braided rope and folded strips hang under the cross beam.
  const line=u=>5.44+.065*u*u
  for(let i=0;i<24;i++){
    const a=i/3-4,d=(i+1)/3-4
    wood.quad(p(a,line(a),0),p(d,line(d),0),p(d,line(d)+.12,0),p(a,line(a)+.12,0),i%2?0xbb893d:0xc19651)
  }
  for(let j=-2;j<=2;j++){
    const u=1.18*j,h=line(u)
    // The bottom crease of each band is also the top of the next.
    const crease=(i,k)=>p(u+(i%2?.19:0)+k*.17,h+.08-.24*i,(i%2?.08:0)+.012)
    for(let i=0;i<4;i++)wood.quad(crease(i,0),crease(i,1),crease(i+1,1),crease(i+1,0),
      i%2?0xe9e2cb:0xfff8e1)
  }
}

// Leave the on-axis views through the gates and up the steps open.
// All garden furniture stands behind the circular retaining wall.
export function shrineGarden(b,frame,h,scale,angle,tree,random){
  const gate=angle!==0,small=h.inner<14
  const {x,y,z,inner}=h
  const origin=y+.28
  const {at}=frame(x,z,Math.cos(angle),Math.sin(angle))
  for(const side of sides)for(const across of gate?[false]:[true,false]){
    const point=(u,d,t=0)=>across?at(d*side,origin+t,u):at(u,origin+t,d*side)
    const first=gate?0:8.3*scale,last=inner-.66
    const count=Math.ceil((last-first)/3.1),step=(last-first)/count
    const w=small?1.38:1.91
    for(let j=0;j<count;j++){
      const a=first+step*j,d=a+step
      b.shrines.quad(point(-w,a,.03),point(w,a,.03),point(w,d,.03),point(-w,d,.03),
        j%2?0xd7d9d7:0xf7f1ed,stone)
    }
    for(const hand of sides){
      const [px,py,pz]=point(hand*(w+.84),inner-(small?2.7:4.1))
      const {beam,turned}=joinery(b,frame,px,py,pz,small?.79:1.1,angle)
      beam(0,.14,0,.97,.31,.97,0x817d77)
      beam(0,.37,0,.75,.16,.75,0xa09f96)
      turned(0,.44,0,.28,.83,.18,0x797875,b.metal,6)
      beam(0,1.3,0,.82,.18,.82,0x817e7a)
      beam(0,1.65,0,.52,.55,.52,0xffbb58,b.accent)
      for(const k of sides)for(const j of sides)beam(.27*k,1.65,.27*j,.1,.59,.1,0x464642)
      beam(0,1.98,0,1.12,.16,1.12,charcoal)
      turned(0,2.05,0,.62,.31,.09,0x545753,b.metal,8)
      turned(0,2.36,0,.12,.21,.032,0x5c5c53,b.metal,6)
    }
  }
  // Keep the coast's original random sequence independent of island size.
  for(let j=0;j<12;j++){
    const r=random()
    if(small&&j%3===1)continue
    const a=(Math.floor(j/3)+.5+(j%3-1)*(small?.16:.265)+(r-.5)*.055)*tau/4
    const radius=inner-(small?1.52:1.7+(j%3===1?3:1)*r)
    const base=at(radius*Math.cos(a),origin-.04,radius*Math.sin(a))
    tree(...base,(small?3.5:4.4)+r*(small?1.8:4.4),j%4===1?3:2,small?0xff8141:r<.4?0xffb376:0xffeac3)
  }
}

import {doorBank,lantern,plaque,soffit,runner,balustrade} from './gotham-portals.js'
import {bed} from './gotham-ornament.js'
import {clockFace} from './gotham-art.js'
import {Batch} from './scenery.js'
import {both,tau,iron,slate,coal,brass,bronze,gold,ice,limestone,glass} from './gotham-masonry.js'

const copper=0x629387,pearl=0xf3dbb4,clay=0x755242,stone=0x9297a0,blue=0x82d2ff

// All jets share a mesh. The simulation clock advances the highlights
// along parabolic paths, including in the wet pavement reflection.
export function fountainSpray(clock){
  return new Batch('Gotham · fountain jets',null,{
    transparent:true,depthWrite:false,
    onBeforeCompile(shader){
      shader.uniforms.flowTime=clock
      shader.vertexShader='varying vec2 arcUV;\n'+shader.vertexShader.replace('#include <begin_vertex>',
        '#include <begin_vertex>\narcUV=uv;')
      shader.fragmentShader='varying vec2 arcUV;uniform float flowTime;\n'+
        shader.fragmentShader.replace('#include <opaque_fragment>',`
          float stream=arcUV.y-flowTime;
          float foam=sin(stream*25.)*.13+sin(46.*stream+arcUV.x*6.)*.16;
          if(arcUV.y<0.){
            float strand=arcUV.x*77.+sin(stream*6.+arcUV.x*17.)*.86;
            float ripple=sin(strand*.39+stream*3.4)+cos(strand*1.65-stream*2.);
            float spray=sin(stream*31.+ripple*3.5+sin(strand));
            foam=.092*ripple+.096*spray+.042*sin(arcUV.y*64.-flowTime*28.+strand*2.);
          }
          diffuseColor.a=(.57+foam)*(1.-smoothstep(.26,.505,abs(arcUV.x-.5)));
          outgoingLight*=1.03+foam;
          #include <opaque_fragment>
        `)
    }
  })
}

function circus(s){
  const {b,near,far,d,drum,box,glow,solid,ground,lit,at,halo}=s
  const c=d/2
  if(!near){
    // Leave room to circle the pool. Only the actual plinth and
    // narrow stone lip stop a car, never the entire paved square.
    drum(0,0,c,20,.26,stone,20,48)
    drum(0,.24,c,16,.85,limestone,16,48)
    drum(0,1.09,c,15.17,.025,0x3c8499,15.17,48)
    drum(0,1.1,c,6,.88,slate,5,32)
    drum(0,1.97,c,4.1,4.6,copper,2.68,24)
    drum(0,6.45,c,2.58,.81,brass,5.3,24)
    drum(0,7.2,c,2.1,17,copper,1.26,16)
    drum(0,24.1,c,1.67,1.3,brass,2,16)
    drum(0,25,c,1.52,12,gold,.04,12,lit)
    if(far)return
    // West walk connects directly to the curb on Reservoir Drive.
    ground(-61,c,10.6,15,0xcfc8bd,.063)
    for(const dir of both){
      ground(-45,c+dir*7.5,42,.24,limestone,.071)
      for(const X of [-59,-48]){
        box(X,.69,c+dir*8,.29,1.36,.29,iron)
        box(X,1.29,c+dir*8,.31,.18,.31,gold,lit)
        glow(X,1.29,c+dir*8,12,gold,.64)
        solid(X,c+dir*8,.29,.29,1.4)
      }
    }
    solid(0,c,7.6,7.6,37,6.7)
    for(let i=0;i<24;i++){
      const a=tau*i/24,X=Math.sin(a),Z=Math.cos(a)
      const [x,,z]=at(15.5*X,0,c+15.5*Z)
      b.solid(x,z,4.3,1.2,1.08,-a)
      if(i%3){
        const [u,,v]=at(25*X,0,c+25*Z)
        b.solid(u,v,4,.74,1.16,-a)
      }
      if(i%3===0)glow(13*X,2,c+13*Z,19,ice,.78)
    }
    for(let i=0;i<12;i++){
      const a=tau*(i+.5)/12,X=32*Math.sin(a),Z=c+32*Math.cos(a)
      drum(X,.01,Z,.64,.77,stone)
      drum(X,.78,Z,.147,5.24,iron)
      drum(X,6,Z,.34,.68,gold,.54,8,lit)
      drum(X,6.68,Z,.69,.61,iron,.01)
      halo(X,6.2,Z,6,gold)
      glow(X,4,Z,19,gold)
      solid(X,Z,1.19,1.19,6.78)
    }
    for(const i of both)for(const j of both){
      ground(40*i,c+j*40,26,26,0xb2cf97,.059,b.lawn??b.walk)
      solid(39*i,c+j*39,.85,.85,14)
    }
    return
  }
  for(let i=0;i<24;i++){
    const a=tau*i/24,x=Math.sin(a),z=Math.cos(a)
    const dot=(r,y,t)=>at(x*r+t*z,y,c+z*r-t*x)
    const start=i%2?7.33:1.56,end=14.48
    for(let k=0;k<18;k++){
      const q=j=>j/18
      const p=(j,t)=>{
        const f=q(j),r=(i%2?4.99:5.81)+(end-(i%2?4.99:5.81))*f
        return dot(r,start*(1-f)+1.044*f+f*(1-f)*(i%2?9:17),t*.24)
      }
      const water=b.spray??lit
      water.quad(p(k,-1),p(k,1),p(k+1,1),p(k+1,-1),0xbbeeff,[0,q(k)*3+i,1,q(k+1)*3+i])
    }
    const X=15.02*x,Z=c+15.02*z
    drum(X,1.13,Z,.33,.075,ice,.33,8,lit)
    if(i%2===0){
      halo(X,1.36,Z,3,ice,.51)
      box(1.8*x,14.76,c+1.8*z,.164,14.89,.183,brass)
    }
    if(i%3){
      const [X,,Z]=at(25*x,0,c+25*z)
      const f=b.frame(X,Z,z,x)
      f.box(0,.51,0,4,.157,.79,clay,b.relief)
      for(const sign of both)f.box(sign*1.61,.29,0,.27,.5,.64,iron,b.relief)
      for(let j=0;j<4;j++)f.box(0,.71+j*.12,-.33,4,.097,.1,clay,b.relief)
    }
  }
}

// Stack setbacks by measured floor height. Each tower has its own
// footprint, window cadence, light bands, crown and street entrance.
function stack(s,tiers,tint,band,kind){
  let y=0
  for(const [W,D,top,k=kind,u=0,v=s.d/2] of tiers){
    s.level(y,W,top-y,D,k,tint,u,v)
    s.box(u,top-.63,v,W+.56,1.24,D+.56,band)
    if(!s.far)s.box(u,top-1.58,v,W+.21,.28,D+.21,iron)
    if(!s.far||top>=85)s.box(u,top-.26,v,W+.67,.185,D+.67,tint,s.lit)
    y=top
  }
}

function buttress(scene,x,h,w,depth,color,material){
  const {box,beam}=scene
  box(x,h*.46,0,w,h*.92,depth,color,material)
  beam([x-w*.5,h*.89,0],[x,h,w*.074],w*.47,color,material,depth)
  beam([x+w*.5,h*.89,0],[x,h,w*.074],w*.47,color,material,depth)
}

function wayne(s){
  const {w,d,near,far,box,solid,glow,wall,beam,lit,drum,halo,at}=s
  if(!far)for(const sign of both)bed(s,sign*12.14,-13.4,3.55,9.78,.83,slate)
  if(!near){
    stack(s,[[w,d,34,7],[69,57,79],[57,49,164],[47,41,222],[39,34,247],[28,27,264],[19,21,281]],0xb9b6b2,0x45404a,6)
    for(const a of both)for(const dir of both){
      const u=a*29,v=d*.5+dir*22.6
      s.level(34,9.18,112,9.19,7,0xbcb5ac,u,v)
      drum(u,146,v,6,5,copper,4.43,8)
      drum(u,151,v,4.44,35,bronze,.08,8)
      for(let i=-1;i<=1;i++){
        beam([u+i*3.4,151,v+dir*3.27],[u,185,v+dir*.23],.23,gold,lit)
      }
      for(const [r,h] of [[16.5,258],[8.44,305]]){
        const x=a*r,z=d*.5+r*.93*dir
        drum(x,h-42,z,3.34,19,slate,2.66,8)
        drum(x,h-23,z,2.9,23,copper,.023,8)
      }
    }
    drum(0,281,33,10.32,9,copper,7.14,8)
    drum(0,290,33,7.14,37,copper,.31,8)
    for(let i=0;i<8;i++){
      const angle=i*tau/8,x=Math.sin(angle),z=Math.cos(angle)
      const edge=(r,y,v)=>at(x*r-z*v,y,33+z*r+x*v)
      lit.quad(edge(7.41,290,-.22),edge(7.41,290,.22),edge(.36,326,.076),edge(.36,326,-.076),gold)
    }
    drum(0,323,33,.38,14,brass,.078,8,lit)
    if(far)return
    solid(0,d/2,w,d,337,34)
    solid(0,-3.2,47,6.5,1.46)
    if(s.b.ultra){
      glow(0,4.96,-5.66,16.7,0xffc37a,1.29)
      for(const side of both)glow(10.41*side,1.17,-14.2,11,0xffc688,.84)
    }
    box(0,.73,-1.36,47,1.47,3,limestone)
    for(const face of [s,s.flank(0),s.flank(1),s.flank(-1)]){
      const D=face.d
      face.box(0,14,-.46,face.w,28,.98,slate)
      for(let i=-4;i<=4;i++){
        const x=i*face.w*.106
        if(face!==s||Math.abs(i)>1)buttress(face,x,35,1.74,3,0x8a8080)
        const u=x*.63
        face.box(u,111,D*.157,1.42,106,1.68,0x473e3d)
        face.wall(u,112,D*.157-.91,.153,102,gold,lit)
        face.box(u*.7,193,D*.191,.87,58,1.67,copper)
      }
      face.box(0,32.31,-.3,face.w+.45,1.14,1.6,copper)
    }
    for(const side of both){
      box(11.2*side,14,-1.42,1.69,28,4.35,copper)
      glow(side*14,6,-6,27,0xffca79,.78)
      glow(side*32,4,-3,17,0x8cbadb,.62)
      for(let i=0;i<3;i++){
        const x=side*(11.69+1.74*i)
        box(x,24-i*3,-1.48,2.31,2.3,2.23,slate)
        box(x,25-i*3,-1.91,2.42,.25,2.43,brass)
        drum(x,25-i*3,-2,1.09,8.5,bronze,.045,8)
      }
    }
    return
  }
  for(const face of [s,s.flank(1),s.flank(-1),s.flank(0)]){
    face.stone(0,12.16,-1,face.w,24.27,0x978b85)
    for(let i=-4;i<4;i++){
      if(face===s&&Math.abs(i+.5)<1.35)continue
      const x=(i+.5)*face.w*.106
      face.window(x,2.45,-1.16,5.25,17.27,0,bronze,true)
      face.art(i%3?'hearth':'twilight',x,9.89,-1.38,4.68,14.14,1.45)
      for(const a of both){
        face.wall(x+a*1.17,9.67,-1.52,.132,14.36,copper)
        face.beam([x+a*2.8,17.26,-1.39],[x,22.46,-1.39],.32,limestone)
      }
      for(let j=0;j<3;j++)face.wall(x,7+j*4,-1.56,5.28,.168,iron)
    }
  }
  s.stairs(0,-2.87,46.5,8,.182,.443)
  s.window(0,2,-1.24,16.5,22.85,0,bronze,true)
  if(s.b.ultra)wayneCourt(s)
  else for(let j=-2;j<=2;j++){
    const x=j*3.3
    s.doors(x,1.48,-1.68,2.89,bronze,gold)
    box(x,6.62,-3,.11,.18,5.17,brass)
  }
  // Above the sightline from the kerb, leave daylight over the canopy.
  // Bronze inlay, cut from four folded plates and framed in warm light.
  for(const sign of both){
    for(const y of [1.54,1.91,2.28]){
      beam([0,14.6+y,-1.63],[sign*2.65,9.2+y,-1.63],.32,gold,lit)
      beam([sign*2.65,9.2+y,-1.63],[sign*6.41,17.8+y,-1.63],.32,gold,lit)
    }
    box(sign*8.93,9.14,-1.82,.81,15.27,1.67,bronze)
    wall(sign*8.93,10.72,-2.713,.32,9.8,gold,lit)
    halo(sign*8.93,9.2,-2.89,6.7,gold,.61)
    for(const x of [17.43,21.32]){
      box(sign*x,2.56,-2.77,.98,3,1.07,stone)
      drum(sign*x,4.04,-2.77,.57,1.67,gold,.34,10,lit)
      drum(sign*x,5.71,-2.77,.55,.88,bronze,.02)
    }
  }
  box(0,6.38,-3.72,21,.73,5.76,copper)
  box(0,7.19,-6.48,21.6,2.41,.55,iron)
  s.sign(0,7.19,-6.81,17)
  for(const sign of both){
    const a=at(sign*11.1,25,-2.12),c=at(sign*5.4,25,-2.12),e=at(sign*12,20,-2.12)
    s.body.quad(a,c,e,e,brass)
  }
}


// Carry the bronze fins from the arch down to the fixed lobby lights
// and the handrails. The stairs leave a broad central path.
function wayneCourt(s){
  const {box,wall,beam,lit}=s
  const axis=0x293d3c
  doorBank(s,0,1.48,-1.68,5,3.29)
  soffit(s,20.67,5.998,-6.35,-1.46,bronze,0xffdfa3,19)
  for(let j=-2;j<=2;j++){
    const x=j*3.29
    box(x,5.597,-1.74,3.31,.46,.456,iron)
    for(let i=-3;i<=3;i++)wall(x+i*.42,5.59,-2.01,.126,.329,brass)
    box(x,5.923,-3.84,.118,.176,4.71,brass)
  }
  for(const sign of both){
    for(const u of [5.02,15.04,22.99])balustrade(s,sign*u,-2.92,1.46,3.51)
    for(const [x,h] of [[13.89,4.57],[18.93,5.34]]){
      const u=sign*x
      box(u,1.87,-2.55,.687,1.18,1.065,slate)
      lantern(s,u,h,-3.1,1.36)
    }
    for(const x of [17.43,21.32]){
      for(const y of [1.6,1.86,3.89,4.05])box(sign*x,y,-2.77,1.13,.104,1.23,bronze)
      for(const i of [-1,0,1]){
        box(sign*x+i*.31,2.86,-3.324,.086,1.83,.081,slate)
        box(sign*x+i*.24,4.87,-3.22,.052,1.664,.054,bronze)
      }
    }
    // Folded bronze reveals and the identity plaques at eye height.
    const u=sign*11.2
    for(let i=-2;i<=2;i++){
      box(u+i*.304,11.86,-3.62,.121,20.6-Math.abs(i)*.54,.154,bronze)
      wall(u+i*.304,11.86,-3.72,.045,20.45-Math.abs(i)*.54,brass)
    }
    plaque(s,'wayne',u,3.44,-3.91,1.433,2.017)
    for(const x of [8.86,9.54]){
      beam([x*sign,6.24,-6.81],[sign*(x+.93),7.19,-6.81],.115,brass)
      beam([x*sign,8.14,-6.81],[sign*(x+.93),7.19,-6.81],.115,brass)
    }
    for(const z of [-9.12,-13.4,-17.68]){
      box(sign*10.32,.66,z,.54,1.33,.54,iron)
      box(sign*10.32,1.54,z,.37,.44,.37,gold,lit)
      box(sign*10.32,1.82,z,.58,.14,.58,bronze)
      s.halo(sign*10.32,1.56,z,2.18,gold,.5)
    }
  }
  for(const h of [6.04,8.37]){
    box(0,h,-6.74,21.76,.16,.327,bronze)
    wall(0,h,-6.916,21.66,.071,gold,lit,.85)
  }
  for(let j=0;j<8;j++){
    const v=-2.88-j*.443,y=(8-j)*.182
    runner(s,0,v,v-.43,8.58,axis,brass,y+.018)
    wall(0,y-.088,v-.468,8.58,.164,axis)
  }
  runner(s,0,-6.47,-10.96,8.58,axis)
  for(const dir of both){
    s.ground(dir*6.44,-13.09,.21,12.1,bronze,.048,s.body)
    s.ground(dir*6.88,-13.09,.47,12.1,iron,.048,s.body)
  }
}

// The crown is an open, illuminated lozenge seen end-on from Diamond
// Avenue. Paired blade signs repeat the detail on the jewellers' arcade.
function diamond(s){
  const {near,far,w,d,solid,box,beam,lit,wall,at,body,glow}=s
  if(!near){
    stack(s,[[w,d,24,0],[35,31,157],[28,24,195],[24,21,211],[20,17,222],[15,14,234],[10,9,242]],
      pearl,bronze,6)
    for(const side of both){
      const point=(x,y)=>[side*x,y,d/2]
      beam(point(0,273),point(7.4,252),.83,gold,lit)
      beam(point(7.4,252),point(0,236),.83,gold,lit)
      for(const i of [1,2,3]){
        const X=side*(15.8-i*2.1)
        box(X,88.2,2,1.12,136,1.5,bronze)
        wall(X,88,1.19,.22,132.7,gold,lit)
      }
    }
    s.drum(0,242,d/2,1.83,43,brass,.17,8)
    if(far)return
    solid(0,d*.5,w,d,285,24)
    for(const side of both){
      box(side*13,7.1,-.83,2.83,14.31,1.77,iron)
      wall(side*13,7.5,-1.76,.19,13.49,gold,lit)
      glow(side*13,6,-4,18,0xffc36c)
      glow(side*2,3,-5,10,ice,.58)
      if(side>0)for(const y of [24,155,193,209,220,232])box(0,y-.92,17.5,Math.max(6,42-(y-24)*.13),.27,1.04,brass)
    }
    box(0,8.11,-.29,w,16.31,.68,iron)
    box(0,5.69,-3,21.8,.73,6.23,bronze)
    box(0,6.27,-6.13,22.14,1.88,.34,iron)
    return
  }
  if(s.b.ultra)gallery(s)
  s.stone(0,19.56,-.12,w,6.77,0xb29d7b)
  for(let i=-2;i<=2;i++){
    if(!s.b.ultra){
      s.doors(3.39*i,.16,-.93,3.13,bronze)
      box(i*3.66,4.47,-.93,.35,1.24,.33,bronze)
    }
    box(i*3.66,5.31,-3.48,.32,.081,4.84,gold,lit)
  }
  s.sign(0,6.31,-6.35,18)
  for(let i=-3;i<=3;i++){
    const x=i*3.29
    wall(x,11.53,-.81,3.11,8.84,glass)
    s.art('hearth',x,11.77,-.88,2.98,8.21,1.41)
    for(const sign of both){
      beam([x,8.24,-1],[x+sign*1.22,10.94,-1],.11,brass)
      beam([x,15.34,-1],[x+sign*1.22,10.94,-1],.11,gold,lit)
    }
  }
  for(const side of both){
    const x=side*17.17
    for(const sign of both){
      const P=(u,y,v)=>at(x+u*sign,y,v)
      body.quad(P(0,9,-1.27),P(2.31,12.88,-1.09),P(0,19.82,-1.22),P(0,12.88,-2.26),sign>0?brass:pearl)
      beam([x,9,-1.38],[x+sign*2.31,12.88,-1.31],.23,ice,lit)
      beam([x,19.82,-1.38],[x+sign*2.31,12.88,-1.31],.19,ice,lit)
    }
    s.window(x,.68,-.85,4.88,6.28,0,brass,true)
    s.art('twilight',x,2.66,-1.03,4.54,3.6,1.43)
    if(!s.b.ultra)for(let i=-2;i<=2;i++){
      const a=x+i*.78
      box(a,1.21,-1.31,.56,.97,.21,bronze)
      s.drum(a,1.7,-1.32,.21,.37,ice,.09,6,lit)
    }
    const face=s.flank(side)
    for(let j=-2;j<=2;j++){
      face.window(j*6.22,.83,-.21,5.51,8.73,0,bronze,true)
      face.art('hearth',j*6.22,3.73,-.39,5.19,5.29)
    }
  }
}

// Narrow glass cases along the jewellers’ arcade. Each stone has a
// coloured girdle, a faceted pavilion and a small clear table on top.
function gallery(s){
  const {box,wall,lit,body,at,beam}=s
  doorBank(s,0,.081,-1.11,3,3.46)
  runner(s,0,-1.613,-5.649,10.51,0x192639,brass)
  box(0,4.62,-1.034,10.84,1.126,.594,iron)
  for(let j=-6;j<=6;j++){
    const x=j*.736
    for(const a of both){
      beam([x,4.268,-1.46],[x+a*.183,4.601,-1.46],.056,brass)
      beam([x,5.022,-1.46],[x+a*.183,4.601,-1.46],.056,gold,lit)
    }
  }
  for(const y of [5.355,7.261])box(0,y,-6.321,22.413,.149,.227,brass)
  for(const sign of both){
    const u=sign*6.958
    box(u,2.552,-1.16,3.487,5.28,.813,iron)
    s.art('twilight',u,2.77,-1.643,2.916,4.58)
    for(const a of both){
      box(u+a*1.687,2.708,-1.622,.247,5.416,.44,bronze)
      wall(u+a*1.687,2.708,-1.863,.073,5.172,gold,lit)
      beam([u,4.712,-1.817],[u+a*1.34,2.939,-1.817],.073,ice,lit)
      beam([u,1.631,-1.817],[u+a*1.34,2.939,-1.817],.073,brass)
    }
    plaque(s,'diamond',u,2.925,-1.938,1.676,1.631)
    for(const x of [9.272,10.21]){
      box(sign*x,2.651,-.956,.299,5.286,.488,bronze)
      wall(sign*x,2.789,-1.214,.114,4.92,brass)
    }
    lantern(s,sign*11.297,2.813,-1.339,1.34)
    const x=sign*17.17
    box(x,.667,-1.448,4.649,.33,.68,iron)
    for(const h of [.861,2.892]){
      box(x,h,-1.443,4.746,.14,.734,bronze)
      wall(x,h,-1.837,4.63,.043,brass)
    }
    for(let j=-2;j<=2;j++){
      const p=x+j*.772,d=-1.38,y=1.514+(.21*(2-Math.abs(j)))
      box(p,(y+.82)/2,d,.536,y-.83,.48,glass)
      box(p,y,d,.573,.062,.487,brass)
      box(p,y+.127,d,.042,.268,.042,gold)
      const shade=[ice,0x39c7c5,0xfa5972,0xebb66d,ice][j+2]
      const q=(j,Y,r)=>at(p+Math.sin(j*tau/8)*r,y+Y,d+Math.cos(j*tau/8)*r)
      for(let i=0;i<8;i++){
        const l=q(i,.424,.268),r=q(i+1,.424,.268),tip=at(p,y+.208,d)
        body.quad(l,r,tip,tip,shade,undefined,i%3*.34+.57)
        lit.quad(l,r,q(i+1,.553,.132),q(i,.553,.132),shade,undefined,i%2?.44:1.27)
      }
      for(const a of both)wall(p+a*.354,1.884,-1.827,.02,1.909,bronze)
    }
    if(s.b.panes)s.f.wall(s.b.panes,x,1.883,-1.813,4.578,1.902,undefined,0x9aa8be)
  }
}

// Hotel podium with revolving glass vestibules, a clock and two
// covered taxi stands. A planted forecourt opens onto South Broadway.
function plaza(s){
  const {b,near,far,w,d,box,lit,glow,solid,wall,beam,drum}=s
  if(!near){
    stack(s,[[w,d,17,7],[46,41,42],[38,35,168],[32,29,191],[26,21,202],[18,15,211]],0xf6bd89,copper,0)
    for(let j=-2;j<=2;j++){
      const x=j*3.7,h=18-4.15*Math.abs(j)
      box(x,211+h/2,d/2,2.19,h,11,bronze)
      wall(x,211+h/2,d/2-5.57,.71,h,gold,lit)
    }
    if(far)return
    solid(0,d/2,w,d,230,17)
    box(0,6.32,-.46,w,12.71,.98,0x604338)
    for(const side of both){
      for(let j=0;j<7;j++){
        const x=side*(2+j*3.16)
        if(j)box(x,9,-1,.54,18,.89,limestone)
        box(x*.79,103,3.98,.31,120,.61,bronze)
      }
      if(side>0)for(const y of [27,40,165,189]){
        const width=y<45?46.27:y===165?38.26:32.25
        box(0,y,d/2,width,1.16,y<45?41.24:y===165?35.22:29.28,bronze)
      }
      for(const x of [9.03,20.49]){
        drum(side*x,0,-6.71,.29,4.92,copper)
        solid(side*x,-6.71,.58,.58,4.94)
      }
      box(side*14.75,4.87,-4,13,.63,7.49,0x772331)
      glow(side*15,3.61,-6,15,0xffb255,.97)
      box(side*16,.53,-13.29,7.6,.97,2.47,limestone)
      solid(side*16,-13.29,7.6,2.47,6.84,1.03)
    }
    box(0,6.34,-3.42,16.71,.61,6.47,bronze)
    glow(0,3,-5,19,gold,1)
    return
  }
  for(let i=-6;i<=6;i++){
    const x=i*3.19
    if(Math.abs(i)>=3)s.art('hearth',x,2.37,-1.16,2.91,4.28,1.4)
    if(Math.abs(i)>1){
      s.window(x,5.66,-1.02,2.79,6.22,0,limestone,true)
      s.art('hearth',x,8.18,-1.23,2.36,4.21,1.58)
    }
    if(Math.abs(i)>1)box(x,12.74,-1,.44,.97,1.19,brass)
  }
  box(0,6.58,-6.63,17.6,2.06,.32,0x611923)
  s.sign(0,6.59,-6.84,15.74)
  for(const dir of both){
    for(let j=0;j<12;j++)box(dir*(8.82+j*1.09),4.48,-7.37,.51,.097,.17,gold,lit)
    for(const x of [9.03,20.49]){
      for(const y of [.12,.62,3.94,4.35])drum(x*dir,y,-6.71,.47,.17,brass)
      beam([x*dir,3,-6.71],[dir*(x+(x<10?1.8:-1.8)),4.77,-6.71],.214,copper)
    }
    const x=dir*3.98
    if(!b.ultra)s.doors(x,.16,-1.27,4.41,bronze)
    drum(x,4.11,-2.61,2.51,.27,brass)
    for(let i=0;i<=10;i++){
      const a=tau*i/20,X=x+2.26*Math.cos(a),Z=-2.61-2.26*Math.sin(a)
      if(i>3&&i<7)continue
      box(X,2.14,Z,.119,4,.119,copper)
      if(i===3||i===10||!b.panes)continue
      const A=a+tau/20
      const p=(a,h)=>s.at(x+2.26*Math.cos(a),h,-2.61-2.26*Math.sin(a))
      b.panes.quad(p(a,.2),p(A,.2),p(A,4.18),p(a,4.18),0x91d5ec)
    }
  }
  if(b.ultra)hotelCourt(s)
  box(0,12.19,-1.39,7.39,7.63,.39,bronze)
  clockFace(s.f,b.signs,s.body,0,12.19,-1.585,6.77,1.22)
}


function hotelCourt(s){
  const {box,lit,wall,beam,drum}=s
  const red=0x952036,enamel=0x551524
  soffit(s,16.6,6.012,-6.48,-1.22,0x58332a,0xffe9a9,13)
  box(0,5.974,-3.18,2.39,.15,2.57,bronze)
  for(let i=0;i<3;i++){
    const r=1.19-i*.25
    drum(0,5.343-.37*i,-3.18,r,.37,0xffdf9a,r,18,lit)
    drum(0,5.268-.37*i,-3.18,r+.067,.094,brass,r+.067,18)
  }
  s.halo(0,5.08,-3.18,3.7,gold,.44)
  box(0,2.54,-1.49,2.38,5.14,1.08,bronze)
  plaque(s,'plaza',0,2.62,-2.109,2.06,2.87)
  for(const y of [5.578,7.57])box(0,y,-6.77,17.75,.134,.204,brass)
  for(const dir of both){
    const x=dir*3.98
    doorBank(s,x,.12,-1.27,1,4.55)
    runner(s,x,-4.37,-11.77,4.12,red)
    lantern(s,dir*6.86,2.76,-1.94,1.28)
    drum(x,.076,-2.61,2.417,.12,bronze,2.417,24)
    drum(x,.2,-2.61,2.286,.016,glass,2.286,24)
    drum(x,.22,-2.61,.136,3.87,brass,.136,10)
    // Revolving door leaves behind the two outer arcs of glass.
    for(const a of [.46,2.68]){
      const px=x+2.04*Math.cos(a),pz=-2.61-2.04*Math.sin(a)
      box(px,2.14,pz,.076,3.86,.088,bronze)
      const corners=(r,y)=>s.at(x+r*Math.cos(a),y,-2.61-r*Math.sin(a))
      const pane=(mat,h,H,color)=>mat?.quad(corners(.13,h),corners(2.07,h),corners(2.07,H),corners(.13,H),color)
      pane(s.b.panes,.22,4.088,0xa7c4d9)
      for(const y of [.27,1.33,3.971])pane(s.body,y,y+.11,brass)
    }
    drum(x,4.39,-2.61,2.38,.086,gold,2.38,24,lit)
    drum(x,4.49,-2.61,2.46,.12,bronze,2.46,24)
    const bedX=dir*16
    box(bedX,.986,-13.29,7.774,.179,2.653,0xd2bba0)
    s.ground(bedX,-13.29,7.4,2.386,0x201b18,1.091,s.body)
    for(const h of [.261,.775])wall(bedX,h,-14.55,7.589,.052,brass)
    const e=dir*14.75
    box(e,4.54,-7.71,13,.641,.17,enamel)
    for(const h of [4.21,4.78,5.147]){
      box(e,h,-7.76,13.11,.082,.166,brass)
    }
    for(let i=0;i<16;i++){
      const p=dir*(8.74+i*.8)
      box(p,4.514,-7.81,.38,.48,.075,red)
      wall(p,4.52,-7.854,.056,.45,brass)
      box(p,4.16,-7.73,.168,.14,.136,gold,lit)
    }
    for(const X of [9.03,20.49]){
      drum(X*dir,.28,-6.71,.407,.259,iron,.407,10)
      for(let j=-1;j<=1;j++)wall(X*dir+j*.11,2.31,-7.012,.027,3.12,brass)
    }
    for(let i=0;i<5;i++){
      const p=dir*(7.97+i*.121)
      beam([p,5.62,-6.84],[p+dir*.27,6.68,-6.84],.058,brass)
      beam([p+dir*.27,6.68,-6.84],[p,7.51,-6.84],.058,brass)
    }
  }
}

// Split office slabs step in opposite directions around two glazed
// sky bridges. At the base the large braces form three retail bays.
function uptown(s){
  const {near,far,lit,box,wall,level,beam,solid,glow}=s
  if(!near){
    level(0,43,18,36,4)
    for(const side of both){
      const x=side*12.67,h=side<0?226:184
      level(18,17.47,h-35,33,5,0xc9e5f6,x)
      level(h-17,13.4,16.6,26,4,0x95b4c6,x-1.7*side)
      box(x-1.7*side,h,18,13.87,.55,26.43,blue,lit)
      // Preserve the outer 33 m curtain wall behind a pair of corner
      // columns. Their illuminated edges continue onto the rear face.
      const end=s.flank(side),base=h-17,crown=x-1.7*side
      for(const sign of both){
        const z=18+sign*16.37
        box(x+side*8.54,(base+18)*.5,z,.79,base-18,.76,slate)
        box(x+side*8.83,(base+18)*.5,z+sign*.34,.37,base-18,.32,blue,lit)
        for(const k of both)box(crown+sign*6.55,h-8.49,18+k*12.92,.42,16.88,.373,iron)
      }
      box(x,base,18,17.86,.74,33.58,slate)
      box(crown,h+.53,18,11.41,1,23.43,iron)
      box(crown,h+1.59,18,8.55,1.37,16.37,slate)
      box(crown,h+2.33,18,8.83,.24,16.65,stone)
      for(const sign of both)box(crown+sign*3.95,h+2.76,18+sign*7.69,.32,.61,.32,0xff4931,lit)
      if(far)continue
      // Repeat the front bracing in two bays along the returns. Spanning
      // the exact available height avoids a short flattened last truss.
      const n=Math.round((base-18)/18),rise=(base-18)/n
      for(let j=0;j<n;j++){
        const y=18+j*rise,top=y+rise,dir=j%2?1:-1
        for(const sign of both){
          const z=18+sign*16.78
          beam([x-8*dir,y,z],[x+8*dir,top,z],.67,stone)
          box(x,y,z,17,.39,.37,iron)
          const u=sign*8.09
          end.beam([u-sign*dir*8,y,-.147],[u+sign*dir*8,top,-.147],.53,stone)
        }
        end.box(0,y,-.116,32.53,.384,.45,slate)
        end.box(0,y,-.366,.921,1.17,.18,iron)
        if(j%3===1)end.wall(0,y+.23,-.373,31.91,.123,ice,lit,.72)
      }
      end.box(0,(base+18)*.5,-.115,.488,base-18,.33,slate)
      for(let j=-4;j<=4;j++){
        box(crown,h+2.51,18+j*1.71,8.26,.14,.13,iron)
        for(const sign of both)box(crown+sign*6.69,h-8.55,18+j*2.9,.27,16.87,.22,stone)
      }
    }
    for(const y of [69,145]){
      level(y,10.53,8.87,22,4)
      box(0,y-.18,18,16,.48,23,blue,lit)
      box(0,y+8.97,18,16,.48,23,stone)
    }
    if(far)return
    solid(0,18,43,36,18)
    for(const x of [-12.67,12.67])solid(x,18,17.47,33,x<0?226:184)
    for(const face of [s,s.flank(-1),s.flank(1),s.flank(0)]){
      face.box(0,7.68,-.26,face.w,15.36,.61,iron)
      face.box(0,16.1,-.61,face.w+.81,.44,1.47,stone)
      for(let j=-1;j<=1;j++)for(const a of both){
        const Y=face===s&&j===0?5.18:0
        face.beam([j*face.w/3,15.9,-.96],[(j+a*.48*(1-Y/15.9))*face.w/3,Y,-.96],.51,stone,face.body,.61)
      }
    }
    for(const side of both)glow(14*side,6,-3,16,0x62bcff)
    box(0,5.11,-3,15,.38,5.81,slate)
    glow(0,5,-3,14,ice,.69)
    return
  }
  for(const face of [s,s.flank(1),s.flank(-1),s.flank(0)]){
    const W=face.w/9
    for(let j=-4;j<=4;j++){
      const x=j*W
      face.art(j%3?'twilight':'hearth',x,10.26,-.66,W-.21,10.39,1.57)
      if(face===s&&Math.abs(j)<2){
        if(!s.b.ultra)face.doors(x,.09,-.89,W-.51,slate,ice)
      }
      else face.art('twilight',x,2.48,-.66,W-.21,4.63,1.5)
      face.box(x+W/2-.084,7.96,-.77,.11,15.05,.19,stone)
      face.box(x,5,-.78,W,.16,.29,blue,lit)
    }
  }
  if(s.b.ultra)exchangeCourt(s)
  for(let j=-5;j<=5;j++)box(j*1.39,4.86,-3,.087,.07,5.74,ice,lit)
  box(0,5.91,-5.81,18,1.87,.42,coal)
  s.sign(0,5.96,-6.09,17.33)
  for(const side of both){
    box(side*15,1.66,-1.63,6.61,3.32,.48,slate)
    wall(side*15,1.66,-1.88,6.17,3,ice,lit)
    s.art('seal',side*15,1.66,-1.92,5.93,2.72)
  }
}

// A continuous ticker wraps the public sides of the trading hall.
// Use a separate panel per quote so the numbers stay legible at an angle.
function exchangeCourt(s){
  const {box,lit,wall,beam}=s
  doorBank(s,0,.076,-.94,3,4.54,'atrium')
  for(const h of [5.045,6.864])box(0,h,-5.972,18.17,.112,.27,slate)
  for(const side of both){
    const face=s.flank(side)
    for(const [f,start,n,t] of [[s,side*14.6,3,3.975],[face,0,8,4.13]]){
      for(let j=0;j<n;j++){
        const x=start+(j-(n-1)/2)*t
        plaque(f,(j+(side<0?1:0))%2?'quoteA':'quoteB',x,4.528,-1.392,t-.157,.584)
      }
      f.box(start,4.094,-1.314,t*n,.146,.373,slate)
      f.wall(start,3.978,-1.362,t*n,.082,ice,lit,.57)
    }
    const x=side*7.275
    box(x,2.397,-1.423,.464,4.792,.631,iron)
    wall(x,2.542,-1.761,.106,4.33,ice,lit,.93)
    // Edge vents, ribs and the white bevel on the canopy.
    for(let j=0;j<6;j++)wall(side*8.243,5.314+j*.216,-6.081,.86,.073,blue,lit,.71)
    for(let j=0;j<3;j++){
      const a=side*(12.344+j*2.69)
      box(a,.166,-1.998,.21,.263,.349,iron)
      s.ground(a,-2.061,.17,.22,ice,.313,lit)
    }
    beam([side*4.975,5.24,-5.081],[side*2.23,9.62,-1.1],.092,slate,s.body,.089)
    beam([side*6.35,5.24,-5.081],[side*2.23,9.62,-1.1],.092,slate,s.body,.089)
  }
  for(let j=-1;j<=1;j++)runner(s,j*4.54,-1.41,-4.899,4.2,0x223348,0x619aae)
  wall(0,4.847,-5.916,14.87,.096,ice,lit,.83)
}

// Brick apartments give way to staggered winter gardens. The brass
// balustrades and glazed railings are confined to the lower balconies.
function heights(s){
  const {near,far,w,d,lit,box,wall,beam,solid,glow}=s
  if(!near){
    const blocks=[]
    let y=0
    for(let i=0;i<9;i++){
      const width=i<3?w:w-4.6*(i-2),dep=d-i*2.79
      const h=i===8?22:28
      const shift=i<3?0:Math.sin(i*1.38)*4
      blocks.push([width,dep,y+h,i%2?7:2,shift])
      if(!far)for(const side of both){
        for(let j=i?0:3;j<6;j++){
          const u=side*(width*.33+3.53*(j%2-.5)),v=(d-dep)*.5
          box(shift+u,y+1.82+j*3.58,v-.77,width*.29,.42,1.83,limestone)
          box(shift+u,y+2.46+j*3.58,v-1.55,width*.29,.91,.22,slate)
          if((i+j)%3===0)wall(shift+u,y+2.86+j*3.58,v-1.68,width*.29,.098,gold,lit)
        }
      }
      y+=h
    }
    stack(s,blocks,0xecc5a8,clay,2)
    if(far)return
    solid(0,d/2,w,d,246,28)
    for(const dir of both){
      box(dir*16,4.72,-1,24,9.46,2.05,clay)
      for(const x of [12,19,25.66]){
        box(x*dir,.44,-9,3.74,.89,2.84,stone)
        solid(x*dir,-9,3.74,2.84,6.85,.88)
      }
      glow(dir*18,4,-4,18,gold)
    }
    box(0,4.67,-3.31,17,.46,7,0x3a6a4b)
    glow(0,4,-4,15,gold)
    return
  }
  for(const dir of both){
    for(let i=0;i<4;i++){
      const x=dir*(10.79+i*4.28)
      s.window(x,.92,-2.12,3.66,7,0,limestone,true)
      wall(x,3.55,-2.39,.11,4.91,copper)
      wall(x,4.08,-2.39,3.42,.14,copper)
      s.art(i===1?'twilight':'hearth',x,3.55,-2.33,3.31,4.81,1.38)
    }
    for(let j=0;j<6;j++){
      const u=dir*(w*.33+3.53*(j%2-.5)),y=2.86+j*3.58
      if(j<3)continue
      box(u,y,-1.76,w*.29,.119,.19,brass)
      for(let k=-12;k<=12;k++)box(u+k*.658,y-.41,-1.79,.049,.85,.085,bronze)
    }
    box(dir*8,2.27,-6.19,.177,4.52,.177,copper)
    beam([dir*8,3.03,-6.12],[dir*6.51,4.47,-6.12],.144,brass)
    if(!s.b.ultra)s.doors(dir*1.88,.09,-.44,3.31,bronze)
  }
  s.stone(0,2.18,-.053,9.44,4.31,0x918176)
  for(let j=-8;j<=8;j++)box(j*.97,4.38,-3.74,.061,.087,5.4,brass)
  for(const dir of both){
    box(dir*4.45,2.59,-.58,.31,2.43,.28,bronze)
    wall(dir*4.45,2.61,-.74,.18,2.17,gold,lit)
    s.halo(dir*4.45,2.81,-.85,4,gold,.62)
  }
  if(s.b.ultra)heightsCourt(s)
  box(0,5.13,-6.72,17.88,1.79,.27,0x215248)
  s.sign(0,5.15,-6.9,16.26)
}

function heightsCourt(s){
  const {box,wall,beam}=s,green=0x174838
  doorBank(s,0,.09,-.44,2,3.59,'lobby')
  soffit(s,16.611,4.364,-6.638,-1.09,green,0xffecac,11)
  runner(s,0,-1.02,-9.49,6.09,green,brass)
  box(0,6.058,-6.541,18.13,.239,.815,green)
  wall(0,6.089,-6.969,18,.087,brass)
  wall(0,4.25,-6.917,17.92,.069,brass)
  for(const dir of both){
    s.stone(dir*6.299,4.69,-2.048,4.515,9.144,0xb09980)
    s.stone(dir*17.915,8.55,-2.048,18.72,1.387,0xad8464)
    for(const h of [.55,.827,8.247,9.179]){
      box(dir*16.04,h,-2.157,23.82,.19,.308,0xc1af90)
    }
    for(const j of [0,1,2]){
      const x=dir*[12,19,25.66][j]
      box(x,.926,-9,3.871,.122,2.959,0xb8b0a1)
      s.ground(x,-9,3.56,2.69,0x322821,1,s.body)
      for(const y of [.268,.741])wall(x,y,-10.437,3.688,.057,bronze)
    }
    plaque(s,'heights',dir*6.161,2.26,-2.229,1.533,2.117)
    for(const x of [8.62,12.94,17.178,21.55,25.779])lantern(s,dir*x,3.26,-2.52,.812)
    for(let j=0;j<4;j++){
      const x=dir*(10.79+j*4.28)
      box(x,.838,-2.249,3.61,.16,.413,limestone)
      for(let n=-7;n<=7;n++)box(x+n*.199,1.394,-2.629,.041,1.072,.046,iron)
      for(const h of [.917,1.786,1.939])box(x,h,-2.614,3.211,.072,.108,bronze)
    }
    box(8*dir,.64,-6.19,.44,1.28,.433,green)
    for(const y of [.254,1.194,3.129,4.032])box(8*dir,y,-6.18,.427,.082,.427,brass)
    for(let j=0;j<3;j++)beam([dir*(8.124+j*.224),4.426,-6.917],
      [dir*(8.124+j*.224),5.887,-6.917],.084,brass)
    box(dir*8.682,4.622,-4.622,.621,.479,4.271,green)
    box(dir*8.93,3.381,-4.622,.18,2.097,3.92,green)
    for(let j=0;j<6;j++){
      const z=-3.115-j*.61
      box(dir*8.93,3.381,z,.192,1.88,.129,0xe3c68a)
    }
  }
}

export const towers={wayne,circus,diamond,plaza,uptown,heights}

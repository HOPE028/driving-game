import {Batch} from './scenery.js'

const ends=[-1,1], cream=0xfff4dc, stone=0xdcc8ad, brass=0xecbb65
const bronze=0x855827, iron=0x233339, copper=0x36746c, tileRed=0xb74e32
const plaster=[0xf0b28c,0xf6d997,0xf1dbbf,0xffebcf,0xe9eaec,0xeedbc8,0xfffbf6,0xf4b493]
const shutter=[0x2d6354,0x435c73,0x538685,0x78483b]

// The recessed glass catches the changing skyline as the car passes.
// Restrict reflections and the shadow of the reveal to the actual panes
// in the atlas. The masonry, flowers and signage stay matte.
function glass(material){
  const base=material.onBeforeCompile
  material.onBeforeCompile=shader=>{
    base(shader)
    const varying='varying vec3 facadePosition;\n'
    shader.vertexShader=varying+shader.vertexShader.replace('#include <begin_vertex>',
      '#include <begin_vertex>\nfacadePosition = position-cameraPosition;')
    shader.fragmentShader=varying+shader.fragmentShader.replace('#include <color_fragment>',`
      #include <color_fragment>
      vec3 N = normalize(cross(dFdx(facadePosition),dFdy(facadePosition)));
      vec3 V = normalize(-facadePosition);
      vec2 bay = fract(vMapUv * 4.);
      bool classic = cell.y > 2.5;
      if (cell.y > 1.5) {
        float edge = min(bay.x, 1.-bay.x);
        float shadow = mix(.48,1.,smoothstep(.0,.13,edge));
        shadow *= mix(1.,.54,smoothstep(classic?.82:.58,.98,bay.y));
        diffuseColor.rgb *= shadow;
        bool pane = classic ? edge>.31 && bay.y>.18 && bay.y<.82 :
                              edge>.05 && bay.y>.38 && bay.y<.92;
        if (pane) {
          vec3 R=reflect(-V,N);
          float rim=1.-abs(dot(N,V));
          vec2 sky=vec2(.59985+(atan(R.x,-R.z)-atan(sunAxis.x,-sunAxis.z))*.15915494,
            max(.07,asin(clamp(R.y,0.,1.))*.628));
          float skyline=dot(R.xz,vec2(17.8,23.5));
          float roof=.048+.22*fract(floor(skyline)*.618);
          float horizon=smoothstep(roof-.013,roof+.017,R.y);
          vec3 panorama=textureLod(skyMap,sky,1.7).rgb;
          float gaps=step(.21,fract(skyline*2.))*step(.12,fract(R.y*22.));
          vec3 reflected=mix(vec3(.045,.076,.105)*(.67+.53*gaps),panorama,horizon);
          reflected=mix(reflected,vec3(.124,.199,.28),.41*(1.-dryCity));

          // Intersect the incoming view ray with each of the five inner
          // planes of a room in window-local coordinates. The lit wall
          // and ceiling slide into view through the moving glass.
          vec2 width=classic?vec2(.38,.64):vec2(.9,.54);
          vec2 opening=classic?vec2(.31,.18):vec2(.05,.38);
          vec2 u=(bay-opening)/width;
          vec3 T=normalize(vec3(N.z,0.,-N.x));
          vec3 ray=vec3(dot(T,-V),-V.y,abs(dot(N,V)))*vec3(classic?1.68:.88,1.36,.68);
          vec3 origin=vec3(u,0.);
          vec3 reach=(step(vec3(0.),ray)-origin)/max(abs(ray),vec3(.0001))*sign(ray+vec3(.000001));
          float stop=min(min(reach.x,reach.y),reach.z);
          vec3 room=origin+max(0.,stop)*ray;
          float side=step(reach.x,min(reach.y,reach.z));
          float horizontal=step(reach.y,min(reach.x,reach.z));
          float seed=fract(dot(floor(vMapUv*4.),vec2(.629,.195))+
            vColor.r*8.719);
          bool lit=seed<.18;
          vec3 paint=lit?vec3(.41,.252,.102):vec3(.049,.074,.087);
          vec3 inside=paint*(.58+.34*room.y)*(1.-.41*side)*(1.-.27*horizontal);
          float lamp=length(vec2(room.x-.5,room.z-.57));
          if(horizontal>.5&&room.y>.98&&lamp<.136&&lit)
            inside=vec3(1.96,1.28,.58);
          if(room.z>.99&&abs(room.x-.51)<.194&&abs(room.y-.56)<.125)
            inside*=vec3(.31,.18,.1);
          float curtain=1.-smoothstep(.02,.21,edge-opening.x);
          float weave=sin(u.x*71.+seed*18.);
          inside=mix(inside,paint*(1.2+.28*weave),curtain*step(.29,seed));
          vec3 glazing=mix(inside,reflected,.21+.71*pow(rim,3.));
          float reveal=smoothstep(.0,.018,edge-opening.x);
          diffuseColor.rgb=mix(diffuseColor.rgb*(.66+.39*reveal),
            glazing*shadow,reveal*.52);
        }
      }else if(cell==vec2(0.)&&fract(vMapUv.y)>.263&&fract(vMapUv.y)<.48){
        vec3 R=reflect(-V,N);
        float rim=1.-abs(dot(N,V));
        float tint=.37+.63*smoothstep(-.21,.29,R.y);
        float glint=pow(max(0.,dot(R,sunAxis)),88.);
        diffuseColor.rgb*=vec3(.63,.81,.95)*tint;
        diffuseColor.rgb+=vec3(.106,.179,.23)*rim*rim+glint*.43*dryCity;
      }
    `)
  }
}

// The ground floor is visible at eye level. Each bay has two display
// windows and a pair of doors. The back wall, fit-out and pendant lamps
// sit behind the glass, with enough separation to see around them.
function shopInterior(b,at,width,index){
  const half=width*.5,depth=3.82,ceiling=3.22
  const cafe=index===0||index===2||index===4||index===6
  const wood=index%3===1?0x6f382a:0x694e40
  const accent=[copper,0x374565,0x712b32,bronze][index%4]
  const wall=index%3===0?0xc3ab84:index%3===1?0x606d76:0x9b7563
  const panel=(batch,a,c,d,e,color,shade=1,lamp=false)=>
    batch.quad(at(...a),at(...c),at(...d),at(...e),color,lamp?[0,-5,1,-4]:[0,-2,1,-1],shade)
  const face=(x,y,z,w,h,color,light=1)=>
    panel(b.relief,[x-w/2,y,z],[x+w/2,y,z],[x+w/2,y+h,z],[x-w/2,y+h,z],color,light)
  function item(x,y,z,w,h,d,color,lamp=false){
    const a=x-w*.5,c=x+w*.5,f=z-d*.5,g=z+d*.5,t=y+h
    face(x,y,f,w,h,color)
    for(const u of [a,c])panel(b.relief,[u,y,g],[u,y,f],[u,t,f],[u,t,g],color,.68)
    panel(b.relief,[a,t,f],[c,t,f],[c,t,g],[a,t,g],color,1.29)
    if(y>1.58)panel(b.relief,[a,y,f],[c,y,f],[c,y,g],[a,y,g],color,.59,lamp)
  }
  function turned(x,y,z,profile,tint){
    // Only the front arc of the bottles and shades faces the street.
    const p=(i,[h,r])=>[x+r*Math.sin(i*.63),y+h,z-r*Math.cos(i*.63)]
    for(let i=-3;i<3;i++)for(let j=1;j<profile.length;j++){
      const a=profile[j-1],c=profile[j]
      panel(b.relief,p(i,a),p(i+1,a),p(i+1,c),p(i,c),tint,.96+.47*Math.cos(i*.87))
    }
  }
  const a=-half,c=half,h=ceiling,d=depth
  panel(b.props,[a,0,d],[c,0,d],[c,h,d],[a,h,d],wall,.76)
  panel(b.props,[a,0,0],[c,0,0],[c,0,d],[a,0,d],0x8d8377,.83)
  panel(b.props,[a,h,0],[c,h,0],[c,h,d],[a,h,d],stone,.73)
  for(const s of ends){
    const x=s*half
    panel(b.props,[x,0,0],[x,0,d],[x,h,d],[x,h,0],wall,.52)
    for(const [u,v] of [[0,.21],[.21,.46]]){
      const left=s*width*u,right=s*width*v
      b.club.quad(at(left,.04,0),at(right,.04,0),at(right,h,0),at(left,h,0),0xffffff,[0,2,1,3])
    }
    const centre=width*.31*s
    item(centre,2.55,1.21,.036,.67,.036,iron)
    if(cafe){
      turned(centre,2.28,1.21,[[0,.28],[.17,.18],[.29,.056]],brass)
      item(centre,2.27,1.21,.38,.059,.38,cream,true)
    }else{
      item(centre,2.36,1.21,.5,.22,.51,accent)
      item(centre,2.34,1.21,.51,.046,.52,brass,true)
    }
    // Merchandise on illuminated shelves, or an upholstered banquette
    // and two café tables under the front lights.
    if(cafe){
      item(centre,0,1.94,1.63,.46,.49,wood)
      item(centre,.46,1.94,1.63,.64,.23,accent)
      item(centre,.72,1.14,1.29,.077,.64,cream)
      item(centre,.02,1.14,.11,.7,.11,iron)
      turned(centre,.8,1.14,[[0,.066],[.12,.084],[.19,.033],[.26,.042]],copper)
      for(const k of ends){
        item(centre+.35*k,.81,1.1,.124,.11,.124,cream)
        item(centre+.35*k,.798,1.1,.19,.018,.19,stone)
      }
    }else{
      item(centre,.02,.88,width*.23,.65,.78,wood)
      for(let i=-1;i<=1;i++){
        const x=centre+i*width*.067,y=i===0?1.22:.97
        item(x,.67,.83,.33,y-.67,.34,stone)
        item(x,y,.83,.244,.22+.19*Math.abs(i),.19,i===0?accent:bronze)
        item(x,y+.04,.83,.127,.081,.2,brass)
      }
    }
    for(const y of cafe?[1.22,1.93]:[1.32,2.15]){
      item(centre,y,3.56,width*.32,.063,.45,wood)
      for(let j=-2;j<=2;j++){
        const tint=[0x243729,0xe9ca95,0x984336,accent][(index+j+s+3)%4]
        const x=centre+width*.057*j
        if(cafe){
          const h=.22+.075*Math.cos(j*5.21+y+index)
          turned(x,y+.067,3.54,[[0,.058],[h,.058],[h+.058,.022],[h+.14,.022]],tint)
          face(x,y+.124,3.478,.074,.08,cream)
        }else{
          item(x,y+.067,3.54,.16,.21+.17*Math.cos(j+index)**2,.15,tint)
        }
      }
    }
  }
  item(0,0,2.86,width*.69,1.07,.56,wood)
  item(0,1.07,2.86,width*.71,.091,.72,stone)
  face(0,1.48,3.79,width*.22,1.21,brass)
  face(0,1.53,3.77,width*.2,1.11,accent)
  if(cafe){
    for(let j=0;j<6;j++)face(0,1.71+.133*j,3.76,width*(j===5?.13:.081),j===5?.061:.024,cream)
  }else{
    for(const s of ends)face(width*.038*s,1.73+.15*s,3.76,width*.059,.71,stone)
  }
}

// Each wall has local coordinates (across, up, towards the street).
// Extrusions share the building skin as a back. Do not emit buried faces.
function elevation(batch,at,normal,tangent){
  const lit=x=>.42+.87*Math.max(0,x)
  const face=lit(normal), left=lit(-tangent), right=lit(tangent)
  function strip(x,y,w,h,base,end,color,vertical=false){
    const a=at(x-w/2,y,end), b=at(x+w/2,y,end)
    const c=at(x+w/2,y+h,end), d=at(x-w/2,y+h,end)
    batch.quad(a,b,c,d,color,undefined,face)
    if(vertical){
      batch.quad(a,d,at(x-w/2,y+h,base),at(x-w/2,y,base),color,undefined,left)
      batch.quad(b,c,at(x+w/2,y+h,base),at(x+w/2,y,base),color,undefined,right)
    }else{
      batch.quad(a,b,at(x+w/2,y,base),at(x-w/2,y,base),color,undefined,.28)
      batch.quad(d,c,at(x+w/2,y+h,base),at(x-w/2,y+h,base),color,undefined,1.16)
    }
  }
  function sill(x,y,w,h,depth,color){
    strip(x,y,w,h,0,depth,color)
    for(const s of ends){
      const u=x+s*w/2
      batch.quad(at(u,y,0),at(u,y,depth),at(u,y+h,depth),at(u,y+h,0),color,undefined,s>0?right:left)
    }
  }
  return {at,strip,sill,face,left,right}
}

export function createArchitecture(b,{tile,randomSequence,gardens,crowd}){
  const random=randomSequence(9134)
  const relief=b.relief=new Batch('Monte Carlo · masonry and metalwork')
  b.club=new Batch('Monaco · hospitality glazing',null,{
    transparent:true,opacity:.41,depthWrite:false
  })
  const quad=(a,c,d,e,color,light=1)=>relief.quad(a,c,d,e,color,undefined,light)
  glass(b.city.mat)

  // Reserve detailed fittings for the blocks closest to a drivable street.
  // Check the whole map once at build time, including the downhill return
  // behind the hilltop hotels. No building traversal on animation frames.
  function range(at){
    const [x,,z]=at(0,0,0)
    let min=Infinity
    for(const p of b.track.centerline)min=Math.min(min,(p.x-x)**2+(p.z-z)**2)
    return Math.sqrt(min)
  }

  function exterior(site,{w,front,back,height,floors,pitch,kind,far,hotel,bays}){
    const {at,box,wall,roof,frontLight:L,rightLight:R}=site
    const mid=(front+back)*.5, span=back-front, modern=kind>=4
    const paint=plaster[kind]
    const street=elevation(relief,(u,y,z)=>at(u,y,front-z),L,R)
    const opposite=elevation(relief,(u,y,z)=>at(-u,y,back+z),-L,-R)
    const flank=s=>elevation(relief,(u,y,z)=>at(s*(w+z),y,mid+s*u),s*R,-s*L)
    const distance=far?range((u,y)=>at(u,y,mid)):0

    // Break up the skyline with penthouses, stepped terraces, corner
    // belvederes, dormers and ridge chimneys. Keep silhouettes in all views.
    if(far){
      const t=(random()-.5)*w*.83, width=w*(.58+random()*.46)
      const top=height+(modern?0:1.9), tall=3.25*(1+Math.floor(random()*2))
      const d=mid-span*.12, size=span*.48
      // Keep every penthouse face in the same long-range batch as its
      // roof. Short-range furniture can disappear beyond the harbour.
      const left=t-width/2,right=t+width/2
      const corners=[[left,d-size/2],[right,d-size/2],[right,d+size/2],[left,d+size/2]]
      for(let i=0;i<4;i++){
        const uv=tile(kind,bays(i%2?size:width),(tall+2)/13)
        wall(...corners[i],...corners[(i+1)%4],top-2,tall+2,uv)
      }
      if(modern){
        const rim=corners.map(([x,z])=>at(x,top+tall,z))
        b.city.quad(...rim,cream,tile(15,width/6,size/6))
      }else roof(t,top+tall,d,width+.72,size+.72,1.87)
      if(distance>205)return
    }else if(modern){
      // Pergola over an upper terrace with an open rail and timber louvers.
      const deck=front+.18
      box(0,height+.83,deck,2*w,.97,.14,0x608992)
      box(0,height+1.35,deck,2*w,.09,.21,cream)
      for(const s of ends)for(const d of [front+.71,mid])
        box(w*(.47+s*.36),height+1.66,d,.18,2.76,.19,cream)
      for(let j=0;j<9;j++)box(w*(.1+j*.094),height+3.11,(front+mid)/2,
        .29,.17,mid-front,0xba834b)
    }else{
      for(const s of ends){
        const u=s*w*.73, d=front+span*.09
        box(u,height+1.22,d,2.55,2.2,2.51,paint)
        wall(u-1.22,d-1.3,u+1.22,d-1.3,height+.29,2,tile(kind,.25,.25))
        roof(u,height+2.33,d,2.95,3.05,1.35,hotel?13:14)
        box(s*w*.62,height+1.46,mid,1.07,2.8,1.03,stone)
        for(const dx of [-.24,.24])box(s*w*.62+dx,height+3.24,mid,.32,.98,.34,tileRed)
      }
      box(0,height+.24,front-.39,2*w+.87,.21,.58,cream)
    }

    // Upper floors, both returns and the rear of each block have real
    // structural depth. A street-facing wall gets the finer window joinery.
    function facade(f,width,base,count,rise,main=false){
      const {at:view,strip,sill}=f
      const columns=bays(width)*4, bay=width/columns
      const near=main||!far&&range(view)<31
      const decorated=far?distance<90:near
      if(far&&distance>120){
        // Long raised wraps and vertical fins still read from the harbour.
        for(let j=0;j<floors;j+=modern?2:4){
          const y=height-j*rise
          strip(0,y-.24,width,.24,0,.81,cream)
        }
        for(const s of ends)strip(s*width*.32,base,bay*.25,height-base,0,.58,paint,true)
        return
      }
      for(let j=0;j<=columns;j++){
        const u=j*bay-width/2
        strip(u,base,modern?.24:bay*.115,count*rise,0,modern?.65:.24,paint,true)
        if(main&&hotel&&j%2===0)strip(u,base,.18,count*rise,.24,.44,cream,true)
      }
      // The hillside foundation continues below the plot. Its lower
      // storeys are buried behind the retaining walls and need no ledges.
      for(let i=far?11:0;i<count;i++){
        const y=base+i*rise
        if(modern||i%2===0||near)strip(0,y-.06,width+.06,.19,0,modern?.82:.38,cream)
        if(modern&&!main){
          // Project the terrace rail and its shaded glass over the side.
          const z=.78
          b.city.quad(view(-width/2,y+.14,z),view(width/2,y+.14,z),
            view(width/2,y+1.05,z),view(-width/2,y+1.05,z),0xffffff,tile(12,width/4,.22,0,.263),f.face)
        }
        if(!decorated||far&&i<count-5)continue
        for(let j=0;j<columns;j++){
          const x=(j+.5)*bay-width/2
          if(modern){
            if(main&&random()<.25)awning(f,x,y+rise*.89,bay*.91,.91+random()*.38,false)
            if(main&&i<3)strip(x,y,.065,rise,0,.14,iron,true)
            continue
          }
          if(main||i<4||far)sill(x,y+.123*rise,bay*.67,.15,.47,cream)
          if(!main&&i>=4)continue
          // Pairs of hinged louvres. Splay each one away from the window
          // at a slightly different angle to cast a distinct side shadow.
          for(const s of ends){
            const a=x+s*bay*.235,d=x+s*bay*(.39+random()*.048)
            const open=.26+random()*.32, lo=y+.175*rise,hi=y+.83*rise
            const A=view(a,lo,.12),D=view(a,hi,.12),B=view(d,lo,open),C=view(d,hi,open)
            b.city.quad(A,B,C,D,0xffffff,tile(kind,.04,.153,.018,.047),f.face*(s>0?.92:1.12))
            quad(B,C,view(d,hi,open-.07),view(d,lo,open-.07),shutter[kind],s>0?f.right:f.left)
            quad(A,D,view(a,hi,0),view(a,lo,0),stone,s>0?f.left:f.right)
          }
          if(main){
            if(kind<2)sill(x,y+.876*rise,bay*.64,.14,.39,cream)
            else if(i<3)arch(f,x,y+.82*rise,.19*bay,.144*rise,.1,.19,6)
          }
        }
      }
    }
    const count=floors+(far?15:0), floor=far?-48:0, rise=(height-floor)/count
    if(far)facade(street,w*2,floor,count,rise)
    else if(floors>1)facade(street,w*2,4.35,floors-1,pitch,true)
    facade(opposite,w*2,floor,count,rise)
    for(const s of ends)facade(flank(s),span,floor,count,rise)
    if(far)return

    function shops(){
      const n=Math.max(2,Math.round(w/3.58)), span=2*w/n
      const first=Math.floor(random()*8)
      // A level arcade inside the building footprint keeps the walk clear
      // of trees and street furniture, even on the hairpin's steep grade.
      box(0,-.942,front-1,2*w,2.08,2,0xc4bba7)
      if(w>8.5)for(const sign of ends){
        const x=w*.5*sign
        crowd.walk(at(x,.099,front-1.58),at(x+sign,.099,front-1.58))
      }
      for(let j=0;j<n;j++){
        const x=-w+(j+.5)*span, index=(first+j*3)%8
        const id=8+Math.floor(index/4),u=index%2*.5,v=index%4<2?.5:0
        const cut=.5*3.22/4.35
        wall(x-span*.5,front,x+span*.5,front,3.22,1.13,tile(id,.5,.5-cut,u,v+cut))
        shopInterior(b,(u,y,d)=>at(x+u,y,front+d),span,index)
        // Mouldings, reveal and brass handles around recessed double doors.
        box(x,1.61,front-.07,.062,3.22,.14,iron)
        box(x,2.94,front-.07,span*.93,.081,.14,iron)
        box(x,.069,front-.07,span*.93,.14,.14,iron)
        for(const s of ends){
          box(x+s*span*.475,2.13,front-.29,span*.062,4.26,.57,stone)
          box(x+s*span*.21,1.54,front-.07,.095,3.07,.14,iron)
          box(x+s*.13,1.2,front-.158,.047,.71,.08,brass)
        }
        street.sill(x,3.25,span*.94,.13,.54,brass)
        awning(street,x,3.26,span*.91,1.82,true)
        planter(street,x-span*.33,.14,1.11,.66)
      }
    }

    function entrance(){
      facade(street,w*2,0,1,4.35,true)
      const x=0
      street.sill(x,0,3.1,3.03,.13,iron)
      for(const s of ends){
        box(x+s*1.55,1.71,front-.29,.43,3.41,.68,cream)
        box(x+s*.15,1.3,front-.24,.047,.91,.09,brass)
        planter(street,x+s*2.43,.05,1.15,.68)
      }
      box(0,3.33,front-.82,4.7,.28,1.94,copper)
      box(0,3.41,front-1.81,4.85,.16,.14,brass)
    }

    function balcony(u,y,edge,first){
      const railing=hotel?cream:modern?0xc7dbe0:iron, d=front-edge
      street.strip(0,y+.94,2*u,.09,d-.05,d+.05,railing)
      street.strip(0,y-.25,2*u,.08,d-.05,d+.05,hotel?brass:0xa89a83)
      const n=Math.ceil(u/2.25)
      for(let j=0;j<=n;j++){
        const x=u*(2*j/n-1)
        street.strip(x,y,.11,1,d-.05,d+.05,railing,true)
        if(!modern){
          const a=at(x-.16,y-.26,edge+.27), c=at(x+.16,y-.26,edge+.27)
          const z=at(x+.16,y-.93,front-.21), d=at(x-.16,y-.93,front-.21)
          quad(a,c,z,d,stone,.42)
          for(const s of ends){
            const h=at(x+s*.16,y-.26,front)
            quad(s<0?a:c,s<0?d:z,h,h,cream,s<0?street.left:street.right)
          }
        }
        if(j<n&&(first?random()<.6:random()<.16))
          planter(street,x+u/n,y+.52,1.2,front-edge-.19)
      }
    }
    return {shops,entrance,balcony}
  }

  // Folded cloth, projecting valance and fabric caps on both ends.
  function awning({at,face,left,right},x,y,width,depth,store){
    const stripe=random()<.5?.01:.135
    const sheet=(z,h,Z,H,v,scale,light)=>{
      const a=x-width/2,c=x+width/2
      b.city.quad(at(a,y-h,z),at(c,y-h,z),at(c,y-H,Z),at(a,y-H,Z),
        0xffffff,tile(12,width/2,scale,0,v),light)
    }
    sheet(depth,.61,depth*.72,.29,stripe,.1,face)
    sheet(depth*.72,.29,.08,0,stripe,.1,1.07)
    sheet(depth,store?.93:.81,depth,.61,stripe,.1,face*.72)
    for(const s of ends){
      const u=x+s*width/2
      quad(at(u,y-.61,.05),at(u,y-.61,depth),at(u,y-.29,depth*.72),at(u,y,.08),
        stripe<.1?0xb82537:copper,s<0?left:right)
    }
  }

  function planter(f,x,y,width,depth){
    const {at}=f, edge=depth+.14
    if(y<1)f.strip(x,y-.09,width,.09,0,edge,stone)
    const base=(s,d)=>at(x+s*width*.43,y,depth+d*.11)
    const rim=(s,d)=>at(x+s*width*.5,y+.3,depth+d*.14)
    quad(base(-1,1),base(1,1),rim(1,1),rim(-1,1),tileRed,f.face)
    quad(base(-1,-1),base(1,-1),base(1,1),base(-1,1),tileRed,.47)
    for(const s of ends)quad(base(s,1),base(s,-1),rim(s,-1),rim(s,1),tileRed,s<0?f.left:f.right)
    quad(rim(-1,1),rim(1,1),rim(1,-1),rim(-1,-1),0x263e1c)
    f.strip(x,y+.269,width*1.038,.064,depth-.144,edge+.017,0xd77749)
    for(let i=-1;i<=1;i++){
      const u=x+i*width*.31
      gardens.potted(at(u,y+.297,depth+.048),.48+.24*random(),width*(.34+.1*random()))
    }
  }

  // Radial stone courses, inner reveals and a heavier keystone at the crown.
  function arch({at,face,left,right},x,y,rx,ry,thickness,depth,steps){
    const arc=(i,extra,z)=>{
      const a=Math.PI*i/steps
      return at(x+Math.cos(a)*(rx+extra),y+Math.sin(a)*(ry+extra),z)
    }
    for(let i=0;i<steps;i++){
      const A=arc(i,0,depth),B=arc(i+1,0,depth)
      const C=arc(i+1,thickness,depth),D=arc(i,thickness,depth)
      const color=i%2?cream:0xf3dfbd
      quad(A,B,C,D,color,face)
      quad(A,B,arc(i+1,0,0),arc(i,0,0),stone,i<steps/2?left*.63:right*.63)
      quad(D,C,arc(i+1,thickness,0),arc(i,thickness,0),color,1.07)
    }
  }

  function casino({at,box,frontLight:L,rightLight:R}){
    const front=d=>elevation(relief,(u,y,z)=>at(u,y,d-z),L,R)
    const entrance=front(6.42), wings=front(8.15), towers=front(4.42)
    function window(f,x,y,w,h){
      arch(f,x,y+h*.598,w*.317,h*.31,w*.071,.48,12)
      f.sill(x,y+h*.86,w*.103,h*.14,.63,cream)
      f.sill(x,y+.42,w*.84,.22,.59,cream)
      for(const s of ends)f.strip(x+s*w*.345,y+.58,w*.076,h*.598-.58,0,.44,cream,true)
      for(let i=-1;i<=1;i++)f.strip(x+i*w*.154,y+.65,.079,h*.53-.65,0,.17,brass,true)
    }
    // The three ceremonial doors, four wings and the returning elevations
    // of the pavilions each have their own scale and depth.
    for(let i=-1;i<=1;i++)window(entrance,i*6,0,6,14.6)
    for(const s of ends){
      for(let i=4;i<=6;i++)for(const y of [0,7])window(wings,s*i*67.5/13,y,67.5/13,7)
      for(const k of ends)for(let i=0;i<3;i++)window(towers,s*13.1+k*1.98,i*21.5/3,3.96,21.5/3)
      const flank=elevation(relief,(u,y,z)=>at(s*(33.81+z),y,17+s*u),s*R,-s*L)
      for(const y of [0,7])for(let i=-1;i<=1;i++)window(flank,i*17.6/3,y,17.6/3,7)
      box(s*25.4,15.59,7.5,16.6,.18,.28,cream)
      for(let j=0;j<17;j++){
        box(s*(17.58+j*.96),13.59,7.34,.49,.45,.62,cream)
        if(j%4===0)box(s*(17.58+j*.96),15,7.5,.48,1.2,.48,stone)
      }
    }

    // Fluted shafts and layered Ionic capitals on the projecting portico.
    for(const u of [-9,-3,3,9]){
      for(let i=0;i<16;i++){
        const column=(k,y,r)=>at(u+Math.cos(k*Math.PI/8)*r,y,5.61+Math.sin(k*Math.PI/8)*r)
        const light=.54+.68*Math.max(0,R*Math.cos(i*Math.PI/8)-L*Math.sin(i*Math.PI/8))
        quad(column(i,1,.54),column(i+1,1,.54),column(i+1,13,.43),column(i,13,.43),
          i%2?cream:stone,light)
      }
      for(const [y,w,h,color] of [[.84,1.42,.55,stone],[1.18,1.25,.16,cream],
        [12.83,1.21,.2,brass],[13.18,1.4,.54,cream],[13.58,1.7,.27,stone]]){
        box(u,y,5.61,w,h,w,color)
      }
    }
    for(const s of ends){
      box(0,15.99+s*1.35,5.19,18.92,.19,.32,brass)
      // Gilt ribs rise along the silhouette of each copper cupola.
      const x=s*13.1
      const ribs=[[4.24,22],[3.53,23.3],[3.48,25],[3.22,26.4],[2.51,27.8],[1,29]]
      const curve=([r,y],a)=>at(x+(r+.06)*Math.sin(a),y,9-(r+.06)*Math.cos(a))
      for(let i=0;i<16;i++){
        const angle=i*Math.PI/8
        for(let j=1;j<ribs.length;j++){
          const a=ribs[j-1],c=ribs[j]
          quad(curve(a,angle-.02),curve(a,angle+.02),curve(c,angle+.02),curve(c,angle-.02),brass)
        }
      }
      for(const k of ends){
        const u=x+k*3.78
        box(u,22.85,4.6,.34,1.92,.34,cream)
        box(u,23.85,4.6,.58,.57,.58,brass)
      }
    }
    // An extruded brass bezel around the clock, with a shaded inner rim.
    for(let i=0;i<40;i++){
      const rim=(k,r,d)=>at(r*Math.sin(k*Math.PI/20),20+r*Math.cos(k*Math.PI/20),d)
      const bright=.76+.5*Math.cos(i*Math.PI/20)
      quad(rim(i,2.58,4.61),rim(i+1,2.58,4.61),rim(i+1,2.83,4.61),rim(i,2.83,4.61),brass,bright)
      for(const r of [2.58,2.83])quad(rim(i,r,4.61),rim(i+1,r,4.61),rim(i+1,r,5.08),rim(i,r,5.08),bronze,bright)
    }
    // Under-canopy lanterns and iron brackets cast a darker band below the roof.
    const canopy=front(.45)
    for(const x of [-5,0,5]){
      arch(canopy,x,3.54,x?1.85:2.85,1.32,.13,.19,12)
      box(x,4.11,1.53,.11,1.91,.11,iron)
      box(x,3.46,1.53,.46,.69,.46,0xffdf99)
      for(const y of [3.09,3.84])box(x,y,1.53,.61,.14,.61,bronze)
    }
  }

  return {exterior,casino}
}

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
      bool shop = cell.y==1. && cell.x<2.;
      vec2 bay = fract(vMapUv * (shop?2.:4.));
      bool classic = cell.y > 2.5;
      if (cell.y > 1.5 || shop) {
        float edge = min(bay.x, 1.-bay.x);
        float shadow = mix(.48,1.,smoothstep(.0,.13,edge));
        // The projecting shop valance shades the top of the display window.
        shadow *= shop ? 1.-.54*smoothstep(.24,.64,bay.y)*(1.-smoothstep(.68,.75,bay.y))
                       : mix(1.,.54,smoothstep(classic?.82:.58,.98,bay.y));
        diffuseColor.rgb *= shadow;
        bool pane = shop ? edge>.09 && bay.y>.04 && bay.y<.72 :
                    classic ? edge>.31 && bay.y>.18 && bay.y<.82 :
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
          vec2 width=shop?vec2(.82,.68):classic?vec2(.38,.64):vec2(.9,.54);
          vec2 opening=shop?vec2(.09,.04):classic?vec2(.31,.18):vec2(.05,.38);
          vec2 u=(bay-opening)/width;
          vec3 T=normalize(vec3(N.z,0.,-N.x));
          vec3 ray=vec3(dot(T,-V),-V.y,abs(dot(N,V)))*vec3(classic?1.68:.88,1.36,.68);
          vec3 origin=vec3(u,0.);
          vec3 reach=(step(vec3(0.),ray)-origin)/max(abs(ray),vec3(.0001))*sign(ray+vec3(.000001));
          float stop=min(min(reach.x,reach.y),reach.z);
          vec3 room=origin+max(0.,stop)*ray;
          float side=step(reach.x,min(reach.y,reach.z));
          float horizontal=step(reach.y,min(reach.x,reach.z));
          float seed=fract(dot(floor(vMapUv*(shop?2.:4.)),vec2(.629,.195))+
            vColor.r*8.719);
          bool lit=shop?seed<.69:seed<.18;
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
          if(shop&&room.y<.38&&room.z>.81)inside*=vec3(.57,.29,.13);
          vec3 glazing=mix(inside,reflected,.21+.71*pow(rim,3.));
          float reveal=smoothstep(.0,.018,edge-opening.x);
          diffuseColor.rgb=mix(diffuseColor.rgb*(.66+.39*reveal),
            glazing*shadow,reveal*(shop?.72:.52));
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

export function createArchitecture(b,{tile,randomSequence}){
  const random=randomSequence(9134)
  const relief=b.relief=new Batch('Monte Carlo · masonry and metalwork')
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
      for(let j=0;j<n;j++){
        const x=-w+(j+.5)*span, index=(first+j*3)%8
        const id=8+Math.floor(index/4),u=index%2*.5,v=index%4<2?.5:0
        wall(x-span*.5,front,x+span*.5,front,0,4.35,tile(id,.5,.5,u,v))
        // Mouldings, reveal and brass handles around recessed double doors.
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
    // Uneven clusters of foliage and blossoms spilling over the terracotta.
    const flowers=random()<.6?0xe82445:0xffdc81
    for(let i=0;i<5;i++){
      const u=x+(i-2)*width*.18,h=y+.47+random()*.18,z=edge-.09
      const A=at(u-.19,y+.29,z+.05),B=at(u+.18,y+.27,z+.09)
      const C=at(u+.12,h,z),D=at(u-.1,h-.03,z)
      quad(A,B,C,D,i%2?0x45823c:0x36602b,f.face)
      quad(C,D,at(u-.16,y+.31,z-.21),at(u+.13,y+.3,z-.2),i%2?0x90a643:0x769635)
      quad(at(u-.11,h-.07,z+.05),at(u,h-.16,z+.14),at(u+.1,h-.05,z+.09),at(u,h+.08,z),flowers)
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

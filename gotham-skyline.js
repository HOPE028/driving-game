import {panel,shop,blade} from './gotham-art.js'

const iron=0x3a4355,mortar=0x827e77
const trim=[0xab9267,0x947960,0x877864,0x55738a,0x456187,0x928e87,0xb3a393,0x6a7886]
const lamps=[0xffb65a,0xe97750,0x51e2bc,0xfc5fb1,0xffc66a,0x75eaff,0xffde9e,0x99caff]

// Atlas coordinates are in complete eight-storey sections. Vary the
// starting floor and tint per address to break repeats along a boulevard.
export function tier(b,f,y,width,depth,height,kind,seed,cap){
  const x=width/2,z=depth/2
  const a=f.at(-x,y,-z),c=f.at(x,y,-z),d=f.at(x,y,z),e=f.at(-x,y,z)
  const A=f.at(-x,y+height,-z),C=f.at(x,y+height,-z)
  const D=f.at(x,y+height,z),E=f.at(-x,y+height,z)
  const front=panel(kind,width/25.6,height/26.88,(seed%8)/8,(seed>>>4)%8/8)
  const side=panel(kind,depth/25.6,height/26.88,(seed>>>7)%8/8,(seed>>>2)%8/8)
  const light=.88+((seed>>>6)%39)/100
  b.city.quad(a,c,C,A,0xffffff,front,light)
  b.city.quad(c,d,D,C,0xced4e2,side,light)
  b.city.quad(d,e,E,D,0xf5f5fe,front,light*.87)
  b.city.quad(e,a,A,E,0xe1e3ec,side,light*.88)
  if(cap)b.props.quad(A,C,D,E,0x424454)
}

// Far banks retain each address's footprint, roofline and lit windows.
// The invisible roof, service floors, shops and rooftop equipment wait
// until the same plot is close to the driver.
export function silhouette(b,lot){
  const {x,z,width:w,depth:d,height:h,kind:k,rx,rz,seed,crown}=lot
  const f=b.frame(x,z,rx,rz)
  if(crown){
    tier(b,f,0,w,d,h*.72,k,seed,false)
    tier(b,f,h*.72,w*.69,d*.69,h*.28,k,seed+1,false)
    f.wall(b.lights,0,h+25,0,1.9,1.9,undefined,0xff3826)
  }else tier(b,f,0,w,d,h,k,seed,false)
}

export function skyline(b,lot){
  const {x,z,width:w,depth:d,height:h,kind:k,rx,rz,seed,crown,inner}=lot
  const f=b.frame(x,z,rx,rz)
  const top=crown?h*.72:h
  b.solid(x,z,w,d,h,Math.atan2(-rz,rx),top)
  const podium=inner?-.08:4.85
  if(!inner){
    // All four directions have finished ground floors. Keep a separate
    // set of shopfronts on the pavement side, even on small corner lots.
    const n=Math.max(1,Math.round(w/11)),bay=w/n
    for(let i=0;i<n;i++){
      const id=(seed+i*3)%8
      f.wall(b.city,-w/2+bay*(i+.5),2.38,-d/2,bay+.006,4.95,shop(id),0xffffff,1.18)
    }
    for(const s of [-1,1]){
      const p=b.frame(x,z,s*rz,-s*rx)
      p.wall(b.city,0,2.38,-w/2,d,4.95,panel(1,d/22,.18),0x9f8577)
    }
    b.frame(x,z,-rx,-rz).wall(b.city,0,2.38,-d/2,w,4.95,panel(k,w/21,.18),0xc8bfb4)
    b.spill(f.at(0,3,-d/2-2.8),12,lamps[seed%8],.48)
  }
  tier(b,f,podium,w,d,top-podium,k,seed,true)
  if(crown){
    tier(b,f,top,w*.78,d*.78,h*.16,k,seed+1,true)
    tier(b,f,h*.88,w*.55,d*.55,h*.12,k,seed+4,true)
    f.box(0,h+3,0,w*.36,6,d*.36,trim[k])
    f.box(0,h+10,0,1.25,11,1.25,iron)
    f.box(0,h+18,0,.44,14,.44,0xa2987e)
    f.box(0,h+25,0,.81,.89,.81,0xff3826,b.lights)
    for(const dir of [-1,1]){
      f.wall(b.lights,0,h*.88-.42,dir*(d*.39+.06),w*.78,.57,undefined,0xffc876)
    }
  }
  if(h>110&&!crown)f.box(0,h+1.7,0,w*.55,3.4,d*.63,iron)
  if(lot.billboard&&!inner){
    const panelHeight=Math.min(22,h-7)
    f.wall(b.signs,0,5.9+panelHeight/2,-d/2-.35,w*.86,panelHeight,panel(seed%8),0xffffff,1.49)
    b.spill(f.at(0,7,-d/2-5),25,lamps[seed%8],.74)
  }
}

export function frontage(b,lot,max){
  const {x,z,width:w,depth:d,height:h,kind:k,rx,rz,seed}=lot
  const f=b.frame(x,z,rx,rz)
  const edge=-d/2
  const high=lot.crown?h*.72:h
  const accent=trim[k],n=Math.max(1,Math.round(w/11)),bay=w/n
  const trimBox=(u,y,v,width,height,depth,color)=>f.box(u,y,v,width,height,depth,color,b.relief)
  if(lot.inner)return
  // Jointed granite walk, raised coping, display mullions and canopies.
  f.strip(b.walk,0,edge-1.9,w+.42,4.27,.075,0xc6c4be)
  f.wall(b.relief,0,.025,edge-4.04,w+.42,.15,undefined,0x868788)
  trimBox(0,4.88,edge-.22,w+.28,.42,.68,accent)
  trimBox(0,high-.45,edge-.12,w+.3,.78,.47,accent)
  for(let i=0;i<n;i++){
    const u=(i+.5)*bay-w/2
    trimBox(u-bay*.5,2.39,edge-.13,.31,4.8,.43,mortar)
    if(!max)continue
    const awning=(seed+i)%3
    if(awning){
      trimBox(u,3.42,edge-.92,bay-.5,.21,1.87,awning===1?0x74283f:0x3b485f)
      f.wall(b.lights,u,3.35,edge-1.87,bay-.56,.034,undefined,lamps[(seed+i*3)%8])
    }
    for(const j of [-1,1])trimBox(u+j*bay*.255,1.75,edge-.073,.078,3.37,.1,iron)
    f.wall(b.relief,u,.24,edge-.09,bay-.38,.39,undefined,0x30313d)
    if(i===0&&seed%4===0){
      // A blade projects out from the facade so it reads down the road.
      const [x,,z]=f.at(u,0,edge-1.03)
      const sign=b.frame(x,z,rz,-rx)
      sign.box(0,8.86,0,1.24,6.91,.24,iron,b.relief)
      for(const dir of [-1,1]){
        b.frame(x,z,rz*dir,-rx*dir).wall(b.city,0,8.86,-.13,1.18,6.79,blade(seed>>>6),0xffffff,1.58)
      }
    }
  }
  if(!max)return
  if(!lot.billboard){
    if(k===1||k===7){
      const u=w*.18
      // Narrow steel escapes stagger the landings up the brick wall.
      for(let i=0;i<Math.min(7,Math.floor((h-6)/3.36));i++){
        const h0=5.1+i*3.36
        trimBox(u,h0,edge-.67,4.62,.15,1.42,iron)
        f.wall(b.relief,u,h0+.91,edge-1.36,4.62,.08,undefined,0x66717a)
        for(let j=-2;j<=2;j++)f.wall(b.relief,u+j*1.12,h0+.47,edge-1.36,.058,.92,undefined,iron)
        const t=i%2?1:-1
        b.relief.quad(f.at(u-1.8*t,h0,edge-1),f.at(u-1.8*t+.24,h0,edge-1),
          f.at(u+1.8*t+.24,h0+3.28,edge-1),f.at(u+1.8*t,h0+3.28,edge-1),iron)
      }
    }else{
      const bays=1+Math.floor(w/5.8)
      for(let i=0;i<=bays;i++){
        const u=w*(i/bays-.5)
        trimBox(u,(high+5)*.5,edge-.16,k>=3&&k<=5?.14:.39,high-5,.37,accent)
      }
    }
  }
  if(!lot.crown){
    for(const dir of [-1,1])trimBox(dir*4,h+.94,1,5,1.87,4.83,0x59606c)
    if(seed%3===0){
      const frame=b.frame(x,z,1,0)
      for(let j=0;j<10;j++){
        const a=j*Math.PI*.2,c=(j+1)*Math.PI*.2
        const p=(t,y,r)=>frame.at(Math.cos(t)*r,h+y,Math.sin(t)*r-5)
        b.relief.quad(p(a,1,2.32),p(c,1,2.32),p(c,6.25,2.32),p(a,6.25,2.32),0x73604f,undefined,.69+.31*Math.sin(a))
        b.relief.quad(p(a,6.25,2.48),p(c,6.25,2.48),p(c,7.85,.14),p(a,7.85,.14),0x39445a)
      }
    }
  }
}

// View-dependent glass and masonry reveals, in the same local bay
// coordinates as the authored window frames. Signs and shops stay matte.
export function windowGlass(material){
  const base=material.onBeforeCompile
  material.onBeforeCompile=shader=>{
    base(shader)
    shader.fragmentShader=shader.fragmentShader.replace('#include <color_fragment>',`
      #include <color_fragment>
      vec3 toEye=cameraPosition-street;
      float range2=dot(toEye,toEye);
      vec3 surfaceNormal=cross(dFdx(street),dFdy(street));
      float panelId=cell.x+(3.-cell.y)*4.;
      if(panelId<7.5&&range2<250000.){
        vec3 V=normalize(toEye),N=normalize(surfaceNormal);
        float detail=1.-smoothstep(62500.,250000.,range2);
        bool glass=panelId>=3.&&panelId<=5.;
        vec2 bay=fract(vMapUv*vec2(panelId==6.?4.:8.,8.));
        float frame=min(bay.x,1.-bay.x);
        float room=glass?.052:panelId==6.?.248:.18;
        vec2 edge=vec2(room,glass?.07:.22);
        vec2 extent=vec2(1.-room,glass?.95:.84);
        vec2 opening=smoothstep(edge-.018,edge+.018,bay)*(1.-smoothstep(extent-.018,extent+.018,bay));
        float inset=opening.x*opening.y;
        // Only nearby panes need depth. Follow the eye ray to the
        // first wall, ceiling or floor in a recessed room. The atlas
        // still decides which windows are occupied and their colour.
        if(inset>.001&&range2<19600.){
          vec2 windowUV=clamp((bay-edge)/(extent-edge),0.,1.);
          vec2 dir=-vec2(dot(V,vec3(N.z,0.,-N.x)),V.y)/max(.12,abs(dot(N,V)));
          dir*=vec2(glass?.89:1.2,1.05);
          vec2 wall=mix(windowUV,1.-windowUV,step(vec2(0.),dir))/max(abs(dir),vec2(.001));
          float reach=min(1.,min(wall.x,wall.y));
          vec2 hit=windowUV+reach*dir;
          float strength=inset*(1.-smoothstep(3600.,19600.,range2));
          float ceiling=smoothstep(.97,1.,hit.y);
          float light=ceiling*(1.-smoothstep(.2,.23,abs(hit.x-.5)))*
            (1.-smoothstep(.04,.085,abs(reach-.46)));
          float reveal=mix(.53,.98,smoothstep(.01,.35,reach));
          reveal+=.17*ceiling+.44*light-.21*(1.-smoothstep(.01,.055,hit.y));
          diffuseColor.rgb*=mix(1.,reveal,strength);
        }
        vec3 R=reflect(-V,N);
        float facing=clamp(1.-abs(dot(N,V)),0.,1.);
        vec2 grid=vec2(dot(R.xz,vec2(24.,-33.)),R.y*20.);
        float reveal=1.-smoothstep(0.,.11,frame);
        diffuseColor.rgb*=1.-.34*reveal*detail;
        float tower=.21+.38*fract(floor(grid.x*.18)*.618);
        float glow=step(.71,fract(floor(grid.x)*.378+floor(grid.y)*.431));
        glow*=smoothstep(.08,.19,fract(grid.y))*(1.-smoothstep(.63,.86,fract(grid.y)));
        vec3 reflection=mix(vec3(.019,.039,.072)+glow*vec3(.23,.19,.143),
          vec3(.112,.175,.279),smoothstep(tower-.012,tower+.017,R.y));
        diffuseColor.rgb+=inset*reflection*(.19+.68*pow(facing,3.))*detail;
      }
    `)
  }
}

import {highMist} from './gotham-haze.js'
import {worksFront} from './gotham-loading.js'
import {roofWorks} from './gotham-roofworks.js'
import {thresholdSlabs} from './gotham-stone.js'
import {roofExtras,roofTrim,steppedRoof} from './gotham-rooftops.js'
import {awning,fascia,signTint,recess,interior,bays,tenant,canopy} from './gotham-retail.js'
import {addBays,wallMap,finishFor,sideBays,floorHeight,sconceAt} from './gotham-facades.js'
import {screens,spillColor} from './gotham-broadcast.js'
import {shopPrint} from './gotham-posters.js'
import {panel,windowPanel,shop,blade} from './gotham-art.js'

const iron=0x3a4355,mortar=0x827e77
const trim=[0xab9267,0x947960,0x877864,0x55738a,0x456187,0x928e87,0xb3a393,0x6a7886]
const lamps=[0xffb65a,0xe97750,0x51e2bc,0xfc5fb1,0xffc66a,0x75eaff,0xffde9e,0x99caff]

// Atlas coordinates are in complete eight-storey sections. Vary the
// starting floor and tint per address to break repeats along a boulevard.
export function tier(b,f,y,width,depth,height,kind,seed,cap,tone=0xffffff,columns,lot){
  const x=width/2,z=depth/2
  const a=f.at(-x,y,-z),c=f.at(x,y,-z),d=f.at(x,y,z),e=f.at(-x,y,z)
  const A=f.at(-x,y+height,-z),C=f.at(x,y+height,-z)
  const D=f.at(x,y+height,z),E=f.at(-x,y+height,z)
  const id=lot?finishFor(lot):null
  const up=lot?Math.max(1,Math.round(height/floorHeight(lot))):0
  const front=lot?wallMap(id,columns||sideBays(lot,width),up,seed):
    windowPanel(kind,columns?columns/(kind===6?4:8):width/25.6,height/26.88,seed)
  const side=lot?wallMap(id,sideBays(lot,depth),up,seed^0x158cd):
    windowPanel(kind,depth/25.6,height/26.88,seed^0x158cd)
  const light=.88+((seed>>>6)%39)/100
  b.city.quad(a,c,C,A,tone,front,light)
  b.city.quad(c,d,D,C,0xced4e2,side,light)
  b.city.quad(d,e,E,D,tone,front,light*.87)
  b.city.quad(e,a,A,E,0xe1e3ec,side,light*.88)
  if(cap)b.props.quad(A,C,D,E,0x424454)
}

// Keep the upper silhouette at every distance. Only the opaque podium
// can hide another street when looking through roofline setbacks.
function mass(b,f,lot,close){
  const {kind,seed,tone,baseHeight:y,width:w,height:h,depth:d,columns,shape,roof}=lot
  const base=lot.inner?-.08:4.85
  const skin=b.fabric?lot:null
  tier(b,f,base,w,d,y-base,kind,seed,close,tone,columns,skin)
  if(y===h){
    if(roof===1)roofWorks(b,f,lot,'shell')
    return roofExtras(b,f,lot,close)
  }
  if(lot.profile)return steppedRoof(b,f,lot,close,tier)
  const a=[.63,.82,.74,.9,.68][shape],v=[.84,.78,.83,.61,.7][shape]
  const top=shape===0||shape===3?h:y+(h-y)*.59
  tier(b,f,y,w*a,d*v,top-y,kind,seed+1,close,tone,null,skin)
  if(top<h)tier(b,f,top,w*a*.72,d*v*.79,h-top,kind,seed+2,close,tone,null,skin)
  if(roof===1||roof===3){
    f.box(0,h+1.16,0,w*.31,2.32,d*.36,trim[kind],b.metal)
    const length=roof===1?10:23
    f.box(0,h+length*.5,0,.51,length,.51,iron,b.metal)
    f.wall(b.lights,0,h+length,0,.7,.62,undefined,0xff3826)
  }
  if(shape!==3)for(const dir of [-1,1]){
    f.wall(b.lights,0,h-.42,dir*(d*v*(top<h?.395:.5)+.05),w*a*(top<h?.72:1),.37,undefined,lamps[seed%8])
  }
}

export function silhouette(b,lot){
  building(b,lot,false)
}

function entranceOffset(lot){
  return lot.width*[0,-.21,.23,0][lot.variant]
}

export function skyline(b,lot){
  building(b,lot,true)
}

// Share the view into the windows, including the ground floor. A distant
// block has no collision, local lamps, sign geometry or street props.
function building(b,lot,close){
  const {x,z,width:w,depth:d,height:h,kind:k,rx,rz,seed,inner,use,brand,variant}=lot
  const f=b.frame(x,z,rx,rz),edge=-d/2
  if(close)b.solid(x,z,w,d,h,Math.atan2(-rz,rx),lot.baseHeight)
  mass(b,f,lot,close)
  if(inner){
    if(close&&b.fabric&&b.ultra){
      const color=seed%3?0xffce88:0xb2ddff
      for(const axis of [false,true])for(const dir of [-1,1]){
        const face=b.frame(x,z,dir*(axis?rz:rx),dir*(axis?-rx:rz))
        const span=axis?d:w
        for(let i=0;i<(span>28?2:1);i++){
          b.spill(face.at(sconceAt(span,seed,i),3.6,-(axis?w:d)/2-.9),8.72,color,.37)
        }
      }
    }
    return
  }
  const ground=(width,across,lightSeed)=>b.fabric
    ?wallMap(finishFor(lot),across,1,lightSeed^0x39b5):windowPanel(k,width/22,.18,lightSeed^0x39b5)
  for(const s of [-1,1]){
    b.frame(x,z,s*rz,-s*rx).wall(b.city,0,2.38,-w/2,d,4.95,ground(d,sideBays(lot,d),seed+s),lot.tone)
  }
  b.frame(x,z,-rx,-rz).wall(b.city,0,2.38,edge,w,4.95,ground(w,lot.columns,seed),lot.tone,.83)
  if(close&&b.fabric&&b.ultra){
    const color=seed%3?0xffc77d:0xa4d7ff
    for(const s of [-1,1])for(let i=0;i<(d>28?2:1);i++){
      b.spill(f.at(s*(w/2+.9),3.6,s*sconceAt(d,seed,i)),8.72,color,.41)
    }
    for(let i=0;i<(w>28?2:1);i++)b.spill(f.at(-sconceAt(w,seed,i),3.6,d/2+.9),8.72,color,.41)
  }
  const n=bays(lot),bay=w/n
  const loading=use==='freight'||use==='yard'
  if(close&&b.ultra&&loading){
    worksFront(b,f,lot,'shell')
  }else if(brand!=null||use==='lobby'||loading){
    const atlas={lobby:4,diner:1,theatre:6,florist:5,studio:3,vinyl:5,market:2,books:2}
    const single=n===1
    for(let i=0;i<n;i++){
      const u=-w/2+bay*(i+.5),id=tenant(lot,i,n)
      // The display and furnished versions share a trade, including
      // the backdrop left in place when the 3D shelves fade away.
      const sample=loading?7:id==null?[0,4,6,4][variant]:atlas[interior(lot,id)]
      const uv=shop(sample)
      f.wall(b.city,u,1.74,edge+recess(b,lot),bay+.01,3.64,uv,lot.tone,loading?.76:b.ultra?.86:1.2)
      if(!close){
        f.wall(b.metal,u,4.19,edge,bay,1.39,undefined,id==null?trim[k]:awning(id))
        continue
      }
      const light=id==null?lamps[seed%8]:signTint(id)
      f.wall(b.relief,u,4.19,edge,bay,1.39,undefined,id==null?trim[k]:awning(id))
      if(id!=null){
        const width=Math.min(bay-.43,8.86)
        f.wall(b.fascia,u,4.18,edge-.175,width,Math.min(1.23,width*.156),fascia(id,b.ultra),0xffffff,1.33)
      }
      if(!loading)b.spill(f.at(u,3,edge-2.37),single?13:8.6,light,single?.59:id==null?.47:.41)
    }
  }else{
    f.wall(b.city,0,2.38,edge,w,4.95,use==='arcade'?panel(15,Math.max(1,Math.round(w/14))):ground(w,lot.columns,seed+4),lot.tone)
    if(close)b.spill(f.at(entranceOffset(lot),2.9,edge-1),7,0xffcc89,.37)
  }
  if(!close)return
  if(lot.billboard&&b.ultra){
    const panels=screens(lot)
    if(!panels.length)return
    for(const {u,y,w:span,h,id} of panels){
      const tint=spillColor(id)
      f.box(u,y,edge-.32,span+.46,h+.44,.76,0x172031,b.props)
      f.wall(b.signs,u,y,edge-.79,span,h,panel(id),0xffffff,y>28?1.19:1.39)
      for(const side of [-1,1]){
        f.wall(b.lights,u+side*(span/2+.142),y,edge-.792,.085,h,undefined,tint,lot.neon?1.19:.42)
        f.wall(b.props,u,y+side*(h/2+.097),edge-.77,span,.132,undefined,0x627382)
      }
      if(y<25)b.spill(f.at(u,7,edge-5),Math.min(25,span+8),tint,.69)
    }
    if(lot.neon){
      f.box(0,5.27,edge-.43,w*.92+.34,1.19,.92,iron,b.props)
      f.wall(b.signs,0,5.27,edge-.98,w*.92,1.01,panel(12,w/16,.227,0,.011+.25*(seed%4)),0xffffff,1.49)
    }
  }else if(lot.billboard){
    const panelHeight=Math.min(22,h-7)
    if(lot.neon){
      const u=w*.35,top=5.9+panelHeight
      if(lot.baseHeight>top+6){
        const h=Math.min(19,lot.baseHeight-top-1)
        f.wall(b.signs,0,top+.62+h/2,edge-.37,w*.89,h,panel((seed+3)%8),0xffffff,1.21)
      }
      f.wall(b.signs,0,5.27,edge-.69,w*.92,1.02,panel(12,1.3,.235,0,.015),0xffffff,1.63)
      for(const side of [-1,1])f.wall(b.lights,side*(u+.101*w),5.9+panelHeight/2,edge-.39,.11,panelHeight,undefined,lamps[seed%8])
    }
    f.wall(b.signs,0,5.9+panelHeight/2,edge-.35,w*.86,panelHeight,panel(seed%8),0xffffff,1.49)
    b.spill(f.at(0,7,edge-5),25,lamps[seed%8],.74)
  }
}

export function frontage(b,lot,max){
  const {x,z,width:w,depth:d,height:h,kind:k,rx,rz,seed,use,brand,style,variant,roof}=lot
  const f=b.frame(x,z,rx,rz),edge=-d/2,high=lot.baseHeight
  const accent=trim[k],n=bays(lot),bay=w/n,pitch=floorHeight(lot)
  const trimBox=(u,y,v,width,height,depth,color)=>f.box(u,y,v,width,height,depth,color,b.relief)
  if(lot.inner)return
  const kerb=lot.service?1.42:4.04
  f.strip(b.walk,0,edge-kerb/2+.12,w+.22,kerb+.24,.075,0xc6c4be,b.ultra?thresholdSlabs(w+.22,kerb+.24):undefined)
  f.wall(b.relief,0,.025,edge-kerb,w+.22,.15,undefined,0x868788)
  trimBox(0,4.95,edge-.22,w+.14,.29,.58,accent)
  trimBox(0,high-.32,edge-.12,w+.16,.52,.47,accent)
  const loading=use==='freight'||use==='yard'
  if(brand!=null||use==='lobby'||loading){
    const depth=recess(b,lot)
    f.strip(b.relief,0,edge+depth/2-.14,w,depth+.38,.11,0x695f58)
    f.strip(b.relief,0,edge+depth/2-.14,w,depth+.38,3.52,0x393442)
    if(depth>1)for(const dir of [-1,1])trimBox(dir*(w/2-.12),1.81,edge+depth/2,.23,3.63,depth,accent)
    if(loading&&b.ultra)worksFront(b,f,lot,'form')
    for(let i=0;i<=n;i++){
      const v=bay*i-w/2
      trimBox(v,1.83,edge+.26,.33,3.63,1.08,accent)
      if(i===n)break
      const u=v+bay/2
      if(loading){
        if(b.ultra)continue
        f.wall(b.relief,u,3.76,edge-.07,bay-.65,.27,undefined,iron)
        f.wall(b.lights,u,3.76,edge-.08,1,.12,undefined,0xffd396)
        continue
      }
      for(const j of [-1,1])trimBox(u+j*bay*.173,1.8,edge+.15,.084,3.45,.24,iron)
      f.wall(b.relief,u,.21,edge,bay-.18,.28,undefined,0x39373c)
      const id=tenant(lot,i,n)
      if(id!=null){
        trimBox(u,4.18,edge-.051,bay-.13,1.28,.197,awning(id))
        if(b.ultra&&(id%16===1||((id>>>2)+i)%3!==0)){
          // Projecting double-sided enamel signs face drivers approaching
          // from either direction. Keep the underside above the awning.
          const hotel=id%16===1&&!lot.billboard&&!lot.service
          const X=v+.24,Y=hotel?5.94:4.28,D=edge-(hotel?2.54:1.01)
          const length=hotel?2.17:.42,width=hotel?.93:.42
          const uv=hotel?shopPrint(2,'samples'):shopPrint(id%16)
          if(hotel){
            for(const s of [-1,1])trimBox(X,Y+1.62*s,edge-1.08,.099,.137,2.37,iron)
          }else trimBox(X,4.79,edge-.84,.078,.097,1.62,iron)
          trimBox(X,Y,D,.136,length*2+.08,width*2+.08,iron)
          for(const dir of [-1,1]){
            const point=(k,y)=>f.at(X+dir*.084,y,D+dir*k)
            b.posters.quad(point(-width,Y-length),point(width,Y-length),point(width,Y+length),point(-width,Y+length),
              0xffffff,uv,1.42)
          }
        }
      }
      // Full-depth partitions separate the displays. The lobby and the
      // surrounding shops sit beneath the same load-bearing upper floors.
      if(b.ultra&&i)trimBox(v,1.82,edge+depth/2,.18,3.43,depth,accent)
      const shade=canopy(lot,id)
      if(!shade)continue
      const color=id==null?0x343f4a:awning(id)
      const span=shade===2?2.19:shade===3?1.08:1.57
      const slope=shade===3?.092:.36
      const y=3.64-slope,back=edge-.14,tip=edge-span
      const out=(x,t)=>f.at(x,t?y:3.64,t?tip:back)
      const x=v+.09,r=v+bay-.09
      b.relief.quad(out(x,0),out(r,0),out(r,1),out(x,1),color)
      f.wall(b.relief,u,y-.095,tip,bay-.18,.208,undefined,color)
      f.wall(b.lights,u,y-.18,tip-.02,bay-.24,.028,undefined,id==null?0xffe8c9:signTint(id))
      if(!b.ultra)continue
      if(shade===3){
        const lamp=id==null?0xffea9e:signTint(id)
        for(let j=0;j<15;j++)f.wall(b.lights,x+(j+.5)*(r-x)/15,y-.093,tip-.028,.073,.062,undefined,lamp,1.56)
      }
      if(shade===2){
        const bands=Math.ceil((bay-.18)/.64),step=(r-x)/bands
        for(let j=0;j<bands;j++){
          const a=x+(j+.24)*step,c=a+step*.5
          const p=(u,t)=>f.at(u,(t?y:3.64)+.018,t?tip:back)
          b.relief.quad(p(a,0),p(c,0),p(c,1),p(a,1),0xd6c9ac)
          f.wall(b.relief,(a+c)/2,y-.071,tip-.019,c-a,.163,undefined,0xd6c9ac)
        }
      }
      for(const side of [-1,1]){
        const X=side===1?r:x
        trimBox(X,y-.136,edge-(span+.14)/2,.06,.078,span-.14,iron)
        if(shade!==3)b.relief.quad(out(X,0),out(X,1),f.at(X,y-.19,tip),f.at(X,y-.19,back),color)
      }
    }
  }else{
    const u=entranceOffset(lot),stoop=use==='stoop',wide=use==='arcade'
    const span=Math.min(w*.48,wide?5:2.24)
    trimBox(u,1.9,edge-.1,span+.56,3.8,.28,accent)
    f.wall(b.relief,u,1.84,edge-.26,span,3.38,undefined,0x1b222e)
    f.wall(b.lights,u,3.21,edge-.27,span-.25,.42,undefined,0xffdda5,.66)
    if(stoop)for(let j=0;j<4;j++)trimBox(u,.14+.17*j,edge-1.63+j*.37,span+.38,.18,.38,mortar)
    if(use==='porch')trimBox(u,3.65,edge-.64,span+.66,.18,1.36,iron)
  }
  if(!max)return
  if(b.ultra&&b.fabric)roofTrim(b,f,lot)
  if(brand!=null&&w>8&&seed%4===0&&!b.ultra){
    const [sx,,sz]=f.at(w*.4,0,edge-1.03)
    const sign=b.frame(sx,sz,rz,-rx)
    sign.box(0,7.48,0,1.24,4.51,.24,iron,b.relief)
    for(const dir of [-1,1])b.frame(sx,sz,rz*dir,-rx*dir).wall(b.city,0,7.48,-.13,1.18,4.41,blade(seed>>>6),0xffffff,1.58)
  }
  if(!lot.billboard){
    if(style==='brick'||style==='iron'||style==='terrace'){
      const u=w*.13
      // Narrow steel escapes stagger the landings up the brick wall.
      for(let i=0;i<Math.min(6,Math.round((high-4.85)/pitch));i++){
        const h0=5.1+i*pitch
        trimBox(u,h0,edge-.67,4.62,.15,1.42,iron)
        f.wall(b.relief,u,h0+.91,edge-1.36,4.62,.08,undefined,0x66717a)
        for(let j=-2;j<=2;j++)f.wall(b.relief,u+j*1.12,h0+.47,edge-1.36,.058,.92,undefined,iron)
        const t=i%2?1:-1
        if(style!=='terrace'&&h0+pitch<=high+.26)b.relief.quad(f.at(u-1.8*t,h0,edge-1),f.at(u-1.8*t+.24,h0,edge-1),
          f.at(u+1.8*t+.24,h0+pitch-.08,edge-1),f.at(u+1.8*t,h0+pitch-.08,edge-1),iron)
      }
    }else if(style==='glass'&&variant===3||style==='works'){
      for(let y=8;y<high;y+=6.72)f.wall(b.relief,0,y,edge-.07,w,.35,undefined,accent)
    }else{
      const count=Math.max(1,Math.floor(lot.columns/(variant%2?2:1)))
      for(let i=0;i<=count;i++){
        const u=w*(i/count-.5)
        trimBox(u,(high+5)*.5,edge-.16,k>=3&&k<=5?.14:.32,high-5,.37,accent)
      }
    }
  }
  if(!lot.crown&&lot.profile?.group!=='office'&&style!=='country'&&!(lot.docks&&seed%3)){
    if(b.ultra&&b.fabric)return roofWorks(b,f,lot,'form')
    if(roof===0||roof===2)for(const dir of [-1,1])trimBox(dir*w*.24,h+.94,1,Math.min(w*.32,5),1.87,4.83,0x59606c)
    if(roof===3)trimBox(0,h+1.7,0,w*.5,3.4,d*.58,0x565363)
    if(roof===4){
      for(const sign of [-1,1])trimBox(w*.34*sign,h+1.2,0,.83,2.4,1.2,0x814b41)
    }
    if(roof===1&&w>6){
      for(let j=0;j<10;j++){
        const a=j*Math.PI*.2,c=(j+1)*Math.PI*.2
        const p=(t,y,r)=>f.at(Math.cos(t)*r,h+y,Math.sin(t)*r-3)
        b.relief.quad(p(a,.02,2.32),p(c,.02,2.32),p(c,5.25,2.32),p(a,5.25,2.32),0x73604f,undefined,.69+.31*Math.sin(a))
        b.relief.quad(p(a,5.25,2.48),p(c,5.25,2.48),p(c,6.85,.14),p(a,6.85,.14),0x39445a)
      }
    }
  }
}

// View-dependent glass and masonry reveals, in the same local bay
// coordinates as the authored window frames. Signs and shops stay matte.
export function windowGlass(material,skin,tenants,horizon,suites,opposite){
  material.defines={...material.defines,[skin?'COUNTY_BAYS':'GOTHAM_WINDOWS']:1}
  if(horizon?.whole)material.defines.FIXED_SKYLINE=1
  if(skin&&tenants)material.defines.COUNTY_INTERIORS=1
  if(skin&&tenants&&suites)material.defines.COUNTY_SUITES=1
  if(opposite)material.defines.COUNTY_OPPOSITE=1
  const base=material.onBeforeCompile
  material.onBeforeCompile=shader=>{
    base(shader)
    // Derivatives of interpolated world coordinates lose precision at
    // street level several kilometres from the origin. Subtract first.
    const ray='varying vec3 toEye;\n'
    shader.vertexShader=ray+shader.vertexShader.replace('#include <begin_vertex>',
      '#include <begin_vertex>\ntoEye=cameraPosition-position;')
    const walls=skin?addBays(shader,skin,tenants,suites,opposite):''
    shader.fragmentShader=ray+shader.fragmentShader.replace('#include <color_fragment>',`
      vec3 lamplight=diffuseColor.rgb;
      #include <color_fragment>
      float range2=dot(toEye,toEye);
      vec3 surfaceNormal=cross(dFdx(toEye),dFdy(toEye));
      float panelId=cell.x+(3.-cell.y)*4.;
      vec2 glassCoord=vMapUv*vec2(panelId==6.?4.:8.,8.);
      vec2 pixel=max(fwidth(glassCoord),vec2(.018));
      ${walls}if(panelId<7.5){
        vec3 V=normalize(toEye),N=normalize(surfaceNormal);
        float detail=1.-smoothstep(.24,.94,max(pixel.x,pixel.y));
        bool glass=panelId>=3.&&panelId<=5.;
        vec2 bay=fract(glassCoord);
        // A stable integer key for the apartment, including virtual atlas
        // repeats. Each floor can now contain both occupied and dark rooms.
        vec3 code=fract(floor(glassCoord).xyx*vec3(.1031,.11369,.13787));
        code+=dot(code,code.zyx+19.19);
        float roomKey=fract((code.x+code.y)*code.z);
        float frame=min(bay.x,1.-bay.x);
        float room=glass?.052:panelId==6.?.248:.18;
        vec2 edge=vec2(room,glass?.07:.22);
        vec2 extent=vec2(1.-room,glass?.95:.84);
        vec2 penumbra=max(.57*pixel,vec2(.018));
        vec2 opening=smoothstep(edge-penumbra,edge+penumbra,bay)*(1.-smoothstep(extent-penumbra,extent+penumbra,bay));
        float inset=opening.x*opening.y;
        float dim=mix(.22,1.16,smoothstep(.06,.48,roomKey));
        vec3 glazingTint=mix(vec3(1.3,1.,.7),vec3(.69,.87,1.19),fract(roomKey*31.));
        // A lit office takes its colour from the room as well as the
        // glazing. Keep the original shade on the masonry and blinds.
        float lamp=smoothstep(.041,.29,max(lamplight.r,max(lamplight.g,lamplight.b)));
        vec3 neutral=lamplight*dot(vColor.rgb,vec3(.21,.72,.07));
        diffuseColor.rgb=mix(diffuseColor.rgb,neutral,.79*lamp*inset);
        diffuseColor.rgb*=mix(vec3(1.),dim*glazingTint,inset*detail);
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
          float blind=mix(.59,1.18,fract(roomKey*17.));
          float shade=smoothstep(blind-.014,blind+.014,windowUV.y);
          float drapes=1.-smoothstep(.021,.045,abs(hit.x-.5)-.42);
          float screenBand=smoothstep(.36,.41,hit.y)*(1.-smoothstep(.75,.8,hit.y));
          float interior=step(.714,roomKey)*screenBand*step(.12,hit.x)*step(hit.x,.45);
          reveal*=mix(.63,1.,drapes);
          diffuseColor.rgb*=mix(1.,reveal*(1.-.44*shade),strength);
          diffuseColor.rgb+=strength*vec3(.088,.066,.039)*(interior+shade*.48);
        }
        vec3 R=reflect(-V,N);
        float facing=clamp(1.-abs(dot(N,V)),0.,1.);
        // Fold the reflected direction around the street. Soften the
        // reflected skyline in glass, especially across distant arms
        // of the expressway where a single pane can be subpixel.
        float az=R.x/max(.001,abs(R.x)+abs(R.z));
        vec2 grid=vec2((R.z<0.?2.-az:az)*49.,R.y*39.);
        float reveal=1.-smoothstep(0.,.11,frame);
        diffuseColor.rgb*=1.-.34*reveal*detail;
        float tower=.13+.39*fract(floor(grid.x/7.)*.618);
        float glow=step(.69,fract(floor(grid.x)*.378+floor(grid.y)*.431));
        vec2 pane=fract(grid)-.5;
        glow*=1.-smoothstep(.013,.214,dot(pane,pane));
        glow*=1.-smoothstep(3025.,129600.,range2);
        vec3 reflection=mix(vec3(.019,.036,.064)+glow*vec3(.16,.133,.097),
          vec3(.075,.13,.212),smoothstep(tower-.079,tower+.087,R.y));
        diffuseColor.rgb+=inset*reflection*(.14+.72*facing*facing*facing)*detail;
      }
    `)
    if(horizon)highMist(shader,horizon,'city')
  }
}

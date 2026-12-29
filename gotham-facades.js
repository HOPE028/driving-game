import {occupiedSuite} from './gotham-interiors.js'

// Co-ordinates of the clear openings, from the bottom-left of each bay.
// Share measurements between the geometry and the view into the room.
export const openings=[
  [.34,.14,.67,.66],[.314,.235,.694,.754],[.23,.281,.788,.9],[.086,.15,.917,.66],
  [.17,.147,.827,.792],[.093,.256,.902,.75],[.205,.088,.807,.69],[.28,.138,.735,.78],
  [.29,.15,.69,.7],[.239,.207,.615,.75],[.4,.121,.614,.46],[.34,.239,.814,.782],
  [.2,.107,.795,.88],[.2,.107,.795,.88],[.33,.304,.692,.81],[.27,.302,.751,.711]
]
// The packer keeps this much alpha for stone after premultiplication.
export const masonryAlpha=96

// A wide sash in a tenement should still read as a home. Weight
// tungsten and office lighting by the actual material in the atlas.
const officeMix=new Float32Array([.07,.03,.04,.97,.83,.94,.19,.1,.06,.08,0,.27,.88,.61,.19,.11])
const surfaces={
  row:[1,9,7,14],brick:[1,9,15,7],terrace:[10,2,6,8],stone:[0,8,11,6],
  deco:[12,0,11,4],glass:[3,4,5,12],trade:[15,7,14,0],iron:[13,1,6,9],
  works:[13,5,12,3],country:[2,11,0,14]
}
export const finishFor=lot=>surfaces[lot.style][lot.variant]
export const floorHeight=lot=>lot.profile?.pitch??(lot.docks?4.8:3.36)
export const sideBays=(lot,width)=>lot.profile?.group==='office'
  ?3*Math.max(1,Math.round(width/9.5)):Math.max(2,Math.round(width/(lot.docks?4.8:3.28)))

// Front-to-back position on either return. The lamp itself belongs to
// close detail, while its pool must stay in the shared street light plan.
export function sconceAt(width,seed,i=0){
  return width>28?(i-.5)*width*.78:(width/2-.25)*(seed%2?.82:-.82)
}

// Use the next 128 UV units of the ordinary city material. The integer
// eighths select a room without shifting a window across a building edge.
// Phase also seeds the tenant, so it stays the same at every LOD.
export function wallMap(id,across,up,seed){
  const u=128+32*(id%4)+.125*(1+(seed&127))
  // Reserve the upper end of this material's UV range for a cove
  // under the parapet. One eighth is still exactly one storey. Nothing
  // camera-relative is used for the light positions or the room grid.
  const stone=id===0||id===6||id===8||id===11
  const chance=stone?5:(id===3||id===4||id===12)?3:1
  const crown=across>=3&&up>=4&&up<=56&&(seed>>>18)%8<chance
  const start=crown?30-.125*up:.125*(1+((seed>>>11)&127))
  const v=32*(3-(id>>2))+start
  return [u,v,u+across*.125,v+up*.125]
}

// A hand-built window has its own mouldings. Reserve the next UV band
// for clear glass and use the vertex tint as the architect's light colour.
export function roomMap(seed){
  const [u,v]=wallMap(0,1,1,Math.imul(seed,0x9e3779b1))
  return [u+128+.001,v+.001,u+128+.124,v+.124]
}

// Two light channels per use. Mips average emitted energy across many
// windows at once, instead of flickering between a dark and a lit room.
// Keep coherent runs of tenants with their own blinds and colour balance.
export function tenantLights(){
  const size=256,bytes=new Uint8Array(size*size*4)
  let seed=0x14a67eb5
  const roll=()=>((seed=Math.imul(seed,1664525)+1013904223|0)>>>0)/4294967296
  for(let y=0;y<size;y++){
    const shift=roll()-.5
    let end=0,warm,home,work
    for(let x=0;x<size;x++){
      if(x===end){
        end=x+2+Math.floor(roll()*5)
        warm=roll()
        home=roll()+.19*shift
        work=roll()+.42*shift
      }
      const dim=roll(),watt=.164+.631*roll()**1.53
      const i=(x+y*size)*4
      const tungsten=Math.min(1,Math.max(0,(warm-.25)*3.3+.21*dim))
      const open=home*.55+dim*.45
      const evening=work*.78+dim*.22
      const lamp=watt*(open<.439?.009:open<.537?.28:1)
      // Keep most office lights cool, with warmer desk lamps in some
      // suites. Both channels still add up to the original strip power.
      const deskLamp=Math.max(0,(warm-.36)*1.26+.074*dim)
      const strip=(.17+.61*watt)*(evening<.39?.03:evening<.5?.26:1)
      bytes[i]=Math.round(255*lamp*tungsten)
      bytes[i+1]=Math.round(255*lamp*(1-tungsten))
      bytes[i+2]=Math.round(255*strip*deskLamp)
      bytes[i+3]=Math.round(255*strip*(1-deskLamp))
    }
  }
  return {bytes,size}
}

export function addBays(shader,skin,tenants,suites,opposite){
  if(opposite)Object.assign(shader.uniforms,opposite.uniforms)
  if(suites)shader.uniforms.suiteSheet={value:suites}
  if(tenants){
    shader.uniforms.tenantMap={value:tenants}
    shader.uniforms.officeMix={value:officeMix}
  }
  shader.uniforms.baySheet={value:skin}
  shader.uniforms.openings={value:new Float32Array(openings.flat())}
  shader.fragmentShader=`
    uniform sampler2D baySheet;
    #ifdef COUNTY_INTERIORS
      uniform sampler2D tenantMap;
      uniform float officeMix[16];
    #endif
    uniform vec4 openings[16];
    ${occupiedSuite}
    ${opposite?.source??''}

    // Intersect the eye ray with the first wall, floor or ceiling.
    // Keep the entire interior inside the aperture, including on corners.
    vec3 roomLight(vec2 p,vec2 ray,float key,vec3 light){
      vec2 t=mix(p,1.-p,step(vec2(0.),ray))/max(abs(ray),vec2(.001));
      float depth=min(1.,min(t.x,t.y));
      vec2 hit=p+depth*ray;
      float side=step(t.x,min(1.,t.y));
      float ceil=step(t.y,min(t.x,1.))*step(0.,ray.y);
      float view=mix(hit.x,depth,side);
      float ledge=smoothstep(.008,.16,depth);
      float wash=mix(.47,.97,hit.y)*mix(1.,.69,side);
      vec3 paint=light*(wash+.16*ceil);
      float fixture=ceil*(1.-smoothstep(.17,.22,abs(hit.x-.5)))*
        (1.-smoothstep(.031,.068,abs(depth-(.25+key*.29))));
      float blind=mix(.34,1.77,fract(key*61.));
      float screen=smoothstep(blind-.009,blind+.009,p.y);
      float folds=.82+.18*cos(p.x*73.);
      float cloth=1.-smoothstep(.08,.125,abs(p.x-.5)-.19-.15*fract(key*11.));
      float linen=step(.57,fract(key*19.));
      float shade=mix(.72,cloth+(1.-cloth)*folds*.41,linen);
      shade*=mix(1.,.27+.06*cos(p.y*95.),screen);
      // Door, shelves, cabinet, and lamp. Mirror some rooms on each floor.
      float x=mix(view,1.-view,step(.5,fract(key*89.)));
      float door=step(.69,x)*step(x,.92)*step(hit.y,.8);
      float desk=step(.12,x)*step(x,.62)*step(hit.y,.27);
      float shelf=step(.017,x)*step(x,.23)*step(hit.y,.66)*step(.71,fract(hit.y*6.5));
      vec2 bulb=(vec2(x,hit.y)-vec2(.39,.47))*vec2(1.,1.53);
      float lamp=step(.36,key)*(1.-smoothstep(.018,.118,length(bulb)));
      paint*=1.-.64*max(max(desk,shelf),door*.64);
      paint+=light*(fixture*1.93+lamp*1.18);
      #ifdef COUNTY_INTERIORS
        // The back wall, suspended light and desk are at different
        // depths. They move against one another as the driver passes.
        vec2 plane=p+.48*ray;
        float clear=step(.48,depth);
        float lampX=.29+.43*fract(key*51.);
        float dist=abs(plane.x-lampX);
        float level=plane.y-.64-.128*fract(key*39.);
        float drop=step(0.,level)*(1.-smoothstep(.003,.008,dist));
        float rim=1.-smoothstep(.085,.094,dist+.36*level);
        float cone=rim*(1.-smoothstep(.062,.073,abs(level)));
        float pendant=step(.52,fract(67.*key))*clear;
        paint*=1.-.83*drop*pendant;
        paint+=light*pendant*cone*(1.17-level*10.);
        // A lit screen or a framed picture, kept away from the side walls.
        vec2 panel=abs(vec2(x,hit.y)-vec2(.414,.511));
        float picture=step(panel.x,.16)*step(panel.y,.118)*step(.99,depth);
        float inside=step(panel.x,.14)*step(panel.y,.094);
        vec3 glow=mix(light*.39,vec3(.067,.167,.249),step(.73,fract(key*9.)));
        paint=mix(paint,glow*inside,picture*step(.52,fract(key*11.))*.79);
        float deskEdge=step(.08,plane.x)*step(plane.x,.81)*step(plane.y,.24);
        paint*=1.-.73*clear*deskEdge;
        float head=1.-smoothstep(.01,.23,distance(hit,vec2(.5,.97)));
        paint+=head*light*.44;
      #endif
      return paint*mix(.68,1.,ledge)*shade;
    }
    #ifdef COUNTY_INTERIORS
    // Resolve a ceiling wash, the shadow below the desks and a roller
    // blind between the full interiors and the average light per room.
    // Work in projected window pixels. Roof-level windows are often
    // still several pixels tall across the river, even in a narrow bay.
    vec3 windowWash(vec2 p,vec2 ray,vec2 pixel,float key,vec3 light,float office){
      #ifdef COUNTY_SUITES
        float blind=mix(.14,1.84,fract(key*137.));
        float mean=mix(.445,.409,office);
      #else
        float blind=mix(.34,1.77,fract(key*61.));
        float mean=.532;
      #endif
      float width=max(pixel.y,pixel.x*.46);
      float focus=1.-smoothstep(.14,.48,width);
      if(focus<=0.)return light*mean;
      float h=p.y+clamp(ray.y,-.5,.6)*.24;
      float lamp=.68+.18*fract(key*39.);
      float wash=smoothstep(.06-width*.6,.43+width*.6,h);
      float band=1.-smoothstep(.031,.19+width*.47,abs(h-lamp));
      float screen=smoothstep(blind-.04-width*.48,blind+.04+width*.48,p.y);
      float wall=(.43+.71*wash+.67*band)*(1.-.48*screen);
      return light*(mean*mix(1.,wall,focus));
    }
    #endif
    // Integrate the repeating opening over one pixel on each axis. Even
    // at a grazing angle, several columns can share a pixel while the
    // individual storeys are still visible. The area survives either way.
    vec2 litSpan(vec2 x,vec2 lo,vec2 hi){
      return floor(x)*(hi-lo)+clamp(fract(x)-lo,vec2(0.),hi-lo);
    }
    float windowArea(vec2 p,vec2 span,vec4 opening){
      vec2 halfPixel=span*.5;
      vec2 a=litSpan(p-halfPixel,opening.xy,opening.zw);
      vec2 b=litSpan(p+halfPixel,opening.xy,opening.zw);
      vec2 portion=clamp((b-a)/span,0.,1.);
      // Below five pixels per bay, approach the mean open fraction
      // independently along each axis. Keep rows on oblique elevations.
      vec2 unresolved=smoothstep(vec2(.211),vec2(.592),span);
      portion=mix(portion,opening.zw-opening.xy,unresolved);
      return portion.x*portion.y;
    }
  `+shader.fragmentShader
  return `
    float cityGlass=0.;
    vec2 coord=vMapUv*8.;
    vec2 dx=dFdx(coord),dy=dFdy(coord);
    if(vMapUv.x>=128.){
      vec3 V=normalize(toEye),N=normalize(surfaceNormal);
      vec2 bay=fract(coord);
      bool customGlass=vMapUv.x>=256.;
      vec2 tile=cell-vec2(4.,0.);
      vec2 uv=(tile+.005+bay*.99)*.25;
      float footprint=max(length(dx),length(dy));
      // Read the average colour of just this material once a bay is
      // five pixels wide. The fixed derivatives cover one atlas tile on
      // both sheets. The lit openings are still resolved independently.
      float farWall=0.;
      float visibility=1.-smoothstep(.17,.67,footprint);
      #ifdef COUNTY_INTERIORS
        if(!customGlass){
          farWall=smoothstep(.075,.2,footprint);
          visibility=1.-farWall;
        }
      #endif
      vec4 sampleBay=vec4(.04,.05,.075,1.);
      if(!customGlass){
        if(farWall<1.)sampleBay=textureGrad(baySheet,uv,dx*.2475,dy*.2475);
        if(farWall>0.){
          vec4 paint=textureGrad(baySheet,(tile+.5)*.25,vec2(.25,0.),vec2(0.,.25));
          sampleBay=mix(sampleBay,paint,farWall);
        }
      }
      int materialId=clamp(int(panelId)-4,0,15);
      vec4 aperture=customGlass?vec4(0.,0.,1.,1.):openings[materialId];
      vec2 p=clamp((bay-aperture.xy)/(aperture.zw-aperture.xy),0.,1.);
      float closeUp=(1.-smoothstep(.024,.13,footprint))*(1.-smoothstep(5625.,25600.,range2));
      float glass=smoothstep(.39,.97,sampleBay.a);
      // Preserve the photographed frame up close, then use the measured
      // opening before the coarse mips start sampling the next material.
      vec2 span=max(abs(dx)+abs(dy),vec2(.001));
      float coverage=clamp((sampleBay.a*255.-${masonryAlpha}.)/${255-masonryAlpha}.,0.,1.);
      glass=mix(glass,coverage,smoothstep(.046,.24,footprint));
      glass=mix(glass,windowArea(bay,span,aperture),smoothstep(.063,.177,footprint));
      #ifdef COUNTY_INTERIORS
        cityGlass=glass;
      #endif
      // A shaded north face and a shallower, weathered recess at the rim.
      float keyLight=dot(N.xz,vec2(.78,.625));
      float face=.141+.118*max(0.,keyLight);
      vec3 tint=mix(vec3(.69,.82,1.),vec3(.98,.87,.79),.38+.31*keyLight);
      vec3 wall=(sampleBay.rgb*face+.005)*tint*vColor.rgb;
      // Thin ledge and deep lintel shadows stay on the wall when the
      // physical joinery leaves the high detail radius.
      vec2 sd=max(aperture.xy-bay,bay-aperture.zw);
      float margin=max(sd.x,sd.y);
      float lower=1.-smoothstep(.006,.073,aperture.y-bay.y);
      float reveal=1.-smoothstep(0.,.073,max(0.,margin));
      float shade=1.-.44*reveal-.19*lower*step(bay.y,aperture.y)*step(sd.x,.04);
      // Keep the average shadow under the sill as the frame narrows.
      wall*=mix(1.,shade,visibility)-.247*farWall;
      float lip=smoothstep(.0,.09,min(bay.x,1.-bay.x));
      wall*=mix(1.,.78+.22*lip,visibility);
      #ifdef COUNTY_INTERIORS
        // The wall has one continuous finish across bay boundaries.
        // Volume and depth come from the measured sill and the actual
        // adjacent street lights, including the warm lamps in side roads.
        // Use the building's own continuous bay coordinates. A normal
        // inferred from neighbouring pixels would shift the plaster
        // against the window frames at the far ends of town.
        vec2 surface=vec2(coord.x*3.28,street.y);
        vec3 wash=cityLight(street.xz+N.xz*3.5);
        float rise=1.-smoothstep(3.,22.,street.y);
        float grain=texture2D(stuccoMap,surface*vec2(.086,.104)).g;
        float weather=mix(.81,1.16,smoothstep(.11,.75,grain));
        float recess=1.-smoothstep(.0,.096,max(0.,margin));
        float sillShade=step(sd.x,.059)*step(bay.y,aperture.y)*
          (1.-smoothstep(.0,.146,aperture.y-bay.y))*(.53+.47*weather);
        float join=1.-smoothstep(.008,.059,min(bay.x,1.-bay.x));
        float cap=1.-smoothstep(.012,.034+footprint,min(bay.y,1.-bay.y));
        wall*=mix(1.,weather*(1.-.27*sillShade-.154*recess-.2*join-.29*cap),visibility);
        wall+=wash*(sampleBay.rgb+.068)*rise*(.26+.38*max(0.,keyLight));
        wall*=.72+.28*smoothstep(.09,2.17,street.y);
        // Recessed downlights graze the wall below selected cornices.
        // The beam stays on the masonry, stopping at the glazing mask.
        float below=(30.-mod(vMapUv.y,32.))*8.;
        if(below<3.9&&below>=0.&&range2<810000.){
          float metal=step(.7,officeMix[materialId]);
          float gap=2.+metal;
          float u=gap*(fract(coord.x/gap+.5)-.5);
          float edge=max(.06,below-.14);
          float penumbra=1./(.035+.145*edge*edge);
          float beam=exp2(-u*u*penumbra-1.44*edge);
          float line=1.-smoothstep(.16,.41,below);
          float fadeIn=smoothstep(.11,.22,below);
          float farFade=1.-smoothstep(81000.,810000.,range2);
          vec3 color=mix(vec3(1.,.558,.227),vec3(.42,.74,1.),metal);
          wall+=color*farFade*(sampleBay.rgb*.78+.061)*fadeIn*(beam+.47*line);
        }
        // Light from the display cases catches the first sill above
        // street level, in the colour of the adjoining store.
        float bounce=1.-smoothstep(4.97,10.87,street.y);
        wall+=wash*(sampleBay.rgb+.038)*.43*bounce*smoothstep(4.15,5.39,street.y);
      #endif
      vec3 interior=vec3(.037,.038,.041);
      #ifdef COUNTY_INTERIORS
      if(glass>.002){
      #else
      if(glass>.002&&visibility>0.){
      #endif
        vec3 hash=fract(floor(coord).xyx*vec3(.1031,.11369,.13787));
        hash+=dot(hash,hash.zyx+19.19);
        float key=fract((hash.x+hash.y)*hash.z);
        #ifdef COUNTY_INTERIORS
          float office=customGlass?.61:officeMix[materialId];
          // A pixel crossing a party wall sees a fraction of each room.
          // Shift the bilinear sample by that fraction. Wider footprints
          // converge to ordinary continuous coordinates for mipmapping.
          vec2 scale=1./min(span,vec2(1.));
          vec2 edge=max(.5-(1.-bay)*scale,0.)-max(.5-bay*scale,0.);
          vec2 point=floor(coord)+.5+edge;
          #ifdef COUNTY_SUITES
            // Both office panes see the same suite. Ease out of its
            // shared sample at the four edges and on the distant mips.
            if(!customGlass&&office>=.67){
              float pane=mod(floor(coord.x)+mod(floor(coord.y),2.),2.);
              float weight=1.-2.*max(abs(edge.x),abs(edge.y));
              point.x-=pane*weight*(1.-smoothstep(.27,.82,footprint));
            }
          #endif
          vec2 uvLights=point/256.;
          vec4 lampsAt=textureGrad(tenantMap,uvLights,dx/256.,dy/256.);
          vec2 energy=mix(lampsAt.rg,lampsAt.ba,office);
          vec3 lamp=mix(vec3(1.43,.696,.263),vec3(1.24,.774,.427),office);
          vec3 tube=mix(vec3(.483,.75,1.09),vec3(.692,.86,1.04),office);
          vec3 light=vec3(.003,.005,.01)+lamp*energy.r+tube*energy.g;
          // Light within the stone return and on the outside sill.
          float lowerLip=step(sd.x,.032)*(1.-smoothstep(.004,.063,abs(bay.y-aperture.y)));
          wall+=light*(.084*recess+.112*lowerLip)*visibility;
        #else
        // Neighbouring windows often share a tenant. Keep the light
        // temperature coherent along a suite and vary the blind per room.
        vec2 suite=floor(coord*vec2(.3333333,1.));
        vec3 cluster=fract(suite.xyx*vec3(.1099,.119,.1717));
        cluster+=dot(cluster,cluster.zyx+21.71);
        float groupKey=fract((cluster.x+cluster.y)*cluster.z);
        float hue=fract(groupKey*17.+key*.158);
        vec3 color=mix(vec3(1.,.53,.22),vec3(.48,.69,1.),smoothstep(.43,.73,hue));
        vec3 light=vec3(.006,.011,.022)+color*mix(.055,.57,fract(key*23.))*smoothstep(.43,.61,mix(key,groupKey,.36));
        #endif
        if(customGlass)light=vec3(.006,.011,.022)+vColor.rgb*(.73+.34*key);
        vec2 dir=-vec2(dot(V,vec3(N.z,0.,-N.x)),V.y)/max(.08,abs(dot(N,V)));
        // Match the ambient bounce of the furnished room to the same
        // lit window at the intermediate and distant scales.
        interior=light*.79;
        #ifdef COUNTY_INTERIORS
          if(!customGlass)interior=windowWash(p,dir,span/(aperture.zw-aperture.xy),key,light,office);
        #endif
        #ifdef COUNTY_SUITES
          if(!customGlass){
            float clearView=(1.-smoothstep(.11,.35,footprint))*
              (1.-smoothstep(44100.,202500.,range2));
            if(clearView>.001){
              vec3 suite=throughGlass(p,dir,floor(coord),key,light,office,footprint);
              interior=mix(interior,suite*mix(1.37,1.83,office)+light*mix(.077,.126,office),clearView);
            }
          }else
        #endif
        if(closeUp>.001){
          vec3 room=roomLight(p,dir*vec2(1.32,1.05),key,light);
          #ifdef COUNTY_INTERIORS
            if(!customGlass)room=room*1.34+light*.137;
          #endif
          interior=mix(interior,room,closeUp);
        }
        vec3 R=reflect(-V,N);
        float angle=1.-min(1.,abs(dot(N,V)));
        float fresnel=.22+angle*angle*angle*.78;
        vec2 windows=vec2(dot(R.xz,vec2(31.,-49.)),R.y*28.);
        float roof=.18+.43*fract(floor(windows.x*.127)*.618);
        float lamps=step(.75,fract(floor(windows.x)*.376+floor(windows.y)*.567));
        lamps*=smoothstep(.15,.3,fract(windows.y))*(1.-smoothstep(.58,.74,fract(windows.y)));
        vec3 skyline=mix(vec3(.017,.046,.087)+lamps*vec3(.24,.17,.09)*closeUp,
          vec3(.13,.22,.38),smoothstep(roof-.04,roof+.04,R.y));
        #ifdef COUNTY_INTERIORS
          // Floor-to-ceiling glazing reflects a cool, dark sky. Window
          // reflections soften with distance to avoid glitter in motion.
          float border=min(min(p.x,p.y),min(1.-p.x,1.-p.y));
          float edgeGlint=(1.-smoothstep(.003,.032+footprint,border))*visibility;
          #ifdef COUNTY_OPPOSITE
            // Only resolve the address across the street when a pane
            // is large enough to read it. Beyond this range the soft
            // skyline suffices, including in mirrored and distant views.
            float focus=(1.-smoothstep(.06,.21,footprint))*(1.-smoothstep(15625.,48400.,range2));
            if(focus>.001){
              vec3 sky=mix(vec3(.062,.11,.187),vec3(.116,.196,.304),smoothstep(.02,.59,R.y));
              if(R.y<-.01){
                float t=-street.y/R.y;
                vec3 road=cityLight(street.xz+R.xz*t);
                sky=mix(sky,vec3(.018,.025,.038)+road*vec3(.27,.29,.31),1.-smoothstep(22.,97.,t));
              }
              vec3 local=glassStreet(street,lightArea.xy,R,sky,footprint);
              skyline=mix(skyline,local*mix(.97,1.19,office),focus);
            }
          #endif
          skyline*=mix(.58,.97,office);
          skyline+=wash*rise*vec3(.111,.107,.098);
          float grille=1.-smoothstep(.022,.106,footprint);
          float slats=(.5+.5*cos(p.y*139.))*grille*step(.72,fract(key*19.));
          interior*=1.-.27*slats-.22*edgeGlint;
          interior+=vec3(.061,.082,.119)*edgeGlint*angle;
          if(!customGlass)interior/=1.+.45*max(interior.r,max(interior.g,interior.b));
        #endif
        interior+=skyline*fresnel+sampleBay.rgb*.026;
        #ifdef COUNTY_INTERIORS
          // At a distance the sill, window frames and mullions no longer
          // mask the light. Keep their average attenuation in the result.
          if(!customGlass)interior*=1.-.144*farWall-.058*smoothstep(.215,.53,footprint);
          float inset=min(min(p.x,p.y),min(1.-p.x,1.-p.y));
          interior*=1.-.30*visibility*(1.-smoothstep(.005,.057,inset));
        #else
        interior=mix(vec3(.037,.038,.041),interior,visibility)*mix(.7,1.,smoothstep(.005,.057,min(min(p.x,p.y),min(1.-p.x,1.-p.y))));
        #endif
      }
      // Coverage is a data channel. Never apply it to the wall's opacity.
      diffuseColor=vec4(mix(wall,interior,glass),1.);
    }else `
}

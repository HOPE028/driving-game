import {microfacet} from './surface-light.js'

// Materials are evaluated in metres. The large street texture carries the
// drains and repairs. A second, much denser scale supplies individual chips
// of aggregate and the change in specular response across a grain of tar.
const road=`
  float vehicle=carLight(streetPoint);
  sunlight*=vehicle;
  vec2 grainUV=streetPoint.xz*.345;
  vec3 stone=texture2D(asphaltMap,grainUV).rgb;
  vec2 chips=texture2D(aggregateMap,grainUV).rg*2.-1.;
  float pavement=clamp(dot(stone,vec3(3.4,3.6,2.3)),.38,2.25);
  float closeUp=1.-smoothstep(16.,88.,distanceFromEye);
  vec3 facet=normalize(streetNormal+vec3(chips.x,0.,chips.y)*.7);
  float polish=pow(max(0.,1.-abs(dot(facet,toEye))),4.);
  float bounce=dot(facet-streetNormal,sunAxis);
  float tarPatch=texture2D(stuccoMap,streetPoint.xz*.051).r;
  float variation=.91+tarPatch*.35;
  float streetS=streetUV.y*(3337./222.);
  #ifdef MONACO_GALLERY
    float tunnel=smoothstep(1509.,1515.,streetS)*(1.-smoothstep(1782.,1790.,streetS));
  #else
    float tunnel=0.;
  #endif
  outgoingLight*=variation*mix(1.,pavement,closeUp*mix(.21,.53,dryCity));
  outgoingLight*=1.+.77*bounce*sunlight*dryCity;
  outgoingLight+=vec3(.02,.026,.031)*polish*(.51+.49*sunlight)*dryCity;
  vec3 outdoors=outgoingLight*irradiance(sunlight);
  // Warm ceiling strips reflect in two broad streaks in the gallery.
  if(tunnel>0.){
    float lamps=.67+.33*cos(streetS*1.28542);
    float lane=abs(streetUV.x-.5);
    float stripes=exp(-115.*pow(abs(lane-.218),2.));
    float bay=smoothstep(1610.,1617.,streetS)*(1.-smoothstep(1751.,1758.,streetS));
    float windows=smoothstep(-.2,.61,-cos(1.28542*(streetS-.5+streetUV.x*2.3)));
    float spill=bay*(.18+.82*windows)*pow(max(0.,1.-streetUV.x),2.);
    float sheen=stripes*lamps*(.29+.71*polish)*(.51+.66*pavement);
    vec3 glow=vec3(1.,.65,.35)*(.009*lamps+.049*sheen)+vec3(.089,.14,.2)*spill;
    glow*=.52+.48*vehicle;
    outgoingLight=mix(outdoors,outgoingLight*vec3(.88,.78,.74)+glow,tunnel);
  }else outgoingLight=outdoors;
`

const marking=`
  sunlight*=carLight(streetPoint);
  vec2 p=streetPoint.xz*.47;
  float wear=texture2D(asphaltMap,p).r;
  float cracks=texture2D(concreteMap,streetPoint.xz*.63).r;
  float chip=smoothstep(.022,.075,wear+.065*cracks);
  outgoingLight*=mix(.32,1.,chip)*(.74+wear*1.23+.35*cracks);
  outgoingLight*=irradiance(sunlight);
  outgoingLight+=.044*pow(1.-abs(dot(toEye,streetNormal)),3.);
`

// Choose a stable vertical projection for façades at any heading. The
// longitudinal coordinate is continuous around each straight run of wall.
const masonry=`
  vec3 n=abs(streetNormal);
  vec2 p=n.y>.73?streetPoint.xz:vec2(n.z>n.x?streetPoint.x:streetPoint.z,streetPoint.y);
  vec3 plaster=texture2D(stuccoMap,p*.29).rgb;
  float grime=texture2D(concreteMap,p*.093).r;
  float pores=clamp(dot(plaster,vec3(1.12,2.46,1.15)),.48,1.54);
  float damp=smoothstep(.05,.42,grime);
  float roughness=mix(.67+.34*pores, .58+.34*pores+.21*damp, 1.-n.y);
  outgoingLight*=roughness;
  outgoingLight*=irradiance(sunlight);
  if(streetUV.y<-.5){
    // Interior fittings receive the shop lighting even when the street
    // is in shade. The undersides of the brass pendants emit warm light.
    float glow=.61+.24*cos(p.x*3.+streetPoint.y*.78);
    outgoingLight+=vColor.rgb*glow*vec3(1.,.63,.32);
    if(streetUV.y<-3.)outgoingLight=vec3(3.4,1.89,.84);
  }
`

const rampart=`
  vec2 p=vec2(streetUV.x,streetPoint.y);
  vec2 course=p*vec2(.95,1.96);
  course.x+=.5*mod(floor(course.y),2.);
  vec2 cell=floor(course);
  vec2 within=fract(course);
  vec2 edge=.5-abs(within-.5);
  vec2 seam=smoothstep(vec2(.0),vec2(.017,.032)+fwidth(p),edge);
  float mortar=seam.x*seam.y;
  float stain=texture2D(concreteMap,cell*.051).g;
  float stone=texture2D(concreteMap,p*.14).r;
  float grit=texture2D(stuccoMap,p*vec2(.71,.24)).g;
  float lime=smoothstep(.08,.43,texture2D(stuccoMap,p*vec2(.14,.017)).r);
  float wet=1.-smoothstep(0.,3.,streetPoint.y);
  vec3 block=vec3(.63,.63,.57)*(.46+stain*.84+stone*.63+.66*grit);
  block+=.14*lime;
  float ridge=(within.y-.5)*exp(-edge.y*24.);
  outgoingLight*=mix(vec3(.143,.124,.098),block+ridge*.28,mortar);
  outgoingLight*=irradiance(sunlight)*mix(.94,.57,wet);
`

const metal=`
  float grime=texture2D(stuccoMap,vec2(streetUV.x*.78,streetPoint.y*1.32)).r;
  vec3 reflection=reflect(-toEye,streetNormal);
  float upper=smoothstep(-.32,.16,reflection.y);
  float scrape=texture2D(concreteMap,vec2(streetUV.x*.12,streetPoint.y*5.)).r;
  float dirt=clamp(grime*1.64+.37*scrape,0.,1.);
  float roughness=mix(.31,.75,dirt)*mix(.82,1.,dryCity);
  float f0=mix(.57,.055,dirt);
  float reflectionWeight=filmFresnel(abs(dot(streetNormal,toEye)),f0);
  vec3 tint=mix(vec3(.062,.057,.052),vec3(.42,.53,.67),upper);
  vec3 base=outgoingLight*(.61+grime*.64+.29*scrape);
  outgoingLight=mix(base,tint,reflectionWeight*(1.-.43*roughness))*irradiance(sunlight);
  float specular=directGloss(streetNormal,toEye,sunAxis,roughness,f0);
  outgoingLight+=vec3(1.,.92,.79)*min(2.2,specular)*sunlight*dryCity;
`

const gallery=`
  float s=streetUV.x,h=streetUV.y;
  bool fluorescent=vColor.r>.87 && h>5.5;
  float seam=abs(fract((s-1510.)/3.)-.5);
  float joint=smoothstep(.0,.006+fwidth(seam)*.6,seam);
  vec2 wall=vec2(s, h)+(h>5.9?vec2(0.,streetPoint.x*.61+streetPoint.z*.79):vec2(0.));
  vec3 concrete=texture2D(concreteMap,wall*vec2(.22,.235)).rgb;
  float salt=texture2D(stuccoMap,wall*vec2(.5,.13)).r;
  float stone=clamp(dot(concrete,vec3(.87,2.25,.57)),.38,1.63);
  float band=.63+.37*cos(s*1.28542);
  float day=smoothstep(1607.,1618.,s)*(1.-smoothstep(1749.,1763.,s));
  float occlusion=smoothstep(.94,1.47,h)*(1.-.43*smoothstep(4.51,5.25,h));
  vec3 wash=vec3(1.,.71,.46)*(.31+.47*occlusion+band*.26);
  wash+=vec3(.14,.245,.38)*day*(.73-.18*band);
  float tile=abs(fract((h+.085)*2.34)-.5);
  float groove=smoothstep(.0,.023+fwidth(tile),tile);
  float lower=smoothstep(1.12,1.36,h)*(1.-smoothstep(4.03,4.4,h));
  wash*=1.-.36*(1.-groove)*lower;
  float dirt=smoothstep(.0,.23,salt)*smoothstep(1.36,4.46,h);
  wash*=.91+.24*dirt;
  outgoingLight*=wash*mix(.6,1.,joint)*(.63+.37*stone)*(.77+salt*.96);
  if(h>5.9)outgoingLight+=vec3(.064,.051,.037)*band;
  if(fluorescent)outgoingLight=vColor.rgb*vec3(3.2,2.69,1.97);
  if(h>7.)outgoingLight=vColor.rgb*1.78;
`

const enamel=`
  float wear=texture2D(stuccoMap,streetPoint.xy*.87+vec2(.45,.28)*streetPoint.z).r;
  float rim=pow(1.-abs(dot(toEye,streetNormal)),4.);
  outgoingLight*=irradiance(sunlight)*(.924+wear*.32);
  outgoingLight+=vec3(.031,.04,.057)*rim;
`

const marine=`
  vec3 refl=reflect(-toEye,streetNormal);
  float rim=pow(1.-abs(dot(streetNormal,toEye)),4.);
  // Parallax-correct the reflected seafront where the piers approach it.
  vec2 shore=mix(vec2(46.,-220.),vec2(720.,264.),step(vec2(0.),refl.xz));
  vec2 travel=abs(shore-streetPoint.xz)/max(abs(refl.xz),vec2(.0001));
  vec3 hit=streetPoint+refl*min(travel.x,travel.y);
  vec3 direction=mix(hit-vec3(185.,4.,-39.),refl*170.,smoothstep(255.,460.,streetPoint.x));
  vec3 horizon=textureLod(bayProbe,direction,clamp(distanceFromEye*.019,.41,3.5)).rgb;
  vec3 sea=mix(vec3(.026,.074,.109),vec3(.012,.149,.175),dryCity);
  vec3 panorama=mix(sea,horizon,smoothstep(-.16,.026,refl.y));
  float sparkle=pow(max(0.,dot(refl,sunAxis)),126.);
  float pattern=texture2D(stuccoMap,streetPoint.xy*.6+streetPoint.z*.37).g;
  // Only the timber surfaces carry boat-local coordinates.
  bool teak=streetUV.y>32.;
  if(teak){
    vec2 wood=streetUV*vec2(7.64,.41);
    float plank=floor(wood.x);
    vec2 seam=fract(wood+vec2(0.,plank*.37));
    float caulk=1.-smoothstep(.018,.047,min(min(seam.x,1.-seam.x),min(seam.y,1.-seam.y)*9.));
    float grain=texture2D(concreteMap,wood*vec2(.36,.14)).r;
    outgoingLight*=mix(.82+grain, .26, caulk*(1.-smoothstep(.08,.42,fwidth(wood.x))));
  }
  bool glazing=streetUV.y<-.5;
  vec3 paint=outgoingLight*(.91+pattern*.36);
  paint*=mix(.7,1.14,max(0.,dot(streetNormal,sunAxis)));
  float facing=dot(streetNormal,sunAxis);
  paint*=mix(irradiance(sunlight*smoothstep(-.11,.22,facing)),vec3(1.),.19);
  paint*=mix(.77,1.,smoothstep(-.93,.36,streetNormal.y));
  paint+=panorama*(.063+.28*rim)*(.46+.54*dryCity);
  outgoingLight=paint;
  if(glazing){
    // Pulled curtains, the edge seals and the reflected harbour move on
    // separate planes. Each cabin has its own shade and curtain position.
    float h=streetUV.y+3.;
    float u=streetUV.x;
    vec3 side=normalize(vec3(streetNormal.z,0.,-streetNormal.x));
    float depth=1./max(.38,abs(dot(toEye,streetNormal)));
    vec2 inside=vec2(u,h)-vec2(.17*dot(side,toEye),.29*toEye.y)*depth;
    float seed=fract(floor(inside.x)*.438+floor(streetPoint.x*.004)*.127);
    float curtain=step(fract(inside.x),.045+.23*seed*seed);
    float silk=.85+.15*cos(119.*inside.x);
    float trim=smoothstep(.02,.061,min(h,1.-h));
    vec3 cabin=vec3(.012,.028,.047)+vec3(.029,.04,.045)*seed;
    if(inside.y>.83)cabin+=vec3(.046,.048,.037);
    if(inside.y<.36)cabin*=.34;
    if(inside.y>.8&&abs(fract(inside.x)-.51)<.06)cabin+=vec3(.27,.177,.081);
    cabin=mix(cabin,vec3(.162,.148,.137)*silk,.64*curtain);
    vec3 silver=panorama*vec3(.75,.953,1.22);
    outgoingLight=mix(cabin,silver,.23+.65*rim)*(.28+.72*trim);
  }
  outgoingLight+=sparkle*sunlight*vec3(1.51,1.26,.98)*dryCity;
  if(streetPoint.y<1.68&&distanceFromEye<116.){
    // Refracted bands climb the shaded hull just above the waterline.
    vec2 p=vec2(streetPoint.x*.91+streetPoint.z*.53,streetPoint.y*2.36);
    vec2 tide=p+vec2(.24,-.14)*marineTime;
    vec2 noise=textureLod(stuccoMap,tide*.181,2.5).rg;
    vec2 wave=p*3.65+noise*3.1+sin(tide.yx*2.57)+.7*cos(tide*.92+marineTime);
    vec2 ridge=abs(sin(wave+sin(wave.yx+marineTime*.72)*1.23));
    float focus=1.-smoothstep(.02,.33,min(ridge.x,ridge.y));
    float pool=focus*(1.-smoothstep(-1.61,.89,streetPoint.y))*(.35+.65*ridge.y);
    outgoingLight+=vec3(.027,.063,.074)*pool*dryCity*(1.-smoothstep(61.,116.,distanceFromEye));
  }
  outgoingLight*=mix(.51,1.,smoothstep(-1.86,-.52,streetPoint.y));
`

// Tinted plate glass. Use the same captured skyline as the yacht cabins.
// At grazing angles the reflection progressively hides the occupied room.
const club=`
  vec3 ray=reflect(-toEye,streetNormal);
  float cosine=clamp(abs(dot(streetNormal,toEye)),0.,1.);
  float fresnel=filmFresnel(cosine,.043);
  vec3 reflection=textureLod(bayProbe,ray,.8).rgb;
  float sky=smoothstep(.06,.38,ray.y);
  vec3 tint=mix(vec3(.093,.183,.25),vec3(.26,.47,.65),sky);
  bool shop=streetUV.y>1.5;
  float h=streetUV.y-(shop?2.:0.);
  float border=min(min(streetUV.x,1.-streetUV.x),min(h,1.-h));
  float reveal=smoothstep(.0,.047,border);
  outgoingLight=mix(tint,reflection*vec3(.52,.77,.91),.48+.45*fresnel)*(.58+.42*reveal);
  outgoingLight+=vec3(1.,.91,.78)*sunlight*dryCity*min(2.8,directGloss(streetNormal,toEye,sunAxis,.18,.043));
  diffuseColor.a=(shop?.24:opacity)+.41*fresnel+.13*(1.-reveal);
`

const finishes={road,rampart,paint:marking,city:masonry,props:masonry,relief:masonry,metal,club,
  gallery,signs:enamel,fabric:enamel,pier:marine,quay:marine,
  fence:`
    float glitter=.5+.5*sin(streetPoint.y*97.+streetPoint.z*8.);
    outgoingLight=outgoingLight*irradiance(sunlight)+glitter*vec3(.07,.088,.105)*sunlight;
  `}

export function surfaceFinish(shader,key,sunShader,finish=finishes[key]){
  const varying='varying vec3 streetRelative; varying vec2 streetUV;\n'
  shader.vertexShader=varying+shader.vertexShader.replace('#include <project_vertex>',`
    #include <project_vertex>
    streetRelative=transformed-cameraPosition;
    #ifdef WALL_HEIGHT
      streetUV=uv.xx;
    #else
      streetUV=uv;
    #endif
  `)
  const brdf=['club','metal','glass','ice'].includes(key)?microfacet:''
  shader.fragmentShader=varying+brdf+sunShader+`
    uniform sampler2D concreteMap,stuccoMap,asphaltMap,aggregateMap,skyMap,fieldMap,woodMap,cliffsMap;
    uniform samplerCube bayProbe;
    uniform float marineTime;
  `+shader.fragmentShader.replace('#include <opaque_fragment>',`
    {
      vec3 streetPoint=streetRelative+cameraPosition;
      vec3 toEye=normalize(-streetRelative);
      float distanceFromEye=length(streetRelative);
      vec3 streetNormal=normalize(cross(dFdx(streetRelative),dFdy(streetRelative)));
      float sunlight=daylight(streetPoint+streetNormal*.027);
      ${finish}
    }
    #include <opaque_fragment>
  `)
}

// The UVs on an earthwork follow the road. Fine detail instead follows
// world metres so it stays the same size across a taper or switchback.
const projection=`
  vec3 slope=abs(streetNormal);
  vec2 uvM=slope.y>.66?streetPoint.xz:vec2(slope.z>slope.x?streetPoint.x:streetPoint.z,streetPoint.y);
  float closeUp=1.-smoothstep(36.,150.,distanceFromEye);
`
const sand=projection+`
  vec3 clay=texture2D(fieldMap,uvM*.34).rgb;
  float stones=texture2D(cliffsMap,uvM*.064).r;
  vec2 ripple=texture2D(aggregateMap,uvM*.34).rg*2.-1.;
  vec3 bed=normalize(streetNormal+vec3(ripple.x,0.,ripple.y)*.95);
  float ridge=dot(bed-streetNormal,sunAxis);
  float chalk=texture2D(stuccoMap,uvM*.029).g;
  float grains=clamp(dot(clay,vec3(1.65,3.4,2.6)),.63,1.46);
  float wear=.72+.54*chalk+.62*stones;
  outgoingLight*=mix(1.,grains,closeUp)*mix(1.,wear,.63);
  outgoingLight*=irradiance(sunlight*carLight(streetPoint));
  outgoingLight*=1.+.91*ridge*dryCity*sunlight;
  outgoingLight+=vec3(.051,.036,.018)*pow(1.-abs(dot(toEye,bed)),4.);
`
const frost=projection+`
  vec2 packed=uvM*.28;
  vec2 flake=texture2D(aggregateMap,packed).rg*2.-1.;
  vec3 crystal=normalize(streetNormal+vec3(flake.x,0.,flake.y)*.96);
  float ridge=dot(crystal-streetNormal,sunAxis);
  float lens=pow(max(0.,dot(normalize(toEye+sunAxis),crystal)),108.);
  float drift=texture2D(fieldMap,packed).g;
  float powder=texture2D(fieldMap,uvM*.045+flake*.019).b;
  float dust=texture2D(stuccoMap,uvM*1.6).r;
  float sheen=pow(max(0.,1.-abs(dot(crystal,toEye))),4.);
  float visible=sunlight*carLight(streetPoint);
  vec3 light=mix(irradiance(visible),vec3(.72,.83,.97),.18);
  float height=clamp(.29+drift*.91+powder*.48,.52,1.24);
  outgoingLight*=light*mix(1.,height,.82)*(.956+.63*ridge*dryCity*visible);
  outgoingLight+=vec3(.087,.108,.134)*sheen;
  outgoingLight+=vec3(1.,.84,.68)*visible*dryCity*(.4*lens+closeUp*.83*smoothstep(.52,.66,dust));
`

const stone=projection+`
  // Blend all three axes instead of stretching a scan across a cliff.
  vec3 w=pow(slope,vec3(4.));
  w/=max(.0001,w.x+w.y+w.z);
  vec3 p=streetPoint*.116;
  vec3 grain=texture2D(cliffsMap,p.zy).rgb*w.x+
    texture2D(cliffsMap,p.xz).rgb*w.y+texture2D(cliffsMap,p.xy).rgb*w.z;
  float strata=texture2D(concreteMap,vec2((streetPoint.x+streetPoint.z)*.014,streetPoint.y*.071)).r;
  float relief=clamp(dot(grain,vec3(1.7,2.9,1.34)),.42,1.87);
  float dirt=texture2D(stuccoMap,uvM*.83).r;
  float facing=.63+.48*max(0.,dot(streetNormal,sunAxis));
  outgoingLight*=mix(1.,relief,.62)*(.72+strata*.75+closeUp*.43*dirt)*facing;
  outgoingLight*=mix(irradiance(sunlight),vec3(.94),.25);
`
const forest=stone+`
  // Remote shoulders have large swathes of darker foliage intercut by
  // sheltered hollows. A second octave follows the corrugations in relief.
  vec2 root=streetPoint.xz+streetPoint.y*vec2(.21,.71);
  float glade=texture2D(fieldMap,root*.0043).g;
  float crown=texture2D(stuccoMap,root*.031).g;
  float thicket=smoothstep(.1,.53,.53*crown+glade*.83+strata*.23);
  vec3 layer=mix(vec3(.48,.63,.64),vec3(1.5,1.43,.9),thicket);
  outgoingLight*=layer*clamp(.48+3.8*grain.g+1.4*crown,.52,1.45);
`
const alpine=forest+`
  // Snow persists above the tree line, deepest in the sheltered gullies.
  float level=streetPoint.y+strata*74.+grain.g*117.+37.*slope.y;
  float snow=smoothstep(257.,284.,level);
  vec3 powder=vec3(.82,.91,.99)*(.79+.31*relief)*facing;
  outgoingLight=mix(outgoingLight,powder,snow);
`
const desertRock=stone+`
  // Ripples in the bedding, deep runnels down the face and lighter
  // mineral seams. Fade the finest bands before they alias at speed.
  vec2 shear=streetPoint.xz*.012+vec2(.001,-.003)*streetPoint.y;
  vec4 fault=texture2D(reliefField,shear);
  vec2 strataUV=vec2(dot(p.xz,vec2(.79,-.48)),p.y*.091);
  float channel=texture2D(cliffsMap,strataUV+.17*fault.aa).r;
  float z=streetPoint.y+.022*streetPoint.z+strata*1.56+relief*.49+channel*1.86;
  float folded=z+4.6*fault.a+1.3*sin(.05*streetPoint.x+.071*streetPoint.z);
  float root=sin(folded*.27)+sin(z*.93)*.32+sin(folded*1.93)*.24;
  float seam=smoothstep(-.53,.52,root);
  float veins=sin(folded*1.37)+.47*cos(z*2.3)+.32*channel;
  float sandVein=smoothstep(1.17,1.57,veins)*(1.-smoothstep(.43,1.54,fwidth(folded)));
  float varnish=smoothstep(.27,.83,fault.b+.24*channel);
  outgoingLight*=mix(vec3(.72,.64,.57),vec3(1.24,1.13,.99),seam)*clamp(.76+1.32*channel,.79,1.27);
  outgoingLight*=mix(vec3(1.),vec3(.53,.49,.46),varnish);
  outgoingLight+=vec3(.062,.041,.025)*sandVein*(1.-varnish);
`
const masonry=projection+`
  vec2 course=uvM*vec2(1.52,2.98);
  vec2 delta=max(vec2(.003),fwidth(course));
  course.x+=.5*mod(floor(course.y),2.);
  vec2 gap=abs(fract(course)-.5);
  vec2 edge=smoothstep(vec2(.46)-delta*.4,vec2(.49)+delta,gap);
  float mortar=max(edge.x,edge.y)*(1.-smoothstep(.25,1.,delta.y));
  float brick=texture2D(concreteMap,floor(course)*.043).r;
  float moss=texture2D(fieldMap,uvM*.134).g;
  float soot=texture2D(cliffsMap,uvM*.67).r;
  outgoingLight*=mix(.61+brick*.98+moss*.43+soot*.9,.28,mortar);
  outgoingLight*=irradiance(sunlight);
`
const timber=projection+`
  vec2 plank=vec2(uvM.x*3.12,uvM.y*.42);
  vec3 grain=texture2D(woodMap,plank*vec2(.21,.88)).rgb;
  float band=abs(fract(plank.x)-.5);
  float joint=1.-.55*smoothstep(.44,.494+fwidth(plank.x),band);
  float varnish=pow(1.-abs(dot(toEye,streetNormal)),3.);
  outgoingLight*=joint*clamp(.47+grain*vec3(3.56,4.14,5.94),.42,1.5);
  outgoingLight*=irradiance(sunlight);
  outgoingLight+=vec3(.087,.064,.038)*varnish;
`
const glass=floor=>`
  vec3 ray=reflect(-toEye,streetNormal);
  vec2 uv=vec2(.6+(atan(ray.x,-ray.z)-atan(sunAxis.x,-sunAxis.z))*.15915494,
    max(${floor},asin(abs(ray.y))*.635));
  vec3 sky=textureLod(skyMap,uv,1.).rgb;
  vec3 window=texture2D(stuccoMap,streetPoint.xy*.25+streetPoint.z*.36).rgb;
  float silver=filmFresnel(abs(dot(toEye,streetNormal)),.043);
  float lintel=smoothstep(-.09,.21,ray.y+window.x*.06);
  vec3 reflected=mix(vec3(.045,.063,.069),sky*vec3(.62,.86,.98),lintel);
  float glint=min(2.7,directGloss(streetNormal,toEye,sunAxis,.21+.12*window.g,.043));
  vec2 rim=abs(streetUV-.5);
  float shadow=smoothstep(.39,.5,max(rim.x,rim.y));
  outgoingLight=mix(outgoingLight*(.65+window*.5),reflected,.21+silver*.59);
  outgoingLight*=.87-.24*shadow;
  outgoingLight+=vec3(1.5,1.25,.92)*glint*sunlight*dryCity;
`
const grit=projection+`
  float relief=texture2D(cliffsMap,uvM*.51).r;
  float dust=texture2D(stuccoMap,uvM*.1).r;
  outgoingLight*=mix(.86+relief*1.41,1.,.2)*(.79+dust*.63)*irradiance(sunlight*carLight(streetPoint));
`
const grass=projection+`
  vec3 turf=texture2D(fieldMap,uvM*.063).rgb;
  vec3 blade=texture2D(fieldMap,uvM*.365).rgb;
  float plant=clamp(dot(turf,vec3(1.35,3.32,.64)),.45,1.74);
  float relief=clamp(dot(blade,vec3(1.15,3.74,.56)),.56,1.48);
  outgoingLight*=mix(1.,plant,.52)*mix(1.,relief,closeUp*.69);
  outgoingLight*=irradiance(sunlight*carLight(streetPoint));
`
const desert=projection+`
  vec3 bed=texture2D(fieldMap,uvM*.31).rgb;
  float dune=texture2D(fieldMap,uvM*.011).g;
  float tracks=texture2D(cliffsMap,uvM*.028).g;
  float wind=dot(uvM,vec2(.9,.57))+sin(uvM.y*.74)*.3+tracks*.77;
  float ripple=sin(14.*wind)*(1.-smoothstep(.07,.27,fwidth(wind)));
  vec3 grains=.61+vec3(1.5,1.96,2.43)*bed;
  outgoingLight*=mix(grains,vec3(.46+dune*1.13+tracks*.81),.56);
  outgoingLight*=irradiance(sunlight*carLight(streetPoint))*(.94+.085*ripple);
  outgoingLight*=vec3(1.,.98,.94)*(.71+.47*max(0.,dot(streetNormal,sunAxis)));
`
const paving=projection+`
  float grit=texture2D(concreteMap,uvM*.29).g;
  float dirt=texture2D(stuccoMap,uvM*.93).r;
  outgoingLight*=.65+.77*grit+.53*dirt;
  outgoingLight*=irradiance(sunlight);
  outgoingLight+=vec3(.035,.047,.064)*pow(1.-abs(dot(toEye,streetNormal)),4.);
`
const lights=`
  vec2 grid=abs(fract(streetUV*vec2(18.,6.))-.5);
  float pixel=1.-smoothstep(.29,.52,max(grid.x,grid.y));
  outgoingLight*=2.11+.84*pixel;
`
const ice=glass(.31)+`
  vec2 split=texture2D(aggregateMap,streetPoint.xz*.17).rg;
  float dust=texture2D(fieldMap,streetPoint.xz*.063).g;
  outgoingLight+=vec3(.24,.39,.52)*dust*(.6+split.x*.36);
`

export function finishes(id){
  const snow=id==='kelo',dirt=id==='mesa'
  const result={wall:paving,paddock:paving,glass:glass(id==='bahrain'?.514:id==='drift'||id==='kelo'?.31:.26),lights,masonry,timber,grit,ice,
    rock:dirt?desertRock:stone,terrain:id==='monza'||id==='drift'?alpine:id==='bahrain'?desert:snow||dirt?stone:forest,
    grass:snow?frost:dirt?sand:id==='bahrain'?desert:grass}
  if(snow||dirt){
    result.road=result.grass
    result.paint=paving
  }
  return result
}

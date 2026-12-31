import * as T from 'three'
import {turnWheels} from './city-wheels.js'
import {patrolLight,searchlight} from './gotham-searchlight.js'
import {paintWear,wearNoise} from './paint-wear.js'

// Measured seat rows in the -Z traffic frame. Height, offset from
// vehicle centre, half spacing of the seats and bottom of the glass.
const rows={
  'patrol-sedan':[1.17,.11,.43,.91],
  'road-tractor':[2.12,-.85,.55,1.72],
  'yellow-taxi':[1.21,.02,.43,.97],
  'estate-car':[1.22,.04,.44,1.02],
  'family-sedan':[1.16,.01,.44,.98],
  'family-minivan':[1.43,-.34,.47,1.15],
  'delivery-van':[1.74,-1.09,.5,1.28],
  suv:[1.39,.07,.45,1.12],
  'box-truck':[2.5,-3.03,.58,1.82],
  'fuel-tanker':[2.5,-3.29,.58,1.82],
  'fire-engine':[2.45,-2.94,.58,1.82],
  ambulance:[1.96,-1.38,.53,1.48]
}

// Both parked and moving vehicles reflect the same sky, local light
// field and scene probe. At grazing angles more of the light reflects
// from the coat before reaching the metallic pigment underneath.
export const streetCoat=`
  vec3 streetCoat(vec3 pigment,vec3 sampleLight,vec3 lit,vec3 ray,
      float cosine,float paint,float glass,float metal){
    float rim=1.-clamp(cosine,0.,1.);
    float edge=rim*rim*rim*rim*rim;
    float film=.042+.958*edge;
    vec3 sky=vec3(.071,.128,.248)*smoothstep(-.32,.78,ray.y);
    float strip=pow(max(0.,1.-abs(ray.y-.118)),22.);
    vec3 image=sampleLight+sky+strip*(.062+.27*lit);
    vec3 flake=mix(vec3(.048),pigment,.35)*(.92-.56*edge);
    vec3 weight=vec3(.012+.05*edge);
    weight+=paint*(film+.76*flake*(1.-film));
    weight+=glass*(.118+.81*film)+metal*(.29+.49*edge);
    return image*weight;
  }
`

// One draw per body style. The close view and clustered exterior use
// the same lens colours, roof sign and coating at their handover.
const varyings=`
  varying vec3 cabWorld,cabNormal,cabLocal,cabLight;
  varying vec3 bodyAxis;
  flat varying float panelType,booking,patrolCar;
  flat varying vec3 cabinEye;
  flat varying vec4 panelHit;
`

// Trace through the tinted glass in vehicle space. Seat backs and
// occupants then move relative to the pillars as a car passes, with
// no transparent sorting step or separate draw for every cabin.
const cabin=`
  uniform vec4 seat;
  float silhouette(vec3 p,vec3 d,vec3 radius){
    vec3 a=p/radius,b=d/radius;
    vec3 q=a+b*max(0.,-dot(a,b)/dot(b,b));
    return 1.-smoothstep(.68,1.09,dot(q,q));
  }
  vec3 interior(vec3 pane,vec3 lit,float fade){
    vec3 d=normalize(cabLocal-cabinEye);
    vec3 p=cabLocal-vec3(0.,seat.x,seat.y);
    vec3 head=vec3(-seat.z,0.,-.16);
    float driver=silhouette(p-head,d,vec3(.106,.14,.12));
    float shoulders=silhouette(p-head+vec3(0.,.26,.014),d,vec3(.239,.186,.19));
    float rest=max(silhouette(p-vec3(-seat.z,-.031,.04),d,vec3(.139,.147,.086)),
                   silhouette(p-vec3(seat.z,-.031,.04),d,vec3(.139,.147,.086)));
    float back=silhouette(p-vec3(seat.z,-.36,.08),d,vec3(.24,.28,.121));
    float sill=smoothstep(seat.w,seat.w+.21,cabLocal.y);
    float inside=mix(.13,.44,sill)*(1.-.83*max(back,max(rest,shoulders)));
    vec3 cabinColor=mix(pane*inside,vec3(.011,.009,.009)*(.52+.34*lit),driver);
    return mix(pane*.47,cabinColor,fade);
  }
  // Cracks keep a fixed origin on the struck pane as the car rolls.
  float cracks(){
    bool side=abs(bodyAxis.x)>.71;
    float depth=side?cabLocal.x:cabLocal.z;
    float hit=side?panelHit.x:panelHit.y;
    if(depth*hit<=0.)return 0.;
    vec2 p=vec2(side?cabLocal.z-panelHit.y:cabLocal.x-panelHit.x*.79,cabLocal.y-seat.x+.09);
    float r=length(p);
    float spoke=atan(p.y,p.x+.00001)*2.23;
    float fork=.16*sin(28.*r+spoke)+.055*sin(79.*r);
    float star=abs(fract(spoke+fork)-.5)*r;
    float ring=abs(fract(r*17.+.13*sin(spoke*4.))-.5)*.06;
    float trace=min(star,ring+.004*r);
    return (1.-smoothstep(.0004,.0033,trace))*(1.-smoothstep(.065,.41,r));
  }
`
const vertex=`
  attribute vec4 lightState;
  attribute float finish;
  vec3 lamps(float code){
    bool amber=position.x<0.?lightState.x>.5:lightState.y>.5;
    if(amber&&abs(position.x)>.52&&((code>=3.&&code<=6.)||code==9.))return vec3(4.3,1.12,.037);
    if(code==3.)return vec3(3.1,3.55,4.3)*lightState.w;
    if(code==4.||code==5.||(code==9.&&position.z>0.)){
      vec3 red=mix(vec3(.74,.012,.009),vec3(3.3,.067,.045),lightState.z);
      return red*(code==4.?1.:.37)*max(lightState.z,lightState.w);
    }
    if(code==7.)return vec3(1.24,1.06,.66);
    if(code==11.)return vec3(2.36,.65,.058)*lightState.w;
    return vec3(0.);
  }
`

const trim=`
  float rear=step(0.,cabLocal.z);
  float centreY=mix(cabFit.y,cabFit.x,rear);
  float u=cabLocal.x*(2.*rear-1.);
  float side=-cabLocal.z;
  // Read the van's sign in the same direction on both sliding doors.
  if(cabFit.w>.5&&cabLocal.x<0.&&cabLocal.y>1.44&&side<1.03&&side> -2.27)side=-1.24-side;
  if(cabFit.w<0.&&cabLocal.x<0.&&cabLocal.y<.61&&cabLocal.y>.46){
    if(side<-.28&&side>-.79)side=-1.072-side;
    if(side>-.04&&side<.45)side=.41-side;
  }
  vec2 door=vec2(.5+side/6.,.5+cabLocal.y/5.6);
  vec2 end=vec2(.75-.5*rear+u/6.,cabLocal.y/5.6);
  bool signBoard=panelType==7.;
  bool face=abs(bodyAxis.z)>.6&&(abs(cabLocal.z)>.76*cabFit.z||signBoard);
  vec2 st=face?end:door;
  // Both faces of the roof sign lie behind the centre of the cab.
  if(signBoard)st.x=.25+sign(bodyAxis.z)*cabLocal.x/6.;
  bool registration=face&&abs(u)<.218&&abs(cabLocal.y-centreY)<.081;
  if(registration){
    vec2 cell=vec2(mod(booking,4.),floor(booking/4.));
    vec2 unit=vec2(.5+u/.445,.5-(cabLocal.y-centreY)/.166);
    st=vec2(.5,.5)+(cell+unit)*vec2(128.,-56.)/1024.;
  }
  vec4 badge=texture2D(map,st);
  bool body=panelType==1.||panelType==0.;
  if(face&&body&&(rear>.5||cabLocal.y<1.48)||!face&&body&&abs(bodyAxis.x)>.7&&abs(cabLocal.x)>.67){
    diffuseColor.rgb=mix(diffuseColor.rgb,badge.rgb,badge.a);
  }
  if(signBoard&&face)diffuseColor.rgb=badge.rgb;
  if(patrolCar>.5&&panelType==1.){
    float belt=tailCentre.y>1.?.71:.618;
    vec2 markUv=vec2(.5-sign(cabLocal.x)*cabLocal.z/1.98,.5+(belt-cabLocal.y)/.593);
    if(abs(bodyAxis.x)>.61&&all(greaterThan(markUv,vec2(0.)))&&all(lessThan(markUv,vec2(1.)))){
      vec2 uv=(vec2(8.,6.)+markUv*vec2(632.,146.))/1024.;
      vec3 livery=texture2D(map,vec2(uv.x,1.-uv.y)).rgb;
      diffuseColor.rgb=livery*mix(vec3(.13),vec3(1.),smoothstep(.12,.32,badge.r+1.-badge.a));
    }
    if(face&&rear>.5&&!registration){
      float height=tailCentre.y>1.?1.08:.886;
      vec2 label=vec2(.5+cabLocal.x/1.11,.5+(height-cabLocal.y)/.244);
      if(all(greaterThan(label,vec2(0.)))&&all(lessThan(label,vec2(1.)))){
        vec2 uv=(vec2(675.,39.)+label*vec2(324.,68.))/1024.;
        vec4 decal=texture2D(map,vec2(uv.x,1.-uv.y));
        diffuseColor.rgb=mix(diffuseColor.rgb,decal.rgb,decal.a);
      }
    }
  }
`

const finish=`
  vec3 v=normalize(cameraPosition-cabWorld);
  vec3 n=normalize(cabNormal);
  vec3 ray=reflect(-v,n);
  float paint=panelType==1.||panelType==12.||panelType==14.?1.:0.;
  float glass=panelType==2.?1.:0.;
  float chrome=panelType==8.?1.:0.;
  vec2 uv=(cabWorld.xz+cabArea.xy)*cabArea.zw+vec2(0.,1.);
  vec3 lit=texture2D(cabLamps,uv).rgb;
  #ifdef UPPER_ROAD
    lit=mix(lit,texture2D(cabDeck,uv).rgb,smoothstep(1.,5.,cabWorld.y));
  #endif
  lit+=searchLight(cabWorld);
  float up=clamp(n.y*.5+.5,.0,1.);
  float ao=.29+.71*smoothstep(.03,.82,cabLocal.y);
  #ifdef STREET_CAPTURE
    vec3 sheen=textureLod(cabStreet,ray,2.7-1.7*paint-2.27*glass-1.55*chrome).rgb*2.05;
  #else
    vec2 reflection=uv+ray.xz*min(20.,7./max(.15,ray.y))*cabArea.zw;
    vec3 lamp=texture2D(cabLamps,reflection).rgb;
    vec3 sheen=lamp*lamp*.79;
  #endif
  vec3 coat=streetCoat(diffuseColor.rgb,sheen,lit,ray,abs(dot(v,n)),paint,glass,chrome);
  vec3 bath=lit*(.28+.69*up);
  vec3 pigment=outgoingLight*.72+diffuseColor.rgb*bath*.59;
  if(glass>.5){
    float distanceToEye=length(cabinEye-cabLocal);
    float detail=1.-smoothstep(25.,52.,distanceToEye);
    if(detail>0.)pigment=interior(pigment,lit,detail);
    else pigment*=.47;
    if(detail>0.&&dot(panelHit.zw,panelHit.zw)>.58)coat+=vec3(.32,.36,.41)*cracks()*detail;
  }
  outgoingLight=ao*(pigment+coat*(cabWet?1.21:1.));
  vec3 emission=signBoard&&face?cabLight*badge.rgb:cabLight;
  if(panelType==5.||panelType==9.){
    // A brighter LED row behind a ribbed red lens. Filter the ribs as
    // soon as their pitch drops below a pixel to prevent shimmer.
    float lines=cabLocal.y*126.;
    float ribs=cos(lines)*(1.-smoothstep(.8,2.6,fwidth(lines)));
    vec2 lens=abs(cabLocal.xy)-tailCentre;
    float band=1.-smoothstep(.009,.048,abs(lens.y));
    float hot=exp(-145.*dot(lens,lens));
    float edge=panelType==9.?smoothstep(.84,.89,abs(cabLocal.x)):1.;
    emission*=(.42+.15*ribs+1.41*band+1.59*hot)*edge;
    outgoingLight*=.67+.16*ribs;
  }
  outgoingLight+=emission*(1.-smoothstep(.22,.61,scuff));
  if(registration)outgoingLight+=badge.rgb*.44;
  if(paint>.5){
    float abrasion=scuff;
    vec3 bodyPoint=cabLocal;
    ${paintWear}
  }
`

// Truck lettering and retroreflective stripes are authored on their
// actual panels. The chassis shares the street paint and lamp shader.
const truckTrim=`
  bool registration=panelType==10.;
  bool face=registration,signBoard=false;
  vec4 badge=texture2D(map,vMapUv);
  if(registration)diffuseColor.rgb=badge.rgb;
  if(panelType==2.&&vMapUv.y>0.)diffuseColor.rgb=badge.rgb*.75;
`

// Textured emergency vehicles retain their original UVs. Windows, metal
// and working lamps still get the same treatments as the local fleet.
const sourceTrim=`
  bool registration=false,face=false,signBoard=false;
  vec4 badge=texture2D(map,vMapUv);
  if(panelType==12.||panelType==13.)diffuseColor.rgb=badge.rgb;
  if(panelType==14.){
    float neutral=min(badge.r,min(badge.g,badge.b));
    diffuseColor.rgb=mix(badge.rgb,diffuseColor.rgb*badge.rgb,smoothstep(.21,.48,neutral));
  }
`

export function motorFinish(lighting,layer,trimSheet,spec){
  const mirror=layer==='mirror'
  const surface=mirror?new T.MeshBasicMaterial():new T.MeshStandardMaterial({roughness:.66,metalness:.05})
  surface.vertexColors=true
  surface.side=T.DoubleSide
  const probe=lighting.probe
  const upper=lighting.map.userData.elevated
  if(!mirror)surface.map=trimSheet.map
  if(probe&&!mirror)surface.defines.STREET_CAPTURE=1
  if(upper&&!mirror)surface.defines.UPPER_ROAD=1
  surface.customProgramCacheKey=()=>mirror?'gotham-fleet-wet':trimSheet.imported?'gotham-livery':trimSheet.truck?'gotham-trucks':'gotham-fleet'
  surface.onBeforeCompile=shader=>{
    turnWheels(shader)
    shader.vertexShader=varyings+vertex+shader.vertexShader.replace('#include <color_vertex>',`
      #include <color_vertex>
      patrolCar=instanceColor.r<0.?1.:0.;
      vColor.rgb=finish==1.||finish==14.?abs(instanceColor.rgb):finish==2.?vec3(.025,.042,.071):color.rgb;
      cabLight=lamps(finish);
      panelType=finish;
      cabLocal=position;
      bodyAxis=normal;
      cabinEye=(cameraPosition-instanceMatrix[3].xyz)*mat3(instanceMatrix);
      panelHit=dentA;
      booking=floor(fract(dot(instanceColor.rgb,vec3(91.31,37.41,15.95)))*16.);
    `).replace('#include <project_vertex>',`
      #include <project_vertex>
      cabWorld=(instanceMatrix*vec4(transformed,1.)).xyz;
      cabNormal=mat3(instanceMatrix)*${mirror?'normal':'objectNormal'};
    `)
    if(mirror){
      shader.fragmentShader=varyings+shader.fragmentShader.replace('#include <opaque_fragment>',`
        outgoingLight*=vec3(.115,.17,.25)*(.71+.29*cabNormal.y);
        outgoingLight+=cabLight;
        #include <opaque_fragment>
      `)
      return
    }
    Object.assign(shader.uniforms,searchlight(lighting.map),{seat:{value:spec.seat??rows[spec.id]},cabFit:{value:trimSheet.fit},tailCentre:{value:trimSheet.tail},cabStreet:{value:probe},cabDeck:{value:upper},cabWet:lighting.wet,
      cabArea:{value:lighting.area},cabLamps:{value:lighting.map}})
    shader.fragmentShader=varyings+streetCoat+cabin+wearNoise+`
      uniform samplerCube cabStreet;
      uniform sampler2D cabLamps,cabDeck;
      ${patrolLight}
      uniform vec4 cabArea,cabFit;
      uniform vec2 tailCentre;
      uniform bool cabWet;
    `+shader.fragmentShader.replace('#include <map_fragment>','').replace('#include <color_fragment>','#include <color_fragment>\n'+(trimSheet.imported?sourceTrim:trimSheet.truck?truckTrim:trim)).replace('#include <roughnessmap_fragment>',`
      #include <roughnessmap_fragment>
      if(panelType==1.||panelType==12.||panelType==14.)roughnessFactor=cabWet?.21:.32;
      if(panelType==2.||panelType==8.)roughnessFactor=.16;
    `).replace('#include <metalnessmap_fragment>',`
      #include <metalnessmap_fragment>
      if(panelType==1.||panelType==12.||panelType==14.)metalnessFactor=.37;
      if(panelType==8.)metalnessFactor=.81;
    `).replace('#include <opaque_fragment>',finish+'\n#include <opaque_fragment>')
  }
  return surface
}

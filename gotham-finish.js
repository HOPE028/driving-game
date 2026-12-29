import {stoneLight} from './gotham-stone.js'
import {FrontSide} from './vendor/three.core.min.js'
import {Batch} from './scenery.js'

// Keep the cube off the materials that draw into it. This pass is only on
// nearby panes in the main view and uses the existing paint probe.
export function shopGlass(){
  const cube={value:null},strength={value:1}
  const batch=new Batch('Gotham · plate glass',null,{
    transparent:true,depthWrite:false,side:FrontSide,
    onBeforeCompile(shader){
      shader.uniforms.streetGlass=cube
      shader.uniforms.glassGain=strength
      const varying='varying vec3 eyeRay;varying vec2 pane;\n'
      shader.vertexShader=varying+shader.vertexShader.replace('#include <begin_vertex>',`
        #include <begin_vertex>
        eyeRay=position-cameraPosition;pane=uv;
      `)
      shader.fragmentShader=varying+`
        uniform samplerCube streetGlass;
        uniform float glassGain;
      `+shader.fragmentShader.replace('#include <opaque_fragment>',`
        vec3 viewRay=normalize(eyeRay);
        vec3 frameNormal=normalize(cross(dFdx(eyeRay),dFdy(eyeRay)));
        float grazing=1.-abs(dot(viewRay,frameNormal));
        vec3 ray=reflect(viewRay,frameNormal);
        // The parking models pack curved screens as one range per end.
        vec2 uvPane=pane;
        if(pane.x>1.5)uvPane.x=pane.x<5.?pane.x-2.:(pane.x-(pane.x<120.?8.:128.))*.01;
        float edge=max(abs(uvPane.x-.5),abs(uvPane.y-.5));
        float fresnel=pow(grazing,3.);
        float bevel=smoothstep(.477,.495,edge);
        vec3 windowSky=textureLod(streetGlass,ray,.9+bevel*2.).rgb;
        outgoingLight=diffuseColor.rgb*(windowSky*1.24+vec3(.009,.021,.039))+bevel*.048;
        diffuseColor.a=(.21+fresnel*.61+bevel*.11)*glassGain;
        if(pane.x>1.5){
          float clearView=1.-smoothstep(16.,36.,length(eyeRay));
          float rear=step(120.,pane.x);
          float t=uvPane.y*11.;
          float pix=max(.003,fwidth(t));
          float wire=(1.-smoothstep(0.,pix*.84+.008,abs(fract(t)-.5)))*min(1.,.027/pix);
          wire*=rear*(1.-smoothstep(.18,.42,pix))*smoothstep(.01,.064,min(uvPane.x,1.-uvPane.x));
          outgoingLight+=vec3(.007,.013,.018)+vec3(.168,.079,.031)*wire;
          diffuseColor.a=mix(diffuseColor.a,(.42+.42*fresnel+bevel*.11+.22*wire)*glassGain,clearView);
        }
        #include <opaque_fragment>
      `)
    }
  })
  batch.mat.userData.streetGlass=cube
  batch.mat.userData.strength=strength
  return batch
}

// Use the annulus around each footprint instead of a screen-space AO
// buffer. Cost follows visible street detail, independent of resolution.
// Width/depth are encoded as centred UVs measured in penumbra widths.
// The fragment only runs on a thin strip alongside the contact edge.
export function contactShade(){
  return new Batch('Gotham · contact shadows',null,{
    transparent:true,depthWrite:false,polygonOffset:true,polygonOffsetFactor:-1,polygonOffsetUnits:-2,
    onBeforeCompile(shader){
      const varying='varying vec2 taper;\n'
      shader.vertexShader=varying+shader.vertexShader.replace('#include <begin_vertex>',`
        #include <begin_vertex>
        taper=uv;
      `)
      shader.fragmentShader=varying+shader.fragmentShader.replace('#include <opaque_fragment>',`
        float weight=1.-smoothstep(.78,1.,abs(taper.x));
        float contact=1.-clamp(abs(taper.y),0.,1.);
        // Canopy stamps occupy the second UV band. Soften all the
        // way around each root instead of casting a straight edge.
        float alpha=weight*contact*contact;
        if(taper.y>1.5){
          vec2 delta=taper-vec2(0.,3.);
          alpha=1.-smoothstep(.0,1.,dot(delta,delta));
          alpha*=alpha;
        }
        diffuseColor.a=alpha*diffuseColor.r;
        outgoingLight=vec3(.002,.003,.008);
        #include <opaque_fragment>
      `)
    }
  })
}

export function shadeEdge(b,f,u,v,w,spread,y=.087,power=.66){
  if(!b.contact)return
  const a=w*.5
  const p=(x,z)=>f.at(u+x,y,v-z)
  b.contact.quad(p(-a,0),p(a,0),p(a,spread),p(-a,spread),0xffffff,[-1,0,1,1],power)
}

// Diffuse bounce, rough metallic highlights, and fine concrete grain.
// Derive the normal in camera-relative space even at the airport and
// far end of the peninsula, where absolute float derivatives are noisy.
export const reliefLight=`
  vec3 faceNormal=normalize(cross(dFdx(localSurface),dFdy(localSurface)));
  vec3 outward=abs(faceNormal);
  vec2 st=outward.y>.71?street.xz:vec2(outward.z>outward.x?street.x:street.z,street.y);
  float proximity=1.-smoothstep(35.,155.,length(localSurface));
  vec3 grain=texture2D(concreteMap,st*.17).rgb;
  vec3 coat=texture2D(stuccoMap,st*.44).rgb;
  float aggregate=clamp(dot(grain,vec3(.96,2.04,.74)),.28,1.77);
  float patina=clamp(dot(coat,vec3(.39,.84,.17)),.37,1.72);
  float bronze=smoothstep(.06,.44,outgoingLight.r-outgoingLight.b);
  float wallAO=.65+.35*smoothstep(0.,2.05,street.y);
  float key=.39+.61*max(0.,dot(faceNormal,vec3(-.51,.78,.37)));
  float bounce=.9*level+.17*(1.-level);
  vec3 ambience=vec3(.22,.31,.51)*key+vec3(.13,.118,.12);
  vec3 direct=lit*(.37+.61*key)*bounce;
  vec3 viewDirection=normalize(localSurface);
  vec3 gleam=reflect(-viewDirection,faceNormal);
  float skyBand=pow(max(0.,1.-abs(gleam.y-.26)),9.);
  float polish=pow(1.-abs(dot(viewDirection,faceNormal)),3.);
  vec3 shine=(vec3(.21,.34,.48)*skyBand+lit*bounce)*(.023+.067*bronze+.095*polish);
  vec3 textureColor=outgoingLight*mix(.97,.78*aggregate+.22*patina,.59*proximity);
  outgoingLight=wallAO*(textureColor*(ambience+direct)+shine*proximity);
`

// One continuous field across the pier, the roadway and the parapet.
// On a vertical face the same carved channels become rain and salt runs.
export const concreteWear=`
  {
    vec3 n=normalize(cross(dFdx(localSurface),dFdy(localSurface)));
    vec3 v=normalize(localSurface);
    // Use the normal only to choose a projection. Multiplying it by a
    // kilometre-scale position amplifies tiny derivative errors into
    // visible movement along the wall as the camera passes.
    vec2 wall=vec2(abs(n.z)>abs(n.x)?street.x:street.z,street.y);
    bool top=abs(n.y)>.7;
    vec2 uv=top?street.xz:wall;
    vec4 film=texture2D(castField,uv*(top?vec2(.049):vec2(.15,.032)));
    vec4 fleck=texture2D(castField,uv*.61+.028*film.aa);
    float drain=clamp(.86*film.b+.31*fleck.b,0.,1.);
    float rain=castRain?1.:0.;
    float grit=clamp(1.+.38*(film.a-.5)+.51*(fleck.a-.5),.62,1.3);
    float pore=grit*(1.-(.27+.22*rain)*drain);
    float close=1.-smoothstep(28.,175.,length(localSurface));
    float dry=.91+.13*film.a;
    float sheen=pow(clamp(1.-abs(dot(n,v)),0.,1.),4.);
    float facing=.5+.5*dot(n,vec3(-.51,.78,.36));
    vec3 tint=outgoingLight*mix(dry,pore,close)*(1.-rain*(.13+.11*drain));
    vec3 gloss=(vec3(.055,.082,.134)+lit*.26)*(.023+.14*rain+.22*sheen);
    vec3 finish=tint*(.81+.19*facing)+gloss*close*(1.12-.42*drain);
    outgoingLight=mix(outgoingLight,finish,.32+.68*notLamp);
  }
`

export function pavementFinish(map,stone){
  return new Batch('Gotham · sidewalks',map,{
    onBeforeCompile(shader){
      // Keep the UV attribute, but skip the old texture on surveyed
      // paving. The fallback is still shared with the city facades.
      shader.fragmentShader=shader.fragmentShader.replace('#include <map_fragment>',stone?'':`
        vec2 paving=street.xz/6.4;
        if(vMapUv.y>=0.)diffuseColor*=textureGrad(map,(fract(paving)*.994+.003)*.25,dFdx(paving)*.2485,dFdy(paving)*.2485);
      `)
    }
  })
}

const flagstones=`
    vec2 tile=street.xz*1.25;
    vec2 joint=min(fract(tile),1.-fract(tile));
    vec2 size=max(fwidth(tile),vec2(.001));
    float fade=1.-smoothstep(.07,.46,max(size.x,size.y));
    float rim=1.-smoothstep(.001,.006+max(size.x,size.y),min(joint.x,joint.y));
    vec3 grit=texture2D(concreteMap,street.xz*.29).rgb;
    float stone=clamp(dot(grit,vec3(1.04,2.11,.79)),.37,1.63);
    float wear=texture2D(stuccoMap,street.xz*.055).g;
    outgoingLight*=mix(1.,(.61+.39*stone)*(1.-.41*rim),fade);
    vec3 V=normalize(localSurface);
    float grazing=pow(1.-abs(V.y),4.);
    vec3 strip=cityLight(street.xz-V.xz*(7.+1.2*stone));
    outgoingLight+=strip*strip*grazing*(.011+.049*wear)*fade;
`

// Worn edge blocks, hairline joints and alternating wet patches on
// plaza paving. Use continuous world coordinates across parcel borders.
export const pavingLight=ultra=>`
  if(vMapUv.y<0.){
    bool timber=vMapUv.y> -300.;
    vec2 p=vMapUv+vec2(0.,timber?256.:512.);
    vec2 grid=p*(timber?vec2(.28,4.45):vec2(.218,.249));
    if(timber)grid.x+=floor(grid.y)*.395;
    vec2 joint=min(fract(grid),1.-fract(grid));
    vec2 scale=timber?vec2(3.57,.225):vec2(4.59,4.02);
    float footprint=max(fwidth(p.x),fwidth(p.y));
    vec2 d=joint*scale;
    float wear=1.-smoothstep(.018,timber?.24:.85,footprint);
    float bevel=1.-smoothstep(.001,.009+.52*footprint,min(d.x,d.y));
    float variation=fract(dot(floor(grid),vec2(.431,.742)));
    vec2 grainUV=timber?p*vec2(.14,2.6):p*.275;
    vec3 grit=texture2D(concreteMap,grainUV).rgb;
    float grain=clamp(dot(grit,vec3(.9,2.1,.86)),.26,1.81);
    float damp=texture2D(stuccoMap,p*.149).g;
    float fastener=1.-smoothstep(.009,.018+footprint,length(d-vec2(.063,.048)));
    float sheen=pow(1.-abs(normalize(localSurface).y),3.);
    float streak=timber?texture2D(stuccoMap,p*vec2(.053,.735)).g:damp;
    float plate=(.79+.35*variation)*(.47+.53*grain)*(.69+.83*streak)*(1.-.76*bevel-.74*fastener);
    outgoingLight*=mix(1.,plate,wear)*(.84+.42*damp);
    outgoingLight+=sheen*lit*lit*(.025+.042*damp)*grain;
  }else{
    ${ultra?stoneLight:flagstones}
  }
`

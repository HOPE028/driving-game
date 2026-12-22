// Keep the character of each surface in its existing walk batch.
// The quays own the negative V range. Above it the U band encodes
// a strip along a kerb, a shop threshold or local civic coordinates.
// The public sidewalk has one continuous station even at tile changes.
export const kerbSlabs=(a,b)=>[16,a.s,20.1,b.s]
export const thresholdSlabs=(width,kerb)=>[32,0,32+width,kerb]
export const courtSlabs=(u,v,w,d)=>[1024+u-w/2,1024+v-d/2,1024+u+w/2,1024+v+d/2]
export const parkGravel=[8,0,9,1]

export function courtApron(batch,at,width,outer,reach,color,ultra){
  batch.quad(at(-width,.018,0),at(width,.018,0),at(outer,.018,-reach),at(-outer,.018,-reach),color)
  if(!ultra)return
  // A splayed entrance has unequal edges. Use the actual survey points
  // for all four corners so the border meets the rectangle behind it.
  const uv=batch.uv
  uv.splice(uv.length-8,8,1024-width,1024,1024+width,1024,1024+outer,1024-reach,1024-outer,1024-reach)
}

// The existing circuit scans supply fine stone, repairs and worn
// aggregate. Apply the saw cuts in metres and filter both axes separately
// so that edges grow softer in perspective without crawling at speed.
export const stoneLight=`
  vec2 tag=vMapUv;
  bool gravel=tag.x>7.&&tag.x<10.;
  bool kerb=tag.x>15.&&tag.x<21.;
  bool entry=tag.x>31.&&tag.x<256.;
  bool square=tag.x>512.;
  bool yard=tag.x<2.;
  vec2 p=kerb?tag-vec2(16.,0.):entry?tag-vec2(32.,0.):square?tag-1024.:street.xz;
  vec2 footprint=max(vec2(.0004),fwidth(p));
  float d=length(localSurface);
  float detail=1.-smoothstep(28.,112.,d);
  vec2 stoneUV=street.xz;
  vec3 grit=texture2D(concreteMap,stoneUV*.341).rgb;
  float rock=clamp(dot(grit,vec3(.96,2.1,.75)),.31,1.94);
  float rough=texture2D(asphaltMap,stoneUV*.516).g;
  float mottling=texture2D(stuccoMap,stoneUV*.087).g;
  vec2 facet=texture2D(aggregateMap,stoneUV*.41).rg*2.-1.;
  float sand=clamp((rough-.088)*6.25,-.53,.62);
  float weather=clamp((mottling-.32)*2.,-.46,.59);
  vec2 pitch=vec2(4.28,3.49);
  vec3 tint=vec3(.125,.137,.15);
  float border=0.;
  if(kerb){
    // Granite edging and two narrow soldier courses along the road.
    float u=p.x-.254;
    bool narrow=u<.41;
    pitch=narrow?vec2(.204,.318):vec2(1.135,1.53);
    p.x=u-(narrow?0.:.408);
    border=1.-smoothstep(.012,.034+footprint.x,abs(p.x));
    tint=narrow?vec3(.119,.129,.14):vec3(.202,.202,.2);
  }else if(entry){
    pitch=vec2(.773,.389);
    tint=vec3(.197,.19,.178);
    border=1.-smoothstep(.032,.051+footprint.y,abs(p.y-.372));
  }else if(square){
    // A bronze reveal and paired charcoal bands in coursed granite.
    pitch=vec2(1.176,.588);
    vec2 joint=abs(fract(p/7.056+.5)-.5)*7.056;
    float line=min(joint.x,joint.y);
    float aa=joint.x<joint.y?footprint.x:footprint.y;
    border=1.-smoothstep(.116,.142+aa,line);
    tint=vec3(.254,.245,.232);
    tint+=vec3(.167,.117,.047)*(1.-smoothstep(.009,.015+aa,line))*clamp(.042/aa,0.,1.);
  }else if(gravel){
    tint=vec3(.3,.274,.214);
  }
  vec2 q=(p+facet*(yard?.013:.004))/pitch;
  if(entry||square||yard)q.x+=mod(floor(q.y),2.)*.5;
  vec2 cell=floor(q);
  vec2 edges=fract(q);
  vec2 pt=min(edges,1.-edges)*pitch;
  vec2 line=vec2(yard?.006:.0035);
  vec2 fade=1.-smoothstep(vec2(.022),vec2(.34),footprint/pitch);
  vec2 bevel=(1.-smoothstep(line,line+footprint*.64+.004,pt))*fade;
  vec2 lip=(1.-smoothstep(line+.004,line+footprint*.65+.014,pt))*fade;
  float joint=max(bevel.x,bevel.y);
  float cut=max(lip.x,lip.y);
  float id=fract(52.982*fract(dot(cell,vec2(.06711,.005837))));
  float gain=(id-.5)*.22*min(fade.x,fade.y);
  float relief=(.93+.19*cut-.66*joint+gain-.42*border);
  // Oil staining and dark seams in back courts. Up close the colour
  // follows the aggregate instead of a flat grid on the whole island.
  float chips=gravel?.93:yard?.7:.35;
  float surface=gravel?1.:mix(.91,relief,detail);
  float patches=yard?.45:.26;
  surface*=1.+patches*weather+detail*((rock-1.)*.43+sand*chips);
  outgoingLight*=tint*max(.18,surface);
  vec3 V=normalize(localSurface);
  float grazing=pow(1.-abs(V.y),3.);
  vec3 shine=cityLight(street.xz-V.xz*(7.+1.4*rock)+facet*1.4);
  outgoingLight+=shine*shine*grazing*detail*(.027+.018*sand+weather*.029)*(square?1.6:gravel?.22:.91);
`

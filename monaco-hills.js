import {Batch} from './scenery.js'

// Continuous terrain outside the terraces of the city. Low-frequency
// folds set the skyline. Smaller ridges expose the limestone in the folds.
// Heights and overlaps keep the slopes behind the road and the harbour.
const clamp=x=>Math.max(0,Math.min(1,x))
const smooth=x=>{const t=clamp(x);return t*t*(3-2*t)}
const mix=(a,b,f)=>a+(b-a)*f
function hash(x,z){
  let h=Math.imul(x,374761393)+Math.imul(z,668265263)
  h=Math.imul(h^h>>>13,1274126177)
  return ((h^h>>>16)>>>0)/4294967296
}
function noise(x,z,span){
  x/=span;z/=span
  const u=Math.floor(x),v=Math.floor(z),t=smooth(x-u)
  return mix(mix(hash(u,v),hash(u+1,v),t),mix(hash(u,v+1),hash(u+1,v+1),t),smooth(z-v))
}
export function altitude(x,z){
  const west=(-x-52)*.47,north=(-z-675)*.61
  const coast=smooth((516-x)/250)*smooth((1210-z)/450)
  const south=(z-395)*.52*coast
  const east=smooth((1490-x)/540)
  const rise=Math.max(west,north*east,south)
  if(rise<=0)return -9
  const fold=71*Math.sin(x*.006+z*.004)+38*noise(x,z,140)
  const X=x+fold,Z=z+fold*.71
  const ridge=1-Math.abs(2*noise(X,Z,386)-1)
  const ravines=.42*noise(X,Z,142)+.18*noise(x,z,53)+.068*noise(x,z,22)
  const crest=(noise(x,z,17)-.5)*12+(noise(x,z,41)-.5)*18
  const mass=rise*(.45+.52*ridge+ravines)+smooth((rise-100)/145)*crest
  const spur=(rise-212)/385
  return -6+mass*(1-.89*smooth(spur))*(.71+.29*smooth((rise-46)/128))
}

export function hills(b,{city,frame}){
  const batch=b.hills=new Batch('Maritime Alps · folds and limestone escarpments')
  const sample=(i,k)=>{
    const x=i*14+hash(i,k)*6,z=k*14+hash(k,i)*6
    const nx=altitude(x-12,z)-altitude(x+12,z),nz=altitude(x,z-12)-altitude(x,z+12)
    const m=Math.hypot(nx,24,nz)
    const p=[x,altitude(x,z),z]
    // Use the terrain gradient across neighbouring cells for soft ridges.
    p.normal=[nx/m*.5+.5,24/m*.5+.5,nz/m*.5+.5]
    return p
  }
  let previous
  for(let k=-141;k<=89;k++){
    const row=[]
    for(let i=-96;i<=106;i++){
      const j=row.length,a=sample(i,k)
      row.push(a)
      if(!previous||!j)continue
      const c=row[j-1],d=previous[j-1],e=previous[j]
      if(Math.max(a[1],c[1],d[1],e[1])<-3)continue
      batch.quad(a,c,d,e)
      batch.col.splice(-12,12,...a.normal,...c.normal,...d.normal,...e.normal)
    }
    previous=row
  }
  // The last groups of villas sit in sheltered pockets above the city.
  // Sample the middle of each footprint, not the uphill basement.
  for(let z=-1220;z<620;z+=24)for(let x=-658;x<1080;x+=23){
    if(hash(x,z)<.56||noise(x,z,109)<.64)continue
    const h=altitude(x,z)
    if(h<88||h>204||Math.abs(altitude(x-10,z)-altitude(x+10,z))>12||
        Math.abs(altitude(x,z-9)-altitude(x,z+9))>10)continue
    const p=frame(x,z,hash(z,x)*.54)
    p.x-=6*p.nx;p.z-=6*p.nz;p.baseY=h
    city.building(p,1,0,14+hash(x,z)*4,13,2+Math.floor(hash(x+3,z)*3),'distant')
  }
  batch.mat.onBeforeCompile=shader=>{
    shader.uniforms.rock={value:b.textures.cliffs}
    shader.uniforms.brush={value:b.textures.stucco}
    shader.uniforms.hillSun={value:b.sun}
    const vary='varying vec3 slopeWorld;\n'
    shader.vertexShader=vary+shader.vertexShader.replace('#include <project_vertex>',`
      #include <project_vertex>
      slopeWorld=position;
    `)
    shader.fragmentShader=vary+`
      uniform sampler2D rock,brush;
      uniform vec3 hillSun;
    `+shader.fragmentShader.replace('#include <fog_fragment>','').replace('#include <opaque_fragment>',`
      vec3 N=normalize(vColor.rgb*2.-1.);
      // Project limestone onto both cliff axes and use the aerial view
      // on the milder slopes. Crossfade so the strata turn the corner.
      vec3 p=slopeWorld*.0051;
      vec3 weights=pow(abs(N),vec3(3.));
      weights/=dot(weights,vec3(1.));
      vec3 stone=texture2D(rock,p.zy+vec2(p.x*.14,0.)).rgb*weights.x+
                 texture2D(rock,p.xz).rgb*weights.y+
                 texture2D(rock,p.xy+vec2(p.z*.17,0.)).rgb*weights.z;
      float cover=texture2D(brush,p.xz*1.81+p.y*.38).r;
      float detail=texture2D(rock,vec2(p.x-p.z,p.y-.49*p.x)*5.73).g;
      float cliff=1.-smoothstep(.47,.93,N.y+.23*cover-.49*stone.g);
      float forest=smoothstep(.067,.296,.75*cover+.4*detail);
      vec3 c=mix(vec3(.014,.036,.022),vec3(.091,.149,.061),forest);
      vec3 face=stone*vec3(1.64,1.7,1.73)+vec3(.013,.022,.027);
      c=mix(c,face,cliff)*(.56+3.4*detail);
      float light=clamp(dot(N,hillSun),0.,1.);
      c*=mix(vec3(.41,.52,.77),vec3(1.32,1.21,1.12),light);
      float d=distance(cameraPosition,slopeWorld);
      float haze=1.-exp(-d*.00046);
      vec3 air=mix(vec3(.263,.424,.58),vec3(.49,.67,.78),smoothstep(0.,1850.,d));
      outgoingLight=mix(c,air,haze);
      #ifdef FOG_EXP2
        // Rain veils the foothills at least as much as the buildings
        // in front of them. The summits can rise out of the sea mist.
        float storm=smoothstep(.0014,.0021,fogDensity);
        float mist=fogDensity*d*mix(.96,.67,smoothstep(65.,265.,slopeWorld.y));
        vec3 overcast=mix(c*diffuse,fogColor,1.-exp(-mist*mist));
        outgoingLight=mix(outgoingLight,overcast,storm);
      #endif
      #include <opaque_fragment>
    `)
  }
}

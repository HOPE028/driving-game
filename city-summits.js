import {Color,Vector3,DataTexture,LinearFilter,LinearMipmapLinearFilter,RepeatWrapping,SRGBColorSpace} from './vendor/three.core.min.js'
import {randomSequence} from './scenery.js'
import {layerNoise} from './aggregate.js'

// Radius and rise through the scree, broken upper slopes, lip and bowl.
// Keep the sea-level skirt well inside the closest carriageway.
const profile=[
  [1,-.05],[.96,.025],[.86,.075],[.74,.13],[.62,.206],[.515,.293],[.436,.378],
  [.38,.46],[.326,.534],[.28,.61],[.236,.685],[.195,.76],[.158,.835],
  [.123,.91],[.096,.966],[.077,1],[.048,.936],[0,.924]
]
const tau=2*Math.PI,clamp=v=>Math.min(1,Math.max(0,v))
const shadow=new Color(0x95b2db),sunlit=new Color(0xfff5e3)
const sun=new Vector3(-.75,.48,-.55).normalize()

// Wrap a continuous field around the crater. Long, narrow channels cut
// across a coarser fold, revealing broken runs of rock through the snow.
// Precompute gradients in the atlas so even distant peaks need just one
// filtered sample and the rain mirror uses exactly the same slopes.
function mountainside(max){
  const w=max?2048:768,h=max?512:192,n=w*h
  const pixels=new Uint8ClampedArray(n*4),random=randomSequence(28711)
  const spine=new Float32Array(n),water=new Float32Array(n),chip=new Float32Array(n)
  for(const [across,along,gain] of [[22,5,1],[67,14,.58],[153,47,.24]])
    layerNoise(spine,w,across,along,gain,random)
  for(const [across,along,gain] of [[105,6,1],[231,16,.76],[418,32,.5],[709,91,.27]])
    layerNoise(water,w,across,along,gain,random)
  for(const [across,along,gain] of [[85,48,1],[227,131,.73],[552,248,.6]])
    layerNoise(chip,w,across,along,gain,random)
  // The neutral bottom strip is shared by the low islands and banks.
  pixels.fill(255,0,w*Math.floor(.032*h)*4)
  for(let y=Math.floor(.032*h);y<h;y++){
    const row=y*w,t=(y/h-.065)/.92
    for(let x=0;x<w;x++){
      const i=row+x
      const gravel=chip[i]+(random()-.5)*.9
      const shift=Math.round(w*(.012*spine[i]+.002*chip[i]))
      const u=(w+x+shift)%w,j=row+u
      const slope=(water[row+(u+1)%w]-water[row+(w+u-1)%w])*w/2048
      const channel=water[j]+.45*spine[i]
      const pine=clamp((.325-t+.09*spine[i]+.055*gravel)*11)
      const ice=clamp((t-.66-.24*channel-.036*gravel)*36)
      const light=.93+.2*spine[i]+.13*water[j]+.46*slope+.105*gravel
      const white=clamp(.94+.3*slope+.12*spine[i]+.05*gravel)
      const grit=(1-ice)*light
      pixels[i*4]=(92-18*pine)*grit+244*ice*white
      pixels[i*4+1]=(93+21*pine)*grit+248*ice*white
      pixels[i*4+2]=(115-35*pine)*grit+255*ice*white
      pixels[i*4+3]=255
    }
  }
  const map=new DataTexture(new Uint8Array(pixels.buffer),w,h)
  map.colorSpace=SRGBColorSpace
  map.wrapS=RepeatWrapping
  map.generateMipmaps=true
  map.minFilter=LinearMipmapLinearFilter
  map.magFilter=LinearFilter
  map.anisotropy=2
  map.needsUpdate=true
  return map
}

function section(angle,east,steps){
  const x=east?1873:-335,z=east?-802:-1368
  const rx=east?246:290,rz=east?300:278,height=east?141:182
  const theta=angle+(east?2.46:0),{sin,cos}=Math
  return steps.map(([r,t])=>{
    // Channels branch towards the sea. Ridges stay continuous over many
    // rows and vary in width and depth all the way up to the rim.
    const a=theta+.06*r*sin(5*theta+3*t)
    const ridge=.45*cos(17*a)+.31*sin(31*a+1.9)+.21*cos(9*a-1)+.12*sin(49*a)
    const spur=.051*cos(4*theta)+.034*sin(7*theta-1)
    const band=r*(1+spur+ridge*.052*(1-r))
    const shoulder=east?.14*sin(3*theta)*Math.max(0,sin(t*Math.PI)):0
    const rim=(.012*cos(5*theta)+.007*ridge+.004*sin(13*theta))*t**3
    const rise=r===0?t:t+rim+shoulder+.039*ridge*Math.max(0,Math.sin(t*Math.PI))
    const drift=east?38*t:-12*t
    const point=[x+drift+cos(angle)*rx*band,height*rise-4,z+sin(angle)*rz*band]
    return {point,v:.065+Math.max(0,t)*(east?.74:.92),ridge}
  })
}

function surface(left,here,right,i){
  if(i===here.length-1)return shadow
  const normal=new Vector3().fromArray(right[i].point).sub(new Vector3().fromArray(left[i].point))
  const slope=new Vector3().fromArray(here[i+1].point).sub(new Vector3().fromArray(here[Math.max(i-1,0)].point))
  normal.cross(slope).normalize()
  if(normal.y<0)normal.negate()
  const light=clamp(.21+.87*normal.dot(sun))
  return shadow.clone().lerp(sunlit,light).multiplyScalar(1+.09*here[i].ridge)
}

// Shade the shared samples once. Packing them into the existing hills
// tiles preserves the coast's draw calls, reflections and occlusion.
export function summits(hills,max,tree,random){
  const steps=max?profile:profile.filter((_,i)=>i%2===0||i>=13)
  const n=max?140:72
  const colors=hills.col
  hills.uv.fill(0)
  hills.mat.map=mountainside(max)
  for(const east of [false,true]){
    const u=east?.37:0
    const land=Array.from({length:n},(_,i)=>section(tau*i/n,east,steps))
    for(let j=0;j<n;j++)for(let i=0;i<steps.length;i++){
      land[j][i].color=surface(land[(j+n-1)%n],land[j],land[(j+1)%n],i)
    }
    for(let j=0;j<n;j++)for(let i=0;i+1<steps.length;i++){
      const a=land[j],b=land[(j+1)%n]
      const corners=[a[i],b[i],b[i+1],a[i+1]]
      const offset=colors.length
      hills.quad(...corners.map(v=>v.point),0xffffff,[u+j/n,a[i].v,u+(j+1)/n,a[i+1].v])
      for(let k=0;k<4;k++)corners[k].color.toArray(colors,offset+k*3)
      if(!max||i<1||i>6)continue
      const count=1+Math.floor(3*random())
      for(let k=0;k<count;k++){
        const u=random(),v=random(),w=Math.min(u,v)
        const [p,q,s,r]=corners.map(t=>t.point)
        const [x,y,z]=p.map((c,k)=>c+(q[k]-c)*u+(r[k]-c)*v+(c+s[k]-r[k]-q[k])*w)
        tree(x,y-1.6,z,6+random()*6,i<3?1:2,random()<.5?0x90a585:0x7c9381)
      }
    }
  }
}

// Air is clearer above the shoreline. Fade back to ordinary fog before
// a tile is culled. The road, signals and surrounding blocks keep the
// original visibility in rain, in tunnels and during night drives.
export function summitHaze(material,reach){
  const base=material.onBeforeCompile,key=material.customProgramCacheKey()
  material.customProgramCacheKey=()=>key+'-altitude-'+reach
  material.onBeforeCompile=(shader,renderer)=>{
    base.call(material,shader,renderer)
    shader.vertexShader=shader.vertexShader.replace('#include <fog_vertex>',`
      #include <fog_vertex>
      #ifdef USE_FOG
        float altitude=smoothstep(2.,85.,position.y);
        float farBank=smoothstep(${(reach*.75).toFixed(1)},${reach}.0,length(position.xz-cameraPosition.xz));
        vFogDepth*=1.-.74*altitude*(1.-farBank);
      #endif
    `)
  }
}

// The steelwork and its light field share the same stations. Dense
// ramps have chords shorter than one bay and the long spans can fit
// four bays in a single chord. A joint belongs to its outgoing chord.
const bay=9
const sides=[-1,1]
export function beamStations({road,a,b},visit,lampsOnly=false){
  if(Math.min(a.y,b.y)<8.22)return
  const step=lampsOnly?3:1
  for(let i=Math.ceil((a.s/bay-.5)/step)*step;(i+.5)*bay<b.s;i+=step){
    const p=road.sample((i+.5)*bay)
    const left=p.left??road.width,right=p.right??road.width
    visit(p,left,right,i%3===0)
  }
}

function luminaires(p,left,right,place){
  for(const side of sides){
    const u=(side<0?-left:right)*.66
    place(p.x+u*p.nx,p.y-2.01,p.z+u*p.nz,u)
  }
}

// The cross ties are independent of the road sampling frequency.
export function crossTies(b,seg){
  beamStations(seg,(p,left,right,lit)=>{
    const f=b.frame(p.x,p.z,p.nx,p.nz)
    const center=(right-left)*.5,width=right+left
    // Performance keeps only the ties carrying a lamp. Max adds the
    // intermediate ties and a housing visible on oblique approaches.
    if(!b.ultra){
      f.wall(b.metal,center,p.y-1.415,0,width*.96,.55,undefined,0x414c57)
      f.strip(b.metal,center,0,width*.96,.33,p.y-1.695,0x5e6d7b)
      if(lit)luminaires(p,left,right,(x,y,z,u)=>{
        const lamp=b.max?y:p.y-1.72
        if(b.max)f.box(u,lamp+.157,0,.49,.324,1.78,0x333a43,b.metal)
        else f.strip(b.metal,u,0,.49,1.84,lamp,0x232734)
        f.strip(b.lights,u,0,.275,1.47,lamp-.016,0xbddfff)
        b.halo([x,lamp-.055,z],1.85,0xb9dcff,.46,true)
      })
      return
    }
    f.box(center,p.y-1.44,0,width*.965,.48,.26,0x4f5c67,b.metal)
    f.strip(b.metal,center,0,width*.966,.41,p.y-1.695,0x37444f)
    if(!lit)return
    luminaires(p,left,right,(x,y,z,u)=>{
      f.box(u,y+.18,0,.43,.31,.29,0x344050,b.metal)
      f.box(u,y+.065,0,.46,.12,1.78,0x222b33,b.metal)
      f.strip(b.metal,u,0,.37,1.66,y,0xb1b8b5)
      for(const side of sides){
        f.strip(b.lights,u+side*.077,0,.109,1.54,y-.012,0xc5e5ff)
        f.strip(b.metal,u,side*.62,.41,.039,y-.016,0x5f6469)
      }
      b.halo([x,y-.05,z],1.97,0xb9dcff,.51,true)
    })
  },!b.max)
}

// Roads are static. Bake only the 64 m cells under or beside a span,
// then copy the visible ones when the street light plan recentres.
// Premultiplying each source height by its strength prevents light from
// jumping to a lower deck when the texture filters across an edge.
export const coverSize=256
const heightScale=48,unit=4,cell=16
const key=(x,z)=>x+z*65536
export async function buildCover({highways,ramps}){
  const blocks=new Map()
  let last,block,bytes,upper
  function write(i,j,channel,weight,y){
    const v=Math.round(weight*255)
    if(!v)return
    const id=key(Math.floor(i/cell),Math.floor(j/cell))
    if(id!==last){
      last=id
      block=blocks.get(id)
      if(!block)blocks.set(id,block={bytes:new Uint8Array(4*cell*cell)})
      bytes=block.bytes
      upper=block.upper
    }
    const k=4*((j&(cell-1))*cell+(i&(cell-1)))+channel
    const h=Math.round(v*y/heightScale)
    const prev=bytes[k],prevHeight=bytes[k+1]
    // The strongest source is usually the lowest span. Preserve the
    // upper one too, or the lower road masks the crossing over its head.
    // Only allocate a second field in cells with competing elevations.
    if(!upper&&v>=20&&prev>=20&&Math.abs(prev*y-prevHeight*heightScale)>prev*3){
      upper=block.upper=bytes.slice()
    }
    if(upper&&v>=20){
      const old=upper[k],rise=old*y-upper[k+1]*heightScale
      if(old<20||rise>old*3||rise>=-old*3&&(v>old||v===old&&h>upper[k+1])){
        upper[k]=v
        upper[k+1]=h
      }
    }
    if(v<prev||v===prev&&h<=prevHeight)return
    bytes[k]=v
    bytes[k+1]=h
  }
  function pool(x,y,z){
    const r=Math.min(24,10+.65*y),inv=1/(r*r)
    const gain=Math.min(1,9.8/y)
    for(let j=Math.floor((z-r)/unit);j*unit<=z+r;j++){
      const dz=(j+.5)*unit-z
      for(let i=Math.floor((x-r)/unit);i*unit<=x+r;i++){
        const dx=(i+.5)*unit-x
        const t=1-(dx*dx+dz*dz)*inv
        if(t>0)write(i,j,2,t*t*gain,y)
      }
    }
  }
  function lights(p,left,right){
    luminaires(p,left,right,pool)
  }
  function span(road,a,b){
    if(Math.min(a.y,b.y)<3)return
    const left=a.left??road.width,right=a.right??road.width
    const dl=(b.left??left)-left,dr=(b.right??right)-right
    const reach=Math.max(left,right,left+dl,right+dr)+11
    const lo=Math.floor((Math.min(a.x,b.x)-reach)/unit),hi=(Math.max(a.x,b.x)+reach)/unit
    const end=(Math.max(a.z,b.z)+reach)/unit
    const dx=b.x-a.x,dz=b.z-a.z,inv=1/(dx*dx+dz*dz)
    for(let j=Math.floor((Math.min(a.z,b.z)-reach)/unit);j<=end;j++){
      const v=(j+.5)*unit-a.z
      for(let i=lo;i<=hi;i++){
        const u=(i+.5)*unit-a.x
        const t=Math.max(0,Math.min(1,(u*dx+v*dz)*inv))
        const x=u-dx*t,z=v-dz*t
        const w=u*dz<v*dx?right+dr*t:left+dl*t
        const y=a.y+(b.y-a.y)*t
        const fade=Math.min(11,2.4+.31*y)
        const edge=Math.min(1,.5+(w-Math.sqrt(x*x+z*z))/(2*fade))
        if(edge>0)write(i,j,0,edge*edge*(3-2*edge)*Math.min(1,(w+6)/(y+4)),y)
      }
    }
    beamStations({road,a,b},lights,true)
  }
  // Work alongside texture decoding while the garage stays responsive.
  let deadline=performance.now()+10
  for(const road of [...highways,...ramps]){
    for(let i=1;i<road.line.length;i++){
      span(road,road.line[i-1],road.line[i])
      if(i%32===0&&performance.now()>=deadline){
        await new Promise(resolve=>setTimeout(resolve,0))
        deadline=performance.now()+10
      }
    }
  }
  const n=coverSize/cell
  function copy(data,src,dst){
    // Copy bytes without creating a typed view per scanline.
    let p=0
    for(let row=0;row<cell;row++,dst+=coverSize*4){
      for(let k=0;k<cell*4;k++)data[dst+k]=src[p++]
    }
  }
  return (data,cx,cz)=>{
    const x=cx/(cell*unit)-n/2,z=cz/(cell*unit)-n/2
    data.fill(0)
    for(let j=0;j<n;j++)for(let i=0;i<n;i++){
      const block=blocks.get(key(x+i,z+j))
      if(!block)continue
      const dst=4*(j*coverSize+i)*cell
      copy(data,block.bytes,dst)
      if(block.upper)copy(data,block.upper,dst+4*coverSize*coverSize)
    }
  }
}

// The top deck should not fall in its own shadow. Fade each term
// below its source independently for stacked ramps and rising grades.
export function overheadLight(shader,map){
  if(!map)return ''
  shader.uniforms.underpassMap={value:map}
  return `
    uniform sampler2D underpassMap;
    vec2 fromDeck(vec2 uv,float surfaceY){
      vec4 level=texture2D(underpassMap,uv);
      vec2 height=${heightScale}.*level.ga/max(level.rb,vec2(.012));
      return level.rb*smoothstep(vec2(1.3),vec2(4.7),height-surfaceY);
    }
    vec2 shelterAt(vec3 p){
      vec2 uv=(p.xz+lightArea.xy)*lightArea.zz;
      vec2 edge=abs(uv-.5);
      float fade=1.-smoothstep(.382,.485,max(edge.x,edge.y));
      uv.y*=.5;
      vec2 light=fromDeck(uv,p.y);
      if(p.y>1.)light=max(light,fromDeck(uv+vec2(0.,.5),p.y));
      return fade*light;
    }
  `
}

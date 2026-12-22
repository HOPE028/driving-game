import {DataTexture,RedIntegerFormat,UnsignedShortType,RGBAFormat,FloatType} from './vendor/three.core.min.js'
import {finishFor,sideBays,floorHeight,wallMap} from './gotham-facades.js'

// The same square kilometre and 128 m snap as the local lighting plan.
// A cell identifies a candidate building. Its measured sides, roof,
// bay pitch and tenant coordinates live in the second, much smaller table.
// No cubemap per address and no scene rendered into its own reflection.
const size=512,capacity=2048,step=2
const extent=size*step

function stamp(blocks,id,x,z,rx,rz,w,d){
  // Intersect a horizontal row of cell centres with both pairs of walls.
  // Expand by half a pixel for oblique edges. The ray test rejects misses.
  const wide=w+1,deep=d+1
  const a=Math.abs(rx),b=Math.abs(rz)
  const span=b*wide+a*deep
  const low=Math.max(0,Math.ceil((z-span)/step-.5))
  const high=Math.min(size-1,Math.floor((z+span)/step-.5))
  const ux=a<1e-6?0:rz/rx,vx=b<1e-6?0:rx/rz
  const halfU=a<1e-6?Infinity:wide/a,halfV=b<1e-6?Infinity:deep/b
  for(let row=low;row<=high;row++){
    const delta=(row+.5)*step-z
    const u=x-ux*delta,v=x+vx*delta
    const left=Math.max(0,Math.ceil(Math.max(u-halfU,v-halfV)/step-.5))
    const right=Math.min(size-1,Math.floor(Math.min(u+halfU,v+halfV)/step-.5))
    if(left<=right)blocks.fill(id,row*size+left,row*size+right+1)
  }
}

export function oppositeBuildings(landmarks){
  const cells=new Uint16Array(size*size)
  const table=new Float32Array(capacity*16)
  const blocks=new DataTexture(cells,size,size,RedIntegerFormat,UnsignedShortType)
  const sites=new DataTexture(table,4,capacity,RGBAFormat,FloatType)
  const uniforms={blockIndex:{value:blocks},blockFaces:{value:sites}}
  let count=0,X,Z
  function record(lot,custom){
    const {x,z,rx,rz,width,depth,height}=lot
    if(!(height>3&&width>0&&depth>0)||count>=capacity-1)return
    const cx=x+X,cz=z+Z,r=(width+depth)*.5
    if(cx+r<0||cz+r<0||cx-r>extent||cz-r>extent)return
    const id=++count,i=id*16,w=width*.5,d=depth*.5
    table[i]=x;table[i+1]=z;table[i+2]=rx;table[i+3]=rz
    table[i+4]=w;table[i+5]=d
    // Stop at the continuous podium. A full-width reflection of the
    // spire above it would close gaps between neighbouring buildings.
    const roof=lot.baseHeight??height
    const start=custom?0:lot.inner?-.08:4.85
    const rows=Math.max(1,Math.round((roof-start)/(custom?4.35:floorHeight(lot))))
    table[i+6]=roof
    table[i+7]=rows/(roof-start)
    const finish=custom?0:finishFor(lot)
    const seed=custom?Math.floor(x+z)*1171:lot.seed
    const business=custom?0:lot.profile?.group==='office'||lot.style==='glass'?1:0
    for(let face=0;face<2;face++){
      const span=face?depth:width
      const n=custom?Math.round(span/3.7):face?sideBays(lot,depth):lot.columns
      const [u,v]=wallMap(finish,n,rows,face?seed^0x158cd:seed)
      const j=i+8+face*4
      table[j]=n/span;table[j+1]=u*8;table[j+2]=v*8
      table[j+3]=business?start+32:start
    }
    stamp(cells,id,cx,cz,rx,rz,w,d)
  }
  function update(area,tiles){
    if(X===area.x&&Z===area.y)return
    X=area.x;Z=area.y
    cells.fill(0)
    count=0
    for(const tile of tiles.values()){
      if(Math.abs(tile.x+X-512)>704||Math.abs(tile.z+Z-512)>704)continue
      for(const lot of tile.lots)record(lot,false)
    }
    for(const site of landmarks)record(site,true)
    blocks.needsUpdate=sites.needsUpdate=true
  }
  return {uniforms,source,update,dispose(){blocks.dispose();sites.dispose()}}
}

// Probe the local block index, then intersect an exact rotated box.
// Work in metres along the ground plane. The ray enters a face if both
// horizontal slabs overlap and the entry is above ground and below eaves.
const source=`
uniform highp usampler2D blockIndex;
uniform highp sampler2D blockFaces;
vec3 glassStreet(vec3 origin,vec2 corner,vec3 ray,vec3 air,float pixel){
  float lengthXZ=max(.025,length(ray.xz));
  vec2 direction=ray.xz/lengthXZ;
  float slope=ray.y/lengthXZ;
  vec2 here=origin.xz+corner;
  int last=0;
  for(int i=0;i<14;i++){
    float s=5.+float(i)*12.;
    if(origin.y+s*slope<-.5)break;
    ivec2 point=ivec2((here+direction*s)*.5);
    if(any(lessThan(point,ivec2(0)))||any(greaterThanEqual(point,ivec2(512))))break;
    int id=int(texelFetch(blockIndex,point,0).r);
    if(id<=0||id==last)continue;
    last=id;
    vec4 plot=texelFetch(blockFaces,ivec2(0,id),0);
    vec4 box=texelFetch(blockFaces,ivec2(1,id),0);
    mat2 axis=mat2(plot.zw,plot.w,-plot.z);
    vec2 p=axis*(origin.xz-plot.xy);
    vec2 d=axis*direction;
    vec2 inv=1./(d+mix(vec2(-.00001),vec2(.00001),step(vec2(0.),d)));
    vec2 centre=-p*inv,radius=box.xy*abs(inv);
    vec2 first=centre-radius,end=centre+radius;
    float entry=max(first.x,first.y),exitAt=min(end.x,end.y);
    float y=origin.y+slope*entry;
    if(entry<.35||entry>=exitAt||y<0.||y>box.z)continue;
    vec2 hit=p+entry*d;
    bool flank=first.x>first.y;
    float u=flank?box.y-hit.y*sign(d.x):box.x+hit.x*sign(d.y);
    float width=flank?box.y:box.x;
    vec4 face=texelFetch(blockFaces,ivec2(flank?3:2,id),0);
    float office=step(16.,face.w);
    float rise=y-(face.w-office*32.);
    vec2 grid=vec2(u*face.x,rise*box.w)+face.yz;
    float blur=clamp(pixel*(1.+entry*.034),.033,.8);
    float mip=clamp(log2(1.+blur*3.),.0,1.65);
    vec2 room=floor(grid);
    float paired=mod(room.x+mod(room.y,2.),2.);
    room.x-=office*paired;
    vec4 energy=textureLod(tenantMap,(room+.5)/256.,mip);
    vec2 emit=mix(energy.rg,energy.ba,office);
    vec2 aperture=vec2(.24+office*.118,.306);
    vec2 mask=1.-smoothstep(aperture-blur,aperture+blur,abs(fract(grid)-.5));
    float opening=mix(mask.x*mask.y,.34,smoothstep(.19,.8,blur));
    vec3 glow=vec3(1.09,.61,.25)*emit.r+vec3(.47,.73,1.)*emit.g;
    vec3 reflection=vec3(.012,.020,.037)+glow*opening*step(.0,rise)*1.38;
    float cap=1.-smoothstep(.0,.55+pixel*5.,box.z-y);
    reflection+=vec3(.031,.042,.062)*cap;
    // Fade a thin glancing hit, a distant block or the last metre below
    // the roof into the sky before a ray can skip over the footprint.
    float gain=smoothstep(0.,12.,exitAt-entry)*smoothstep(.0,.89,box.z-y);
    gain*=smoothstep(.0,.4+pixel*9.,min(u,width*2.-u));
    return mix(air,reflection,gain*(1.-smoothstep(82.,158.,entry)));
  }
  return air;
}
`

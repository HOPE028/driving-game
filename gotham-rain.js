import * as T from 'three'

// The sky's drop volume extends 22 m either side of the lens. A half
// metre sample lets the roof edge pass between two neighbouring lanes.
// Keep only the highest surface in each column, so rain still falls on
// the top deck above another road.
const size=192,metres=96
const vertex=(p,u)=>[p.x+p.nx*u,p.z+p.nz*u,p.y]
function raster(data,x0,z0,a,b,c){
  const dx=b[0]-a[0],dz=b[1]-a[1],ex=c[0]-a[0],ez=c[1]-a[1]
  const det=dx*ez-ex*dz
  if(Math.abs(det)<.0001)return
  const left=Math.max(0,Math.ceil((Math.min(a[0],b[0],c[0])-x0)*2))
  const right=Math.min(size-1,Math.floor((Math.max(a[0],b[0],c[0])-x0)*2))
  const top=Math.max(0,Math.ceil((Math.min(a[1],b[1],c[1])-z0)*2))
  const end=Math.min(size-1,Math.floor((Math.max(a[1],b[1],c[1])-z0)*2))
  for(let j=top;j<=end;j++){
    const z=z0+j*.5-a[1]
    for(let i=left;i<=right;i++){
      const x=x0+i*.5-a[0]
      const u=(x*ez-z*ex)/det,v=(z*dx-x*dz)/det
      if(u<-.00001||v<-.00001||u+v>1.00001)continue
      const y=a[2]+(b[2]-a[2])*u+(c[2]-a[2])*v
      const k=j*size+i
      data[k]=Math.max(data[k],Math.min(255,Math.round(5*y)))
    }
  }
}

export function rainRoof(network,lights){
  const center=new T.Vector2(1e6,1e6)
  const bytes=new Uint8Array(size*size)
  const map=new T.DataTexture(bytes,size,size,T.RedFormat)
  map.magFilter=map.minFilter=T.LinearFilter
  function update(x,z){
    const cx=Math.round(x/16)*16,cz=Math.round(z/16)*16
    if(center.x===cx&&center.y===cz)return
    center.set(cx,cz)
    const x0=cx-metres/2+.25,z0=cz-metres/2+.25
    bytes.fill(0)
    for(const {a,b,road} of network.segments.around(cx,cz,metres/2)){
      if(!road.level||Math.max(a.y,b.y)<.3)continue
      const l=vertex(a,-(a.left??road.width)),r=vertex(a,a.right??road.width)
      const L=vertex(b,-(b.left??road.width)),R=vertex(b,b.right??road.width)
      raster(bytes,x0,z0,l,r,R)
      raster(bytes,x0,z0,l,R,L)
    }
    map.needsUpdate=true
  }
  return {
    uniforms:{rainCeiling:{value:map},rainCenter:{value:center}},
    lamps:lights&&{
      pools:{value:lights},upperPools:{value:lights.userData.elevated},
      poolArea:{value:lights.userData.lightArea}
    },
    shader:`
      #define RAIN_ROOF
      uniform sampler2D rainCeiling;
      uniform vec2 rainCenter;
      float rainHeight(vec3 world){
        vec2 d=world.xz-rainCenter;
        vec2 uv=d/${metres}.+.5;
        float y=51.*texture2D(rainCeiling,uv).r;
        float edge=1.-smoothstep(40.,47.,max(abs(d.x),abs(d.y)));
        return y*edge;
      }
      float rainExposure(vec3 world){
        return 1.-smoothstep(.36,.82,rainHeight(world)-world.y);
      }
    `,
    // Sample the existing lamp footprints once per endpoint. Rain under a
    // sodium light catches amber highlights while the skyline stays blue.
    litDrops:`
      uniform sampler2D pools,upperPools;
      uniform vec4 poolArea;
      void lightRain(vec3 p,inout vec3 tint,inout float fade){
        float ground=rainHeight(p);
        vec2 uv=(p.xz+poolArea.xy)*poolArea.zw+vec2(0.,1.);
        vec3 pool=mix(texture2D(pools,uv).rgb,texture2D(upperPools,uv).rgb,smoothstep(1.,5.,ground));
        float lamp=smoothstep(.015,.49,pool.g)*(1.-smoothstep(7.,11.,p.y-ground));
        tint=mix(tint,vec3(.45)+.58*pool,lamp);
        float exposure=1.-smoothstep(.36,.82,ground-p.y);
        fade=min(.61,fade*(1.52+1.29*lamp))*exposure;
      }
    `,
    update,dispose(){map.dispose()}
  }
}

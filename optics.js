import * as T from 'three'

// Reuse a low-resolution rear camera for the mirrors and the clear coat.
// Only update it when the car moves. A mip chain blurs the paint reflections.
export function rearView(){
  const target=new T.WebGLRenderTarget(384,216,{generateMipmaps:true,minFilter:T.LinearMipmapLinearFilter})
  const camera=new T.PerspectiveCamera(78,16/9,.1,1100)
  let lastYaw=999,lastX=999,lastZ=999,elapsed=1
  return {target,
    invalidate(){lastYaw=Infinity;elapsed=1},
    update(renderer,world,view,car,dt,cockpit){
      elapsed+=dt
      const interval=cockpit?(world.economy?.09:.064):(world.economy?.16:.11)
      if(elapsed<interval||!world.rival&&Math.abs(car.x-lastX)+Math.abs(car.z-lastZ)+Math.abs(car.yaw-lastYaw)<.002)return
      elapsed=0;lastX=car.x;lastZ=car.z;lastYaw=car.yaw
      const s=Math.sin(car.yaw),c=Math.cos(car.yaw)
      const road=car.suspension.road
      const slope=road?.grade?road.grade*(s*road.nz-c*road.nx):0
      camera.position.set(car.x+1.9*s,(road?.baseY??0)+1.9*slope+1.2+car.suspension.heave,car.z+1.9*c)
      camera.rotation.set(Math.atan(slope)-.036,car.yaw+Math.PI,0,'YXZ')
      view.root.visible=false
      // The close opponent uses the same paint texture as the local car.
      // Reflect a simple shell to avoid reading back from our active target.
      world.rival?.mirror(true)
      renderer.setRenderTarget(target)
      renderer.render(world.scene,camera)
      renderer.setRenderTarget(null)
      world.rival?.mirror(false)
      view.root.visible=true
    }
  }
}

export function lacquer(m,feed){
  m.onBeforeCompile=shader=>{
    shader.uniforms.roadFeed=feed.tex
    shader.uniforms.driveMode=feed.drive
    shader.vertexShader='attribute float wear; varying float abrasion; varying vec3 bodyPoint;\n'+shader.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\nbodyPoint=position; abrasion=wear;')
    shader.fragmentShader=`
      varying float abrasion;
      varying vec3 bodyPoint;
      uniform sampler2D roadFeed;
      uniform float driveMode;
      float wearNoise(vec2 p){
        vec2 cell=floor(p),f=fract(p);
        f=f*f*(3.-2.*f);
        vec4 h=dot(cell,vec2(1.,57.))+vec4(0.,1.,57.,58.);
        vec4 n=fract(sin(h)*43758.5453);
        return mix(mix(n.x,n.y,f.x),mix(n.z,n.w,f.x),f.y);
      }
    `+shader.fragmentShader.replace('#include <opaque_fragment>',`
      float ao=smoothstep(.13,.86,bodyPoint.y);
      outgoingLight*=.68+.32*ao;
      if(driveMode>.5){
        vec3 reflected=reflect(-normalize(vViewPosition),normal);
        float facing=smoothstep(.21,.76,reflected.z);
        vec2 xy=reflected.xy/vec2(2.88,1.61)/max(.22,reflected.z);
        vec2 coords=vec2(.5,.52)+xy;
        vec3 behind=textureLod(roadFeed,clamp(coords,.0,1.),1.85).rgb;
        float fresnel=pow(1.-abs(dot(normalize(vViewPosition),normal)),3.);
        outgoingLight=outgoingLight*(.82-.11*facing)+behind*(.17+.63*fresnel)*facing;
      }
      // Broken horizontal streaks of transfer and exposed primer. Model
      // coordinates keep the marks attached across UV seams and cameras.
      if(abrasion>.07){
        float along=bodyPoint.x+.81*bodyPoint.z;
        vec2 p=vec2(along,bodyPoint.y+.031*along);
        float dirt=wearNoise(p*vec2(13.,24.));
        float grain=wearNoise(p*vec2(94.,113.));
        float cut=wearNoise(p*vec2(7.,170.)+dirt*1.4);
        float scratch=smoothstep(.64,.85,cut+.18*(grain-.5));
        float mottling=smoothstep(.39,.69,dirt*.65+grain*.35);
        float scuffed=smoothstep(.07,.7,abrasion)*(.24+.44*mottling+.3*scratch);
        vec3 primer=mix(vec3(.024,.021,.022),vec3(.40,.39,.36),scratch+.16*grain);
        outgoingLight=mix(outgoingLight,primer,scuffed);
      }
      #include <opaque_fragment>
    `)
  }
}
export function mirrorUV(mesh,side,center=.914){
  const pos=mesh.geometry.attributes.position
  const uv=new T.BufferAttribute(new Float32Array(pos.count*2),2)
  const raw=[]
  for(let i=0;i<pos.count;i++){
    const x=pos.getX(i)
    const sx=side?x-Math.sign(x)*center:x+.017
    raw.push([sx,pos.getY(i)])
  }
  const ys=raw.map(v=>v[1]),bottom=Math.min(...ys),height=Math.max(...ys)-bottom
  for(let i=0;i<pos.count;i++){
    const x=pos.getX(i),[u,v]=raw[i]
    uv.setXY(i,.5+u*(side?1.81:2.59)+(side?.278*Math.sign(x):0),.42+.28*(v-bottom)/height)
  }
  mesh.geometry.setAttribute('uv',uv)
}
export function mirrorGlass(mesh,tex,side){
  mirrorUV(mesh,side)
  mesh.material=new T.MeshBasicMaterial({map:tex,color:0xc0cede,side:T.DoubleSide})
}

export function sunShadow(){
  // Silhouette projected onto the local road plane along the afternoon sun.
  const samples=[]
  for(const s of [-1,1]){
    for(const [x,y,z] of [[.84,.34,-2.25],[.95,.77,-1.48],[.94,.3,1.82],[.91,1.01,1.95],[.825,.62,2.32],[.65,1.33,-.25],[.66,1.31,.7],[1.02,1,-.56],[.92,.15,1.39],[.92,.15,-1.39]])samples.push({x:x*s,y,z})
  }
  const geometry=new T.BufferGeometry()
  const pos=new T.BufferAttribute(new Float32Array(samples.length*9),3).setUsage(T.DynamicDrawUsage)
  geometry.setAttribute('position',pos)
  const mat=new T.MeshBasicMaterial({color:0x080e19,transparent:true,opacity:.41,side:T.DoubleSide,depthWrite:false})
  mat.forceSinglePass=true
  const mesh=new T.Mesh(geometry,mat);mesh.frustumCulled=false
  const projected=samples.map(()=>({})),hull=[]
  const compare=(a,b)=>a.x-b.x||a.z-b.z
  const cross=(a,b,c)=>(b.x-a.x)*(c.z-a.z)-(b.z-a.z)*(c.x-a.x)
  return {mesh,pose(car){
    mesh.visible=!car.wetness
    if(!mesh.visible)return
    const s=Math.sin(car.yaw),c=Math.cos(car.yaw)
    const road=car.suspension.road, grade=road?.grade??0
    mat.opacity=road?.baseY===undefined ? .41 : .29
    const gx=grade*(road?.nz??0),gz=-grade*(road?.nx??0)
    mesh.position.set(car.x,(road?.baseY??0)+.012,car.z)
    for(let i=0;i<samples.length;i++){
      const {x,y,z}=samples[i]
      const ride=car.suspension
      const h=(y+ride.heave+ride.pitch*z-ride.roll*x)/(1+gx*.88+gz*.647)
      projected[i].x=x*c+z*s+h*.88;projected[i].z=-x*s+z*c+h*.647
    }
    projected.sort(compare)
    hull.length=0
    for(let side=0;side<2;side++){
      const n=hull.length
      for(let i=0;i<projected.length;i++){
        const p=projected[side?projected.length-1-i:i]
        while(hull.length>=n+2&&cross(hull.at(-2),hull.at(-1),p)<=0)hull.pop()
        hull.push(p)
      }
      hull.pop()
    }
    for(let i=0;i<hull.length;i++){
      const a=hull[i],b=hull[(i+1)%hull.length]
      pos.setXYZ(3*i+1,a.x,gx*a.x+gz*a.z,a.z);pos.setXYZ(3*i+2,b.x,gx*b.x+gz*b.z,b.z)
    }
    geometry.setDrawRange(0,hull.length*3);pos.needsUpdate=true
  }}
}

export function makePlate(){
  const canvas=document.createElement('canvas')
  canvas.width=512;canvas.height=166
  const ctx=canvas.getContext('2d')
  ctx.fillStyle='#080a10';ctx.fillRect(0,0,512,166);ctx.strokeStyle='#565966';ctx.lineWidth=6;ctx.strokeRect(6,6,500,154)
  ctx.fillStyle='#ed2439';ctx.transform(1,0,-.32,1,25,0)
  ctx.fillRect(64,40,24,86);ctx.fillRect(98,40,24,86)
  ctx.fillStyle='#edf1f9';ctx.font='900 119px "Arial Black",Arial';ctx.fillText('VELOCITY',137,128,315)
  const map=new T.CanvasTexture(canvas);map.colorSpace=T.SRGBColorSpace
  // The plate shares the bumper's coordinates and can crease with it.
  const geometry=new T.PlaneGeometry(.36,.117,12,4).rotateY(Math.PI).translate(0,.53,-2.341)
  const plate=new T.Mesh(geometry,new T.MeshBasicMaterial({map}))
  return plate
}

// Pick the light clusters in the supplied exterior atlas by their location.
// The original lens, recess and projector geometry remains intact.
export function lampInserts(material){
  const stopping={value:0}
  material.onBeforeCompile=shader=>{
    shader.uniforms.stopping=stopping
    shader.vertexShader='varying vec3 bulb;\n'+shader.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\nbulb=position;')
    shader.fragmentShader='varying vec3 bulb;uniform float stopping;\n'+shader.fragmentShader.replace('#include <opaque_fragment>',`
      vec3 p=vec3(abs(bulb.x),bulb.y,bulb.z);
      if(p.z>1.8){
        float dip=distance(p,vec3(.631,.668,1.985));
        float row=.345+(p.x-.725)*.071;
        float y=abs(p.y-row);
        float led=distance(p.xz,vec2(.725,2.126));
        float strip=step(.623,p.x)*step(p.x,.822)*step(led,.113)*step(y,.029);
        float brightness=(1.-smoothstep(.037,.046,dip))*1.2+strip*1.95;
        outgoingLight+=vec3(.69,.88,1.)*brightness*smoothstep(.26,.68,diffuseColor.g+.09);
      }
      if(p.z< -2.05){
        float outer=length((p.xy-vec2(.687,.870))*vec2(.94,1.));
        float inner=length((p.xy-vec2(.480,.849))*vec2(.955,1.));
        float lens=min(outer/.095,inner/.074);
        if(lens<1.){
          outgoingLight*=vec3(.48,.23,.24);
          outgoingLight+=vec3(1.,.004,.009)*(.09+stopping*.5+smoothstep(.58,.81,lens)*(.25+stopping*1.6));
        }
      }
      #include <opaque_fragment>
    `)
  }
  return stopping
}

import * as T from 'three'
import {capacity, TirePlume} from './tire-plume.js'

function cloudTexture(){
  const N=256,c=document.createElement('canvas');c.width=c.height=N
  const ctx=c.getContext('2d'),pixels=ctx.createImageData(N,N)
  let seed=457
  for(let i=0;i<pixels.data.length;i+=4){
    seed=Math.imul(seed,16807)>>>0
    pixels.data[i]=seed>>24&255;pixels.data[i+3]=255
  }
  ctx.putImageData(pixels,0,0)
  const t=new T.CanvasTexture(c);t.wrapS=t.wrapT=T.RepeatWrapping;t.magFilter=T.LinearFilter
  return t
}
// Analytic horizon with three overlapping mountain ridges. The cloud layer
// uses a single tiling noise texture, sampled in world direction.
export function atmosphere(scene) {
  const uniforms={noisemap:{value:cloudTexture()},wet:{value:0}}
  const sky=new T.Mesh(new T.SphereGeometry(850,48,24),new T.ShaderMaterial({
    side:T.BackSide,depthWrite:false,uniforms,
    vertexShader:`varying vec3 dir;
    void main(){dir=position;gl_Position=projectionMatrix*viewMatrix*vec4(position+cameraPosition,1.);}`,
    fragmentShader:`varying vec3 dir;
    uniform sampler2D noisemap;
    uniform float wet;
    float n(vec2 uv){return texture2D(noisemap,uv/256.).r;}
    float fbm(vec2 p){return n(p)*.5+n(p*2.03)*.25+n(p*4.1)*.14+n(p*8.25)*.07+n(p*17.)*.04;}
    void main(){
      vec3 d=normalize(dir);
      float t=max(0.,d.y);
      float sun=max(0.,dot(d,normalize(vec3(-.75,.85,-.55))));
      vec3 lo=mix(vec3(.76,.844,.895),vec3(.48,.55,.61),wet);
      vec3 hi=mix(vec3(.044,.265,.64),vec3(.166,.229,.296),wet);
      vec3 col=mix(lo,hi,1.-exp(-3.77*t));
      vec2 p=d.xz/(t+.04);
      p*=vec2(2.,4.);
      float water=t>.035?fbm(p)+fbm(p*8.0)*.12:0.;
      float clouds=smoothstep(.51-.23*wet,.755,water);
      vec3 white=mix(vec3(1.24,1.21,1.2),vec3(.58,.64,.675),wet);
      col=mix(col,white,clouds*.89*smoothstep(.035,.23,t));
      col+=vec3(1.,.83,.61)*(.7*pow(sun,12.)+2.6*pow(sun,155.))*(1.-wet);
      // Above the highest possible ridge skip the 21 terrain samples.
      if(d.y<.19)for(int i=0;i<3;i++){
        float h=float(i);
        vec2 uv=d.xz*(5.+3.*h)+h*36.;
        float m=fbm(uv);
        float y=(m*.17+.02-.021*h)+.015*n(uv*19.)+.004*n(uv*74.);
        if(d.y<y){
          vec3 stone=vec3(.253,.355,.449)-vec3(.076,.081,.075)*h;
          stone+=vec3(.07,.069,.059)*(fbm(uv*19.+t*86.)-.4);
          col=mix(stone,lo,clamp(.64-2.8*t+.24*wet,.15,.9));
        }
      }
      gl_FragColor=vec4(col,1.);
      #include <colorspace_fragment>
    }`
  }))
  sky.renderOrder=8;sky.frustumCulled=false;scene.add(sky)
  const hemi=new T.HemisphereLight(0xfffaff,0xb6aa94,2)
  const sun=new T.DirectionalLight(0xfff1da,2.15)
  sun.position.set(-.75,.85,-.55);scene.add(hemi,sun)
  const count=1850, pos=new Float32Array(count*6),geo=new T.BufferGeometry()
  for(let i=0;i<pos.length;i+=6){
    const x=(Math.random()-.5)*44,z=(Math.random()-.5)*44,y=Math.random()*16
    pos.set([x,y,z,x+.035,y-.29,z+.02],i)
  }
  geo.setAttribute('position',new T.BufferAttribute(pos,3))
  const rain=new T.LineSegments(geo,new T.ShaderMaterial({
    uniforms:{time:{value:0}},transparent:true,depthWrite:false,
    vertexShader:`uniform float time;varying float fade;void main(){
      vec3 p=position;
      p.xz=mod(p.xz-cameraPosition.xz+22.+time*vec2(2.,1.1),44.)-22.+cameraPosition.xz;
      p.y=mod(p.y-time*16.,16.);
      fade=.32*smoothstep(1.5,5.,distance(p,cameraPosition));
      gl_Position=projectionMatrix*viewMatrix*vec4(p,1.);
    }`,fragmentShader:`varying float fade;void main(){gl_FragColor=vec4(.78,.86,.93,fade);}`
  }))
  rain.frustumCulled=false;scene.add(rain)
  return {
    set(wet){
      uniforms.wet.value=+wet;rain.visible=wet
      scene.fog=new T.FogExp2(wet?0xabbaca:0xd4e3ec,wet?.0057:.00195)
      scene.environmentIntensity=wet?.33:.48
      hemi.intensity=wet?1.78:1.85;sun.intensity=wet?.62:2.04
    },
    step(dt){rain.material.uniforms.time.value+=dt}
  }
}

// Two cross sections on the same ribbon. Sand piles up at the edges
// of the compressed tread. Rubber darkens only where the tire skids.
function treadTexture(){
  const canvas=document.createElement('canvas')
  canvas.width=64;canvas.height=4
  const ctx=canvas.getContext('2d')
  const sand=ctx.createLinearGradient(0,0,64,0)
  for (const [u,color] of [[0,'#ffedc000'],[.09,'#ffedc04d'],[.18,'#58371755'],
    [.26,'#65411d30'],[.5,'#65411d21'],[.76,'#65411d32'],[.85,'#5837174e'],
    [.93,'#ffedc033'],[1,'#ffedc000']]) sand.addColorStop(u,color)
  ctx.fillStyle=sand;ctx.fillRect(0,0,64,2)
  ctx.fillStyle='#090c0f78';ctx.fillRect(0,2,64,2)
  const map=new T.CanvasTexture(canvas)
  map.colorSpace=T.SRGBColorSpace
  map.generateMipmaps=false;map.minFilter=T.LinearFilter
  return map
}

export function tireEffects(scene){
  // All four tires share the same bounded ribbon and particle buffers.
  const size=2304,geom=new T.BufferGeometry()
  const data=new Float32Array(size*30)
  const attr=new T.InterleavedBuffer(data,5).setUsage(T.DynamicDrawUsage)
  geom.setAttribute('position',new T.InterleavedBufferAttribute(attr,3,0))
  geom.setAttribute('uv',new T.InterleavedBufferAttribute(attr,2,3))
  geom.setDrawRange(0,0)
  const marks=new T.Mesh(geom,new T.MeshBasicMaterial({map:treadTexture(),side:T.DoubleSide,transparent:true,depthWrite:false,polygonOffset:true,polygonOffsetFactor:-2}))
  marks.material.forceSinglePass=true
  marks.frustumCulled=false;scene.add(marks)
  const plume=new TirePlume(), wake=plumeMesh(scene,plume)
  const last=Array.from({length:4},()=>({active:false}))
  let cursor=0
  return {
    prepare(){wake.prepare()},
    reset(){
      for(const tire of last)tire.active=false
      geom.setDrawRange(0,0);cursor=0
      plume.reset();wake.sync()
    },
    step(car,dt){plume.step(car,dt)},
    update(car){
      wake.sync()
      const c=Math.cos(car.yaw),s=Math.sin(car.yaw)
      for(let i=0;i<4;i++){
        const front=i<2, slip=front?car.frontSlip:car.rearSlip
        const sliding=car.speed>2&&(slip>.34||(!front&&car.drifting))
        const prev=last[i], contact=car.tireContacts[i]
        const sand=contact?.surface==='gravel'
        if(sand ? car.speed<.1 : !sliding||contact?.grip<.8){prev.active=false;continue}
        const off=(i%2?-.5:.5)*car.spec.trackWidth
        const along=car.spec.wheelbase*((front?1:0)-car.spec.frontWeight)
        const x=car.x+c*off-s*along,z=car.z-s*off-c*along
        const width=sand ? .205 : .115, dx=c*width, dz=-s*width
        if(prev.active && prev.sand===sand){
          // Distance sampling keeps the buffer from filling at low speed.
          if((x-prev.x)**2+(z-prev.z)**2<.01)continue
          const k=(cursor++%size)*30, y=sand ? -.004 : .013, v=sand ? .75 : .25
          data.set([prev.x-prev.dx,y,prev.z-prev.dz,0,v, prev.x+prev.dx,y,prev.z+prev.dz,1,v,
            x-dx,y,z-dz,0,v, x+dx,y,z+dz,1,v],k)
          data.copyWithin(k+20,k+5,k+15)
          attr.addUpdateRange(k,30)
          attr.needsUpdate=true;geom.setDrawRange(0,Math.min(cursor,size)*6)
        }
        prev.active=true;prev.sand=sand
        prev.x=x;prev.z=z;prev.dx=dx;prev.dz=dz
      }
    }
  }
}

// One instanced draw for airborne material and the much smaller pieces
// of gravel. Compute the billboard in view space so the same batch works
// for the chase camera and the rear-view mirror.
function plumeMesh(scene, plume) {
  const quad = new T.PlaneGeometry(1, 1)
  const geometry = new T.InstancedBufferGeometry()
  geometry.setIndex(quad.index)
  geometry.setAttribute('position', quad.attributes.position)
  geometry.setAttribute('uv', quad.attributes.uv)
  const data = new Float32Array(12*capacity)
  const instances = new T.InstancedInterleavedBuffer(data,12).setUsage(T.DynamicDrawUsage)
  for (const [name, start] of [['origin',0], ['tint',4], ['detail',8]]) {
    geometry.setAttribute(name, new T.InterleavedBufferAttribute(instances,4,start))
  }
  const material = new T.ShaderMaterial({
    transparent:true, depthWrite:false,
    uniforms:{noiseMap:{value:cloudTexture()}},
    vertexShader:`
      attribute vec4 origin, tint, detail;
      varying vec2 tex, offset;
      varying vec4 shade;
      varying float ground, grain;
      void main(){
        vec4 center=modelViewMatrix*vec4(origin.xyz,1.);
        grain=detail.w;
        vec2 corner=position.xy;
        if(grain>0.){
          // A short exposure streak along the projected flight path.
          vec2 v=(mat3(viewMatrix)*detail.xyz).xy;
          float speed=length(v);
          vec2 dir=speed>.01?v/speed:vec2(1.,0.);
          corner=dir*corner.x*(origin.w+min(.065,speed*.005))
            +vec2(-dir.y,dir.x)*corner.y*origin.w*.72;
        }else{
          float c=cos(detail.x), s=sin(detail.x);
          corner=mat2(c,s,-s,c)*corner*origin.w;
        }
        tex=uv;
        offset=detail.yz;
        shade=tint;
        shade.a*=smoothstep(.5,1.65,-center.z);
        ground=origin.y+dot(viewMatrix[1].xy,corner);
        center.xy+=corner;
        gl_Position=projectionMatrix*center;
      }`,
    fragmentShader:`
      uniform sampler2D noiseMap;
      varying vec2 tex, offset;
      varying vec4 shade;
      varying float ground, grain;
      float noiseAt(vec2 p){return texture2D(noiseMap,p/256.).r-.5;}
      void main(){
        vec2 q=tex*2.-1.;
        float r2=dot(q,q);
        if(r2>=1.||ground<=0.)discard;
        vec4 color=shade;
        if(grain>0.){
          color.a*=1.-smoothstep(.46,1.,r2);
        }else{
          // Warp the edge and the wisps inside it at different rates.
          vec2 p=q*2.8+offset;
          float n=noiseAt(p)+.58*noiseAt(2.1*p+.4*offset)
              +.32*noiseAt(4.5*p)+.18*noiseAt(9.2*p);
          float density=1.-smoothstep(.04,1.,r2-.51*n);
          color.a*=density*(1.-smoothstep(.62,1.,r2))*clamp(.63+1.08*n,.04,1.);
          color.a*=smoothstep(0.,.19,ground);
          color.rgb*=.64+.43*smoothstep(.03,1.55,ground)+.22*n;
        }
        gl_FragColor=color;
        #include <colorspace_fragment>
      }`
  })
  const mesh = new T.Mesh(geometry,material)
  mesh.name='Tire plume'
  mesh.frustumCulled=false
  mesh.renderOrder=3
  mesh.visible=false
  scene.add(mesh)
  const colors = {
    smoke:new T.Color(0xeaf0f6), sand:new T.Color(0xd5b88c),
    grass:new T.Color(0x989060), mist:new T.Color(0xcbd5df), grain:new T.Color(0x936b3c),
  }
  return {
    prepare(){mesh.visible=true;geometry.instanceCount=1},
    sync(){
      const n=plume.count
      mesh.visible=n>0
      geometry.instanceCount=n
      if (!n) return
      for (let i=0; i<n; i++) {
        const p=plume.particles[i], j=i*12
        const age=p.age, progress=age/p.life, grain=p.kind==='grain'
        const color=colors[p.kind], light=1+p.shade*(grain ? .68 : .16)
        data[j]=p.x;data[j+1]=p.y;data[j+2]=p.z
        data[j+4]=color.r*light;data[j+5]=color.g*light;data[j+6]=color.b*light
        if(grain){
          data[j+3]=p.size
          data[j+7]=p.alpha*Math.min(1,5*(1-progress))
          data[j+8]=p.vx;data[j+9]=p.vy;data[j+10]=p.vz;data[j+11]=1
        }else{
          const rise=1-Math.exp(-6*age)
          data[j+3]=p.size*(.45+1.26*rise+1.5*age)
          data[j+7]=p.alpha*Math.min(1,age*24)*(1-progress)**(p.kind==='sand' ? 2.05 : 1.55)
          data[j+8]=p.angle+p.spin*(.21*rise+.13*age)
          data[j+9]=p.shade*93+age*.82
          data[j+10]=p.angle*34-age*.53
          data[j+11]=0
        }
      }
      instances.clearUpdateRanges()
      instances.addUpdateRange(0,n*12)
      instances.needsUpdate=true
    }
  }
}

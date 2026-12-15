import * as T from 'three'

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
      float water=fbm(p)+fbm(p*8.0)*.12;
      float clouds=smoothstep(.51-.23*wet,.755,water);
      vec3 white=mix(vec3(1.24,1.21,1.2),vec3(.58,.64,.675),wet);
      col=mix(col,white,clouds*.89*smoothstep(.035,.23,t));
      col+=vec3(1.,.83,.61)*(.7*pow(sun,12.)+2.6*pow(sun,155.))*(1.-wet);
      for(int i=0;i<3;i++){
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

export function tireEffects(scene){
  // All four tires share the same bounded ribbon and particle buffers.
  const size=2304,geom=new T.BufferGeometry()
  const positions=new Float32Array(size*18),attr=new T.BufferAttribute(positions,3)
  attr.setUsage(T.DynamicDrawUsage);geom.setAttribute('position',attr);geom.setDrawRange(0,0)
  const marks=new T.Mesh(geom,new T.MeshBasicMaterial({color:0x090c0f,side:T.DoubleSide,transparent:true,opacity:.47,depthWrite:false,polygonOffset:true,polygonOffsetFactor:-2}))
  marks.frustumCulled=false;scene.add(marks)
  const smoke=document.createElement('canvas');smoke.width=smoke.height=128
  const ctx=smoke.getContext('2d'),g=ctx.createRadialGradient(64,64,2,64,64,63)
  g.addColorStop(0,'#ffffffcf');g.addColorStop(.5,'#ffffff50');g.addColorStop(1,'#ffffff00')
  ctx.fillStyle=g;ctx.fillRect(0,0,128,128)
  const map=new T.CanvasTexture(smoke)
  const particles=Array.from({length:48},()=>{
    const p=new T.Sprite(new T.SpriteMaterial({map,depthWrite:false,transparent:true}))
    p.visible=false;scene.add(p);return p
  })
  const last=[null,null,null,null];let cursor=0,smokeId=0,cool=0
  return {
    prepare(){particles[0].position.set(0,1,0);particles[0].visible=true},
    reset(){
      last.fill(null);geom.setDrawRange(0,0);cursor=cool=0
      for(const p of particles)p.visible=false
    },
    update(car,road,dt){
      const wet=!!car.wetness
      const c=Math.cos(car.yaw),s=Math.sin(car.yaw)
      cool-=dt
      let sprayed=false
      for(let i=0;i<4;i++){
        const front=i<2, slip=front?car.frontSlip:car.rearSlip
        const sliding=car.speed>2&&(slip>.34||(!front&&car.drifting))
        const dust=(car.tireContacts[i]?.grip??road.grip)<.8
        const spray=cool<=0&&(sliding||((dust||(wet&&!front))&&car.speed>7))
        if(!sliding||dust)last[i]=null
        if(!sliding&&!spray)continue
        const off=(i%2?-.5:.5)*car.spec.trackWidth
        const along=car.spec.wheelbase*((front?1:0)-car.spec.frontWeight)
        const x=car.x+c*off-s*along,z=car.z-s*off-c*along
        if(sliding&&!dust){
          const now=[x-c*.115,.013,z+s*.115,x+c*.115,.013,z-s*.115]
          const prev=last[i]
          if(prev){
            const k=(cursor++%size)*18
            positions.set(prev,k);positions.set(now,k+6)
            positions.set([prev[3],.013,prev[5],now[0],.013,now[2]],k+12)
            attr.addUpdateRange(k,18)
            attr.needsUpdate=true;geom.setDrawRange(0,Math.min(cursor,size)*6)
          }
          last[i]=now
        }
        if(spray){
          const p=particles[smokeId++%particles.length]
          p.visible=true;p.position.set(x,.15,z);p.age=0
          p.material.color.setHex(dust?0xd5bc90:0xedeff4)
          p.strength=sliding ? .38+.3*slip : wet ? .37 : .47
          sprayed=true
        }
      }
      if(sprayed)cool=.035
      for(const p of particles)if(p.visible){
        p.age+=dt;p.position.y+=dt*.71;p.position.x+=dt*.26
        p.material.opacity=p.strength*Math.max(0,1-p.age*.86)
        p.scale.setScalar(.57+2*p.age)
        if(p.age>1.16)p.visible=false
      }
    }
  }
}

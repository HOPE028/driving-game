import * as T from './vendor/three.core.min.js'

// The player and the six other drivers share one draw call. Store the
// release point, time and velocity once. The mirrors see the same drops
// as the driver, and moving the replay camera never advances the wake.
const capacity=4096,stride=16
const vertexShader=`
  attribute vec4 start,flow,slope,jet;
  uniform float clock;
  #ifdef CITY_SPRAY
    uniform bool night;
  #endif
  varying vec2 coord;
  varying vec4 tint;
  varying vec3 pattern;
  varying float clearance;
  void main(){
    float t=clock-start.w;
    if(t<0.||t>=flow.w){gl_Position=vec4(2.,2.,2.,1.);return;}
    float age=t/flow.w;
    float pace=slope.z,seed=slope.w;
    bool drop=jet.x>0.;
    // Fine droplets quickly lose their forward momentum in the wake.
    // The larger drops fall back to the road on a short ballistic arc.
    float drift=drop?t:(1.-exp(-3.1*t))/3.1;
    float lift=.055+flow.y*drift-(drop?4.905:.29)*t*t;
    vec2 shift=flow.xz*drift;
    if(!drop)shift+=t*vec2(.59+.24*sin(start.w),.31*cos(5.*t+seed));
    vec3 p=start.xyz+vec3(shift.x,lift+dot(slope.xy,shift),shift.y);
    vec4 centre=viewMatrix*vec4(p,1.);
    float d=-centre.z;
    float weight=jet.y*smoothstep(.91,3.1,d)*(1.-smoothstep(54.,98.,d));
    // All four corners share this weight. The fragment shader already
    // discards zero opacity, even when a nearby quad covers the screen.
    if(weight==0.){gl_Position=vec4(2.,2.,2.,1.);return;}
    vec2 corner;
    if(drop){
      vec2 v=(mat3(viewMatrix)*vec3(flow.x,flow.y-9.81*t+dot(slope.xy,flow.xz),flow.z)).xy;
      float speed=length(v);
      vec2 dir=speed>.001?v/speed:vec2(0.,1.);
      corner=position.x*dir*(.03+min(.105,speed*.008))+
        position.y*vec2(-dir.y,dir.x)*(.007+.008*pace);
      weight*=.86*(1.-smoothstep(.15,1.,age))*(1.-smoothstep(7.,24.,d));
    }else{
      float width=(.32+.35*pace+drift*(2.46+3.1*pace)+.33*t)*abs(jet.z);
      float spin=seed+t*jet.w;
      float c=cos(spin),s=sin(spin);
      corner=mat2(c,s,-s,c)*position.xy*width;
      weight*=.129*smoothstep(0.,.03,t)*pow(1.-age,1.71);
    }
    coord=uv*2.-1.;
    clearance=lift+dot(viewMatrix[1].xy,corner);
    centre.xy+=corner;
    pattern=vec3(seed,t,jet.x);
    tint=vec4(mix(vec3(.28,.35,.396),vec3(.47,.54,.62),smoothstep(.13,1.04,lift)),weight);
    #ifdef CITY_SPRAY
      // Mist behind a slowing car catches its rear lamps briefly.
      if(night)tint.rgb*=vec3(.24,.29,.35);
      if(jet.z<0.)tint.rgb+=vec3(.42,.011,.004)*(1.-smoothstep(.02,.23,t));
    #endif
    gl_Position=projectionMatrix*centre;
  }
`
const fragmentShader=`
  uniform sampler2D grit;
  varying vec2 coord;
  varying vec4 tint;
  varying vec3 pattern;
  varying float clearance;
  void main(){
    float r2=dot(coord,coord);
    if(clearance<0.||r2>1.||tint.a<.001)discard;
    vec4 color=tint;
    if(pattern.z>0.){
      color.rgb=vec3(.86,.93,1.);
      color.a*=1.-smoothstep(.15,1.,r2);
    }else{
      vec2 p=coord*.064+vec2(pattern.x,pattern.y*.051);
      float grain=texture2D(grit,p).r+.47*texture2D(grit,p*2.39+pattern.y*.09).g;
      color.a*=(1.-smoothstep(.035,1.,r2))*smoothstep(0.,.14,clearance);
      color.a*=clamp(.14+1.26*grain,.16,1.);
    }
    gl_FragColor=color;
    #include <colorspace_fragment>
  }
`

export function tireSpray(scene,grit,tunnel=true,title='Monaco',city=null){
  const clock={value:0}
  const sources=new Map()
  let mesh,buffer,player,prevX,prevZ,frame=0,cursor=0,count=0,last=0,step=0,seed=731
  function random(){
    seed=(Math.imul(1664525,seed)+1013904223)>>>0
    return seed/4294967296
  }
  function prepare(){
    const quad=new T.PlaneGeometry()
    const geo=new T.InstancedBufferGeometry()
    geo.setIndex(quad.index)
    for(const key of ['position','uv'])geo.setAttribute(key,quad.attributes[key])
    buffer=new T.InstancedInterleavedBuffer(new Float32Array(capacity*stride),stride)
    buffer.setUsage(T.DynamicDrawUsage)
    for(const [i,key] of ['start','flow','slope','jet'].entries()){
      geo.setAttribute(key,new T.InterleavedBufferAttribute(buffer,4,4*i))
    }
    const material=new T.ShaderMaterial({vertexShader,fragmentShader,depthWrite:false,
      transparent:true,defines:city?{CITY_SPRAY:1}:{},
      uniforms:{clock,grit:{value:grit},night:city?.night??{value:false}}})
    mesh=new T.Mesh(geo,material)
    mesh.name=title+' · tire spray'
    mesh.frustumCulled=false
    mesh.renderOrder=3
    scene.add(mesh)
  }
  function clear(){
    sources.clear()
    player=null
    count=cursor=last=clock.value=0
    seed=731
    if(mesh){
      mesh.visible=false
      mesh.geometry.instanceCount=0
    }
  }
  function emit(car,ride=car.suspension){
    const {x,z,yaw,speed}=car
    const distance=(player.x-x)**2+(player.z-z)**2
    if(distance>100**2||speed<2.5||!ride.road)return
    // Water carried on the tread runs off after crossing the portal.
    const station=ride.road.s??0
    const cover=city?1-city.shelter(car):!tunnel?1:1-T.MathUtils.smoothstep(station,1510,1545)*(1-T.MathUtils.smoothstep(station,1787,1800))
    if(cover<=0)return
    let source=sources.get(car)
    if(!source){
      source={fraction:[0,.25,.5,.75],serial:[0,1,2,3]}
      sources.set(car,source)
    }
    source.frame=frame
    const c=Math.cos(yaw),s=Math.sin(yaw),pace=Math.min(1,speed/48)
    const vx=car.vx??-s*speed,vz=car.vz??-c*speed
    const pressure=cover*T.MathUtils.smoothstep(speed,2.5,16)*(.48+.52*pace)
    const near=distance<28**2
    for(let i=0;i<4;i++){
      if(!ride.normal[i])continue
      const front=i<2,side=i%2?-1:1
      const rate=Math.min(122,4*speed)*(front?.68:1)*(near?1:.43)
      source.fraction[i]+=step*rate
      const {across,along}=ride.centers[i]
      const contact=ride.contacts[i],road=contact??ride.road
      const gx=(road.grade||0)*road.nz,gz=-(road.grade||0)*road.nx
      while(source.fraction[i]>=1){
        // Distribute emissions along the wheel path even at low frame rates.
        source.fraction[i]--
        const lag=source.fraction[i]/rate
        const drop=near&&source.serial[i]++%2===0
        const edge=across+.24*(random()-.5)
        const dx=c*edge-s*along-vx*lag,dz=-s*edge-c*along-vz*lag
        const base=contact?.baseY??ride.road.baseY+gx*dx+gz*dz
        const fan=side*(random()-.08)*(drop?4.6:2.4)*(1+pace)
        const lift=(drop?1.65:1.04)*(.72+2.97*pace)*(.54+.8*random())
        const carry=drop?-.21*random():.19+.24*random()
        const a=buffer.array,j=cursor*stride
        a[j]=x+dx;a[j+1]=base+(contact?.height??0);a[j+2]=z+dz;a[j+3]=clock.value-lag
        a[j+4]=vx*carry+c*fan;a[j+5]=lift;a[j+6]=vz*carry-s*fan
        a[j+7]=drop?.21+.15*random():.79+.38*random()
        a[j+8]=gx;a[j+9]=gz;a[j+10]=pace;a[j+11]=random()*6.28
        a[j+12]=+drop;a[j+13]=pressure*(front?.49:1)*(near?1:1.17)
        a[j+14]=(.78+.48*random())*(city&&car.braking&&!front?-1:1)
        a[j+15]=side*(.8+1.9*random())
        cursor=(cursor+1)%capacity
        if(count<capacity)count++
      }
    }
  }
  return {
    // Link the spray shader with the other wet-weather programs before
    // the first launch. Do not advance any source or create a visible drop.
    warm(){
      if(!mesh)prepare()
      mesh.geometry.instanceCount=0
      mesh.visible=true
    },
    update(car,dt,rivals){
      if(!car.wetness){if(player)clear();return}
      // A replay seek or a reset starts a new trail, even while paused.
      if(car!==player||(car.x-prevX)**2+(car.z-prevZ)**2>(1+dt*130)**2)clear()
      player=car
      prevX=car.x;prevZ=car.z
      if(dt<=0)return
      if(!mesh)prepare()
      step=Math.min(.25,dt)
      clock.value+=dt
      frame++
      const first=cursor
      // City driving already renders the local driver's tire plume.
      if(!city)emit(player)
      rivals?.forEachSolid?.(emit)
      for(const [key,source] of sources)if(source.frame!==frame)sources.delete(key)
      if(cursor!==first){
        last=clock.value
        buffer.clearUpdateRanges()
        const end=cursor<first?capacity:cursor
        buffer.addUpdateRange(first*stride,(end-first)*stride)
        if(cursor<first&&cursor)buffer.addUpdateRange(0,cursor*stride)
        buffer.needsUpdate=true
      }
      if(clock.value-last>1.2)count=cursor=0
      mesh.geometry.instanceCount=count
      mesh.visible=count>0
    },
    clear,
    dispose(){
      clear()
      if(!mesh)return
      mesh.removeFromParent()
      mesh.geometry.dispose()
      mesh.material.dispose()
    }
  }
}

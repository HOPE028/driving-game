import * as T from 'three'
import {searchlight} from './gotham-searchlight.js'

const {clamp}=T.MathUtils
// The bar, fasteners, LED cells, bumper guard and grille inserts share
// one draw. The measured roof crown is below the nominal vehicle height.
function equipment(spec,uniforms){
  const utility=spec.id==='suv',plain=spec.id!=='family-sedan'&&!utility
  const top=utility?1.697:plain?spec.height-.04:1.48
  const end=utility?2.318:spec.id==='family-sedan'?2.406:spec.length/2
  const nose=utility?.688:.571
  const tail=utility?1.334:1.018,back=plain?end:utility?2.242:2.384
  const positions=[],zones=[],bulbs=[]
  const cube=new T.BoxGeometry().toNonIndexed()
  const p=cube.attributes.position
  function box(x,y,z,w,h,l,channel=0){
    for(let i=0;i<p.count;i++){
      positions.push(x+w*p.getX(i),y+h*p.getY(i),z+l*p.getZ(i))
      zones.push(channel)
    }
  }
  if(spec.patrol){
    // The Crown Vic already has a full-width mounting rail and guard.
    // Fit the emitters inside the two faces of that rail.
    for(const k of [-1,1]){
      for(let i=0;i<5;i++)box(k*(.15+.089*i),1.511,.19,.083,.053,.195,k)
      box(k*.566,1.511,.19,.032,.053,.16,k)
      box(k*.217,.64,-2.494,.129,.049,.04,k)
      box(k*.35,.94,2.302,.169,.041,.071,k)
      bulbs.push([k*.398,1.517,.071,k,.956],[k*.398,1.517,.309,k,.879],
        [k*.217,.64,-2.518,k,.5],[k*.35,.94,2.359,k,.46])
    }
  }else if(spec.coach){
    const fire=spec.service==='fire'
    const roof=fire?2.79:2.574,front=fire?-3.60:-1.38
    const rear=fire?3.997:3.25,back=fire?2.43:2.576
    for(const k of [-1,1]){
      if(fire){
        for(let i=0;i<6;i++)box(k*(.338+.114*i),roof,front,.107,.09,.222,k)
        bulbs.push([k*.63,roof,front-.12,k,1.07])
      }else{
        box(k*.932,roof,front,.277,.202,.052,k)
        box(k*.404,2.64,front,.295,.102,.052,-k)
        bulbs.push([k*.932,roof,front-.053,k,.9],[k*.404,2.64,front-.053,-k,.75])
      }
      const x=fire?1.22:1.173
      for(const dir of [-1,1]){
        const z=dir>0?rear-.358:fire?-.061:-1.033
        box(k*x,back,z,.066,.162,.257,dir*k)
        bulbs.push([k*(x+.045),back,z,dir*k,.64])
      }
      box(k*.933,back,rear,.238,.153,.067,k)
      box(k*.927,back-.219,rear,.251,.161,.067,-k)
      bulbs.push([k*.933,back,rear+.053,k,.84],[k*.927,back-.219,rear+.053,-k,.65])
    }
  }else if(spec.service){
    const fire=spec.service==='fire',w=spec.width*.5,l=spec.length*.5
    const roof=fire?3.066:2.492,back=fire?2.736:2.798
    const wind=-l+(fire?.83:1.82)
    box(0,roof-.036,wind,1.845,.052,.27)
    box(0,roof+.062,wind,1.83,.024,.27)
    for(const k of [-1,1]){
      // Forward bar, grille flashers, side repeaters and rear modules
      // sit on their own actual mounting surfaces.
      for(let j=0;j<7;j++)box(k*(.228+j*.103),roof+.011,wind,.097,.086,.254,k)
      box(k*.425,1.036,-l+.006,.173,.069,.031,k)
      box(k*(w-.188),back,l-.046,.245,.14,.106,k)
      box(k*(w-.112),1.369,l-.025,.144,.154,.087,-k)
      bulbs.push([k*.586,roof+.029,wind-.136,k,1.09],[k*.425,1.036,-l-.014,k,.57],
        [k*(w-.188),back,l+.016,k,.831],[k*(w-.112),1.369,l+.026,-k,.572])
      for(const u of [-1,1]){
        const z=u>0?l-.39:-l+(fire?3.78:2.964)
        box(k*w,back-.045,z,.096,.154,.282)
        box(k*(w+.054),back-.045,z,.028,.12,.238,k*u)
        bulbs.push([k*(w+.075),back-.045,z,k*u,.71])
      }
    }
  }else if(plain){
    // A low profile interceptor carries strobes in its grille and on
    // the rear deck. The sedan and SUV carry full roof light bars.
    for(const s of [-1,1]){
      box(s*.285,.612,-end-.01,.157,.044,.023,s)
      box(s*.34,.9,back,.16,.03,.04,s)
      bulbs.push([s*.285,.612,-end-.034,s,.71],[s*.34,.9,back+.009,s,.52])
    }
  }else{
    box(0,top,.025,1.26,.033,.245)
    box(0,top+.082,.025,1.26,.019,.23)
    box(0,top+.046,.025,1.245,.071,.214,.16)
    box(0,nose+.12,-end,.926,.046,.071)
    box(0,nose-.16,-end,.926,.061,.071)
    for(const s of [-1,1]){
      box(s*.45,top-.052,.025,.084,.105,.166)
      box(s*.354,nose-.024,-end-.014,.049,.51,.082)
      box(s*.353,nose+.057,-end-.056,.028,.158,.012,.38)
      for(let i=0;i<6;i++)box(s*(.146+.085*i),top+.05,.025,.076,.058,.22,s)
      box(s*.609,top+.05,.025,.03,.057,.161,s)
      box(s*.247,nose+.049,-end-.036,.147,.039,.031,s)
      box(s*.336,tail,back,.176,.035,.075,s)
      bulbs.push([s*.434,top+.05,.025,s,1],[s*.247,nose+.05,-end-.065,s,.42],
        [s*.336,tail,back+.04,s,.48])
    }
  }
  cube.dispose()
  const geo=new T.BufferGeometry()
  geo.setAttribute('position',new T.Float32BufferAttribute(positions,3))
  geo.setAttribute('zone',new T.Float32BufferAttribute(zones,1))
  geo.computeVertexNormals()
  const mesh=new T.Mesh(geo,new T.ShaderMaterial({
    uniforms,
    vertexShader:`
      attribute float zone;
      varying float section,face;
      void main(){
        section=zone;
        face=.57+.43*normal.y;
        gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
      }`,
    fragmentShader:`
      uniform vec2 warning;
      uniform vec3 secondary;
      varying float section,face;
      void main(){
        vec3 tint=vec3(.036,.049,.066)*face+vec3(.29,.33,.39)*section*section*face;
        if(abs(section)>.5){
          float energy=section<0.?warning.x:warning.y;
          vec3 lens=section<0.?vec3(1.,.012,.019):secondary;
          tint=lens*(.16+energy*4.4)+vec3(.34)*energy*energy;
        }
        gl_FragColor=vec4(tint,1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`
  }))
  mesh.name='Gotham · patrol equipment'
  mesh.matrixAutoUpdate=false
  mesh.add(halos(bulbs,uniforms))
  return mesh
}

// Camera-facing glow around each light. The surface of a passing car
// or a building can still occlude the source in the depth buffer.
function halos(bulbs,uniforms){
  const centers=[],corners=[],codes=[]
  for(const [x,y,z,channel,scale] of bulbs){
    for(const [u,v] of [[-1,-1],[1,-1],[1,1],[-1,-1],[1,1],[-1,1]]){
      centers.push(x,y,z)
      corners.push(u,v)
      codes.push(channel,scale)
    }
  }
  const geo=new T.BufferGeometry()
  geo.setAttribute('position',new T.Float32BufferAttribute(centers,3))
  geo.setAttribute('corner',new T.Float32BufferAttribute(corners,2))
  geo.setAttribute('code',new T.Float32BufferAttribute(codes,2))
  const mesh=new T.Mesh(geo,new T.ShaderMaterial({
    uniforms,transparent:true,blending:T.AdditiveBlending,depthWrite:false,
    vertexShader:`
      attribute vec2 corner,code;
      varying vec2 uv0;
      varying float energy;
      varying vec3 lens;
      uniform vec2 warning;
      uniform vec3 secondary;
      void main(){
        vec4 p=modelViewMatrix*vec4(position,1.);
        float d=length(p.xyz);
        uv0=corner;
        p.z+=.178;
        float radius=code.y*min(3.8,1.12+d*.017);
        p.xy+=corner*vec2(1.54,1.)*radius;
        float glow=code.x<0.?warning.x:warning.y;
        energy=glow*(1.-smoothstep(100.,288.,d));
        lens=code.x==0.?vec3(1.,.62,.22):code.x<0.?vec3(1.,.034,.075):secondary;
        gl_Position=projectionMatrix*p;
      }`,
    fragmentShader:`
      varying vec2 uv0;
      varying float energy;
      varying vec3 lens;
      void main(){
        vec2 q=uv0*vec2(1.54,1.);
        float r=dot(q,q);
        float fog=exp(-5.1*r)*.29;
        float core=exp(-111.*r);
        float line=exp(-87.*abs(q.y)-2.1*q.x*q.x)*.31;
        gl_FragColor=vec4(lens+core*.24,(fog+line+core)*energy);
      }`
  }))
  mesh.frustumCulled=false
  mesh.name='Gotham · emergency lights'
  return mesh
}

export function emergencyLights(root,reflected,lighting,incidents,reduced){
  const {cruiserA,cruiserB,cruiserC,rescueA,rescueB,lightCycle,reportLight}=searchlight(lighting.map)
  const beacons=[cruiserA.value,cruiserB.value,cruiserC.value]
  const rescue=[rescueA.value,rescueB.value]
  const fleet=incidents.patrolCars.concat(incidents.responders?.services??[])
  const bars=new Map(fleet.map(spec=>{
    const warning={value:new T.Vector2()}
    const secondary={value:spec.service==='fire'?new T.Vector3(1,.368,.043):
      spec.service?new T.Vector3(.817,.934,1):new T.Vector3(.024,.197,1)}
    const mesh=equipment(spec,{warning,secondary})
    mesh.visible=false
    root.add(mesh)
    // Both wet and direct passes use the very same lamp phase.
    const mirror=reflected&&mesh.clone()
    if(mirror)reflected.add(mirror)
    return [spec,{mesh,mirror,warning}]
  }))
  const blast={value:new T.Vector2()}
  const flash=halos([[0,0,0,0,.394]],{warning:blast,secondary:{value:new T.Vector3()}})
  flash.visible=false
  root.add(flash)
  return {
    begin(){
      for(const {mesh,mirror} of bars.values()){
        mesh.visible=false
        if(mirror)mirror.visible=false
      }
    },
    write(car,matrix,wet){
      const {mesh,mirror}=bars.get(car.spec)
      mesh.matrix.copy(matrix)
      mesh.matrixWorldNeedsUpdate=mesh.visible=true
      mesh.updateMatrixWorld(true)
      if(mirror&&wet){
        mirror.matrix.copy(matrix)
        mirror.matrixWorldNeedsUpdate=mirror.visible=true
        mirror.updateMatrixWorld(true)
      }
    },
    update(time,fraction){
      lightCycle.value.set(0,0,0,0)
      for(let i=0;i<beacons.length;i++){
        const beacon=beacons[i],car=incidents.units[i+1]
        if(!car){beacon.w=0;continue}
        const {warning}=bars.get(car.spec)
        const phase=time*9.1+i*(Math.PI+.78*Math.sin(time*1.42))
        const wave=reduced?0:Math.tanh(2.28*Math.sin(phase))
        const strength=reduced?.44:.52-.15*Math.cos(time*3.7+i)
        warning.value.set(strength*(1-wave),strength*(1+wave))
        if(i<2){
          lightCycle.value.setComponent(i*2,warning.value.x)
          lightCycle.value.setComponent(i*2+1,warning.value.y)
        }
        const {lerp}=T.MathUtils
        beacon.set(lerp(car.prevX,car.x,fraction),car.groundY+car.lift+car.spec.height,
          lerp(car.prevZ,car.z,fraction),reduced?.54:1)
      }
      for(let i=0;i<rescue.length;i++){
        const beacon=rescue[i],car=incidents.responders?.units[i]
        if(!car){beacon.w=0;continue}
        const {warning}=bars.get(car.spec)
        const wave=reduced?0:Math.tanh(2.2*Math.sin(time*(car.response==='fire'?7.7:10.13)))
        const strength=car.returning?.096:reduced?.35:.59
        warning.value.set(strength*(1-wave),strength*(1+wave))
        const {lerp}=T.MathUtils
        beacon.set(lerp(car.prevX,car.x,fraction),car.groundY+car.lift+2.8,
          lerp(car.prevZ,car.z,fraction),strength*(1.32-.91*wave))
      }
      const shot=incidents.shot
      flash.visible=!!shot&&!reduced&&time-shot.time<.072
      if(flash.visible){
        const power=clamp(1-(time-shot.time)/.072,0,1)
        flash.position.set(shot.x,shot.y,shot.z)
        blast.value.set(0,power*2.8)
        reportLight.value.set(shot.x,shot.y,shot.z,power)
      }else reportLight.value.w=0
    },
    dispose(){
      cruiserA.value.w=cruiserB.value.w=cruiserC.value.w=reportLight.value.w=rescueA.value.w=rescueB.value.w=0
      for(const {mirror} of bars.values())mirror?.removeFromParent()
    }
  }
}

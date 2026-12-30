import * as T from 'three'
import {searchlight} from './gotham-searchlight.js'

const {clamp}=T.MathUtils
// The bar, fasteners, LED cells, bumper guard and grille inserts share
// one draw. The measured roof crown is below the nominal vehicle height.
function equipment(spec,uniforms){
  const utility=spec.id==='suv'
  const top=utility?1.697:spec.id==='family-sedan'?1.48:spec.height+.04
  const end=utility?2.318:spec.id==='family-sedan'?2.406:spec.length/2
  const nose=utility?.688:.571
  const tail=utility?1.334:1.018,back=utility?2.242:2.384
  const positions=[],zones=[],bulbs=[]
  const cube=new T.BoxGeometry().toNonIndexed()
  const p=cube.attributes.position
  function box(x,y,z,w,h,l,channel=0){
    for(let i=0;i<p.count;i++){
      positions.push(x+w*p.getX(i),y+h*p.getY(i),z+l*p.getZ(i))
      zones.push(channel)
    }
  }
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
      varying float section,face;
      void main(){
        vec3 tint=vec3(.036,.049,.066)*face+vec3(.29,.33,.39)*section*section*face;
        if(abs(section)>.5){
          float energy=section<0.?warning.x:warning.y;
          vec3 lens=section<0.?vec3(1.,.012,.019):vec3(.018,.165,1.);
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
      void main(){
        vec4 p=modelViewMatrix*vec4(position,1.);
        float d=length(p.xyz);
        uv0=corner;
        p.z+=.178;
        float radius=code.y*min(3.8,1.12+d*.017);
        p.xy+=corner*vec2(1.54,1.)*radius;
        float glow=code.x<0.?warning.x:warning.y;
        energy=glow*(1.-smoothstep(100.,288.,d));
        lens=code.x==0.?vec3(1.,.62,.22):code.x<0.?vec3(1.,.034,.075):vec3(.036,.28,1.);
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
  const {cruiserA,cruiserB,lightCycle,reportLight}=searchlight(lighting.map)
  const bars=incidents.fleet.slice(1).map((spec,i)=>{
    const warning={value:new T.Vector2()}
    const mesh=equipment(spec,{warning})
    mesh.visible=false
    root.add(mesh)
    // Both wet and direct passes use the very same lamp phase.
    const mirror=reflected&&mesh.clone()
    if(mirror)reflected.add(mirror)
    return {mesh,mirror,warning,beacon:i?cruiserB.value:cruiserA.value}
  })
  const blast={value:new T.Vector2()}
  const flash=halos([[0,0,0,0,.77]],{warning:blast})
  flash.visible=false
  root.add(flash)
  return {
    begin(){
      for(const {mesh,mirror} of bars){
        mesh.visible=false
        if(mirror)mirror.visible=false
      }
    },
    write(car,matrix,wet){
      const {mesh,mirror}=bars[car.unit-1]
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
      for(const [i,{warning,beacon}] of bars.entries()){
        const car=incidents.units[i+1]
        if(!car){beacon.w=0;continue}
        const phase=time*9.1+i*(Math.PI+.78*Math.sin(time*1.42))
        const wave=reduced?0:Math.tanh(2.28*Math.sin(phase))
        const strength=reduced?.44:.52-.15*Math.cos(time*3.7+i)
        warning.value.set(strength*(1-wave),strength*(1+wave))
        const {lerp}=T.MathUtils
        beacon.set(lerp(car.prevX,car.x,fraction),car.groundY+car.lift+car.spec.height,
          lerp(car.prevZ,car.z,fraction),reduced?.54:1)
      }
      const [a,b]=bars
      lightCycle.value.set(a.warning.value.x,a.warning.value.y,b.warning.value.x,b.warning.value.y)
      const shot=incidents.shot
      flash.visible=!!shot&&!reduced&&time-shot.time<.104
      if(flash.visible){
        const power=clamp(1-(time-shot.time)/.104,0,1)
        flash.position.set(shot.x,shot.y,shot.z)
        blast.value.set(0,power*2.8)
        reportLight.value.set(shot.x,shot.y,shot.z,power)
      }else reportLight.value.w=0
    },
    dispose(){
      cruiserA.value.w=cruiserB.value.w=reportLight.value.w=0
      for(const {mirror} of bars)mirror?.removeFromParent()
    }
  }
}

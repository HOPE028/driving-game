import * as T from 'three'
import {streetLoader} from './gotham-models.js'
import {airframe,helicopterBody,positionLights} from './gotham-airframe.js'
import {searchlight} from './gotham-searchlight.js'
import {patrolPlan} from './gotham-patrols.js'

// Integrate a soft shaft across the visible chord of the cone. Both
// ends are world-space and ordinary depth testing hides it behind towers.
function spotlight(root,map){
  const {patrolLens,patrolAxis}=searchlight(map)
  const geometry=new T.ConeGeometry(1,1,28,1,true).translate(0,-.5,0)
  const material=new T.ShaderMaterial({
    uniforms:{patrolLens,patrolAxis},transparent:true,depthWrite:false,blending:T.AdditiveBlending,
    vertexShader:`
      varying vec3 point;
      void main(){
        vec4 p=modelMatrix*vec4(position,1.);
        point=p.xyz;
        gl_Position=projectionMatrix*viewMatrix*p;
      }`,
    fragmentShader:`
      uniform vec4 patrolLens,patrolAxis;
      varying vec3 point;
      void main(){
        vec3 ray=normalize(point-cameraPosition);
        vec3 normal=cross(patrolAxis.xyz,ray);
        float crossSection=max(.01,length(normal));
        float d=length(point-patrolLens.xyz);
        float r=abs(dot(normal,point-patrolLens.xyz))/(crossSection*max(.01,d*patrolAxis.w));
        float shade=(1.-smoothstep(.12,1.,r))*(.34+.66*exp(-3.8*r*r));
        float strength=.079*shade/(.64+.018*d);
        strength*=min(1.64,1./crossSection)*(1.-smoothstep(152.,433.,distance(cameraPosition,point)));
        strength*=smoothstep(patrolLens.w-.19,patrolLens.w+.62,point.y);
        gl_FragColor=vec4(.67,.83,1.,strength);
      }`
  })
  const mesh=new T.Mesh(geometry,material)
  mesh.name='Gotham · patrol searchlight'
  // A gimballed lens under the nose follows the same target as the
  // shaft. Its housing occludes the light when viewed from above.
  const pod=new T.Mesh(new T.SphereGeometry(.221,18,12),new T.ShaderMaterial({
    vertexShader:`
      varying vec3 axis;
      void main(){
        axis=normal;
        gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
      }`,
    fragmentShader:`
      varying vec3 axis;
      void main(){
        float lat=normalize(axis).y;
        vec3 paint=vec3(.038,.057,.091)*(.88+.68*lat);
        if(abs(lat)<.059||abs(lat+.63)<.056)paint=vec3(.25,.32,.37);
        if(lat<-.72)paint=vec3(1.7,2.5,3.2)*(.65+.35*step(-.97,lat));
        gl_FragColor=vec4(paint,1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`
  }))
  pod.name='Gotham · searchlight gimbal'
  root.add(mesh,pod)
  const down=new T.Vector3(0,-1,0),lens=new T.Vector3(),direction=new T.Vector3()
  return (craft,flight)=>{
    mesh.visible=pod.visible=craft.visible
    if(!mesh.visible){
      patrolLens.value.w=1e5
      return
    }
    lens.set(0,.46,1.3).applyQuaternion(craft.quaternion).add(craft.position)
    const {aimX,aimY,aimZ}=flight
    direction.set(aimX,aimY,aimZ).sub(lens)
    const distance=direction.length(),angle=Math.min(.166,6.5/distance)
    direction.normalize()
    patrolLens.value.set(lens.x,lens.y,lens.z,aimY)
    patrolAxis.value.set(direction.x,direction.y,direction.z,angle)
    mesh.position.copy(lens)
    mesh.quaternion.setFromUnitVectors(down,direction)
    pod.position.copy(lens)
    pod.quaternion.copy(mesh.quaternion)
    const depth=distance*(1+angle/Math.max(.15,-direction.y))
    mesh.scale.set(angle*depth,depth,angle*depth)
  }
}

// A blurred exposure between the hard blade silhouettes, seen from
// the underside on a passing bank. The tail rotor uses its own axis.
function blades(uniforms){
  const disc=new T.Mesh(new T.CircleGeometry(4.54,48),new T.ShaderMaterial({
    uniforms,side:T.DoubleSide,transparent:true,depthWrite:false,
    vertexShader:`
      varying vec2 point;
      void main(){
        point=uv*2.-1.;
        gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
      }`,
    fragmentShader:`
      uniform float revolution;
      varying vec2 point;
      void main(){
        float r=length(point);
        float sweep=fract((atan(point.y,point.x)-revolution)*.477465);
        float a=(.064+.17*pow(sweep,2.))*(1.-smoothstep(.91,1.,r))*smoothstep(.1,.3,r);
        gl_FragColor=vec4(.043,.058,.083,a);
        #include <colorspace_fragment>
      }`
  }))
  disc.rotation.x=Math.PI/2
  disc.position.set(0,2.98,-.12)
  return disc
}

function helicopter(root,geometry,layout,spawn,news,probe,beam){
  const uniforms={beacon:{value:0},flash:{value:0},revolution:{value:0}}
  const group=new T.Group()
  group.name=news?'Gotham · channel 8':'Gotham · air patrol'
  group.add(helicopterBody(geometry,uniforms,news,probe),positionLights(uniforms,news),blades(uniforms))
  root.add(group)
  const plan=position=>patrolPlan(layout,position,news,Math.random)
  let start=0,flight=plan(spawn),anchor=spawn,previous=0,retry=0
  let hold=0,siren=0
  return (time,car,incidents)=>{
    const dt=Math.min(.25,Math.max(0,time-previous))
    const dist=(car.x-anchor.x)**2+(car.z-anchor.z)**2
    const out=(car.x-group.position.x)**2+(car.z-group.position.z)**2>850**2
    if(time<previous){
      flight=plan(spawn)
      start=retry=hold=siren=0
      anchor=spawn
    }else if(time>=retry&&(!flight||dist>1024**2&&out)){
      const next=plan(car)
      const entry=next?.(0)
      // Rebase only beyond the old patrol area, with both the rotor
      // and the landing spot of the searchlight outside the camera.
      if(entry&&!incidents?.inView?.(entry,10)&&
          (news||!incidents?.inView?.({x:entry.aimX,y:entry.aimY,z:entry.aimZ},8))){
        flight=next
        anchor={x:car.x,z:car.z}
        start=time
        hold=siren=0
      }
      retry=time+2
    }
    // Slow into an orbit as ground units approach. Change the patrol
    // clock continuously, so neither the hull nor its sound jumps.
    const target=!news&&incidents?.units[0]
    const attending=target?.loose&&time-target.struckAt<12
    const active=target&&(attending||!target.loose&&target.speed>2)&&Math.hypot(car.x-target.x,car.z-target.z)<278
    const range=active?Math.hypot(target.x-group.position.x,target.z-group.position.z):Infinity
    const orbit=Math.max(0,Math.min(1,(104-range)/55))
    hold+=(orbit*.79-hold)*(1-Math.exp(-dt*1.6))
    siren+=((attending?.24:1)*Math.max(0,Math.min(1,(308-range)/108))-siren)*(1-Math.exp(-dt*2.3))
    start=Math.min(time,start+hold*dt)
    previous=time
    const path=flight?.(time-start)
    if(path){
      path.vx*=1-hold
      path.vz*=1-hold
      path.siren=siren
      if(target){
        const range=Math.hypot(target.x-path.x,target.z-path.z)
        const focus=Math.min(1,hold*1.32)*Math.max(0,Math.min(1,(96-range)/53))
        path.aimX+=(target.x-path.aimX)*focus
        path.aimZ+=(target.z-path.aimZ)*focus
        path.aimY+=(target.groundY-path.aimY)*focus
      }
      group.position.set(path.x,path.y,path.z)
      group.rotation.set(path.pitch,path.yaw,path.bank,'YXZ')
    }
    group.visible=!!path&&(car.x-path.x)**2+(car.z-path.z)**2<880**2
    beam?.(group,path)
    const s=time+(news?.39:0)
    uniforms.revolution.value=(s*(news?40.3:38.6))%(20*Math.PI)
    uniforms.beacon.value=.175+.825*Math.pow(.5+.5*Math.sin(s*6.2),6)
    uniforms.flash.value=s%1.37<.093?1:.032
    return path
  }
}

export async function loadHelicopters(){
  const {scene}=await streetLoader().loadAsync('./models/gotham/light-helicopter.glb')
  const geometry=airframe(scene)
  return (root,city,spawn,lighting)=>{
    const patrol=helicopter(root,geometry,city,spawn,false,lighting.probe,spotlight(root,lighting.map))
    const news=helicopter(root,geometry,city,spawn,true,lighting.probe)
    return {
      update(time,car,incidents){
        this.near=patrol(time,car,incidents)
        news(time,car,incidents)
      }
    }
  }
}

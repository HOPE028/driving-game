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
  root.add(mesh)
  const down=new T.Vector3(0,-1,0),lens=new T.Vector3(),direction=new T.Vector3()
  return (craft,flight)=>{
    mesh.visible=craft.visible
    if(!mesh.visible){
      patrolLens.value.w=1e5
      return
    }
    lens.set(0,.6,1.3).applyQuaternion(craft.quaternion).add(craft.position)
    const {aimX,aimY,aimZ}=flight
    direction.set(aimX,aimY,aimZ).sub(lens)
    const distance=direction.length(),angle=Math.min(.166,6.5/distance)
    direction.normalize()
    patrolLens.value.set(lens.x,lens.y,lens.z,aimY)
    patrolAxis.value.set(direction.x,direction.y,direction.z,angle)
    mesh.position.copy(lens)
    mesh.quaternion.setFromUnitVectors(down,direction)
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

function helicopter(root,geometry,layout,spawn,news,beam){
  const uniforms={beacon:{value:0},flash:{value:0},revolution:{value:0}}
  const group=new T.Group()
  group.name=news?'Gotham · channel 8':'Gotham · air patrol'
  group.add(helicopterBody(geometry,uniforms,news),positionLights(uniforms,news),blades(uniforms))
  root.add(group)
  let start=0,flight=patrolPlan(layout,spawn,news),anchor=spawn,previous=0,retry=0
  return (time,car)=>{
    const dist=(car.x-anchor.x)**2+(car.z-anchor.z)**2
    const out=(car.x-group.position.x)**2+(car.z-group.position.z)**2>850**2
    if(time<previous){
      flight=patrolPlan(layout,spawn,news)
      start=retry=0
      anchor=spawn
    }else if(time>=retry&&(!flight||dist>1024**2&&out)){
      const next=patrolPlan(layout,car,news)
      if(next){
        flight=next
        anchor={x:car.x,z:car.z}
        start=time
      }
      retry=time+2
    }
    previous=time
    const path=flight?.(time-start)
    if(path){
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
    const patrol=helicopter(root,geometry,city,spawn,false,spotlight(root,lighting.map))
    const news=helicopter(root,geometry,city,spawn,true)
    return {
      update(time,car){
        this.near=patrol(time,car)
        news(time,car)
      }
    }
  }
}

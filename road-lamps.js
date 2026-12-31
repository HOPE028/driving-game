import {headlampPosition} from './headlights.js'

// Keep the same lamp spacing and overlap in the instanced city pools
// and on roads where the beams are evaluated directly on each surface.
export const lampSpacing=spec=>spec.lamps?.[0][0]??(spec.id?headlampPosition(spec)[0]:spec.width*.35)
export const trafficBeam=`
  float trafficBeam(float x,float depth,float spacing,float reach){
    vec2 dx=x+vec2(-1.,1.)*(spacing+.018*depth);
    vec2 wide=dx/(.76+.24*depth);
    vec2 narrow=dx/(.32+.105*depth);
    float fill=smoothstep(.18,2.6,depth)/(1.+.032*depth*depth);
    float focus=smoothstep(.9,4.8,depth)/(1.+.0038*depth*depth);
    vec2 pair=.35*fill*exp2(-1.6*wide*wide)+.78*focus*exp2(-1.6*narrow*narrow);
    return (pair.x+pair.y)*(1.-smoothstep(.4*reach,reach,depth));
  }
`

// The nearest eight vehicles in Hikari, or the whole race grid.
export const lampLimit=8
export function movingLamps(){
  const lights=new Float32Array(lampLimit*4),axes=new Float32Array(lampLimit*4),grades=new Float32Array(lampLimit)
  const lightCount={value:0}
  return {
    uniforms:{nearLights:{value:lights},lightAxes:{value:axes},lightGrades:{value:grades},lightCount},
    reset(){lightCount.value=0},
    add(spec,braking,x,y,z,yaw,grade){
      if(lightCount.value>=lampLimit)return
      const i=lightCount.value++,j=i*4
      lights[j]=x
      lights[j+1]=y
      lights[j+2]=z
      lights[j+3]=braking?1:.23
      axes[j]=-Math.sin(yaw)
      axes[j+1]=-Math.cos(yaw)
      axes[j+2]=spec.length*.48
      axes[j+3]=lampSpacing(spec)
      grades[i]=grade
    }
  }
}

export const passingLamps=`
  ${trafficBeam}
  uniform vec4 nearLights[${lampLimit}],lightAxes[${lampLimit}];
  uniform float lightGrades[${lampLimit}];
  uniform int lightCount;
  vec3 passingLight(vec3 p,vec3 albedo,float wet){
    vec3 colour=vec3(0.);
    for(int i=0;i<${lampLimit};i++){
      if(i>=lightCount)break;
      vec4 lamp=nearLights[i];
      vec3 delta=p-lamp.xyz;
      if(dot(delta.xz,delta.xz)>39.*39.)continue;
      vec4 axis=lightAxes[i];
      float depth=dot(delta.xz,axis.xy);
      // Follow the ramp under the vehicle and fade across grade changes
      // so lights stay on their own deck at an overpass.
      float height=abs(delta.y-depth*lightGrades[i]);
      if(height>=1.8)continue;
      float deck=1.-smoothstep(.36,1.8,height);
      float across=abs(dot(delta.xz,vec2(-axis.y,axis.x)));
      float s=depth-axis.z;
      if(s>0.){
        float beam=trafficBeam(across,s,axis.w,36.);
        colour+=deck*beam*(albedo/(1.+1.7*albedo)*.83+.009)*vec3(.84,.93,1.);
      }else if(depth< -axis.z){
        float a=depth+axis.z,b=across-axis.w;
        float red=exp2(-a*a*.45-b*b*1.62)*lamp.w*deck*smoothstep(0.,.68,-a);
        colour+=vec3(.36,.014,.007)*red*(.75+wet);
      }
    }
    return colour;
  }
`

// Reuse the interpolated poses that feed wheel spray. A race has at
// most six rivals, so no sort, light objects or extra draws are needed.
export function raceLamps(meshes){
  const batch=movingLamps()
  for(const mesh of [meshes.road,meshes.paint]){
    if(!mesh)continue
    const mat=mesh.material,base=mat.onBeforeCompile,key=mat.customProgramCacheKey()
    mat.userData.nightEmission=(mat.userData.nightEmission??'')+`
      if(lightCount>0)outgoingLight+=passingLight(nightPosition,daylightColor,airLight.w);
    `
    mat.customProgramCacheKey=()=>key+'-grid'
    mat.onBeforeCompile=(shader,renderer)=>{
      base.call(mat,shader,renderer)
      Object.assign(shader.uniforms,batch.uniforms)
      shader.fragmentShader=passingLamps+shader.fragmentShader
    }
  }
  function add(car,ride=car.suspension){
    if(ride.clearance>.28||Math.abs(ride.crashRoll)>.5||Math.abs(ride.crashPitch)>.5)return
    const road=ride.road
    const grade=road?.grade?road.grade*(road.nx*Math.cos(car.yaw)-road.nz*Math.sin(car.yaw)):0
    // Multiplayer poses carry motion only. Their suspension owns the spec.
    batch.add(ride.spec,car.braking,car.x,road?.baseY??0,car.z,car.yaw,grade)
  }
  return rivals=>{
    batch.reset()
    rivals?.forEachSolid(add)
  }
}

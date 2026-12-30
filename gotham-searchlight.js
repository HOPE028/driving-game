import {Vector4} from 'three'

// One world-space cone for the visible shaft and every surface it lights.
// Clip underneath the selected road so an elevated sweep stays on its deck.
export function searchlight(map){
  return map.userData.patrol??={
    patrolLens:{value:new Vector4(0,0,0,0)},patrolAxis:{value:new Vector4(0,-1,0,0)},
    cruiserA:{value:new Vector4(0,0,0,0)},cruiserB:{value:new Vector4(0,0,0,0)},
    lightCycle:{value:new Vector4()},reportLight:{value:new Vector4(0,0,0,0)}
  }
}

export const patrolLight=`
  uniform vec4 patrolLens,patrolAxis;
  uniform vec4 cruiserA,cruiserB,lightCycle,reportLight;
  vec3 warningLight(vec3 point,vec4 beacon,vec2 phase){
    vec3 ray=point-beacon.xyz;
    float d=dot(ray,ray);
    float cone=1.-smoothstep(2.5,5.,abs(ray.y));
    float energy=beacon.w*cone*max(0.,1.-d/220.)/(1.+d*.116);
    return energy*(phase.x*vec3(1.62,.034,.058)+phase.y*vec3(.024,.21,2.37));
  }
  vec3 searchLight(vec3 point){
    vec3 glow=vec3(0.);
    if(cruiserA.w+cruiserB.w>0.){
      glow=warningLight(point,cruiserA,lightCycle.xy)+warningLight(point,cruiserB,lightCycle.zw);
      vec3 flash=point-reportLight.xyz;
      glow+=reportLight.w*vec3(4.,1.96,.64)/(1.+dot(flash,flash));
    }
    vec3 ray=point-patrolLens.xyz;
    if(point.y<patrolLens.w-.6||dot(ray,ray)>150.*150.)return glow;
    float h=dot(ray,patrolAxis.xyz);
    vec3 offset=ray-h*patrolAxis.xyz;
    float radius=max(.11,h*patrolAxis.w);
    float falloff=dot(offset,offset)/(radius*radius);
    float lobe=1.-smoothstep(.4,1.,falloff);
    float stop=smoothstep(-.6,-.03,point.y-patrolLens.w)*smoothstep(.2,1.4,h);
    return glow+vec3(.67,.83,1.)*lobe*stop*(1.65-.64*min(1.,falloff))/(1.+.00046*h*h);
  }
`

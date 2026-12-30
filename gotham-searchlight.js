import {Vector4} from 'three'

// One world-space cone for the visible shaft and every surface it lights.
// Clip underneath the selected road so an elevated sweep stays on its deck.
export function searchlight(map){
  return map.userData.patrol??={
    patrolLens:{value:new Vector4(0,0,0,0)},patrolAxis:{value:new Vector4(0,-1,0,0)}
  }
}

export const patrolLight=`
  uniform vec4 patrolLens,patrolAxis;
  vec3 searchLight(vec3 point){
    vec3 ray=point-patrolLens.xyz;
    if(point.y<patrolLens.w-.6||dot(ray,ray)>150.*150.)return vec3(0.);
    float h=dot(ray,patrolAxis.xyz);
    vec3 offset=ray-h*patrolAxis.xyz;
    float radius=max(.11,h*patrolAxis.w);
    float falloff=dot(offset,offset)/(radius*radius);
    float lobe=1.-smoothstep(.4,1.,falloff);
    float stop=smoothstep(-.6,-.03,point.y-patrolLens.w)*smoothstep(.2,1.4,h);
    return vec3(.67,.83,1.)*lobe*stop*(1.65-.64*min(1.,falloff))/(1.+.00046*h*h);
  }
`

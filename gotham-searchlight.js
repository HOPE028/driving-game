import {Vector4} from 'three'

// One world-space cone for the visible shaft and every surface it lights.
// Clip underneath the selected road so an elevated sweep stays on its deck.
export function searchlight(map){
  return map.userData.patrol??={
    patrolLens:{value:new Vector4(0,0,0,0)},patrolAxis:{value:new Vector4(0,-1,0,0)},
    cruiserA:{value:new Vector4(0,0,0,0)},cruiserB:{value:new Vector4(0,0,0,0)},
    cruiserC:{value:new Vector4(0,0,0,0)},blastLight:{value:new Vector4(0,0,0,0)},
    rescueA:{value:new Vector4(0,0,0,0)},rescueB:{value:new Vector4(0,0,0,0)},
    lightCycle:{value:new Vector4()},reportLight:{value:new Vector4(0,0,0,0)}
  }
}

export const patrolLight=`
  uniform vec4 patrolLens,patrolAxis;
  uniform vec4 cruiserA,cruiserB,cruiserC,lightCycle,reportLight,blastLight,rescueA,rescueB;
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
      if(cruiserC.w>0.)glow+=warningLight(point,cruiserC,lightCycle.xy);
    }
    if(rescueA.w>0.)glow+=warningLight(point,rescueA,vec2(1.,.06));
    if(rescueB.w>0.)glow+=warningLight(point,rescueB,vec2(1.,.06));
    if(reportLight.w>0.){
      vec3 flash=point-reportLight.xyz;
      glow+=reportLight.w*vec3(4.,1.96,.64)/(1.+dot(flash,flash));
    }
    if(blastLight.w>0.){
      vec3 offset=point-blastLight.xyz;
      glow+=blastLight.w*vec3(6.3,1.77,.31)/(1.+dot(offset,offset)*.136);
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

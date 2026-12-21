// Paint transfer stays attached in the local body frame. The garage
// car and instanced traffic use the same wear response at close range.
export const wearNoise=`
  float wearNoise(vec2 p){
    vec2 cell=floor(p),f=fract(p);
    f=f*f*(3.-2.*f);
    vec4 h=dot(cell,vec2(1.,57.))+vec4(0.,1.,57.,58.);
    vec4 n=fract(sin(h)*43758.5453);
    return mix(mix(n.x,n.y,f.x),mix(n.z,n.w,f.x),f.y);
  }
`
export const paintWear=`
  // Broken horizontal streaks of transfer and exposed primer. Model
  // coordinates keep the marks attached across UV seams and cameras.
  if(abrasion>.07){
    float along=bodyPoint.x+.81*bodyPoint.z;
    vec2 p=vec2(along,bodyPoint.y+.031*along);
    float dirt=wearNoise(p*vec2(13.,24.));
    float grain=wearNoise(p*vec2(94.,113.));
    float cut=wearNoise(p*vec2(7.,170.)+dirt*1.4);
    float scratch=smoothstep(.64,.85,cut+.18*(grain-.5));
    float mottling=smoothstep(.39,.69,dirt*.65+grain*.35);
    float scuffed=smoothstep(.07,.7,abrasion)*(.24+.44*mottling+.3*scratch);
    vec3 primer=mix(vec3(.024,.021,.022),vec3(.40,.39,.36),scratch+.16*grain);
    outgoingLight=mix(outgoingLight,primer,scuffed);
  }
`

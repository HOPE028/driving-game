export const fresnel = `
  float filmFresnel(float cosine, float f0) {
    float rim = 1. - clamp(cosine,0.,1.);
    float r2 = rim*rim;
    return f0 + (1.-f0)*r2*r2*rim;
  }
`

// Isotropic GGX with height-correlated Smith masking. Multiply by the
// incident cosine here. The caller supplies the irradiance and visibility.
export const microfacet = fresnel + `
  float directGloss(vec3 n, vec3 v, vec3 l, float roughness, float f0) {
    float nl = clamp(dot(n,l),0.,1.);
    float nv = clamp(dot(n,v),.001,1.);
    vec3 h = (v+l)*inversesqrt(max(.00001,dot(v+l,v+l)));
    float nh = clamp(dot(n,h),0.,1.);
    float a = roughness*roughness;
    float a2 = a*a;
    float d = 1. - nh*nh*(1.-a2);
    float distribution = a2 / (3.14159265*d*d);
    float smithV = nl * sqrt(nv*nv*(1.-a2)+a2);
    float smithL = nv * sqrt(nl*nl*(1.-a2)+a2);
    float visibility = .5 / max(.0001,smithV+smithL);
    return distribution * visibility * filmFresnel(dot(v,h),f0) * nl;
  }
`

// Pigment and metal flakes sit below the transparent coat. Weathering
// scuffs that coat before exposing primer. Fade detail smaller than a pixel
// smoothly, leaving the base material's broad highlight at driving distance.
export const clearFinish = `
  #include <clearcoat_normal_fragment_maps>
  #ifdef USE_CLEARCOAT
    vec2 paintUV = bodyPoint.xz + vec2(.63,-.81)*bodyPoint.y;
    float footprint = length(fwidth(bodyPoint));
    float resolved = 1. - smoothstep(.003,.021,footprint);
    float flakes = 1. - smoothstep(.0008,.005,footprint);
    float worn = smoothstep(.045,.8,abrasion);
    if (resolved > 0.) {
      vec2 cell = paintUV * 42.;
      vec2 grain = vec2(wearNoise(cell),wearNoise(cell+vec2(17.,31.))) - .5;
      vec3 slope = normalMatrix * vec3(grain.x, grain.y, -.57*grain.x+.69*grain.y);
      clearcoatNormal = normalize(clearcoatNormal + slope * (.019*resolved));
      roughnessFactor += .055*resolved*grain.y;
      if (flakes > 0.) {
        float mica = wearNoise(paintUV * 211.);
        float contrast = flakes * (1.-worn) * (mica-.5);
        roughnessFactor -= .13*contrast;
        diffuseColor.rgb *= 1. + .27*contrast;
      }
    }
    roughnessFactor = mix(roughnessFactor,.68,worn);
    metalnessFactor *= 1. - .61*worn;
  #endif
`
export const coatWear = `
  #include <lights_physical_fragment>
  #ifdef USE_CLEARCOAT
    material.clearcoat *= 1. - .78*worn;
    material.clearcoatRoughness = mix(material.clearcoatRoughness,.51,worn);
  #endif
`

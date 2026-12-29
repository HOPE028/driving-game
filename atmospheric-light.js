// Directional single scattering. Work in linear RGB with separate optical
// depths for air molecules and suspended droplets. Phase functions are
// normalised to unit mean over a sphere (the 1/4pi is in the light scale).
const phase = `
  float molecularPhase(float mu) {
    return .75 * (1. + mu * mu);
  }
  float aerosolPhase(float mu, float g) {
    float s = max(.001, 1. + g*g - 2.*g*mu);
    return (1. - g*g) * inversesqrt(s) / s;
  }
`

export const skyScatter = phase + `
  // A curved horizon caps the column length for near-horizontal rays.
  // Three effective wavelengths give blue a shorter mean free path.
  float airMass(float elevation) {
    float h = max(0., elevation);
    return 1. / (h + .025 * exp(-15. * h));
  }
  vec3 skylight(float height, float mu) {
    vec3 molecules = vec3(.047, .109, .258);
    float dust = mix(.038 + .035*(1.-sunDir.y), .265, wet);
    vec3 column = molecules + vec3(dust);
    vec3 extinction = exp(-column * airMass(height));
    vec3 source = exp(-column * airMass(sunDir.y) * .58);
    float forward = aerosolPhase(mu, mix(.77, .53, wet));
    vec3 scattered = (molecules*molecularPhase(mu) + dust*forward) / column;
    vec3 direct = source * scattered * (1. - extinction);
    // Multiple scattering and reflected ground light fill the low sky.
    vec3 diffuse = mix(horizon, haze, wet);
    vec3 upper = mix(zenith, vec3(.13,.174,.22), wet);
    vec3 dome = upper * (.8 + .2*molecularPhase(mu)) +
      direct * mix(.75,.24,wet);
    float rim = exp(-height * mix(7.2,4.6,wet));
    vec3 low = diffuse * (.88 + .12*molecularPhase(mu)) +
      rays * (.055 * forward) * (1.-wet);
    return mix(dome, low, rim);
  }
`

// The map already computes world position for headlamps. Reuse it here so
// the same air lies between the viewer and the landscape in every mirror.
// Retain vFogDepth because distant mountains have their own visibility mask.
export const airFunctions = phase + `
  uniform vec4 airLight;
  uniform vec3 airTint;
`
export const aerialFog = `
  #if defined(USE_FOG) && defined(FOG_EXP2) && !defined(COUNTY_MIST)
    {
      vec3 path = nightPosition - cameraPosition;
      vec3 ray = path * inversesqrt(max(.0001, dot(path,path)));
      float mu = clamp(dot(ray, airLight.xyz), -1., 1.);
      float cloud = airLight.w;
      // Low mist thins above the road. Keep the optical path continuous
      // when an elevated camera looks back down into the valley.
      float height = max(0., .5 * (cameraPosition.y + nightPosition.y));
      float aerosol = exp(-height * .006);
      float range = max(0., vFogDepth * fogDensity);
      float optical = range * (.19 + .81*range);
      vec3 tau = optical * mix(vec3(.72,.92,1.19), vec3(1.), cloud)
        * (.67 + .33*aerosol);
      vec3 transmission = exp(-tau);
      float forward = aerosolPhase(mu, mix(.72,.45,cloud));
      vec3 inscatter = fogColor * mix(.82 + .15*molecularPhase(mu),1.,cloud);
      inscatter += airTint * (.042 * forward * aerosol * (1.-.84*cloud));
      #ifdef GOTHAM_GROUND
        // Carry the skyline glow down to the quays and river mouth.
        if(range>.18)inscatter = mix(inscatter,cityAir(ray,fogColor),smoothstep(.18,.78,range));
      #endif
      gl_FragColor.rgb = gl_FragColor.rgb * transmission + inscatter * (1.-transmission);
    }
  #else
    #include <fog_fragment>
  #endif
`

// The low glow follows the illuminated districts as the driver turns.
// The same radiance is seen through a distant wall's air column, over
// the river and in the sky. Work in metres on both Gotham layouts.
export const gothamAir = `
  vec3 cityAfterglow(vec3 direction) {
    vec2 p = (cameraPosition.xz + direction.xz * 1760.) * .00055;
    vec2 uptown = p - vec2(.41,-1.96);
    vec2 theatre = p - vec2(.12,1.92);
    float offices = 1. / (1. + dot(uptown,uptown));
    float shops = 1. / (1. + dot(theatre,theatre));
    float river = 1. / (1. + dot(p*vec2(1.4,.54),p*vec2(1.4,.54)));
    return vec3(.036,.019,.006)*offices + vec3(.051,.013,.012)*shops +
      vec3(.016,.011,.007)*river;
  }
  vec3 cityAir(vec3 direction, vec3 low) {
    float h = max(0.,direction.y);
    vec3 light = cityAfterglow(direction);
    return mix(vec3(.0015,.003,.014),low,exp(-5.8*h)) +
      light*(.64*exp(-10.*h)+.36*exp(-3.6*h));
  }
`

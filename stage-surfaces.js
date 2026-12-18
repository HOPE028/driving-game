// Peak grip, deformation under steering, rolling resistance in loose material
// and suspension input (metres). Keep the compacted line fast. Deep shoulders
// trade speed and grip for a little more room to recover before the bank.
export const stageSurfaces = {
  dirt: {
    line: { grip: .76, softness: .25, shear: .26, plow: .145, roughness: .008 },
    verge: { grip: .52, softness: .43, shear: .68, plow: .65, roughness: .015 },
  },
  snow: {
    line: { grip: .62, softness: .31, shear: .4, plow: .08, roughness: .005 },
    verge: { grip: .39, softness: .52, shear: .81, plow: .58, roughness: .013 },
  },
}

// Optional tire fitment for any car. Only stage contacts carry a soil profile.
export function tireGrip(spec, road) {
  return road.soil ? road.soil.grip * (spec.surfaceGrip?.[road.surface] ?? 1) : road.grip
}

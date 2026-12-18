// The same compacted surface extends from wall to wall. Peak grip, steering
// deformation, power slip, rolling resistance and suspension input (metres).
export const stageSurfaces = {
  dirt: { grip: .76, softness: .25, shear: .26, plow: .145, roughness: .008 },
  snow: { grip: .62, softness: .31, shear: .4, plow: .08, roughness: .005 },
}

// Optional tire fitment for any car. Only stage contacts carry a soil profile.
export function tireGrip(spec, road) {
  return road.soil ? road.soil.grip * (spec.surfaceGrip?.[road.surface] ?? 1) : road.grip
}

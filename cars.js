// One entry per car, with SI units except hp, rpm and km/h.
// Published US 2024 GT-R NISMO specifications
// https://usa.nissannews.com/en-US/releases/2024-nissan-gt-r-press-kit
// Variable AWD operating range
// https://www.nissanusa.com/content/dam/Nissan/us/manuals-and-guides/gtr/2024/2024-nissan-gtr-owner-manual.pdf#page=273
export const CARS = [
  {
    id: 'r35',
    model: './2023_nissan_gt-r_r35_nismo.glb',
    rig: 'sketchfab-r35',
    // Exhaust lip centers in the chassis frame (+Z forward), in metres.
    exhausts: [
      [-.5685, .3319, -2.2584], [-.7072, .3389, -2.2053],
      [ .5685, .3319, -2.2584], [ .7072, .3389, -2.2053],
    ],
    name: 'Nissan GT-R NISMO',
    chassis: 'R35',
    year: 2024,
    length: 4.69,
    width: 1.895,
    height: 1.369,
    wheelbase: 2.78,
    trackWidth: 1.60,
    massKg: 1754,
    frontWeight: 0.54,
    dragCoefficient: 0.26,
    horsepower: 600,
    powerRpm: 6800,
    torqueNm: 652, // 481 lb-ft
    torqueRpm: [3600, 5600],
    redline: 7100,
    gearRatios: [4.056, 2.301, 1.595, 1.248, 1.001, 0.796],
    reverseRatio: 3.383,
    finalDrive: 3.700, // Rear transaxle. The front 2.937 is paired with transfer gearing.
    frontDriveRange: [0, 0.5],

    // Simulation estimates. A loaded rolling radius of 0.35 m puts sixth
    // gear near 318 km/h at the limiter, before losses.
    topSpeedKph: 315,
    wheelRadius: 0.35,
    idleRpm: 900,
    launchRpm: 3800,
    shiftSeconds: 0.15,
    drivetrainEfficiency: 0.84,
    engineBrakeNm: 115, // Closed-throttle crank drag at redline
    syncInertia: .055, // Effective kg m² left for the clutch after rev matching
    cgHeight: 0.48,
    yawInertia: 2980, // kg m²
    frontalArea: 2.15,
    downforceCoefficient: 0.17,
    tireMu: 1.08,
    brakeMu: 1.25, // Peak longitudinal braking grip on warm, dry pavement
    brakeForceG: 1.44, // Full service pressure before tire limits
    brakeBias: .70, // Front share of commanded brake force
    steeringLock: 0.54,
  },
]

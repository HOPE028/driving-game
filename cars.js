// One entry per car, with SI units except hp, rpm and km/h.
// Sources, conversions and simulation estimates are in VEHICLES.md.
// The two Lamborghinis share the seven-speed single-clutch ISR transaxle.
const isr = {
  transmission: 'ISR', drivetrain: 'AWD', cockpitPitch: -.145,
  gearRatios: [3.909, 2.438, 1.810, 1.458, 1.185, .967, .844],
  reverseRatio: 2.929, finalDrive: 2.867, transferRatio: 1.24,
  wheelbase: 2.70, wheelRadius: .348, frontWheelRadius: .324,
  frontWeight: .43, torqueNm: 720, torqueRpm: [6750, 6750],
  powerRpm: 8500, redline: 8700, idleRpm: 900, launchRpm: 4950,
  engineBrakeNm: 143, syncInertia: .066, steeringLock: .505,
}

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
    displayName: 'GT-R NISMO',
    drivetrain: 'AWD', engine: '3.8L twin-turbo V6', transmission: 'DCT',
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
  {
    id: 'laferrari', model: './models/laferrari.glb', rig: 'fleet',
    name: 'Ferrari LaFerrari', displayName: 'LaFerrari', chassis: 'F150', year: 2013,
    drivetrain: 'RWD', engine: '6.3L hybrid V12', transmission: 'DCT',
    eye: [-.335, .956, .018],
    exhausts: [[-.659,.316,-2.058], [-.771,.316,-2.035], [.659,.316,-2.058], [.771,.316,-2.035]],
    length: 4.702, width: 1.992, height: 1.116, wheelbase: 2.65, trackWidth: 1.647,
    massKg: 1585, frontWeight: .39, cgHeight: .425, yawInertia: 2140,
    horsepower: 950, powerRpm: 9000, torqueNm: 900, torqueLabel: '900+', torqueRpm: [5300, 5300],
    redline: 9250, idleRpm: 1000, launchRpm: 4850,
    // HY-KERS drives through the gearbox. The curve below is the V12 alone.
    torqueCurve: [[1000, 305], [3000, 535], [5300, 684], [6750, 700], [8000, 675], [9000, 624.3], [9250, 600]],
    motor: { powerKw: 120, torqueNm: 216 },
    gearRatios: [3.08, 2.19, 1.63, 1.29, 1.03, .84, .69],
    reverseRatio: 2.79, finalDrive: 4.38, frontDriveRange: [0, 0],
    wheelRadius: .348, frontWheelRadius: .324, shiftSeconds: .095,
    drivetrainEfficiency: .85, engineBrakeNm: 139, syncInertia: .05,
    topSpeedKph: 352, topSpeedLabel: '350+',
    dragCoefficient: .35, frontalArea: 1.88, downforceCoefficient: .45,
    aeroRelief: .48, dragRelief: .027,
    tireMu: 1.37, brakeMu: 1.37, brakeForceG: 1.64, brakeBias: .606, steeringLock: .525,
  },
  {
    ...isr,
    id: 'countach', model: './models/countach.glb', rig: 'fleet',
    name: 'Lamborghini Countach LPI 800-4', displayName: 'Countach', chassis: 'LPI 800-4', year: 2021,
    engine: '6.5L hybrid V12', eye: [-.331, .924, .102],
    exhausts: [[-.131,.398,-2.242], [-.255,.398,-2.242], [.131,.398,-2.242], [.255,.398,-2.242]],
    length: 4.87, width: 2.099, height: 1.139, trackWidth: 1.747,
    massKg: 1810, cgHeight: .45, yawInertia: 2840,
    horsepower: 803, topSpeedKph: 355,
    torqueCurve: [[900, 345], [3000, 540], [5100, 665], [6750, 720], [8000, 678], [8500, 645], [8700, 618]],
    // E-machine at the rear output can fill in during ISR clutch cuts.
    motor: { powerKw: 25, torqueNm: 35, rearReduction: 7.5, assistKph: 130 },
    frontDriveRange: [.12, .5], shiftSeconds: .113, drivetrainEfficiency: .79,
    rearSteer: .079,
    dragCoefficient: .351, frontalArea: 1.97, downforceCoefficient: .235,
    tireMu: 1.17, brakeMu: 1.32, brakeForceG: 1.56, brakeBias: .642,
  },
  {
    ...isr,
    id: 'aventador', model: './models/aventador.glb', rig: 'fleet',
    name: 'Lamborghini Aventador SVJ', displayName: 'Aventador', chassis: 'SVJ', year: 2019,
    engine: '6.5L V12', eye: [-.363, .882, .085],
    exhausts: [[-.29,.596,-2.268], [.29,.596,-2.268]],
    length: 4.943, width: 2.098, height: 1.136, trackWidth: 1.70,
    massKg: 1770, cgHeight: .443, yawInertia: 2750,
    horsepower: 759, topSpeedKph: 352, topSpeedLabel: '350+',
    torqueCurve: [[900, 330], [3000, 525], [5000, 648], [6750, 720], [7800, 674], [8500, 636], [8700, 612]],
    frontDriveRange: [.09, .5], shiftSeconds: .091, drivetrainEfficiency: .784,
    rearSteer: .085,
    dragCoefficient: .365, frontalArea: 1.98, downforceCoefficient: .50,
    aeroRelief: .55, dragRelief: .031,
    tireMu: 1.23, brakeMu: 1.36, brakeForceG: 1.62, brakeBias: .635,
  },
  {
    id: 'gt3rs', model: './models/gt3rs.glb', rig: 'fleet',
    name: 'Porsche 911 GT3 RS', displayName: '911 GT3 RS', chassis: '992', year: 2023,
    drivetrain: 'RWD', engine: '4.0L flat-six', transmission: 'PDK',
    eye: [-.34, 1.027, .135],
    exhausts: [[-.072,.332,-2.292], [.072,.332,-2.292]],
    length: 4.572, width: 1.9, height: 1.322, wheelbase: 2.457, trackWidth: 1.606,
    massKg: 1450, frontWeight: .38, cgHeight: .455, yawInertia: 2080,
    horsepower: 518, powerRpm: 8500, torqueNm: 465, torqueRpm: [6300, 6300],
    torqueCurve: [[900, 205], [3000, 342], [4800, 413], [6300, 465], [7800, 452], [8500, 434], [9000, 396]],
    redline: 9000, idleRpm: 900, launchRpm: 5850,
    gearRatios: [3.75, 2.38, 1.72, 1.34, 1.11, .96, .84],
    reverseRatio: 3.42, finalDrive: 4.27, frontDriveRange: [0, 0],
    wheelRadius: .356, frontWheelRadius: .341, shiftSeconds: .085,
    drivetrainEfficiency: .82, engineBrakeNm: 100, syncInertia: .036,
    rearSteer: .068, topSpeedKph: 296,
    dragCoefficient: .39, frontalArea: 2.21, downforceCoefficient: .96,
    aeroRelief: .44, dragRelief: .024,
    tireMu: 1.30, brakeMu: 1.4, brakeForceG: 1.70, brakeBias: .62, steeringLock: .52,
  },
  {
    // Custom drift build with a short final drive and extra steering lock.
    id: 's13', model: './models/s13.glb', rig: 'sketchfab-s13', cabin: './models/180sx.glb',
    name: 'Nissan Silvia S13 Drift', displayName: 'Silvia Drift', chassis: 'S13', year: 1992,
    drivetrain: 'RWD', engine: '2.0L turbo I4', transmission: 'MT',
    eye: [.36, 1.008, .25], cockpitPitch: -.125, exhausts: [[.453, .233, -2.172], [.527, .233, -2.172]],
    length: 4.50, width: 1.69, height: 1.26, wheelbase: 2.475, trackWidth: 1.471,
    massKg: 1220, frontWeight: .5, cgHeight: .45, yawInertia: 1700,
    horsepower: 400, powerRpm: 7000, torqueNm: 470, torqueRpm: [4200, 5500],
    torqueCurve: [[950, 138], [2600, 240], [3500, 395], [4200, 470], [5500, 470], [7000, 407], [7600, 352]],
    redline: 7600, idleRpm: 950, launchRpm: 4500,
    gearRatios: [3.10, 1.95, 1.36, 1, .81], reverseRatio: 3.38, finalDrive: 4.14, frontDriveRange: [0, 0],
    wheelRadius: .301, frontWheelRadius: .301, shiftSeconds: .21,
    drivetrainEfficiency: .87, engineBrakeNm: 78, syncInertia: .046,
    topSpeedKph: 255, dragCoefficient: .36, frontalArea: 1.86, downforceCoefficient: .13,
    tireMu: 1.30, gravelBite: .21, brakeMu: 1.30, brakeForceG: 1.49, brakeBias: .69, steeringLock: .59,
  },
]

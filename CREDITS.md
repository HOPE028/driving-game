# APEX time trial credits

## Supplied GT-R

[2023 Nissan GT-R R35 Nismo](https://sketchfab.com/3d-models/2023-nissan-gt-r-r35-nismo-5d0613a865884231b538eecd1d262abe) by [Galaxy Car Showroom](https://sketchfab.com/adrianaflak09) on Sketchfab. The listing identifies Assoluto Racing as the model source and displays [Creative Commons Attribution 4.0 International](https://creativecommons.org/licenses/by/4.0/). The supplied file’s embedded title, author, source and license match the listing. Checked December 15, 2026.

**Redistribution rights are unresolved.** The [Assoluto Racing terms, sections 4 and 5](https://ar.infinityvector.com/terms-of-use) reserve rights to Infinity Vector and its licensors and restrict adaptation and distribution. The uploader’s authority to relicense this asset could not be verified. The [CC BY deed](https://creativecommons.org/licenses/by/4.0/) also explains the limits of its permissions. Before distributing any build, source bundle, renders or screenshots containing the model, obtain clearance from the relevant rights holders or remove and replace the supplied material and its derivatives. Brand and circuit permissions should also be reviewed for the intended release. No sponsorship or endorsement is claimed.

The project preserves the supplied source file `2023_nissan_gt-r_r35_nismo.glb` unchanged. Its SHA-256 is `78b5d78d776c0319b57cd1e834735e51ddc305c90ffcee8169296a8a87c59300`.

The game loads the unmodified file directly. At runtime it recenters the model in metres, creates wheel pivots, aligns the tires, separates lens and window surfaces, adds brakes and lighting, and configures mirrors, paint, steering, suspension, instruments, an APEX plate and impact deformation. These changes are made in memory.

An optional offline Blender workflow in `model/prepare.py` and `model/wheels.py` creates a separate adaptation with procedurally built wheels. The generated GLB and Blender project are excluded from the repository and the hosted game.

## Simulation references

The game uses the [2024 US GT-R NISMO specifications](https://usa.nissannews.com/en-US/releases/2024-nissan-gt-r-press-kit) for vehicle dimensions, mass, power, torque, gear ratios and redline. The model year shown in the garage identifies the physics specification. The supplied asset retains its original 2023 listing title. The [GT-R owner’s manual](https://www.nissanusa.com/content/dam/Nissan/us/manuals-and-guides/gtr/2024/2024-nissan-gtr-owner-manual.pdf#page=273) informed the front torque range.

The circuit is an original flat interpretation of Tsukuba Course 2000. The layout uses the [official course specifications](https://www.tsukuba-circuit.jp/guide/course-spec.html) and [corner table](https://www.tsukuba-circuit.jp/race/circuit-trial/pdf/4_rulebook2026.pdf#page=23). The [Suzuka course guide](https://www.suzukacircuit.jp/eng/course_s/) was also reviewed when selecting the circuit. Track textures, sky, scenery and sounds are generated locally.

## Software

Created with Blender 5.3.1. Rendering uses Three.js 0.184.0 with GLTFLoader, BufferGeometryUtils and SkeletonUtils, copied from an existing local installation. The [Three.js MIT license](vendor/LICENSE) is included.

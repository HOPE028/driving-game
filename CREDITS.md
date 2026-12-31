# Velocity · Credits and model provenance

## License scope

Velocity’s [MIT License](LICENSE) covers the project’s original code and accompanying documentation. Third-party materials retain their own terms.

- Three.js and its helpers in `vendor/` retain the [Three.js authors’ MIT notice](vendor/LICENSE).
- The supplied GT-R, all files in `models/`, their textures and adaptations, the garage pictures in `previews/` and the preview image `velocity-preview.jpg` are outside the project license. Review the asset terms and unresolved rights below before sharing models, renders or builds.
- The [GitHub mark](https://brand.github.com/foundations/logo) belongs to GitHub, Inc. The project license grants no rights to third-party names, logos or trademarks, including vehicle and circuit brands.

The garage WebP pictures show the corresponding in-game models in their default finishes with studio lighting and a contact shadow. Each WebP filename matches the vehicle ID in [cars.js](cars.js). The model credits, terms and unresolved rights below also apply to these pictures.

For cars other than the Batmobile, the phone menu uses smaller copies in `models/phone/` and `previews/phone/`. [model/phone-cars.mjs](model/phone-cars.mjs) makes each model from the finished in-game car. It keeps the exterior only, simplifies it, resizes the textures to WebP and compresses the mesh. Each copy is an adaptation under the same terms as its source below and keeps the embedded author, source, license and changes. The GT-R’s unresolved rights apply to its copy too.

Traffic in Hikari City and Gotham City reuses the existing exterior copies of the GT-R NISMO, Silvia S13, Impreza WRX STI, F-150 Raptor, 911 GT3 RS, Countach LPI 800-4, Aventador SVJ and LaFerrari from `models/phone/`. The game animates their original wheels, varies the paint and controls their headlights, brake lights and indicators at runtime. Their original credits, license terms and rights notices below apply to the traffic cars as well.

## Gotham City

### Street recordings

These [CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/) sound effects are the unmodified high-quality MP3 previews from Freesound. The game selects individual sounds, varies pitch, and mixes direction, distance and reflections during play. The sirens, rotors, explosions and falling street furniture use the game’s own synthesizers.

- [Panic](music/gotham-panic.mp3) — [Panic-stricken screaming #1](https://freesound.org/people/Klangkobold/sounds/547961/) by Klangkobold
- [Shout](music/gotham-shout.mp3) — [WomanScream.wav](https://freesound.org/people/Archeos/sounds/261419/) by Archeos
- [Alarm](music/gotham-alarm.mp3) — [Panic-stricken screaming #2](https://freesound.org/people/Klangkobold/sounds/547964/) by Klangkobold
- [Shriek](music/gotham-shriek.mp3) — [Female scream 1.mp3](https://freesound.org/people/mariallinas/sounds/222646/) by mariallinas
- [Fright](music/gotham-fright.mp3) — [woman screaming of fear .wav](https://freesound.org/people/The_Sound_Side/sounds/319258/) by The_Sound_Side
- [Startled breath](music/gotham-breath.mp3) — [Scared Gasp.wav](https://freesound.org/people/thatkellytrna/sounds/425782/) by thatkellytrna
- [Gasp](music/gotham-gasp.mp3) — [Female Gasp](https://freesound.org/people/kanyonwyvern/sounds/740310/) by kanyonwyvern
- [Grunt](music/gotham-grunt.mp3) — [GRUNT 1.wav](https://freesound.org/people/vmgraw/sounds/257710/) by vmgraw
- [Impact reaction](music/gotham-hurt.mp3) — [Male grunt.MP3](https://freesound.org/people/SoundsForHim/sounds/399626/) by SoundsForHim
- [Distant reports](music/gotham-reports.mp3) — [gun_9mm_15m_in_front_m10.wav](https://freesound.org/people/johanwestling/sounds/377789/) by johanwestling

### Models and materials

#### Gotham road and emergency vehicles

These user-supplied Sketchfab models in `models/gotham/` are distributed under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). Their original source files retain the authors’ metadata. Velocity aligns and scales the exteriors, simplifies distant meshes, rigs the wheels and adds working lights, surface reflections and collision damage at runtime.

- [Police car](https://sketchfab.com/3d-models/police-car-9166b13b6ae341f4bfc093edb71d74f4) by [Mateusz Woliński](https://sketchfab.com/jeandiz) supplies the marked pursuit sedan (`patrol-sedan.glb`).
- [Ambulance](https://sketchfab.com/3d-models/ambulance-b78313c16c9d46a7a67643245cf278d2) by [mk2design](https://sketchfab.com/mk2design) supplies the medical unit (`ambulance.glb`).
- [Fire Truck](https://sketchfab.com/3d-models/fire-truck-e0fadd42bd3b448eaa0eb660764c170a) by [codexito](https://sketchfab.com/codexito) supplies the fire engine (`fire-engine.glb`).
- [GAS truck algeria](https://sketchfab.com/3d-models/gas-truck-algeria-36edb511aa82405ea9a0705958dd729a) by [Belmihoub](https://sketchfab.com/belmihoubm1) supplies the cab, wheels and vessel (`gas-carrier.glb`). Velocity straightens the truck, fits a rigid chassis and replaces the original markings with fictional Gotham Fuel branding and breakable panels.
- [Low Poly Vehicle Mini Pack 7](https://sketchfab.com/3d-models/low-poly-vehicle-mini-pack-7-c8fce59e51874a4182dc20a66cbc6c74) by [Vladek](https://sketchfab.com/vladek27) supplies the panel van, bank van, shuttle, flatbed, courier and recovery trucks (`utility-vans.glb`). Velocity selects and recolours individual models for the road and parking bays.

The optional [Caterpillar CT680](https://sketchfab.com/3d-models/caterpillar-ct680-67cba8df57094b34ab83d4c67680f926) by [geyges](https://sketchfab.com/geyges) and [Low Poly Vehicle Mini Pack 2](https://sketchfab.com/3d-models/low-poly-vehicle-mini-pack-2-36b9cd0d2e19467cbe76d0fbd4182e53) by [Vladek](https://sketchfab.com/vladek27) list [Sketchfab Standard](https://sketchfab.com/licenses). These files remain on the driver’s device. The optional **Local vehicles** picker in Gotham uses the supplied versions for this tab. The default highway tractor is independently drawn in code using measured proportions. Names and marks belong to their respective owners. No endorsement is implied.

Velocity builds the box truck, tractor, tanker chassis and fallback emergency vehicles in [gotham-haulage.js](gotham-haulage.js), with markings drawn by [gotham-truck-art.js](gotham-truck-art.js).

#### Additional street and aircraft models

The following street and aircraft models in `models/gotham/` are original GLBs from [tevy](https://tevy.dev/) under [CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/). Velocity uses v1 LOD1 for the first five vehicles and v1 LOD2 for the minivan and helicopter. The game builds the moving wheels, liveries, glass, lighting, rotors and reflections at runtime.

[Yellow Taxi Cab](https://tevy.dev/models/yellow-taxi), [Estate Car](https://tevy.dev/models/estate-car), [SUV](https://tevy.dev/models/suv), [Delivery Van](https://tevy.dev/models/delivery-van), [Family Sedan](https://tevy.dev/models/family-sedan), [Family Minivan](https://tevy.dev/models/family-minivan), [Light Helicopter](https://tevy.dev/models/light-helicopter).

The twelve clothed pedestrians in `models/gotham/people/` are unmodified [CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/) GLBs. Velocity fits a skeleton to each static mesh, animates walking and gestures, simulates contact with vehicles and varies clothing colours at runtime.

Max adds two models from Grab3D, [Business Woman](https://grab3d.com/models/characters/business-woman/) and [Man in T-Shirt and Jeans](https://grab3d.com/models/characters/man-in-t-shirt/). Both use the original `light` GLB variant. The ten models below come from [Mint](https://mint.gg/free-3d-models/) and appear on both quality settings.

[Middle Aged Man](https://mint.gg/free-3d-models/middle-aged-man), [Woman in Casual Clothes](https://mint.gg/free-3d-models/woman-in-casual-clothes), [Man in Winter Jacket](https://mint.gg/free-3d-models/man-in-winter-jacket), [Realistic Young Black Woman](https://mint.gg/free-3d-models/realistic-young-black-woman), [Young Man in White T-Shirt](https://mint.gg/free-3d-models/young-man-in-white-t-shirt), [Young Woman in White T-Shirt](https://mint.gg/free-3d-models/young-woman-in-white-t-shirt), [Man with Afro](https://mint.gg/free-3d-models/man-with-afro), [Realistic Young Indian Woman](https://mint.gg/free-3d-models/realistic-young-indian-woman), [Man in Denim Jacket](https://mint.gg/free-3d-models/man-in-denim-jacket), [Athlete in Tracksuit](https://mint.gg/free-3d-models/athlete-in-tracksuit).

[New York (Central Park, Upper Manhattan), USA](https://sketchfab.com/3d-models/new-york-central-park-upper-manhattan-usa-4d76236113c843a5ade34ef83cff3ded) by [Jack M Simmons (jack.simmons)](https://sketchfab.com/jack.simmons) on Sketchfab. The supplied `new_york_central_park_upper_manhattan_usa.glb` identifies [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). Its SHA-256 is `5dcbd23cd563b834e064e48d068879add31ca70d439ead2adfc62aab4d37c241`.

[The packer](model/pack-gotham.mjs) rotates the survey, isolates a Midtown district and nearby skyline, traces roof outlines, trims them to the street grid and rounds the coordinates to decimetres. The resulting [building data](models/gotham.bin) contains 1,474 outlines and heights. Velocity adjusts some heights and builds its own facades, signs, lighting, streets, elevated railway, bridge and tunnel. The road surfaces and masonry reuse the [Poly Haven scans](#monaco-textures). The district is fictional and implies no franchise endorsement.

[Empire State Building, New York City, NY, USA](https://sketchfab.com/3d-models/empire-state-building-new-york-city-ny-usa-941cad02f4db4883b40bddf4c5d20c94) by Brian Trepanier (CMBC) on Sketchfab, [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). The [harbor skyline](gotham-harbor.js) uses measurements from the supplied model for the tower setbacks. The [Gotham State Tower](gotham-state.js) uses widths measured through the central shaft of the supplied survey at successive heights. The game creates its own geometry, materials, windows and lights at runtime.

[Wheel Of Brisbane Ferris Wheel (Low-Poly)](https://sketchfab.com/3d-models/wheel-of-brisbane-ferris-wheel-low-poly-free-6e6178b07a594385a60452f7c1319493) by [Jotrain Models](https://sketchfab.com/Jotrain). The supplied model lists [Sketchfab Standard](https://sketchfab.com/licenses). The Amusement Mile wheel adapts the measured ring spacing, 42 gondolas and rotation period to a new steel frame, pier and illuminated cabins. Its geometry and motion are built in the game. The original asset and marks are not distributed.

The [Gotham County wall materials](model/pack-facades.mjs) combine the following architectural sources with concrete and plaster from the [Monaco textures](#monaco-textures). The [high-resolution finish](model/carve-facades.mjs) reconstructs the window masks, mortar, weathering and metalwork for the 4,096 × 4,096 sheet. The game adds its own three-dimensional frames, sills, awnings, display cases and room lighting.

[ny building](https://sketchfab.com/3d-models/ny-building-05986893352c424083a71c335c1e6c9c) by [John_Constantine](https://sketchfab.com/John_Constantine). The supplied model lists [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). The window sashes were cropped and fitted into new brick bays.

[ny building (fixed)](https://sketchfab.com/3d-models/ny-building-fixed-390b99171f3c4840bf44b18a3c66b312) by [John_Constantine](https://sketchfab.com/John_Constantine). The supplied model lists [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). Weathered wall courses were tiled, tinted and combined with window masks.

[FACHADA CRtr New York](https://sketchfab.com/3d-models/fachada-crtr-new-york-9740442ea41541d29d79ebe3274ce093) by [Roberto Domínguez](https://sketchfab.com/vmmaniac). The supplied model lists [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). Limestone window surrounds and ironwork were projected, relit and cropped into repeating bays. Diamond House also uses the two compressed street fronts with new display cases, side walls, balconies and lighting.

[FACHADA GOHYARD](https://sketchfab.com/3d-models/fachada-gohyard-8462145d68ed4ece8b83322cee450b68) by [Roberto Domínguez](https://sketchfab.com/vmmaniac). The supplied model lists [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). Two window bays were projected with baked shadows, resized and masked for lighting.

[House low-poly v1.02](https://sketchfab.com/3d-models/house-low-poly-v102-6df4d68b7fad47f98a52bf643489dc38) by [Dimon Wolf](https://sketchfab.com/dimonwolf). The supplied model lists [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). Apartment windows and balconies were cropped and adapted for night lighting.

[Super Low-poly Background Buildings](https://sketchfab.com/3d-models/super-low-poly-background-buildings-6525f2a9d4a84ab6817e78e50b7b21e5) by [Jungle Jim](https://sketchfab.com/jungle_jim). The supplied model lists [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). Cladding and glazing swatches were cropped and given new light masks. The two round towers were adapted as courtyard buildings.

[Generated NYC City](https://sketchfab.com/3d-models/generated-nyc-city-dc7912e8004e4acd9c7b9bdb106660e9) by [abhayexe](https://sketchfab.com/abhayexe). The supplied model lists [Sketchfab Standard](https://sketchfab.com/licenses). Gotham adapts the dimensions, floor counts, spacing and setbacks of 81 blocks to local parcels.

[Building](https://sketchfab.com/3d-models/building-71d0bf5dfd134c53a0d436bff0cb29b2) by [abhayexe](https://sketchfab.com/abhayexe). The supplied model lists [Sketchfab Standard](https://sketchfab.com/licenses). The five-by-three office grid, roof cap and rooftop plant were rebuilt at city scale.

[Abadoned Building · Lowpoly](https://sketchfab.com/3d-models/abadoned-building-lowpoly-3b2e12886d00454e8d93e9a4d9419194) by [Frid.blend](https://sketchfab.com/Fridqeir). The supplied model lists [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). The Fifth Avenue Printworks adapts the textured shell and mural with quantised positions, steel sills, wall lights, and a new rooftop rail.

[Old Gas Station](https://sketchfab.com/3d-models/old-gas-station-e1d067211c8a4226b2393de0db8dad36) by [CGMeller](https://sketchfab.com/CGMeller). The supplied model lists [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). The Port Adams forecourt reuses the station, pumps and workshop. It replaces the windows, lighting and off-site wiring, reduces texture size and adds parking and collision geometry.

[Aizuwakamatsu City Hall Ver_2024](https://sketchfab.com/3d-models/aizuwakamatsu-city-hall-ver-2024-a71a86b3161941569cee5b0e7cfb8af8) by [awcblnd](https://sketchfab.com/awcblnd). The supplied model lists [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). Heights Borough Hall uses the filtered and compressed administration block and records wing. The game adds a new clock, entrances, stonework, windows and courtyard.

[Apartmen Building](https://sketchfab.com/3d-models/apartmen-building-9712304fd5174fec90c788b1a82a4071) by [drcrazzie](https://sketchfab.com/drcrazzie). The supplied model lists [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). For The Marlowe, the game keeps the brick walls, trim and roof. It replaces the stairs, lighting, shopfronts, signage and windows. The supplied advertisement is removed.

Tricorner’s [freight terminal](model/pack-freight.mjs) and [factory district](model/pack-addresses.mjs) use the following sources. The two wrecks carry noncommercial terms. The code license does not relicense any third-party assets.

[Old Rusty Car](https://sketchfab.com/3d-models/old-rusty-car-95baa20ebc5d4d2e869f0b549be838fe) by [Renafox](https://sketchfab.com/kryik1023). The supplied model lists [CC BY-NC 4.0](https://creativecommons.org/licenses/by-nc/4.0/). Removed the display ground and scaled the wreck for the salvage yard.

[Old Rusty Car 2](https://sketchfab.com/3d-models/old-rusty-car-2-544aa41de67b48cf89f8fcc2bb06e8f4) by [Renafox](https://sketchfab.com/kryik1023). The supplied model lists [CC BY-NC 4.0](https://creativecommons.org/licenses/by-nc/4.0/). Rescaled the wreck and shared the salvage material sheet.

[Shipping containers](https://sketchfab.com/3d-models/shipping-containers-cc3f7136710f4905905eae1d10ac50b7) by [Mateusz Woliński](https://sketchfab.com/jeandiz). The supplied model lists [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). Baked the corrugated side panels and end doors onto new container geometry.

[Simple Low Poly Ship Container](https://sketchfab.com/3d-models/simple-low-poly-ship-container-918d6131a49542148dcc45e1fcb5cd2a) by [trashbinkr](https://sketchfab.com/ChristopherKR). The supplied model lists [Sketchfab Standard](https://sketchfab.com/licenses). Used as a spacing reference only. The game supplies its own container geometry.

[Container Pack](https://sketchfab.com/3d-models/container-pack-0d416a9bcfc14978aa50e80281dfe9a5) by [drcrazzie](https://sketchfab.com/drcrazzie). The supplied model lists [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). Baked container door and wall finishes onto the shared freight sheet.

[Train Pack Lowpoly](https://sketchfab.com/3d-models/train-pack-lowpoly-ae58f480bf1a49379f8117479135d1d5) by [00amza](https://sketchfab.com/00amza). The supplied model lists [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). Separated the rolling stock into fourteen vehicles, rescaled them and packed the mesh and surface data.

[Grabbable Barel Scary Baboon](https://sketchfab.com/3d-models/grabbable-barel-scary-baboon-066ab6b47d504436810fc63c90b642d0) by [ScaryBaboonRipper](https://sketchfab.com/sbarchiver). The supplied model lists [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). A size reference only. The steel drum, motion and impact sound are original to Velocity.

[Container](https://sketchfab.com/3d-models/container-afdb107f3ed7466789d7a69ce0f0ec90) by [Francesco Coldesina](https://sketchfab.com/topfrank2013). The supplied model lists [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). Adapted the door and side finishes for the freight sheet.

[Abandoned factory](https://sketchfab.com/3d-models/abandoned-factory-c08537c06acd46bba24ad8251bcdf941) by [Pasha](https://sketchfab.com/Pasha.). The supplied model lists [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). Fitted and compressed the surviving structure for Old Harbor Foundry, with new masonry, glass and lighting.

[Vaccume Tube Factory](https://sketchfab.com/3d-models/vaccume-tube-factory-087912062d654bfdae1a4757ad94eeb7) by [novusod](https://sketchfab.com/novusod). The supplied model lists [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). Adapted the industrial complex for Tricorner Tube Works, with new stair, tank and window details.

[Park Bank](https://sketchfab.com/3d-models/park-bank-711c166176d6415ea29cb89eca587738) by [Katie Wolfe](https://sketchfab.com/katiewolfe). The supplied model lists [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). West Park Bank uses the levelled and compressed street, corner, side and rear elevations. The window grilles, entrances, clock, roof sign, fixtures and lighting are rebuilt in game.

Road names draw on the [Daily Planet Guide to Gotham City](https://www.scribd.com/document/556239002/Daily-Planet-Guide-to-Gotham-City) and [DC’s notes on the film’s street signs](https://www.dc.com/blog/2022/03/04/rounding-up-the-easter-eggs-in-matt-reeves-the-batman). The interchanges and routes are original to Velocity.

## Batmobile

[The Batmobile from The Batman movie](https://sketchfab.com/3d-models/the-batmobile-from-the-batman-movie-3a34bc5a098742de981a732d7f310c42) by [Ander Artola](https://sketchfab.com/artola3d) on Sketchfab. The supplied GLB identifies [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/) in its embedded credit. The original GLB is preserved in commit `524643e` as `models/batmobile.glb`. [The packer](model/pack-batmobile.mjs) verifies its SHA-256, keeps the geometry unchanged and resizes its textures to 128–512 pixels for `models/batmobile-gt.glb`. This credit covers the model. No rights to underlying franchise designs or trademarks are claimed and no endorsement is implied.

Velocity scales and rigs the car at runtime and adds finishes, mirrors, lights, damage, a driver’s cockpit and a fictional jet system. The phone reads the geometry from the beginning of that same GLB and applies simplified materials. The desktop and phone pictures show the optimized model rendered with the game’s studio lighting. The V8 and turbine sounds are synthesized in the browser.

Dramatic Mode uses a supplied [17.5-second excerpt](music/jet-ignition.mp3) of “Highway to the Anger Zone” by Michael Giacchino from *The Batman (Original Motion Picture Soundtrack)*. The excerpt starts at 2:03 and includes room for the shutdown fade. The music and recording remain the property of their respective rights holders. Redistribution permission is unverified.

[Batman Begins Batarang](https://sketchfab.com/3d-models/batman-begins-batarang-1dbe15338f774d8d8682dc07ce8ac688) by [Fr3akShow](https://sketchfab.com/Fr3akShow) on Sketchfab. The supplied GLB identifies [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/) and is preserved unchanged in `models/batarang.glb`. Velocity scales, rotates and curves the mesh at runtime, gives it a gold finish and mounts it on the steering wheel. In Gotham, the same mesh casts a silhouette on the clouds as the searchlight sweeps overhead. The model credit does not confer rights to the underlying emblem or imply endorsement.

## Supplied GT-R

[2023 Nissan GT-R R35 Nismo](https://sketchfab.com/3d-models/2023-nissan-gt-r-r35-nismo-5d0613a865884231b538eecd1d262abe) by [Galaxy Car Showroom](https://sketchfab.com/adrianaflak09) on Sketchfab. The listing identifies Assoluto Racing as the model source and displays [Creative Commons Attribution 4.0 International](https://creativecommons.org/licenses/by/4.0/). The supplied file’s embedded title, author, source and license match the listing. Checked December 15, 2026.

**Redistribution rights are unresolved.** The [Assoluto Racing terms, sections 4 and 5](https://ar.infinityvector.com/terms-of-use) reserve rights to Infinity Vector and its licensors and restrict adaptation and distribution. The uploader’s authority to relicense this asset could not be verified. The [CC BY deed](https://creativecommons.org/licenses/by/4.0/) also explains the limits of its permissions. Before distributing any build, source bundle, renders or screenshots containing the model, obtain clearance from the relevant rights holders or remove and replace the supplied material and its derivatives. Brand and circuit permissions should also be reviewed for the intended release. No sponsorship or endorsement is claimed.

The project preserves the supplied source file `2023_nissan_gt-r_r35_nismo.glb` unchanged. Its SHA-256 is `78b5d78d776c0319b57cd1e834735e51ddc305c90ffcee8169296a8a87c59300`.

The game loads the unmodified file directly. At runtime it recenters the model in metres, creates wheel pivots, aligns the tires, separates lens and window surfaces, adds brakes and lighting, and configures mirrors, paint, steering, suspension, instruments, a Velocity plate and impact deformation. These changes are made in memory.

An optional offline Blender workflow in `model/prepare.py` and `model/wheels.py` creates a separate adaptation with procedurally built wheels. The generated GLB and Blender project are excluded from the repository and the hosted game.

## Additional cars

The local originals have not been edited or included in this repository. The four game assets keep the original Sketchfab author, title, source and license metadata, with added upstream credits and modification notes. Source listings and embedded credits checked December 15, 2026.

**These four cars are for noncommercial use only.** The individual terms below apply to the corresponding assets and adaptations. Keep the notices, links, change descriptions and applicable ShareAlike terms with copies. Publication and uploader attribution do not establish upstream authorization. The [Creative Commons license deeds](https://creativecommons.org/licenses/by-nc-sa/4.0/) describe limitations, including rights that may fall outside a license. No affiliation with any manufacturer, game studio or circuit is claimed.

### Ferrari

[Ferrari Laferrari | www.vecarz.com](https://sketchfab.com/3d-models/ferrari-laferrari-wwwvecarzcom-979f7085012e4d6399f38de3f9c39012) by [vecarz](https://sketchfab.com/heynic). The listing credits [Ferrari LaFerrari](https://sketchfab.com/3d-models/ferrari-laferrari-f75b682bb0de4a14b3b6c1f52862ca48) to SC, currently displayed as XENVOR creations and listed under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). The supplied version and this adaptation in `models/laferrari.glb` use [CC BY-NC-SA 4.0](https://creativecommons.org/licenses/by-nc-sa/4.0/).

The LaFerrari retains the original rear mesh detail around the lights, badge, carbon fiber and exhausts. The backing behind the diffuser uses dark trim to keep body paint from showing through the seams.

### Lamborghini Countach

[2021 Lamborghini Countach LPI 800-4](https://sketchfab.com/3d-models/2021-lamborghini-countach-lpi-800-4-d76b94884432422b966d1a7f8815afb5) by [Lexyc16](https://sketchfab.com/Lexyc16). Made in Blender 2.92 according to the listing, which does not name an earlier model and carries a NoAI notice. The source and `models/countach.glb` use [CC BY-NC 4.0](https://creativecommons.org/licenses/by-nc/4.0/). The source did not provide a usable driver's view. The GLB contains a simplified cabin for exterior views. In cockpit view the game builds the dashboard, door trims, console, vents, mirror, controls and instruments in Three.js. Visual references include [CAR's cabin photo](https://car-images.bauersecure.com/wp-images/152629/countachlp800_04.jpg), [Hollmann's center console photo](https://luxurypulse.com/img/pictures/6701c7114e45d-4_18.jpeg) and [the PistonHeads instrument photo](https://images.pistonheads.com/nimg/45905/blobid15.jpg).

### Lamborghini Aventador

[Lamborghini Aventador with Interior](https://sketchfab.com/3d-models/lamborghini-aventador-with-interior-36eb1fa54a0d4be695d4cd90c30f4ff1) by [BlackCube](https://sketchfab.com/blackcube4), listed under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). The combined model has two earlier sources.

- The [Aventador SVJ Black Ghost exterior](https://sketchfab.com/3d-models/aventador-svj-black-ghosttm-412e5ba4c1264a4fab97660ebc0695a4) is credited to 3Duae, now SDC PERFORMANCE. Its [CC BY-NC 4.0](https://creativecommons.org/licenses/by-nc/4.0/) restriction is retained for `models/aventador.glb`. The SVJ exterior informed the choice of vehicle specification.
- BlackCube credits the [interior](https://sketchfab.com/3d-models/lamborghini-aventador-svj-blender-300-5933b82a092c4d6e82696bd380ada8c5) to ultramirage10. The referenced listing was unavailable when checked. **Interior redistribution rights remain unverified.** The combined model's CC BY label cannot establish permissions for that source.

In cockpit view the game retains the original cabin shell and adds a new steering wheel, fixed shift paddles, trim, instruments and navigation. [MOTOR's SVJ driver view](https://media.whichcar.com.au/uploads/2025/02/08438e15-2018-Lamborghini-Aventador-SVJ-steering-wheel.jpg) guided the wheel and instrument layout. Both Lamborghini cockpits use original geometry and drawings for the new details. No reference photos are included in the game.

### Porsche

[2023 Porsche 911 GT3 RS 2.7 Carrera Tribute (992)](https://sketchfab.com/3d-models/2023-porsche-911-gt3-rs-27-carrera-tribute-992-f17a982d5d8a4d97baef4b00b51a4e9a) by [Ddiaz Design](https://sketchfab.com/ddiaz-design), with credit to [GM25](https://www.facebook.com/p/GM25-100042237200164/). The listing and adaptation in `models/gt3rs.glb` use [CC BY-NC-SA 4.0](https://creativecommons.org/licenses/by-nc-sa/4.0/) to the extent rights are available. The description identifies a CSR2 game asset as the base. **Authority to redistribute that underlying model remains unverified.** Obtain upstream permission before reuse or replace the asset.

### What changed

[The offline preparation script](model/prepare-fleet.py) transforms each car to metres, regroups meshes by material and moving part, simplifies geometry, packs vertex data, retains selected source textures, and prepares wheel, hub and steering pivots. The runtime adds custom materials, recoloring, brake lights, mirrors, approximate instruments, suspension motion, impact deformation, exhaust effects and lower-detail silhouettes for ghosts and distant opponents. The four source downloads remain separate. SHA-256 values identify the inputs.

| Original filename | SHA-256 |
| --- | --- |
| `ferrari_laferrari__www.vecarz.com.glb` | `fd54762222c37749014ce36f76d87343925fe7dc02bbef82f8b794d60bccad94` |
| `2021_lamborghini_countach_lpi_800-4.glb` | `77b125e7514c67f3c007f3e08b7aafd08363e40a24e20db91e7ffe1f087c5c11` |
| `lamborghini_aventador_with_interior.glb` | `175f40a5a017f7acb8000dd9f1da48cacd335c55195918cec2baa1b58b1ad025` |
| `2023_porsche_911_gt3_rs_2.7_carrera_tribute_992.glb` | `47a8fe187d3e1582454b679b6b6801778f51e8e7ab95848a2b7850618816fe56` |

## Nissan Silvia S13 Drift

[Nissan Silvia S13 \[Updated\]](https://sketchfab.com/3d-models/nissan-silvia-s13-updated-e398ad20e83d42e581ab43438d5b6e49) by [Lexyc16](https://sketchfab.com/Lexyc16), with the interior and other details by [myedsu](https://sketchfab.com/myedsu). The model is licensed under [CC BY-NC 4.0](https://creativecommons.org/licenses/by-nc/4.0/) for noncommercial use. The artist's listing carries a NoAI notice.

The game loads [models/s13.glb](models/s13.glb) unchanged from the [Deliverift mirror](https://github.com/edwinpaul121/Deliverift-Midnight-Noodles/blob/eea34776a150fd4a3a6f44f6de560d2ac35797f5/public/models/car-sable-200.glb). The file retains the Sketchfab author, title, source and license. Its SHA-256 is `dfaeb3f181b5542832ea95e660f4ddc7c20f21aea086623b213e88b6f6b7eca9`.

[The runtime rig](supplied-s13.js) centers the car, separates the imported wheels, brakes and steering wheel for animation and adjusts materials for paint, mirrors and lights. The game adds suspension travel, impact deformation and a live instrument display. The [Nissan Heritage Collection](https://www.nissan-global.com/EN/HERITAGE_COLLECTION/silvia_ks.html) informed the wheelbase and engine choice. The 1992 drift tune and synthesized engine sound are specific to Velocity.

### Silvia cockpit

The cockpit camera uses the interior from [Nissan 180sx \[FREE\]](https://sketchfab.com/3d-models/nissan-180sx-free-b37cea6e8a864a2aa602934ddb0e6ff0) by [autoNgraphic](https://sketchfab.com/autoNgraphic), licensed under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). The unchanged [source GLB](models/180sx.glb) comes from the [Objaverse mirror](https://huggingface.co/datasets/allenai/objaverse/resolve/main/glbs/000-052/b37cea6e8a864a2aa602934ddb0e6ff0.glb). Its embedded title is “Nissan 180sx v1” and its SHA-256 is `39fcc369beddb9756f05575f33cfa3dc1d5c83f4a142fea8fb3ddd9d5af5e4e5`.

The [cockpit adapter](silvia-cabin.js) selects the dashboard, steering wheel, controls, door trim, cage, mirror and footwell. It fits them to the Silvia in right-hand drive, changes the trim and wheel finish, and connects the wheel, mirror, drift-angle meter and [instrument cluster](silvia-cluster.js) to the game. The twin gauges take their layout from the [S13 combination meter diagram](https://jdmfsm.info/Auto/Japan/Nissan/Silvia/S13%20240SX%20180SX%20200SX%20Silvia%20%281988-1994%29/1989%20240SX%20S13%20Service%20Manual%20%28SM9E-0S13G0%29/S13-Facelift-Supplement.pdf#page=65). The stereo, climate controls and lower auxiliary gauges are decorative. The garage and exterior cameras retain the original Silvia cabin by myedsu.

## Subaru Impreza WRX STI and Ford F-150 Raptor

Both source meshes and their in-game adaptations are available under [Creative Commons Attribution 4.0 International](https://creativecommons.org/licenses/by/4.0/). Redistribution and adaptation, including commercial use, are permitted with attribution. Keep the artist, source, license link and modification notices, indicate further changes and impose no additional restrictions. The license covers the artists’ work. No manufacturer affiliation, endorsement or trademark license is implied.

The files below are unchanged Sketchfab GLBs from the public Objaverse mirror. The artist, title, source and CC BY 4.0 license in each file match the linked Sketchfab listing and API metadata. The game makes the adaptations in memory. Velocity supplies the [STI cockpit](driver-cabin.js), live instrument displays and synthesized sounds. The Raptor uses its imported cabin.

### Subaru

[2006 Subaru Impreza WRX STI](https://sketchfab.com/3d-models/2006-subaru-impreza-wrx-sti-d2a7a11fec074476a797fec81ac4b0e8) by [iammoney45](https://sketchfab.com/iammoney45), [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). The [artist's description](https://api.sketchfab.com/v3/models/d2a7a11fec074476a797fec81ac4b0e8) identifies a Creative Seminar project at RPI. [Source download](https://huggingface.co/datasets/allenai/objaverse/resolve/main/glbs/000-107/d2a7a11fec074476a797fec81ac4b0e8.glb) · [models/sti.glb](models/sti.glb) · SHA-256 `8b251847b4c42cd16b12014a3a7425edc6bbf93853fb7b94afbb8f5dd59ea9f1`.

The [STI rig](supplied-sti.js) fits the shell, tires and gold wheels to the US sedan in metres. It adds brake hardware, steering, suspension, glazing, mirrors, lamps, paint, damage, a license plate and exhaust effects. Velocity's [cockpit details](sti-instruments.js) include the steering wheel wrap, control markings and a center display driven by the simulation's front and rear torque split.

### Ford

[Ford Raptor 2017](https://sketchfab.com/3d-models/ford-raptor-2017-890b926aea88487c9c72baae844ae736) by [Samantha Smith](https://sketchfab.com/Samantha_Smith), [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). The [Sketchfab listing](https://api.sketchfab.com/v3/models/890b926aea88487c9c72baae844ae736) identifies the F-150 Raptor and names no earlier source. [Source download](https://huggingface.co/datasets/allenai/objaverse/resolve/main/glbs/000-045/890b926aea88487c9c72baae844ae736.glb) · [models/raptor.glb](models/raptor.glb) · SHA-256 `8605acce81216b0c7b5af91fc83da4816eb6e42b42ad1de96ee0f9bedb5a3ce4`.

The model has short rear doors and a 3.41 m wheelbase at the scale of the 2017 SuperCab. The [runtime rig](supplied-raptor.js) aligns the original panels, grille, badges, bed, lamps and exhausts, assigns paint and trim finishes, applies Velocity plates and enables braking lights and impact damage. Both axles use the [imported wheel and brake assembly](raptor-wheels.js) with steering, spin and independent suspension travel. The [cockpit](raptor-cabin.js) uses the model’s dashboard, steering wheel, center console and mirrors. Velocity adds live instruments, mirror views, [switch markings and a moving course map](raptor-display.js) on the original surfaces.

## 2022 Formula 1

[Formula 1 2022 Car](https://sketchfab.com/3d-models/formula-1-2022-car-65dcd974798f4f03be5cdf4f79e228d8) by [Luis Adrian V.](https://sketchfab.com/luis.adrian.designs3D) (credited in the file as luis.adrian.villagrana), [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). The unchanged [models/f1.glb](models/f1.glb) comes from the [Objaverse mirror](https://huggingface.co/datasets/allenai/objaverse/resolve/main/glbs/000-122/65dcd974798f4f03be5cdf4f79e228d8.glb). Its SHA-256 is `3bc57199b9aeb0befb979de610167aec28069816011822eaa0d14b009762bba7`.

The [runtime rig](supplied-f1.js) converts the single-seater to metres and separates the original tires, wheel covers, deflectors, steering wheel, gloves and body panels for animation and damage. Velocity adds finishes, markings, a helmeted driver, mirrors, lights and digital instruments. The [wheel finish](formula-wheel.js) adds carbon weave, dial scales, button markings, a live display and shift lights. The runtime rig repositions the wheel and gloves and adds fabric textures to the hands and sleeves. This is a generic 2022 single-seater. No team, championship or manufacturer endorsement is implied.

## Trackside crowds

These Freesound recordings are available under [CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/). Velocity ships the high-quality MP3 previews unchanged and crossfades, filters and pans them during play.

- [Murmur](music/crowd-murmur.mp3) — [Large_crowd_medium_distance_stereo.wav](https://freesound.org/people/eguobyte/sounds/360703/) by eguobyte
- [Applause](music/crowd-applause.mp3) — [Crowd Cheer](https://freesound.org/people/FoolBoyMedia/sounds/397434/) by FoolBoyMedia
- [Cheers](music/crowd-cheer.mp3) — [Crowd Cheering](https://freesound.org/people/SoundsExciting/sounds/365132/) by SoundsExciting

## In-car songs

The Spootify app plays eight songs by [Komiku and Loyalty Freak Music](https://loyaltyfreakmusic.com/), two names used by the same musician. Every source item on the Internet Archive is marked [CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/). The artist’s [FAQ](https://loyaltyfreakmusic.com/faq) says nearly all of the work is CC0 and credit is optional. Their Bandcamp pages also show a Creative Commons Attribution badge, which this credit satisfies.

| Song | Artist | Source | SHA-256 of the download |
| --- | --- | --- | --- |
| [Cliff Road Chill](music/cliff-road-chill.mp3) | Komiku | [komiku-cliff-road-chill](https://archive.org/details/komiku-cliff-road-chill) | `951fa99da7736c9a9204d9c47611718d971be43030bdf3db2ade797417cace42` |
| [Punk Rock Circuit](music/punk-rock-circuit.mp3) | Komiku | [komiku-incredible-kart-game](https://archive.org/details/komiku-incredible-kart-game) | `23736691304ef8f1ffdac2c21df9cdec46573bbfd113fdfe3fcc3a48d6b361ca` |
| [Roller Fever](music/roller-fever.mp3) | Loyalty Freak Music | [LoyaltyFreakMusic-ROLLERDISCODANCEDANCE](https://archive.org/details/LoyaltyFreakMusic-ROLLERDISCODANCEDANCE) | `ad9521d17db4733ddbe4691d4810cc2a337c087ecc465ba4704af253511fadad` |
| [I’M ON FIRE](music/im-on-fire.mp3) | Loyalty Freak Music | [LoyaltyFreakMusic-ROLLERDISCODANCEDANCE](https://archive.org/details/LoyaltyFreakMusic-ROLLERDISCODANCEDANCE) | `165274c573b636127c762196feb3c5335db3618c20747e40c231aa1f11d872e2` |
| [After Party](music/after-party.mp3) | Loyalty Freak Music | [LoyaltyFreakMusicROBOTDANCE2017113032423755](https://archive.org/details/LoyaltyFreakMusicROBOTDANCE2017113032423755) | `06c6ae83d6a2530b1313af7d6ff58a69b7fb043549e2bbad6c3682b2773fd8a1` |
| [MEGA METAL](music/mega-metal.mp3) | Loyalty Freak Music | [LoyaltyFreakMusicHYPERMETAL2017122060804395](https://archive.org/details/LoyaltyFreakMusicHYPERMETAL2017122060804395) | `56ce947af1e5536978a9b8370ddc7f3dc22fc1b6263495f90aa3ea38b03d8bf5` |
| [Happy Sadie](music/happy-sadie.mp3) | Loyalty Freak Music | [loyalty-freak-music-chill-for-real](https://archive.org/details/loyalty-freak-music-chill-for-real) | `c46645ea14e70f71d6502fe59b4e3122cd677c867ca179ac1ea95a623580b259` |
| [Monarch of the street](music/monarch-of-the-street.mp3) | Loyalty Freak Music | [LoyaltyFreakMusicTOCHILLANDSTAYAWAKE20170923132621469](https://archive.org/details/LoyaltyFreakMusicTOCHILLANDSTAYAWAKE20170923132621469) | `2879f7b1add4e78bd123b9d6ad16f08175ba0afcee74052d2e1d605b96f16275` |

Each song was matched in loudness, re-encoded as a 128 kbps MP3 and stripped of metadata and cover art. The game draws its own covers.

## In-car screen

[Velocity Play](carplay.js) started from the card and progress bar styles of [enhanced-carplay-dashboard](https://github.com/kadirgecit/enhanced-carplay-dashboard) at commit `34d7bd1`, [MIT License](vendor/carplay-dashboard-LICENSE), copyright 2022 Rhys Morgan. The apps, layouts, icons and behavior are original. Velocity Play and Spootify are fictional and have no connection to Apple or Spotify.

## Monaco textures

The original JPGs in [textures/monaco](textures/monaco/) are [Poly Haven CC0 assets](https://polyhaven.com/license). The full city combines [Asphalt 02](https://polyhaven.com/a/asphalt_02) diffuse and OpenGL normal maps with the game's road markings. The structures use [Concrete Wall 007](https://polyhaven.com/a/concrete_wall_007) and [Plastered Wall 03](https://polyhaven.com/a/plastered_wall_03). The gardens use [Palm Tree Bark](https://polyhaven.com/a/palm_tree_bark) and the leaf colour and opacity maps from [Island Tree 03](https://polyhaven.com/a/island_tree_03). The mountain faces use [Aerial Rocks 02](https://polyhaven.com/a/aerial_rocks_02). The daylight sky uses the upper hemisphere of Greg Zaal's [Kloofendal 48d Partly Cloudy](https://polyhaven.com/a/kloofendal_48d_partly_cloudy), aligned to the circuit sun. The game serves these files locally.

## Max map textures

All seven additional detailed courses reuse the road, building, rock and foliage sources above. The original JPGs in [textures/tracks](textures/tracks/) are also [Poly Haven CC0 assets](https://polyhaven.com/license).

- Tsukuba, Monza and Eifelring use [Aerial Grass Rock](https://polyhaven.com/a/aerial_grass_rock). Bahrain uses [Coast Sand 01](https://polyhaven.com/a/coast_sand_01) and [Venice Sunset](https://polyhaven.com/a/venice_sunset).
- Kirisame Hills uses [Forest Floor](https://polyhaven.com/a/forest_floor) and shares [Spruit Sunrise](https://polyhaven.com/a/spruit_sunrise) with Kelo Forest. [Pine Bark](https://polyhaven.com/a/pine_bark) supplies tree and timber detail.
- Red Mesa and Kelo Forest use the diffuse and OpenGL normal maps from [Red Sand](https://polyhaven.com/a/red_sand) and [Snow 02](https://polyhaven.com/a/snow_02), respectively.

## Simulation references

[Vehicle specifications, road tests and listening references](VEHICLES.md) describe the nine drivetrains and the modeled assumptions. All in-game engine sounds are synthesized. No recordings from the reference videos are embedded.

The game uses the [2024 US GT-R NISMO specifications](https://usa.nissannews.com/en-US/releases/2024-nissan-gt-r-press-kit) for vehicle dimensions, mass, power, torque, gear ratios and redline. The model year shown in the garage identifies the physics specification. The supplied asset retains its original 2023 listing title. The [GT-R owner’s manual](https://www.nissanusa.com/content/dam/Nissan/us/manuals-and-guides/gtr/2024/2024-nissan-gtr-owner-manual.pdf#page=273) informed the front torque range.

## Circuits

Tsukuba, Monza and Bahrain use original straight and arc geometry scaled to published distances. They are level approximations. The corner radii, scenery, sight lines, runoffs and braking markers are artistic interpretations. The game generates the buildings, artwork, textures, sky and route previews locally.

- **Tsukuba Course 2000, 2.045 km.** The layout uses the [official course specifications](https://www.tsukuba-circuit.jp/guide/course-spec.html) and [corner table](https://www.tsukuba-circuit.jp/race/circuit-trial/pdf/4_rulebook2026.pdf#page=23). The [Suzuka course guide](https://www.suzukacircuit.jp/eng/course_s/) was also reviewed when selecting the circuit.
- **Monza Grand Prix, 5.793 km.** The [circuit guide](https://www.monzanet.it/en/circuit/) and [Formula 1 circuit profile](https://www.formula1.com/en/information/italy-autodromo-nazionalemonza.FiJN1jnQlRLeHqOxIt13m) informed the straight lengths and sequence of corners.
- **Bahrain Grand Prix, 5.412 km.** See the [track specifications](https://www.bahraingp.com/corporate-sales/track-hire/) and [Formula 1 circuit profile](https://www.formula1.com/en/information/bahrain-bahrain-international-circuit-sakhir.2CaIdaOTCgQ3Yfnb37NmSS). The [BIC tower](https://www.bahraingp.com/blog/news/f1-fans-first-to-witness-bahrains-iconic-bic-tower-in-a-whole-new-light/) inspired the eight-storey landmark at the end of pit lane.
- **Eifelring North Loop, 10.275 km.** An original forest circuit inspired by the Nürburgring Nordschleife. Its route, elevation profile, section names and landmarks are fictional. Lap progress uses horizontal centreline distance.
- **Monaco, 3.337 km.** The [FIA circuit map](https://www.fia.com/system/files/decision-document/2025_monaco_event_-_circuit_map_-_monaco_2025_revised.pdf), [Formula 1 race profile](https://www.formula1.com/en/racing/2025/monaco) and [Port Palace guide](https://www.portpalace.com/en/actualites/circuit-monaco-guide) informed the course. The 44 m climb, street widths, façades and harbour are artistic approximations. The tightest turns have extra clearance for the road cars. The game uses [crowd recordings](#trackside-crowds) and synthesizes the tunnel echo.

## Software

Created with Blender 5.3.1. Rendering uses Three.js 0.184.0 with GLTFLoader, BufferGeometryUtils and SkeletonUtils, copied from an existing local installation. The [Three.js MIT license](vendor/LICENSE) is included. The phone menu unpacks its models with the decoder from [meshoptimizer](https://github.com/zeux/meshoptimizer) by Arseny Kapoulkine, under the [MIT license](vendor/meshoptimizer-LICENSE).

The phone pairing card draws its QR code with [qrcode-generator](https://github.com/kazuhikoarase/qrcode-generator) at commit `83b7e8f`, [MIT License](vendor/qrcode-LICENSE), copyright 2009 Kazuhiko Arase. QR Code is a registered trademark of DENSO WAVE.

The phone wheel’s ticks on an iPhone use the method from [vibration](https://github.com/ilyassesalama/vibration) at commit `bc889f3`, [MIT License](vendor/vibration-LICENSE), copyright 2026 Ilyasse.

The phone wheel’s lettering is [Titillium Web](https://fonts.google.com/specimen/Titillium+Web), copyright 2009–2011 Accademia di Belle Arti di Urbino and students of its MA course of Visual design, [SIL Open Font License 1.1](vendor/titillium-web/LICENSE).

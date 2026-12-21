# Vehicle data and simulation

The garage shows mechanical horsepower (1 hp ≈ 745.7 W), including electric assist where fitted. Ferrari and Lamborghini often publish metric horsepower (CV or PS, about 735.5 W). The two motor types deliver their torque through different shafts, so the Countach display quotes V12 torque alone. See [CREDITS.md](CREDITS.md) for mesh authorship, source history and license notices.

| Car and technical source | Drive and gearbox | hp | Peak torque (Nm) | Engine power peak / limiter (rpm) | Speed (km/h) |
| --- | --- | ---: | ---: | ---: | ---: |
| [Nissan GT-R NISMO, R35](https://usa.nissannews.com/en-US/releases/2024-nissan-gt-r-press-kit) | Variable AWD, 6 DCT | 600 | 652 | 6,800 / 7,100 | 315 estimated |
| [Ferrari LaFerrari](https://www.prnewswire.com/news-releases/the-laferrari-unveiled-at-geneva-195229671.html) | Rear, 7 DCT | 950 | >900 combined | 9,000 / 9,250 | >350 |
| [Lamborghini Countach LPI 800-4](https://preview.thenewsmarket.com/Previews/lamb/DocumentAssets/591986_v2.pdf#page=5) | AWD, 7 ISR | 803 | 720 V12 | 8,500 / 8,700 | 355 |
| [Lamborghini Aventador SVJ](https://preview.thenewsmarket.com/Previews/lamb/DocumentAssets/518301.pdf) | AWD, 7 ISR | 759 | 720 | 8,500 / 8,700 | >350 |
| [Porsche 911 GT3 RS, 992](https://newsroom.porsche.com/dam/jcr%3A1d390f77-93c3-49c0-89c7-634f5f02b26a/S22_3515_en.pdf) | Rear, 7 PDK | 518 | 465 | 8,500 / 9,000 | 296 |
| [Nissan Silvia S13](https://www.nissan-global.com/EN/HERITAGE_COLLECTION/silvia_ks.html), custom drift build | Rear, 5 MT | 400 | 470 | 7,000 / 7,600 | 255 estimated |
| [Subaru Impreza WRX STI, 2006 US](https://www.auto-brochures.com/makes/Subaru/Impreza/Subaru_US%20Impreza_2006.pdf#page=22) | AWD, 6 MT | 300 | 407 | 6,000 / 7,000 | 250 estimated |
| [Ford F-150 Raptor SuperCab, 2017 US](https://www.caranddriver.com/reviews/a15097031/2017-ford-f-150-raptor-supercab-test-review/) | 4WD, 10 AT | 450 | 691 | 5,000 / 6,000 estimated | 172 governed |
| [Formula 1, 2022](https://www.fia.com/sites/default/files/formula_1_-_technical_regulations_-_2022_-_iss_8_-_2021-12-15.pdf), game estimates | Rear, 8 sequential | 975 | 659 combined | 11,000 / 12,500 | 342 |
| Batmobile, Year Two | AWD, 4 automatic | 900 | 1,250 | 5,800 / 6,500 | 266 / 290 with jet |

The film used a [454 big-block](https://www.roadandtrack.com/car-culture/a40773532/the-batman-batmobile/) and [GQ reported 650 bhp](https://www.gq-magazine.co.uk/lifestyle/article/batmobile-2022-robert-pattinson-the-batman). Year Two is a fictional driving setup with a 6.2 L supercharged V8, 2,100 kg mass and 42% front weight. It retains the supplied model’s footprint. The game tune delivers 900 hp and shifts in 0.17 seconds. The synthesized V8 uses the low bank rhythm and higher exhaust harmonics of a Dodge Challenger pull-away as a reference. The four ratios are 2.48, 1.48, 1.00 and 0.75 with a 4.56 final drive. Reverse uses 2.07 and a 56 km/h governor. Front torque starts at 40% on launch, settles to 25% and drops during deliberate slides.

The independent 36 kN jet ramps up over 0.4 seconds and tapers over the last 0.6 seconds. After 15 seconds of thrust the jet recharges fully in ten seconds. Short bursts cool proportionally with a one-second minimum. A restart within ten seconds of early cutoff takes 0.4 seconds to spool instead of two. Braking or tapping Stop cuts thrust immediately.

## Reading the garage bars

Each bar starts at zero. A full bar (100) marks the highest value in that row across the current garage. Power, torque and top speed keep their original units and labels. The bars use the numeric game values, including 900 Nm for “900+” and 352 km/h for “350+”.

Handling and braking are **simulated dry-grip ratings**. Handling compares the tires’ baseline cornering grip (`tireMu`). Braking compares their longitudinal grip under braking (`brakeMu`). Each score is the car’s coefficient divided by the highest matching coefficient in `CARS`, multiplied by 100 and rounded. These scores describe game tuning. They don’t measure real-world performance, predict stopping distance or account for speed, downforce, tire temperature or weather.

After adding cars, run `node --test tests/garage-stats.test.js` to check all five scales and display labels. The browser check in [tests/garage.mjs](tests/garage.mjs) cycles through the current garage and compares each rendered bar with the selected car’s data.

## Power delivery and handling

- The GT-R retains the original US 2024 tuning and [variable torque split](https://www.nissanusa.com/content/dam/Nissan/us/manuals-and-guides/gtr/2024/2024-nissan-gtr-owner-manual.pdf#page=273). Its source mesh depicts a 2023 car.
- The LaFerrari combines an 800 CV V12 peaking at 700 Nm at 6,750 rpm with a 120 kW HY-KERS motor. The simulation adds up to 216 Nm equivalent before the gearbox and tapers that contribution as rpm rises. The [seven ratios](https://www.caranddriver.com/ferrari/laferrari/specs) use a 4.38 axle reduction. [MotorTrend's test car](https://www.motortrend.com/reviews/ferrari-laferrari-first-test) supplied the 1,585 kg mass and 39/61 weight split.
- Both Lamborghinis use a 6.5 L V12 peaking at 720 Nm at 6,750 rpm. The factory data sheets above give the single-clutch ISR gear ratios and 2.867 rear final drive. The 1.24 transfer ratio is an estimate from the related [Aventador LP 700-4 road test](https://s3.amazonaws.com/amv-prod-cad-assets/files/2012-lamborghini-aventador-lp700-4-road-test-review-car-and-driver2012-lamborghini-aventador-lp700-4-specs.pdf). The simulation uses the [measured SVJ mass](https://www.motortrend.com/features/2019-lamborghini-aventador-svj-first-test-review) of about 1,770 kg and estimates a road-ready Countach at 1,810 kg.
- The Countach's 34 CV, 35 Nm electric motor acts at the rear output. It sustains thrust through the ISR shift interruption. The motor reduction is estimated, and assist fades out by 130 km/h using [Sián hybrid behavior](https://preview.thenewsmarket.com/Previews/lamb/DocumentAssets/547324_v4.pdf#page=2) as a guide. All hybrids assume assist is available without tracking state of charge.
- The Porsche's rear-mounted flat-six peaks at 465 Nm at 6,300 rpm. Its PDK has shorter shifts than the ISR. The [38/62 weight split](https://www.motortrend.com/features/2023-porsche-911-gt3-rs-first-test-review) loads the rear axle. Full wing load is calibrated to [409 kg of downforce at 200 km/h](https://newsroom.porsche.com/en/2022/products/porsche-911-gt3-rs-world-premiere-29177.html).
- The 1992 Silvia uses the S13's 2.475 m wheelbase and a front-mounted [2.0 L SR20-series engine](https://www.nissan-global.com/EN/HERITAGE_COLLECTION/silvia_qs.html). The 1.471 m track and 0.301 m tire radius match the imported model. The 1,220 kg mass, even weight distribution, 4.14 final drive and 34° steering lock are custom game settings. The turbo four holds peak torque from 4,200 to 5,500 rpm. You can let the game shift the five-speed or change gears yourself. Listen for the turbo venting as the clutch cuts drive.
- The STI uses the US brochure's 3,351 lb (1,520 kg) curb weight, 2.54 m wheelbase and 225/45 R17 tires. The simulation assumes a loaded radius of 0.312 m and averages the two tracks at 1.493 m. Its 2.5 L turbo flat-four peaks at 300 lb-ft (407 Nm) at 4,000 rpm. [Cars101](https://cars101.com/subaru/impreza/wrxsti2006.html) lists the six forward ratios, reverse, 3.90 final drive and 7,000 rpm redline.
- [MotorTrend's 2006 road test](https://www.motortrend.com/reviews/2006-mitsubishi-evolution-ix-vs-subaru-wrx-sti-comparison-test-review) supplies the STI's 58/42 weight balance. The center differential starts at 41% front torque and can send up to 50% forward as the rear tires run out of grip. The game models automatic operation. The suspension is softer than the GT-R's and the spinning rear tires retain a little more cornering force on gravel. Deliberate first-gear drift launches trade some rear thrust for wheelspin while retaining AWD.
- The Raptor uses the [SuperCab dimensions](https://www.caranddriver.com/reviews/a15097031/2017-ford-f-150-raptor-supercab-test-review/), [front and rear tracks](https://www.f150hub.com/trucks/2nd-gen-raptor.html) and Car and Driver's 5,696 lb (2,584 kg) test weight. Its twin-turbo V6 reaches 510 lb-ft at 3,500 rpm. The [10R80 ratios](https://www.blueovaltrucks.com/tech-articles/ford-10r80-10-speed-automatic-transmission/) drive [4.10 axles and 315/70 R17 tires](https://www.fordservicecontent.com/Ford_Content/Catalog/owner_information/2017-Ford-F-150-Raptor-Supplement-version-1_su_EN-US-EN-US_10_2016.pdf#page=8). At full throttle the 107 mph governor intervenes in sixth. Manual shifts can reach tenth.
- The Raptor approximates automatic four-wheel drive with an estimated 31–50% front torque share. Other estimates include a 56% front weight bias, 0.425 m rolling radius and 6,000 rpm limiter. The truck has softer springs, less paved braking grip and more lateral grip from spinning tires on gravel. Speed-sensitive steering requests less lateral acceleration to help the long wheelbase through loose turns.
- The generic 2022 Formula 1 car combines a 1.6 L turbo V6 with up to 120 kW of electric assist. Velocity estimates the torque curve, eight gear ratios, downforce and slick tire grip. The steering rack uses partial Ackermann geometry, so the inside front tire turns more sharply. The wheel layout takes inspiration from the [Mercedes steering wheel guide](https://www.mercedesamgf1.com/news/how-does-an-f1-steering-wheel-work). It uses the original model’s three rotaries and an original display layout.
- On paved circuits, the single-seater computes slip, spin and combined braking and cornering forces at each tire. A limited-slip differential couples the rear wheels. As the driver eases off the brakes, [brake migration](https://www.mercedesamgf1.com/news/insight-hitting-the-brakes-in-monza) shifts some of the pressure rearward. The model estimates [downforce](https://www.mercedesamgf1.com/news/feature-downforce-in-formula-one-explained) from forward speed squared. Opening the flap reduces drag and rear load. The game uses straight-line throttle, speed and dry conditions to trigger it, with no race-specific activation zones. The car shares the fleet’s handling model in reverse, on loose surfaces and during handbrake slides. These are tuning estimates for the game.

On stages that support tire fitment, the STI uses winter tires on snow (1.06 times the stage grip). The Raptor's all-terrain tires use 1.12 on dirt and 1.10 on snow. These are game estimates. The multipliers leave paved circuits and their gravel traps unchanged.

The game interpolates estimated torque curves through published peaks. Wheel speed uses gear, transfer and axle ratios with a loaded tire radius. Thrust tapers at each speed target, using 352 km/h for the two open-ended ratings. Dry grip, brake balance, losses, shift timing, aero transitions and steering angles are tuning estimates. The two Lamborghinis and the Porsche steer the rear wheels opposite the fronts at low speeds and in phase at high speeds.

Each tire samples the surface. Temperature resolves per axle. The road cars also resolve combined braking and cornering forces per axle. Only driven axles receive propulsion or engine drag. AWD apportions torque according to remaining grip. The model omits individual differential internals and factory torque-vectoring maps.

## Sound references

The game synthesizes its own pressure pulses, intake, transmission and shift transients. The following listening references guided tuning. No video or recorded audio is bundled.

| Reference | Cue used in synthesis |
| --- | --- |
| [LaFerrari at 2:12](https://www.youtube.com/watch?v=cF1lqfJtjHY&t=132s) | Smooth upward sweep with ringing upper harmonics |
| [Countach at 1:53](https://www.youtube.com/watch?v=K7qn0gwVOTA&t=113s) | Broad low growl, narrower bark at high rpm, pause and snap on shifts |
| [Aventador SVJ at 4:54](https://www.youtube.com/watch?v=rLK_Yey4atk&t=294s) | Strong low pulse and a rougher edge under load |
| [GT3 RS at 0:08](https://www.youtube.com/watch?v=fIPjrLCjQwE&t=8s) | Raspy flat-six building to a bright howl with quick PDK drops |

The Batmobile’s simulated supercharger turns 2.4 times per crank revolution. Four lobes give a 560 Hz whine at 3,500 rpm and 928 Hz at 5,800 rpm. Opening the throttle brings the whine forward over the V8. Lifting quiets it without a turbo hiss. The separate jet has its own spin-up and burn sounds.

The F1 cockpit retains the turbo, intake, tires and wind in stereo. A 7.2 kHz low-pass filter and 5% output gain reduction simulate a small amount of helmet attenuation. The chase camera uses an 8.5 kHz filter.

The STI and Raptor use original synthesized profiles. A delay between the STI's two banks groups the flat-four pulses into pairs. The truck's V6 has a lower intake resonance and less transmission whine. Both profiles respond to boost and throttle lift.

## Reproducing the checks

`node --test tests/fleet.test.js` exercises the cars below on level dry pavement at 120 Hz with automatic shifts and pre-warmed tires. The checks cover every forward gear, acceleration, speed targets, driven axles, hybrid assist, rear steering and aero. The simulated launches below are calibration runs, independent of the game circuit.

| Car | Published 0–100 / 0–200 km/h (s) | Simulated 0–100 / 0–200 km/h (s) |
| --- | --- | --- |
| LaFerrari | <3 / <7 | 2.94 / 6.59 |
| Countach | 2.8 / 8.6 | 2.91 / 8.56 |
| Aventador SVJ | 2.8 / 8.6 | 2.97 / 8.59 |
| GT3 RS | 3.2 / 10.6 | 3.34 / 10.29 |
| Silvia S13 Drift | Custom tune | 3.79 / 10.98 |
| Impreza WRX STI | See mph figures below | 4.76 / 19.83 |
| F-150 Raptor SuperCab | See mph figures below | 5.25 / above governor |
| Formula 1 | Game estimates | 2.66 / 4.88 |

MotorTrend measured 4.5 s to 60 mph and 12.1 s to 100 mph for the STI. The simulation takes 4.52 s and 11.92 s respectively. Its 60–0 mph stop takes 33.0 m on dry asphalt, close to the measured 108 ft (32.9 m), and 42.8 m on gravel.

Car and Driver measured 5.0 s to 60 mph and a 206 ft stop from 70 mph in the Raptor SuperCab. The simulation takes 4.96 s and 206 ft (62.9 m) on dry asphalt. The same stop takes 79.1 m on gravel.

The optional `fleetAudioTest(page)` in [tests/fleet-audio.mjs](tests/fleet-audio.mjs) renders both views offline on a Playwright page at the game URL. It switches cars in one audio graph and checks firing pitch, peak level and rising volume through the rev range. It also checks turbo spool and release on the GT-R, Silvia, STI, Raptor and F1, and measures the Batmobile’s supercharger tone in both views.

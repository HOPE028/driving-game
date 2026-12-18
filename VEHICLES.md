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

## Reading the garage bars

Each bar starts at zero. A full bar (100) marks the highest value in that row across the current garage. Power, torque and top speed keep their original units and labels. The bars use the numeric game values, including 900 Nm for “900+” and 352 km/h for “350+”.

Handling and braking are **simulated dry-grip ratings**. Handling compares the tires’ baseline cornering grip (`tireMu`). Braking compares their longitudinal grip under braking (`brakeMu`). Each score is the car’s coefficient divided by the highest matching coefficient in `CARS`, multiplied by 100 and rounded. These scores describe game tuning. They don’t measure real-world performance, predict stopping distance or account for speed, downforce, tire temperature or weather.

After adding cars, run `node --test tests/garage-stats.test.js` to check all five scales and display labels. The browser check in [tests/garage.mjs](tests/garage.mjs) cycles through the current garage and compares each rendered bar with the selected car’s data.

## Power delivery and handling

- The GT-R retains the original US 2024 tuning and [variable torque split](https://www.nissanusa.com/content/dam/Nissan/us/manuals-and-guides/gtr/2024/2024-nissan-gtr-owner-manual.pdf#page=273). Its source mesh depicts a 2023 car.
- The LaFerrari combines an 800 CV V12 peaking at 700 Nm at 6,750 rpm with a 120 kW HY-KERS motor. The simulation adds up to 216 Nm equivalent before the gearbox and tapers that contribution as rpm rises. The [seven ratios](https://www.caranddriver.com/ferrari/laferrari/specs) use a 4.38 axle reduction. [MotorTrend's test car](https://www.motortrend.com/reviews/ferrari-laferrari-first-test) supplied the 1,585 kg mass and 39/61 weight split.
- Both Lamborghinis use a 6.5 L V12 peaking at 720 Nm at 6,750 rpm. The factory data sheets above give the single-clutch ISR gear ratios and 2.867 rear final drive. The 1.24 transfer ratio is an estimate from the related [Aventador LP 700-4 road test](https://s3.amazonaws.com/amv-prod-cad-assets/files/2012-lamborghini-aventador-lp700-4-road-test-review-car-and-driver2012-lamborghini-aventador-lp700-4-specs.pdf). The simulation uses the [measured SVJ mass](https://www.motortrend.com/features/2019-lamborghini-aventador-svj-first-test-review) of about 1,770 kg and estimates a road-ready Countach at 1,810 kg.
- The Countach's 34 CV, 35 Nm electric motor acts at the rear output. It sustains thrust through the ISR shift interruption. The motor reduction is estimated, and assist fades out by 130 km/h using [Sián hybrid behavior](https://preview.thenewsmarket.com/Previews/lamb/DocumentAssets/547324_v4.pdf#page=2) as a guide. Both hybrids assume assist is available without tracking state of charge.
- The Porsche's rear-mounted flat-six peaks at 465 Nm at 6,300 rpm. Its PDK has shorter shifts than the ISR. The [38/62 weight split](https://www.motortrend.com/features/2023-porsche-911-gt3-rs-first-test-review) loads the rear axle. Full wing load is calibrated to [409 kg of downforce at 200 km/h](https://newsroom.porsche.com/en/2022/products/porsche-911-gt3-rs-world-premiere-29177.html).
- The 1992 Silvia uses the S13's 2.475 m wheelbase and a front-mounted [2.0 L SR20-series engine](https://www.nissan-global.com/EN/HERITAGE_COLLECTION/silvia_qs.html). The 1.471 m track and 0.301 m tire radius match the imported model. The 1,220 kg mass, even weight distribution, 4.14 final drive and 34° steering lock are custom game settings. The turbo four holds peak torque from 4,200 to 5,500 rpm. You can let the game shift the five-speed or change gears yourself. Listen for the turbo venting as the clutch cuts drive.

The game interpolates estimated torque curves through published peaks. Wheel speed uses gear, transfer and axle ratios with a loaded tire radius. Thrust tapers at each speed target, using 352 km/h for the two open-ended ratings. Dry grip, brake balance, losses, shift timing, aero transitions and steering angles are tuning estimates. The two Lamborghinis and the Porsche steer the rear wheels opposite the fronts at low speeds and in phase at high speeds.

Each tire samples the surface. Grip, temperature, combined braking and cornering forces resolve per axle. Only driven axles receive propulsion or engine drag. AWD apportions torque according to remaining grip. The model omits individual differential internals and factory torque-vectoring maps.

## Sound references

The game synthesizes its own pressure pulses, intake, transmission and shift transients. The following listening references guided tuning. No video or recorded audio is bundled.

| Reference | Cue used in synthesis |
| --- | --- |
| [LaFerrari at 2:12](https://www.youtube.com/watch?v=cF1lqfJtjHY&t=132s) | Smooth upward sweep with ringing upper harmonics |
| [Countach at 1:53](https://www.youtube.com/watch?v=K7qn0gwVOTA&t=113s) | Broad low growl, narrower bark at high rpm, pause and snap on shifts |
| [Aventador SVJ at 4:54](https://www.youtube.com/watch?v=rLK_Yey4atk&t=294s) | Strong low pulse and a rougher edge under load |
| [GT3 RS at 0:08](https://www.youtube.com/watch?v=fIPjrLCjQwE&t=8s) | Raspy flat-six building to a bright howl with quick PDK drops |

## Reproducing the checks

`node --test tests/fleet.test.js` exercises the cars below on level dry pavement at 120 Hz with automatic shifts and pre-warmed tires. The checks cover every forward gear, acceleration, speed targets, driven axles, hybrid assist, rear steering and aero. The simulated launches below are calibration runs, independent of the game circuit.

| Car | Published 0–100 / 0–200 km/h (s) | Simulated 0–100 / 0–200 km/h (s) |
| --- | --- | --- |
| LaFerrari | <3 / <7 | 2.94 / 6.59 |
| Countach | 2.8 / 8.6 | 2.91 / 8.56 |
| Aventador SVJ | 2.8 / 8.6 | 2.97 / 8.59 |
| GT3 RS | 3.2 / 10.6 | 3.34 / 10.29 |
| Silvia S13 Drift | Custom tune | 3.79 / 10.98 |

The optional `fleetAudioTest(page)` in [tests/fleet-audio.mjs](tests/fleet-audio.mjs) renders both views offline on a Playwright page at the game URL. It switches cars in one audio graph and checks firing pitch, peak level and rising volume through the rev range.

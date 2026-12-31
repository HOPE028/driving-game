# Velocity

[Play in a WebGL 2 browser](https://hope028.github.io/driving-game/?v=ipad1). Choose a Nissan GT-R NISMO, Ferrari LaFerrari, Lamborghini Countach LPI 800-4, Lamborghini Aventador SVJ, Porsche 911 GT3 RS, Nissan Silvia S13 Drift, Subaru Impreza WRX STI, Ford F-150 Raptor SuperCab, 2022 Formula 1 car or Batmobile. Race your ghost, six AI drivers or up to two friends on five paved circuits and two loose-surface stages, or practice drifting at Kirisame Hills.

[Create an account or sign in](https://hope028.github.io/driving-game/#profile) · [World leaderboard](https://hope028.github.io/driving-game/#world). Both open in the game. Your guest times and settings stay in this browser.

## License

The [MIT License](LICENSE) covers Velocity’s original source code and accompanying documentation. Third-party software, models, artwork and trademarks are excluded. See the [license scope and exceptions](CREDITS.md#license-scope) before redistributing the game.

**Noncommercial car assets.** See [credits, source links, modifications and license terms](CREDITS.md) before using the models. Redistribution rights are unresolved for the GT-R's Assoluto Racing source, the Aventador interior and the Porsche's CSR2 base. The Aventador exterior carries a noncommercial restriction. The Ferrari and Porsche adaptations carry ShareAlike terms.

## Play

**[Corner practice](PRACTICE.md)** opens from **Practice** in the garage or **Corner practice** on a paused solo lap. Pick one of four sections on any timed course. Watch the coach or take the rolling start, then press **R** to retry. Drag across the speed graph to find where you gained or lost time. Try three clean runs within half a second, then choose **Full lap** to time that section against your best lap. Practice has its own driving-line switch and saves clean runs separately from lap records.

**Batmobile** is car 2, immediately after Formula 1. The 2,100 kg Year Two setup combines a 900 hp supercharged V8 and four-speed automatic with rear-biased AWD. The supercharger whine rises with RPM and quiets when you lift off the gas. It reaches 266 km/h on engine power and about 290 km/h with the jet on a long straight. On Max tracks it keeps full scenery and limits the driving view to 3.69 million pixels with lighter antialiasing to reduce graphics memory use. Switch from Chase to Cockpit with Camera or C to see the gold steering badge and live turbine gauge. Tap the blue Rocket button in place of Recenter or press Left Shift with manual controls. The turbine spins up for two seconds before up to 15 seconds of thrust. On a straight, one burst from rest can reach 290 km/h even without holding Gas. The jet recharges in ten seconds after a full burn and sooner after a short burst. There is no limit on the number of bursts. Tap Stop or press Left Shift again to cut the jet and coast. Braking also cancels it. Impacts and rolls leave the burst running, with normal crash physics and damage settings.

**Dramatic Mode** is on by default. Turn it off in **Driving settings → Audio** on the computer or paired phone. Each time the Batmobile jet ignites, the score starts at 2:03 and fades as the turbine winds down. Adjust the music with **Car stereo** and the V8 and jet with **Engine**.

For a local session, run `python3 -m http.server 8085 --bind 127.0.0.1` from the project root and open [localhost](http://127.0.0.1:8085/). You can also use `npm start` or double-click `Play.command` on macOS. Keep the server running. The game includes the runtime libraries and models. No package installation or Blender export is needed.

Open **Change car** or either adjacent arrow to browse pictures of the fleet. Hover over a thumbnail or use the left and right arrows to compare cars. Click a thumbnail, click the large picture or press **Enter** to load that model. **Esc** keeps your current car. The pictures show the default colors. The garage remembers your last selection and the paint for each car.

Open **Maps** in the garage to choose a circuit, a loose-surface stage, Kirisame Hills or a city. Each card opens the map’s settings. For a circuit, stage or drift loop, pick the weather and time of day, then select a graphics preset. For a city, choose a district and traffic level as well, then press **Select map**. The main button changes to **Drift** or **Drive City** for those maps. AI races, multiplayer and lap times use the last racing circuit or stage.

Drag the car in the garage to orbit it, scroll to zoom, choose a paint finish and click **Sunny / Day** to choose the weather and time of day. The sliders button opens [Driving settings](https://hope028.github.io/driving-game/?v=presets1#settings). The full-screen button in the garage and driving toolbar enters or exits full screen when your browser supports it.

### Driving presets

Open **Driving settings** in the garage or pause menu. The two bars work independently. Tap a level, drag to it or focus a bar and use the arrow keys. Choose **Customize** to adjust one setting under **Display** or **Assists**. The bar shows **Custom** whenever your choices fall between presets. Your settings save automatically.

| Graphics | Scenery in the garage | Rival detail | Motion blur | Resolution |
| --- | --- | --- | --- | --- |
| Low | Performance | Performance | Off | Targets 60 FPS |
| Balanced | Performance | Balanced | Natural | Targets 60 FPS |
| High | Max | Quality | Natural | Targets 60 FPS |
| Max | Max | Quality | Natural | Fixed |

Low uses Performance graphics, Balanced uses Standard and the two highest levels use maximum graphics. The garage loads a changed circuit once you close settings. During a drive or in a lobby the graphics bar leaves the loaded scenery alone. Camera, lighting and the optional Gotham 4K switch stay separate.

| Driving assistance | Shifting | Driving aids | Track guidance |
| --- | --- | --- | --- |
| Beginner | Automatic | ABS, traction control and countersteering | Driving line, ghost, live splits and practice braking cues |
| Normal | Automatic | ABS, traction control and countersteering | Ghost, live splits and practice braking cues |
| Sport | Automatic | ABS | Live splits |
| Expert | Manual | Off | Off |

New garages start at **Max** and **Normal**. Existing settings carry over. Expert uses your shift keys (K up and J down by default). A paired phone always shifts automatically. On city drives, Beginner and Normal share one position because there’s no track guidance. Presets leave key bindings, steering sensitivity, damage and race rules alone.

**[Multiplayer → Quick match](MULTIPLAYER.md#quick-match).** Select **Join queue** to race another player with your garage car. The game pairs two drivers anonymously for one dry lap of Tsukuba with no vehicle contact. The countdown starts when both drivers have loaded. Cancel at any time while searching or select **Find new match** after the race.

**[Private lobby](MULTIPLAYER.md#private-lobbies-for-two-or-three-drivers).** Join by code or invite link. In the lobby, use **Change car**, pick a paint color, or open **Settings**. The host chooses the track, weather, laps and contact. During a race, press **Esc** for live settings. Your car coasts and the race keeps running. **Back to lobby** keeps your seat and code. Once everyone returns, you can change the setup and race again. If the host leaves the lobby, it closes for everyone.

**Nissan Silvia S13 Drift.** Select car **07**. The [imported Silvia by Lexyc16 and myedsu](CREDITS.md#nissan-silvia-s13-drift) sends 400 hp to the rear wheels through a short-geared five-speed. Choose **Maps → Kirisame Hills**, press **Drift** and tap **C** for a right-hand-drive [180SX cockpit by autoNgraphic](CREDITS.md#silvia-cockpit). Follow the yellow steering stripe when countersteering. The small display by the center vents shows drift angle. The twin dials show road speed and engine speed, with shift lights and gear between them.

**Subaru and Ford.** Select **08** for the 2006 Impreza WRX STI with a 300 hp turbo flat-four, six-speed manual and rear-biased AWD. Select **09** for the 2017 F-150 Raptor SuperCab with a 450 hp twin-turbo V6, ten-speed automatic and all-terrain tires. Press **C** from chase view to enter the cockpit. The Subaru's center display shows the front and rear torque split and a rev bar. The Raptor's screen shows the course ahead and your speed. Leave more braking room in the pickup. See [model credits and Raptor import details](CREDITS.md#subaru-impreza-wrx-sti-and-ford-f-150-raptor) and [handling notes](VEHICLES.md).

**Formula 1.** New garages start with car **01**, the [2022 single-seater by Luis Adrian V.](CREDITS.md#2022-formula-1). It has a simulated 975 hp turbo hybrid V6, an eight-speed sequential gearbox and slick tires. Press **C** from chase view. The wheel shows 15 shift lights, gear, speed, RPM, DRS status, front and rear tire temperatures and pedal pressure. The switch labels and rotary markings are decorative. DRS opens automatically on fast, dry straights at full throttle and closes when you brake or turn. The open cockpit keeps the exhaust, turbo and wind close to chase-view volume.

On pavement, squeeze the brakes hard at high speed and ease off as downforce falls. Each front tire can lock independently. Try turning off **Anti-lock brakes**, **Traction control** and **Countersteer assist** in **Driving settings → Assists**. With a racing wheel connected, open **Controls** (**H**) → **Bindings & calibration** and enable **Direct F1 wheel steering** for full steering travel at any speed. This also leaves slide correction to you. Press **J** to downshift or **K** to upshift by default. An early downshift can drive the engine beyond its 12,500 RPM fuel cut. The simulated clutch slips at 15,000 RPM.

### Impacts and rollovers

A hard side hit can lift the wheels or roll a car in Drive, Drift, City Driving, AI races and multiplayer. This works even with damage off. With **No contact**, rivals can pass through each other and barriers still affect every car. Solo replays and best-lap ghosts show the roll.

Open **Pause → Driving settings → Reset car** to repair your car and move it to a clear spot nearby, even at 0% damage or with Crash simulator off. On the phone wheel, tap **Pause** (or **Menu** in multiplayer), then **R Reset car**. The same button stays at the top of every Driving settings tab. A reset keeps completed laps, city trip distance and drift scores. It invalidates the current timed lap or ends the current drift chain.

When damage is critical, tap the yellow **R** in the middle of the phone wheel to repair without opening the menu. It also appears in solo drives if you overturn or hold Gas for two seconds with almost no movement. The glow stays steady with reduced motion enabled.

Press **R** to recover in solo modes. During AI and multiplayer races an overturned car rights itself in place after about three seconds at rest. The race clock keeps running and the car keeps its damage and lap progress.

### Crash simulator

- **Drive, Drift and City Driving** share a switch under **Driving settings → Assists**. Turning off Vehicle damage turns off the simulator too.
- **AI race** has a separate switch in race setup. After a finish, select **Race again** to change it for all seven drivers.
- **Quick match** keeps the simulator off. In a **Private lobby**, the host can change it in the lobby or before a rematch. Everyone sees the setting, and it stays fixed for the race.

The car diagram shows where a hit landed. Amber starts at 25% damage, red at 65% and a dashed border marks a failed part. Only another impact makes damage worse. A struggling engine can stay in limp mode indefinitely. A seized engine or failed drivetrain stops the car.

A damaged tire sags and makes a rhythmic thump as you drive. A blowout makes a sharp pop and the bare rim can throw sparks on pavement. Adjust these sounds with **Tires & road**. Two flat tires still leave the car drivable, with less grip and a lower top speed.

When damage is critical, click **R** on the diagram or press **R** to repair at a clear spot roughly 10 m back. A broken mirror alone won’t trigger the prompt.

- In solo modes the keyboard shortcut also works before critical damage. **Pause → Restart run** starts over.
- In AI races and multiplayer, the keyboard shortcut and yellow **R** prompt require critical damage. **Reset car** works at any damage level after GO. The clock keeps running and completed laps stand. AI drivers wait two seconds before attempting a repair. If there’s no space, try again once traffic clears.

### Night mode and headlights

Click the conditions button next to **Map detail** or **City setup** in the garage. Choose **Day** or **Night**, then **Sunny** (**Clear** at night) or **Rain**. The button shows both choices, such as **Rain / Night**. Gotham City stays at night in both clear weather and rain. The garage and Maps share the same weather and time settings. Leaving Gotham restores your time of day. On other maps, switch **Night mode** under **Driving settings → Display**. Replays use your current lighting and the recording’s weather. In multiplayer, each driver chooses their own lighting.

Headlights come on automatically at night. Press **L** to toggle them while driving, or choose **Automatic**, **On** or **Off** under **Display**. You can reassign **L** under **Controls**. The game remembers these settings. The Formula 1 car projects light from the front wing.

The low beams follow the car over hills, with a wide spread close to the car and a brighter patch farther down the road. At night, nearby traffic and race opponents also light the pavement.

White reverse lights come on when the gearbox shifts into **R**, even with the headlights off. The red brake lights still work while you back up. Both sets of lights illuminate nearby surfaces and reflect in wet pavement.

### Map detail

New garages start with the **2022 Formula 1** car at **Monaco** with **Max Max Max** detail. The game remembers your car, track and detail settings. For faster loading, choose **Performance** under **Map detail** in the garage or **Driving settings → Display → Map detail** before driving. Your selection follows you to other tracks, including **Drift** at Kirisame Hills. The game loads the selected venue on demand. A first visit uses about 10–14 MB of [sky photographs and surface scans](CREDITS.md#max-map-textures), some of which are shared. If a pack fails to download, you can drive in Performance and retry from the garage.

Max Max Max also sets **Graphics** to **Max Max Max** and **Rival car detail** to **Quality**. You can adjust both while driving. Choosing Max Max Max again reapplies both settings. Choosing Performance restores your previous settings unless you changed them manually. Road geometry, timing, ghosts and records are shared. Each multiplayer driver can use their own detail level.

| Map | What to look for in Max Max Max |
| --- | --- |
| Tsukuba Circuit | Blossom petals blowing across the hairpins, the pit crews and the wooded peaks beyond the bleachers. |
| Monza | The old banking above the track, Italian flags along the grandstands and long shadows under the park trees. |
| Bahrain | Sakhir tower, the observation wheel and illuminated canopies against the evening sky. |
| Eifelring | Fans on timbered balconies, hillside camps and a castle on the ridge. |
| Monaco | Crowds along the harbour, pedestrians under café awnings and sunlight moving across the yachts. |
| Red Mesa | Wind pumps, balloons and sandstone arches along the gravel stage. |
| Kelo Forest | Snow-covered firs, chimney smoke, lookout towers and a jetty on a frozen lake. |
| Kirisame Hills | Lanterns, market stalls, pagodas and falling maple leaves around the drift loop. |

The Max circuits, stages, drift course and Gotham maps use Monaco’s camera effects. Hikari uses a lighter camera pass. Open **Driving settings → Display** to see the driving resolution for your current window and car. For example, a GT-R on fixed Max at 1920 × 1080 and 1× display density renders at 2880 × 1620.

Leave **Automatic performance** off to keep resolution and effects fixed. This is the default for new profiles. The game remembers saved choices, including an earlier choice to enable Dynamic resolution.

For a wet-weather comparison, start an AI race on [Monaco](CREDITS.md#monaco-textures). Watch each car's spray clear in the tunnel and the field's reflections return in the puddles at the exit. Listen for the [crowd](CREDITS.md#trackside-crowds) on your right as you pass the pits. The cheers fade to chatter when you stop and give way to the engine echo under the hotel. Adjust the crowd with **Rain & wind** and the tunnel echo with **Engine**.

**City Driving.** In **Maps**, choose **Hikari City** or **Gotham City**. Pick a starting district, clear weather or rain, and traffic from Off to Rush hour. Confirm with **Select map**, then press **Drive City**. On a gamepad use the D-pad to move between settings and change them. On the phone wheel choose **City Driving** and use the arrows to pick a district after choosing your car. Traffic queues on red and turns or continues on green. The colored indicator shows the light ahead and the distance from your front bumper to the stop line. The trip meter counts distance in either direction. There are no laps, ghosts, leaderboards or replays in this mode.

Click or tap the rotating minimap to see the whole city with north at the top. Your red arrow keeps moving while the map is open. Choose a district or landmark, tap a road name, or drop a pin anywhere on the map. The pin snaps to the nearest road. Follow the green line on the minimap or in-car map and the turn distances under the trip meter. In Hikari, count roundabout exits clockwise. If you take a detour the route updates as you drive. Reopen the map and choose **Clear** to stop directions. In either city you can drive between all starting locations without loading a new map.

For a longer outing, open the map and pick a **Scenic drive** in the destination list. Follow the green line to your next stop. The dashed line shows the rest of the trip. Pass each stop at your own speed and the directions advance automatically. Try **Old Town to the pier** for the lanterns, mountain tunnel and fish market, or **Bridge and Broadway** for a night loop through Gotham. After the last stop you can keep driving.

**Gotham City** opens on the county map at night. The county has 21 starts, 21 scenic drives and right-hand traffic. Start at **Trigate Bridge** to cross the river into Uptown. Take Exit 9 for Arkham. Select **Cape Carmine** for a short drive to the beach. Slow down at the beach access sign. Tyres throw spray in the shallows for about ten metres. Turn back before the orange and white buoys. You can also drive onto the piers at Dixon Docks, Port Adams and Tricorner Yards. Deep water beyond the buoys or a pier ends your drive.

On both Gotham maps, **Light** uses the previous Normal traffic density. **Normal** and **Rush hour** put more cars on the road. Try the **Theatre District** in rain or **Times Square** on the original map. Look for the moving signal in the clouds and a helicopter sweeping the road with a searchlight. Turning traffic off clears the AI cars while people and helicopters remain.

People walk in pairs, wait at stops and hail cabs. Tap **B** to sound the horn and watch nearby pedestrians turn their heads. They can step aside on a slow approach. On impact, their limbs, phones and umbrellas react to the speed and direction of contact. Max adds two higher-detail character models for close views.

To see the city lights, start in **Bowery at night** and choose **Scenic drives → Opening night**. The route passes the Iceberg Lounge, Times Square, Diamond Tower, the Orpheum and the opera house on its way to Gotham Plaza. In Times Square look for the live ticker above the **Gotham City News** studio.

For a quieter drive, try **Scenic drives → Park lights**. It links West Park Bank, Robinson Arch, the Reservoir Gatehouse and Robinson Pavilion with Grand Circus. **Robinson Park to the beach** takes the expressway out to Cape Carmine.

For a drive along the water, choose **West River Drive**. Take **Scenic drives → West River to the beach** past Ferry Landing and Mariner Point to the sand beyond Brown Bridge. You can also set a waypoint on **Ocean Avenue** by Amusement Mile or **Harbor Esplanade** by Port Adams.

For the industrial waterfront, start at **Tricorner Quay**. Open **Full map → Freight piers and gates** and pick **Pier 83 · Meridian**. The route ends at the driveway on the quay. Turn onto the pier to drive alongside the freighter. Choose **Gate 7** for the southern approach to the terminal, or **Gate 2** for the weigh lanes by the railway. **Scenic drives → Freight by night** links Port Adams, Dixon Docks and Tricorner.

Cross **Trigate Bridge** into Uptown and look for three office towers on the bend. Follow a row of lit windows beneath the copper roof. On Max and Plus, you can pick out the blinds and ceiling lights as you get closer. Plus adds furnished rooms and reflections from the opposite side of the street.

On Performance, look for streetlight reflections travelling across the paint. Max and Plus also reflect the skyline in moving water.

Start at **Wayne Tower** and look right into the car park. On Performance, watch the light move across the tinted windows. On Max and Plus, get close enough to see the seats through the windscreen. In **Bowery at night**, follow the reflections across the hardware store windows as you drive past.

For a close look at the shopfronts, select **Theatre District** in rain with **Max Max Max +**. In **Chase**, hold **Z** and move the mouse around the car. Watch the shop lights give way to the car’s reflection in puddles. Swing around to the front and press **L** to see the headlight streaks switch off and on.

To see the lights under the stacked expressways, start at **Port Adams** and follow Gotham Parkway.

**Gotham 4K** is an optional setting for the county map. Choose **Max Max Max +** in City setup, confirm the map and open **Driving settings → Display**. Choose **Max Max Max** graphics, turn off **Automatic performance** and enable **Gotham 4K**. The switch shows the render size for your window. A 16∶9 window at least 1280 pixels wide can reach 3840 × 2160. The setting uses more GPU memory and resets when you reload.

Open the map and zoom in to see exit numbers. Zoom in further to see lane widths, the direction of each ramp and the split between two lanes. Tap an exit number to route to it. The **+** and **−** buttons follow the car until you drag the map or use the scroll wheel. **Full map** restores the starting view. Gold lines mark expressways, green lines mark ramps, and red bars mark road closures. You can turn around in front of the barricades. Choose **Scenic drives → Three bridges at night** for a river crossing, a run through the central park and a return trip past the airport.

**Midtown · Original map** keeps the thirteen previous Gotham starts in the same district list. Choose **River Drive** on the garage screen or phone to drive north with Midtown on the left and water on the right. Turn onto the bridges at Park South, 54th, 51st or 49th to reach the **East End**. Adams Avenue passes beneath the east flyovers. The striped curb marks an open drop to the water.

Start at **Narrows Bridge** for a view across the river. Look for shopfronts at the foot of the towers and the promenade lights reflected in the water.

For a guided tour, start on **River Drive**, open the map and select **Scenic drives → River and Crosstown**. The six stops take you along the waterfront, through two interchanges and across the 51st and 49th Street bridges on the way to Times Square.

**Crosstown Expressway** has three lanes each way above the avenues. From River Drive, head north past 56th Street and take the right-hand ramp to go east. Heading south, take the ramp after 57th Street to go west. Follow Exit 14 for Seventh Avenue and turn left for Times Square. Staying on the street takes you under the highway.

From **Times Square**, follow Seventh Avenue north under the elevated railway. The EXPWY signs lead to a 5 km run across **Narrows Bridge**, along the waterfront and back through **East Tunnel**. Continue west on 52nd past the **Civic Center** and turn left on Seventh to return to the square. For a different approach, start on **Broadway** or **Park South**. The destination list also includes Gotham Police HQ, the bank, the courthouse clock, the Orpheum and the elevated railway. Gotham stays at night and preserves your time of day for Hikari.

Start at **Aparo Expressway** for the west river or **The Knot** for the stacked flyovers. Follow the numbered exits and use the city map to set a destination. At **Dixon Docks**, the striped curb marks an open edge. Entering the water ends the drive even with damage off. On **Sprang Bridge** and **Robinson Bridge**, the cones can tip over. Turn around before the solid barricade.

**Hikari City** has eleven starts and left-hand traffic. Choose day or night. People walk between the shops, wait under awnings in the rain and step back from cars on the pavement. Hikari Central has four exits to the surrounding districts.

Follow Hikari-dori north past the observation tower to **Shirakawa Old Town**. Turn onto Shirakawa-dori for the timber shops or stay under the paper lanterns and climb Maple Pass to the pagoda. At night, the shop windows and lanterns light up.

- **Straight ahead** leads to Kōyō Circle. Go clockwise around the pagoda and take the uphill road to Maple Pass and Hinoki Pass, cross Minato Bridge on the Bay Expressway or wind past the torii gates on Shrine Coast.
- **Right at the first lights** leads to Minato Circle. Take Harbour Road south to the open drift pier and use the handbrake to start a slide. The expressway and Shrine Coast both connect the two circles.
- **West Ramp** leads to Cedar Circle. Try the long curves of Nishi Expressway or the tighter bends through Inari Valley. The mountain tunnel runs north to Hinoki Pass.
- **South Ramp** leads to the lighthouse at Lantern Circle. Follow the fish market to the pier or take Hoshino Bridge west to the mill.

Try cruising at about 40 km/h along Hikari-dori to catch a series of green lights. When you stop near a red light, the indicator shows how many seconds remain. Other drivers can change their route if the next block is full.

Traffic uses all four ramps in both directions. Watch the indicators as drivers merge before a circle, give way to cars already on the circle and take different exits. A **Yield** triangle shows the distance to the road markings at a circle or a Broadway crossing. On the drift pier, traffic stays on the rim. Choose **Off** to have the whole road to yourself.

Traffic switches its lights on in rain and tunnels. On a wet road, moving cars throw spray from the tires. The mist lights up briefly when they brake.

Hold **1**, **D-pad up**, or **Cruise** on the HUD or phone wheel for a gentler accelerator. Cruise aims for 38 km/h on city streets and up to 80 km/h on expressways. It eases off for traffic and red lights. You still steer, choose your gap at junctions and brake for obstacles. Release to coast or press the accelerator to pass. After braking, sliding or a collision, release Cruise before using it again.

Listen for nearby traffic on either side. The engine pitch changes as cars pass and the tires get louder on wet pavement. In the sound mixer, **Engine** controls passing engines and tunnel echoes, **Tires & road** controls spray and tire hiss, and **Impacts & scrapes** controls the sound of street furniture hitting the ground.

Hold **B**, press the left stick, or hold **Horn** beside the trip meter or on the phone wheel. Drivers can sound a short warning when your paths are about to cross. Horns share the Engine volume control. A driver who gets a light bump can wait for a gap and steer back into traffic.

Each wheel can climb the raised sidewalks. Watch for streetlights, railings and the solid buildings beyond them. A light bump can shake a lamp. A harder hit can bend the post, cut its power and tear the arm loose. You can feel the parts under your tires after they land. Hikari’s trees can flex, pull up by the roots or split and leave a stump.

A hard impact can send cars sliding into traffic or roll them onto their side or roof. With **Vehicle damage** on, traffic cars keep dents and paint scrapes from their two strongest impacts. Switching damage off clears those marks and keeps the collision physics active.

With Crash simulator off, **R** resets the car, trip, traffic and street furniture. With it on, **R** repairs your car at a nearby clear spot and keeps the trip and city running.

From the pause menu, choose **District and conditions** to start a new trip. Press **Esc** to close the overview or pause. **Back to garage** keeps the city selected. Use **City setup** to change its district, conditions or graphics.

**Performance** and **Max Max Max** are the same map detail presets used for racing. **Max Max Max** adds finer storefronts, building trim, bridge lights and overhead wires. On the original Gotham map, Max also includes moving trains, illuminated signs and reflections on the river. **Max Max Max +** adds reflections of passing cars on wet roads. In Hikari it also adds local sun shadows, moving waves, reflective office windows and light from nearby shops and traffic. It starts the trip at maximum graphics and rival detail. You can turn either down while driving without changing your racing settings. **Rival car detail** sets how far away you can see traffic.

**Drift mode.** Choose **Maps → Kirisame Hills**, select a graphics preset and press **Drift** to start on the 168 m donut pad at Kirisame Hills. The fictional 3.333 km loop has 19 bends and four climbs and descents. Follow the yellow arrows through either gate and use the striped inside boxes to aim for each apex. You can turn around freely. Returning to the garage keeps Kirisame Hills selected until you choose another map.

- For a donut, start from rest in first gear. Hold **W** and either **A** or **D**. The rear tires spin up to the limiter as the car turns sideways. Keep holding both keys to circle the pad. On a gamepad, squeeze **RT** fully and turn the left stick hard. On a phone wheel, hold **Gas** and turn hard.
- At speed, tap and release **Space** while turning, then stay on the gas. Use **B** or **X** on a gamepad or **Drift** on a phone wheel.
- For a linked pair, approach the first gate at about 90 km/h. Initiate a right slide before the first bend, then steer left under power as the road changes direction. A short correction reduces the angle. Lift off or center the steering to exit.
- The angle bar shows the direction of the turn. Switch sides while the rear tires are still sliding to keep one chain. The counter stays yellow through the transition, but only metres spent drifting on pavement or kerbs count. The chain ends after 0.6 seconds of steady grip or immediately if you stop, leave the road or hit a barrier.
- Each full sliding circle on the pad counts as a donut. Brief steering corrections keep your progress. If you switch directions, the next circle starts where you changed direction.
- Pause to watch your run. Practice keeps the current and previous 15-minute replay segments in memory. With Crash simulator off, **R** repairs the car, clears the counters and returns you to the pad. Practice does not change lap records.

**Manual countersteering.** In the garage or pause menu, open **Driving settings → Assists** and switch **Countersteer assist** off. On your first two visits to Drift, a short recommendation links to this switch while it’s on. Dismiss the recommendation to hide it on later visits. Turning off the assist disables automatic steering corrections and the target drift angle in all modes. ABS and traction control have separate switches. The assist starts on and the browser saves your choice.

With the assist off, the front wheels follow your steering through a slide. If you start a right drift with **D** and the rear swings left, release **D** and tap **A** to catch it. Ease the steering back toward center as the rotation slows. Holding the original turn can spin the car. On a controller, use small stick movements for fine adjustments and push to the edge for full steering lock.

**Suggested driving line.** Turn it on in **Driving settings → Assists** in the garage or pause menu. Follow green arrows to build speed, ease off through yellow and orange, and brake at red bars. The line adapts to your car, speed and road conditions in time trials and races. It starts off and this browser remembers your choice. Leave room for other cars. See [how guidance works and where it can be wrong](DRIVING-LINE.md).

**Race intro.** After loading, solo drives and AI races open with a view of the whole course. Lights trace the route over 3.5 seconds, then the camera dives into your chosen view over 3.25 seconds. The three-second countdown brings you to **GO** about 9.75 seconds after loading. Select **Skip intro** or press **Enter** to go straight to the countdown. The game skips the flyover automatically if you prefer reduced motion. The **Impacts** slider controls the sound of the lights switching on.

**Race finish.** In AI races and multiplayer, your time locks in as you cross the line on the last lap. The camera rises overhead as your car coasts to a stop over eight seconds. You can leave or race again as soon as the results allow. With reduced motion enabled, the camera stays in a high chase view.

After an AI race, choose **Race again** to adjust the difficulty, lap count (1–99), vehicle contact and Crash simulator. **Start race** saves those choices and starts another race with the same car, track and weather. **Cancel** or **Esc** returns to the results without saving changes.

**Flying start.** Select **Drive** or press **W**. The car drives itself at about 72 km/h through **3–2–1**. Take control at **GO**, 155 m before the line in Monaco and 310–360 m before it elsewhere. At Tsukuba, prepare for the long right turn. The clock, ghost and replay start when you cross the line. You carry your speed into lap one, and the display shows your crossing speed for three seconds.

**Sound mixer.** Select the arrow beside the speaker in the garage or on the track to adjust the mix while you listen. The speaker itself mutes or restores sound without changing your levels. You can also find the mixer in **Driving settings → Audio**. Master controls everything. The other sliders adjust lobby music, engine, rain and wind, tires and road noise (including screech), and impacts and scrapes. This browser remembers your levels. **Reset levels** restores the defaults.

The garage and multiplayer lobby play an original 144 BPM dance track. If your browser blocks autoplay, click, tap or press a key to start the music. When you drive, the music fades out and the selected car revs. In rain, listen for spray building with speed and drops hitting the roof in cockpit view.

**Use your phone as a steering wheel.** Open [Velocity](https://hope028.github.io/driving-game/?v=ipad1) on your iPad or computer. The same link opens the steering wheel on your phone.

1. Scan the game’s QR code with your phone. If you already opened [Velocity Wheel](https://hope028.github.io/driving-game/steering.html) from your home screen, tap **Scan QR code** there, even if you started rotation. You can also enter the six digits below the QR code. Choose **Continue with manual controls** to play without a phone. You can connect later from the garage or pause menu.
2. Tap **Start with rotation** and allow motion. Hold the phone sideways with both hands level. Face the screen toward you, perpendicular to the floor. The wheel centers automatically within 30° of upright. Once centered, follow the arrows **right → left → right → left**, 45° each way from center. Move straight through center without stopping. Tap **Brake**, **Drift** and **Gas** as each lights up. Try steering and tap **Save settings** in the phone’s center display.
3. Choose a mode, car and track. On the Car and Summary screens, drag to rotate the car on both screens, pinch to zoom and double-tap to reset. Change paint on the Car screen. Use the steps on the left of Summary to revisit your choices. Check the track and weather along the bottom before tapping **Drive**.
4. Rotate the phone to steer. **Brake** stays on the left and **Gas** on the right, even with backup arrows. Both pedals and **Drift** respond immediately. Tap **Rear** to look back and **Forward** to return. The gearbox shifts automatically. Tap **Pause**, **Camera**, **Recenter**, **Resume**, **Restart** or **Back to garage** once. Slide off a wheel button to cancel. In multiplayer, tap **Menu** for live settings or **Back to lobby**.

Keep the pairing screen open until it says **Controller connected**. If no game answers, scan the current code. If the phone can’t reach the game, check internet access on both devices, reload both pages and scan again. Choose **Reconnect to saved game** to return to a previous pairing after a failed attempt.

While the phone drives, keyboard and controller inputs stay out of the way. Press **F8** or choose **Use desktop controls** from pause. Tap **Start with rotation** on the phone to take control again.

The phone remembers wheel settings locally and checks neutral on each new session. Open **Wheel settings** in the garage. Use **−** and **+** on the phone to tune steering. The wheel on the game screen shows the response. Tap **Show car** to see the front tires turn too. Tap **Save settings** on the phone to keep your changes. **Full turn** defaults to 60° and **Ignore up to** defaults to 5°. Lower the first for faster steering or lower the second to detect smaller movements near center. You can also change feedback or tap **Recalibrate** to repeat the tutorial. Repeated steering patterns can trigger a suggestion back in the garage. Choose **Apply** or **Keep**. **Undo** restores the previous settings. No raw motion history is saved.

During a local drive, tap **Pause → Driving settings** on the phone. Choose a preset or open **Display**, **Assists**, **Controls** or **Audio**. Changes apply immediately. Under **Controls**, adjust full turn, the dead zone and feedback, then tap **Resume**. Keyboard bindings stay on the computer and map detail stays in the garage.

The middle screen shows gear, speed, lap time, position, tire temperatures and damage. It also has Spootify, Maps and Car. Songs play on the iPad or computer.

You feel the car through the phone. On smooth asphalt a light beat gets quicker and firmer as you speed up, and skips for a moment as the gear changes. Kerbs beat harder, gravel crunches, grass thuds, hard braking pulses and crashes jolt. Android phones vibrate. iPhones don’t let web pages vibrate, so a browser there only gives light ticks, and only while a thumb moves on a pedal. For real vibration, use the iPhone app below. Turn all of it off with **Feedback when available**.

#### Full vibration on an iPhone

`phone-app/` is a small app that shows the same wheel page full screen and vibrates when the page asks. It runs inside the free [Expo Go](https://apps.apple.com/app/expo-go/id982107779) app, so it doesn’t need Xcode. It is separate from the game, which still has nothing to install or build.

1. Install Expo Go on the iPhone and sign in with a free Expo account.
2. On the computer, sign in to the same account and start the app’s server:

   ```sh
   cd phone-app
   npm install
   npx expo login
   EXPO_PUBLIC_WHEEL_URL=https://example.com/steering.html npm start
   ```

   `EXPO_PUBLIC_WHEEL_URL` is the wheel page to open. It has to be HTTPS and come from the same copy of the game as the computer runs. Without it, the app opens the live site.
3. With the phone on the same Wi-Fi, open **Velocity Wheel** in Expo Go, or scan the QR code in the terminal with the Camera app. If the Wi-Fi keeps devices apart, run `npm start -- --tunnel` instead. That opens a public link to the app’s server until you stop it.
4. Try the vibrations, then tap **Open steering wheel**. Type the six digits shown on your computer into the phone.

iOS plays no knocks in Low Power Mode. For vibration in silent mode, choose **Always Play** under Settings > Sounds & Haptics > Haptics.

Your phone reconnects by itself next time. If it drops out, the pedals release after a quarter of a second. Time trials, Drift and AI races pause after one second. Multiplayer races keep running. Choose **Forget phone** on the card to remove it. Rotation needs HTTPS and motion access. If the sensor is unavailable, choose **Retry rotation** or explicitly select backup arrows for that session. From the garage or pause screen, **Enable rotation** returns to motion steering without pairing again.

**Look behind.** Hold V, R3 or the desktop **Rear** button. Chase and High chase show the front of your car and the road behind it. Cockpit and Hood give you a clear view straight back. Release to return to your previous view, including any angle you chose with Z.

**Look around.** Hold Z and move the mouse or use the arrow keys. Release to ease back to your driving view. To keep looking around hands-free, choose **Driving settings → Display → Look around → Toggle**. Press Z once to look around and again to return. The game remembers this choice.

In either chase view, you can orbit the car. In Cockpit and Hood you can turn left and right and look up and down from the same spot. Use WASD to drive while the arrows control the camera. Changing cameras, pausing or restarting also ends Look around.

**Sun glints.** On a clear lap, hold Z in Chase and orbit the car. A bright point with a soft halo sweeps across the paint or glass when it reflects the sun toward the camera. You can catch the same glints in replays. They fade at the entrances to Monaco’s tunnel and disappear in rain.

**Motion blur.** Choose **Driving settings → Display → Motion blur** on the computer or paired phone. Natural is the default. Choose Strong for longer streaks along the edge of the track or Off for a sharp view. In Chase, hold Z and turn to the side to see the spokes blur as the wheels spin. The effect fades out at low speeds and resets on camera cuts. In Gotham the exposure is longer at city speeds and shortens on the expressway. Performance graphics keep a lighter effect in Gotham and turn it off on other maps. Reduced motion turns it off everywhere.

**Light and surface detail.** Orbit the car in Monaco to see the clear coat reflect the buildings along the harbour. Watch the wave crests bend reflections around the hulls. In rain, water collects in the low spots in the asphalt. At Red Mesa, look for darker drainage channels in the cliffs and the way the ridges fade into the haze toward the sun.

**In-car apps.** Velocity Play has three apps. **Spootify** plays eight bundled songs, **Maps** shows the course around you, and **Car** has a rev counter, tire temperature and damage gauges, and your car from above in its own paint. Blue tires are cold, green have the best grip, and orange and red are too hot. Press T or use the toolbar button to open them in any view. In cockpit view, you can also click or tap the screen on the dash. The Formula 1 car has no dash screen, so use T there. You keep driving while it is open, and Esc closes it.

Songs sound full and clear in the cockpit, and muffled from outside the car. They stop while the game is paused or muted. Set their level with **Car stereo** in the sound mixer. A song downloads only when you play it. In a race, only you hear your music.

To switch the apps off, open **Driving settings → Display** and turn off **In-car apps and music**. The Raptor, WRX STI and Lamborghinis return to their original displays, and the screens added to the other cars disappear.

**Steering sensitivity.** **Driving settings → Controls** has a slider and a live steering bar for each way to steer. The settings belong to the computer, so every player in a race keeps their own.

- **Phone wheel** sets full steering from 30° to 130° in 5° steps. Lower is sharper. A connected wheel uses its calibrated range. Adjust its dead zone from 1° to 5° on the phone under **Wheel settings** or **Pause → Driving settings → Controls**.
- **Controller and wheel** scales a gamepad stick or a steering wheel from 50% to 200%.
- **Keyboard** sets how quickly steering builds on A/D or the left/right arrow keys. At 25%, it builds at one quarter of the usual rate. A long hold can still reach full steering for the current speed.

**Key bindings.** Open **Driving settings → Controls** in the garage or pause menu to change **Look behind**, **Look around**, **Open in-car apps**, **Shift up** and **Shift down**. Choosing an assigned key swaps the two actions. If you already use V or Z, the game keeps your binding and picks a free key for the new action. The game saves your choices in this browser. Press H to see your current bindings. The examples below use the defaults.

**Downshifting.** Tap J or LB once per gear. Each tap selects the next lower gear immediately, even during another shift, and puts you in manual mode. Press K or RB to shift up, or M to return to automatic.

**Rev limiter.** Hold W in manual second to hear the engine cut and fire again near the selected car’s redline (7,100 RPM in the GT-R). The tach drops and rebounds with each pulse. A forced downshift above the new gear’s speed range also hits the limiter with your foot off the gas. Drive power stays cut until you slow down or shift up. Wheelspin can bring the engine to the limiter earlier on loose ground.

**Engine braking.** In third at 100 km/h, lift off W or RT and tap J or LB. You’ll feel a brief tug as second engages, then stronger deceleration as the wheels turn the engine. Watch the rear grip bar rise while the brake pressure bar stays empty. The effect fades as revs fall. Squeeze the throttle to ease it or add the foot brake for a harder stop. Turning, engine braking and the foot brake all draw on the same tire grip.

**Lamborghini cockpits.** Press C from chase view to see the Countach LPI 800-4 or Aventador SVJ instruments. The center screen tracks your position on the current course. The Countach shows electric assist and the SVJ shows active aero. Both dashboards use the simulated brake and throttle inputs for the side gauges. The Corsa layouts are visual approximations and the console switches are decorative.

**Exhaust flames.** In chase view, accelerate into third, lift off the throttle and tap J. A high-RPM downshift lights the exhausts and produces a sharp pop followed by a quieter crack. Milder downshifts produce a single smaller burst. Low revs stay quiet. You can hear the muffled pops in the cockpit.

**Track surfaces.** Clip a red-and-white curb with one tire to hear a thump on that side. The front and rear tires strike each painted block separately, so the rumble quickens with speed. In the sand traps, individual crunches blend into a rolling rasp as you pick up speed. Slipping tires throw more grit against the wheel arches. Rain softens the spray. Grass makes a softer rustle. Each tire contributes to the mix, and the cockpit muffles the higher frequencies.

**Raised kerbs.** Each wheel follows the bevel and 68 mm crest of the red and white strips. Catch one with a front wheel and that corner rises first. The suspension compresses and rebounds as the rear tire crosses. The chassis stays tilted if you stop with one side up. Kerb height and suspension tuning are estimates shared across all five paved circuits.

**Off-track grip.** Grass makes the car run wide. A sudden throttle input can spin the tires even with traction control. Feed in power gradually to rejoin. In sand the wheels spin more easily, the tail can swing out and steering takes longer to change your path. Dropping just one side into the trap pulls the car toward that side. Ease off the gas, unwind the steering as the tires catch and feed power back in as you rejoin. Both surfaces allow continued acceleration.

**Tire tracks.** On Red Mesa, Kelo Forest and Bahrain’s sandy runoff, hold **V** to look back at the tracks you left. Each tire marks the sand or snow separately, even at a crawl. Look for your line on the next lap. The oldest tracks gradually get replaced as you drive, and restarting clears them. The grooves appear at every graphics setting and have no effect on grip.

**Red Mesa jumps.** The time trial starts downhill. Accelerate through the dip toward the yellow **JUMP** boards for airtime before the timing gate. Brake early to take a crest slowly and keep your tires on the ground. Once airborne, the car carries its momentum until the wheels touch down.

**Red Mesa gravel.** In **Driving settings → Display → Graphics**, Standard adds nearby 3D stones. Performance keeps the shaded texture. **Max Max Max** lets your wheels push stones aside. See [stage setup and checks](STAGES.md).

**Tire spray.** Hit the gas in first gear on sand and spinning tires throw grit even when the car is barely moving. Traction control limits wheelspin. Faster entries throw up a wider, taller cloud that hangs over the trap after you leave. In a dry slide on pavement, smoke from the slipping tires rises and drifts across the circuit. Check the mirrors in cockpit view. Rain replaces the dry clouds with a shorter trail of spray.

**Wheels and pedals.** The browser must expose the device through the Gamepad API. Connect it, press a device button and open Controls. Select one device, expand Bindings & calibration, and follow the prompts to move and release each control. Independent pedals, shared axes, reversed inputs and steering dead zones are supported. Mappings persist per device. Force feedback, native drivers and combining multiple USB devices are outside this build. Physical hardware compatibility remains untested.

**Braking.** Tap S to trim speed or hold it for a firm stop. The red bar above the rev counter shows pressure building and releasing. A controller trigger or pedal can hold intermediate pressure. Try braking on the straight, then easing off as you steer into Turn 1. Holding too much brake makes the front tires push wide. As weight shifts forward the rear can also step out.

**Grip used.** The F and R bars under the map show how much grip the front and rear tires are using. Amber means the axle is close to its limit. Red signals a slide. The ABS light can come on for either axle independently. With ABS off, the game reports which end locks.

**Cornering.** On your first lap, start braking near the 100 m board and ease into the tightening first turn. To try a drift, enter Turn 1 at about 80–85 km/h, hold D and pull Space as you turn in. Release Space as the car starts to follow the bend. Hold D and feed in power to sustain the slide. Ease off the gas to tighten the line or tap A to catch too much rotation. Sustained tire slip dissipates kinetic energy and heats the tires. ABS applies to the service brake. It cannot release the handbrake. Switch ABS and traction control independently in Driving settings. Amber assist labels show intervention. F and R report front and rear tire temperatures in °C. DMG shows accumulated impact damage.

**Vehicle damage.** In **Driving settings → Assists**, turn **Vehicle damage** off to repair dents and paint wear and restore power and grip. Walls, car contact rules, impact sounds and camera movement still work. The setting applies to solo driving and the entire AI field. Multiplayer and AI races with Crash simulator enabled require vehicle damage. Switching the simulator off in multiplayer keeps basic damage on, including barrier hits in no-contact rooms. Race rules leave your saved solo preference intact.

**Solo personal laps.** Complete a full circuit and cross the line going forward. Grass, sand, wall contact and spins all count. Driving 3 m back along the course disqualifies the current lap, whether you use reverse or turn around. A brief rollback is fine. The next lap starts at the line. With Crash simulator off, R restarts the run and clears damage and skid marks while keeping saved times.

**Lap times.** Open the trophy in the garage or **Lap times** in the pause menu. See your 10 fastest laps for the selected car and circuit, with the gap to first place, weather and date. Choose **All**, **Clear** or **Rain**. The garage starts with all weather and the pause menu starts with the current conditions. The finish notification and the ghost use your ranking for the current conditions. Only the fastest lap in each condition keeps its 10 Hz ghost. The ghost stays translucent even when you drive the same line.

Local times stay in this browser profile on this device. The local server and the public site have separate records. Clearing site data removes them. Previous personal bests carry over with a dash in the date column because the old game did not record dates. If storage is full or blocked, new results stay in memory until you leave the game.

### Driver profiles and world leaderboards

Choose **Sign in** in the garage to open **Create account**. If you already have a Velocity account, select the **Sign in** tab. Signed-in drivers save solo stats and automatically submit new laps. Choose **Guest** to set a local multiplayer name and picture. To try the service locally with disposable accounts, use `npm run online` on Node 24 and open [the test game](http://127.0.0.1:8087/). Other static copies and the LAN relay offer guest play.

Choose **Lap times → World leaderboard** to compare the same car, track, weather and settings, including traction control. Personal laps remain flexible. World laps require tarmac on paved circuits or the actual dirt or snow road on stages, no contact with kerbs, walls, vehicles or solid obstacles, and unchanged settings. Times are client-reported. See [account setup, privacy and integrity limits](ONLINE.md).

### Watch a solo replay

Once the lap clock starts, open **Pause → Watch replay**. After you finish a lap, the viewer starts on the last lap. Use the lap selector to switch to your lap in progress. Both include recorded speed, gear, gas and brake levels. You can review an invalid lap until the next crossing. Restarting or returning to the garage clears these recordings.

**Lap times** in the garage or pause menu also lets you replay the clear or rainy personal best for the selected car and circuit when a complete ghost is available. These older recordings only contain position and heading, so the viewer estimates speed from the path and hides the gear and pedal readings.

- **Trackside** usually holds each view for 5–7 seconds. It pans from the roadside, follows the car through tight bends and occasionally switches to a drone view for about 8 seconds. Use the camera list or C to switch to Chase, High chase or Hood without losing your place.
- **Space** plays or pauses. Drag the timeline to pause at a corner, use −5s / +5s or ← / → to skip five seconds, or choose 0.25×, 0.5×, 1× or 2× speed.
- **Esc** returns to the menu you opened. Your live run stays paused until you resume.

Replays interpolate the game's 10 Hz samples and use the current car appearance. They are silent and omit tire effects, backfires and damage changes. The recording limit is 15 minutes per lap. Multiplayer races have no replay.

## Game analytics

Analytics is on by default in the [public game](https://hope028.github.io/driving-game/). Open **Driving settings → Game analytics** from the garage or pause menu to turn both providers off or back on. Velocity honors existing choices. With browser storage blocked, the choice lasts for this page. The phone controller, local games, LAN, previews and account hosts skip analytics.

Google Analytics uses session cookies to count visits and time on the page. When the site has a public project token, PostHog uses a random browser ID to count players and measure repeat play. It supports garage click heatmaps, feature experiments, an optional game rating, page performance and error categories. Session recording is off. Each active service receives browser details and your IP address. Turning analytics off cannot retract data already sent.

See [Analytics configuration and data flows](ANALYTICS.md) for the exact SDK, project settings, privacy controls and test plan.

## Simulation and limits

See [vehicle specifications, audio references and calibration](VEHICLES.md) for individual gearboxes, driven axles, hybrid motors, rear steering, instrument limits and sound synthesis.

The vehicle integrates at 120 Hz. At 100 km/h it covers 27.78 m per second. With Simulation selected, the fixed field of view makes trackside markers grow consistently on approach. The camera looks into bends based on the path the tires trace and blends toward the direction of travel in slides. Each tire contributes to its axle’s grip according to the surface under it and the load it carries. Loose surfaces add speed-dependent rolling resistance. Reducing steering lock frees up grip for acceleration. For the road cars, a dynamic bicycle model combines lateral and longitudinal contact forces at each axle, load transfer, model-specific axle torque distribution, tire slip, temperature and wet-road grip. Braking and turning share a friction ellipse at each axle. The GT-R’s estimated brake bias sends 70% of requested force to the front. ABS limits each axle separately. Wheel speed, slip and temperature are simulated per axle. A steering assist compares body rotation with the change in travel direction to anticipate slides by up to 180 ms. This prediction fades at low speed, on slippery surfaces and under braking. A separate assist eases handbrake pressure as the tail swings out. The rear tires can then roll partially and pull the car into the turn while they slide. The brake still locks the rear wheels on straight pulls. The engine uses a fitted torque curve. The GT-R’s six forward ratios are 4.056, 2.301, 1.595, 1.248, 1.001 and 0.796. Reverse is 3.383 and the rear final drive is 3.700. The simulation blends clutch engagement, rev matching and a torque cut during shifts.

**Powered slides.** All modes use the same handling. A full-throttle launch from near rest with strong steering lets excess torque spin the rear tires up to the first-gear limiter. Straight starts and small corrections retain normal traction control. During a powered slide, the steering assist damps changes in sideslip while allowing a sustained angle. Hot rear tires need more room for corrections. Traction control allows some driven wheelspin, and the AWD transfer clutch limits how hard the front tires pull. First gear reserves extra cornering grip for donuts. The forces still come from the tire model. Braking, load transfer, engine torque, surface and temperature all affect the result.

The GT-R uses 600 hp and 652 Nm. The 315 km/h limit, temperature curves, aero loads, collision response and assist tuning are estimates. Eifelring, Red Mesa, Kelo Forest and Kirisame Hills use the road grade and vertical curvature in the driving model. Damage reduces power and grip. The player’s car shows localized dents, creases and paint scrapes. The direction and strength of a blow determine which surfaces move and by how much. This is a visual approximation. Ghosts and rivals keep their original shared or simplified bodywork. Replays show the current condition of your car throughout the recording. Web Audio generates each engine’s exhaust rhythm and intake roar, along with gear changes, tire noise and impacts. Only turbocharged cars vent pressure on throttle lift. Hits pan toward the struck side, with a sharper sound at the nose and a deeper thud at the rear. Hard impacts briefly lower the engine mix. Cars, concrete, guardrails and padded barriers sound different, and sliding along them adds a scrape. Tire scrub builds under cornering load before the higher squeal of a slide. The cockpit dampens high frequencies and brings out cabin resonance. This is a game simulation, with no claim of telemetry or manufacturer validation.

On detailed tracks, Performance graphics also switches to simpler trees and crowds closer to the camera. Automatic performance brings these transitions closer as frame times rise and restores them as the device recovers. The driving surface and vehicle physics stay the same at every level.

**Automatic performance** targets 60 FPS and allows faster displays to run above 60. It starts with up to 1920 × 1080 scene pixels (1600 × 900 for Performance graphics). With sustained headroom and GPU timing support, high-density displays can reach 2560 × 1440. The visible canvas and HUD keep their size as the internal image changes. The browser saves the switch separately from the graphics preset.

In Gotham, Automatic performance leaves extra time for loading city blocks and updating reflections. Motion blur continues as the scene resolution changes. In Recovery, shorter streaks keep lane markings readable. On other maps, Automatic can switch blur off under load.

Under sustained load, the game first spaces out mirror and reflection updates. It can then lower the scene resolution, ambient occlusion samples and reflection detail. A single long interruption still counts in the frame statistics. Recovery takes at least eight healthy seconds per step. Turning the switch off restores fixed graphics, including Max supersampling up to 3840 × 2160 when both Max settings are selected.

**Show frame rate** displays FPS and internal scene dimensions. **Performance diagnostics** adds the recent 95th-percentile frame times, worst interval, average frame work and GPU time in milliseconds, draw calls, triangles and outgoing multiplayer motion rate. A dash means no GPU sample was available. If the browser loses its graphics context, the game reopens in the garage on recovery. An unfinished race cannot resume.

The renderer shares matching scenery vertices and skips sections outside each camera's view, including in the rear and wet-road reflections. Smoke and skid buffers have fixed limits. Physics runs at 120 Hz with a 250 ms catch-up cap after a stall. The renderer interpolates the car, camera and ghost between ticks, adding up to 8.33 ms of visual delay without changing lap timing.

**Rival car detail** applies to AI Race and Multiplayer. Pick it in **Driving settings → Display** before joining a lobby, or change it in the race menu. Multiplayer keeps running while you adjust settings. Your browser saves it separately from Graphics and Camera feel. Every tier favors cars in view, including when you look behind.

| Tier | What you see |
| --- | --- |
| Performance | Nearby cars keep their detail. Distant cars switch sooner to simpler bodywork and fixed wheels. |
| Balanced | Cars keep their detailed bodywork and moving wheels farther down the road. |
| Quality (default) | Visible rivals keep their most detailed race models at any distance. Only cars far across the circuit and out of sight can be skipped. This costs more GPU time in a pack. |

Distance, fog and the selected drawing resolution still affect how cars appear. These settings leave the car’s actual size, handling, race order and network data unchanged. See the [camera and rival checks](PLAYTEST.md#camera-feel-and-rival-detail) for measurements.

## Add denser scenery

* For fixed structures, group surfaces by material in a [`Batch`](scenery.js). Emit nearby faces together so the [camera checks](scenery-culling.js) can skip whole sections. Finish any work that reads the source vertices before `finish()` releases those arrays.
* Static circuit and city tiles also release large CPU arrays on their first WebGL upload. Build bounds and other CPU lookups before drawing. Use `DynamicDrawUsage` for attributes you still edit. The `packed` column in `--check` counts buffer and palette bytes, and `released` counts the CPU buffer bytes freed in the sampled views.
* If a shader installed after packing needs colour or UV data, set `batch.shaderInputs=true` first. For freely animated vertices such as [flags](monaco-scenery.js), set `batch.mat.userData.vertexMotion=true` to preserve the original corners and skip block culling. Include the full motion in the mesh bounds.
* For repeated moving objects, reuse an instanced mesh as [the gravel bed](stage-gravel.js) does. [Update only the rows that changed](buffer-updates.js). Use `replacePrefix` only when rebuilding every row in the next draw.
* Run the [WebGL checks](#webgl-performance) before and after adding detail. Compare storage, submitted triangles, draw calls and frame times at the same drawing size. A wet cockpit drive includes the cost of the mirrors and road reflections.

## Add another car

1. Add a uniquely identified entry to `CARS` in [cars.js](cars.js). Copy the full spec and adjust power, torque plateau, RPM range, gear ratios, top speed, mass, dimensions, tire and driveline parameters. Set `engineBrakeNm` for closed-throttle crankshaft drag at redline and `syncInertia` for the effective inertia left after rev matching in kg·m². Set `brakeMu` for peak braking grip, `brakeForceG` for full pedal demand in g and `brakeBias` for the fraction sent to the front axle. A selector appears automatically with two or more entries.
2. Set the entry’s `model` URL to a rights-cleared GLB and allowlist the asset in `.gitignore`. Use `rig: 'fleet'` for a pre-rigged file. For an unmodified source like the [Silvia](supplied-s13.js), prepare its rig in `loadModel` and include the module in the LAN server allowlist. Use metres, a centered origin on the ground, local +Z forward and +Y up. Use the material name `Paint` on the panels that accept color. Name body meshes with a `Body_` prefix for suspension movement. Impact deformation requires a separate list of exterior parts.
3. At each axle end, use `HubFL`, `HubFR`, `HubRL` and `HubRR` for steering pivots with matching `WheelFL` through `WheelRR` rotating locally about X. Calipers belong to the hubs. Add a cockpit and adjust camera and gauge anchors in `cameras.js` and `vehicle-view.js` for a different cabin. Set the `eye` position on the spec and tune an engine voice in `audio.js`. Set `exhausts` to an array of outlet centers in chassis coordinates, one `[x, y, z]` per rear-facing pipe. Omit it to disable afterfire on that car.

### Bodywork for new vehicles

Add each new car ID to `exterior` in [body-damage.js](body-damage.js) with the audited suffixes of its `Body_` meshes. Unknown rigs retain mechanical damage, with no vertex edits. Include bumpers, attached lamps, painted panels and exhaust surrounds. Split out any cabin lining, wheels, hubs, steering, glass, mirrors or unrelated parts that share a material. Use direct children of the model with identity transforms, separate geometry and tightly packed float XYZ positions in metres. Keep the paint material named `Paint` for scuffs. Use a subdivided bumper or plate where the mesh would otherwise span a crease in one triangle.

Check both ends and doors against the actual overhangs and bumper height. Set the car’s entry in `cabin` to the measured half-width of its door lining in metres plus a small clearance. The default strike height is 40% of vehicle height. For trucks, check ride height, wheel arches and bed separately. Tune the strike height or travel limit for the rig if necessary. Verify exhaust alignment, cockpit clearance and full repairs in each camera. Run `node --test tests/damage-fleet.mjs` with Node 24 to check all rigs without a renderer. Then inspect the result on track. The [solo and multiplayer checks](tests/crash-mode.mjs) and the [AI race check](tests/ai-crash-mode.mjs) exercise the diagram, repairs and race rules with simulated impacts in Playwright. The [damage settings check](tests/damage-settings.mjs) takes a fresh Playwright page at the garage and works with a touch viewport in landscape.

## Rebuild and test

The browser rigs the supplied GT-R in memory using [supplied-car.js](supplied-car.js) and [supplied-wheels.js](supplied-wheels.js). For editing, the optional Blender script produces a separate variant with procedural wheel assemblies. Rebuilding overwrites the generated Blender file and GLB.

```sh
blender --background --factory-startup --python-exit-code 1 --python model/prepare.py
```

These optional GT-R exports stay out of Git. The Silvia uses its original GLB directly. To reproduce the four optimized Ferrari, Lamborghini and Porsche assets under `models/`, run `model/prepare-fleet.py` with Blender’s bundled Python and NumPy. The optional first argument sets the directory containing the exact original downloads, followed by one or more car IDs. The script writes only the corresponding game models. GitHub Pages serves the repository root from `main`.

Run `npm test` or `node --test tests/*.test.js`. The suite covers drivetrain, drifting and energy loss, assists, tires, barriers, projection, lap validity, ghost replay and simulated controllers. [tests/browser.mjs](tests/browser.mjs) exports a separate real-time Playwright lap check. Pass a fresh, already navigated page to `lapTest(page, {rain: false})` or `lapTest(page, {rain: true})`. The test driver issues digital keyboard events and captures the screen at several turns and the finish. The browser checks use an existing Playwright installation.

For the city, run `node --test tests/city-drive.mjs` to drive the mountain and coastal loops and both directions of the Gotham expressway with steering and pedal inputs. [tests/city-map.mjs](tests/city-map.mjs) exports `cityMapTest(page)` for a fresh garage after the steering-wheel prompt. It covers destinations, wet night driving and changing districts. Run [mapLaunchTest(page)](tests/track-menu.mjs) in a fresh garage to check the main button, shared conditions, city and drift starts, and switching back to a circuit.

[tests/city-audio.mjs](tests/city-audio.mjs) exports `cityAudioTest(page)`. It renders the stereo traffic mix offline, including cabin attenuation, building occlusion, wet tires, separate volume controls and fixture impacts.

[tests/crowd-audio.mjs](tests/crowd-audio.mjs) exports `crowdAudioTest(page)`. It renders the bundled recordings offline and checks direction, distance, passing and stopping, tunnel silence, muting and track cleanup.

[tests/loading.mjs](tests/loading.mjs) exports `startupRetryTest(page, url)` for a blank page. It interrupts a required game file and verifies that Reload game returns to the garage at the same URL.

[tests/max-maps.mjs](tests/max-maps.mjs) exports `maxMapsTest(page)` and `maxFallbackTest(page)` for fresh desktop Playwright pages. They check switching courses through the garage, entering and leaving Drift, graphics presets, asset requests, geometry, pedestrian clearance, texture memory, and recovery after a failed download.

[tests/map-detail.mjs](tests/map-detail.mjs) exports `mapDetailTest(page)` for a fresh garage. It checks that Performance skips the Max modules and textures, that Max loads the full scene and applies the graphics preset, and that switching back restores the lighter map. It also checks the driving resolution, saved settings, a rainy start followed by clear skies, crowd seating, pedestrian clearance and the motion of the boats and their passengers.

### WebGL performance

With Chrome installed and `playwright` available to Node, run [the WebGL checks](tests/webgl.mjs) from the repository root. They use a fresh browser profile and block external requests. Solo runs read files directly. Multiplayer runs use the local lobby server on a temporary loopback port. Run one at a time.

```sh
node tests/webgl.mjs --check
node tests/webgl.mjs --track monaco --minutes 3 --rain --cockpit --opponents 1,4 --gpu
node tests/webgl.mjs --track monaco --minutes 3 --rain --cockpit --opponents 1,4 --gpu --night
node tests/webgl.mjs --track monaco --minutes 3 --rain --cockpit --opponents 1,4 --gpu --auto
node tests/webgl.mjs --track monaco --minutes 30 --rain --cockpit --opponents 1,4 --gpu --auto
node tests/webgl.mjs --track monza --minutes 15 --rain --cockpit --opponents 1,4 --gpu --auto
node tests/webgl.mjs --track mesa --minutes 15 --line
node tests/webgl.mjs --track monza --minutes 15 --cockpit --rain --car 2
node tests/webgl.mjs --track bahrain --minutes 15 --ai
node tests/webgl.mjs --track monaco --minutes 15 --car 8 --map-detail performance
node tests/webgl.mjs --track monaco --minutes 15 --car 8
node tests/webgl.mjs --track monaco --minutes 15 --car 8 --rain --cockpit --ai --gpu
node tests/webgl.mjs --track monaco --minutes 15 --car 8 --rain --cockpit --opponents 0,2 --gpu
node tests/webgl.mjs --track tsukuba --minutes 6 --car 0 --opponents 6 --guest --contact
node tests/webgl.mjs --track monza --minutes 12 --car 1 --opponents 0,4 --transport mixed --rain --cockpit --gpu
node tests/webgl.mjs --track tsukuba --minutes 6 --opponents 6,2 --transport mixed --render-peers --gpu
node tests/webgl.mjs --track tsukuba --minutes 3 --car 0 --opponents 9 --render-peers --gpu
node tests/webgl.mjs --track monaco --minutes 8 --car 8 --opponents 0,2 --gaps=14,-18 --transport mixed --rain --cockpit --dpr 2 --gpu
node tests/webgl.mjs --track tsukuba --minutes 6 --opponents 6,2 --guest --contact --viewport 1280x720 --dpr 1.5
node tests/webgl.mjs --track tsukuba --minutes 6 --opponents 6,2 --guest --contact --viewport 1280x720 --dpr 1.5 --map-detail performance
node tests/webgl.mjs --track drift --minutes 33
node tests/webgl.mjs --track city --minutes 15 --rain --night --cockpit --city-plus --traffic rush --gpu
node tests/webgl.mjs --track gotham --minutes 12 --car 9 --rain --cockpit --city-plus --gpu
node tests/webgl.mjs --track gotham --county --minutes 22 --city-plus --rain --traffic rush --gpu
node tests/webgl.mjs --track gotham --county --minutes 22 --city-plus --gotham-4k --rain --traffic rush --gpu
```

Use `--gotham-4k` with `--track gotham --county --city-plus` and leave Automatic off. The test enables the 4K switch through Display settings and checks the scene size and sample count in every window. At a 1920 × 1080 viewport, the scene should stay at 3840 × 2160 with the game's single-sample edge filter.

On the county route, `geometries` includes all uploaded scenery. A dense avenue needs more of it than an open bridge. Each sample also reports `residentBlocks`, the number of uploaded geometries belonging to the blocks currently in the scene. The growth check subtracts those from the total so it can catch buffers left behind after a block unloads.

`--check` compares [the original scenery and the optimized render](tests/scenery.mjs) pixel for pixel on both detail settings for every course. It checks that the harbour moves with a stationary camera and that [motion blur](tests/motion-blur.mjs) starts on Natural, keeps the car sharp and respects reduced motion at Tsukuba and in Gotham. In Gotham, the [window tests](tests/gotham-windows.mjs) check that the same rooms stay lit on approach and that small windows hold their brightness as the camera pans.

The command also compares [sun reflections](tests/sun-glints.mjs) with a full-screen scan and exercises [both resolution settings](tests/settings.mjs) at a simulated 20 FPS. Two three-car races on the local lobby server check that shaders are ready when the cars separate. One covers STI lens refraction at Tsukuba on Performance. The other covers mirrors and puddles at wet Monza on Max.

City Driving has four solo routes. Hikari follows the outer streets west of Central. Gotham starts on Narrows Bridge at night and returns to the expressway by way of East Tunnel and Seventh Avenue. Add `--aparo` to `--track gotham` for a longer loop along the harbor on the Aparo Expressway. Use `--county` for the 25 km loop from Trigate Bridge via the Aparo Expressway, Brown Bridge and Somerset. Allow about 20 minutes for a full pass. Add `--city-plus` for Max Max Max + or omit it to test the garage setting. Set `--traffic` to `empty`, `quiet`, `normal` (default) or `rush`. The driver follows the signals and other cars with steering and pedals. Each window reports trip distance, time stopped and the number of traffic cars in the simulation. The test flags a continuous stop of a minute or more. Completed loops use the same 200 m section report as racing. Checks for shader, texture and geometry growth begin after the first loop. Start a second drive with only one option changed for comparison.

Use `--opponents` with one or two comma-separated indices from [cars.js](cars.js) for a [networked race](MULTIPLAYER.md#measuring-frame-rate). The measured driver hosts unless you add `--guest`. Use `--contact` for collisions. AI and Drift use separate modes.

By default one client renders and the peers only exchange motion. Add `--render-peers` to stress one GPU with two or three full games at the requested resolution. Seat 0 hosts and the guests drive independently. Each result includes its seat. Omit `--guest` and `--gaps` in this mode.

The default transport uses a local LAN server. Use `--transport direct` for WebRTC, `--transport relay` for encrypted fallback or `--transport mixed` for one of each with two opponents. Signaling and relay delivery stay on the test machine.

The [timed drives](tests/endurance.mjs) use a 1920 × 1080 viewport, maximum graphics and Quality rivals. Fixed Max draws at 2880 × 1620 by default. Pass `--auto` to enable Automatic performance or `--map-detail performance` to test the lighter scene at 1920 × 1080 with the same graphics and rival settings.

The mixed GT-R and Batmobile test uses the indices in [cars.js](cars.js), which differ from the garage order. At the default viewport, fixed Max requests 2880 × 1620 with four samples for the GT-R and 2560 × 1440 with two samples for the Batmobile. The test checks every driver against their own dimensions and sample count, subject to the GPU limits. Compare runs with the same driver and settings.

The three-minute Monaco runs start with the same wet grid. Compare the first run with `--night` to measure night driving with headlights, or with `--auto` to measure automatic rendering. The night test checks the lighting throughout the drive. Daytime headlights can still switch on in tunnels.

Check `sizes` for the actual scene dimensions, requested offscreen samples and frame counts. Compare `pixelsPerFrame` and `belowOutputPercent` early and late in the race. A steady FPS reading can hide a drop in resolution. The `reflections` counts group frames and stalls over 30 ms by the rear camera, wet road and cube map updates in the same draw. That shows which updates coincide with slow frames. It cannot measure the cost of an individual pass.

With `--gpu` and timer query support, `gpu.groups` groups sampled GPU times by scene size, quality level and reflection updates. For each group, divide the sum of `totalMs` by the sum of `samples` to get the mean GPU time per sampled frame. Results can arrive in a later window. Each label describes the original frame.

The test logs frame times, stalls and resource counts every 30 seconds. It compares early and late windows and fails on unexpected quality changes or a sustained slowdown. A per-lap report highlights 200-metre sections that repeatedly run below 59 FPS. Drift keeps spinning on the pad to exercise smoke, skid buffers and the 15-minute replay rollover. See [playtest results](PLAYTEST.md) for measurements and limitations.

Use `--viewport WIDTHxHEIGHT` for the browser size in CSS pixels and `--dpr` for device pixel ratio. The default viewport with `--dpr 2` runs fixed Max at 3840 × 2160 for cars without a lower cap. Use `--viewport 1280x720 --dpr 1.5` on both maps to hold the drawing buffer at 1920 × 1080 and the HUD at the same size. The test checks the drawing size throughout each run.

After four complete laps, `matchedSections` compares the same stretches of road on early and late laps. It reports the median change in FPS and frame processing time across those sections, plus how many lost over 5% of their FPS. This helps distinguish a slow corner from a slowdown that spreads across the lap.

The summary reports whole-drive p95 and p99 in milliseconds (0.1 ms bins up to one second), the longest interval, the percentage of frames over 30 and 50 ms, and 30-second windows below 59 FPS. Add `--min-fps 59` to fail if any window falls below that rate.

Multiplayer runs report `motionHz` for updates sent, received from each opponent and delivered to each peer. Compare `network.intervals` at the measured driver with `network.peers[].intervals` at the corresponding seat. Look at the 95th percentile, the longest gap and the count over 100 ms. A connection can average 20 updates a second and still deliver several close together after a pause. These intervals include browser scheduling. They measure the spacing of updates on one clock, so they cannot tell you how long a packet spent in transit.

`network.prediction` counts rendered views where at least one rival's playback passed its latest known position by over 100 or 300 ms. Beyond 300 ms the predictor starts slowing the rival down. This can make a car hesitate even while the scene keeps rendering at 60 FPS.

`network.shaderChecks` counts WebGL program log queries during each racing window. Three can defer these until the first draw even if it has already linked the shader. Compare a spike in `worstAt.workMs` with these checks when a new opponent or reflection appears.

The final `motionGaps` report totals those views and the gaps over 100 ms. Each seat shows both directions. The longest gap's `windowEnd` is the elapsed time in seconds at the end of that sample. Match it to the row with the same `s` to compare frame times, CPU work and host timer delays.

`network.rivalsPerView` shows the average number of full models, distant shells and pass-through silhouettes selected for the main camera. The separate `inView` count uses the game's conservative visibility bounds. A full model can be selected even when its parts fall outside the view. Rivals behind the driver can still appear in the mirrors.

After the drive, `pausedFps` measures browser callbacks for two seconds with rendering paused. The optional `--gpu` flag times every 31st frame with WebGL timer queries when available. The log shows `gpu: null` on unsupported devices. Leave it off for ordinary comparisons because queries can affect timings.

Run `node --test tests/analytics.test.js` for lightweight provider mocks. [tests/analytics.mjs](tests/analytics.mjs) exports `analyticsTest(page)` for a fresh blank Playwright page. It serves the game from disk, substitutes both providers, blocks lobby connections and checks the settings switch, invites and actual drives.

[tests/stereo.mjs](tests/stereo.mjs) exports `stereoTest(page)`, which renders the car stereo offline and compares it from the cockpit and from outside.

[tests/sound-mixer.mjs](tests/sound-mixer.mjs) exports `soundMixerTest(page)` for offline stereo rendering, `jetScoreTest(page)` for ignition and fade timing and `soundControlsTest(page)` for keyboard controls, saved levels and mute. Pass a fresh Playwright page at the game URL.

[tests/replay.mjs](tests/replay.mjs) exports `replayTest(page, {car: 0, rain: false})`. Pass a fresh page on the game URL with a car index from 0 to 8. It runs the lap driver at simulation speed without drawing every frame, checks all four driving views, seeks and switches recordings, verifies the paused run, then reloads to watch the saved best.

Run `node tests/ai-endurance.mjs` for one lap with every combination of car, track, difficulty and weather. Add a lap count for longer races and `--contact` to enable collisions. This measures simulation CPU time separately from graphics and checks finishes, impacts and difficulty order.

Run `aiDrivingTest(page)` from [tests/ai-driving.mjs](tests/ai-driving.mjs) on a fresh Playwright page at the game URL to check a moving pass, bumper contact, smooth motion at simulated 144 Hz, restart and saved settings.

See [playtest results and the speed calibration procedure](PLAYTEST.md).

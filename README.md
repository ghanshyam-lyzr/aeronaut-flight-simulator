# Aeronaut

A playable 3D browser flight simulator with a C++ WebAssembly physics/terrain engine, Three.js rendering and Vite. Choose from a fleet of aircraft, from a forgiving high-wing trainer, open-frame ultralight and powered sailplane to an open-cockpit biplane, aerobatic prop, bush plane, turboprop commuter, four-engine cargo turboprop, fighter, light and medium helicopters and passenger jets, and explore a 140 km procedural alpine world: the turquoise central lake valley with its working airfield, the Serein lake basin to the south, the Val Verdance meadow valley to the west and the high Orvane Plateau to the east, linked by passes and a gorge; beyond the ring of the Divide, the Vauclair glacial trough, the Calmeterre river plain, the Mer d'Aurin with its fjord and the volcanic Cendre Highlands, with snowy peaks, forests, villages and boats. See docs/world-scale.md.

## Run

```sh
npm install
npm run dev
```

The development server binds to `0.0.0.0:5173`. Production build: `npm run build`. The generated `dist/` is a static site and does not require a database or sign-in.

The optimized WebAssembly binary is checked in, so the normal Node/Vite workflow needs no C++ compiler. To rebuild native code use `npm run build:wasm` with Emscripten 3.1.64; `npm run build` checks that its source and binary match. Run `npm run test:wasm` for the full regression suite on the native engine and `npm run benchmark:wasm` for CPU comparisons. [Architecture, rebuilding and measurements](docs/webassembly.md).

For actual browser shader and framebuffer checks across graphics qualities, weather and camera modes, run the [WebGL rendering smoke probe](docs/render-smoke.md).

## Fly

The simulator opens airborne with flight assist holding heading and altitude. Select **Take control**, or use the flight keys to disengage assistance. The **Explore** menu also offers a runway start and a scrollable aircraft roster; its heading counts the aircraft available. Arrow keys and Home / End select aircraft while the roster has focus. Changing aircraft saves the current flight and starts the new one in the air; restarts and runway starts keep the chosen aircraft, and the choice is remembered in this browser.

The Arolla F7 and Silex A3 have no pitch or bank limits: hold the stick for continuous loops and rolls, and it stays inverted or vertical when you let go. Flight assist from any attitude first rolls and pitches the short way back to level, at no more than about 70°/s, then holds the heading and altitude it has there.

- **W / S** or **up / down arrows**: nose down / up.
- **A / D** or **left / right arrows**: bank.
- **Q / E**: rudder.
- **Shift / Ctrl**: increase / decrease throttle. The instrument slider also works.
- **Space**: flight assistance.
- **C**: chase, cockpit, and orbit camera. Drag and scroll in orbit view.
- **P**: pause. **R**: restart.
- **G**: retractable landing gear. **F**: cycle 0°, 15°, and 30° flaps where fitted. Fixed gear stays down; the Silex A3, Neris P2, Alba B2 and Sova U1 have no flaps.
- **M**: map. **H**: instruments.
- **− / +**: zoom the map out / in. **V**: map framing (route, aircraft, world). **N**: the navigation chart.

The navigation map covers the whole 140 km world: terrain from the same height function the scenery and collisions use, the five airports with their runways to scale, the named regions and landmarks, your flight trail and a quiet route line to the destination. The destination is the field chosen in Explore (or on the chart), or the mission's own field while a landing mission flies; the readout under the map gives its true bearing and distance in nautical miles, separate from the distance flown. *Route* framing keeps the aircraft and the destination in view, *Aircraft* follows the aircraft at the zoom you pick, and *World* shows everything; a chartreuse pointer marks a destination beyond the map's edge. The chart (N, or the expand button) pauses the flight under a larger map with bearing, distance and an estimated time to the field, a destination list, panning and zoom. Navigation only points the way: it never steers or moves the aircraft.

**Track / Groundspeed** on the map and chart show actual horizontal ground travel, including wind drift; the instruments keep nose heading and airspeed. The chart’s **Est. time to field** divides distance to the field reference point by present closing speed toward it. It assumes that progress continues, so it is not a landing-time prediction. Hovering, flying away, making mostly sideways progress or closing below about 4 kt shows **Not closing**; within 100 m it shows **Near field**, and after a crash the estimate is unavailable. Track is blank below about 2 kt; stationary wind can still register airspeed while groundspeed is zero. Opening the chart pauses the simulation; its values describe the frozen flight state. [Navigation details and measurements](docs/navigation-map.md).

On a phone, steer with the touch yoke and hold the + / − buttons to adjust power. In settings, mouse steering and inverted pitch are optional. Flight audio starts when the sound button is selected.

In any aircraft with retractable gear, with landing gear up, flying below 1,000 ft AGL at less than 20% throttle shows **GEAR** on the HUD and sounds a warning horn when flight sound is enabled. Lower the gear, raise throttle to at least 20%, or climb to at least 1,000 ft AGL to clear it. The horn follows the sound toggle and is silent while paused or after a crash.

In every fixed-wing aircraft the airspeed tape marks the usable speed range. A solid coral bar runs up to the stall speed for the current flaps, and a dotted coral margin extends 20% above it. A dotted ivory caution band starts just above full-power level speed, and a solid coral red line marks overspeed. The instrument label reads **Low speed**, **High speed** or **Overspeed** while you are in those ranges. An overspeed also shows **OVERSPEED · Reduce power and ease the nose up**, which ranks below the stall and terrain warnings. The upper limits are simulator tuning, reachable only in a powered dive, not certified speeds; see [docs/airspeed-envelope.md](docs/airspeed-envelope.md). Helicopters keep their plain airspeed readout.

The engines spool up and down over a few seconds, so lead with power changes. For a runway takeoff, add full power and pitch up after reaching about 95 knots (a little less with flaps). The jet cruises near 195 knots at the default power and stalls below about 82 knots clean, or 70 knots with full flaps. For landing, reduce power to around 45%, lower gear and flaps, keep the aircraft level, and touch down at under 130 knots with less than 600 ft/min descent. The Arolla F7 cruises near 330 knots (over 500 with the afterburner, which lights above 90% throttle), rolls and turns hard, and rotates near 130 knots; fly its approach near 135 knots with gear and full flaps, and touch down below 155 knots and 700 ft/min. Terrain collisions and stalls are modeled. The flight model is an accessible approximation, not certified flight training.

The **Sova U1** is an original open-frame pusher ultralight: a fabric parasol wing, exposed seat, twin booms and fixed tricycle wheels. It cruises near **59 kt**; add full power and rotate near **39 kt**, approach near **51 kt**, and keep power in turns above its **32 kt** wings-level stall. It has no flaps, modest control rates and limited pitch/bank. Its live open cockpit shows flight values on desktop and power/configuration on phones. These are fictional arcade numbers, not operating data. [Design, handling checks and screenshots](docs/ultralight.md).

The **Laret H4** starts in a zero-airspeed hover with its rotors at flight RPM. **58% collective** holds a level hover; Shift / Ctrl or the lever raises / lowers collective to climb / descend. **W / S** tilts the cyclic forward / backward and **A / D** tilts left / right for lateral motion. Release cyclic to level; momentum slows gradually, so use opposite cyclic or **Space** to brake into a hover and hold position, altitude and heading. **Q / E** yaws the nose independently. Collective, cyclic or yaw input takes over from hover hold. On phones, drag the cyclic in the direction you want to travel, hold + / − for collective, and use the two yaw buttons to turn. The ground start begins with stopped rotors: raise collective and allow a few seconds to spin up before lifting vertically. Land with level skids below 10 knots of horizontal motion and 400 ft/min descent on fairly level ground. Fixed skids cannot retract; there are no flaps or fixed-wing stall/gear warnings. The rotor sound follows RPM and collective load, and silences on mute, pause or crash. This is an accessible rotor-lift approximation with tilt compensation, damping and hover stabilization; it does not model autorotation, torque coupling, vortex-ring state or certified helicopter performance.

The **Sorna H8** is an original twin-turbine medium transport helicopter: a long rounded passenger cabin with three windows a side and a sliding door, twin turbine housings on the roof, a five-blade main rotor, an enclosed ten-blade tail rotor in the fin and fixed wheeled landing gear on sponsons. It flies on the same rotor model as the Laret H4 but is heavier to handle: **62% collective** hovers, lift follows the lever more slowly, cyclic tilt and yaw build more deliberately, a centred cyclic levels more gently and the larger rotor takes about twice as long to reach flight RPM from a ground start. Short taps stay small on every axis. Land level on its wheels below 9 knots and 370 ft/min; the wheels never retract and there are no flaps, stall or gear warnings. Its live cockpit panel shows airspeed, altitude, VSI, attitude, rotor speed, collective against the hover mark and both turbines' torque.

The **Neris P2** is an original two-seat canard pusher: a long glazed tandem nose, a small forewing whose elevators pitch the aircraft, a swept main wing with ailerons, rudders on twin wingtip fins and a three-blade propeller behind the engine. It cruises near 155 knots, is slow to lose speed at idle, rotates near 68 knots and lands from a 78-knot approach on fixed tricycle gear with no flaps. Its forewing stalls first and lowers the nose; add power and ease back to recover. Pitch and bank stay within gentle limits, like the other touring aircraft.

Each new wheel or skid contact with the ground gives a short, quiet touchdown cue: a synthesized thump with a tyre chirp (wheels) or a brief scrape (skids), and a small settle of the camera that never turns it. Both scale with the actual sink rate against the aircraft's own touchdown limit and its size, so a gentle touchdown is a soft tap and a firm one is clearly heavier, never a crash effect. It plays once per landing: rolling, sitting on the ground, runway starts, restarts, retries and aircraft changes stay quiet. With sound off, paused, a dialog open or the tab hidden, the cue is dropped rather than played later; with reduced motion requested by the system, the camera settle is off and the sound stays. See [docs/touchdown-feedback.md](docs/touchdown-feedback.md).

## Landing mission

Pick a field and runway under **Airfield** in **Explore** (Alpine Field 36 by default), then choose **Land at …** there or on the flight card; **Depart …** starts on that runway instead. Every fixed-wing aircraft begins 1.1 km before the selected runway, aligned with it in their landing configuration. Aircraft a field does not suit (too short, too narrow, or grass for a paved-only type) cannot start a scored mission there; the brief lists the fields that suit them. See docs/airport-selection.md. Approach speeds are Vela J8 109 kt, Arolla F7 136 kt, 737-800 140 kt, Mira T2 64 kt, Brenta B6 52 kt, Sarine C24 103 kt, Orsino R70 128 kt, Aven W280 150 kt and Montis C90 97 kt. These use 30° flaps; Silex A3 uses its clean wing at 87 kt, Neris P2 at 78 kt and Alba B2 at 52 kt. Veyra U9 flies a 72 kt approach with 30° flaps. Varen G18 approaches at 49 kt with 30° flaps. Valnera Q100 flies a 99 kt approach with gear down and 30° flaps. Fixed gear remains fixed. Follow the chartreuse approach brackets, correct speed with power, and flare gently near 25 ft above the runway. The Laret H4 instead begins in a hover 46 ft above a small skid target at 58% collective; lower toward 55% to descend gently. The Sorna H8 begins the same way above its landing box at 62%; lower toward 59%.

Land inside the outlined touchdown zone, level and within 12° of runway heading. Touchdown feedback retains sink rate, alignment, speed and centreline offset. Fixed-wing aircraft must then remain on the runway, reduce power below 20% and slow below 6 kt for two continuous seconds. Helicopters must settle inside their box with collective just below their hover setting: 57% for the Laret H4, 61% for the Sorna H8. Off-runway, hard, fast or long landings, runway excursions and overruns end the attempt. **Retry** or **R** starts the same approach again; **Free flight** returns to a fresh airborne flight. Aircraft switching cancels the mission. Pause and dialogs freeze mission progress.

The mission uses the existing arcade flight and ground-roll model, including rolling resistance rather than wheel brakes or reverse thrust. These are gameplay targets for the procedural runway, not real aircraft landing procedures. `npm test` includes deterministic approach/flare/rollout scenarios using normal flight inputs for every aircraft in the fleet, plus failure and lifecycle regressions.

## Checkpoint course

**Lake Azure gates** is one timed course of six gates up Lake Azure, past Alpine Field: choose **Fly the Lake Azure gates** on the flight card or **Checkpoint course** in **Explore** (phones: Menu → Explore). The brief recommends the Mira T2 and offers a switch, but the course is flown in the aircraft you choose; helicopters are refused by name. Fly each gate's opening front to back, in order; the chartreuse gate is next. Pausing or opening a dialog stops the clock, R or Retry starts again, and a landing mission and the course never run together. See [docs/checkpoint-course.md](docs/checkpoint-course.md).

## Crosswind practice

**Crosswind practice** is one repeatable landing exercise: the landing mission's approach to Alpine Field 36 in a fixed wind from 080° at 9 kt gusting 12 (about 9 kt across from the right). Choose **Crosswind practice · runway 36** on the flight card or in **Explore** (phones: Menu → Explore). The brief gives the wind's components and the crab angle, recommends the Mira T2 and offers a switch; helicopters are refused by name. Crab into the wind on final, straighten just before touchdown, then roll out as in the landing mission, which scores it with its own rules. The attempt borrows the wind and gives your Weather choice back whichever way it ends; Retry flies the same gusts. See [docs/crosswind-practice.md](docs/crosswind-practice.md).

## Environment

Clear, golden-hour, and overcast presets affect the sky, sunlight, fog, clouds, and water. Graphics quality controls render resolution, terrain detail, tree density, clouds, and shadows. High quality works best with a hardware-accelerated WebGL 2 browser. The flight log and preferences are saved locally in the current browser.

Fixed-wing aircraft have a heading bug: open **Sel** on the heading instrument, type or step a heading, then **Hold heading** (flight assist turns there and holds the altitude). Choosing a value alone never steers; Space still holds the heading you are flying, and any stick or rudder input takes back control. See docs/heading-select.md.

All scenery, aircraft geometry, textures, and sound are generated in code. The world is inspired by the Swiss Alps; it is not a real geospatial dataset. The Vela J8, newer fleet aircraft, helicopter panels and HUD carry live flight data; the original Arolla and 737 cockpit face textures remain decorative. The Vela's desktop deck shows attitude, airspeed, altitude, heading, vertical speed, thrust lever, shared engine spool and selected gear/flaps. Its compact phone deck keeps power and configuration visible above the flight instruments. See [Vela cockpit](docs/vela-cockpit.md). Weather presets are simulated; wind (Calm, Breeze or Gusts, chosen in the Weather dialog) moves the aircraft over the ground, see docs/wind-model.md. No external imagery or model assets are used.


## Boeing 737-800

The wingleted 737-800 has an original Aeronaut ivory, teal and coral livery, passenger windows and entry/overwing doors, two underwing turbofans with rotating fans, swept wings with four moving flap panels, ailerons, elevators and rudder, and a five-second retractable tricycle gear cycle. Cameras frame its larger span on desktop and phone; its cockpit has a centre windshield post and paired control columns. The HUD remains the source of live airspeed, vertical speed and G-force; the cockpit face artwork is decorative.

Handling is deliberately slower than the Vela J8: pitch and roll response, throttle travel and turbine spool all take more time. For the **game's** runway takeoff, select 15° flaps, advance to full power, then rotate near 130 knots. It cruises near 250 knots at default power. Fly an approach near 140 knots with gear down, 30° flaps and about 45% power; touch down below 155 knots with less than 600 ft/min descent. Clean stall is near 128 knots, falling to about 105 knots at full flaps. The normal stall and low-power gear warnings apply. These are forgiving gameplay targets for the 1,100 m valley runway, **not real 737 operating data**. There is no flight-management computer, detailed engine/fuel/hydraulic simulation or study-level autopilot.

Silhouette and principal dimensions were checked against [Boeing's 737 Next Generation airport planning manual, D6-58325-7 Rev C (October 2025), §2.2.6, printed page 2-14](https://www.boeing.com/content/dam/boeing/v2/airports/acaps/737NG_REV_C.pdf): 39.47 m length, 35.79 m span with blended winglets, 12.55 m nominal height, 3.76 m fuselage width, conventional tail and underwing engines. Geometry is an original procedural approximation; the manual's drawings and assets are not redistributed.
Merge-without-checks probe, 2026-11-11.

## Expanded original fleet

Six original procedural aircraft join the existing Vela J8, Arolla F7, Laret H4 and Boeing 737-800. Cruise, stall and approach speeds are arcade tuning for Alpine Field, not real-aircraft procedures.

- **Mira T2**: blue-and-ivory high-wing piston trainer, struts and fixed tricycle gear. Forgiving response, 100 kt cruise, 64 kt full-flap approach.
- **Brenta B6**: amber-and-ivory STOL bush plane, braced broad wing, large tyres and fixed tailwheel. Short takeoff, 85 kt cruise, 52 kt full-flap approach.
- **Sarine C24**: forest-and-ivory high-wing commuter with two six-blade turboprops, T-tail and retractable gear. 170 kt cruise, 103 kt full-flap approach.
- **Orsino R70**: slate-and-coral regional passenger jet with rear-mounted turbofans, swept winglets, T-tail and retractable gear. More responsive than the big airliners; 225 kt cruise, 128 kt full-flap approach.
- **Aven W280**: teal-and-gold widebody with large underwing fans, raked wingtips, conventional tail and four-wheel main bogies. Slow spool and deliberate controls; 275 kt cruise, 150 kt full-flap approach.
- **Silex A3**: red-and-ivory low-wing aerobatic single with bubble canopy, fixed tailwheel and no flaps. Quick piston response and unrestricted loops/rolls; 146 kt cruise, 87 kt approach.

The six aircraft have live camera-local cockpit instruments, moving control surfaces and propellers/fans, appropriate piston/turboprop/turbofan sound, and type-specific camera framing. Gear retracts over four seconds on the commuter, regional jet and widebody. Fixed-gear HUD/help and landing missions never ask the pilot to retract gear; the Silex mission never requires flaps.

## Veyra U9 utility turboprop

The **Veyra U9** (`utility`, A-VU09) is an original single-engine utility turboprop: a tall, square-sided high-wing cabin with passenger windows, a framed cargo door on the left side and a belly cargo pod, a long turbine nose with chin intake, exhaust stacks and a five-blade propeller, single lift struts, a conventional low tail with dorsal fillet, and sturdy fixed tricycle gear. Its ivory airframe carries aubergine and copper accents. It cruises near 150 kt at the default 72% power and stalls near 58 kt clean (43 kt with 30° flaps). The single turbine spools up gradually, so set power early. Take off with 15° flaps and rotate near 56 kt; the landing mission flies a 72 kt full-flap approach at about 33% power, and touchdown must stay below 90 kt and 650 ft/min. The gear is fixed, so the HUD, help and mission never ask for it. Its own single-pilot cockpit shows a primary flight display with a torque, ITT, gas-generator and propeller-speed strip, and it shares the turboprop sound on the propeller bus. No cargo loading is modelled; performance is arcade tuning for Alpine Field.

## Montis C90 cargo transport

The **Montis C90** is an original olive-and-ivory four-engine cargo turboprop: a broad high wing with four separate four-blade propellers, a deep boxy hold that sweeps up into a rear loading ramp (seams only; it does not open), small flight-deck panes, a tall fin, and tandem main wheels that retract into fuselage sponsons with a twin-wheel nose gear. Its turbines spool slowly and it answers gently: about 200 kt cruise, 15° flaps and rotation near 90 kt (roughly 480 m of runway with steady full power), and a 97 kt full-flap approach at about 35% power. The transport deck shows four engine-power columns and four power levers; this model has one shared engine spool, so all four always agree. It uses the turboprop sound bus. Performance is arcade tuning for Alpine Field.

## Varen G18 powered sailplane

An original self-launching motorglider (`motorglider`, A-VG18): slender pod-and-boom fuselage, a one-piece single-seat canopy, an 18 m high-aspect-ratio wing with polyhedral tips and winglets, a T-tail, and a small two-blade prop on a mast behind the cockpit. Fixed gear is an in-line monowheel and tailwheel with two short wing outriggers that sit just clear of the runway while the wings are level; G reports the gear as fixed. F sets 15° / 30° flaps.

- **Self-launch:** 15° flaps, full power, hold S near 40 kt; the roll is about 120 m and the initial climb a modest 400–600 ft/min; keep a little back-pressure to hold it. Motoring cruise is about 67 kt at 72% power.
- **Gliding:** at idle the prop stops. Released, the nose trims about 2° low for a 49 kt glide sinking near 260 ft/min, roughly 19:1. There is no lift, thermal or ridge model, so a power-off glide always descends; add power to climb again. Flight assist holds altitude, so it needs power.
- **Handling:** slow, smooth and deliberately gentle in roll. Stalls below about 37 kt clean (31 kt with full flaps); nose-high and power-off it drops the nose and recovers with little height loss.
- **Landing mission:** the lowest fixed-wing approach, 49 kt with 30° flaps and about 16% power. It floats, so a hands-off approach lands long; ease the nose down early and flare gently.
- **Sound:** the propeller bus with a higher, quieter small-prop voice. With the prop stopped (below 2% spool) its blade tone and propwash are silent and only the slipstream remains; they fade back in as the motor starts.

Like the rest of the fleet, these are arcade-tuning targets for Alpine Field, not sailplane performance data.

## Alba B2 biplane

The **Alba B2** is an original open-cockpit biplane: two staggered fabric wings joined by cabane and I-struts with bracing wires, a polished rounded piston cowl and two-blade wooden propeller, a small windscreen, fixed V-strut main gear and a sprung tailwheel. Its olive-and-ivory livery carries one copper line, copper upper wingtips and a copper rudder. Four ailerons, the elevators and rudder move with the controls and the propeller follows engine RPM on the existing piston sound. The cockpit view sits behind a padded coaming under the upper wing, with airspeed, altitude, RPM and climb dials.

It is one of the slowest powered types: about 85 kt cruise and a clean stall near 39 kt, so it turns tightly while brief key taps stay gentle and bank and pitch keep the normal limits (it is not aerobatic). There are no flaps and the gear cannot retract, so the gear horn never sounds and the landing mission asks for neither. Runway takeoff: full power with Shift, hold S near 47 kt. Approach at 52 kt on the clean wings and touch down below 74 kt and 650 ft/min. These are arcade targets for Alpine Field, not operating data for any real aircraft.

## Valnera Q100 cityliner

The **Valnera Q100** (`cityliner`, A-VQ10) is an original four-engine short-field passenger jet: a rounded fuselage with cabin windows and forward/aft passenger doors, a high swept wing with slight droop, four separate small turbofans on pylons under the wing, a tall T-tail with a bullet fairing, main-gear sponsons, and retractable tricycle gear (twin-wheel mains fold into the sponsons, the twin nose leg folds forward, about four seconds each way). Its ivory airframe carries an ink-blue fin, cheat line and intake lips with a thin glacier pinstripe. It cruises near 205 kt at the default 72% power and stalls near 89 kt clean (66 kt with 30° flaps). All four engines share one simulated spool, which takes about four seconds from idle to 90%, so set power early. Take off with 15° flaps and rotate near 89 kt; the roll is about 210 m, shorter than the regional jet or 737. The landing mission flies a 99 kt approach with gear down and full flaps at about 35% power, and touchdown must stay below 124 kt and 610 ft/min. The gear warning and horn apply as on the other retractable-gear jets. Its own two-crew deck shows a primary flight display, four N1 bars labelled as one shared spool, flap stages 0/15/30 and gear state. It uses the passenger-jet sound bus with a higher four-fan tone. Performance is arcade tuning for Alpine Field, not operating data.

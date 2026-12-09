# Aircraft handling

Applies to all 21 aircraft, including the Rava R6, Cervin P6, Lodra H20 and Taris F12. Baseline: `849df03` (fleet variety merged). This is arcade flight-model tuning, not certified aircraft performance.

## What changed

- Elevator, aileron and rudder rates brake four times faster when the commanded rate is reduced or reversed. Their original maximum rates and acceleration responses remain. Rudder onset now uses each fixed-wing type's pitch response instead of one fleet-wide constant.
- Each angular step integrates the exponential response, including the exact instant a reversed rate crosses zero. The opposite rotation then accelerates normally. This prevents a long update slice from receiving excess reversal authority.
- Non-aerobatic stability fades continuously between 5% and 10% stick instead of switching abruptly at 5%. Aerobatic aircraft still use unrestricted, normalized body-axis quaternions and hold manual vertical/inverted attitudes.
- Helicopter disc stability blends continuously with cyclic deflection. A small held cyclic now settles to a modest tilt; full cyclic keeps each helicopter's existing rate and tilt authority. Release levels the disc while translation retains momentum.
- Hover assist hands attitude control through the same rate integrator. Collective moves continuously from its current value, at at most twice the type's manual lever slew. A lead term accounts for each rotor's collective-response lag. Manual takeover keeps the current lever, attitude and rotor state.

The timestamped `FlightInputs` ramp, saved 50–200% axis preferences, bindings, inversion and mouse/touch mapping are unchanged. Manual throttle/collective already stopped precisely on release, so its slew and the engine/rotor inertia remain unchanged. No altitude capture was added to manual flight. Gear, flaps, stalls, touchdown/crash limits and landing-mission evaluation are unchanged.

## Reproducible measurements

Run `node scripts/measure-handling.js` for this checkout. Pass a baseline checkout directory as the first argument to run the identical scenarios against its `src` modules, with its dependencies installed/linked. Measurements below compare `849df03` with this change at 120 physics steps/s over flat terrain at 78 m.

For versioned raw traces, repeated deterministic replays, explicit JavaScript/WASM
and cadence checks, and saved-baseline comparisons, use
[`npm run benchmark:handling`](handling-benchmark.md). The historical measurements
below retain their original scenarios and units.

A 100 ms positive tap at 100% response starts from each type's airborne cruise/hover. Attitude corrections are read at 1.6 s. The yaw column is the percentage of the release rate still present 200 ms later; throttle is percentage points of lever travel. Arrows show before → after.

| Aircraft | Pitch correction, ° | Roll correction, ° | Remaining yaw rate, % | Throttle/collective change, pp (unchanged) |
| --- | --- | --- | --- | --- |
| Mira T2 trainer | 0.100 → 0.033 | 0.219 → 0.074 | 57.121 → 4.784 | 0.457 |
| Aven W280 widebody | 0.061 → 0.019 | 0.142 → 0.043 | 57.121 → 13.534 | 0.214 |
| Rava R6 racer | 0.182 → 0.067 | 0.541 → 0.204 | 57.121 → 1.330 | 0.571 |
| Cervin P6 push-pull | 0.095 → 0.031 | 0.205 → 0.067 | 57.121 → 6.588 | 0.400 |
| Arolla F7 fighter | 0.353 → 0.141 | 1.410 → 0.587 | 57.121 → 0.370 | 0.500 |
| Taris F12 interceptor | 0.317 → 0.122 | 1.190 → 0.479 | 57.121 → 0.701 | 0.457 |
| Lodra H20 tandem | 0.035 → 0.010 | 0.038 → 0.011 | 59.452 → 12.493 | 0.243 |

The fighter's residual pitch rate after 200 ms falls from 24.660% to 0.370%; its resulting vertical-speed change at 1.6 s falls from 1.051 to 0.419 m/s. The flight-path model still responds to the resulting attitude rather than capturing the original altitude.

Across the entire fleet, 50/100/150 ms taps and 50/100/200% response settings, the largest pitch correction falls from 1.884° to 0.838°, roll from 7.537° to 3.522°, and yaw from 1.289° to 0.558°. The largest lever change remains 2.700 percentage points. These maxima include the aerobatic prop at 200% response; high saved response still makes larger corrections.

After holding an axis for 1.6 s, reverse it through `FlightInputs`. At normal response, the old fighter pitch rotation stops in 92 ms instead of 242 ms; interceptor roll in 92 ms instead of 242 ms; racer yaw in 108 ms instead of 442 ms; push-pull yaw in 150 ms instead of 442 ms. The slowest reversal over every aircraft, angular axis and low/normal/high setting is the widebody elevator at 50%: 575 → 225 ms. Times are sampled at 120 Hz.

## Hover assist and tradeoffs

Engage assist after eight seconds with collective 14 percentage points above hover. The original controller moved collective down 30.598 percentage points in its first 1/120 s step. It now moves 0.367 pp on the H4, 0.300 pp on the H8 and 0.283 pp on the H20. The descent case's original +21.856 pp jump is bounded by the same limits.

Continuous handover deliberately retains inertia: peak vertical capture overshoot in that climb is H4 1.940 → 2.811 m, H8 2.219 → 3.195 m and H20 2.135 → 3.109 m. Full-forward translation capture also needs slightly more braking distance: 99.370 → 103.330 m, 64.911 → 67.024 m and 47.106 → 48.429 m respectively. Assist returns to the captured point; it does not instantly stop the aircraft.

All three helicopters settle below 1 cm position error in the final ten seconds of each 65 s climb/descent/translation capture check, without a continuing hover oscillation. Tests also exercise small held cyclic, leveling on release, pedals, collective reversal, and manual takeover.

## Validation

- `npm test`: **489 passed**, including 92 new handling cases. Fleet-wide invariants cover both signs of 50–150 ms taps, low/normal/high response, full angular authority, complete lever travel, release, reversal, combined small analogue inputs, and render cadences of 10/15/30/60/120 Hz plus irregular intervals. Attitude differences stay below 0.0001 rad and position differences below 1 cm against 120 Hz in the combined-input cases.
- All fixed-wing types retain approach descent after one short pitch tap, can arrest descent with a deliberate flare, and can fly a powered go-around. Trainers, bush and utility takeoff pilots now continue to a modest climb attitude after rotation instead of relying on the old residual elevator pull; their existing takeoff-distance, climb-height, stall and crash assertions remain. The historical J8 trajectory snapshot became a switched-versus-fresh handling equivalence check.
- Existing stall/recovery, runway starts, gear/flaps, touchdown, landing-mission, engine spool/afterburner, cancellation and settings checks pass. Fighter, interceptor and aerobatic-prop cases retain repeated inside/outside loops, rolls, vertical/inverted manual flight and quaternion continuity through the existing and new suites.
- `npm run build`: **passed**. Vite reports its large-chunk advisory (approximately 940 kB JS); no dependency was added.
- Chromium rendered the app at **1600×900**, **1280×800** and **390×844** on the existing `forge serve` preview at port **5173**. No JavaScript console errors. The smaller sizes have no horizontal document overflow.
- Bounded browser scenarios used real DOM keyboard events through the app's input pipeline: a 100 ms R6 approach correction remained descending and flyable; the F7 completed a pitch loop through inverted flight, and the F12 completed a roll with working afterburners. The H20 received separate 100 ms cyclic, pedal and collective taps: after 2 s, displacement was 7 mm horizontally and 10 mm vertically, heading changed 0.044°, and it remained upright. Re-enabling hover assist reduced speed to 0.00334 m/s after another 3 s, with about 12 mm altitude error relative to the captured point.

Browser limitation: software WebGL rendering here can take longer than the simulator's 250 ms safety cap, which intentionally discards expired inputs after a long absence. For repeatable browser scenarios, `performance.now()` and DOM event timestamps were controlled to advance 250 ms per rendered frame, then restored. This exercises the actual rendered app and fixed-step input integration but is not a hardware-FPS measurement or a subjective flight test on a normal GPU. Deterministic Node checks supply the broader cadence and flight-family coverage.

## Ground steering

Wheel steering (rudder Q / E, plus 60% of the yoke's roll) now depends on wheel speed, in both the JavaScript and C++/WebAssembly engines (`groundSteerRate` in `src/handling.js`, mirrored in `native/engine.cpp`):

- **Standing still**, the aircraft no longer pivots on the spot. Steering authority builds linearly to the type's full taxi turn rate at 3 m/s (about 6 kt).
- **Taxiing**, each type turns at its own rate (`GROUND_TURN_RATE`): 0.6 rad/s for the ultralight, 0.45–0.5 for light singles, down to 0.25 for the 737 and Montis C90 and 0.2 for the Aven W280. At 6 m/s a Mira T2 turns on a 12 m radius; the W280 needs 30 m.
- **At speed**, the turn rate is capped so sideways acceleration stays within 4 m/s² of tyre grip. Full rudder at 30 m/s now turns 7.6°/s instead of 20°/s, so the takeoff roll and rollout track straight with small corrections instead of swerving.
- Rudder and yoke together are clamped to full steering (previously they summed to 160%).

Previously every type turned at a fixed 0.35 rad/s (20°/s) at any wheel speed, including zero. Air handling, brakes, rotation and touchdown are unchanged; helicopters do not use wheel steering. `tests/ground-steering.test.js` covers the standstill, taxi, takeoff-roll and frame-rate cases on both engines.

## Ground effect

Within a quarter of its wingspan of the ground, a winged aircraft rides a cushion of air: the sink it would otherwise settle to is reduced smoothly, by up to 35% at the wheels (`groundEffect` in `src/handling.js`, mirrored in `native/engine.cpp`). Spans follow each type's real-world class (`WINGSPAN`: 8 m for the Rava R6 and Silex A3, 11 m for the Mira T2, 36 m for the 737, 60 m for the Aven W280), so a light single feels it in the last 2–3 m and a widebody from about 15 m. A climb is unchanged, and helicopters and the Ardea G2 autogyro have none.

The same hands-off final now touches down noticeably softer and floats further: at a fixed 1° nose-down attitude and approach power, touchdown sink falls from 1.14 to 0.84 m/s in the Mira T2, from 0.97 to 0.69 m/s in the Vela J8 and from 0.49 to 0.34 m/s in the Rava R6, with 7–12% more float. Flare a little later and lower than before. The scripted touchdown pilot (`scripts/measure-touchdown.js`) now flares at 6 m instead of 8 m and pitches for its wanted sink allowing for the cushion. `tests/ground-effect.test.js` covers the law, the fleet comparison and an unchanged climb-out on both engines.

## Crosswind weathervaning

On the wheels, a crosswind pushes on the fin and swings a rolling aircraft's nose into the wind (`weathervaneRate` in `src/handling.js`, mirrored in `native/engine.cpp`). Like steering, it builds up from nothing at a standstill (the tyres hold a parked aircraft) to full strength at 3 m/s. It is strongest at taxi and early-roll speeds and tapers above 12 m/s, as the crosswind meets the fin at an ever smaller angle. A headwind or tailwind adds none.

Tailwheel types, with the fin far behind the main wheels, feel it most (`WEATHERVANE`): a 15 kt crosswind yaws the Alba B2 about 6°/s. Tricycle singles feel about half of that and long-wheelbase jets the least (737: about 1.3°/s). Rudder always out-steers a 15 kt crosswind from a slow taxi to the rotate speed. Hold rudder away from the wind on the takeoff roll and rollout to stay on the centreline.

In the browser, an Alba B2 rolling hands-off at full power on runway heading 360 in the 8 kt Breeze (from 240°) swung 15.7° left over a 9 s roll. Right rudder brought it back from −18° to within 0.5° in 3.75 s. `tests/weathervane.test.js` covers the law, the tuning, parked aircraft, both crosswind sides, a headwind, and that rudder holds the centreline on a crosswind roll, on both engines. The wind test's crosswind takeoff roll now holds the heading with rudder.

## Prop torque on the takeoff roll

A single propeller at power swings the nose left on the wheels (engine torque, the spiralling slipstream on the fin and P-factor), so the pilot holds right rudder (E) on the takeoff roll (`propTorqueRate` in `src/handling.js`, mirrored in `native/engine.cpp`). It scales with engine spool and uses the same speed shape as weathervaning: none while the wheels stand still, full from 3 m/s, tapering above 12 m/s as the rudder takes over.

Big radials and racing engines swing hardest (`PROP_TORQUE`). Twins, the push-pull Cervin P6, jets and helicopters have none. Hands-off from a calm runway start at full power, the swing by 90% of the rotate speed is:

| Aircraft | Swing |
| --- | --- |
| Strale W4 warbird | −13.4° |
| Rava R6 | −9.7° |
| Silex A3 | −7.2° |
| Alba B2 | −6.6° |
| Veyra U9 | −6.1° |
| Brenta B6 | −5.9° |
| Varen G18 | −5.2° |
| Mira T2 | −4.3° |
| Ardea G2 | −3.9° |
| Sova U1 | −3.4° |
| Neris P2 | −2.7° |

Rudder out-steers full-power torque at every speed up to rotation, for every type. In the browser, a hands-off W4 swung 10.5° left by 31.7 m/s; tapping E kept it from drifting more than 0.3° left. `tests/prop-torque.test.js` covers the tuning, the law, stopped wheels, the hands-off swing and a rudder-held roll, on both engines. The ground-steering and weathervane tests switch torque off to measure their own effect.

## Helicopter autorotation

With the collective at idle in flight, the air flowing up through a descending disc now drives the rotor (`windmillSpeed` in `src/helicopter-flight.js`, mirrored in `native/engine.cpp`). The rotor reaches flight RPM from 6 m/s of descent and stays there, instead of running down as if the engine had stopped. Below half the hover collective, the windmilling disc also brakes the fall like a parachute (`AUTOROTATION_DRAG`), so a steady autorotation settles at about 8.5 m/s (≈1,700 fpm) instead of the old 12 m/s near free fall. Raising the collective out of it gets full lift at once.

On the ground, idle collective still runs the rotor down at each type's existing rate, and collective at or above half the hover setting flies exactly as before.

Measured from a hover: collective down for 6 s, then raised to 1.25× hover until the descent stops.

| Helicopter | RPM when the collective comes up | Peak sink | Height lost |
| --- | --- | --- | --- |
| Laret H4 | 0.32 → 1.00 | 11.9 → 8.4 m/s | 73 → 55 m |
| Sorna H8 | 0.58 → 1.00 | 11.7 → 8.4 m/s | 75 → 57 m |
| Lodra H20 | 0.72 → 1.00 | 11.5 → 8.3 m/s | 75 → 58 m |

From an idle-collective descent at 150 m, the lowest height at which raising the collective still avoids a crash falls from 40 to 30 m for the H4, and from 60 to 40 m for the H8 and H20.

In the browser (WebAssembly engine, H4, real keyboard input), holding Ctrl from a hover settled at −8.5 m/s with the rotor at 1.00 throughout. Shift then stopped the descent in 4.8 s after a further 28 m. `tests/autorotation.test.js` covers the laws, the steady descent, the recovery, timely and too-late pulls, and the unchanged ground spin-down, on both engines.

## Progressive rotation

On the wheels, the elevator lifts the nose only as airflow over the tail builds (`rotationAuthority` in `src/handling.js`, mirrored in `native/engine.cpp`). Its authority is (airspeed ÷ rotate speed)², so full back stick lifts the nose gradually through the takeoff roll and reaches the full 6.9° rotation attitude at the rotate speed. The airborne pitch-rate integrator no longer runs while the wheels are down. It used to pile the type's pitch rate on top of the ground attitude, so back stick tilted even a parked aircraft 10–21° nose up.

At liftoff the nose keeps the attitude the rotation gave it, raised to at least 5.7° (`LIFTOFF_PITCH`), instead of snapping every non-aerobatic type to exactly 5.7°.

Full back stick held from a standstill, nose attitude before → after:

| Aircraft | At 25% of Vr | At 50% | At 75% | Liftoff, last wheel → first air |
| --- | --- | --- | --- | --- |
| Mira T2 | 11.3° → 0.3° | 11.4° → 1.4° | 11.4° → 3.4° | was 11.4° → 5.7°, now 6.3° → 6.3° |
| 737 | 10.3° → 0.4° | 10.3° → 1.6° | 10.3° → 3.6° | was 10.3° → 5.7°, now 6.7° → 6.7° |
| Strale W4 | 20.9° → 0.3° | 21° → 1.4° | 21° → 3.4° | was 21° → 21°, now 6.3° → 6.3° |

In the browser (WebAssembly engine, Mira T2, S held for the whole roll), the nose read 0.6° at 10 m/s, 3.3° at 22 m/s and 5.5° at 28 m/s before liftoff. `tests/rotation.test.js` covers the law, parked and taxiing aircraft, and a progressive, jump-free rotation for every fixed-wing type, on both engines.

## Steep turns need back pressure

A bank tilts the lift, so a level turn needs 1 / cos(bank) of it: 1.15 g at 30°, 1.41 g at 45° and 2 g at 60°. Conventional (non-aerobatic) types now sink 3 m/s for each extra g a level turn would need, on top of the existing gentle 0.9 × sin(bank) term (`turnSink` in `src/handling.js`, mirrored in `native/engine.cpp`). Hold height with back pressure: about +2° of nose at 45° and +4° at 60° in the Mira T2.

Height change over 10 s in a held bank with the nose left alone, before → after:

| Aircraft | 30° | 45° | 60° |
| --- | --- | --- | --- |
| Mira T2 | −4 → −9 m | −6 → −18 m | −7 → −36 m |
| Rava R6 | −4 → −9 m | −6 → −18 m | −7 → −36 m |
| 737 (50° limit) | −4 → −9 m | −6 → −18 m | −7 → −22 m |

Banks up to 15°, the ones flight assist and crosswind corrections use, change by at most 0.1 m/s. Aerobatic free-attitude types keep their own turn model. Pulling to hold height at a low-powered type's bank limit can bleed it into the existing banked stall; the Varen G18 stalls if held level at 54°.

In the browser (WebAssembly engine, Mira T2, D held to the 60° limit), the trainer settled at −3.8 m/s and lost 18 m in 7 s; holding S then turned the descent into a climb. `tests/steep-turns.test.js` covers the law, the fleet, holding height at 45° with the matching back pressure, and the glider's banked stall, on both engines.

## Prop torque in the climb

Single propellers now also yaw the nose left in the air at climb power (`propTorqueAirRate` in `src/handling.js`, mirrored in `native/engine.cpp`). It uses the same per-type gains as the takeoff roll (`PROP_TORQUE`). It grows from 75% to full spool (every type cruises at 72%, so cruise and approach feel nothing). It is full strength up to 1.2 × the clean stall speed and falls with (1.2 × stall ÷ airspeed)⁴ above that. Hold a touch of right rudder (E) in a full-power climb; flight assist holds the heading with bank as before.

Heading drift over 10 s from 1.3 × stall at full power, nose 7° up, hands-off:

| Aircraft | Drift |
| --- | --- |
| Strale W4 | −7.0° |
| Rava R6 | −4.4° |
| Silex A3 | −3.7° |
| Veyra U9 | −2.7° |
| Alba B2 | −2.5° |
| Brenta B6 | −2.4° |
| Varen G18 | −2.2° |
| Mira T2 | −1.6° |
| Sova U1 | −1.2° |
| Neris P2 | −1.1° |
| Ardea G2 | −0.7° |

Twins and jets: 0. In the browser (WebAssembly engine), a full-power Strale W4 pulled up from 240 kt drifted 2.15° left in 12 s. `tests/climb-pfactor.test.js` covers the law, undisturbed cruise for every type, and the climb drift and its rudder correction, on both engines.

## Flap ballooning and retraction sink

Moving the flaps in flight now changes the lift at once (`flapBalloon` in `src/handling.js`, applied by `cycleFlaps` and mirrored in `native/engine.cpp`). Extending them balloons the aircraft upward unless the nose is lowered. Retracting them, from full flaps on a go-around for instance, sinks it.

The kick is 6 m/s per unit of extra lift, (clean stall ÷ flapped stall)², at the same speed and attitude. It adds to the vertical-speed target as `state.flapBalloon` and fades at 0.5/s. One notch is about +1.7 m/s in the Mira T2, +2.3 in the Brenta B6 and +1.3 in the 737. Retracting both notches is about −4.4 m/s in the T2.

Height change over 6 s at 1.15 × landing speed, hands-off, against the same flight without the flap change:

| Aircraft | Extend 0 → 1 | Retract 2 → 0 |
| --- | --- | --- |
| Mira T2 | +3.3 m | −8.2 m |
| Brenta B6 | +4.3 m | −11.7 m |
| 737 | +2.4 m | −5.6 m |
| Aven W280 | +2.2 m | −5.1 m |
| Varen G18 | +2.0 m | −4.6 m |

Flaps set on the ground, or by a mission or approach start, carry no balloon, and touching down ends any balloon in progress. In the browser (WebAssembly engine, Mira T2 at cruise), pressing F climbed it briefly at up to 0.5 m/s, gaining 1.7 m. `tests/flap-balloon.test.js` covers the law, the balloon and sink for every flapped type, the fade, and no balloon from the ground or a reset, on both engines.

## Spins

The free-attitude types (Silex A3, Strale W4, Arolla F7, Taris F12) now spin when the rudder is held through a stall (`stepSpin` in `src/handling.js`, applied in `stepFixedWing` and mirrored in `native/engine.cpp`).

- **Entry:** stalled with at least 60% rudder held. The spin builds towards 2.2 rad/s (about 2.9 s a turn) in the rudder's direction.
- **In the spin:** the aircraft turns about the vertical, the nose is pulled towards 43° below the horizon (held back stick keeps it flatter), and the airspeed is held at 85% of the stall speed, so the wing stays stalled and the aircraft descends fast.
- **Recovery:** opposite rudder stops the rotation in about a turn; neutral rudder lets it wind down slowly. Then release the stick and dive out.

A stall without rudder behaves exactly as before (a nose drop), and conventional types never spin. The spin rate is `state.spin`, a new field in the WebAssembly state.

At idle from 3,000 m, stall with back stick, full rudder for 8 s, then opposite rudder:

| Aircraft | Descent in the spin | Speed in the spin | Opposite rudder stops it in | Height lost |
| --- | --- | --- | --- | --- |
| Silex A3 | 13.8 m/s | 26.7 m/s (stall 32) | 2.8 s | 201 m |
| Strale W4 | 19.8 m/s | 36.2 m/s (stall 42) | 2.4 s | 179 m |
| Arolla F7 | 24.9 m/s | 48.8 m/s (stall 56) | 2.4 s | 305 m |

In the browser (WebAssembly engine, Silex A3, real keys), S held to the stall with E entered a spin that reached 2.17 rad/s at 27 m/s and −13.4 m/s. With the rudder released it wound down and dived back to flying speed. `tests/spin.test.js` covers the law, both spin directions for every free type, the opposite-rudder recovery and dive-out, and no spin without rudder or in conventional types, on both engines.

## Gusts move the aircraft up and down

A gust along the flight path changes the airspeed, and lift goes with airspeed², so it also changes the lift: by 2 × change ÷ airspeed of the aircraft's weight. That now becomes a vertical-speed kick (`gustLift` in `src/handling.js`, the new `state.gustLift`, mirrored in `native/engine.cpp`) that fades over 1.5 s. A rising gust lifts the aircraft and a lull drops it. Because the kick scales as 1 ÷ airspeed, slow, light aircraft bounce most and fast jets ride through. The wind itself stays horizontal; calm air and a steady wind are exactly as smooth as before. The wheels clear the kick.

Sixty seconds hands-off at cruise in the Gusts preset (14 kt gusting 24); before, every type flew perfectly level:

| Aircraft | Vertical speed spread (SD) | Altitude range |
| --- | --- | --- |
| Sova U1 | 0.65 m/s | 3.8 m |
| Varen G18 | 0.58 m/s | 3.3 m |
| Mira T2 | 0.39 m/s | 2.2 m |
| Merla D4 | 0.20 m/s | 1.1 m |
| 737 | 0.16 m/s | 0.8 m |
| Aven W280 | 0.14 m/s | 0.8 m |

Longer time constants made the bumps stronger (2–2.5 s: trainer ±2–4 m) but pushed the gusty-landing load bound below 0.8 g and the crosswind-cue pilot past its 6 m centreline limit, so 1.5 s was kept. In the browser (WebAssembly engine, Sova U1, Gusts), the ultralight rose and fell 3 m in 12 s with vertical speed between −1.3 and +0.5 m/s. `tests/gust-lift.test.js` covers the law, smooth calm and steady wind for every type, the ordering by type in gusts, the fade and the ground reset, on both engines.

## Translational lift

A rotorcraft moving through clean air instead of its own downwash gains lift (`translationalLift` and `translationalShare` in `src/handling.js`, applied in `src/helicopter-flight.js` and mirrored in `native/engine.cpp`). The extra lift builds smoothly from 4 to 12 m/s (8–23 kt) of horizontal airspeed, by 12% for the Laret H4, 10% for the Sorna H8 and Lodra H20, and 30% for the Corvara V2, whose wing adds to its proprotors. It acts straight up: it never adds forward thrust, so top speeds are unchanged (the V2 still tops out near 115 kt). At the hover collective an accelerating rotorcraft now climbs unless the collective comes down, and at speed it holds height on less collective (hover ÷ (1 + gain)). Hover hold feeds the same factor forward, so assisted captures and hover hold in wind are unchanged.

Eight seconds of full forward cyclic from the hover, at hover collective: the H4 climbs 6.8 m (59 kt), the H8 4.8 m, the H20 4.0 m and the V2 17 m (83 kt). Before, all held their height to the centimetre. In the browser (WebAssembly engine, Corvara V2, W held), it stayed level through 21 kt, then climbed 20 m by 89 kt. `tests/translational-lift.test.js` covers the law, the untouched hover, the climb while accelerating and the reduced collective at speed, on both engines. The H4 and H8 translation tests now expect that modest climb instead of a dead-level path.

## Vortex ring state

A powered rotor sinking straight down into its own downwash loses lift (`vortexRingLoss` in `src/handling.js`, applied in `src/helicopter-flight.js` and mirrored in `native/engine.cpp`). It takes up to 30% of the rotor's lift, and only when all three hold: a descent building from 3 to 6 m/s, horizontal airspeed under 5–12 m/s, and the collective above 30–70% of the hover setting. Gentle descents, the hover, forward flight and autorotation with the collective down are unaffected.

| Steady descent | Before | Now |
| --- | --- | --- |
| 80% of hover collective, straight down | 2.5 m/s | 2.5 m/s |
| 65% of hover collective, straight down | 4.3 m/s | 6.6 m/s |
| 65% of hover collective, 15 m/s forward | — | 3.3 m/s |

Recovering from a 50%-collective vertical descent by raising the collective to 1.15× hover now takes 2.9 s and 11 m in the H4 (was 2.2 s and 6 m). A straight-down recovery from an autorotation passes through the ring too, so it needs about 10 m more height: the safe pull heights in `tests/autorotation.test.js` rose from 30/40/40/35 m to 40/50/50/45 m (H4/H8/H20/V2). A 45% loss was tried and rejected: every hover-collective pull out of a vertical autorotation then crashed, even from 50 m.

In the browser (WebAssembly engine, Laret H4, Ctrl to 50% of hover collective), the descent settled at 7.0 m/s, where the old model gives 6.1. `tests/vortex-ring.test.js` covers the law, the untouched hover and gentle descents, the faster steep settle, flying out with forward speed, and unchanged autorotation, on both engines.

## Mushy controls near the stall

Control surfaces work on dynamic pressure, so the commanded pitch, roll and yaw rates in the air now scale with (airspeed ÷ (1.3 × stall speed))², floored at 35% (`controlAuthority` in `src/handling.js`, mirrored in `native/engine.cpp`). The stall speed is the effective one, including flaps and bank. From approach speed upward nothing changes; in slow flight near the stall the controls answer noticeably more slowly. On the wheels, taxi steering and rotation keep their own models.

Bank after 1 s of full aileron at a held airspeed, before → after:

| Aircraft | 1.05 × stall | 1.3 × stall | Cruise |
| --- | --- | --- | --- |
| Mira T2 | 27.4° → 17.7° | 27.4° → 26.8° | 27.4° (unchanged) |
| 737 | 19.8° → 12.9° | 19.8° → 19.7° | 19.8° (unchanged) |
| Silex A3 | 171° → 123° | 171° (unchanged) | 171° (unchanged) |
| Rava R6 | 74.5° → 44.5° | 74.5° → 61.4° | 74.5° (unchanged) |

The Rava R6 loses some authority even at 1.3 × stall because banking raises its effective stall speed (the existing banked-stall model). In the browser (WebAssembly engine, Mira T2), 1 s of D rolled 24.9° at 99 kt and 4.9° at 53 kt. The slow sample includes the stall it entered during that second, not only the weaker controls. `tests/control-authority.test.js` covers the law, unchanged cruise and slower near-stall response for every fixed-wing type, and untouched ground steering, on both engines.

## Rudder rolls the aircraft (dihedral effect)

Yawing makes the outer wing meet the air faster and at a higher angle, so a conventional aircraft now rolls into the yaw: the bank changes by `RUDDER_ROLL` (0.6) × the rudder's yaw each step, in the air only (`src/handling.js`, applied in `stepFixedWing` and mirrored in `native/engine.cpp`). Before, rudder alone swung the heading like a car with the wings dead level, and the turn stopped the instant the pedal was released. Now a held rudder banks the aircraft, the bank keeps turning it after release, and the existing self-levelling slowly winds it out. Aerobatic free-attitude types already rotate about their body axes and are unchanged; prop-torque yaw does not roll. On the wheels nothing changes.

Full rudder for 3 s at cruise, then 5 s released (before: 0° of bank throughout):

| Aircraft | Bank after 3 s | Heading after 3 s | Heading 5 s after release |
| --- | --- | --- | --- |
| Mira T2 | 16.5° | 34.5° → 39.3° | 35.3° → 51.5° |
| Brenta B6 | 21.1° | 44.1° → 51.4° | 45.1° → 69.4° |
| 737 | 8.7° | 18.2° → 19.1° | 18.8° → 22.1° |
| Merla D4 | 16.6° | 34.7° → 37.2° | 35.5° → 43.9° |

A short decrab tap (0.5 s) banks under 4°. In the browser (WebAssembly engine, Mira T2), holding E for 3 s banked it 13.6°, and 4 s after release it was still turning on 8.1°. `tests/rudder-roll.test.js` covers both directions for every conventional type, the turn continuing and levelling after release, the small decrab tap, and no bank on the runway, on both engines.

## Adverse yaw

Rolling on the ailerons alone now briefly swings the nose the wrong way: the down-going aileron's extra drag yaws the nose away from the roll, then the fin swings it back (`stepAdverseYaw` in `src/handling.js`, the new `state.adverseYaw`, mirrored in `native/engine.cpp`). Each step the ailerons' roll kicks the heading by −0.15 × that roll, scaled by the slow-flight share: full up to 1.3 × stall, then falling with (1.3 × stall ÷ airspeed)². The offset fades with a 1.5 s time constant and is given back to the heading, so it is a lag at roll entry, never a lasting heading change. Rudder into the roll (Q/E) reduces it. Conventional types only; free-attitude types, flight assist and the wheels are unaffected.

Full aileron for 1 s, then released (before: no wrong-way swing at all):

| Aircraft | Wrong-way swing at 1.3 × stall | Heading at 1 s, 1.3 × stall | Wrong-way swing at cruise |
| --- | --- | --- | --- |
| Mira T2 | −0.77° | 3.6° → 0.5° | −0.19° |
| Brenta B6 | −0.69° | 5.2° → 1.7° | −0.13° |
| 737 | −1.35° | 0.9° → −1.3° | −0.44° |
| Varen G18 | −0.29° | 2.3° → 0.6° | −0.10° |

The crosswind-cue test pilot banks without coordinating rudder, so its touchdown tolerance in `tests/crosswind-practice.test.js` was widened from 6 m to 6.5 m (it measured 6.03 m). In the browser (WebAssembly engine, Mira T2 on approach at 33 m/s), 1 s of D built a −1.9° offset and held the heading change to +0.95° at 1.5 s; the offset then faded (−0.7° at 3 s, −0.26° at 4.5 s) as the turn developed. `tests/adverse-yaw.test.js` covers the law, the wrong-way swing at approach speed for every conventional type, the smaller swing at cruise, the fade, coordinated rudder and the free types, on both engines.

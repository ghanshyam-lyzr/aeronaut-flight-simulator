# Tyre smoke and skid dust

**Surfaces (added later):** what comes off the wheels depends on what they meet. `contactSurface(x, z)` says 'paved' on a hard runway with its overrun and shoulders, or on a paved field's apron; 'water' below the lake level; otherwise 'soft'. Then:

- **Pavement:** wheels make grey-white tyre smoke that rises and is carried along; skids raise light grey grit.
- **Grass, dirt and grass strips such as Sorre Meadow:** tan dust that stays low, spreads wide and hangs back instead of rising.
- **Water:** low white spray.

`aeronaut.getTouchdown().smokeLook` reports the last burst's look.

![Debug render 0.6 s after contact: tyre smoke on pavement, tan dust on grass, grey grit from skids on pavement](tyre-smoke/looks.png)

Each touchdown now raises a burst of soft smoke from the main wheels as the tyres spin up, and a helicopter's skids kick up a little tan dust. A fast or firm arrival smokes more than a slow, gentle one. The puffs come off both main wheels, drift on a little, slow down, rise, grow and fade over 1.3–2.6 seconds. The aircraft rolls away and leaves them behind on the runway.

## How it works

`src/tyre-smoke.js` turns a touchdown record from `src/touchdown.js` (sink rate, ground speed and contact type) into a deterministic burst, `smokeBurst()`:

- **How much:** wheels smoke mostly with ground speed (spin-up) and partly with sink. Skids raise dust from the impact alone. That gives 6–26 puffs, and Performance quality releases 40% of them (at least 3).
- **Where:** both main wheels, spread by the airframe's size (`cameraScale`), just aft of the centre of gravity, on the ground under each puff.
- **Motion:** each puff keeps 30–50% of the ground speed and loses it to drag (smoke only, not dust). It rises at 0.5–1.4 m/s and grows with the square root of its age.

All 64 pooled puffs are one instanced draw of camera-facing quads, moved entirely in the vertex shader on the flight clock. A burst costs no per-frame JavaScript, freezes when the flight is paused and clears when a new flight starts. The mesh is hidden whenever no puff is alive, so normal flight draws nothing extra. The puffs take the scene's alpine haze like everything else.

It is presentation only: it never changes the flight, touchdown thresholds or scoring. `aeronaut.getTouchdown().smoke` reports whether smoke is currently drawn.

## Verified

- `tests/tyre-smoke.test.js` checks that faster or firmer contacts make more smoke, that puffs leave both wheels aft of the centre with bounded lives, that skids make dust, that Performance releases fewer puffs, and that a burst is deterministic.
- In Chromium (SwiftShader), a Mira T2 flown from an approach start onto Alpine Field reported a gentle touchdown (1.6 m/s sink, 19 m/s), drew the burst and showed no console or shader errors.

![Tyre smoke at a Mira T2 touchdown](tyre-smoke/trainer-chase.png)

## Rotor downwash

A helicopter hovering low now blows the surface away beneath it, continuously for as long as it hovers: tan dust from grass and dirt, grey grit from pavement, white spray from the lake. Puffs leave a ring under the rotor, fly outward at 10–30 m/s, slow and spread.

- **Strength** (`downwashStrength()`): full within 1.5 rotor radii of the surface, fading out by 4 radii (about 22 m for the light helicopter), and scaled by the lift the rotor is making. A helicopter idling on the ground or high above blows nothing. Rotor radius is 5.5 m × the type's size (`rotorRadius()`).
- **Puffs** (`downwashPuffs()`): up to 8 every 0.12 s of flight time, 40% of that on Performance quality. They share the touchdown smoke's single instanced draw, whose pool grew from 64 to 112 puffs. They sit clear of raised runway decks so none is cut flat by the pavement.
- `aeronaut.getTouchdown().downwash` reports the current strength.

The helicopter's approach start, hovering about 12 m over the Alpine Field aim point (strength 0.52):

![Downwash grit on the runway, orbit view](tyre-smoke/downwash-orbit.png)
![Chase view at golden hour](tyre-smoke/downwash-chase.png)

## Skimming spray

Fly a fixed-wing aircraft a few metres over the lake or the sea and it now whips white spray off the surface behind it, thrown out to either side.

- **Strength** (`skimStrength()`): full within 1.5 m × the type's size of the water, fading out by 6 m × its size, and only at flying speed (from 15 m/s, full by 40 m/s). Bigger aircraft throw spray from higher up. Over land, on the ground and for rotorcraft (which have their own downwash spray) there is none.
- **Puffs** (`skimPuffs()`): up to 6 every 0.1 s of flight time (40% on Performance), 1–6 m × size behind the aircraft. They are spread across a span of 4 m × size either side and thrown outward, sharing the same single draw and pool as the touchdown smoke.
- `aeronaut.getTouchdown().skim` reports the current strength.

Debug renders of the real world and models on a synthetic 45 m/s pass over Lake Azure:

![Mira T2 skimming at 1.2 m, side view](tyre-smoke/skim-side.png)
![Vela J8 at 2 m, chase view](tyre-smoke/skim-jet-chase.png)

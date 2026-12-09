# Failures and systems

Aeronaut now has aircraft systems that can fail. A **systems card** sits at the top right of the cockpit. It shows the
fuel left and the endurance at the current power, and it has buttons to fail the engine or the flaps now, or to arm a
**random** failure that happens within two minutes.

![After: engine failure with the master caution, checklist, glide ring and ENG FAIL on the PFD](failures/after.png)

## What fails

| Failure | Cause | Effect |
| --- | --- | --- |
| Engine | button, random, or **fuel exhaustion** | The throttle is held at idle whatever the pilot or autothrottle asks, so the engine spools down and the aircraft glides. |
| Flaps | button or random | The flap lever is jammed where it is (`Flaps jammed` toast). |

Fuel burns with engine power. Idle burns a fifth of the cruise rate and full power about 1.6×. Each type has its own
endurance, for example 4.5 h for the trainer, 6 h for the 737-class airliner and 1.5 h for the fighter. When the tanks
run dry, the engine stops.

## The procedure

On a failure, the card turns into a flashing red **master caution** followed by a checklist. Each item ticks itself
as you do it:

1. Pitch for best glide (the speed is shown, about 1.3× the landing speed).
2. Turn towards a field inside the green ring. The card names the nearest airfield you can reach.
3. Throttle idle; fuel and ignition checked.
4. Attempt a restart. It takes 8 s and succeeds only if fuel remains.
5. Gear down and flaps for landing once the landing is assured.

A jammed flap gets its own flapless-landing checklist. **Clear failure** resets the systems but keeps the fuel state.

## One engine out (twins and quads)

Multi-engine types fail **one engine at a time**: the card has an **Eng 1 … Eng 4** button for each engine, and
**All** for a total failure. A random failure on a multi-engine type takes one engine. Engines are numbered from the left.

![One engine out on the 737: ENG 1 FAIL on the PFD, engine bars, and the engine-out checklist](engine-out/after.png)

- **Thrust:** the throttle lever still moves, but only the live engines' share turns into thrust. On a twin with
  the lever at 72%, thrust is 36%. The autothrottle pushes the lever to full.
- **Asymmetric thrust:** live engines off the centreline yaw the nose towards the dead engine. Hands-off, a 737 with
  engine 1 out turns about 17° left in 30 s. Rudder toward the live engine holds it straight, and the autopilot holds
  the heading by banking a few degrees toward the live engine. Engines closer to the fuselage (the bizjet, the
  regional jet, the interceptor) yaw less, and the **push-pull twin** has centreline engines, so it does not yaw.
- **Engine bars** on the card show each engine's power, with a dead engine in red as `FAIL`. The PFD shows
  `ENG 1 FAIL`.
- **Engine-out checklist:** identify the dead engine, rudder toward the live engine, power up, fly blue line (about
  1.4× the landing speed), attempt a restart, then land at the nearest suitable field.
- **Engine-out start:** `?start=engine-out` (every engine) or `?start=engine-out&engine=1` (one engine), and
  `aeronaut.engineOut(1)` / `aeronaut.failEngine(0)` from script.
- **Landing verdict:** touching down without full power reports a dead-stick or engine-out landing at the field, or
  off-field.

## Power, the attitude gyro and low fuel

![Gyro failure and low fuel on the 737: the PFD horizon has drifted 28° while the aircraft flies level](power-gyro/after.png)

- **Alternator** failure: the avionics run on the battery for 2 minutes. The PFD counts it down (`BATT 1:45`), and the
  card's checklist says to shed load and get ready to fly by the view. When the battery is flat, the PFD and ND go dark
  (`NO POWER`), the autopilot and autothrottle drop out, and they cannot be engaged again.
- **Gyro** failure: the attitude display starts to **drift** away from the truth, up to 40° in bank and 12° in pitch,
  while the aircraft itself flies on unchanged. It fails silently, as a real gyro does. Once the error passes 6°, the
  cross-check raises a red **ATT** flag over the display, the flight director bars are removed, and a checklist
  appears: cover it, fly by the horizon outside, stay out of cloud.
- **Low fuel:** below 10%, an amber `LOW FUEL` caution appears on the PFD and the card, with a diversion to the nearest
  field. The PFD shows the fuel quantity (`FUEL 64%`) under the speed tape at all times.
- **Random** failures can now also take the alternator or the gyro. The failure buttons fold away under
  **Failures ›** on the card.
- Scripting: `aeronaut.failSystem('electrical' | 'attitude' | 'flaps' | 'engine')` and `aeronaut.setFuel(0.08)`.

## On the displays

- **PFD:** a red `ENG FAIL` annunciator (`RESTART` while restarting) or an amber `FLAPS`.
- **ND:** with the engine out, a dashed green **glide ring** shows how far the aircraft can glide from its height above
  the ground at its type's best glide ratio, from 7:1 for the ultralight to 19:1 for the motorglider. Airfields inside
  the ring turn green, and the range scale zooms out to fit the ring.

## How it works

`src/systems.js` works at the input level, like the autopilot. A failed engine replaces the throttle input with idle
before `FlightController.update`, so the native (WASM) and JS flight engines behave identically and the flight model
is untouched. On a helicopter, idle power also lowers the collective, so the rotorcraft autorotates.

Scripting: `aeronaut.failEngine()` and `aeronaut.getSystems()`.

![Before: the same view without systems](failures/before.png)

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

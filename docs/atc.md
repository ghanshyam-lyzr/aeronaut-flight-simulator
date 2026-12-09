# The tower on the radio

Every field has a tower that talks the pilot through departure, arrival and landing in text, warns of the circuit
aircraft and the hub's airliners nearby, and lets their own clearances be overheard on frequency. The radio panel
sits under the glareshield; the latest line is bright, older lines fade.

![Before: the runway at Alpine Field, nothing on the radio](atc/before-runway-1280.png)
![After: on final at Alpine Field, cleared to land](atc/after-final-1280.png)

## Where it lives

| File | What |
| --- | --- |
| `src/atc.js` | `AirTraffic`: the phase machine (parked, departure, en route, arrival, final, landed), callsigns, frequencies, position reports, traffic advisories, overheard calls, and `routePhase` for the circuit and hub routes. No DOM. |
| `src/main.js` | Feeds it the flight state, the wind and the other aircraft (the circuit aircraft of every field within 20 km and the hub's airliners), and draws the radio panel. |
| `tests/atc.test.js` | A whole flight scripted through the radio, a go-around, a reset, advisories and overheard calls, and the phases of the circuit and hub routes. |

## What is said

- **Callsign**: the aircraft's name and the last three characters of its registration, spoken: the Brenta B6
  (A-BB06) is *Brenta Bravo Zero Six*, *Bravo Zero Six* after first contact.
- **Ready for departure**: stationary at a field for two seconds, or opening the throttle on it: *Alpine Tower,
  Mira Tango Zero Two, high-wing trainer, ready for departure runway 36.* The tower answers with the wind and
  *cleared for take-off*.
- **Airborne**: *contact Departure 124.xx, good day*; the pilot reports climbing; eight kilometres out, *leaving the
  zone, radar service terminated, squawk VFR, frequency change approved.*
- **Inbound**: within 12 km of a field and below 1,500 m above the ground: a position report (*5 miles west,
  3,500 ft, inbound for landing*); the tower gives the wind, the runway nearer the aircraft's heading and which
  downwind to join, *report final*.
- **Final**: lined up within 20° inside 6 km: *final runway 14* and *cleared to land, wind …*. On the ground:
  *welcome to …, taxi to the apron, monitor ground 121.xx.* Climbing away from a final is a *going around*, with
  *climb runway heading, report downwind*, and no new final call for 45 seconds.
- **Traffic**: the nearest other aircraft within 2.5 km and 300 m, at most every 25 seconds: *traffic, Mira T2
  downwind runway 36, 2 o'clock, one mile, same altitude*; the pilot answers *traffic in sight*.
- **Overheard**: the circuit aircraft within 8 km and the airliners within 15 km of Calmeterre call their own
  downwind, final, landing and take-off clearances as each phase begins.
- Frequencies come from the field's identifier (tower 118–127 MHz, ground 121.6–121.95, departure 124–127), so
  the same field always has the same ones.

## Transmit, taxi and hold short (milestone 2)

- **The pilot makes the calls.** A call that is due waits in the panel as a pulsing *Transmit* row with its text;
  **X** or the button sends it and the tower answers. Ready for departure, inbound and final are the pilot's to
  make; the departure climb report, *traffic in sight* and a go-around go out by themselves. Take off without
  calling and the tower notices (*you departed without a clearance!*); land without calling final and the welcome
  becomes a telling-off. `window.aeronaut.setRadioAuto(true)` sends every call at once.
- **From the stand.** Explore's *Taxi out from the stand* (or `?start=stand`) parks the aircraft on the apron facing
  the taxi lane. The first call goes to *Ground* for taxi; the clearance names the holding point and the runway
  the field's circuit uses, and the route is drawn on the ground (`src/taxi-guide.js`): chartreuse studs along the
  taxi lane, a yellow hold-short bar, an ivory stub onto the centreline. Taxiing before the clearance, or rolling
  onto the runway before take-off clearance, is called out. At the holding point the ready call is prompted; the
  guide disappears with the take-off clearance.
- **Hold short.** When the field's circuit aircraft is on final, landing or rolling, the ready call is answered
  with *hold position, traffic final runway 36*; the clearance follows by itself once the runway is free, and
  rolling anyway earns *hold position! Traffic on the runway.*

![At the stand: the taxi route and the prompt](atc/after-stand-1280.png)
![Taxi clearance given](atc/after-taxi-1280.png)

## The panel

Under the glareshield between the tapes, centred: the station (*ALPINE TOWER 126.775*), the phase, and the last four calls. The pilot's
calls are blue-labelled, the tower's chartreuse when latest, overheard traffic in italics. The radio button in the
right-hand tools turns it off and on (kept on this browser); the H key hides it with the other panels. The flight
clock drives the replies, so a paused flight pauses the tower. Narrow screens move it above the instruments; phones
have no room for it.

`window.aeronaut.getRadio()` returns the phase, station, log and the traffic in earshot.

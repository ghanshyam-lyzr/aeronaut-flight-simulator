# Flight model 2.0: flying from forces

Under **Realistic performance**, four aircraft now fly from forces instead of the speed law: the **Mira T2**
(Cessna 172S class), the **Vela J8** (Citation CJ3), the **737-800** and the **Arolla F7** (F-16C). Their airspeed is

$$\dot V = \frac{T(V) - D(V)}{m} - g\sin\theta$$

with drag from the lift the weight and bank demand plus the airframe's own:

$$D = \tfrac12\rho V^2 S\left(C_{D0} + k\,C_L^2 + \Delta C_{D,\text{flaps}} + \Delta C_{D,\text{gear}} + C_{D,\text{wave}}\right), \qquad C_L = \frac{mg}{\tfrac12\rho V^2 S\cos\phi}, \qquad k = \frac{1}{\pi A e}$$

- **Thrust:** a propeller delivers $\eta P/V$, up to its static thrust; a jet's thrust is constant at a setting, plus
  the afterburner. Both thin with the air ($\rho = 1.225\,e^{-h/8500}$).
- **Wave drag** past the critical Mach (0.6–0.9 by type) is the transonic wall: the fighter tops out near 716 kt low
  down instead of 1,147.
- **Calibrated to the published climb:** the propeller's efficiency or the jet's thrust is solved so that the best
  climb (excess power over weight at Vy) matches the class's figure: 730 ft/min, 4,000, 3,000, and about 47,500 for the fighter.

What you feel:

- **Turns cost speed.** A 50° turn at the same power bleeds airspeed (induced drag).
- **Climbs trade it, dives gain it.** A zoom climb at idle loses ~46 kt in 10 s.
- **Thin air.** The trainer's best climb at 10,000 ft is under 60% of its sea-level climb.
- The PFD's **speed trend** arrow shows where the airspeed will be in 10 s.

![The Mira T2's flight-test card: thrust and drag across its speeds, Vx, Vy and top speed, and its airframe](flight-model/after.png)

## The flight-test card

In the showroom, a force-modelled aircraft shows its **flight-test card** (realistic mode):

- the **thrust-available and drag curves** against airspeed, with the excess thrust between them shaded (that is the
  climb);
- **Vx** (steepest climb), **Vy** (fastest climb) and the **top speed** where the curves cross;
- its weight, wing loading, engine, **best L/D**, climb and **service ceiling** (where the best climb falls to
  100 ft/min).

| | Mira T2 | Vela J8 | 737-800 | Arolla F7 |
| --- | --- | --- | --- | --- |
| Best L/D | 11.8 | 15.5 | 15.7 | 10.1 |
| Vx / Vy | 56 / 58 kt | 141 / 239 kt | 205 / 294 kt | 248 / 601 kt |
| Top speed (sea level) | 114 kt | 402 kt | 481 kt | 653 kt |
| Ceiling | 12,800 ft | 38,500 ft | 28,100 ft | 63,200 ft |

## The whole fleet (milestone 2)

![The Strale W4 (P-51D class) on forces: 1,636 hp, best L/D 15, Vy 119 kt, top speed 298 kt low down](flight-model-fleet/after.png)

Every powered fixed-wing aircraft now flies from forces in realistic mode, each as its real-world class:

- **Light aircraft:** Super Cub, Stearman, Aerolite, Icon A5, HK36, Long-EZ.
- **Aerobatic and racing:** Extra 300L, the Reno racer, P-51D.
- **Utility, twins and commuters:** Caravan, Skymaster, Baron, Dash 8-100, C-130.
- **Jets:** BAe 146, E170, 787-8, Hawk, F-15C.

Each is calibrated to its published climb and flown within 10% of the force model's best climb at the altitude it reaches (tested).

The **gyro** (a rotor wing) keeps the calibrated speed law.

The **Sylph S15** sailplane flies on drag alone once off tow. The tow rope is its only thrust. Its card is a **glide
polar**: best L/D 32 at 54 kt, minimum sink 0.75 m/s at 40 kt, and 32 km from 1,000 m. Flown hands-off at best-glide
speed, it glides at better than 18:1 (tested).

![The Sylph S15's glide polar](flight-model-fleet/glide-polar.png)

## How it works

`src/flight.js` `forces()` and `forceSpeed()` are mirrored in `native/engine.cpp`, and the 11 new parameters cross
the WASM bridge (`src/wasm/schema.js`). Both engines fly identical numbers (tested). The types' data lives in
`src/performance.js` `FORCE_TYPES`. It is applied in realistic mode only and removed in classic, which flies exactly as
before.

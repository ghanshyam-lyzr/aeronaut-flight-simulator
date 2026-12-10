# Per-aircraft performance

Every powered fixed-wing aircraft now climbs like the real-world class it stands for, checked against published figures.
This is `src/performance.js`.

![The showroom's Mira T2 now lists its climb rate: 730 ft/min, a Cessna 172S's](performance/after.png)

## What was wrong

Measured by flying the model at full power and sweeping the pitch, the classic climbs were nearly uniform and far too
strong:

| Type | Class | Classic climb | Published |
| --- | --- | --- | --- |
| Mira T2 | Cessna 172S | 5,010 ft/min | 730 ft/min |
| Brenta B6 | Piper Super Cub | 4,990 | 1,000 |
| Alba B2 | Boeing Stearman | 4,880 | 840 |
| Boeing 737-800 | 737-800 | 8,190 | 3,000 |
| Vela J8 | Citation CJ3 | 9,150 | 4,000 |
| Strale W4 | P-51D | 19,690 | 3,200 |

A trainer climbed faster than a real airliner, and a trainer, a 737 and a business jet felt the same at full power.

## How it is fixed

The model's speed law makes the best climb an analytic function of a type's parameters:

$$V = T - C\sin\theta, \qquad \dot h = V\sin\theta$$

where $T$ is the full-power speed target and $C$ is `climbDrag`. The climb $\dot h$ peaks at $\sin\theta = T/2C$,
unless the climb floor ($1.2\,V_s$) or the pitch limit comes first.

`solveClimbDrag` finds the `climbDrag` that makes that best climb equal the class's published figure. Flying the result
lands within 15% for all 22 calibrated types, on both flight engines (tested). For example, the trainer now climbs at
730 ft/min at 66 kt and 6°, and the 737 at 3,000 ft/min at 157 kt.

The fighters are shown but not calibrated: the speed law would need a nearly dragless vertical climb to reach an F-16's
50,000 ft/min, and the model already gives them 33,000–36,000.

## Roll rates

Each class also has a published maximum roll rate at cruise. The model's steady roll rate at full aileron is the type's
`rollRate`, so realistic mode sets it to the published figure directly (flown within 10% for every non-aerobatic type,
on both engines). Some examples:

| Type | Class | Classic | Published |
| --- | --- | --- | --- |
| Boeing 737-800 | 737-800 | 29°/s | 20°/s |
| Aven W280 | 787-8 | 23 | 15 |
| Mira T2 | Cessna 172S | 36 | 45 |
| Arolla F7 | F-16C | 183 | 270 |
| Silex A3 | Extra 300L | 218 | 400 |

Airliners now roll with weight, and aerobatic aircraft and fighters snap.

## The speed tape knows the aircraft

![The 737's PFD speed tape at 150 kt: red below the stall, amber to 1.2 Vs, and a green Vy at its best-climb speed](speed-tape/after.png)

The PFD's speed tape now carries each type's own speeds:

- a **red band** below the stall speed at the current flap setting;
- an **amber band** up to 1.2 × the stall speed;
- a green **Vy** mark at the best-climb speed the model flies (with the flaps up, in powered aircraft).

The **showroom** gains a **Roll rate** spec beside the climb rate.

## Realistic and classic

**Settings → Realistic performance** (on by default) applies the calibration to the whole fleet. Turned off, the
classic, livelier climbs come back exactly as they were. The world's missions were designed around the classic climbs,
so a pilot who wants them can have them.

The values cross the WASM bridge with the other parameters, so the native and JS engines fly whichever is set.

## Also

- **Autopilot:** V/S and ALT changes never ask for more than 80% of the climb the aircraft has at its current power,
  so a realistic trainer climbs about 580 ft/min on the autopilot instead of stalling at 1,500.
- **Showroom:** a **Climb rate** spec beside cruise, top and stall speed shows the climb the model flies: the
  published figure in realistic mode.

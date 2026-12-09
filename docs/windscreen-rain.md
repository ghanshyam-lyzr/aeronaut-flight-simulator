# Rain on the windscreen

In the cockpit view under an overcast sky, rain now gathers on the windscreen. Parked or taxiing slowly, round beads form, sit and dry. Flying, the airflow stretches the drops into streaks and drives them up and out across the glass, more so the faster you go (fully from 70 m/s, `flowStrength()`). Each drop catches a bright crescent of sky. Other weathers, other views and Performance quality are dry.

## How it works

`src/windscreen-rain.js` hangs one quad in front of the camera at 6 m, sized each frame to fill the view. Every cockpit model reaches at most 5.2 m ahead of the eye (the Cervin P6; most stay within 2.7 m), so the quad is behind all of them. It is depth-tested, so the instrument panel, frames and pillars hide the drops: only the view through the glass gets wet. The drops are drawn in the fragment shader from two layers of hashed cells, each holding at most one drop with its own size, life and pace. At speed the cells scroll along the airflow and each drop stretches along it.

## Cost and quality presets

- **Performance (low):** off.
- **Balanced and High:** one extra transparent draw, only in the cockpit view under overcast. It costs a few dozen ALU operations per covered pixel and no textures.

## Pictures (overcast, cockpit view)

No rain was drawn on the glass before this change.

![Mira T2 in flight: streaks driven up and out](windscreen-rain/trainer-flying.png)
![Mira T2 parked on the runway: beads on the glass (captured before drops were made slightly smaller)](windscreen-rain/trainer-parked.png)
![Vela J8 at 194 kt](windscreen-rain/jet-flying.png)

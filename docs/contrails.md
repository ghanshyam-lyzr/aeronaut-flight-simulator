# Contrails

High up, the jets now draw long white condensation trails from their engines: the Vela J8, both fighters, the airliner, the regional jet and the widebody. A trail forms a few metres behind each exhaust, widens and softens as it ages, drifts with the wind and fades after about half a minute. Turns leave curved trails. Seen from below against the sky they are the familiar double white line.

## When they form

Below 3,000 m nothing forms, so takeoffs, approaches and valley flying never trail. Trails thicken to full strength by 3,900 m, just above the clouds (the world's scale is compressed, so the contrail level sits at the cloud tops rather than at airliner cruise height). Idle engines make a thinner trail than full power (`contrailStrength()`).

## How it works

`src/contrails.js` samples each exhaust's world position ten times a second of flight time, using the engine positions in each model's frame (`EXHAUSTS`). Each engine's trail is a camera-facing ribbon through its last 36 s of samples. All trails share one draw, and the ribbon geometry is rewritten only when a sample is added. Age, widening (2.4 m + 0.75 m/s), wind drift and fading happen in the vertex shader. Trails freeze with the flight, and clear on a reset or a new aircraft. `aeronaut.getContrails()` reports whether any are drawn.

## Cost and quality presets

- **Performance (low):** off.
- **Balanced and High:** nothing below the contrail level, where the mesh is hidden. Above it: one transparent draw of up to 1,440 triangles, plus a few thousand floats rewritten 10 times a second.

## Pictures

Debug renders of the real world and airliner model on a synthetic 24 s left turn at 4,400 m (the game's starts are far below the contrail level, and climbing there takes minutes):

![From below: two trails against the sky](contrails/airliner-below.png)
![Chase view: the trail streams back over the peaks](contrails/airliner-chase.png)

## Wingtip vapour

In a hard pull, every fixed-wing aircraft now streams thin white vapour trails from its wingtips, as low pressure in each tip vortex condenses the air. They vanish within about two seconds.

- **When** (`vapourStrength()`): from 2.4 g, full by 4.2 g, at 45 m/s and faster, at any altitude. Humid air vapours most readily: overcast 1, golden hour 0.85, clear 0.65.
- **Where** (`wingtips()`): each tip is the middle of the model's outermost vertices on its side, found once per aircraft. So every model, including future ones, trails from its real tips. Rotorcraft have none.
- **How:** two more ribbons in the contrails draw, using a fourth `trailPoint` component (kind) for their own life (2.4 s), width (0.45 m + 0.5 m/s) and a quicker fade-in. Between samples the newest point of each forming trail, contrail or vapour, now rides on its engine or tip. Before, a trail could start up to one sample (0.1 s, about 15 m at 150 m/s) behind. Only those few vertices are re-uploaded each frame. A trail that stops and starts again no longer draws a streak back to where it stopped.
- `aeronaut.getContrails().vapour` reports the current strength.

Debug renders of the real models in a synthetic 5 g turn at 1,500 m, below the contrail level, so only tip vapour shows. The fighter is under overcast; the Vela J8 is at golden hour.

![Fighter: vapour from both wingtips](contrails/vapour-fighter.png)
![Vela J8 at golden hour](contrails/vapour-jet.png)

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

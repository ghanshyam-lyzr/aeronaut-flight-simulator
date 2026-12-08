# Road contact with terrain triangles

The road ribbons sample `groundHeight + 1.1 m` at their edges. The terrain seen
by the renderer is a piecewise triangular mesh, which can lie above or below
that continuous height function between its samples. Raising the road's vertices
above `groundHeight` does not ensure that its triangles clear the terrain.

`scripts/audit-road-terrain.js` checks this using the actual `buildVillages` road
mesh, `tileGeometry` Float32 vertices and the same `tileIndices` builder used by
the renderer. The only changes to runtime source expose those existing builders;
their bodies and the rendered scenery are unchanged.

Run from the repository root:

```sh
node scripts/audit-road-terrain.js
node --import ./tests/init-wasm.js scripts/audit-road-terrain.js
```

Each command prints JSON and exits **1** when any road triangle lies more than
1 mm below terrain at an overlap point, or **0** when none does. An exception
indicates incomplete or invalid evidence. These are diagnostics of the existing
world, not passing full-world CI gates. CI tests the geometric checker against
analytic fixtures, independent Three ray intersections and actual mesh planes.

## Method

For each indexed road triangle, the audit clips its XZ footprint against each
overlapping terrain triangle. The height difference between two triangles is
affine over their intersection, so its extrema occur at the intersection
polygon's vertices. This includes edge crossings; checking only road vertices
or a fixed set of sample points can miss them.

The clipping calculations use double precision over the stored Float32 geometry.
Overlaps smaller than 0.0000000001 square metres are ignored as numerical slivers;
nonfinite vertices and degenerate horizontal projections are rejected.

The audit evaluates detail steps 1, 2 and 4 separately. These are alternative
per-tile detail configurations, not a claim that the entire world uses one
detail level in a single frame. It verifies that compact coarse tiles and full
tiles' stride-4 surface vertices match exactly. It also checks that the summed
terrain overlap area covers each road triangle within 0.001 square metres.
Terrain skirts are excluded because this measures contact with the top surface.

The cell lookup follows the current row-major index layout, with neighboring
cells included to cover Float32 rounding. If the topology or mesh hierarchy
changes, update the lookup and road selector. Coverage mismatches throw instead
of silently accepting missing triangles. The diagnostic builds villages without
the earlier forest; house RNG changes, but the road construction consumes no RNG.

## Recorded finding

On source `0653a8b`, JavaScript and WebAssembly produced identical geometry
reports apart from their backend labels. All 8,724 indexed road triangles were
covered at each detail level across 57 terrain tiles.

- Step 1: 730 triangles have some buried area; minimum clearance about -45.26 m.
- Step 2: 1,949 triangles have some buried area; minimum clearance about -46.63 m.
- Step 4: 3,118 triangles have some buried area; minimum clearance about -157.93 m.

These count indexed triangles with any penetration, not distinct road sections
or visible defects. Positive clearance also varies; the maximum is about
43.58 m, 75.18 m and 195.02 m respectively. Positive clearance is reported
without inventing a floating-road acceptance threshold.

The worst step-1 overlap is near `x = -2453.846`, `z = -48969.860`: road height
about 1408.93 m, terrain about 1454.20 m. The
[recorded reports](measurements/road-terrain.json) retain the commands, exit codes,
overlap coordinates and actual road/terrain triangle vertices for reproduction.
The largest per-triangle coverage area error was below 0.000000001 square metres.

## Limits and next validation

This measures CPU geometry, not rendered pixels, fog, occlusion, shadows,
distance visibility, motion or rendering cost. No browser-verified camera or
visible road artifact is claimed. The required previews skill was absent during
this investigation, so a scene correction remains parked separately.

Before changing road geometry, reproduce the recorded locations in the browser
and capture matched before/after approaches, including cockpit/exterior motion,
phone viewports and relevant low/high quality modes. A fix must account for
changing terrain detail and retain the frame budget; simply adding more road
samples against `groundHeight` does not address the mesh/function mismatch.

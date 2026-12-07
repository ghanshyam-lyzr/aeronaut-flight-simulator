# Mixed-detail terrain boundary audit

Terrain tiles hang a two-sided vertical skirt below each edge to cover differences between neighboring detail levels. The current skirt runs from one metre below the sampled surface to 160 metres below it. This covers a 159-metre separation between the two edge curves, but the generated terrain can differ by more than that.

`scripts/audit-terrain-seams.js` makes this assumption testable without a browser. It builds every full and coarse tile using the actual `tileGeometry` path, retains the surface and both skirt rings, and compares the vertical curtain intervals at each finer edge vertex. Interpolation uses the stored Float32 world coordinates, rather than assuming equally spaced rounded vertices. Between shared knots the interval endpoints are linear, so a maximum separation must occur at a knot.

Run from the repository root:

```sh
node scripts/audit-terrain-seams.js
node --import ./tests/init-wasm.js scripts/audit-terrain-seams.js
```

Both commands print JSON and exit **1** when any curtain coverage is missing, or **0** when all audited intervals overlap within the explicit 1 mm tolerance. An exception means the geometry/evidence could not be analyzed. These are diagnostic commands; the full-world check is not added as a passing CI gate while the existing terrain fails it. Normal CI tests the checker with covered and uncovered synthetic profiles, changed skirt depths, nonuniform vertex coordinates, malformed evidence and real neighboring tile grids.

## Recorded finding

On source `0279c28`, the JavaScript and WebAssembly backends produced identical reports across all 480 interior tile boundaries. Both orientations are tested: either neighbor can have the finer detail.

- Detail 1 versus 2: 100 uncovered knot observations across the two orientations; the largest vertical interval gap is about 135.77 m.
- Detail 2 versus 4: 1,156 uncovered knot observations across the two orientations; the largest gap is about 333.86 m. These are knot observations, not counts of distinct holes or visible artifacts.
- The worst 2/4 case is at the boundary `x = -35200`, near `z = -19123.076`. The finer surface is about 5107.78 m high and the interpolated coarse surface about 4614.92 m. Their skirts do not meet on the boundary plane.

Detail 2/4 is the pair selected on either side of Balanced mode's terrain-detail threshold. A candidate reproduction position west of that boundary is `x = -51250`, `z = -19123.076`: the nearer tile's edge distance is below 16 km and the farther tile's is above it. This position is derived from the LOD rules, **not a browser-verified camera reproduction**. Altitude, camera direction, neighboring geometry and fog can all affect whether the uncovered region is visible.

The [complete recorded reports](measurements/terrain-seams.json) retain both backends, commands, exit codes and the actual surface/skirt coordinates at each worst case. The audit intentionally fails on this recorded terrain; it does not repair or certify it.

## Limits and next validation

This is a CPU geometry diagnostic, not a rasterization or visual-quality test. It checks adjacent detail pairs 1/2 and 2/4, including step 4's coarse copy, using the current terrain vertex layout and skirt-index construction. It does not validate triangle winding, mixed 1/4 transitions, shading normals, camera visibility, edge silhouettes, motion or rendering cost. If the terrain layout or index scheme changes, update the extractor with it.

Before changing skirt geometry, reproduce a visible failure with a suitable camera at the recorded location, capture a matched comparison, and check low/high quality, cockpit/exterior motion and rendering cost. Fresh browser validation was unavailable during this investigation because the required preview instructions were absent. No rendering source, skirt dimensions, frame work or graphics settings changed in this PR.

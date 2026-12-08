# Factory backlog

One item per line, exactly: `- [ ] ID | title | touches: path,path`. Mark `[x]` when merged. The planner keeps this file; `npm run factory -- next` reads it top to bottom.

- [ ] AIRPORT-MAP-01 | Show every airport on the navigation map, not only Alpine Field | touches: src/nav-map.js,docs/navigation-map.md,docs/airport-selection.md
- [ ] SETTINGS-01 | Keep pause and restart buttons visible when the instrument strip is hidden | touches: src/main.js,docs/customization-settings.md
- [ ] SETTINGS-02 | Persist orbit camera distance and angle in saved preferences | touches: src/settings.js,docs/customization-settings.md
- [ ] GFORCE-01 | Guard the G-force readout against sub-millisecond frame slices | touches: src/controls.js,docs/crosswind-practice.md
- [ ] TERRAIN-01 | Stop a terrain caution latching into a warning on a correct 3 degree final | touches: src/terrain-alert.js,docs/terrain-lookahead.md,docs/crosswind-practice.md
- [ ] FLEET-01 | Model per-engine thrust for the twin-engine interceptor | touches: src/interceptor.js,docs/fleet-variety-validation.md
- [ ] WORLD-01 | Apply a boundary rule so aircraft cannot fly past the rendered world edge | touches: src/world.js,docs/world-regions.md
- [ ] AIRPORT-DA-01 | Add density altitude to takeoff performance at high-elevation airports | touches: src/airports.js,docs/airport-network.md

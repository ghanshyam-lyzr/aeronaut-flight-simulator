# Aeronaut agent guide

Browser flight simulator: C++ WebAssembly physics/terrain, Three.js rendering, Vite. ESM throughout (`"type": "module"`). Sources in `src/`, tests in `tests/*.test.js`, measurement scripts in `scripts/`, per-feature notes in `docs/`.

## Commands
- `npm test` - `node --test tests/*.test.js` (62 tests fail on `main` without wasm init; add none).
- `npm run test:wasm` - same suite with the WebAssembly engine; CI runs it.
- `npm run build` - checks the checked-in wasm, then `vite build`.
- `npm run dev` - Vite on `0.0.0.0:5173`; start it with `forge serve`.
- `npm run factory -- status|next|brief|dispatch` - software factory CLI.

## Conventions
- Match the surrounding code; no new dependencies without need.
- Everything is generated in code: no external imagery, models or audio.
- Change behaviour with a test and update the matching `docs/*.md`.
- Small PRs from a branch off `main`, `gh pr create --base main`; never push to `main`.

## Software factory
Read `docs/factory/README.md` and your role brief in `docs/factory/roles/`. Work one backlog item (`docs/factory/backlog.md`), stay within its `touches:` paths, and never merge your own PR.

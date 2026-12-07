# Aircraft finder proposal

Status: isolated interaction proposal for review. This does not change the simulator's Explore dialog or bind any action to a real flight.

## Observed problem

At main `39b3e91`, Explore combines scenery, appearance, a 21-aircraft radio roster, airfield selection and activity launchers in one 490px dialog. At 1280 × 800 the roster begins 492px down the viewport; its own 320px scroll region competes with the dialog's scroll. Discovering a named aircraft requires scanning that ordered list. Activating a radio immediately saves the flight and starts another in the air (`src/main.js`, Explore and `setAircraft`). The warning explaining this is below the roster. This is an inspection finding, not a measured user-study result.

## Ideas considered

### Search and inspect — prototyped

A dedicated aircraft surface with a labelled search field, broad aircraft families, a compact result list and a details pane. Browsing only changes the inspected aircraft. An explicit switch action explains the consequence before confirming. This supports both a known name and browsing by type, while using the real fleet descriptions. Cost: one more confirmation to switch; filter vocabulary needs pilot feedback.

### Choose by flying intent

Begin with Learn, Tour, Carry and Aerobatics cards, then recommend a small subset. This could help first-time pilots without aircraft vocabulary. It needs curated recommendations and could hide the rest of the fleet or imply unsupported difficulty ratings. Defer until intent research supports the labels.

### Two-aircraft comparison

Let pilots pin two aircraft and compare approach configuration and handling guidance side by side. This could aid a deliberate choice but adds state, density and a difficult phone layout. Existing tuning is not a certified spec sheet. Defer until comparison is a demonstrated need.

The search-and-inspect idea is strongest for a small first experiment: it addresses the observed scan and accidental-switch problems without a recommendation system, a new aircraft renderer or changes to flight behavior.

## Visual derivation

1. Domain and user: curious simulator pilots need to find a familiar aircraft or safely explore an unfamiliar one while their current flight remains understandable.
2. Tone: precise aviation workbench, continuing the existing cinematic restraint; decorative spectacle would compete with fleet names and guidance.
3. Palette: keep Alpine Flight's custom neutral graphite, ivory and chartreuse rather than importing a preset; Charcoal & Ember's restrained surface hierarchy informs a slightly lifted detail pane, with no new accent or gradient.
4. Typography: keep the installed DM Sans 400/500/600 and Barlow Condensed 500; the sports/display preset informs compact condensed model names and numeric tuning, while prose stays in DM Sans at a readable measure.
5. Layout: adapt sidebar plus asymmetric workspace into a bounded 1060px surface, with a 370px result column and flexible details; at 700px it becomes one column with a bounded results scroller and details below.
6. Details: use 6px controls, one-pixel token borders, 44px targets, subdued selection fills and a strong focus ring; only quiet 160ms hover transitions remain, with reduced-motion support and no decorative animation.
7. Name: Fleet Finder, an exploratory extension of Alpine Flight; the project's approved styleguide stays unchanged.

## Prototype boundary and data

Open `/docs/concepts/aircraft-finder/` through `npm run dev`. The separate HTML entry imports only `FLEET` and local concept assets. No production entry imports it. It has no connection to `window.aeronaut`, settings, storage, flight history, rendering or the network. A reviewer banner outside the concept clearly marks this boundary. “Current aircraft” starts as the fleet's default Vela J8, and confirmed switches change only page-local state.

Names, categories, descriptions, help text, gear flags, approach targets and hover power come from the checked-in fleet. Approach speed is the existing configured m/s value converted to knots; it is labelled simulator tuning. No real-world capabilities or comparative handling scores are invented. Airfield suitability remains a future integration concern and is not implied by these filters.

## Interaction and accessibility contract

Search matches all words across name, type, badge and choice text, ignoring case and diacritics. Families compose with search; Clear filters resets both. A no-results state offers recovery and retains the current inspection so the switch action cannot silently target another aircraft. The result list uses native buttons with `aria-pressed`, all reachable by Tab; no custom radio or listbox keyboard contract is implied. A polite status announces counts and confirmed switches. Focus stays on a result while its detail updates; a “Read details” link provides a direct path past the list, especially on phones.

Inspecting, searching and filtering never changes the current aircraft. The switch action opens a native modal with an explicit flight-reset consequence, a safe Cancel default and an aircraft-named confirmation. Escape cancels and returns focus. If the inspected aircraft is already current, the action is disabled and says so. Phone layouts stack without horizontal overflow; title, search and family choices stay in normal flow, and the confirmation remains reachable in a short viewport. Focus rings, text labels and pressed semantics supplement color. No automatic scrolling or motion is required.

## Integration decision left to review

Approve or reject the discovery/switch workflow before wiring it into Explore. If approved, use the existing dialog, pause/focus and aircraft-switch boundaries rather than this prototype's page-local state. Confirm how activity cancellation is explained, preserve appearance and airfield access, and check gamepad/touch expectations. Do not merge this concept as a replacement application or treat mock switching as verified simulator behavior.

## Validation and captures

Recorded after implementation below. The baseline dialog was inspected in Chromium with only `renderer.render(scene,camera)` suppressed through a browser response override: headless SwiftShader stalled on the scenery pass, including at Performance quality. The shipped source was untouched, and the real DOM/dialog behavior was used. This limits the baseline to interface layout and interaction, not scenery rendering. The standalone concept needs no WebGL and is checked without that override.

### Recorded result

- Production `npm run build` passed, including the checked-in WASM checksum check. Vite retained its existing large-bundle advisory. The production build still uses its existing entry; this development-only concept is not bundled or linked into the simulator.
- The browser helper passed 39 behavior/layout checks. [Raw result](validation.json) lists every assertion and measured token contrast pair. Tested: multi-term search, family composition, empty recovery, keyboard inspection, cancellation/confirmation, focus restoration, page-local switching, unchanged storage, rotorcraft tuning, reduced motion and no page errors.
- Chromium screenshots were visually reviewed at 1600 × 900, 1280 × 800 and 390 × 844. Search is visible at all three sizes, desktop/laptop switch controls fit the first screen, and none has horizontal overflow. The short-phone confirmation was also measured at 390 × 500.
- The four sampled text/background token pairs meet 4.5:1; these measurements are not a complete accessibility audit. No physical touch device or screen reader was available. Keyboard testing does not establish those results.
- JavaScript syntax checks and `git diff --check` passed. The flight unit suite was not rerun: this proposal adds only standalone concept assets and has no production imports or flight changes.

### Reproduce

Start the repository's normal Vite development server and open `/docs/concepts/aircraft-finder/`. In an existing Node Playwright harness, call the exported helper with a Page:

```js
import { verify } from './docs/concepts/aircraft-finder/verify-browser.mjs';
await verify(page, 'http://localhost:5173');
```

It saves screenshots and `validation.json` beside itself and fails on the first unsuccessful assertion. It uses the existing fixed fleet at this proposal's base; update the explicit fleet-count expectations if aircraft are subsequently added. Playwright is a harness prerequisite, not a new product dependency. In this Alpha run the same function body was evaluated by the browser MCP, with the Node filesystem wrappers handled by orchestration; the returned result was saved unchanged.

The baseline can be repeated from main's Explore dialog at 1280 × 800. Its capture is cropped to the real dialog; the scenery draw override described above is needed in this headless environment and must not be mistaken for normal rendered flight validation.

### Captures

[Existing Explore, laptop (dialog crop)](screenshots/baseline-laptop.png)

![Aircraft inspection before switching, laptop](screenshots/finder-laptop.png)

[Desktop](screenshots/finder-desktop.png) · [Phone entry](screenshots/finder-phone.png) · [Phone details](screenshots/finder-phone-details.png) · [Phone confirmation](screenshots/finder-phone-confirmation.png) · [Phone empty state](screenshots/finder-phone-empty.png)

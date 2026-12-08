# Competitor research

Cumulative evidence and scoped opportunities for Aeronaut. Add substantive findings here; a new access date alone is not a research update. Source descriptions are documentation observations, not hands-on product tests. Recommendations are proposals, not shipped behavior or measured improvements.

## 2026-12-07 — Reviewing the last approach

### Audience and baseline

Compared against Aeronaut `main` at [`39b3e91d62d3d44acc95a54fc30492817d381c93`](https://github.com/ghanshyam-lyzr/aeronaut-flight-simulator/commit/39b3e91d62d3d44acc95a54fc30492817d381c93).

The [README](../../README.md) describes an accessible browser simulator with procedural alpine scenery, keyboard/mouse/touch controls, flight assist, landing missions, crosswind practice and checkpoint flying. It explicitly describes its flight model as an approximation, not certified training. **Interpretation:** prioritize short practice and exploration sessions; the repository does not establish audience demographics or willingness to pay.

Repository observations at that commit:

- [Landing results in `src/main.js`](../../src/main.js) (`updateLandingUI`) show touchdown sink, alignment, speed and centreline offset, or explain that no touchdown was recorded. Retry starts a fresh attempt. These are useful outcomes but do not show the approach unfolding over time.
- The same file's `flightTrail`, `navScene` and `tick` retain a bounded horizontal map trail. Samples contain `x` and `z`, with no attitude, height or per-sample flight timestamp. This existing navigation trail is not a flight replay.
- [Ranked runs](../ranked-runs.md), [`RunRecorder`](../../src/run-recorder.js) and [`verifyReplay`](../../src/run-verifier.js) already record/reconstruct bounded control slices for authoritative score verification. `RunRecorder.observe` invalidates crashes/failed attempts and `finish` requires success. They are not a general recorder for reviewing failed approaches. The current `main.js` imports and result UI expose no flight playback controls.

These conclusions come from code/document inspection, not a rendered browser session. No Aeronaut or competitor performance, usability or learning benefit was measured.

### Sources and observed capabilities

**S1 — GeoFS, [Instructions](https://www.geo-fs.com/pages/instructions.php)**

- Publisher: GeoFS; accessed 2026-12-07 UTC. No publication/release date is stated for this page. It describes the live site's instructions, not a pinned application build.
- “Requirements” documents a WebGL 2 browser; “Option bar” documents a flight-record player with camera changes and local save/load; “Keyboard” assigns V to replay.
- Supports: replay is a documented, discoverable browser-simulator interaction. Does not establish recording fidelity, device performance, accessibility quality, or whether beginners learn faster.
- Relevance: a close delivery-format comparator for Aeronaut's browser experience. The shared browser format is useful; identical physics or audience is not assumed.

**S2 — FlightGear project wiki, [Instant Replay](https://wiki.flightgear.org/Instant_Replay)**

- Publisher: FlightGear project wiki (editable documentation); accessed 2026-12-07 UTC. Page describes FlightGear 2024.1 and later; that is a version scope, not its publication date. No publication date was established in this review.
- “Normal (memory-based) recordings” describes an automatic in-memory recording that prunes older detail. Playback supports pause, seeking, speed changes and a loop. “Stopping replay” distinguishes returning to the original position from taking over at a historical point.
- Supports: bounded recent-history review and an explicit distinction between observation and resuming flight are documented interaction patterns. Does not establish compatibility across all aircraft or browser suitability.
- Relevance: a broader simulator reference for the debrief interaction, not a like-for-like browser competitor or a target for system fidelity.

Both sources were opened directly during this review. No accounts, installations, purchases, competitor security tests, code or asset reuse were involved. Documentation claims remain unverified in the running competitor products.

### Prioritized opportunity

**First: propose a read-only local approach debrief.**

Observed gap: Aeronaut explains an attempt's final result, while S1 and S2 document ways to inspect the flight leading to that result. **Inference:** reviewing the flare, drift and alignment together may help a pilot decide what to change on retry. This is a hypothesis requiring pilot testing, not a demonstrated retention or training improvement.

Suggested first scope for a separate implementation PR:

1. Offer **Review approach** after completed and failed landing/crosswind attempts when recorded samples exist. Keep Retry and Free flight directly available. Keep pre-touchdown failures reviewable, and say when no history exists.
2. Capture a bounded recent window of simulation-time pose and relevant flight values in memory. A proposed prototype budget is the last 90 simulation seconds at 10 samples/second (at most 900 samples); these are design limits to test, not measured memory or fidelity results. Include endpoints/events, especially touchdown, so sampling does not hide the actual contact. Keep final metrics sourced from the activity result.
3. Let the pilot scrub and pause, view the aircraft from a chosen camera, and inspect airspeed, height above the runway, sink rate and alignment at the selected time. Label values and units. Identify the touchdown event when one exists. Interpolate attitude safely and retain discrete gear/flap changes rather than inventing intermediate configurations.
4. Keep review separate from the live simulation and from authoritative scoring. Freeze the terminal attempt while reviewing; closing returns to that same result. Playback must not advance physics, consume live controls, trigger another touchdown sound, write another flight-log record or submit a score. Do not add takeover, ghost racing, export/import or long-term replay storage in the first scope.
5. Support keyboard seeking and visible time/value text without requiring dragging; check touch use and reduced-motion behavior. Measure bounded allocation and playback on an actual phone before choosing the sampling/window budget. A desktop simulation does not prove phone performance.

A display-only pose buffer is a candidate design, **not an approved implementation architecture**. It avoids depending on successful ranked input replays for failure review. Its data must never be accepted as score proof. The engineering owner should evaluate buffer cost, event fidelity and integration before committing to this approach.

**Later, only after validating the first scope:** consider retained debriefs or comparison to a prior attempt. S1 documents local save/load and S2 documents historical takeover, but neither proves that Aeronaut needs those larger features. Defer them until pilots actually use a short review to identify corrections; browser storage and replay-version compatibility would need separate design.

### Boundaries with work already open

Open PRs were read on 2026-12-07 before selecting this topic:

- [#63: local landing history](https://github.com/ghanshyam-lyzr/aeronaut-flight-simulator/pull/63) retains result summaries. A future debrief should complement it; this research does not re-propose that history or treat it as merged.
- [#61: leaderboard view](https://github.com/ghanshyam-lyzr/aeronaut-flight-simulator/pull/61) and [#66: verified leaderboard service](https://github.com/ghanshyam-lyzr/aeronaut-flight-simulator/pull/66) cover rankings. Local review must remain independent of score verification and server submission.
- [#64: takeoff practice](https://github.com/ghanshyam-lyzr/aeronaut-flight-simulator/pull/64), [#65: gamepad controls](https://github.com/ghanshyam-lyzr/aeronaut-flight-simulator/pull/65), [#67: hover challenge](https://github.com/ghanshyam-lyzr/aeronaut-flight-simulator/pull/67) and [#68: outer-region airports](https://github.com/ghanshyam-lyzr/aeronaut-flight-simulator/pull/68) are separate scopes. Their open status is time-sensitive; recheck before implementation.

No product code changes are part of this research. No new implementation lane, schedule, merge or deployment is requested by this document.

### What would validate an implementation

Engineering checks should prove that success and failure can be reviewed, touchdown values match the frozen result, pause/dialog/hidden-tab time adds no samples, seeking never mutates the live attempt, and retry/aircraft-switch/disposal clear ownership without duplicate effects. Verify bounded memory, keyboard/touch operation, camera behavior and readable layout on laptop and phone. Keep ranked-v1 behavior unchanged and run its regressions if shared paths change.

Then observe pilots reviewing and retrying a fixed approach: can they locate touchdown, explain a specific correction using recorded evidence, and act on it? Record the protocol and actual observations before claiming learning or retention benefits. This review supplies no user-study results.

### Research maintenance

For later runs, rotate to another topic unless fresh replay evidence changes this recommendation. Preserve source access dates, distinguish documentation from hands-on observations, and compare against a new recorded Aeronaut commit. Correct stale findings when code or sources change; do not open a timestamp-only PR.

## 2026-12-07 — Keyboard assignments and discoverability

### Baseline and gap

Compared against `main` at [`b14e49fb653584b781bde10fa61c2f4fea9ae71c`](https://github.com/ghanshyam-lyzr/aeronaut-flight-simulator/commit/b14e49fb653584b781bde10fa61c2f4fea9ae71c). Aeronaut's accessible, keyboard-capable browser experience remains the audience context above; no new audience study was performed.

**Observed in the repository:** [`src/main.js`](../../src/main.js) hard-codes continuous controls in `queueControls` (including pitch, roll, yaw, power, brake and trim), discrete actions in the `keydown` handler, and browser-default suppression in `handledKeys`. It uses physical `KeyboardEvent.code` values. [`src/settings.js`](../../src/settings.js) and [customization documentation](../customization-settings.md) provide per-axis response, pitch inversion and optional mouse steering, but no saved keyboard binding map. Response changes how input ramps; it does not change which key invokes an action. Existing arrow-key pitch/roll alternatives are useful but do not relocate yaw, power or brake keys.

**Interpretation:** a pilot who cannot comfortably reach the default combination cannot solve that problem with the response sliders. The size of this audience and any effect on engagement are unknown. Physical key positions also need clear labels on different keyboard layouts; this is an implementation risk to test, not evidence of a measured current failure on a particular layout.

### Primary sources

**S3 — Laminar Research, [X-Plane 12 Desktop Manual: Configuring Keyboard Shortcuts](https://www.x-plane.com/manuals/desktop/#configuringkeyboardshortcuts).** Accessed 2026-12-07 UTC. The page identifies manual version 12.0 and a last-update date of **13 May 2024**; it is not proof of the latest simulator build. The section documents searching/categorizing commands, adding/changing/removing key assignments, and displaying shortcuts in menus and an essential-command list. **Supports:** editable bindings paired with discoverable reminders are documented interaction patterns. It does not establish accessibility conformance or learning outcomes. X-Plane is a desktop simulator reference, not a browser performance comparator.

**S4 — FlightGear, [2024.1 Manual, §5.2 Keyboard controls](https://flightgear.gitlab.io/getstart/release-2024.1/en/HTML/getstart-ench5.html).** Accessed 2026-12-07 UTC. Release path is version-scoped; publication date was not established. It documents user-adjustable bindings through a separate keyboard XML configuration loaded with `--config`, cautions that editing is not ideal for beginners, and notes aircraft-specific bindings. **Supports:** customization is available, with a documented configuration burden. It does not prove an in-app keyboard editor exists. For Aeronaut's immediate-play browser context, an XML/file workflow is an unsuitable pattern to copy without evidence of demand.

Both pages were opened during this run. Findings are documentation observations; neither competitor was installed or flown. No competitor code/assets were copied and no performance or usability measurements were taken.

### Proposed priority and scope

**Next controls opportunity: a small in-app keyboard binding editor with matching help text.** This is a proposal for a separate product change. It complements the earlier approach-debrief recommendation; this review supplies no evidence for ranking their business impact against one another.

- Begin with a global binding map for the existing flight actions, with the current assignments as defaults. Let pilots replace a binding, see a conflict, cancel an edit and restore defaults. Keep an on-screen route into Controls so recovery never depends on remembering a changed key. Defer per-aircraft profiles, macros, modifier chords and configuration import/export.
- Resolve key-to-action mapping once for continuous inputs, discrete actions, default prevention and key hints. Use the resolved actions to feed the existing timestamped `FlightInputs` path. Changing a label alone, or changing only `keydown` while `keyup` still follows old bindings, would leave inconsistent or stuck controls.
- Show the current effective assignments in Controls and flight hints. Test physical-code versus displayed-key behavior across layouts before selecting the storage/label contract. Preserve existing alternative keys deliberately; never silently bind one key to opposing axes or to both a flight command and restart.
- Capture keys while the binding editor owns focus and flight is suspended. Keep ordinary text fields, browser shortcuts and dialog navigation usable. Release held inputs on apply/cancel, pause, blur and hidden-tab transitions; require release before a newly bound key can fly. Preserve response settings and the current flight when restoring bindings.
- Save a versioned, validated map using the existing safe storage boundary, with clear fallback for corrupt/unsupported data or blocked storage. Treat browser/OS-reserved combinations as unavailable where necessary rather than promising every key can be captured.

[Gamepad PR #65](https://github.com/ghanshyam-lyzr/aeronaut-flight-simulator/pull/65) was still open when checked this run. Its description covers one opt-in standard-mapped controller and a stick dead zone; this proposal concerns keyboard assignments and does not duplicate controller implementation. Recheck that PR's state and shared `main.js`/settings changes before implementation. No other open PR title indicated keyboard remapping; this is overlap screening, not a claim that no concurrent unpublished work exists.

### Acceptance evidence needed

A future implementation should prove default bindings preserve current input behavior, remapped press/release pairs do not stick, conflicts cannot activate contradictory actions, repeats do not duplicate discrete actions, and help/hints show the same assignments the simulator uses. Exercise editing and recovery without a mouse, text fields, layout changes, reload, corrupt/blocked storage, aircraft switches, pauses/dialogs and hidden tabs. Re-run existing controls/settings regressions and any affected ranked-recorder checks; remapping must not alter normalized physics or ranked rules. Check touch controls still work and the editor fits a phone, even though keyboard remapping targets keyboard users.

Before claiming an accessibility or onboarding improvement, observe pilots with differing keyboard layouts or reach preferences configure and recover bindings without assistance. Record actual difficulties and successful tasks. Documentation feature parity alone establishes neither benefit nor urgency. This run changes research only; it adds no editor, telemetry, dependencies or product behavior.

## 2026-12-07 — Custom wind without a full weather simulator

### Baseline and observed gap

Compared against `main` at [`405edaa293f411528eb2bf39633d09b42a810c37`](https://github.com/ghanshyam-lyzr/aeronaut-flight-simulator/commit/405edaa293f411528eb2bf39633d09b42a810c37). Aeronaut supports short, repeatable landing/crosswind practice in a fictional alpine world; realism of global weather is not required to extend that experience.

**Repository observations:** [`src/wind.js`](../../src/wind.js) already normalizes bounded custom direction, speed, gust addition, veer and seed, and defines wind as coming **from** a true bearing. This is an interface/persistence gap, not an absent wind model. [`src/main.js`](../../src/main.js) exposes only Calm, Breeze and Gusts through `windChoices`/`setWind`; [`src/settings.js`](../../src/settings.js) normalizes the saved wind to a preset identifier. The default crosswind exercise instead owns a prescribed configuration in [`src/crosswind-practice.js`](../../src/crosswind-practice.js). [`ActivityWind`](../../src/activity-wind.js) preserves the pilot's choice during an exercise and restores it on exit. [Runway advice](../runway-wind.md) already explains the wind components for a selected runway without moving the flight.

**Interpretation:** a pilot cannot currently choose an arbitrary wind direction/speed in Weather to compare left versus right drift on the same selected runway. The existing crosswind exercise remains useful; changing its fixed setup would undermine repeatability. No pilot demand or learning benefit was measured.

### Primary evidence

**S5 — GeoFS, [public simulator page](https://www.geo-fs.com/geofs.php).** Accessed 2026-12-07 UTC; no publication date established. The returned page identifies GeoFS version 3.9 and includes an Environment section with a manual-environment option and wind-speed (knots) and wind-direction (degrees) input labels. **Supports:** the public browser interface exposes separate manual wind parameters. Evidence is the fetched page's form text, not interaction with a running simulator; it does not establish whether controls work on a given device, their limits, physical fidelity or persistence.

**S6 — Laminar Research, [X-Plane 12 Desktop Manual: Setting the Weather / Advanced Weather Customization](https://www.x-plane.com/manuals/desktop/#settingtheweather).** Accessed 2026-12-07 UTC. Manual version 12.0, last updated 13 May 2024. It documents starting from presets, then editing wind-layer parameters with sliders/numeric entry and direction with a circular control. **Supports:** presets can coexist with precise customization. Its layered desktop weather system is a reference for progressive disclosure, not an appropriate scope or performance target for Aeronaut. No current simulator build or hands-on result is established by this older manual.

Both primary pages were opened this run. Neither competitor was flown; no accounts, purchases, third-party assets or code were used.

### Scoped recommendation

**Candidate weather improvement: custom steady wind for local flying, behind the existing presets.** Preserve the simple first choice. Offer direction-from in degrees true and steady speed in knots, an explicit Apply, Cancel and return to Calm. Keep cloud/light presets separate. Start without editable gusts/veer, layers, live METAR, terrain lift or external weather services; those need different evidence and design.

Reuse the existing bounded wind model and transition rather than adding physics. Label the actual applied wind and show existing runway components for the selected runway before departure. Applying weather must not silently change runway, aircraft or position. Persist a versioned, validated custom configuration and migrate older preset strings; the current preset-only settings normalization will otherwise discard it. Display proposed limits clearly, using engine bounds as technical constraints rather than real-aircraft operating limits.

Preserve activity ownership: an edit during prescribed practice must update the saved pilot choice and clearly state that it applies after that activity, while the current attempt and Retry retain their prescribed wind. Restore the full configuration, not just an identifier, on exit and aircraft change. The existing `ActivityWind` accepts normalized objects, but UI and persistence still need end-to-end validation.

Keep custom wind out of ranked v1 boards. [`src/ranked-rules.js`](../../src/ranked-rules.js) restricts course/landing setups to its prescribed presets; a custom flight cannot silently be labelled Calm or another ranked setup. Any future ranked mode must explicitly start its canonical setup or explain why a custom local run is unranked. Do not expand v1's accepted setup identifiers or alter score verification for this UI proposal.

### Priority, overlap and proof needed

Prioritize the small steady-wind editor over live-weather or multilayer parity **within a weather task** because it exposes existing bounded capability without a new weather source. This is an engineering-scope judgment, not an evidence-backed business ranking above the earlier debrief or keyboard proposals. Open PRs were screened this run: none describes custom wind; existing takeoff/hover exercises and the leaderboard service remain separate scopes and must retain their own prescribed setups. Recheck before implementation.

A future change should prove direction-from/sign/unit conversion at cardinal bearings, calm behavior, finite bounds, old/corrupt/blocked-storage recovery, and consistent windsock/map/runway readouts. Exercise Apply/Cancel without a position reset, wind blending only in simulation time, identical retries, deferred changes during practice, exact restoration across activity replacement/aircraft switches, and unchanged ranked-v1 acceptance. Check keyboard/numeric entry and phone layout. Then observe whether pilots can set opposite crosswinds and explain the resulting drift; do not claim training or engagement improvements without those observations. This research adds no product implementation.

## 2026-12-07 — Navigating to scenic landmarks

### Baseline and gap

Compared against `main` at [`85a4ee76f483bbae8a727527e14a95311d9e4e59`](https://github.com/ghanshyam-lyzr/aeronaut-flight-simulator/commit/85a4ee76f483bbae8a727527e14a95311d9e4e59). Aeronaut's fictional alpine world supports scenic exploration as well as landing practice.

**Repository observations:** [`src/regions.js`](../../src/regions.js) defines named landmarks with world-space positions, and the navigation map labels them. However, [`src/navigation.js`](../../src/navigation.js) derives the destination only from the mission field or selected airport. The chart in [`src/main.js`](../../src/main.js) offers an airfield destination list and calls airport selection. A landmark label therefore does not provide the same destination bearing/distance/progress readouts as an airfield. [Navigation documentation](../navigation-map.md) confirms that selection also owns future departures and that an active landing mission keeps its field.

**Interpretation:** selecting a named lake, pass or town could give an exploring pilot a concrete destination without adding another airport. This is a candidate usability improvement, not measured demand or evidence of increased engagement.

### Primary evidence

**S7 — GeoFS, [Instructions: Flight Plan](https://www.geo-fs.com/pages/instructions.php).** Accessed 2026-12-07 UTC; publication/release date not established. The manual documents adding navaids and GPS fixes from navigation-map popups, accepting coordinate fixes, and displaying distance/course for flight-plan legs. **Supports:** browser flight navigation can target points beyond departure/destination runways through a map workflow. It does not document Aeronaut-style fictional scenic landmarks, demonstrate terrain-safe routing, or establish usability on phones.

**S8 — FlightGear, [2024.1 Manual, §5.4, Autopilot / Route Manager](https://flightgear.gitlab.io/getstart/release-2024.1/en/HTML/getstart-ench5.html).** Accessed 2026-12-07 UTC. The release path scopes the manual to 2024.1; publication date was not established. It describes waypoint types including fixes and geographic coordinates, with heading, distance and time to the current waypoint available on the HUD. The menu is aircraft-dependent. **Supports:** waypoint progress is a documented desktop interaction reference. It does not prove browser performance, universal aircraft support or an Aeronaut implementation.

Both official pages were opened this run. These are documentation observations; neither simulator was installed or flown. No competitor code/assets, accounts or purchases were used.

### Scoped recommendation and priority

**First navigation extension: one named scenic destination for local exploration.** Offer existing landmark names in a keyboard-accessible chart list, with region/type context and a clear selected state; map selection can complement the list. Show the name, direct bearing, horizontal distance and existing closing-speed estimate. Keep airport destinations available and provide an explicit return to the selected airfield. Defer multi-leg routes, arbitrary coordinates, external geographic datasets, import/export, autopilot and arrival scoring. Within navigation work, this is a smaller first experiment than copying a full route manager; its business priority against earlier proposals is unknown.

Keep a scenic target separate from departure-airport selection: choosing a lake must not relocate the aircraft, change a runway or start a mission. An active landing mission must retain its field and Retry behavior. A proposed ownership rule is to defer a scenic choice made during that mission until exit, say so in the chart, and restore it on cancellation/completion. Define behavior during other activities, aircraft changes and resets explicitly rather than inheriting airport side effects.

The existing bearing/distance math accepts world-space points, but integration is not automatically generic. Audit destination identifiers, edge-pointer text and runway/threshold rendering in [`src/nav-map.js`](../../src/nav-map.js); scenic destinations must not acquire runway symbols or approach centrelines. Replace airfield-only readout wording where appropriate. Landmarks currently lack explicit stable IDs: introduce validated IDs if retaining selection, with fallback for removed/corrupt targets instead of persisting display names or array indices.

Label the line as a direct bearing, with a clear terrain-clearance caveat. It can point through a mountain; it is not a flyable route or recommended altitude. Landmark elevation must not become an altitude command. Keep current hover/outbound/near-destination estimate guards, explain that time assumes present closing speed, and never interpret proximity as a successful landing or mission completion.

[Airport expansion PR #68](https://github.com/ghanshyam-lyzr/aeronaut-flight-simulator/pull/68) was open when screened this run; more airfields do not provide scenic destination selection. No other open PR title described this scope. Recheck navigation/airport work before implementation; this screening does not cover unpublished work.

### Evidence needed before shipping

Prove landmark bearing/distance and estimate guards, airport/scenic switching, deferred mission selection, Retry/cancel/completion ownership, reset/aircraft policy and stale-target fallback. Verify navigation never changes flight state or ranked results. Check list operation by keyboard and touch, long names, small screens, edge pointers and absence of runway cues at landmarks. Then observe whether pilots can choose and identify a landmark while understanding that the line provides no terrain clearance. No such user study or runtime validation was performed here; this change is research only.

## 2026-12-07 — Quiet engines while retaining warning cues

### Baseline and observed gap

Compared against `main` at [`55159461df6920790aedee3c0ad2302a76b12c17`](https://github.com/ghanshyam-lyzr/aeronaut-flight-simulator/commit/55159461df6920790aedee3c0ad2302a76b12c17). Aeronaut offers casual browser exploration and short practice flights; this review examines control over sustained sound, not aircraft acoustic realism.

**Repository facts:** [`src/settings.js`](../../src/settings.js) persists only master `volume` and `muted` sound preferences. [`src/main.js`](../../src/main.js) exposes Flight sound and Master volume. [`FlightAudio` in `src/flight.js`](../../src/flight.js) has separate aircraft engine buses and a wind gain, but engines, wind and the stall/gear horns share a downstream master/output path. Touchdown effects connect directly to the output, bypassing the engine-dependent master gain, and already duck when a warning is active. [Customization documentation](../customization-settings.md) describes the single overall volume and browser gesture requirement. Lowering that slider therefore lowers warnings along with continuous sound; there is no user-facing engine/wind balance.

**Interpretation:** a pilot who prefers quieter engines/wind while retaining the existing warning level has no independent setting. This suggests a small customization experiment. No listening test established actual masking, discomfort, hearing safety, accessibility conformance or demand, and this review does not claim any of them.

### Official competitor evidence

**S9 — Laminar Research, [X-Plane 12 Desktop Manual: Configuring the Sound](https://www.x-plane.com/manuals/desktop/#configuringthesound).** Accessed 2026-12-07 UTC. The page identifies manual version 12.0 and last update 13 May 2024; it is not a pinned current simulator build. It documents relative sound-volume sliders and separate ATC sound/text controls. **Supports:** selective audio settings are an established desktop simulator interaction pattern. The prose does not establish Aeronaut's proposed channel categories, browser audio behavior or a measured user benefit.

**S10 — IPACS, [Aerofly FS: Copilot and Assistances, Auto warnings](https://www.aerofly.com/tutorials/copilot/).** Accessed 2026-12-07 UTC; publication date and specific application build not established. The tutorial documents optional warning auto-muting after a few seconds, manual mute and recall. **Supports:** warning audibility can be deliberately controlled separately as an assistance behavior. It does not demonstrate that auto-silencing is suitable for Aeronaut, or that all platforms expose identical controls. Both sources were opened; neither competitor was installed, flown or listened to.

### Prioritized proposal within sound work

**First experiment: one Engine and wind level beneath the existing master volume.** Lower sustained sound without reducing the existing stall/gear cues or touchdown feedback. Retain the current master mute and overall volume as the clear way to silence/reduce everything. Label the new control's scope explicitly; reducing Engine and wind must not imply that all effects are quiet. Keep existing levels as defaults. Defer separate aircraft profiles, device selection, spatial audio, ATC, warning timers and automatic ducking beyond current touchdown behavior. This is a scope judgment within sound customization, not a business ranking above earlier research proposals.

Do not copy Aerofly's auto-warning silence in the first scope: that introduces acknowledgement, recall and rearming semantics which the present arcade warning system does not expose. Preserve visual warning indications independently of sound, including while muted, and avoid presenting audio as the only way to notice a stall or gear condition. Do not add a horn to the existing visual terrain alert merely because a competitor lists one.

Audit routing rather than turning down the current master bus: that would also reduce the horns. A candidate design is a user-controlled gain on continuous engine/wind paths while keeping warning/contact paths under the overall output. Preserve existing aircraft-dependent dynamics and touchdown ducking; a routing change is not permission to normalize warning loudness across aircraft. The engineer must verify every engine family, including fighter afterburner and rotorcraft, and avoid reconnecting/creating voices on each slider movement. Keep one context, gesture-gated startup, saved mute, and no delayed playback of missed contact events.

### Overlap and acceptance evidence

Open PRs were screened this run: none describes audio mixing; gamepad, landing history and airport work remain separate. Recheck shared settings/main/flight changes before implementation. This research adds no sound code, dependencies or telemetry.

A future implementation should test category isolation, overall mute/zero volume, default-mix preservation, finite bounds, old/corrupt/blocked-storage fallback and restore defaults without moving a flight or changing activity ownership. Exercise all engine families, aircraft switches, warning onset/clear, touchdown ducking, pause/hidden tab and failed audio resume. Existing [`settings tests`](../../tests/settings.test.js) use a stub context for routing; extend meaningful graph/lifecycle checks, then verify actual browser output because stubs cannot establish audibility. Check slider keyboard operation, phone layout and saved values after reload. Observe whether pilots can quiet engines while identifying visual/audible warning state before claiming a comfort or usability improvement.

## 2026-12-07 — More map area during live exploration

### Baseline and evidence boundary

Compared against `main` at [`ccf86ed09bf28297beee5717f2224c025c04e54e`](https://github.com/ghanshyam-lyzr/aeronaut-flight-simulator/commit/ccf86ed09bf28297beee5717f2224c025c04e54e). This question concerns navigating Aeronaut's fictional world while flight continues; it is independent of the earlier proposal to select scenic destinations.

**Repository facts:** [`src/style.css`](../../src/style.css) gives `.map-panel` fixed widths at responsive breakpoints, including a final phone width of 142 CSS pixels. There is no user-selected live-map size. [`src/main.js`](../../src/main.js) sends the expand action to `showDialog('chart')`; its `canFly` condition excludes an open dialog. The larger chart therefore pauses flight. Zoom and route/aircraft/world framing already exist and should not be re-proposed as missing. The phone landing-mode rule hides the compact map, leaving the chart available. These are code observations, not measured readability failures or a rendered-device inspection.

**S11 — IPACS, [Aerofly FS: Overlays, Moving Map](https://www.aerofly.com/tutorials/overlays/).** Accessed 2026-12-07 UTC; publication date and application build not established. The official guide documents dragging a map corner to resize the overlay, separately from map zoom and pan. **Supports:** changing overlay area is a documented simulator interaction distinct from changing map scale. It does not establish a best size, touch accessibility, rendering cost, or improved navigation outcomes for Aeronaut. No competitor flight or hands-on resize was performed.

**Interpretation:** the current options ask a pilot to choose between a compact live map and a larger paused chart. An optional larger live map could be useful during exploration, but actual demand, legibility gains and acceptable obstruction remain unknown. A larger canvas at the same world scale can show more context; zoom alone changes metres per pixel within the same area. Resizing does not itself enlarge text, so it cannot be claimed as a solution to small type.

### Scoped opportunity

**Candidate navigation experiment: two bounded live-map sizes for laptop free flight.** Start with a compact/enlarged button using a clear label and keyboard operation, plus a reliable return to compact. Choose actual dimensions after viewport/occlusion checks; this report sets no unmeasured pixel or frame-time target. Keep the paused chart for detailed planning. Defer free dragging, arbitrary window placement, detached windows, mobile enlargement and changed landing-mode visibility until the bounded option proves useful.

Keep resizing separate from airport selection, map framing, zoom, pause and flight assist. It must not relocate the aircraft or start an activity. Define the resize anchor/scale contract explicitly: preserve the selected framing and zoom, keep the aircraft/destination visible in route mode, and preserve the world point at the viewport centre in a panned view where bounds permit. Avoid silently switching framing just to fill the larger area. Preserve selection, trail, destination labels, scale bar and off-screen pointers through repeated size changes.

Do not enlarge by stretching the existing bitmap. [`NavigationMap.fit()`](../../src/nav-map.js) already sizes the backing canvas from CSS size and caps pixel ratio by quality; an implementation should exercise that path with the new dimensions. It still needs measured cost: additional area may increase terrain tiles, backing-store memory, label layout and draw work. Preserve bounded terrain sampling, quality-dependent pixel-ratio caps and the current HUD update cadence described in [navigation documentation](../navigation-map.md). A larger map is no reason to redraw it on every animation frame or increase tile budgets without evidence.

### Priority and proof needed

Within map customization, test a bounded size choice before implementing Aerofly-style free resizing because it constrains layout and recovery work. This is an engineering-scope judgment, not demonstrated user preference. Open PRs were screened this run; none described map sizing. Recheck shared main/style/map changes before implementation.

Before implementation sizing is settled, inspect representative laptop viewports and ensure the map leaves attitude, power, warnings and activity actions usable. Compare identical flights/framing/quality at both sizes, recording actual draw time, pending tiles and backing dimensions; label software rendering honestly and do not infer hardware performance. Test keyboard focus/recovery, viewport shrinking, reload if persisted, corrupt saved sizes, hidden HUD and all framing modes. Confirm flight continues when only size changes and the chart still pauses. Observe whether pilots locate a destination with fewer chart interruptions without losing flight awareness; no such study was performed here.

No rendered baseline measurement was performed. This research-only change contains no UI implementation, screenshots, performance measurements or claim of improved readability; those remain prerequisites for a product decision.

## 2026-12-07 — Instrument text independent of panel visibility

### Baseline and primary evidence

Compared against `main` at [`c1a6b681361ffb08466b5488fdf5dd912db23d54`](https://github.com/ghanshyam-lyzr/aeronaut-flight-simulator/commit/c1a6b681361ffb08466b5488fdf5dd912db23d54). The question is optional text customization for Aeronaut's browser flight instruments; neither audience demand nor a readability failure was measured.

**Repository facts:** [`src/settings.js`](../../src/settings.js) validates display visibility, graphics quality and camera preferences, but has no text-size setting. The Display section in [`src/main.js`](../../src/main.js) offers panel toggles and a flight-path marker, not text sizing. [`src/style.css`](../../src/style.css) assigns the instrument labels, units and supporting text explicit 11px sizes; numeric values have separate sizes and responsive overrides. The strip has constrained dimensions and switches to a grid on narrow screens. These are declared CSS values, not measured physical text sizes or proof that browser zoom fails. Graphics quality changes and hiding panels do not expose an independent instrument-text preference.

**S12 — Laminar Research, [X-Plane 12 Desktop Manual: Configuring the Monitor](https://www.x-plane.com/manuals/desktop/#configuringthemonitor).** Opened 2026-12-07 UTC. The page identifies manual version 12.0 and last update 13 May 2024, while its living text mentions 12.30. It documents an interface-size option for windows larger than 1920×1080 and eight font-size options. **Supports:** text sizing and interface scaling are documented as separate customization choices. This is a desktop reference, not evidence of browser behavior, cockpit-instrument scaling or accessibility conformance.

**S13 — Laminar Research, [X-Plane 11.30 UI Improvements](https://www.x-plane.com/2018/11/x-plane-11-30-ui-improvements/), Jennifer Roberts, 28 November 2018.** Opened 2026-12-07 UTC. The dated announcement describes eight increments of UI font size without other scaling changes and explicitly excludes older-style onscreen data output. It supports the distinction and a limited scope of coverage. Its 11.30 attribution differs from the current manual's 12.30 wording; do not infer an exact introduction version from the latter. Neither source establishes that flight instruments receive the same treatment. No competitor was installed or tested.

### Scoped opportunity and validation

**Candidate experiment: Default / Larger instrument text.** Begin with the flight strip's labels, units and supporting text together, retaining existing numeric hierarchy. Define the affected elements clearly rather than promising all UI text or cockpit textures will grow. Keep Default unchanged and provide a keyboard-operable return to it. Defer a global scale slider, arbitrary sizes, map labels and cockpit-panel artwork. This scope constrains layout work; it is an engineering judgment, not a demonstrated user preference or a ranking above earlier proposals.

**Inference:** enlarging supporting text independently could help pilots who want clearer units without enlarging the entire browser interface. It could also crowd values or obscure scenery. Before implementing, compare existing browser zoom with a prototype at representative desktop and phone viewports. Choose dimensions from rendered evidence, not a font multiplier applied to the fixed strip. Check long/negative values, units, heading/altitude selectors, aircraft-specific power labels, warnings, touch controls and activity overlays; no important value or action may disappear through clipping. Keep browser zoom and viewport changes usable.

If persisted, extend settings normalization, safe storage and Restore defaults with meaningful fallback checks. Changing text size must preserve flight state, assistance, selected aircraft and activity progress. Verify keyboard focus, reload and hidden-panel recovery. Observe pilots reading units and operating selectors before claiming improved legibility or accessibility. Open PRs were screened; sound balance shares settings work but does not cover text sizing, so recheck that integration before implementation. This research contains no UI changes, rendered measurements or conformance claim.

## 2026-12-08 — Mouse position response versus input timing

Compared against `main` at [`27c8407ee05140938754323fb635c4e876ae1a8d`](https://github.com/ghanshyam-lyzr/aeronaut-flight-simulator/commit/27c8407ee05140938754323fb635c4e876ae1a8d). This concerns optional mouse steering in the browser, not aircraft physics or joystick calibration.

**Repository facts:** [`src/main.js`](../../src/main.js) maps pointer displacement from the world viewport's centre linearly to pitch/roll, reaching a clamped full target at 30% of the corresponding viewport dimension. It supports pitch inversion and uses opposite initial pitch signs for rotorcraft and fixed-wing aircraft. Pointer release, cancellation and capture loss clear the mouse target; orbit dragging follows a separate camera path. The existing [Control response setting](../customization-settings.md) applies after keyboard, mouse and touch merge: [`FlightInputs`](../../src/controls.js) changes travel time toward a target, not the position-to-target mapping. A focused execution of that class confirmed that different response settings settle at the same half-deflection target. This verifies pipeline semantics, not mouse usability or flight handling quality.

**S14 — GeoFS, [Instructions: Mouse](https://www.geo-fs.com/pages/instructions.php).** Opened 2026-12-08 UTC; publication date and application build not established. The official guide documents configurable mouse sensitivity and exponential response, alongside reverse pitch and temporary mouse-control disabling. **Supports:** a browser simulator exposes mouse-position response customization as a separate control concern. The page does not specify its exact transfer function, default values or interaction with smoothing. No competitor flight or pointer experiment was performed, and no measured precision or accessibility advantage is established.

**Interpretation:** Aeronaut already lets pilots change input timing, so proposing “sensitivity” without explaining the distinction would duplicate an existing control or confuse its scope. A nonlinear position curve could instead provide smaller targets near the viewport centre while retaining full authority at the edge. Whether pilots need or prefer that behavior remains unknown; it could require more travel for deliberate manoeuvres.

**Scoped candidate: Default / Fine-centre mouse response.** First compare a sign-preserving, monotonic curve with the current linear mapping, keeping zero and full-deflection endpoints, viewport normalization and the existing timing controls. Apply it to mouse pitch/roll before input arbitration, leaving keyboard, touch, yaw, throttle and orbit camera unchanged. Describe it as position response, separate from how quickly inputs build. Defer free curve editors, device profiles, dead-zone calibration and changes to drag origin or pointer capture. Choose the curve from prototype evidence; this report prescribes no exponent or measured benefit.

Open PR #65 already covers standard-gamepad support and stick dead zones; it is not a missing-feature recommendation here. Any implementation must recheck that PR's shared settings, input-merging and lifecycle changes rather than duplicate them. Preserve invert pitch, rotorcraft direction, timestamped slices, immediate release, blur/pause/dialog clearing and existing assistance takeover. Keep linear behavior as the default and provide safe saved-value fallback and Restore defaults if persisted.

Before shipping, verify mapping symmetry, monotonicity, finite bounds, endpoint authority and unchanged non-mouse inputs. Exercise pointer cancellation, viewport resize, mixed inputs and camera changes in the real browser; unit checks alone do not prove pointer behavior. Compare small corrections and full-travel commands in both aircraft classes with pilots before claiming improved precision. This research changes no product controls and includes no rendered or user-study evidence. Within mouse customization, a bounded curve comparison is a smaller experiment than a general editor, not an established product priority.

## 2026-12-08 — Map orientation separate from aircraft following

Compared against `main` at [`cf5cc52a7bacc770c019c9888df0dd4afcf753d2`](https://github.com/ghanshyam-lyzr/aeronaut-flight-simulator/commit/cf5cc52a7bacc770c019c9888df0dd4afcf753d2). This concerns orientation during local exploration, independently of the earlier map-area experiment.

**Repository facts:** [`frameView` and `createView`](../../src/navigation.js) implement route, aircraft-follow, world and panned framing with a north-up projection. Aircraft framing changes the centre, not rotation. A focused execution confirmed that changing aircraft heading from north to east leaves the same world point at the same screen position. [`NavigationMap`](../../src/nav-map.js) rotates runway/aircraft symbols by world heading, draws terrain tiles as axis-aligned rectangles and uses projected airport positions for hit testing. The [map/chart UI](../../src/main.js) supplies a fixed north arrow and no orientation choice. Follow framing already exists; it is not a missing feature.

**S15 — IPACS, [Aerofly FS: Overlays, Moving Map](https://www.aerofly.com/tutorials/overlays/).** Opened 2026-12-08 UTC; publication date and application build not established. The official guide documents a compass control switching between north-up and continuous aircraft-heading-up orientation. It supports a distinct orientation choice, not a claim that heading-up is easier, faster or appropriate for every pilot.

**S16 — Laminar Research, [X-Plane 12 Desktop Manual: Using X-Plane's Navigation Maps](https://www.x-plane.com/manuals/desktop/#usingx-planesnavigationmaps).** Opened 2026-12-08 UTC. The living page identifies manual version 12.0 and last update 13 May 2024; this is not a pinned current application build. It describes separate controls for aircraft-centre lock and north/aircraft-heading map-up. This corroborates the distinction between following and orientation. Neither competitor was flown or benchmarked.

**Candidate experiment: optional Heading-up in Aircraft framing only.** Keep North-up as the default and keep route, world and panned views north-up initially. Make the effective orientation explicit and define what happens on leaving/re-entering Aircraft framing, without silently changing the selected framing or zoom. Provide a keyboard-operable return to North-up. Use nose heading, not ground track: wind drift and sideways/backward helicopter travel make those different. Defer track-up, arbitrary rotation and rotated chart panning until pilots establish a need.

**Inference:** matching map-up to the nose might reduce mental rotation for local turns, but rotating landmarks may make world orientation harder. Compare both modes with pilots before assigning product priority or claiming a navigation benefit. This is a bounded research proposal, not a proven usability gap.

Implementation requires more than rotating the canvas element. Keep text and controls readable, rotate the north cue truthfully, and make runway/aircraft symbols, trail, off-screen destination pointers and airport hit tests agree with the same transform. Account for all rotated viewport corners when choosing terrain coverage; current tile bounds and rectangle drawing assume north-up. Retain cached world tiles, sampling budgets and the existing update cadence, then measure actual draw cost and coverage during turns before accepting a rendering design. Check heading wrap, cardinal/diagonal headings, world edges, zoom, resize, quality changes and return to North-up. Orientation must never affect destination ownership, bearing/distance values, assistance, flight state or scoring.

Open PRs were screened; none proposes orientation. The merged map-area concept is a design reference, not evidence that live resizing or heading-up has shipped. This research changes no map behavior and includes no rendered, performance or user-study measurements.

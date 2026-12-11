# Aeronaut styleguide

## Current UI direction

Alpine Flight — a cinematic browser flight simulator whose landscape dominates a compact, precise flight deck. Adapted from the dealt true-black-flat direction (seed recorded in .taste-skill), with neutral charcoal surfaces and a single chartreuse signal color.

1. Domain: a playable flight simulator for curious pilots; the first impression should be freedom and geographic scale.
2. Tone: cinematic aviation. The world carries the spectacle, while restrained flight instruments preserve visibility.
3. Palette: custom neutral graphite hsl(210 8% 9%), elevated hsl(210 6% 14%), ivory hsl(60 9% 96%), signal hsl(77 88% 67%). Adapt Ocean Deep's alpine context into the 3D water and atmosphere; keep interface colors neutral.
4. Type: DM Sans 400/500/600 for the interface; Barlow Condensed 400/500 for tabular telemetry. Restrict tracked uppercase to aviation instrument markings and wordmark.
5. Layout: full viewport canvas, a 68px top bar, 16px outer gutters, 290px corner mission panel, a compact instrument strip at the bottom. Phone uses a minimal bar, a two-row telemetry grid and touch yoke.
6. Details: 10px panels, 6px controls, one-pixel subdued instrument boundaries, opaque/translucent charcoal without backdrop blur, no ornamental gradients. Animated world and live telemetry; 160ms control transitions.
7. Name: Alpine Flight.

World is procedural; all geographic and aircraft labels describe an original fictional flight environment inspired by the Alps. No photos, downloaded models, or real-time weather data.

Final UI refinement: instrument labels use sentence case at 11px minimum. Brand uses DM Sans; telemetry uses Barlow Condensed. Controls are anchored around the full-screen world. On phones, the menu exposes Explore, Flight log, Controls, and Weather; the camera pulls back to fit the full aircraft wingspan.

Stall warnings use a compact red banner with ivory DM Sans 600 text. Reserve hsl(0 78% 40%) and hsl(0 65% 25%) for the one-second warning flash; reduced-motion mode keeps the banner steady. Position the phone warning below the mission and navigation panels and the separate GEAR banner.

Rendering refinement — Alpine Clarity: the world is lit and hazed as one system. Valley haze pools low and thins with height (peaks stand clear above it) and warms on the sun's side; it is the only fog model, shared by every fogged material. The lake reads its true depth from the terrain function: pale turquoise shelves, a deep teal basin, a thin foam lap at the shore, sky reflection by Fresnel and a restrained sun glint; fine ripples fade with distance so the far water never shimmers. Meadows stay olive with sun-cured patches, never lawn green. The sky is the aircraft's environment light (paint, glass and metal reflect it); terrain and forest keep the hemisphere light, since sampling the sky there costs more than it shows. Low quality drops the shoreline depth.

Helicopter addition — Alpine Hover: retain Alpine Flight's graphite, ivory and chartreuse instruments, DM Sans labels and Barlow Condensed telemetry in the full-world dashboard. The original Laret H4 uses an ivory cabin, rescue-red belly/fin, reflective blue-grey glazing, dark skids and signal-tipped rotors; no aircraft asset is downloaded. Keep narrow dark cabin framing and a low central live instrument pedestal so the alpine view dominates. Phone cyclic, yaw and collective controls use the existing 6px control corners, one-pixel boundaries and quiet transitions. Preserve the one-metre camera near plane.


Aircraft addition — Alpine Flight continues unchanged in the UI. The specifically requested Boeing 737-800 is the exception to the fictional-aircraft convention above. Its original procedural geometry follows the wingleted NG silhouette; ivory paint, deep teal fin/winglets and a narrow coral stripe connect it to the valley and existing fleet without reproducing an airline livery. Keep DM Sans/Barlow and existing instrument density, boundaries, spacing and motion. The larger airframe gets proportional camera distance with centred phone framing. Control surfaces, fan rotation and gear travel supply the motion; no added ornamental effects or interface palette.

Landing mission — retain Alpine Flight's graphite/ivory surfaces, chartreuse signal, DM Sans labels and Barlow Condensed telemetry. A compact corner card carries target speed, runway-relative guidance and rollout objectives; thin chartreuse world-space brackets and a runway target outline guide the approach. Phones use a full-width mission card and omit the weather/map panels while flying the mission so the cyclic and instruments stay usable. Results reuse panel tokens, 6px controls and quiet transitions, with clear touchdown measurements and retry/free-flight actions.

Fleet expansion — keep Alpine Flight's cinematic aviation tone, neutral graphite surfaces, ivory DM Sans labels, Barlow Condensed telemetry and chartreuse signal. A bounded 320px roster (280px on phones) uses compact radio rows, aircraft names and quiet category badges; its scroll position and focus survive selection. Every choice remains in the existing Explore dialog, whose heading counts the fleet. Original Mira T2, Brenta B6, Sarine C24, Orsino R70, Aven W280 and Silex A3 use ivory airframes with blue, amber, forest, slate, teal and red accents respectively. Analogue single-engine panels, twin-prop monitors and glass passenger decks stay low in the view with narrow cabin posts; the aerobatic bubble canopy has open forward glazing. Retain the one-metre near plane, centred portrait cameras and restrained motion.

Canard addition — Alpine Flight continues unchanged in the UI; the roster heading counts the fleet instead of quoting a number. The original Neris P2 uses the shared ivory airframe with a berry accent hsl(328 40% 33%) on its canard elevators, ailerons, wingtip fins and spinner, plus chartreuse rudders and blade tips. Its glazed tandem canopy runs almost to the nose. The front-seat deck keeps the low analogue panel and an open bubble with no forward posts; the canard halves and their moving elevators sit low in the view on either side. Retain the one-metre near plane, centred portrait cameras and restrained motion.

Utility addition — Alpine Flight continues unchanged in the UI. The original Veyra U9 keeps the ivory fleet airframe with an aubergine accent hsl(318 26% 29%), copper cheat line hsl(24 58% 56%) and warm-yellow prop tips; its silhouette (boxy high-wing cabin, long turbine nose, five-blade prop, cargo door and pod, fixed tricycle gear, low tail) rather than colour sets it apart. Its single-pilot deck follows the fleet cockpit: graphite panel low in the view, chartreuse live values, muted labels, narrow door posts, a slim centre windshield divider and an accent wing carry-through beam overhead.

Transport helicopter addition — Alpine Hover continues unchanged in the UI. The original Sorna H8 keeps the ivory fleet airframe with a slate lower body, sponsons and fin hsl(214 30% 27%), a thin sand cheat line hsl(38 45% 62%) and the chartreuse signal on its five blade tips; the ducted tail rotor is lipped in the same sand. Its silhouette (long rounded cabin, twin roof turbines, enclosed fin rotor, fixed wheels on sponsons) rather than colour separates it from the Laret H4. The transport deck follows the fleet cockpit: a low graphite panel with DM Sans labels, Barlow Condensed values and chartreuse bars for rotor speed, collective (with an ivory hover mark) and shared twin torque; narrow door posts, a slim windscreen divider and a slate overhead beam. The panel keeps a fixed, unsqueezed size inside the gap the HUD leaves (above the instrument strip, between the camera chip and the map); phones swap it for a compact rotor/collective/torque strip between the map and the camera chip, since the HUD already shows speed, altitude and vertical speed. Wheel wording replaces skid wording wherever this aircraft is named. Retain the one-metre near plane, centred portrait cameras and restrained motion.

Cargo transport addition — Alpine Flight's interface is unchanged. The original Montis C90 is the fleet's heavy four-engine turboprop: ivory airframe with a deep olive hsl(84 22% 30%) accent on fin, ailerons, elevators, spinners and cheatline, a pale gold hsl(44 62% 64%) pinstripe, rudder and blade tips, and dark ramp seams. Its silhouette carries the identity — broad high wing, four separate nacelles, deep boxy hold sweeping up into a rear ramp, small flight-deck panes, tall fin and gear sponsons. The transport deck keeps the low graphite panel, narrow mullions and one eyebrow frame so the valley stays dominant; four ivory-knobbed power levers and four matching engine columns are its only additions.

Powered sailplane — the original Varen G18 keeps Alpine Flight's interface unchanged: ivory airframe, indigo-violet hsl(255 28% 38%) rudder, elevators, cheatlines and engine nacelle, and high-visibility chartreuse wingtips, winglets and prop tips. Its silhouette is the long thin wing over a slender pod-and-boom fuselage, one-piece tinted canopy and T-tail. The sailplane deck sits low behind a canopy with no windshield post: airspeed, altitude, a central variometer and a quiet motor/flap/gear readout in the fleet decks' monospace canvas style on the graphite face, chartreuse needles only. The violet keeps it distinct from the Neris P2's berry accent. Motion comes from the mast prop (stopped at idle), long ailerons, flaps, elevators, rudder and rolling wheels; no added effects.

Biplane addition — Alpine Meadow: the original Alba B2 adds no interface palette. Its livery is drawn from the valley rather than the UI: olive doped fuselage hsl(82 24% 30%) echoing the sun-cured meadows, ivory fabric wings hsl(48 24% 90%) shared with the fleet, a polished aluminium cowl, and a single copper hsl(26 58% 50%) line repeated only on the upper wingtips and rudder. Matte fabric with light clearcoat, dark graphite struts and thin wires; no decals or real-aircraft markings. The open-cockpit view keeps the upper wing as a narrow overhead band and the instrument board low and compact, with Barlow Condensed dial numerals in the existing graphite/ivory/chartreuse instrument colours.

Cityliner addition — Alpine Flight continues unchanged in the UI. The original Valnera Q100 keeps the ivory fleet airframe with a restrained ink-blue accent hsl(204 42% 22%) on the fin, cheat line and engine intake lips, plus a thin glacier pinstripe hsl(188 34% 62%); its silhouette (high swept wing, four separate underwing pods, tall T-tail, gear sponsons) rather than colour sets it apart from the twin-engine jets. Its two-crew deck follows the glass passenger decks: graphite panel low in the view, chartreuse live values, muted labels, narrow side posts, an offset centre post and an accent overhead edge. The engine column states that its four N1 bars read one shared spool.

Alpine Regions — the world grows to 70 km without new UI or palette. Every region shares the Alpine Clarity terrain shading (olive meadow, rock by slope and height, snow above ~1,600 m), the one valley-haze fog and the one lake shader, so the regions read as one landscape. Character comes from landform and scatter, not colour: Serein Basin is broad open water with wooded islands and low soft foothills; Val Verdance is a dry meadow floor between steep ranges with forest stands; Orvane Plateau is open rolling tableland with sparse groves and flat-topped buttes. Passes and the gorge keep the range's own relief on their walls. Names stay original and fictional, alpine in sound.

Airport network — Alpine Airfields: no new interface or palette. The four new fields reuse Alpine Field's world materials (graphite asphalt, ivory paint, sand walls, slate roofs, smoked glass, warm runway lamps) and the same orange-and-ivory windsock; character comes from form and setting rather than colour. Orvane Regional is the one large field: glazed terminal, tower and arched hangars on a broad concrete apron with full runway paint. Verdance Meadow is a mown olive strip with lighter mown lanes, white boards and timber buildings under slate gables. Serein Lakeside keeps a pale shore terminal and a small tower. Col de Brume is a stone hut and hangar under steep roofs on gravel. Grass and gravel stay in the valley's olive and stone, never lawn green.

Airport selection — Alpine Flight continues unchanged. The Explore dialog adds an Airfield radio list beneath the aircraft roster, built from the same rows (map pin in place of the plane, Barlow Condensed ident, one line of region · runway length and surface · elevation). A third line rates the field for the current aircraft: chartreuse for a good fit, ivory for a tight fit, the existing danger coral for an unsuitable one. The chosen field's two runways sit beneath as a 6px segmented pair with their headings in Barlow Condensed. Choosing a field moves nothing; separate full-width buttons land there, start in the air, or depart there. A landing brief for an unsuitable aircraft replaces the start button with a quiet bordered notice and secondary buttons for the fields that suit it.

Navigation map — Alpine Chart: no new interface palette. The map draws the world from its own height function as a quiet relief (teal water, olive valley floors through grey-green slopes to pale rock, north-west hillshade, a faint contour every 200 m) under the existing graphite panel. Chartreuse belongs to the aircraft, its dashed trail, the destination's runway, ring, approach centreline and edge pointer; other runways are ivory bars to scale, a dotted ivory line is the route. Place names are DM Sans 11px ivory with a graphite halo, regions slightly dimmer; airport idents and the bearing/distance readout are Barlow Condensed. Labels give way rather than overlap, and the small map shows idents and few places. Framing (Route / Aircraft / World), zoom and the chart open from 6px controls in the map title, 32px under touch. The chart is a wide dialog: map left, readout tiles, segmented framing and a destination list built like the airfield rows on the right; it stacks on phones.

Navigation ground motion — Alpine Chart continues with the same tokens and type. Track / Groundspeed add one compact two-column row inside the small map, sentence-case DM Sans labels above Barlow Condensed values; phones retain the full labels within the 142px map. The chart keeps its existing map/sidebar composition, compact paired label/value tiles and a full-width estimated-time row with a plain-text availability reason. Mission map visibility, instrument labels and control sizes stay unchanged.

Customization settings — Alpine Flight continues unchanged. The existing settings dialog grows into sectioned rows (muted sentence-case section titles, one-pixel row rules) with a sticky title so close stays in reach while it scrolls. Ranges keep the chartreuse thumb on a 3px graphite track inside a taller touch target, labelled in DM Sans with the current value in Barlow Condensed chartreuse; the camera view is a 6px segmented control built like the chart framing. A quiet "Show hidden panels" panel button stays on screen while any display element is hidden (beside the map and HUD tool buttons, or top right with the panels hidden) and restores everything; warnings and an active mission card are never hidden. No themes, liveries or new palette.
Outer Regions — the world grows to 140.8 km without new UI or palette. The original 70.4 km world sits unchanged inside the Divide, its old rim kept as a ring of ranges, and a new rim closes every edge in mountains. The four outer regions share the Alpine Clarity terrain shading, valley haze and lake shader with everything else, so character comes only from landform and scatter: Vauclair Glaciers is a U-shaped trough under snowbound cirques ending in the finger lake Lac Long; Calmeterre is an open lowland of terraces, copses and the meandering Calme with its oxbows below the Orvane Escarpment; the Aurin Coast is an inland sea with a rocky archipelago, a low coastal plain and the steep-walled Fjord de Lisse; the Cendre Highlands are a lava tableland with a caldera lake, cinder cones and lava tongues. The chart labels them like the other regions (DM Sans 11px, slightly dimmer). Names stay original and fictional, alpine-French in sound.

Fleet variety — Alpine Flight continues unchanged in the UI; the roster heading still counts the fleet. Four original airframes keep the ivory fleet paint and take one accent each, distinct from the existing ones: the Rava R6 racer ultramarine hsl(230 64% 40%) with a saffron hsl(46 86% 58%) pinstripe and prop tips; the Cervin P6 push-pull twin terracotta hsl(12 46% 40%) with a pale sand line; the Lodra H20 tandem helicopter mustard hsl(42 72% 50%) over a graphite lower body, with chartreuse blade tips; the Taris F12 interceptor two-tone cool grey with a single restrained bronze hsl(32 40% 42%) fin cap and line, gold-tinted canopy. Silhouette carries identity (long racing nose and bubble, centreline props between twin booms, two rotors over a long cabin with no tail rotor, twin nozzles and canted twin tails). Their decks follow the fleet cockpit: a graphite canvas panel in the gap above the instrument strip on desktops, a compact strip between the map and the camera chip on phones, chartreuse live values, thin frames, nothing nearer than the one-metre near plane. Afterburners stay shorter and dimmer than the Arolla F7's.

Flight-path marker — Alpine Flight continues unchanged; the marker is opt-in and adds no palette. A thin 1.5px chartreuse circle with two short wings and a fin (34 × 22px) marks the actual direction of travel, distinct from the ivory 55% centre crosshair. It sits first in the HUD so every panel, warning, the map, mission card and touch controls draw over it, has no fill (world cues stay visible through it), carries the crosshair's soft graphite drop shadow, and is never animated, smoothed or clamped to an edge: off screen or too slow, it is simply absent.

Wheel brakes — Alpine Flight continues unchanged. Fixed-wing phones get one hold-to-brake "Brake" button in the slot the helicopter-only yaw buttons use (never shown together): the existing 6px control corners, one-pixel boundary and translucent panel, DM Sans 500 label, turning chartreuse with graphite text while held. The brake state is announced through the existing flight notice; no new palette, icon or panel.

Airspeed envelope — Alpine Flight continues unchanged; no new palette. Under the fixed-wing airspeed tape a 2px rule marks the usable range. Solid existing danger coral is beyond a limit: up to the effective stall speed for the current flaps and bank, and from the overspeed red line, which has a 1px, 9px-tall tick. Dotted marks a margin: coral for the 20% above stall, ivory for the upper caution band. The sentence-case instrument label names the state (Low speed / High speed / Overspeed), so colour is never the only cue. Overspeed tints the label, number and unit coral. The OVERSPEED notice uses the flight notice's coral warning text without the stall banner's red flash; on phones it takes the stall banner's slot below the panels and the GEAR banner. Rotorcraft show the original plain tape.

Pitch trim — Alpine Flight continues unchanged; no new palette, icon set or panel. The flight deck adds one quiet "Trim +3.5°" readout beside Gear and Flaps in the throttle cell (muted label, chartreuse when off neutral, click for neutral; the cell widens slightly above 1150px so all three keep one line). Phones get a compact column between Brake and Power: two 34px ▲/▼ hold buttons with the 6px corners, one-pixel boundary and translucent panel, turning chartreuse with graphite icons while held, and between them the value in Barlow Condensed chartreuse under a muted 11px "Trim" label, which taps to neutral. Helicopters and the free-attitude aerobatic types show N/A or hide it.
Checkpoint course — Alpine Flight continues unchanged. The course reuses the landing mission's corner card (DM Sans phase line in chartreuse, Barlow Condensed course time and gate count, muted objective, 6px Retry / Free flight buttons) with one row of 3px gate pips: chartreuse for flown, ivory for next, the border grey for later. In the world the next gate is a chartreuse frame of 3.5 m bars, later gates are ivory at half opacity, and thin translucent graphite poles drop to the water; passed gates disappear. All of it is fogged with the valley haze and depth-tested, with no glow, gradient or new palette. The brief and the result reuse the landing brief and result panel; phones start the course from Menu → Explore so the free-flight card keeps its height. On phones the running course card is compact so the first gate shows below it: the phase line replaces the title, course time (and best) share a row with Retry / Free flight, one cue line, and the rules stay in the brief.
Wind — Alpine Flight continues unchanged; no new palette, icon or panel. The Weather dialog adds one "Wind" section beneath the light presets: a settings row with the preset in DM Sans 500 (Calm air, or "Gusts · 260° 14G24 kt") over a muted one-line description, and a 6px Calm / Breeze / Gusts segmented control built like the camera view. The weather panel's second line reads the real wind ("Wind calm", "Wind 240° at 8 kt"). The existing orange-and-ivory windsocks point downwind and extend with strength; no other world cue is added.

Runway wind — Alpine Flight continues unchanged; no new palette, icon set or panel. The selected runway's wind sits in one bordered 6px block inside the Explore airfield detail and the landing brief: a 30px runway-up diagram (a grey runway bar and an ivory arrow of where the reported wind goes), a DM Sans 500 headline (chartreuse into wind, the danger coral for a tailwind worth turning round for, ivory otherwise), and one line per runway with the designator in Barlow Condensed. Words always say head/tail and the crosswind side, so colour is never the only cue. A suggested switch is one secondary button, "Use runway 29 · into wind", that only selects the runway. The map panel adds one Barlow Condensed row under the destination (an arrow pointing downwind on the north-up map, the runway, "Now Head 6 · Cross 6 L kt"), dropping the runway label on phones; the mission card adds one 11px "Wind now" line, since phones hide the map while a mission flies.

Touchdown feedback — Alpine Flight continues unchanged; no banner, panel, palette or icon. Contact is felt, not shown: a short synthesized thump with a tyre chirp or skid scrape, kept quieter than the stall and gear horns, and a camera settle of a few centimetres along the camera's own up axis that ends at rest within 0.42 s and never turns the view. Reduced motion keeps the sound and drops the settle.
Crosswind practice — Alpine Flight continues unchanged; no new palette, icon or panel. It is a landing mission, so it reuses the landing card, world cues, brief and result panel. The flight card's third DM Sans chartreuse entry opens the brief (phones: Menu → Explore, so the free-flight card keeps its height). The brief's wind, crosswind, headwind and crab readings use the landing result's metric grid a size down (22px Barlow Condensed values). On the card, the runway-wind advisor's existing Wind now line reads the practice wind (no second readout), and the cue line names the drift and the key, or on phones the bank, that corrects it. The result adds two tiles, Crab on final and Crosswind, and one sentence of advice.

Heading select — Alpine Flight continues unchanged; no new palette, icon set or panel style. The heading instrument keeps its large current heading in Barlow Condensed; beside its label sits one 22px "Sel 090°" bug chip (30px under touch) with the 6px corners and one-pixel boundary: a hollow subdued dot and ivory value when a heading is only selected, a filled chartreuse dot, chartreuse value and chartreuse boundary while flight assist holds it, and "---" when nothing is chosen. It opens a compact 268px selector above the strip, built from the panel token (full width of the strip on phones): a DM Sans title and close, −10 / −1 / entry / +1 / +10 in one row of 6px controls with Barlow Condensed numerals (42px tall under touch), a muted "Now 042° · Selected · not held" line, and a secondary "Use current" beside an ivory primary "Hold heading" that turns chartreuse as "Holding 090°". Invalid entries use the existing danger coral on the field boundary and line. Helicopters show the plain heading instrument.

Altitude reminder — retain Alpine Flight for pilots glancing between the world and altitude telemetry. The tone is precise cinematic aviation, with no additional decorative treatment. Use the existing graphite surfaces, ivory labels and chartreuse armed status rather than a new alert palette. Keep DM Sans 400/500 labels and Barlow Condensed 500 target values. Anchor the desktop selector over the instrument strip, clear of camera tools; on phones occupy the strip itself so touch controls and mission cues remain exposed. Use an opaque surface there, one-pixel token borders, 6px controls and existing quiet transitions; stall/terrain/overspeed always own the notice slot first. This remains **Alpine Flight**.

Stall recovery — Alpine Flight continues unchanged: the Mira T2 exercise reuses the graphite mission card, chartreuse phase line, DM Sans guidance, Barlow Condensed speed/stability readings and quiet result panel. The active card stays compact above warnings and the touch yoke; phone entry is Menu → Explore. Explicit aircraft switching lives in the brief. No new palette, type, motion or ornamental graphics.

## Aircraft appearance — Paint Hangar

1. Domain: pilots personalize the selected aircraft while keeping their place in the flight; the airframe is the immediate visual focus.
2. Tone: precise aviation workbench, continuing Alpine Flight's cinematic restraint with a clearly lit model and quiet controls.
3. Palette: retain the existing custom graphite, ivory and chartreuse tokens; Charcoal & Ember's restrained dark surfaces inform a lifted graphite `--paint-stage` at hsl(210 8% 17%), while chartreuse remains selection and focus. The preset swatches represent aircraft paint, never interface colors.
4. Typography: retain DM Sans 400/500/600 for names, labels and actions and Barlow Condensed for hex values and registration details, without adding fonts.
5. Layout: asymmetric workbench, a flexible aircraft stage beside a 338px control rail in a bounded 980px dialog. Phones stack a pinned 270px preview above scrolling controls, with the title and close always in reach. Explore places Customize appearance beside the selected aircraft name above the roster.
6. Details: 6px controls, one-pixel rules, 44px color/action targets, restrained 160ms existing transitions, no decorative motion or gradients. Preset names, hex values and text status accompany every color signal. The preview rotates only on explicit buttons and renders on demand using the existing renderer and shared model resources.
7. Name: Paint Hangar. Apply and remember edits immediately per aircraft; Factory and Restore aircraft colors recover every original shade for the current aircraft only.

Vela cockpit — continue Alpine Flight's cinematic aviation tone and existing graphite, ivory and chartreuse tokens. DM Sans 500 labels and Barlow Condensed 500 flight values replace the old decorative artwork with a quiet live deck. Keep narrow side posts and an open centre windshield. A fixed-size wide panel sits below the horizon between the corner panels and the HTML instruments; a separate compact phone panel sits below the full navigation readout and above the camera chip. Use one-pixel subdued divisions, no decorative gradients or animation, and state-driven texture updates. Label the twin engine bars as one shared simulated spool and configuration as selected settings; the phone deck gives its limited space to power and configuration while the HTML instruments retain flight values.

Sova U1 — continue Alpine Flight for low-speed sightseeing, with a light open silhouette rather than an enclosed cabin. Use ivory fabric hsl(48 24% 90%), petrol tubing hsl(176 40% 25%), sand trim hsl(34 45% 62%) and dark seat/prop details; chartreuse stays on the safety tips. Paint body/accent/stripe roles independently, protecting blades, rubber and metal. The low graphite instrument board uses DM Sans labels, Barlow Condensed values and chartreuse mode text. Desktop gets airspeed, altitude, signed VSI and shared engine spool; phones give their limited space to spool, mode and the fixed-gear/no-flaps label. Keep the board between existing HUD panels and clear of touch controls; no new fonts, decorative motion or interface palette.

Crash debrief — Alpine Flight continues unchanged; no new palette, icon or panel. The free-flight crash card says why the flight ended instead of a generic retry: a coral DM Sans 11px eyebrow with the warning icon ("Flight ended · Vela J8"), a sentence-case cause as the title (Hard landing, Landed with the gear up, Too fast to land, Wingtip caught the ground, Flew into terrain, Into the water, Uneven ground), one or two plain tips, then a three-tile row of the measured sink rate, speed and bank in Barlow Condensed against the aircraft's own landing limits. A broken limit turns its value and its "Over 591" line the existing danger coral; within limits reads a subtle "Limit 17°", so words carry the state as well as colour. A muted line gives flight time and distance. The ivory "Restart flight R" button keeps the card's primary action; a landing fault adds a secondary "Practise a landing mission" that opens the landing brief. Left-aligned, 380px, panel surface; phones centre it at full width with the R key hidden.

Pause summary — Alpine Flight continues unchanged; no new palette or panel. The pause card shares the crash debrief's 380px left-aligned layout: a muted 11px eyebrow with the small round pause mark ("Flight paused · Vela J8"), the "Enjoy the view." title, one DM Sans line of where the flight is (the mission panel's title, height above the ground or "on the ground", and speed), then a three-tile Barlow Condensed row of flight time, distance and highest altitude. The ivory primary is "Resume flight P"; beneath it two raised secondary buttons, "Restart flight R" (it reads "Retry mission" while a mission or exercise runs) and "Flight log". Phones centre it at full width with the key hints hidden.

Ardea G2 — continue Alpine Flight with a compact sightseeing gyro: terracotta body hsl(14 62% 48%), graphite frame hsl(210 14% 24%) and an ivory stripe hsl(44 38% 88%); chartreuse stays on the rotor and prop tips. Paint body/accent/stripe roles independently, protecting blades, glass, rubber and metal. Its board follows the Sova U1 board: DM Sans labels, Barlow Condensed values, chartreuse mode text; desktop adds rotor rpm beside the flight values, phones give their space to rotor and engine. No new fonts, decorative motion or interface palette.

Strale W4 — continue Alpine Flight with the shared fleet builder: ivory body, olive accent hsl(84 22% 30%) on the cowl, wingtips and tail, and a yellow stripe hsl(45 72% 58%) on the cowl lip, fuselage ribbon and rudder; blade tips keep their own protected material. The cockpit reuses the single-seat dial deck under the Silex A3's open bubble frame. No new fonts, palette or interface components.

Flight log outcomes — Alpine Flight continues unchanged; no new palette or panel. Each log row is two lines: the aircraft name in DM Sans 500 over a muted line of date, distance and highest altitude; on the right the flight time in Barlow Condensed over how the flight ended: "Landed" / "3 landings" in chartreuse, "Crashed" / "Crashed after 1 landing" in the danger coral, "Ended in the air", "On the ground" or "In progress" muted. The words always say the outcome, so the colour only repeats it. One muted line under the totals counts saved flights and landings and names the highest altitude. Older entries without an outcome show no tag.

Merla D4 — continue Alpine Flight with the shared fleet builder: ivory body, burgundy accent hsl(352 55% 38%) on wingtips, tail and prop spinners, and a sand stripe hsl(40 55% 62%) on the fuselage ribbon and rudder; blade tips keep their own protected material. The cockpit reuses the twin-prop flight deck. No new fonts, palette or interface components.

Roster filters — Alpine Flight continues unchanged; no new palette or panel. A row of 28px chips (32px under touch) sits between the Aircraft heading and the roster: All, Jets, Props, Rotorcraft and Aerobatic, each with its count in Barlow Condensed. Chips use the 6px corners and one-pixel border. The pressed chip takes the raised surface, a chartreuse border and a chartreuse count, and is announced with aria-pressed. Family comes from engine and flight model, so new aircraft sort themselves; Aerobatic cuts across families, and empty filters are left out. Filtering hides rows in place inside the 320px roster, keeps the choice while you change aircraft, and the heading reads "4 of 25 shown". Arrow keys move only through visible rows. Phones let the chips wrap.

First-flight coach — Alpine Flight continues unchanged; no new palette, icon or panel. A new pilot is coached once through four steps (take control, pitch, bank to turn, power), each completed by doing it in free flight, never by pressing a particular key. The card takes the notice slot: 380px at top centre on desktops; on phones full width between the map and the camera chip, with the title inline with the tip. It uses the overlay panel, a muted 11px "First flight · 2 of 4" eyebrow, four 3px pips (chartreuse done, ivory now, border grey later) and a quiet "Skip tips" on the right. Below sit a DM Sans 500 title and one muted sentence whose wording follows the aircraft (assist or hover hold, yoke or cyclic, collective) and the input device (keys or touch). Any notice or warning takes the slot first, and the coach waits out pauses, dialogs, missions and the ground. Finishing shows "You have the aircraft." for a few seconds with a chartreuse "Open Explore" (desktop only). Finishing or skipping is remembered on the browser; Controls → "Show first-flight tips again" replays it.

Phone free-flight stack — the map sits top right on phones, so in free flight every notice and warning (ground hint, stall, terrain, overspeed, altitude reminder) shares one full-width slot just below it, the slot the first-flight coach uses; the coach always yields to them. GEAR sits on the left under the flight card. The map and HUD toggles form a row at the right end of the camera chip's line. Nothing in the top half overlaps the map. Missions keep their own phone layout (full-width card, no map).

Phone gear and flaps — Alpine Flight continues unchanged; no new palette or icon. Phones hide the throttle cell that holds Gear and Flaps on desktops, so fixed-wing phones get a compact pair of 53 × 34px buttons under Brake, built like the trim readout. Each has the 6px corners, one-pixel boundary and translucent panel, a muted 11px DM Sans label over a Barlow Condensed value ("UP" / "DOWN", "0°" / "15°" / "30°"), and the value turns chartreuse when the gear is down or the flaps are out. While the GEAR warning is on, the gear button takes the danger coral border and value. Fixed gear or no flaps hides that button; helicopters show neither. On touch screens the crash debrief tips name these buttons instead of keys.

Airfield filters — the roster's chip row repeats above the Explore airfield list: All, Can land (fields rated a good or tight fit for the current aircraft), Paved and Grass, each with its count. Chips, pressed state, in-place hiding, the "6 of 10 shown" heading and arrow keys that skip hidden rows all behave exactly as in the roster. The two rows filter independently and both survive choosing an aircraft or a field.

Phone power readout — the label between the phone + / − buttons becomes a two-line readout built like the trim one: a muted 11px "Power" (or "Collective") over the live setting in Barlow Condensed chartreuse ("72%", "100% AB" with the afterburner lit). The column tightens its gap so the controls keep their place.

Desktop map tools — the map and HUD toggles follow the navigation map, whose height grows with its rows. They form a row over the map's top-right corner when the weather panel leaves room, and a column beside its top-left otherwise (short laptop screens). With the map hidden they return to their place on the right edge. On screens under 730px tall the decorative place label is left out rather than drawn over the camera chip, and the first-flight coach yields to the GEAR warning as it does to notices.

Loading progress — the loading screen names each start-up step under the wordmark in the existing muted 12px line ("Starting the flight engine", "Shaping the valleys, lakes and forests", "Rolling out the Vela J8", "Clearing for take-off"). The chartreuse 2px track, now 180px, fills to each step's share instead of sweeping endlessly, easing in 0.4 s; reduced motion jumps. It is a labelled progress bar for assistive technology. No new palette or icon.

Units — Settings → Flight has a "Units" segmented control built like the camera view: "kt · ft" (default) or "km/h · m". It changes the pilot's own speed, height and climb wherever they are read out: the instrument strip (KM/H, M, M/S in the same uppercase unit style; climb in m/s to a tenth), the AGL line, the pause card, the crash debrief (sink in m/s, speed in km/h, against the same limits) and the flight log. The navigation map and chart, mission cards and briefs, and the altitude reminder stay in knots, feet and nautical miles, as the setting's description says. Restore defaults returns to kt · ft.
Units follow-up — with km/h · m chosen, the map and chart groundspeed read km/h, and the altitude reminder shows, accepts and announces metres MSL: "Altitude reminder · m MSL", −500 / −50 / +50 / +500 steps, ↑↓ ±50 m, PgUp/PgDn ±500 m, "Enter 0–18,288 metres MSL", "Approaching 1,500 m MSL". The reminder still works in feet underneath, and whole metres round-trip exactly. Distances stay in nautical miles, and mission briefs and cards keep knots and feet.

Wind instrument — the desktop instrument strip gains a "Wind" cell between G-force and Throttle, built like its neighbours: the sentence-case label, then a small chartreuse arrow drawn nose-up and pointing where the air is going (a headwind points down at the pilot, a crosswind from the right points left), beside the wind speed in Barlow Condensed with the strip's uppercase unit, and one muted line of components for the aircraft's own heading ("Head 8 · 6 R", "Tail 3 · 15 L", "Calm"). The side letter carries the crosswind; the full words are in the cell's title and screen-reader label. The arrow eases 0.3 s the short way round (reduced motion: instant) and fades out in calm air. It follows Settings → Units. Phones leave it out: the map's wind row stays the phone's wind readout. Below 1280px the cell and the vertical-speed cell narrow so the throttle cell keeps Gear, Flaps and Trim on one line.

Flight log routes — each log row opens with a 56 × 36px route sketch on the raised surface (6px corners): the flight's path drawn north-up as a 1.4px ivory line at 62%, a muted dot where it started and a dot where it ended in the outcome's tone (chartreuse for landings, the danger coral for a crash, ivory otherwise). Short hops keep a 1.5 km scale, so a circuit does not swell to fill the tile. The current flight draws its path so far. Entries saved before routes keep an empty tile, so the rows stay aligned. Each saved flight keeps at most 48 whole-metre points.
Flight log replay — a saved flight's route sketch is a button: it opens the navigation chart framed to fit that route (a free framing, so pan and zoom carry on from there). The chart draws the route as a dotted 2px ivory line under the live chartreuse trail, a muted dot at its start and a dot at its end in the outcome's tone. One bordered line above the readout names it ("Showing your Mira T2 flight of Dec 8 · 4.9 NM") with a quiet Hide that returns to Route framing. The replay lasts for that visit to the chart only. The current flight's tile stays a picture, since the chart already draws the live trail.

Landing rate — in free flight every touchdown reports itself in the existing toast: "Touchdown 180 fpm · Smooth" (m/s with metric units). The grade is the sink rate as a share of the aircraft's own touchdown limit: Butter under 20%, Smooth under 40%, Firm under 70%, Hard beyond. Butter and Smooth turn the toast text chartreuse and Hard the danger coral; Firm stays ivory. The words always carry the grade. Missions keep their own scoring and show no report. The flight log keeps each flight's gentlest touchdown ("best landing 20 fpm"), and the highlights line names the smoothest across the log.
Personal-best landings — each aircraft keeps its gentlest free-flight touchdown on this browser, apart from the 20-flight log. Beating it adds "· Personal best" to the touchdown report. The Explore roster shows it as a third line under the aircraft ("Best landing 10 fpm · Butter") in the grade's tone (chartreuse for Butter and Smooth, ivory for Firm, the danger coral for Hard), in the pilot's units. Aircraft without a record keep their two lines.
Runway touchdowns — when a free-flight touchdown is on a runway surface, the landing report adds a second, muted 11px line: "Runway 36 · 320 m past the threshold · on the centreline" (or "4 m left of the centreline"). Distance is in metres from the threshold of the runway in use (the reciprocal when landing the other way), rounded to 10 m. Touchdowns on grass, roads or beside the runway keep the single line.

## Main menu — Alpine Flight opens on the world

The game no longer drops into the HUD: it opens on a full-bleed main menu over the live 3D world. The selected aircraft is parked on the selected runway and seen in a slow cinematic swing behind its quarter (34° lens). On desktops the aircraft is framed right of the type; on phones it rides high above the buttons. The top bar, HUD and toasts step aside.

- **Legibility scrim.** One dark scrim from the left (bottom on phones) carries the type over the scenery. It is the only gradient, and it is functional, not ornamental.
- **Type.** A small chartreuse kicker (family and type: "Jet · Twin turbofan"). The aircraft name in DM Sans 500 at 78px (40px on phones), −2.6px tracking, with round ‹ › buttons that switch the aircraft and its 3D model live (← → keys too). One muted line of character, then three specs in Barlow Condensed between hairlines: cruise, top speed and stall, or hover, lift and touchdown sink for rotorcraft, in the pilot's units.
- **Choices.** One ivory primary "Free flight" (take off from the selected runway; Enter), which turns chartreuse on hover. Below it a list of quiet rows with hairline rules: Start in the air, Missions, Career, Settings. Hover and the open panel indent the row behind a 2px chartreuse bar. On phones the four become a 2×2 grid of outlined tiles.
- **Panels.** Missions and Career slide in on the right (full screen on phones) on the overlay surface. Missions lists the four activities, each opening its brief. Career is the pilot record: time, distance, landings, aircraft flown and the personal-best landings in their grade tones.
- **Foot.** A pill with the selected airfield ("Alpine Field · QAAF · runway 36 · Change", which opens Explore) and a muted key hint.
- **Returning.** The brand mark in the top bar and "Main menu" on the pause card return here; starting any flight elsewhere (Explore, briefs) leaves the menu. `?start=…` and `?menu=off` skip it.

### Main menu hangar
The menu's aircraft stands in a hangar built around it while the menu is open (`src/menu-hangar.js`) and gone when you fly:
- an arched graphite skin on steel ribs, with a heavier frame at the open door behind the camera;
- warm emissive strip lights along the roof and low wall lamps;
- a studio backdrop of tall pale light panels across the back wall;
- a dark concrete floor with chartreuse parking marks (centreline, stop bar, wing-walk guides). On High the floor is a tinted mirror that reflects the aircraft and the lights; Balanced and Performance use glossy concrete.

The arch grows with the aircraft (radius 1.32 r + 3 m, up to 64 m) so a microlight and the widebody both fill it. The camera swings slowly across the front quarter, always inside the arch and short of the door. The scene adds no lights: the aircraft keeps the sun, and the glow comes from emissive materials. Under the menu only the set is drawn (the hangar, aircraft and lights share a camera layer), so nothing outside shows through. That also makes the menu far cheaper than the world: 68k triangles and 74 calls on Performance, against 844k and 217 in flight.

### Main menu shots
The menu is directed, not static. Three shots cut in turn every 9 s (16 s with reduced motion). Each cut, and each change of aircraft, opens from dark over 0.8 s (reduced motion cuts straight).
- **Front quarter**: the type's companion. A slow swing across the nose, the light-panel wall behind.
- **Low quarter**: low off the left rear quarter, the long side profile and its mirror reflection, the daylit door beyond.
- **Out of the door**: high behind the tail, looking past the aircraft at the daylight in the open door: a sky-to-meadow glow that stands in for the world, which is not drawn under the menu.

Shots are pure poses in the hangar's frame (`menuShot` in src/menu-hangar.js). Tests keep every pose inside the arch and between the door and the back wall for every aircraft size and both framings. The footer adds a weather pill ("Clear skies · 14:32 · Change") beside the airfield pill; it opens the weather dialog.

## World map selector
The airfield pill on the main menu ("World map", or M) opens a full-screen map of the whole world to choose where to fly (`src/world-map-screen.js`, arithmetic in `src/world-map.js`, styles in `src/world-map.css`). It replaces the jump to Explore.
- **The map.** A painted relief, not chart tiles: hypsometric tints from valley meadows through the olive plateau and brown rock to snow, water by depth with a pale shoreline, hillshade lit from the north-west. A worker (`src/world-map-worker.js`) paints the world at 1024 px and, once the map stops moving close in, a sharper patch of what is on screen. A faint 10–20 km grid and the world's edge frame it. Region names in spaced caps, lakes and the sea in pale blue italics, peaks with ▲.
- **Pins.** A dark disc with a bar along the runway, ringed chartreuse (good fit for the aircraft), amber (tight fit) or grey (too small); bigger for the long-runway airports, smaller for strips. The selected pin fills with its colour and pulses. Names sit right of their pins, or left when that side is taken, and never under the panels.
- **Regions.** A rail on the left (chips across the top on phones): Whole world and every region with its airports. Choosing one flies the map there (a 1.1 s ease, zooming on a log scale; instant with reduced motion). The map opens on the whole world and flies in to the departure's region.
- **The card.** On the right (a bottom sheet on phones): a preview chart of the field (relief with 20 m contours, the runways and apron to scale, the departure end in chartreuse, tinted by the chosen conditions), kind and region, name, ident, five facts in Barlow Condensed, the summary, any caution in coral, the fit for the selected aircraft, the departure runway chips and three condition tiles (Clear skies 14:32, Golden hour 18:45, Cloud cover 11:20) that set the weather at once. Actions: ivory "Fly from here" (Enter) and "Set as departure", which reparks the hangar at the field.
- Escape or the Hangar button returns to the menu. ← → step through the airports west to east.

### World map: air starts, missions, weather and search
- **Air start anywhere.** A click on the map (not a drag) drops a chartreuse marker with the aircraft rotated to its heading and a dashed track ahead. The card turns into an air-start card: "Over Mont Argent" or "2.1 km east of Pas de Cendre", the nearest field and its distance, altitude, height above the ground, heading and ground elevation (Barlow Condensed), Low / Cruise / High chips (300 / 900 / 2,000 m above the ground, never less than half that above the ground 3 km ahead), and ⟲ 15° · field ident · ⟳ 15° to turn. "Start in the air" starts at cruise (hovering in a rotorcraft) with flight assist on. "Back to airports" (or Escape) returns to the field.
- **Missions layer.** "Missions 34" in the layer chips draws every catalog mission's route, dashed in its kind's colour (cargo amber, tour teal, race coral, landing chartreuse, rescue rose, aerobatic violet), with a lettered badge on its first leg (ringed once flown). A badge opens the mission card: kind and difficulty, name, tagline, route length, stops, objectives, best stars, the first paragraph of the briefing and the aircraft it is built for. "Open the briefing" opens the mission's brief.
- **Weather on the map.** The condition tiles also restyle the map: a soft-light grade (warm at golden hour, cool grey under cloud) and world-anchored clouds with offset shadows, few for clear skies and a thick deck for cloud cover. Clouds thin as the map zooms in, and the Clouds chip hides them.
- **Search.** A pill above the map ("/" focuses it) finds fields by name or ident, regions and places, accents ignored. A field selects, a region frames, and a place drops an air start over it.

### World map: the 3D preview
The card's preview opens in **3D** (a 3D / Chart switch sits at its top right; Chart is the flat contoured chart). The 3D view is a diorama (`src/world-map-diorama.js`, its own small WebGL renderer):
- a square block of the world's real terrain around the field, air start or mission route;
- its top wears the same chart: relief, runways and the departure end, route, track;
- its sides are cut earth darkening to a flat base, the terrain raised ×1.25 (×1.6 for big blocks);
- it turns once a minute under a sky gradient for the chosen weather (blue for clear skies, violet to amber at golden hour, grey under cloud) and holds still with reduced motion;
- the camera looks down at 30°, or steeper over mountains, so a ridge never hides the subject;
- an air start hangs a chartreuse dart at its starting altitude with a dashed line down to the ground.

Mission badges crowded at one airport fan out in a ring around it, clear of its pin.

## Glass HUD — the flight view
In flight on screens wider than 800 px, the instruments are frosted glass over the world, not a dark strip under it (`src/glass-hud.js`, `src/glass-hud.css`; Settings → Glass HUD, on by default; off restores the classic shell).
- **Chrome recedes.** The top bar floats over the sky on a soft dark fade, without its navigation (the main menu and pause card carry it): just the brand mark and round glass buttons for sound, settings and fullscreen. The key-hint row, the weather card and the scene label leave the flight view, and the mission panel drops its activity list in free flight. The remaining panels (mission, map, camera, autopilot) are translucent with a 14 px backdrop blur and a hairline light border. This is a deliberate exception to "no backdrop blur" for the flight view only.
- **Tapes.** Speed (left) and altitude (right) stand 330 px and 246 px either side of the view's centre, 250 px tall and fading at both ends. Each has a dark readout box with ivory digits (Barlow Condensed 27 px).
  - Speed: red/amber envelope bands, a chartreuse 6-second trend line, and GS plus Mach (jets) under it.
  - Altitude: the altitude reminder's chartreuse bug, R (height above ground, green, amber below 300 m) under it, and a vertical-speed dot beside it on a scale that is linear to ±1,000 fpm and compressed to ±6,000.
  - Clicking the altitude readout opens the altitude reminder beside the tape.
- **Heading tape** above the systems bar: ±35°, cardinals in chartreuse, the selected heading as a chartreuse caret. Its readout opens the heading selector above it.
- **Systems bar** at the bottom centre, a glass pill:
  - a power arc and percentage (Thrust with AB on jets, Power on propellers, Collective in teal on rotorcraft, with Rotor % and a Drift vector);
  - Gear with three green lights when down, hidden for fixed gear and skids;
  - Flaps, Trim (hidden when not applicable), G and Wind with its relative arrow;
  - the clock with round restart and pause buttons.
  Every button presses the classic control, which stays in the page.
- Phones keep the touch layout for now.

### Glass HUD: ladder, bank scale and H modes
- **Pitch ladder** about the view's centre (the nose), rolled against the bank (right wing down tips it anticlockwise), lines every 5° within 12° of the nose:
  - the horizon is a long chartreuse line with a 88 px gap for the aircraft;
  - climb lines are solid ivory with tips toward the horizon and numbers at both ends; dive lines are dashed;
  - lines fade toward the ladder's edge;
  - the scale is the view height over the camera's vertical field of view, so from the cockpit it lies on the real horizon, and in the chase camera it reads as an attitude indicator.

  `src/hud-ladder.js` (pure) holds `attitudeLadder`.
- **Bank scale**: a fixed arc above the centre with marks at 10, 20, 30, 45 and 60° (long at 0, 30, 60), and a chartreuse sky pointer that turns against the bank (amber past 60°).
- **H with the glass HUD** cycles full → minimal → clean, remembered in settings (`hudMode`). A glass chip at the top names the mode for two seconds ("Minimal HUD · H · clean view").
  - Minimal keeps the tapes, ladder, heading, systems bar and warnings (and a mission card while an activity runs).
  - Clean keeps only the warnings, for screenshots.
  - The classic shell keeps the old H.
- The tower's radio sits in the left column under the mission card, clear of the tapes.

### Glass HUD on phones
On phones (550 px and narrower) the glass HUD fits round the touch controls. Tablets (551–800 px) keep the classic layout for now.
- **Top:** the top bar floats over the sky with round glass buttons. The mission card becomes a slim glass pill (mode and assist), with the camera chip under it, and the map stays at the top right.
- **Removed:** the weather pill, the telemetry grid and the footer.
- **Edge tapes:** slim speed and altitude tapes (58 × 190 px) at the screen edges, at 52% of the height. Vertical speed sits on the altitude tape's inner side.
- **Ladder:** the pitch ladder and bank scale shrink to 62%, and the ILS bars sit between the tapes.
- **Systems bar:** a compact bar across the bottom (power arc, gear, flaps, a heading cell instead of the heading tape, G, clock and pause). The touch controls sit just above it.

## Photo mode
O, the camera button by the camera chip, or the camera in the glass systems bar opens photo mode (`src/photo-mode.js`, `src/photo-mode.css`; the maths is in `src/photo-look.js`). The flight holds still without the pause card, the whole interface steps away, and the world fills the screen.
- **Camera.** Its own orbit round the aircraft: drag to orbit, scroll to move in (1–12 aircraft radii), Shift + scroll for the lens (14–200 mm, full-frame field of view). A tilt slider gives a Dutch angle. A pill at the top left says so.
- **Panel.** Frosted glass on the right (a bottom sheet on phones): kicker "Photo mode", title "Frame your shot".
  - Look presets as chips: Natural, Vivid, Golden, Cinema, Noir, Faded; the selected one is chartreuse.
  - Sliders: Exposure in EV (the renderer's own exposure), Contrast, Saturation, Warmth (a soft-light amber or blue layer), Vignette and Focus blur (a blurred ring around a sharp centre).
  - Camera: Lens, Distance and Tilt.
  - Frame chips (Screen, 16:9, 2.39:1, 4:5, 1:1, letterboxed in near-black) and a thirds grid.
- **Shutter bar** at the bottom centre: "Back to flight · Esc", a white 64 px shutter (chartreuse on hover, Enter) and "Hide panel · H".
- **Taking a photo.** It renders at least at screen resolution and bakes the same look and crop into a PNG (`aeronaut-photo-<date>.png`). A white flash, then a glass thumbnail card at the bottom left: "Saved · name · w × h".
- The photo layer must not be a stacking context (no z-index), so the warmth layer blends with the canvas exactly as the saved PNG does.

## Replays
The last five minutes of flying are always recorded (`src/flight-recorder.js`: 15 samples a second of position, attitude, gear, flaps, power, speeds and heading; a restart or a new aircraft starts a new recording). **L**, "Watch replay" on the pause card or "Watch the replay" on the crash card plays them back (`src/replay-mode.js`, `src/replay-mode.css`, cameras in `src/replay-cameras.js`). A crash replay opens 20 s before the end.
- **The screen.** The interface steps away. At the top left, a solid red REPLAY badge (its dot pulses) beside the aircraft and the place ("0:10 recorded"). At the top centre, glass camera chips: Chase 1, Flyby 2, Tower 3, Orbit 4 (dragging or scrolling switches to Orbit). A one-line readout above the timeline gives speed, altitude, vertical speed and gear.
- **Cameras.**
  - Chase lags behind the aircraft.
  - Flyby waits beside the track 2.5 s ahead, alternating sides, with a spotter's lens that widens as the aircraft sweeps past.
  - Tower stands at the nearest airport and zooms so the aircraft stays a steady size.
  - Orbit is free.
- **The route** is drawn in the sky as a thin chartreuse line (the Path toggle).
- **Timeline.** A glass bar: an ivory play/pause button (chartreuse on hover), times either side of a chartreuse-filled scrubber, ¼× to 4× speeds, Path, Photo (opens photo mode on that moment) and "Back to flight · Esc". Space plays, and ← → seek 5 s.
- **Leaving.** The real flight is snapshotted on entry and put back exactly on exit. Touchdowns are not counted during a replay.

### Photo mode: share card, share sheet and free camera
- **Share card** (panel → Card: None / Postcard / Stamp; Postcard by default). It is drawn by one function (`drawShareCard`, `src/share-card.js`) for both the live preview over the frame and the saved PNG, so they match. It scales with the photo (1 at 720 px tall).
  - **Postcard**: a dark band rising from the bottom edge. A chartreuse brandmark and tracked kicker ("AERONAUT · 9 DECEMBER 2026 · TWIN TURBOFAN"), the aircraft in DM Sans 46, and a place line ("Over/Near <place> · <region> · <weather>").
  - On the right of the postcard, the readings (Altitude, Speed, Heading in Barlow Condensed 36 with muted labels and units) and a frosted square with the route so far, north up, in chartreuse: an ivory start dot and a ringed dot for the photo's moment.
  - Narrow frames (4:5, 1:1) stack the readings above the text.
  - **Stamp**: a dark pill at the bottom right with the brandmark, "AERONAUT · aircraft · place".
  - With a postcard on, the shutter bar moves to the top so the card shows.
- **Share sheet** after the shutter, replacing the auto-download:
  - the photo large, with a soft shadow, on a dimmed, lightly blurred backdrop;
  - beside it, "✓ Photo taken", the aircraft, and "w × h · size · card";
  - an ivory "Download PNG" button, then "Copy image" (clipboard) and "Share…" (the Web Share API, shown only where files can be shared), with a chartreuse status line;
  - "Keep shooting · Esc".
- **Free camera** (Camera → Orbit / Free camera) starts where the orbit camera stood:
  - drag to look; W A S D to fly; Q E for down and up; Shift for faster (35 → 160 m/s); scroll to glide; Shift + scroll for the lens;
  - kept within 3 km of the aircraft and above the ground;
  - the Distance slider hides and the hint names the keys.

## Aircraft showroom
A "Showroom 28" pill at the end of the menu's kicker line, or S, opens the showroom (`src/showroom.js`, `src/showroom.css`, data in `src/showroom-data.js`): the fleet in a studio.
- **The studio.** A soft radial backdrop (graphite fading to near-black). The selected aircraft stands on a polished floor that fades into the backdrop, with a contact shadow. It is lit by a room environment and a warm key light, turns slowly by itself, and can be dragged to turn or scrolled to look closer. The camera centres it in the space the panels leave, sized from its bounding sphere.
- **The card** (left, frosted):
  - the family in chartreuse, and a tag: "In your hangar" (chartreuse) or "₣ price to buy";
  - the name in DM Sans 40, the type and registration in Barlow Condensed, and the aircraft's line;
  - four specs with bars against the fleet: cruise and top speed in chartreuse (more is better), stall speed and runway needed in pale blue (less is better). Rotorcraft read Hover, None and Vertical.
- **Livery swatches** on the card: round conic chips of each preset's three colours, ringed chartreuse when worn. Choosing one saves it for that aircraft and repaints the turntable, its photo and, if it is the selected aircraft, the hangar.
- **Actions** on the card: ivory "Fly this aircraft" (Enter; free flight, with a note on whether missions pay) and "Paint Hangar".
- **The fleet** (right, frosted; a bottom strip on phones):
  - filter chips with counts (All, Jets, Props, Rotorcraft, Aerobatic, In my hangar);
  - a two-column grid of studio photographs, each rendered once by a second small renderer at a three-quarter angle, with a spinner until it is ready;
  - each card has the name and type, and a price or "In hangar" tag.
  - Arrow keys step through the grid; Esc returns to the hangar.

### Showroom: walkaround, compare and buying
- **Walkaround.** Chips under the stage: Overview 1, Nose 2, Profile 3, Tail 4, Above 5. The selected chip is ivory.
  - The camera eases to each stop the short way round (instantly with reduced motion), from the model's own bounding box.
  - A caption pill above the chips gives the stop's fact: "Nose · twin turbofans", "Profile · 15 m long, 5.9 m tall", "Tail · registration", "From above · 36 m wingspan".
  - Only the overview turns by itself.
- **Dimensions** under the type line in Barlow Condensed: Length · Span (Width for rotorcraft) · Height.
- **Compare** (button on the card, or V):
  - the card asks you to pick a second aircraft from the fleet (dashed blue note), whose grid card gets a blue ring;
  - both then stand side by side at true scale, wingtip to wingtip, seen from ahead and a little above;
  - the card pairs the specs: the first aircraft's bar chartreuse, the second's blue, the better value bright with a ▲;
  - "Done comparing" or Esc leaves.
- **Buying** (an unowned aircraft):
  - a chartreuse-outlined "Buy · ₣ price" button with the balance after it, or disabled with "₣ … short · balance ₣ …", through career.js `buyAircraft` (its rules unchanged);
  - a purchase shows a solid chartreuse pill at the top for 3 s ("✓ Vela J8 delivered to your hangar") and turns every tag to "In hangar".

### Showroom: pilot's notes and the engine run-up
- **Specs / Pilot's notes** tabs on the card (N toggles). The selected tab is a soft pill. Pilot's notes, from the game's own data (`pilotNotes`):
  - how to fly it (the type's handling note);
  - Approach speed, Undercarriage (Retractable gear, Fixed gear, Skids) and Airfields ("8 of 15");
  - "Lands well at" as small chips (six, then "+n more");
  - "Built for": the missions recommended for it, each with a coloured kind letter (cargo amber, tour teal, race coral, landing chartreuse, rescue rose, aerobatic violet).
- **Hear the engine** (E), a pill at the end of the tab row. It plays a nine-second run-up through the game's own engine sounds (start, idle, full power, back to idle): it turns the sound on for the run-up if it was off, then off again. A row shows the phase, a chartreuse-to-amber power bar and the percentage. The pill reads "Stop" while it plays.
- The card scrolls when its content is taller than the screen. Its Fly / Paint row stays pinned at the foot on a fade.

## First-run welcome
On a first visit (or with `?welcome`) the game opens on a welcome over the main menu (`src/welcome.js`, `src/welcome.css`, data in `src/welcome-data.js`). It never shows when the URL starts a flight, and it is marked done (`aeronaut-welcome`) once a way in is chosen.
- **Backdrop.** The Alpine Valley as a floating block of real terrain (the world map's diorama renderer and worker): Lake Azure and Alpine Field, 21 km across. It turns once every two and a half minutes under the golden-hour sky gradient (violet to amber) and fades in over 1.6 s once it is painted. A dark scrim runs from the left (from the bottom on phones). A quiet caption sits at the bottom right: "Lake Azure and Alpine Field · the world, as you will fly it".
- **Type.** A chartreuse brandmark and "Welcome to", "Aeronaut" in DM Sans 500 at up to 96 px (−3 px tracking), and a one-paragraph lead.
- **Pilot name** field (saved through career.js `renamePilot`).
- **Three ways in** as large glass rows with an icon tile, title, line, a chartreuse tag in Barlow Condensed and the key:
  1. **Learn to fly**: ivory, the primary. It switches to the lesson's aircraft and opens the flight school's lesson 1 brief.
  2. **Just fly**: the showroom, then the world map once an aircraft is chosen.
  3. **Explore the world**: the world map.
- "Skip to the hangar · Esc" leaves for the main menu.

## Flight-deck tour
The first time a free flight shows the glass HUD, a tour introduces it before the first-flight coach (`src/hud-tour.js`, `src/hud-tour.css`, steps in `src/hud-tour-data.js`). It is shown once (`aeronaut-hud-tour`), and Controls → "Tour the flight deck again" runs it again. The flight holds still behind it without the pause card.
- **Spotlight.** The view dims to 72% graphite except a rounded window round one instrument: a 2 px chartreuse ring, a soft chartreuse glow and a pulsing outer ring. It glides from one instrument to the next (0.45 s). Without a target the whole view dims under a light blur.
- **Callout.** A dark card (340 px) beside the spotlight, on the preferred side, flipped or moved when there is no room and kept on screen. It has a chartreuse "n of N", a DM Sans 22 title, two or three sentences, and a footer: "Skip tour", progress pips (the current one a chartreuse bar), a back chevron and an ivory Next ("Start the tour" on the first card, "Fly" on the last).
- **Steps:** Your flight deck → Airspeed → Altitude → Attitude (a box round the view's centre) → Heading → Systems → Map → You have the aircraft (a two-column key list: H, O, L, I, C, P). Instruments not on screen are skipped (phones have no heading tape). Rotorcraft and touch get their own wording.
- Keys: → or Enter for next, ← for back, Esc to skip.

## What's new
A returning pilot (the welcome done) opens once per edition (`WHATS_NEW_EDITION`, stored in `aeronaut-whats-new`) on "What's new in Aeronaut" over the dimmed hangar (`src/whats-new.js`, `src/whats-new.css`, tiles in `src/whats-new-data.js`). A new pilot gets the welcome instead, which also marks the edition seen. `?whatsnew` forces it.
- **The panel**: glass, 1160 px wide; "Since your last flight" in chartreuse over a DM Sans 34 title.
- **Tiles**: a four-by-two grid (two columns on tablets, one on phones) that fades in one tile after another. Each tile has its own hue:
  - an art band (a radial glow over a hue gradient, with line art);
  - a title and two lines;
  - a hue-tinted pill that opens what it describes: the flight-deck tour, the world map, the showroom, a lesson, the missions, the sky, Explore. Or the keys that reach it in flight (O, L).
- **Footer**: the edition date, and an ivory "To the hangar · Esc".
- The main menu's brand gets a chartreuse "● What's new" pill that brings it back.

## Tablets and small laptops (551–1200 px)
A layout of their own between the phone and the desktop (`src/tablet.css`, loaded last so it overrides each screen's stylesheet).
- **Main menu, portrait (551–1100 px):**
  - the aircraft rides in the top 40% (camera offset 0.3 of the height, against the phone's 0.17), and the menu is a bottom sheet 48 px from the edges;
  - the name is 68 px between two large 52 px arrows, the specs are spread across, and Free flight runs full width at 72 px;
  - the other choices are two columns of glass tiles with their descriptions (an odd last tile spans both), with the airfield and weather pills centred under the brand.
  - Landscape keeps the desktop menu.
- **Glass flight view (now from 551 px, not 801):**
  - the mission card becomes the slim pill and fuel and failures a glass panel low on the left;
  - the tapes come in from the side panels (50% ± min(330 px, 50vw − 270 px)), the ladder and bank scale are at 80%, and the systems bar drops trim and wind.
  - Up to 900 px wide, the map moves to the top right with its square buttons beside it, the camera chip sits above the heading tape, and the touch controls sit above the bar.
  - From 801 to 900 px the top row starts below the autopilot bar.
- **Phones:** the map's square buttons now run in a row, clear of the altitude tape.
- **World map, portrait (641–1100 px):**
  - the map fills the top and the field card is a bottom sheet (46% of the height, 420–560 px): the 3D preview on the left with Fly and Back under it, and the facts, runway and conditions on the right with no scrolling;
  - the regions become a row of chips under the title (fading out at the edge), the search sits top right, layers on the left under the chips, and zoom and scale on the right;
  - the legend and the click hint sit just above the sheet, and pins under the sheet or the top rows are hidden (`sheet()` in world-map-screen.js).
- **World map, landscape:** a 23 px title and a narrower search, so they never touch.
- **Showroom, portrait (701–1100 px):**
  - the aircraft turns in the top half, centred and sized to the width;
  - the card (57%) and a two-column fleet (43%) sit side by side below it, at 52% of the height;
  - the walkaround stops sit between the two, and Paint Hangar takes a full row under Fly.
- **Showroom, landscape:** a 316 px card and a two-column 300 px fleet. The stops drop their key hints and are centred in the gap, and the aircraft is sized to that gap.
- **Photo mode, portrait (641–1100 px):**
  - the settings are a three-column sheet along the bottom: Look with its sliders in pairs, then Camera, then Frame and Card, with no title;
  - the shutter bar moves to the top, so the aircraft in the middle of the frame stays clear.
- **Photo mode, landscape:** the shutter bar is centred in the frame left of the panel, and the hint steps aside while the postcard is on.
- **Welcome, portrait (761–1100 px):**
  - the valley turns in the top half (diorama offset 0.27 of the height), with the scrim from the bottom;
  - a 96 px title, then the name, then the three ways in as tall cards side by side (icon, title, line, tag at the foot, key at the top right).
- **What's new, portrait (561–1100 px):** two columns of wide tiles with the art beside the words, so all eight tiles and "To the hangar" fit without scrolling. On landscape tablets up to 820 px tall the art is lower, for the same reason.
- **Replays, portrait (641–1100 px):**
  - the camera chips sit at the top right, clear of the REPLAY badge;
  - the timeline has two rows: play, times and a full-width scrubber, then every speed (¼× to 4×) and the tools.
- **Flight view, more fits:**
  - the radio stays in the left column, short of the speed tape;
  - on narrow tablets the radio sits above the camera chip, and on tall portrait screens the tapes start below the map (top ≥ 500 px);
  - from 801 to 900 px the variometer strip hides (it already hid at 800 px and below), but a windshear warning still shows;
  - on phones the map's square-button row no longer stretches down over the altitude tape;
  - on every glass layout the variometer strip starts at 166 px, just below the autopilot bar.
- **Every screen at 768×1024:** see docs/tablet-3/every-screen-768x1024.png. The overlap audit (now also covering the radio and the variometer strip) is clean at all seven sizes.
- **Overlap audit:** no fixed panel overlaps another at 768×1024, 1024×768, 820×1180, 1180×820, 1280×720, 1440×900 and 390×844. That covers the mission pill, the fuel panel, the map and its buttons, the camera chip, the tapes, the heading tape, the systems bar, the autopilot bar and the header.

## Missions hub
The menu's Missions choice (or N on the menu) opens a full-screen board of every catalog mission (`src/mission-hub.js`, `.css`, data in `src/mission-hub-data.js`). It replaces the side panel, which remains only as a fallback.
- **Header:** the Hangar button, "Missions / Choose a mission", the flown and stars totals, and a pill for "Jobs, charters and the full list" (the old catalog dialog).
- **Kind chips:** All, then Flight school, Cargo, Tours, Races, Landings, Rescue, Aerobatics, Instrument and Emergencies. Each has its map colour (`kindStyle`) and a count; the row scrolls, and `[` and `]` step through it.
- **Featured row (All):** today's challenge on an amber-to-violet gradient with a white "Fly today's challenge" pill, and the flight school on blue with a progress bar. Quick practice (landing, course, crosswind, stall recovery) closes the board.
- **Cards:** the route over painted relief from the world map's worker, 16:9, with dashes in the kind's colour, a white ring at the start and a filled disc at the end. Then the kind letter badge, stars once flown, the kind and region in the kind's colour, the name, a two-line tagline, difficulty bars, length and aircraft. The chosen card is ringed in its colour.
- **Panel (424 px; 350 px up to 1180 px):**
  - the route large, framed into the top 64% above the title fade, with contours on short routes;
  - kind, name, then route, par, difficulty and aircraft, and the record once flown;
  - the briefing, and numbered objectives (gates and figures folded into one line);
  - "Open the brief" (Enter) and "On the map".
  - Arrows walk the grid and Esc goes back.
- **Portrait tablets:** the panel is a bottom sheet (clamp 380–520 px), with the route on the left over the buttons and the brief on the right.
- **Phones:** two columns of cards without taglines, and a sheet with the brief and no picture.
- **The route in 3D (default; a 3D / Chart switch top right):**
  - a turning block of the ground under the route (`createDiorama` with a `route`, a square frame at least 9 km across);
  - the route is a tube in the kind's colour with a soft halo, kept about 3% of the block above the ground and eased over ridges;
  - dashed drop lines from each turn point, a white ball at the start and a ball in the kind's colour at the end;
  - Chart is the painted picture from milestone 1.
- **Search and sort:** a search box (`/` focuses it, Esc clears it) left of the chips matches every word in the name, tagline, region, kind and aircraft, ignoring accents. A Sort menu on the right offers Suggested, Not flown yet, For my aircraft, Shortest, Easiest and Hardest. Searching hides the featured row, and no match shows a "Clear the search" line.
- **Your aircraft:** cards written for the selected aircraft say so with a chartreuse "Your aircraft" tag in place of its name. Missions that never leave their field read "At the field" instead of 0.0 km.
- **Up next (All, no search, Suggested order):** three unflown missions, those written for the selected aircraft first, then the easiest. No lessons or charters. They sit in a softly tinted chartreuse row under the featured cards, headed "Up next · written for your Vela J8", and the grid below is titled "Every mission".
- **Pay and charters:** every card the career pays for shows its pay in gold at the thumbnail's bottom right (`cardPayText`). Today's six charters are cards under a "Today's charters" chip (J, warm orange), with their pay and today's stars. Their briefs open like any mission's.
- **The aircraft on the route:** in the 3D view a white dart edged in the route's colour flies the route on a loop (9–24 s by length), lifted just above the tube, nose along the path. It is still under reduced motion.

## Mission debrief
When a mission ends, the flight's panels step away and the debrief fills the screen over the live world (`src/debrief.js`, `.css`, data in `src/debrief-data.js`). It stands in for the result panel (#landing-result): its buttons press the panel's own, it closes when the panel hides, and replay or photo mode hides it until they close.
- **Left, over a dark wash:**
  - the verdict, letter-spaced, with the kind's badge: chartreuse for complete, gold for three stars, ember for ended;
  - the mission name at up to 60 px, and kind · difficulty · region;
  - the score counting up over 1.4 s (eased out) at up to 108 px, then the three stars landing one after another in gold with a glow (a failed run shows "n of N objectives" instead);
  - the time against par, then the readings as glass tiles: chartreuse for good, gold for pay or a win, ember for penalties;
  - the objectives as a timeline: ticked in the kind's colour, crossed in ember, or hollow if never reached, each with its time.
- **Right:**
  - a 16:10 map on the world's relief with the planned route dashed in the kind's colour, your track in white, the objectives ticked, and the distance flown;
  - the passengers' reviews, and the pilot, rank and aircraft.
- **Bottom bar:** Retry (white, primary), Next mission (chartreuse outline), Watch the replay, Save & share the card, and Back to free flight on the right.
- **Portrait tablets and phones:** one scrolling column.
- **Motion:** entrances and stars use transitions (headless-safe). Reduced motion shows the final state at once.
- **The replay behind:**
  - while the debrief is open, the flight replays behind it: the last 45 s on a loop (`replay.open({ ambient: true })`), with no replay controls and keys left alone;
  - the cameras cut every 7 s through flyby, chase, from the tower, and a slowly turning orbit, and the view offset (`AMBIENT_FRAME`, 20% right and 25% up) keeps the aircraft clear of the left column;
  - a "● Replay · Flyby" chip names the camera at top right, the side column narrows to 380 px at the bottom, and the wash lifts on the right;
  - Watch the replay swaps to the full replay, and the backdrop returns when it closes. Retry, next and exit stop it first, which restores the flight as it was.

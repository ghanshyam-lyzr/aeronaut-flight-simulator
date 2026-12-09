# Each village its own: market halls, churchyards, boathouses and jetties

The second milestone of towns with character (see [village-character.md](village-character.md)): every village now has a character of its own, drawn from its hash, and the furniture that makes a square a square.

| Before | After |
| --- | --- |
| ![](village-distinct/before-port-serein.jpg) | ![](village-distinct/after-port-serein.jpg) |
| ![](village-distinct/before-quay.jpg) | ![](village-distinct/after-quay.jpg) |

![The square: fountain, benches, lamps](village-distinct/after-square-close.jpg)
![The market hall beside the square](village-distinct/after-hall.jpg)

- **Names.** Every village has a name: its landmark's where it has one (Verdance, Port Serein, Orvane, Vauclair, Aurin and the rest), else one of the kit's own (Lanzac, Brisette, Azure-le-Haut, Serein-Plage, Col-Vert, Beaurive, Saules, Val-Blanc, Calme-Amont, Lisse-Haut, Sorre-Bas, Cendre-Haut, Saint-Loup), from `villageName(v)` in `src/villages.js`.
- **Market villages** (fifteen): an open market hall beside the square, on the side away from the church, where the ground is level: a stone plinth, six timber posts with beams, and a shingled gable roof 20 m long.
- **Churchyard villages** (four): a low stone wall ringing the church 22 m out, with a gap toward the square and a lychgate there (two posts under a little shingled roof), and six yews, three along either side of the nave.
- **Lakeside villages** (Lake Azure's two): a timber boathouse at the far end of the quay and, from the shore 60 m beyond its other end, a bathing jetty of planks on posts 40 m out over the water.
- **Every square**: four benches facing the fountain or memorial from four sides, and a bus shelter (a glass back and sides under a flat roof, with a bench) at the rim, off to one side of the road to the church.

`villageCharacter()` is pure data; `src/village-scenery.js` draws the halls, walls, lychgates, boathouses and jetties merged by material and instances the benches, shelters and yews: the whole of the villages' furniture is sixteen draws. `tests/villages.test.js` proves every village's name and kind, the hall on level ground beside (not on) the square, the yard's wall clear of the square with its yews inside, the boathouse on the shore past the quay's end and the jetty from the shore out over water, and benches and shelters where they belong. `npm test`, `npm run test:wasm` and `npm run build` pass; reviewed in the browser over Port Serein and Lake Azure (above).

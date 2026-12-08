# Built landmarks

Lighthouses, a castle and village churches give pilots things to find and fly to by sight.
They are defined in `src/landmarks.js` (pure data, no three.js) and built by `src/landmark-scenery.js`.

| Name | Kind | Where |
| --- | --- | --- |
| Château de Brisa | castle | Summit of Isle Brisa, 200 m above Lac Serein |
| Phare de Brisa | lighthouse | Isle Brisa's north point, facing the Narrows and Serein Lakeside |
| Phare d'Aurin | lighthouse | The shore below Aurin, near the mouth of the Gorges d'Aurin |
| Phare des Écueils | lighthouse | The southern cliff of Les Écueils, in the Mer d'Aurin |
| Phare de Lisse | lighthouse | The shore below Lisse, where the way into the Fjord de Lisse starts |

- **Lighthouses** have red and white bands, a gallery, a see-through lantern and a keeper's cottage on the landward side.
  Each lamp flashes twice every 6 s (`LIGHT`, `lampLevel`). Neighbouring lighthouses flash out of step with each other.
- **Churches**: each village gets a nave and a tower with a slate spire, up to 48 m high. The site is the flat, dry ground nearest the village centre (`churchSites`).
  - 24 of the 26 villages have one. The village beside Alpine Field and the one on the steep slope above Lake Azure have no ground that qualifies.
  - Villages beyond the Divide use grey stone; the valleys use limewash.
  - No house is built within 40 m of a church.
- **Clearances**: every landmark stays out of each airport's and surveyed site's protected area (`inProtectedArea`). Trees and houses are kept off the landmarks. Trees and houses that are left out still draw from the random sequence, so all other scenery stays exactly where it was.
- **Collisions**: like houses and hangars, landmarks are scenery and not obstacles in the flight model. That is why they stay low.
- **Map**: the navigation map names the lighthouses and the castle at spans of 20 km and under.
- **WebAssembly**: nothing here changes the ground, and these files are not among the engine's inputs. No rebuild is needed.
- **Cost**: static parts are merged by material and churches are instanced, so the whole set is about a dozen draws.

![Château de Brisa](landmarks/chateau-de-brisa.png)
![Phare d'Aurin](landmarks/phare-d-aurin.png)
![A village church above Lake Azure](landmarks/village-church.png)

Tests: `tests/landmarks.test.js`.

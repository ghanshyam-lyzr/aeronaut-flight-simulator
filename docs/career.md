# Career

A pilot profile on top of the mission system (docs/mission-system.md): a rank earned from mission scores, ratings
earned from what has been flown, money paid for missions flown in aircraft the pilot owns, and a hangar that money
buys. Everything stays flyable in free flight; the career only decides what pays.

![The Missions screen before: totals only](career/before-missions-1280.png)
![The Missions screen after: the pilot's card leads](career/after-missions-1280.png)
![The Career screen](career/after-career-1280.png)

## Where it lives

| File | What |
| --- | --- |
| `src/career.js` | Ranks, ratings, prices, pay, the stored career (name, balance, hangar, fields visited, ledger) and its view. |
| `src/career-screens.js` | The Career screen, the Missions screen's pilot card, the brief's pay line and the result's pay. DOM-free. |
| `src/main-menu.js` | The main menu's Career panel leads with the pilot (rank, balance, points, ratings, hangar) when a career is supplied. |
| `tests/career.test.js` | Prices, pay, ranks, ratings, settlement, buying, storage, the screens, and that the whole catalog flown well reaches the top rank and pays for the fleet. |

## Rules

- **Career points** are the sum of every mission's best score (1,500 at most each), as the Missions screen shows.
- **Rank** by points: Student pilot (0), Private pilot (3,000), Commercial pilot (9,000), Airline transport pilot
  (18,000), Captain (30,000), Chief pilot (42,000). A promotion is named on the result card that earns it.
- **Ratings** (8): Mountain rating (two stars or more on an altiport landing challenge), Instrument rating (Over the
  water), Helicopter rating (a rescue completed), Aerobatic rating (a routine completed), Racing licence (three
  stars on a race), Cargo licence (three cargo runs), Tour guide (every tour), Ace (three stars on ten missions).
- **Pay** per completed mission: the kind's rate (cargo ₣ 9,000, rescue 8,000, aerobatic 7,000, race 6,000, tour
  5,000, landing 4,000) × difficulty (1 / 1.5 / 2.2) × score out of 1,500 (never under 30% for finishing), to the
  nearest hundred. Only in an aircraft in the hangar: any other aircraft flies a **familiarisation flight**, scored
  and recorded but unpaid. The brief says which before the start; the result says what was paid.
- **Hangar**: the Mira T2, Sova U1 and Ardea G2 are the starter fleet; the other 24 aircraft are priced from
  ₣ 7,000 (Varen G18) to ₣ 400,000 (Aven W280) and bought on the Career screen. The whole catalog flown perfectly
  earns about ₣ 700,000.
- **Fields visited**: a field counts when a mission starts from it or lands there (12 fields).
- The pilot's name is editable on the Career screen (24 characters) and shows on the Missions screen and the menu.

## Where to find it

Career in the top bar, the pilot card at the top of the Missions screen, Career on the main menu (its panel leads
with the pilot, then the flight record it already had), and the phone menu. `window.aeronaut.getCareer()` returns
the view. Storage: `aeronaut-career`; the mission bests stay in `aeronaut-missions`.

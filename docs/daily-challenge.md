# Daily challenge

One catalog mission a day, the same for everyone: a prescribed aircraft, wind and light drawn from the date, local
bests per day, a streak and a week of history. Lane goal 3 of the gameplay lane, on top of the mission system
(docs/mission-system.md) and the career (docs/career.md).

![The flight card before](daily-challenge/before-flight-deck-1280.png)
![The flight card after: today's challenge leads it](daily-challenge/after-flight-deck-1280.png)
![The Missions screen with today's card](daily-challenge/after-missions-1280.png)

## Where it lives

| File | What |
| --- | --- |
| `src/daily-challenge.js` | The day key (UTC), the hash, the draw (kind by day, mission/wind/light by hash), the local records (`aeronaut-daily`), streaks, the week, the view. |
| `src/daily-screens.js` | The card (Missions screen and its own dialog), the flight card's entry, the week strip and the result's lines. DOM-free. |
| `src/main.js` | `startDaily()`: switches to the day's aircraft, wind and light, starts the mission; the pilot's own wind and light return when the daily ends. Records every run; the result names the day's best and the streak. |
| `src/main-menu.js` | The main menu's Missions panel leads with today's challenge when `daily()` is supplied; it starts at once. |
| `tests/daily-challenge.test.js` | Determinism, the turn of kinds, a year of flyable draws, records, streaks, the week, storage and the screens. |

## Rules

- **The day** is the UTC date, so the challenge changes at midnight UTC for everyone.
- **The draw**: the six kinds take turns day by day (cargo, tour, race, landing, rescue, aerobatic, then round again);
  the mission within the kind, the wind (calm, breeze, gusts) and the light (clear, golden hour, cloud cover) come
  from an FNV-1a hash of the date. Rescues and aerobatics never get gusts. The aircraft is the mission's own.
- **Starting it** (the flight card's first entry, the Missions screen's card, the main menu's Missions panel,
  `?daily=1`) switches to that aircraft, sets the wind and light, and starts the mission with its usual rules,
  objectives and scoring. The catalog best and the career pay apply as for any run of that mission.
- **Records**, on this browser: every run of the day counts, the best score and stars stand, and the result card says
  *Daily challenge · completed* or *best today*, with the day's runs and the streak.
- **Streak**: consecutive days completed, up to today or, while today is still open, up to yesterday.
- **The week strip** shows the last seven days with the stars earned, today outlined.
- Leaving the daily (free flight, another mission, another aircraft) hands back the pilot's own wind and light.

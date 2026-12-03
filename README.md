# Shape Walk

Open the app and sign in. You see a live map with your location. Pick a length (1–15 km) and whether to **end where you started**, then tap **Surprise me** for a walk from where you stand.

Download a **local map** (a 10 × 10 km square) and Shape Walk hides **treasure routes** in it: pictures fitted to your real streets. Their starting points pop up as **pins** on the map. When you come within 300 m of one, it tells you: **"You're just 140 m away from a treasure route!"** Walk it to find out what you drew, score points, and walk it again to beat your best.

## What's in the folder

| File | What it does |
|---|---|
| `api/index.js`, `vercel.json` | The account server on Vercel (a Vercel Function, with accounts in Upstash Redis). |
| `server.py` | The account server for your own Python host. Serves the app and keeps every registration in `shapewalk.db`. Python standard library only, nothing to install. |
| `shapewalk.db` | The database (SQLite). Starts empty, and fills in as people register. |
| `api.js` | The app's side of sign-in and sync. |
| `index.html` | App shell. Loads MapLibre GL 4.7.1 from unpkg. |
| `app.js` | Screens, live map, toolkit, treasure pins, GPS guidance, scores, calendar |
| `core.js` | Shape library, street network, picture fitting and plain random walks |
| `worker.js` | Background work: surprise walks, local map download and storage, hiding treasure routes |
| `styles.css` | The look |
| `map-style.json` | Map colours and layers |
| `sw.js` | Offline cache and notification taps. Change `VERSION` whenever you edit a file. |
| `manifest.webmanifest`, `icons/` | Home-screen name and icons |
| `DEPLOY.md` | How to put it online |

## Run it

```
python3 server.py
```

Then open http://localhost:8000. To use it on a phone, put it online with HTTPS (see **DEPLOY.md**); phones only allow GPS and "Add to Home Screen" on https:// sites.

## Accounts (built in)

- **Sign in or Create account** is the first screen. Each person signs in to their own map screen, walks, calendar, scores and milestones.
- **Where accounts live:**
  - **Any host (Netlify, GitHub Pages…):** registrations are kept in the app's own database on the phone (IndexedDB `shapewalk-accounts`). Several people can each have an account on one phone, and nothing extra needs setting up.
  - **On Vercel with Upstash Redis connected** (`api/index.js`, see DEPLOY.md), **or hosted with `server.py`** (`shapewalk.db`): accounts are kept on the server instead. You can then sign in on any phone and get your data back, and the Community works.
- The sign-in screen says which one is in use.
- Passwords are stored only as salted PBKDF2 hashes. After 10 wrong passwords, a username is locked for 10 minutes.
- **Delete my account** (in Community) asks for the password and removes the account and its data.
- The downloaded local map belongs to the phone, so everyone signed in on it shares it. Scores and calendars stay separate.

## Updating

From v7 on, the app always loads fresh files when there's a connection, so a new upload shows the next time it's opened. The version is at the bottom of the toolkit. Going from an older copy to v7 the first time can take **two reloads** (or closing and reopening the pinned app twice), because the old version cached its files.

## The toolkit

The toolkit button at the top right of the map holds everything except walking:

| Item | What it does |
|---|---|
| **Local map** | Download a 10 × 10 km local map, or move or remove it |
| **Walk calendar** | Streak, calendar and milestones |
| **My walks** | Walks you saved |
| **Unlocked drawings** | Treasure routes (found and hidden), your drawing collection and special drawings. A dot appears when something new is unlocked. |
| **Community** | Latest milestones and treasures from walkers who share, and leaderboards |
| **Treasure alerts** | Switch alerts on or off, and allow phone notifications |
| **Log out** | Back to the sign-in screen |

## Treasure routes

- **Hiding them:** after a local map is downloaded, the background worker splits it into cells about 2 km across and fits a picture (a 3–6 km loop) to the streets in each. It keeps only good fits: at least 60% shape match, length within 20%, and little doubling back. Starts are at least 900 m apart. That's up to 20 per map, plus one for each special drawing you've unlocked. They're saved on the phone with the map.
- **Pins:** an orange **?** is a route you haven't found yet. A dark pin with a gold star is one you've completed. Tap a pin for its length, time and your best score. The sheet also shows the nearest treasure.
- **Alerts:** within 300 m of a treasure route's start, you get a message, at most once every 6 hours per treasure. If you've allowed notifications, it's also a phone notification; tapping it opens that treasure.
- **Walking one:** the arrow first leads you to the pin. The clock starts there, and the route always starts and ends at the pin.
- **Score (0–1000):**
  - Up to **700** for staying on the line
  - Up to **300** for pace: 200 at an ordinary 4.4 km/h, 300 at about 5.3 km/h or faster
  - Minus **40** per wrong turn, at most 200
  - A run counts once you've walked at least half the route. Previews don't count.
- **Retrace:** walk any treasure again from its pin, the result screen (**Walk it again**) or Unlocked drawings (**Retrace**). Your best score, best stars and number of runs are kept.
- **Calendar:** days with a treasure route are marked with a gold star instead of the orange dot. The day's list shows each treasure run with its score.

## Milestones

- First walk; 1, 5 and 25 surprise walks
- **Treasure hunter** (first treasure route), **Treasure map** (5 different treasure routes), **High scorer** (900+ points)
- Collecting 5 drawings, then all of them
- A three-star walk
- Streaks of 3, 7 and 30 days
- 10 km, a marathon and 100 km in total
- **Every 10th walk** gets its own party

## Special drawings

Five rare shapes are unlocked by milestones. Each unlock hides a treasure route in that shape in your local map.

| Special | Unlocked by |
|---|---|
| Owl | Walking 3 days in a row |
| Crown | Finishing 10 walks |
| Whale | Walking 7 days in a row |
| Butterfly | Finishing 10 surprise walks |
| Diamond | Three stars on 5 treasure routes |

## Community

Switch on **Share my achievements** in Community. Other walkers then see your display name, milestones, treasure finds and scores, and totals. They never see your location, routes or password. Leaderboards rank by streak, treasures, walks or distance. Switching sharing off removes your profile and posts.

## Good to know

- **Screen on:** the screen stays on while you walk, because phones pause GPS for web apps when the screen sleeps.
- **Alerts and the closed app:** a web app can't follow your location while it's closed, so treasure alerts come while Shape Walk is open (also in the background on Android, while the page is still running).
- **Compass (iPhone):** tap **Use the compass for the arrow** once at the start of a walk.
- **Older local maps:** if you saved a 20 × 20 km map with an earlier version, the map screen asks you to download a new 10 × 10 km one, which is where treasure routes are hidden.
- **If the map can't load:** the app switches to its own drawn street grid. Treasure routes are still listed in **Unlocked drawings**.

## Scoring stars

| Stars | You need |
|---|---|
| 3 | At least 95% of the route on the line, with at most 1 wrong turn |
| 2 | At least 80% on the line |
| 1 | At least 40% on the line |

## Data

- **Street data:** © OpenStreetMap contributors (ODbL), via OpenFreeMap vector tiles, with the Overpass API as a backup.
- **Map tiles:** OpenFreeMap © OpenMapTiles.
- **Area names:** from Nominatim.
- **Your data:** your account data is in `shapewalk.db` on the server you run. Your location and local map stay on the phone.

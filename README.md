# Shape Walk

Open the app and you see a live map with your location. Pick a length (1–15 km) and whether to **end where you started**, then tap **Surprise me** for a walk from where you stand. You can save any walk you finish, or save a planned walk for later.

Download a **local map** of your neighbourhood (a 20 × 20 km square you drag into place). From then on, every time you open the app it quietly prepares **mystery drawings**: routes that trace a hidden picture through your streets. A **+1, +2…** counter appears on the map, and on the app icon where the phone supports it. You only find out what you drew when you finish.

It's a plain web app (HTML, CSS, JavaScript) with no build step and no server code. It installs to your phone's home screen and opens full screen.

## How it works

| | What happens |
|---|---|
| **Surprise me** | Plans a plain walk that matches your length (usually within 10%). It's a loop if "End where I started" is ticked, otherwise a one-way route. It doesn't try to draw a picture, so it's quick and dependable. Without a local map it loads only the streets that walk can use. Inside your saved neighbourhood it loads nothing and works offline. |
| **Save for later** | On the ready screen, keeps the planned walk in your list (the button at the top of the map). |
| **Save my walk / drawing** | After any walk, keeps it in **Your drawings** with its trace, stars and stats. If a plain loop happens to look like something, the result tells you (for example, "It looks a bit like a fish"). |
| **Download local map** | Drag the orange square, then tap **Download this area**. It downloads in 16 parts from OpenStreetMap, gently, one after another, and is stored on the phone (IndexedDB). Expect 20–80 MB in a city, so use Wi‑Fi. **Move** chooses a different area, and **Remove** deletes it. |
| **Mystery drawings** | Each time the app opens inside your neighbourhood, it prepares up to 3 drawings for your current length and loop setting, keeping at most 9. They're shaped like a dragon, heart, star, fish, lightning bolt, mountain range, question mark and more. Every new one shows **+1**. Tap the counter to see the list, pick one, and walk it. |

All the planning runs in a background worker (`worker.js`), so the screen stays smooth while it works.

Walking works as before:
- Tap the middle of the screen to switch between the arrow and your live trace.
- Off-the-line warnings, Skip, Path blocked, Pause and Voice are unchanged.

## Progress and milestones

Tap the streak button at the top of the map to open **Your progress**.

- **Streak:** how many days in a row you've walked, and your best run. When your streak is alive and you haven't walked yet today, the map screen reminds you.
- **Calendar:** every day you finished a walk is filled in orange. Days with more than one walk show a count. Tap a day to see its walks, and page back through earlier months.
- **Milestones:**
  - Your first walk, and 1, 5 and 25 surprise walks.
  - Your first mystery drawing revealed, then 5 and finally every drawing collected.
  - A three-star walk.
  - Streaks of 3, 7 and 30 days.
  - 10 km, a marathon (42.2 km) and 100 km in total.
  - **Every 10th walk** gets its own party.
- **Celebration:** new milestones pop up with confetti on the result screen.
- **Drawing collection:** all 20 shapes. Each stays a "?" until you've walked it as a mystery drawing.

A walk counts once you've covered at least half its route. Preview walks don't count. Everything is kept on the phone.

## Accounts and community (optional)

With a Firebase project set up (see **SETUP-LOGIN.md**, about 15 minutes):

- **Continue with Google** keeps each person's walks, calendar, milestones and saved drawings with their account, so they follow them to a new phone. **Continue with Apple** is built in and appears once you add Apple's details (it needs a paid Apple Developer account).
- **Community** (from the Progress screen): switch on **Share my achievements** and pick a display name. You get a **Latest** feed of milestones and special drawings, and a **Leaderboard** by streak, walks, distance or drawings. Locations, routes and email are never shared. Switching sharing off removes your profile and posts.
- **Delete my account and its data** removes everything stored for the account.

Without Firebase, everything works as before and stays on the phone.

## Special drawings

Five rare shapes are unlocked by milestones. Once unlocked, each can turn up as a mystery drawing on loop walks, and sharing walkers' unlocks appear in the community feed.

| Special | Unlocked by |
|---|---|
| Owl | Walking 3 days in a row |
| Crown | Finishing 10 walks |
| Whale | Walking 7 days in a row |
| Butterfly | Finishing 10 surprise walks |
| Diamond | Three stars on 5 mystery drawings |

## Put it online (HTTPS is required)

Phones only allow GPS, the compass, background planning and "Add to Home Screen" on **https://** sites:

| Host | Steps |
|---|---|
| **Netlify Drop** (fastest, free) | Go to https://app.netlify.com/drop and drag the `shape-walk` folder onto the page. |
| **GitHub Pages** | Push the folder to a repo, then turn on Pages in **Settings → Pages**. |
| **Cloudflare Pages / Vercel** | Create a project from the folder. There's nothing to build. |

The app won't plan routes if you open `index.html` straight from your computer as a file. Background workers need a web address.

## Pin it to your phone

- **iPhone (Safari):** tap **Share**, then **Add to Home Screen**. The **+N** badge shows on the icon on iOS 16.4 and later.
- **Android (Chrome):** tap **Install** in the app, or use the **⋮** menu, then **Install app**.

## The map

- **Live map:** OpenFreeMap vector tiles drawn with MapLibre GL. It's free, with no API key and no limits.
- **Colours:** set in `map-style.json`.
- **If the map can't load:** the app switches to its own drawn street grid and keeps working.

## Good to know

- **Screen on:** the screen stays on while you walk, because phones pause GPS for web apps when the screen sleeps.
- **Compass (iPhone):** tap **Use the compass for the arrow** once at the start of a walk.
- **Drawings and your location:** drawings start where you were when they were prepared. Ones more than 5 km from you are dropped. Change the length or loop setting and new ones are prepared for it.
- **Download time:** a big city neighbourhood can take a few minutes to download and a minute to process on an older phone. Keep the app open until it says it's saved.
- **Notifications:** there's no server, so the "+N" counter appears when you open the app. It can't push a notification while the app is closed.

## Scoring

| Stars | You need |
|---|---|
| 3 | At least 95% of the route on the line, with at most 1 wrong turn |
| 2 | At least 80% on the line |
| 1 | At least 40% on the line |

## Files

| File | What it does |
|---|---|
| `index.html` | App shell. Loads MapLibre GL 4.7.1 from unpkg. |
| `styles.css` | The look, taken from the Shape Walk design canvas |
| `core.js` | Shape library, street network, picture fitting and plain random walks |
| `worker.js` | Background planning, neighbourhood download and storage, preparing drawings |
| `cloud.js` | Optional sign-in and community (Firebase). Loads only when configured. |
| `firebase-config.js` | Your Firebase project settings (`null` = no accounts) |
| `firestore.rules`, `firebase.json` | Database security rules and Firebase Hosting config |
| `SETUP-LOGIN.md` | Step-by-step sign-in setup |
| `app.js` | Screens, live map, GPS guidance, results and sharing |
| `map-style.json` | Map colours and layers |
| `sw.js` | Offline cache. Change `VERSION` whenever you edit a file. |
| `manifest.webmanifest`, `icons/` | Home-screen name and icons |

## Data

- **Street data:** © OpenStreetMap contributors (ODbL), via the public Overpass API.
- **Map tiles:** OpenFreeMap © OpenMapTiles.
- **Area names:** from Nominatim.
- **Your data:** your location, walks and neighbourhood map stay on the phone.

# La Backyard des Chicoufs

A small static web app that runs a "Big's Backyard" style ultra on one tablet in the garage.
Every hour, every runner sets off on one loop. The last one standing wins.

Runners tap their name, press **ARRIVÉ / ARRIVED** when they come back, and choose their next loop.
Departures fire automatically from the clock, with a full-screen countdown. Nobody presses "start".

Plain HTML, CSS and vanilla JavaScript. No build step, no backend. All data stays in the tablet's
`localStorage`.

---

## Pages

| Page              | What it's for                                          | Code  |
|-------------------|--------------------------------------------------------|-------|
| `index.html`      | Main tablet screen: runner cards, clock, arrival flow   | none  |
| `organiser.html`  | Dashboard: edit runners, history, next departure       | `TMB` |
| `tv.html`         | Big timer, loop number and next start, for a TV        | none  |
| `bibs.html`       | Blank race bibs to print, opened from the organiser page | `TMB` |
| `slides.html`     | The 13-slide briefing, opened from the organiser page  | `TMB` |
| `settings.html`   | Start time, runners, loop limit, distances, language, codes | `TMB` |
| `results.html`    | Standings, race totals, everyone's medal               | none  |

Codes are not case sensitive.

## How a race works

1. **Before the race** (settings): add the runners, set the date and time of the first departure,
   and optionally a loop limit.
2. **Each departure** happens exactly one hour after the previous one, and everyone ready or resting
   sets off. Nobody picks a loop in advance.
3. Before each departure, a full-screen countdown pops up (with a sound) at 5 min, 3 min, 1 min, 30 s,
   20 s and 10 s, then counts 9 … 1 and shows DÉPART / GO. It closes itself after a few seconds
   (4 s far from the start, 5 s closer in); from 10 s it stays up until GO. Tap the screen to hide it
   sooner. The timings are in `CD_HIDE_AFTER` in `js/app.js`.
4. **Coming back**: tap your name and say which loop you did: *Grande boucle* or *Petite boucle*.
   That one tap validates the loop, and your card shows "Resting" with your rest time.
   Tapped the wrong one? Tap your name again while resting to fix it.
   *Abandon* is there too, with a confirmation step.
5. Anyone still "Running" at the next departure (who didn't come back and tap their name)
   is **eliminated for lateness**.
6. Reaching the loop limit makes a runner **Finished**.

## During the race

- **Screen stays on**: the app asks the tablet to keep the screen awake while it's open (Wake Lock).
  Still set Auto-Lock to Never as a backup: older iPads (before iPadOS 16.4) don't support it.
- **Loop times**: shown on arrival ("Grande boucle · 6,7 km en 42:13"), on the resting card and in
  the organiser history.
- **Undo**: after an arrival, a loop fix or an abandon, an "Annuler / Undo" bar stays at the bottom
  for 10 seconds. Undo puts the runner back exactly as before (refused if a departure happened since).
- **Voice announcements** (VOIX button): the time left every 30 seconds in the last 5 minutes
  ("Départ dans 4 minutes 30", "… une minute", "… 30 secondes"), then 10 s,
  "5, 4, 3, 2, 1", "Partez !", who is eliminated, "Ana, boucle 3, grande boucle, en 42 minutes 13", abandons, and
  "Course terminée". It uses the tablet's built-in voice and works offline. The mute button silences it too.
- **A+ button**: makes everything 20% bigger. It's remembered.
- **Arrival celebration**: every arrival shows a full-screen "BOUCLE 3 ! · Grande boucle", the runner's
  name, their loop time and confetti for about 2 seconds (tap to close). Milestones get a bigger
  burst, a fanfare and about 4 seconds. Organisers can turn it off.
- **Milestones**: half marathon, marathon, 50 km, 50 miles, 100 km, 100 miles, and 5, 10, 12, 15, 20, 24
  (… 48) loops. Shown in the celebration, announced by voice ("Bruno passe le cap : Marathon !"),
  listed on the live leaderboard and added as badges on the medal. Edit the lists in
  `BY.MILESTONES_KM` / `BY.MILESTONES_LOOPS` in `js/state.js`.
- **Live leaderboard** (LIVE button): a big TV-style view with the countdown, every runner (loops,
  km, status, last loop time) and the latest arrivals with their milestones. It's a view of the main
  screen, so departures, the countdown, the voice and the music keep working. To show it on a TV,
  mirror the tablet's screen (AirPlay / Chromecast); a separate device can't follow the race because
  the data only lives on the tablet. "Retour" goes back.
- **Home page**: a welcome banner (greeting by time of day, the *message du jour*, race facts, place
  and edition) and a live box: current time, race hour, start time, km and loops by everyone, and the
  best loop of the day.

## Results and medals

`results.html` (RÉSULTATS button) shows everyone (most loops first), the race totals and everyone's
medal. No places are shown. Tap a name to see their medal drop in, swing and shine.

Each medal is personal: "CHICOUF BACKYARD" engraved around the rim with the race date, the runner's
loop count, their name, "A tenu N heures debout", a **"Ta course"** chart with one bar per loop
(orange = full, lime = small, height = loop time, star = best loop, outline = loop credited by an
organiser), their distance, time on course, average and best loop, and a footer with the date, the
place and how many runners started. The edition (if set) is the sticker at the top.

Everyone gets the same off-white medal. The **last runner standing** (once the race is over, the one
runner with strictly more loops than everyone else) gets a lime medal with turning rays, sparkles,
a double shine and a **"DERNIÈRE ÂME DEBOUT / LAST SOUL STANDING"** sticker. If the top is a tie,
nobody gets it.

**Getting the medals to everyone**: every medal is an **animated GIF** (648×1056, about 250 KB,
loops forever). On the tablet, **"Enregistrer le GIF"** opens the share menu: AirDrop it to the
runner's phone, save it to Photos, or send it by message. **"Enregistrer toutes les médailles"**
shares all of them at once. On a computer it downloads the GIFs instead. The GIFs are made in
the background when the page opens (a second or two each); the buttons show progress until they're ready.

**Group poster**: the results page also makes one picture with everyone: the event header, the last
runner standing big in the middle with rays, everyone else's medal with name and km, and the race totals.
Tap the preview or **"Enregistrer l'affiche"** to share or save it (perfect for the group chat).

Runners who are out (DNF, eliminated, finished) get a **"Ma médaille"** button when they tap their name,
and when the race is over a **"Voir les médailles"** button appears under the clock.

## Organiser dashboard (code `TMB`)

- Countdown, next departure time, list of past departures (orange = time changed by hand).
- **Change the next departure**: type a time or use −5 / −1 / +1 / +5 min. "Back to schedule"
  removes the change. The departures after it follow one hour apart.
- Per runner: mark DNF, reactivate, **undo an elimination** (credits the missed loop as a full loop and
  puts the runner back on the current loop), and **Edit** to change the status, loop count and history
  (switch a loop between full and small, delete it, add one). Loops added by hand are marked `*`.
- **Options**: *Arrivée sans délai (test)* removes the 2-minute block after a departure so you can
  validate loops straight away while testing. **Turn it off on race day.** *Célébrations à l'arrivée*
  turns the full-screen celebration on or off.
- Locks itself after 15 minutes without a touch, or with the Lock button.

## TV screen

Open `tv.html` on the TV (or a computer plugged into it). It shows the time left, the loop number,
the next start and the time. It turns orange for the last 5 minutes and shows DÉPART at each start.

- **It isn't linked to the tablet** (no backend). The first time, set the start of loop 1 and the
  number of loops (8 by default). It then runs by itself, one loop an hour, even after a reload.
- If an organiser moves a departure, do the same on the TV: *Régler*, then −5 / −1 / +1 / +5 min.
- **It plays the departure music by itself.** Setting the start time is the one click the browser needs.
  After a reload it needs one more click (an orange sticker says so).
- On the tablet itself, with nothing set, it follows the race. Move or tap to show the buttons.

## Race bibs (code `TMB`)

**DOSSARDS** on the organiser page: identical bibs with a blank number and name, to fill in by hand. A5 landscape,
two per A4 sheet, 14 by default. Print at 100 %, in colour, cut along the dotted line and pin through the circles.

## Slides (code `TMB`)

**PRÉSENTATION** on the organiser page opens the briefing: 13 slides, in French or English.

- Next / previous: tap the right / left side of the slide, swipe, arrow keys, space or a clicker.
- Full screen: the ⛶ button or `F`. `Esc` or the ✕ (move or tap to show it) leaves.
- The last slide plays the song from the start, on repeat, during the questions. It fades out when you leave the slide.
- Texts are the `dk…` keys in `js/i18n.js`. The course shape, toilet spots and direction arrows are in `js/course.js`.
- The slides stay open: the 15-minute auto-lock is off on this page only.

## Settings (code `TMB`)

- Start date and time (only before the first departure).
- Runners: add, rename (edit the name and tap away), remove (only before the first departure).
- Event: place, edition (e.g. "Édition #1") and *message du jour* for the home page (any time).
  The place and edition also appear on the medals.
- Loop limit (empty = no limit, can change at any time), loop distances, default language.
- Volume: one bar for the departure music, one for the voice. Letting go plays a sample. Saved on this
  device only: set the TV's on the TV.
- Change both access codes.
- Danger zone: reset the race (keeps runners and settings) or erase everything.

---

## Publish on GitHub Pages

1. Push this folder to a GitHub repository (all files at the repository root).
2. On GitHub: **Settings → Pages**.
3. Under *Build and deployment*, set **Source: Deploy from a branch**, **Branch: `main`**, folder **`/ (root)`**, then **Save**.
4. After a minute the site is live at `https://<your-user>.github.io/<repo-name>/`.

To try it on your computer first, serve the folder (opening `index.html` straight from disk works,
but offline mode and sounds need a server):

```sh
python3 -m http.server 8123
# then open http://localhost:8123
```

## Tablet setup (do this the day before)

1. Open the GitHub Pages URL once **with internet**, so every file gets cached for offline use.
   Open the organiser and settings pages once too.
2. **Add to the home screen**, which opens it fullscreen with no browser bar:
   - iPad (Safari): Share → *Add to Home Screen*.
   - Android (Chrome): ⋮ menu → *Add to Home screen* / *Install app*.
3. **Keep the screen always on**:
   - iPad: Settings → Display & Brightness → *Auto-Lock: Never*.
   - Android: Settings → Display → *Screen timeout*: the longest option, or enable *Stay awake*
     in Developer options while charging.
4. Turn on **Guided Access** (iPad: Settings → Accessibility) or **Screen pinning** (Android) so
   runners can't leave the app by accident.
5. Keep the tablet **plugged in**, and turn off battery saver (it can pause the page).
6. **Tap the screen once** after opening the app. Browsers only allow sound after a first touch.
7. Do a test run: set a start time 6 minutes from now and watch the countdown, then
   *Reset the race* in settings.

> The clock uses the tablet's own time. Make sure it is set to automatic time.
> If the app is closed during a departure, that departure is applied as soon as it opens again
> (runners still "Running" get eliminated; organisers can undo it).

## Change the access codes

The easy way is **Settings → Access codes**. The new code is hashed and saved on the tablet.

To change the **default** codes in the source (used on a fresh tablet or after *Erase everything*):

1. Compute the SHA-256 of the new code **in uppercase**:
   ```sh
   printf 'NEWCODE' | shasum -a 256
   ```
2. Paste the hex result into `BY.DEFAULT_ORGANISER_HASH` or `BY.DEFAULT_SETTINGS_HASH` in `js/state.js`.

Only the hashes are stored, never the codes themselves.

> ⚠️ **This is light protection to stop accidents, not real security.** Everything runs in the
> browser: anyone who opens the developer tools can read or change the data in `localStorage`
> and get past the codes.

## Sounds

Every action has a sound generated in the browser, so no sound files are needed: clicks, opening
pages, tapping a name, arriving after a full or small loop (different fanfares),
fixing a loop, giving up, the countdown pop-up and beeps, the GO horn, codes, saves and errors.
The mute toggle is on the main screen (sound is on by default).

- Tweak a sound: edit its notes in `BY.SYNTH` in `js/sound.js`.
- Use your own file instead: put it in `/sounds` and set its path in `BY.SOUND_FILES` (same file).
  A missing file falls back to the generated sound.

The full list of actions is in `sounds/README.md`.

## Departure music

Before every departure, a song plays on the main screen (`index.html`). Settings are in `BY.MUSIC`
at the bottom of `js/sound.js`:

| Setting         | Now                                  | Meaning                                        |
|-----------------|--------------------------------------|------------------------------------------------|
| `file`          | `sounds/Exit Music (For A Film).mp3` | The song                                       |
| `leadSeconds`   | `230`                                | Starts 3:50 before each departure (1 min before = 2:50 in the song, GO = 3:50) |
| `fadeAtSeconds` | `235`                                | Starts fading out at 3:55 in the song (5 s after GO) |
| `fadeSeconds`   | `3`                                  | Length of the fade                             |

- The song is lined up with the departure: if the app opens 2 minutes before, it starts at 1:50 in.
  If an organiser moves the departure, the song jumps to match.
- The mute button stops it. Browsers want **one tap** each time a page is opened: an orange
  "Touche l'écran" sticker shows while the music is still blocked.
- It plays on the TV, the main screen, the organiser page and the settings page, not on the slides (except the last one, see Slides).
  If the TV and the tablet are in the same room, mute one of them: they aren't linked, so they would echo.
- The **Musique** box on the organiser page says what the music is doing, or why it isn't playing, and has a test button.
- To change the song, replace the file and update `file` in `BY.MUSIC` and the matching line in the
  `SOUNDS` list in `sw.js` (spaces written as `%20`), then bump `CACHE`.

## Customising

| What                         | Where                                                  |
|------------------------------|--------------------------------------------------------|
| Any text, FR or EN           | `js/i18n.js` (one object, same keys in `fr` and `en`)  |
| Colours, fonts, sizes        | `:root` block at the top of `css/style.css`            |
| Countdown steps              | `STEPS` in `js/clock.js`                               |
| Loop type of a credited loop | `BY.CREDITED_LOOP` in `js/state.js`                    |
| Countdown window timings     | `CD_HIDE_AFTER` in `js/app.js`                         |
| Undo time                    | `UNDO_MS` in `js/app.js` (10 s)                        |
| Celebration length           | `CELEBRATE_MS` / `CELEBRATE_MILESTONE_MS` in `js/app.js` |
| Milestones                   | `BY.MILESTONES_KM` / `BY.MILESTONES_LOOPS` in `js/state.js` |
| Voice speed                  | `RATE` in `js/voice.js` (volume: settings page)        |
| Spoken sentences             | `say_*` keys in `js/i18n.js`                           |
| Medal GIF: size, speed, length | `SCALE`, `FPS`, `DURATION` at the top of `js/medal.js` |
| Medal GIF drawing            | `drawFrame()` in `js/medal.js`                         |
| Anti mis-tap delay on ARRIVÉ | `BY.MIN_LOOP_MS` in `js/state.js` (2 min)              |
| Sounds                       | `BY.SYNTH` / `BY.SOUND_FILES` in `js/sound.js`         |

**After changing any file**, bump `CACHE` in `sw.js` (e.g. `backyard-v2`) so the tablet picks up the
new version, then reload the page twice while online.

## Files

```
index.html          main tablet screen
organiser.html      organiser code prompt + dashboard
settings.html       settings code prompt + settings
slides.html         briefing slides
tv.html             TV screen
bibs.html           printable race bibs
results.html        standings + medals
css/style.css       design tokens + components
css/slides.css      slide layouts + animations
css/tv.css          TV screen
css/bibs.css        race bibs + print layout
js/i18n.js          all FR / EN strings
js/state.js         data model, localStorage, race rules
js/clock.js         drift-free countdown + automatic departures
js/sound.js         generated sounds, optional files, departure music
js/voice.js         spoken announcements
js/medal.js         on-screen medal + animated medal GIF + group poster + share/save
js/gif.js           small GIF encoder (no library, works offline)
js/results.js       results page logic
js/common.js        shared boot (language, mute, service worker)
js/auth.js          SHA-256 code check + 15 min auto-lock
js/app.js           main screen logic
js/organiser.js     organiser dashboard logic
js/settings.js      settings logic
js/course.js        course shape (from the GPX)
js/slides.js        slide navigation, course maps
js/tv.js            TV screen logic
js/bibs.js          race bib drawing
sw.js               offline cache (service worker)
manifest.webmanifest, icon.svg   home-screen install
sounds/             departure music + optional custom sounds
reference/          the two original HTML sheets, for visual comparison
```

## Data

Everything is saved in one `localStorage` key: `backyard-state-v1`, holding `config`, `participants`
and `departures`. See the comment at the top of `js/state.js` for the full shape.
Clearing the browser's website data erases the race.

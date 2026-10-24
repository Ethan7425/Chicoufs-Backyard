# Sounds

Every action already has a sound **generated in the browser** (Web Audio API), so no files are needed.
The recipes are in `BY.SYNTH` in `js/sound.js`: change the notes there to tweak a sound.

To use your own file for an action instead, put it in this folder and set its path in
`BY.SOUND_FILES` (top of `js/sound.js`), e.g. `click: "sounds/click.mp3"`. If the file loads, it replaces
the generated sound; if it's missing, the generated sound plays. Also add it to the `SOUNDS` list in
`sw.js` so it works offline.

| Action            | When it plays                                   | Generated sound           |
|-------------------|-------------------------------------------------|---------------------------|
| `click`           | Any other button, FR/EN, mute                   | Short tick                |
| `nav`             | Opening home / organiser / settings             | Two-note blip up          |
| `tap_name`        | A runner taps their name card                   | Rising blip               |
| `arrive_big`      | Back from a **full** loop (tapped "Grande")     | Big 4-note fanfare        |
| `arrive_small`    | Back from a **small** loop (tapped "Petite")    | Short 3-note fanfare      |
| `choose_big`      | Fixing the last loop to full                    | Low punchy "go"           |
| `choose_small`    | Fixing the last loop to small                   | Light two-note chirp      |
| `abandon`         | Tapping "Abandon" (before confirming)           | Falling note              |
| `abandon_confirm` | DNF confirmed (also organiser "Mark DNF", resets) | Sad trombone            |
| `countdown_show`  | Countdown window pops up (5 min … 10 s)         | Swoop + bright double beep |
| `countdown_tick`  | A countdown step while the window is hidden     | Double beep               |
| `countdown_final` | Countdown at 9 … 1                              | Single high beep          |
| `departure`       | "DÉPART" / "GO"                                 | Rising horn chord         |
| `unlock`          | Right code entered                              | Up chime                  |
| `lock`            | Organiser / settings locked                     | Down chime                |
| `saved`           | A setting or departure time saved               | Bright two-note ding      |
| `error`           | Wrong code, refused action                      | Low double buzz           |

## Departure music

`Exit Music (For A Film).mp3` plays before each departure. See `BY.MUSIC` at the bottom of
`js/sound.js` and the "Departure music" section of the main README.

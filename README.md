# Saltline Courier

[![make.fun bounty](https://make.fun/badge/best-flight-game-20261219-1200.svg)](https://make.fun/bounty/best-flight-game-20261219-1200)
[![rank](https://make.fun/badge/best-flight-game-20261219-1200/Arjuna2510/best-flight-game-20261219-1200/rank.svg)](https://make.fun/bounty/best-flight-game-20261219-1200)
[![reward](https://make.fun/badge/best-flight-game-20261219-1200/Arjuna2510/best-flight-game-20261219-1200/reward.svg)](https://make.fun/bounty/best-flight-game-20261219-1200)

An original island flight game for the browser. You fly the evening mail
run over the Saltline archipelago in a cream-and-coral taildragger: roll
out of Home Cay, thread five lit rings, land the mail on the far strip,
beat the evening gusts home over Port Lantern, and put her down gently.
Fuel, stall, crosswind and hull damage turn every sortie into decisions.

## Play

Serve `game/` with any static file server and open `index.html` in
desktop Chrome (ES modules need http, not file://). No network, no build step, no library.

- **W / S** — throttle up / down (Shift / Ctrl also work)
- **Arrow keys or A / D** — pitch and roll; bank to turn
- **Space** — brake on the ground, flaps in the air
- **Mouse hold** — steer toward the pointer
- **C** — chase / cockpit camera
- **P** — pause, **M** — mute, **R** — restart
- **1 / 2** on the title screen — calm or gusty evening

Deterministic demo states for screenshots: `?demo=title|takeoff|ring|landing|win|crash`.

## Layout

- `game/src/config.js` — palette, constants, deterministic noise
- `game/src/terrain.js` — archipelago heightfield, strips, town, scenery
- `game/src/physics.js` — flight model: stall, gusts, fuel, damage, landings
- `game/src/missions.js` — the five jobs, rings, scoring, grades
- `game/src/render.js` — chase-camera projected-polygon renderer
- `game/src/aircraft.js` — the courier plane and particles
- `game/src/hud.js` — lit instruments, tapes, compass, minimap
- `game/src/screens.js` — title, pause and end screens
- `game/src/input.js`, `game/src/audio.js` — controls and procedural sound
- `main.ts` — copies `game/` + `screenshots/` to the output and writes
  `dossier.json` via the vendored make.fun library

MIT licensed. All art, names and sounds are original and generated in code.

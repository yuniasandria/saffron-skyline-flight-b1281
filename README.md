# Saffron Skyline — Lantern Ring Run

A sunset archipelago flight game in one static page. Thread 14 glowing lantern
rings over islands, harbours, windmills and a lighthouse coast before the light
fades, then land on the home strip.

## Play
Open `game/index.html` in a desktop browser (no network, no build step).

- Steer: Arrow keys / WASD / mouse
- Throttle: Shift / Ctrl
- Boost: Space
- Pause: P · Restart run: R

Flight model: throttle vs drag vs climb bleed, stall warning and nose-drop,
crosswind gusts, banked turns. Scoring rewards dead-centre ring threading and
combo streaks; each ring buys back 2.5 s of light. HUD shows altitude, speed,
heading, artificial horizon, throttle, boost, wind, course progress and a
next-ring guide arrow. Engine and ring chimes are synthesised with WebAudio.

Everything is drawn at runtime with canvas paths — sky, sea glitter, islands
with villages, snow-capped ranges, balloons, sailboats, the lantern plane with
lit instruments and wingtip lights. The world is seeded, so a given `?seed=`
always flies the same course. `?shot=start|play|ring|end&seed=7` stages the
deterministic scenes used for the screenshots in `screenshots/`.

## Entry program
`node main.ts` (Node 22+) copies `game/` + `screenshots/` to the output
directory and writes `dossier.json` via `vendor/makefun-game.ts`.
Locally: `mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts`.

MIT licensed. Original code, art and names.

![make.fun](https://make.fun/badge/best-flight-game-20261220-1200.svg)
![rank](https://make.fun/badge/best-flight-game-20261220-1200/yuniasandria/saffron-skyline-flight-b1281/rank.svg)
![reward](https://make.fun/badge/best-flight-game-20261220-1200/yuniasandria/saffron-skyline-flight-b1281/reward.svg)

[Make the best flight game on make.fun](https://make.fun/bounty/best-flight-game-20261220-1200)

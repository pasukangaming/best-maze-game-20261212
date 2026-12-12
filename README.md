# Emberdeep — the lantern maze

[![make.fun](https://make.fun/badge/best-maze-game-20261212-1200.svg)](https://make.fun/c/best-maze-game-20261212-1200)
[![rank](https://make.fun/badge/best-maze-game-20261212-1200/pasukangaming/best-maze-game-20261212/rank.svg)](https://make.fun/c/best-maze-game-20261212-1200)
[![reward](https://make.fun/badge/best-maze-game-20261212-1200/pasukangaming/best-maze-game-20261212/reward.svg)](https://make.fun/c/best-maze-game-20261212-1200)

An original maze game for the make.fun bounty **Make the best maze game**
([bounty page](https://make.fun/c/best-maze-game-20261212-1200)). It plays
offline in a desktop browser from static files only — no network requests,
no build step, no libraries.

## The game

Five depths of carved dark, each a fresh procedurally generated maze
(recursive-backtracker carving, then a braid pass that opens loops so a
chase is never a dead end). On every depth you carry a lantern whose oil
burns down, and you must:

- **Find every ember key** hidden in the dead ends, then reach the
  **sealed gate** — it only opens with all keys in hand.
- **Chart the map as you go**: fog of war dims what you have left and
  hides what you have not seen; the explored map beside the maze fills
  in cell by cell, with keys, gate and wardens marked once charted.
- **Mind the wardens**: hooded hunters patrol the corridors and chase
  by shortest path when your light comes near. A touch costs a heart;
  three hearts, then the dark.
- **Spend your tools well**: ember charges blast cracked walls into
  shortcuts (E), a compass pulse threads a gold path to the next key
  for 25 points (SPACE), oil flasks refill the lantern, coins and
  beating par time build the score.
- **Descend**: mazes grow, keys and wardens multiply, and each depth
  has its own stone and palette — Sunken Steps, Mossdark Halls, Ember
  Vaults, Flooded Galleries, and the Heart of Emberdeep. Clear all
  five and the endless descent begins.

Every run is timed and counted: depth clock against par, steps, coins,
hearts, keys, oil, score.

## How to play

- **WASD / arrow keys** walk (smooth movement, wall-sliding corners).
- **Mouse**: click a corridor and the explorer paths there; panel
  buttons trigger compass, blast, pause and sound.
- **Touch**: drag to steer, tap to path or press buttons.
- **E** blast a cracked wall · **SPACE** compass pulse · **P** pause ·
  **M** sound · **R** restart · **Enter** confirm.

Sound is synthesised live with WebAudio (a cave drone, pickup chimes,
warden hits, the gate's fanfare) — there are no audio files.

## Run it

```sh
node serve.ts          # serves game/ on http://localhost:8080
```

Or open `game/index.html` through any static file server. Screenshot
presets are deterministic: `?shot=start|play|deep|win&seed=emberdeep`.

## Hand in the dossier

```sh
mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
```

`main.ts` (Node 22, standard library only) copies `game/` and
`screenshots/` to the output directory and writes `dossier.json` with
the vendored `vendor/makefun-game.ts` from the competition kit,
unchanged.

## Source layout

- `game/index.html` + `game/styles.css` — the page shell.
- `game/src/config.js` — the five depths, palettes and run rules.
- `game/src/maze.js` — carving, braiding, BFS paths and fields.
- `game/src/world.js` — the run: player, wardens, pickups, gate, score.
- `game/src/render.js` — canvas drawing: maze, fog, lantern, map, panel.
- `game/src/input.js` — keyboard, mouse pathing and touch steering.
- `game/src/audio.js` — WebAudio synthesis, no audio files.
- `game/src/shots.js` — deterministic screenshot presets.
- `game/src/random.js` — seeded RNG so depths replay from their seed.
- `game/src/main.js` — boot and the frame loop.

## License

MIT — see [LICENSE](LICENSE).

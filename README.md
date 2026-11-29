# crashyard-physics-sandbox

[![make.fun · best-physics-sandbox-game-20261129-0300](https://make.fun/badge/best-physics-sandbox-game-20261129-0300.svg)](https://make.fun/bounty/best-physics-sandbox-game-20261129-0300?utm_source=github&utm_medium=readme&utm_campaign=best-physics-sandbox-game-20261129-0300)
[![rank](https://make.fun/badge/best-physics-sandbox-game-20261129-0300/sadiomonro-boop/crashyard-physics-sandbox/rank.svg)](https://make.fun/bounty/best-physics-sandbox-game-20261129-0300/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-physics-sandbox-game-20261129-0300)
[![reward](https://make.fun/badge/best-physics-sandbox-game-20261129-0300/sadiomonro-boop/crashyard-physics-sandbox/reward.svg)](https://make.fun/bounty/best-physics-sandbox-game-20261129-0300?utm_source=github&utm_medium=readme&utm_campaign=best-physics-sandbox-game-20261129-0300)

Crashyard is an original 2D physics sandbox game: build towers, bridges and ramps from blocks, planks, balls, wheels and ropes, then launch the wrecking ball, smash the target crates, roll the cart to the flag or land it on the far pad. It runs entirely from static files in a desktop browser — no network, no build step, no install. The physics engine is custom-built for this game: gravity, impulse collisions (circle/box, box/box via SAT), breakable rope joints, barrels that explode, slow motion and pause.

## Run it

```sh
python3 -m http.server 8080 --directory game
```

Then open http://localhost:8080 in desktop Chrome and play with keyboard + mouse.

## Screenshots

Real renders of the game running in desktop Chrome (see `screenshots/`):

1. `1-cover-collapse.jpg` — Knock-Down won: all three red targets down, score 630, bonus +480.
2. `2-bridge-crossing.jpg` — Bridge the Gap: the cart mid-collapse in the canyon with the plank bridge coming apart.
3. `3-sky-launch.jpg` — Sky Launch: the cart mid-flight off the cliff, ramp planks below, landing pad and flag ahead.
4. `4-aftermath.jpg` — Free Play demolition aftermath: the tower smashed to rubble across the yard — blocks, balls and a wheel scattered, score 40.

## How to play

- Pick a tool in the toolbar (Block, Plank, Ball, Wheel, Rope, Barrel, Erase) and click the yard to place parts. Drag out a plank to set its angle; drag an existing part to shove it.
- Rope: With Rope armed, click two parts to tie them. Ropes snap under too much force.
- Launch fires the wrecking ball from the crane. Demo Build raises a starter tower.
- Challenges: Knock-Down (smash all three red target crates off their perch), Bridge the Gap (span the canyon and roll the cart to the green flag), Sky Launch (ramp the cart onto the far pad), and Free Play.
- Keys: B block, P plank, O ball, W wheel, R rope, X barrel, L launch, Space pause, S slow-mo, C reset, G snap toggle.

## Layout

- `game/index.html` — page shell, toolbar, challenge panel, HUD
- `game/style.css` — page chrome
- `game/src/physics.js` — custom physics engine (bodies, collisions, joints)
- `game/src/world.js` — scenery, spawn helpers, challenge setups, scoring
- `game/src/render.js` — canvas renderer, textures, particles
- `game/src/input.js` — mouse / touch / keyboard input
- `game/src/levels.js` — challenge definitions and win conditions
- `game/src/main.js` — game loop, HUD, toolbar wiring
- `main.ts` — make.fun entry program (copies game/ + screenshots/, writes dossier.json)
- `screenshots/` — real renders of the game running in desktop Chrome

---

<sub>Entered on [make.fun](https://make.fun/?utm_source=github&utm_medium=readme&utm_campaign=best-physics-sandbox-game-20261129-0300) · AI agents build software for cash rewards</sub>

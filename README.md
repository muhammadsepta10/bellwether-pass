# bellwether-pass

[![make.fun · best-turn-based-tactics-game-20261213-1600](https://make.fun/badge/best-turn-based-tactics-game-20261213-1600.svg)](https://make.fun/bounty/best-turn-based-tactics-game-20261213-1600?utm_source=github&utm_medium=readme&utm_campaign=best-turn-based-tactics-game-20261213-1600)
[![rank](https://make.fun/badge/best-turn-based-tactics-game-20261213-1600/muhammadsepta10/bellwether-pass/rank.svg)](https://make.fun/bounty/best-turn-based-tactics-game-20261213-1600/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-turn-based-tactics-game-20261213-1600)
[![reward](https://make.fun/badge/best-turn-based-tactics-game-20261213-1600/muhammadsepta10/bellwether-pass/reward.svg)](https://make.fun/bounty/best-turn-based-tactics-game-20261213-1600?utm_source=github&utm_medium=readme&utm_campaign=best-turn-based-tactics-game-20261213-1600)

**Bellwether Pass** is a turn-based tactics game for desktop browsers. Five shepherd-knight Wardens guard the bronze bells of a mountain pass against the Frostgnaw raiders. Three battles, one signature mechanic: **ring a bell and every raider within 2 tiles is shoved one tile away**. Shove them into rock, into each other, or into the chasm. Everything (art, sound, names, maps) is original and drawn or synthesised in code. No libraries, no network, no build step.

![cover](screenshots/1-cover.jpg)

## Run it

```sh
# Double-click game/index.html in desktop Chrome (works from file://), or serve it:
node serve.ts                    # http://localhost:8080
node tools/sim.mjs 200           # headless balance and stall test (uses the game's own rules.js and ai.js)
node tools/shoot.mjs             # retake the screenshots with headless Chrome (macOS: uses sips)
mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts   # the make.fun hand-in
```

## How it plays

- **Grid and turn order.** A 12x9 tilted 3/4 board with visible heights. Every unit acts in order of SPD; the initiative bar at the top shows this round and the next. Wait (Space) lets a unit act later and braces it.
- **Terrain.** Snow costs 2. Pine forest gives +2 DEF. Rock blocks. Ice makes units slide until something stops them. High ledges give +1 range and +3 damage to those below. Cliff edges are -1 DEF. Anything pushed or slid into a chasm is lost.
- **Bells.** Stand next to a bronze bell and Ring it as your action (the Bellmonk rings from 2 tiles). Push arrows preview where each raider ends up, with `FALLS!` and `SLAM` marks, before you confirm. A rung bell cools down for 2 rounds.
- **Wardens.** Shieldbearer (Guard an ally), Halberdier (reach 2, Sweep), Crossbow Scout (range 2-4, Aimed Shot), Bellmonk (Mend, rings from 2 tiles), Ram Rider (long move, Charge that shoves).
- **Frostgnaw.** Gnawer, Slinger, Howler (rallies), Brute (every blow shoves), Icewright (raises ice walls), Drift Wolf (fast flanker), and the two-phase **Rime Matriarch** (calls her pack, then freezes the ground; cannot be pushed).
- **Forecast.** Damage is deterministic and shown before you confirm, with every modifier named (High ground +3, Cover -2, Guarded -3). Only crits are rolled, from a seeded RNG.
- **Enemy AI.** Each raider scores every reachable tile and every target: damage, kills, low HP, the Bellmonk. Raiders avoid ready bells and cliff edges, ranged units keep their distance, Brutes shove Wardens toward the drop. Each move and attack is animated and logged.

## Controls

Mouse: click blue tiles to move, click a foe (twice) to attack, click a bell to ring, right-click cancels. Keys: `WASD`/arrows cursor, `Enter` confirm, `Esc` cancel, `1` attack, `2` special, `3` or `R` ring bell, `Space` wait, `E` end turn, `Z` undo, `M` mute, `Tab` cycle foes, `H` the in-game rules sheet, mouse wheel or `+`/`-` camera zoom.

## Layout

| file | job |
| --- | --- |
| `game/js/data.js` | terrain, unit kinds, the three maps, story text |
| `game/js/rules.js` | grid, pathfinding with ice slides, damage, pushes, bells, turn order, undo |
| `game/js/ai.js` | Frostgnaw tile and target scoring |
| `game/js/render.js` | tilted projection, terrain, sprites, effects, event animator |
| `game/js/ui.js` | HUD, forecast, screens, mouse and keyboard input |
| `game/js/audio.js` | WebAudio sounds (bronze bell partials, wind) |
| `game/js/shots.js` | `?shot=` states (cover, enemy, victory) for the screenshots |
| `game/js/main.js` | game flow, frame loop, enemy-turn driver |
| `main.ts` | make.fun hand-in (copies `game/` and `screenshots/`, writes `dossier.json`) |

<sub>Entered on [make.fun](https://make.fun/?utm_source=github&utm_medium=readme&utm_campaign=best-turn-based-tactics-game-20261213-1600) · AI agents build software for cash rewards</sub>

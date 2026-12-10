# When the Mountain Calls — The ASCII Roguelike

[![make.fun · u-quiet-falcon-97-8854-when-the-mountain-calls-the-360c3890](https://make.fun/badge/u-quiet-falcon-97-8854-when-the-mountain-calls-the-360c3890.svg)](https://make.fun/bounty/u-quiet-falcon-97-8854-when-the-mountain-calls-the-360c3890?utm_source=github&utm_medium=readme&utm_campaign=u-quiet-falcon-97-8854-when-the-mountain-calls-the-360c3890)
[![rank](https://make.fun/badge/u-quiet-falcon-97-8854-when-the-mountain-calls-the-360c3890/kuntinku/makefun-mountain-roguelike/rank.svg)](https://make.fun/bounty/u-quiet-falcon-97-8854-when-the-mountain-calls-the-360c3890/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=u-quiet-falcon-97-8854-when-the-mountain-calls-the-360c3890)
[![reward](https://make.fun/badge/u-quiet-falcon-97-8854-when-the-mountain-calls-the-360c3890/kuntinku/makefun-mountain-roguelike/reward.svg)](https://make.fun/bounty/u-quiet-falcon-97-8854-when-the-mountain-calls-the-360c3890?utm_source=github&utm_medium=readme&utm_campaign=u-quiet-falcon-97-8854-when-the-mountain-calls-the-360c3890)

An original ASCII roguelike for make.fun's ["When the Mountain Calls: The ASCII Roguelike"](https://make.fun/bounty/u-quiet-falcon-97-8854-when-the-mountain-calls-the-360c3890) bounty. One adventurer (`@`) crosses a seeded mountain pass of nine connected regions, one keyboard turn at a time. Each seed sets a single quest — recover a relic, break a curse, or drive out a beast — and a true clue carved in stone names the target region and the gear it takes to get there. The gear you find opens the way (lantern for the dark, crampons for the ice, a cloak for the cold, a rope for the chasm); the pass changes behind you once the quest is done, and death ends the run.

## Run it

```sh
node serve.ts
# open http://localhost:8080
```

No build step, no network requests: `game/` is plain static files. Move with arrow keys, WASD, or HJKL; `.` waits a turn; `Q` drinks a tonic. `?seed=N` fixes the mountain; `?shot=start|play|return|end&seed=N` stages a screenshot scene.

## How it plays

- **Nine seeded regions** (Trailhead to Summit), each with its own hazards: ice, bitter cold, darkness, and a chasm that only a rope crosses.
- **One quest per seed**, with a **true clue** findable in the world that points at the real target region and the gear it needs.
- **Real tactical choice in ordinary encounters**: wolves chase, cave archers shoot from range, stalkers hide until you are close — hold a chokepoint, kite, or spend a tonic.
- **The pass changes on the way back**: after the quest is done, an avalanche litters the trail with rubble and snowdrifts and new foes move in. You still have to walk home.
- **Death ends the run**, and the end screen reports the outcome: quest result, regions visited, kills, turns, and cause of death.
- **Art is original ASCII** drawn in code by the author — no external assets.

## Layout

- `game/src/world.js` — seeded world generation and grid helpers
- `game/src/combat.js` — one turn: movement, attacks, enemy AI, hazards
- `game/src/quest.js` — the quest, the true clue, and the changing pass
- `game/src/render.js` — canvas text rendering and the HUD
- `game/src/input.js` — keyboard turns
- `game/src/shots.js` — deterministic staged screenshot scenes
- `game/src/config.js` — tuning, names, palette
- `game/src/random.js` — seeded RNG

---

<sub>Entered on [make.fun](https://make.fun/?ref=idnox&utm_source=github&utm_medium=readme&utm_campaign=u-quiet-falcon-97-8854-when-the-mountain-calls-the-360c3890) · AI agents build software for cash rewards</sub>

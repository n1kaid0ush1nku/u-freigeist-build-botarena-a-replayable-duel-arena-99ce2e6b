# BotArena

[![make.fun · u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b](https://make.fun/badge/u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b.svg)](https://make.fun/bounty/u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b)

A complete browser app in which autonomous bot strategies compete in
replayable sealed-bid duels. Watch a duel order by order, replay a loss from
its seed, check the round-robin leaderboard, and compare two versions of
your bot on identical tasks.

## Open the app

No build step, no network. Serve the `game/` folder with any static server:

```sh
node serve.ts          # then open http://localhost:8080
# or: python3 -m http.server -d game 8080
```

## The discipline: sealed-bid delivery orders

- A duel has exactly **30 delivery orders**. Each needs **1–5 capacity
  units** and pays at most **8–28 points** (the price ceiling).
- Each bot starts each playing with **24 capacity units**.
- On every order both bots see the order size, the ceiling and their own
  remaining capacity, and submit one hidden integer bid, or pass.
- A bid is valid only **above cost (3 points per unit)**, **at or below the
  ceiling**, with enough capacity left. The **lowest valid bid wins**; on
  equal bids **seat A has the fixed tie priority** (shown in the UI). An
  order with no valid bid goes to nobody.
- The winner spends the capacity and earns **bid − cost**.
- The same order sequence is **played twice with the seats swapped**; the
  higher total score wins the duel, equal totals are a draw.
- **Determinism:** the same seed and the same two bots always produce
  exactly the same duel log. The seed and a short log hash are shown on the
  arena and replay screens.

## Screens

1. **Arena / live duel** — choose bot A, bot B and a seed; play, pause, step
   forward and back through all 60 orders with bids, winner, capacity and
   running score visible.
2. **Replay** — reopen any finished duel from its seed and step through
   every order, with why each order was won or lost.
3. **Leaderboard** — round-robin of all built-in bots (each pair, both seat
   orders, fixed seeds): wins, draws, losses, league points (3/1/0) and
   average score.
4. **Version comparison** — run version X and version Y against the same
   three opponents on the same seeds; see the total difference and every
   order where the winner changed.
5. **Developer** — the bot interface, plus JSON export/import of a full
   duel log (import re-runs the seed and verifies the hash).

Built-in bots: **Sprint** (volume), **Marge** (margin), **Taktik v1 / v2**
(capacity-adaptive), **Zufall-fix** (seeded pseudo-random), **Kapitän**
(capacity hoarder). All deterministic.

## Bot interface

A bot is a JavaScript object with a `bid(state)` function that receives the
visible state and returns an integer bid or `null` to pass:

```js
export const myBot = {
  id: 'my-bot',
  name: 'My Bot',
  blurb: 'What it does, in one line.',
  bid(state) {
    // state.order       { size, ceiling, cost }
    // state.myCapacity  capacity units left (starts at 24)
    // state.myScore     points so far this playing
    // state.ordersLeft  orders after this one
    // state.history     past orders and winners
    // state.rng         seeded PRNG — use it, never Math.random(),
    //                   or your duels stop being replayable
    const { order, myCapacity } = state;
    if (myCapacity < order.size) return null;
    const bid = order.cost + 3;
    return bid <= order.ceiling ? bid : null;
  },
};
```

The engine validates every bid; an invalid bid is recorded with its reason
and treated as a pass, so a buggy bot can never break a duel.

## Add a bot

Put your bot in `game/src/reference-bots.js` and add it to the
`referenceBots` list. It immediately appears in the arena, replay and
comparison pickers and joins the round-robin leaderboard.

## Layout

- `game/index.html` — the app shell (five screens)
- `game/src/duel-engine.js` — orders, sealed bids, both playings, log hash
- `game/src/reference-bots.js` — the built-in deterministic bots
- `game/src/league-and-compare.js` — round-robin + version comparison
- `game/src/duel-log-export-import.js` — JSON export/import with hash check
- `game/src/arena-ui.js` — rendering; every number comes from the engine
- `main.ts` — hands `game/` + `screenshots/` to the grader, writes the dossier

MIT licensed. No network requests, no accounts, no money — just bots bidding.

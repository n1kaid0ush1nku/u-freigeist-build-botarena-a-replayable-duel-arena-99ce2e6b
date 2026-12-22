// duel-engine.js — the sealed-bid delivery duel, exactly as the brief lays it out.
// A duel is 30 delivery orders (1–5 capacity units, price ceiling 8–28 points),
// played twice with the seats swapped; each bot starts each playing with 24
// capacity units. A bid is valid only above cost (3 points per unit), at or
// below the ceiling, with enough capacity left. Lowest valid bid wins and
// earns bid − cost; equal bids go to seat A (the fixed seat priority, shown
// in the UI); an order with no valid bid goes to nobody. Higher total wins.
import { referenceBots } from './reference-bots.js';

export const ORDERS_PER_DUEL = 30;
export const START_CAPACITY = 24;
export const COST_PER_UNIT = 3;
export const TIE_PRIORITY_SEAT = 'A';

/** Deterministic string seed -> 32-bit integer (FNV-1a). */
export function hashSeed(seedText) {
  let h = 0x811c9dc5;
  const s = String(seedText);
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return h >>> 0;
}

/** mulberry32: small deterministic PRNG; same seed, same stream, everywhere. */
export function seededRandom(seedText) {
  let a = hashSeed(seedText);
  return function next() {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** The 30 orders of a duel, derived only from the seed. */
export function ordersForSeed(seed) {
  const rng = seededRandom('orders:' + seed);
  const orders = [];
  for (let i = 0; i < ORDERS_PER_DUEL; i++) {
    const size = 1 + Math.floor(rng() * 5);
    const ceiling = 8 + Math.floor(rng() * 21);
    orders.push({ index: i + 1, size, ceiling, cost: size * COST_PER_UNIT });
  }
  return orders;
}

function botById(id) {
  const bot = referenceBots.find((b) => b.id === id);
  if (!bot) throw new Error('unknown bot: ' + id);
  return bot;
}

/**
 * Ask one bot for its sealed bid. The bot sees the order size, the ceiling
 * and its own remaining capacity (plus public history), and returns an
 * integer bid or null to pass. Invalid answers are treated as a pass and
 * recorded with the reason, so a buggy bot can never break a duel.
 */
export function askBotForBid(bot, visibleState) {
  let raw;
  try {
    raw = bot.bid(visibleState);
  } catch (err) {
    return { bid: null, valid: false, reason: 'bot threw: ' + err.message };
  }
  if (raw === null || raw === undefined) return { bid: null, valid: false, reason: 'passed' };
  if (!Number.isInteger(raw)) return { bid: raw, valid: false, reason: 'not an integer bid' };
  if (visibleState.myCapacity < visibleState.order.size)
    return { bid: raw, valid: false, reason: 'not enough capacity left' };
  if (raw <= visibleState.order.cost)
    return { bid: raw, valid: false, reason: 'bid not above cost ' + visibleState.order.cost };
  if (raw > visibleState.order.ceiling)
    return { bid: raw, valid: false, reason: 'bid above ceiling ' + visibleState.order.ceiling };
  return { bid: raw, valid: true, reason: 'valid bid' };
}

function visibleStateFor(order, seat, capacity, score, history, seed, playing) {
  return {
    seed,
    playing,
    seat,
    orderIndex: order.index,
    ordersLeft: ORDERS_PER_DUEL - order.index,
    order: { size: order.size, ceiling: order.ceiling, cost: order.cost },
    myCapacity: capacity,
    myScore: score,
    history: history.map((h) => ({ ...h })),
    // A private deterministic stream per bot/seat/playing/order, so a
    // pseudo-random bot is still perfectly replayable from the seed.
    rng: seededRandom(`bot:${seed}:${playing}:${seat}:${order.index}`),
  };
}

/** Play the 30 orders once with botA in seat A and botB in seat B. */
export function playSequence(orders, botAId, botBId, seed, playing) {
  const bots = { A: botById(botAId), B: botById(botBId) };
  const capacity = { A: START_CAPACITY, B: START_CAPACITY };
  const score = { A: 0, B: 0 };
  const won = { A: 0, B: 0 };
  const history = [];
  const log = [];
  for (const order of orders) {
    const answers = {};
    for (const seat of ['A', 'B']) {
      answers[seat] = askBotForBid(
        bots[seat],
        visibleStateFor(order, seat, capacity[seat], score[seat], history, seed, playing),
      );
    }
    let winner = null;
    let why;
    const a = answers.A;
    const b = answers.B;
    if (a.valid && b.valid) {
      if (a.bid < b.bid) { winner = 'A'; why = `lowest valid bid (${a.bid} < ${b.bid})`; }
      else if (b.bid < a.bid) { winner = 'B'; why = `lowest valid bid (${b.bid} < ${a.bid})`; }
      else { winner = TIE_PRIORITY_SEAT; why = `equal bids ${a.bid} — seat ${TIE_PRIORITY_SEAT} has the fixed tie priority`; }
    } else if (a.valid || b.valid) {
      winner = a.valid ? 'A' : 'B';
      const loser = winner === 'A' ? 'B' : 'A';
      why = `only seat ${winner} bid validly; seat ${loser} ${answers[loser].reason}`;
    } else {
      why = `no valid bid (A: ${a.reason}; B: ${b.reason}) — order goes to nobody`;
    }
    let profit = 0;
    if (winner) {
      profit = answers[winner].bid - order.cost;
      capacity[winner] -= order.size;
      score[winner] += profit;
      won[winner] += 1;
    }
    const entry = {
      playing,
      order: order.index,
      size: order.size,
      ceiling: order.ceiling,
      cost: order.cost,
      bidA: a.bid, bidB: b.bid,
      validA: a.valid, validB: b.valid,
      winner,
      profit,
      capacityA: capacity.A, capacityB: capacity.B,
      scoreA: score.A, scoreB: score.B,
      why,
    };
    log.push(entry);
    history.push({ order: order.index, size: order.size, ceiling: order.ceiling, winner });
  }
  return { playing, seatA: botAId, seatB: botBId, score, won, capacityLeft: capacity, log };
}

/**
 * A full duel: the same 30 orders played twice, seats swapped, each bot
 * starting again with 24 capacity. Returns the complete duel log — the
 * single source every screen renders from.
 */
export function runDuel(botAId, botBId, seed) {
  const orders = ordersForSeed(seed);
  const first = playSequence(orders, botAId, botBId, seed, 1);
  const second = playSequence(orders, botBId, botAId, seed, 2);
  const totalA = first.score.A + second.score.B;
  const totalB = first.score.B + second.score.A;
  const duel = {
    format: 'botarena-duel/v1',
    seed: String(seed),
    botA: botAId,
    botB: botBId,
    orders,
    playings: [first, second],
    totals: { [botAId]: totalA, [botBId]: totalB },
    totalA,
    totalB,
    winner: totalA === totalB ? null : totalA > totalB ? botAId : botBId,
    result: totalA === totalB ? 'draw' : 'win',
  };
  duel.hash = duelLogHash(duel);
  return duel;
}

/** Short stable hash of the whole duel log (FNV-1a over its canonical JSON). */
export function duelLogHash(duel) {
  const canonical = JSON.stringify({
    seed: duel.seed, botA: duel.botA, botB: duel.botB,
    playings: duel.playings.map((p) => p.log),
    totalA: duel.totalA, totalB: duel.totalB,
  });
  let h1 = 0x811c9dc5;
  let h2 = 0x01000193;
  for (let i = 0; i < canonical.length; i++) {
    const c = canonical.charCodeAt(i);
    h1 = Math.imul(h1 ^ c, 0x01000193);
    h2 = Math.imul(h2 ^ (c + i), 0x85ebca6b);
  }
  return (h1 >>> 0).toString(16).padStart(8, '0') + (h2 >>> 0).toString(16).padStart(8, '0');
}

/** Flatten both playings into the 60-step timeline the arena steps through. */
export function duelTimeline(duel) {
  const steps = [];
  for (const playing of duel.playings) {
    for (const entry of playing.log) steps.push({ ...entry, seatA: playing.seatA, seatB: playing.seatB });
  }
  return steps;
}

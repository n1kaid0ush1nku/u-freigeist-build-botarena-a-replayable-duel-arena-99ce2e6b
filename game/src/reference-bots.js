// reference-bots.js — the deterministic built-in bots shipped with BotArena.
// A bot is a plain object { id, name, blurb, bid(state) }: bid receives the
// visible state (order size, ceiling, own capacity, history, seeded rng)
// and returns one integer bid, or null to pass. See the Developer screen.

function clampBid(state, wanted) {
  const { order, myCapacity } = state;
  if (myCapacity < order.size) return null;
  const bid = Math.min(Math.max(Math.round(wanted), order.cost + 1), order.ceiling);
  return bid > order.cost ? bid : null;
}

/** Sprint: bids just above cost to win volume while capacity lasts. */
export const sprintBot = {
  id: 'sprint',
  name: 'Sprint',
  blurb: 'Bids cost+1 or cost+2 — wins volume early, runs dry late.',
  bid(state) {
    const { order, ordersLeft } = state;
    if (ordersLeft < 6 && state.myCapacity > 10) return clampBid(state, order.cost + 1);
    return clampBid(state, order.cost + (order.size >= 4 ? 2 : 1));
  },
};

/** Marge: only takes orders with a healthy margin over cost. */
export const margeBot = {
  id: 'marge',
  name: 'Marge',
  blurb: 'Bids for margin: wants at least 5 points of profit, else passes.',
  bid(state) {
    const { order } = state;
    const wanted = Math.floor(order.ceiling * 0.82);
    if (wanted - order.cost < 5) return null;
    return clampBid(state, wanted);
  },
};

/** Taktik v1: margin scales with how much capacity is left per order. */
export const taktikV1Bot = {
  id: 'taktik-v1',
  name: 'Taktik v1',
  blurb: 'Adapts margin to remaining capacity and orders left (first version).',
  bid(state) {
    const { order, myCapacity, ordersLeft } = state;
    const pressure = myCapacity / Math.max(1, ordersLeft + 1);
    const margin = pressure > 1.1 ? 2 : pressure > 0.6 ? 4 : 7;
    if (order.ceiling - order.cost < margin) return null;
    return clampBid(state, order.cost + margin);
  },
};

/** Taktik v2: prices by share of the headroom, snipes small orders, dumps late. */
export const taktikV2Bot = {
  id: 'taktik-v2',
  name: 'Taktik v2',
  blurb: 'Prices by headroom share, snipes small orders, dumps capacity late.',
  bid(state) {
    const { order, myCapacity, ordersLeft } = state;
    if (myCapacity < order.size) return null;
    // Endgame: leftover capacity is worthless, take anything profitable.
    if (ordersLeft <= 4) return clampBid(state, order.cost + 1);
    const headroom = order.ceiling - order.cost;
    if (headroom < 3) return null;
    // Capacity is the scarce resource (24 units vs ~90 demanded), so v2
    // prices profit per unit: claim ~65% of the headroom, more when the
    // order is small and capacity-efficient, less when capacity is flush.
    const flush = myCapacity / Math.max(1, ordersLeft + 1) > 1.2;
    const share = order.size <= 2 ? 0.7 : flush ? 0.5 : 0.65;
    const margin = Math.max(3, Math.round(headroom * share));
    return clampBid(state, order.cost + margin);
  },
};

/** Zufall-fix: seeded pseudo-random margin — random-looking, fully replayable. */
export const zufallFixBot = {
  id: 'zufall-fix',
  name: 'Zufall-fix',
  blurb: 'Seeded pseudo-random bids between cost+1 and the ceiling.',
  bid(state) {
    const { order, rng } = state;
    if (rng() < 0.12) return null;
    const span = order.ceiling - order.cost;
    if (span < 1) return null;
    return clampBid(state, order.cost + 1 + Math.floor(rng() * span));
  },
};

/** Kapitän: hoards capacity for big late orders, bids mid-margin. */
export const kapitaenBot = {
  id: 'kapitaen',
  name: 'Kapitän',
  blurb: 'Saves capacity for large orders; mid-margin bids, late surge.',
  bid(state) {
    const { order, myCapacity, ordersLeft } = state;
    if (ordersLeft > 12 && order.size < 3 && myCapacity < 16) return null;
    const margin = ordersLeft <= 6 ? 2 : 4;
    if (order.ceiling - order.cost < margin) return null;
    return clampBid(state, order.cost + margin);
  },
};

export const referenceBots = [
  sprintBot, margeBot, taktikV1Bot, taktikV2Bot, zufallFixBot, kapitaenBot,
];

export function botName(id) {
  const bot = referenceBots.find((b) => b.id === id);
  return bot ? bot.name : id;
}

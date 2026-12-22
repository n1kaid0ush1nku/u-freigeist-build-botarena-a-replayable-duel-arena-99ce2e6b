// league-and-compare.js — round-robin leaderboard and bot version comparison.
// Leaderboard: every pair of built-in bots, both seat orders, over a fixed
// seed set; league points are 3 per duel win, 1 per draw. Version comparison
// runs version X and version Y against the same three opponents on the same
// seeds and lists every order whose winner changed between the two versions.
import { runDuel, duelTimeline } from './duel-engine.js';
import { referenceBots, botName } from './reference-bots.js';

export const LEAGUE_SEEDS = ['league-1', 'league-2', 'league-3', 'league-4', 'league-5', 'league-6'];
export const COMPARE_SEEDS = ['compare-1', 'compare-2', 'compare-3', 'compare-4', 'compare-5', 'compare-6', 'compare-7', 'compare-8'];

/** Round-robin of all built-in bots: each pair, both seat orders, fixed seeds. */
export function runRoundRobinLeaderboard(seeds = LEAGUE_SEEDS) {
  const table = new Map(referenceBots.map((b) => [b.id, {
    id: b.id, name: b.name, played: 0, wins: 0, draws: 0, losses: 0,
    leaguePoints: 0, scoreSum: 0, ordersWon: 0,
  }]));
  let duels = 0;
  for (const a of referenceBots) {
    for (const b of referenceBots) {
      if (a.id === b.id) continue;
      for (const seed of seeds) {
        const duel = runDuel(a.id, b.id, seed);
        duels++;
        const rowA = table.get(a.id);
        const rowB = table.get(b.id);
        rowA.played++; rowB.played++;
        rowA.scoreSum += duel.totalA;
        rowB.scoreSum += duel.totalB;
        rowA.ordersWon += duel.playings[0].won.A + duel.playings[1].won.B;
        rowB.ordersWon += duel.playings[0].won.B + duel.playings[1].won.A;
        if (duel.winner === null) {
          rowA.draws++; rowB.draws++;
          rowA.leaguePoints += 1; rowB.leaguePoints += 1;
        } else if (duel.winner === a.id) {
          rowA.wins++; rowB.losses++; rowA.leaguePoints += 3;
        } else {
          rowB.wins++; rowA.losses++; rowB.leaguePoints += 3;
        }
      }
    }
  }
  const rows = [...table.values()].map((r) => ({
    ...r, averageScore: r.played ? r.scoreSum / r.played : 0,
  }));
  rows.sort((x, y) => y.leaguePoints - x.leaguePoints || y.averageScore - x.averageScore || x.name.localeCompare(y.name));
  return { rows, duels, seeds };
}

/**
 * Compare two bot versions against the same three opponents on the same
 * seeds. Returns per-opponent totals, the overall difference, and the list
 * of individual orders where the winner changed between X and Y.
 */
export function compareBotVersions(versionXId, versionYId, opponentIds, seeds = COMPARE_SEEDS) {
  const perOpponent = [];
  const changedOrders = [];
  let totalX = 0;
  let totalY = 0;
  let winsX = 0;
  let winsY = 0;
  let draws = 0;
  for (const opponentId of opponentIds) {
    let sumX = 0;
    let sumY = 0;
    for (const seed of seeds) {
      const duelX = runDuel(versionXId, opponentId, seed);
      const duelY = runDuel(versionYId, opponentId, seed);
      sumX += duelX.totalA;
      sumY += duelY.totalA;
      if (duelX.winner === versionXId) winsX++; else if (duelX.winner === null) draws++;
      if (duelY.winner === versionYId) winsY++;
      const stepsX = duelTimeline(duelX);
      const stepsY = duelTimeline(duelY);
      for (let i = 0; i < stepsX.length; i++) {
        const winnerName = (step, duel) =>
          step.winner === null ? 'nobody' : botName(step.winner === 'A' ? step.seatA : step.seatB);
        const before = winnerName(stepsX[i], duelX);
        const after = winnerName(stepsY[i], duelY);
        if (before !== after) {
          changedOrders.push({
            opponent: botName(opponentId), seed,
            playing: stepsX[i].playing, order: stepsX[i].order,
            size: stepsX[i].size, ceiling: stepsX[i].ceiling,
            winnerWithX: before, winnerWithY: after,
            bidX: stepsX[i].bidA, bidY: stepsY[i].bidA,
          });
        }
      }
    }
    perOpponent.push({ opponentId, opponent: botName(opponentId), sumX, sumY, diff: sumY - sumX });
    totalX += sumX;
    totalY += sumY;
  }
  return {
    versionX: botName(versionXId), versionY: botName(versionYId),
    perOpponent, totalX, totalY, diff: totalY - totalX,
    winsX, winsY, draws, seeds, changedOrders,
  };
}

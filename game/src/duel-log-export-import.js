// duel-log-export-import.js — JSON export and import of a full duel log.
// Export serialises the complete log (seed, bots, orders, both playings,
// totals, hash). Import parses it back, re-runs the duel from its seed and
// bots, and only accepts the log if the recomputed hash matches — so an
// imported replay is verified deterministic, never taken on trust.
import { runDuel, duelLogHash } from './duel-engine.js';

/** Serialise a duel log to pretty JSON for download or clipboard. */
export function exportDuelLogJson(duel) {
  return JSON.stringify(duel, null, 2);
}

/** Trigger a browser download of the duel log JSON. */
export function downloadDuelLog(duel) {
  const blob = new Blob([exportDuelLogJson(duel)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `botarena-${duel.botA}-vs-${duel.botB}-seed-${duel.seed}.json`;
  a.click();
  URL.revokeObjectURL(url);
}

/**
 * Parse and verify an imported duel log. Throws with a readable reason on
 * malformed JSON, a wrong format tag, or a hash that does not reproduce
 * from the seed — the determinism check that makes replays trustworthy.
 */
export function importDuelLogJson(text) {
  let parsed;
  try {
    parsed = JSON.parse(text);
  } catch (err) {
    throw new Error('not valid JSON: ' + err.message);
  }
  if (!parsed || parsed.format !== 'botarena-duel/v1')
    throw new Error('missing format tag "botarena-duel/v1"');
  if (typeof parsed.seed !== 'string' || !parsed.botA || !parsed.botB)
    throw new Error('log must name seed, botA and botB');
  const rerun = runDuel(parsed.botA, parsed.botB, parsed.seed);
  if (parsed.hash && parsed.hash !== rerun.hash)
    throw new Error(`hash mismatch: log says ${parsed.hash}, seed replays to ${rerun.hash}`);
  if (duelLogHash(rerun) !== rerun.hash)
    throw new Error('internal hash check failed');
  return { duel: rerun, verifiedHash: rerun.hash };
}

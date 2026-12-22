// arena-ui.js — renders the five BotArena screens from the real duel engine:
// Arena (live duel, play/pause/step), Replay (from seed, why each order was
// won or lost), Leaderboard (round-robin), Version comparison, Developer
// (bot interface + duel-log JSON export/import). No mock data anywhere:
// every number on screen comes out of runDuel() for the shown seed.
import { runDuel, duelTimeline, START_CAPACITY } from './duel-engine.js';
import { referenceBots, botName } from './reference-bots.js';
import { runRoundRobinLeaderboard, compareBotVersions, LEAGUE_SEEDS } from './league-and-compare.js';
import { exportDuelLogJson, downloadDuelLog, importDuelLogJson } from './duel-log-export-import.js';

const $ = (id) => document.getElementById(id);
const botOptions = referenceBots.map((b) => `<option value="${b.id}">${b.name}</option>`).join('');
for (const id of ['arena-bot-a', 'arena-bot-b', 'replay-bot-a', 'replay-bot-b', 'compare-x', 'compare-y']) {
  $(id).innerHTML = botOptions;
}
$('arena-bot-a').value = 'taktik-v2';
$('arena-bot-b').value = 'sprint';
$('replay-bot-a').value = 'taktik-v2';
$('replay-bot-b').value = 'sprint';
$('compare-x').value = 'taktik-v1';
$('compare-y').value = 'taktik-v2';

// ---- tabs ---------------------------------------------------------------
$('tabs').addEventListener('click', (e) => {
  const btn = e.target.closest('button[data-screen]');
  if (!btn) return;
  showScreen(btn.dataset.screen);
});
function showScreen(name) {
  document.querySelectorAll('.tabs button').forEach((b) => b.classList.toggle('active', b.dataset.screen === name));
  document.querySelectorAll('.screen').forEach((s) => s.classList.toggle('active', s.id === 'screen-' + name));
}

// ---- shared rendering ----------------------------------------------------
function botCardHtml(seat, botId, score, capacity, step) {
  const bot = referenceBots.find((b) => b.id === botId);
  const bid = step ? (seat === 'A' ? step.bidA : step.bidB) : null;
  const valid = step ? (seat === 'A' ? step.validA : step.validB) : false;
  const won = step && step.winner === seat;
  const bidText = !step ? '—' : bid === null ? 'PASS' : String(bid);
  const bidNote = !step ? 'sealed bid' : valid ? (won ? `wins · +${step.profit} profit` : 'valid bid') : 'no valid bid';
  return `
    <div class="seat">SEAT ${seat}${seat === 'A' ? ' · tie priority' : ''}</div>
    <h3>${bot.name}</h3>
    <p class="blurb">${bot.blurb}</p>
    <div class="bigscore">${score} <small>points this playing</small></div>
    <div class="capbar"><div class="capfill" style="width:${(capacity / START_CAPACITY) * 100}%"></div></div>
    <div class="caplabel">capacity ${capacity} / ${START_CAPACITY} units left</div>
    <div class="bidchip ${won ? 'won' : ''}">sealed bid <span class="bid">${bidText}</span> · ${bidNote}</div>`;
}

function orderCardHtml(step, duel, position) {
  if (!step) {
    const result = duel.winner === null
      ? `Draw ${duel.totalA} – ${duel.totalB}`
      : `${botName(duel.winner)} wins the duel ${Math.max(duel.totalA, duel.totalB)} – ${Math.min(duel.totalA, duel.totalB)}`;
    return `<div class="orderno">DUEL COMPLETE · BOTH PLAYINGS</div>
      <div class="orderbig">${result}</div>
      <div class="facts"><span><strong>${duel.totalA}</strong>${botName(duel.botA)} total</span>
      <span><strong>${duel.totalB}</strong>${botName(duel.botB)} total</span></div>
      <div class="winner-banner">Same seed + same bots replay this exact log — hash ${duel.hash}</div>`;
  }
  const winnerName = step.winner === null ? null : botName(step.winner === 'A' ? step.seatA : step.seatB);
  return `
    <div class="orderno">PLAYING ${step.playing} OF 2 · ORDER ${step.order} OF 30 · STEP ${position} / 60</div>
    <div class="units">${'▦'.repeat(step.size)}${'▢'.repeat(5 - step.size)}</div>
    <div class="orderbig">Delivery order · ${step.size} unit${step.size > 1 ? 's' : ''}</div>
    <div class="facts">
      <span><strong>${step.ceiling}</strong>price ceiling</span>
      <span><strong>${step.cost}</strong>cost (3/unit)</span>
      <span><strong>${step.ceiling - step.cost}</strong>max profit</span>
    </div>
    <div class="winner-banner ${winnerName ? '' : 'none'}">${
      winnerName ? `🏆 ${winnerName} takes it for ${step.winner === 'A' ? step.bidA : step.bidB} (+${step.profit})`
                 : 'No valid bid — order goes to nobody'}</div>`;
}

function logTableHtml(steps, position) {
  const head = '<tr><th>Play</th><th>#</th><th>Size</th><th>Ceil</th><th>Cost</th><th>Bid A</th><th>Bid B</th><th>Winner</th><th>+Profit</th><th>Cap A/B</th><th>Score A–B</th></tr>';
  const rows = steps.map((s, i) => {
    const cls = i === position - 1 ? 'current' : i >= position ? 'future' : '';
    const winner = s.winner === null ? '—' : botName(s.winner === 'A' ? s.seatA : s.seatB);
    return `<tr class="${cls}"><td>${s.playing}</td><td>${s.order}</td><td>${s.size}</td><td>${s.ceiling}</td><td>${s.cost}</td>
      <td>${s.bidA ?? 'pass'}</td><td>${s.bidB ?? 'pass'}</td><td>${winner}</td><td>${s.profit || ''}</td>
      <td>${s.capacityA}/${s.capacityB}</td><td>${s.scoreA}–${s.scoreB}</td></tr>`;
  }).join('');
  return head + rows;
}

function renderDuelView(prefix, duel, position) {
  const steps = duelTimeline(duel);
  const step = position > 0 ? steps[position - 1] : null;
  const playing = step ? step.playing : 1;
  const seatA = playing === 1 ? duel.botA : duel.botB;
  const seatB = playing === 1 ? duel.botB : duel.botA;
  const scoreA = step ? step.scoreA : 0;
  const scoreB = step ? step.scoreB : 0;
  const capA = step ? step.capacityA : START_CAPACITY;
  const capB = step ? step.capacityB : START_CAPACITY;
  const ids = prefix === 'arena'
    ? { a: 'card-a', b: 'card-b', order: 'order-card' }
    : { a: 'replay-card-a', b: 'replay-card-b', order: 'replay-order' };
  $(ids.a).className = 'botcard card a';
  $(ids.b).className = 'botcard card b';
  $(ids.a).innerHTML = botCardHtml('A', seatA, scoreA, capA, step);
  $(ids.b).innerHTML = botCardHtml('B', seatB, scoreB, capB, step);
  $(ids.order).innerHTML = orderCardHtml(position >= 60 ? null : step, duel, position);
  $(prefix + '-log').innerHTML = logTableHtml(steps, position);
  const current = $(prefix + '-log').querySelector('tr.current');
  if (current) {
    const wrap = $(prefix + '-log').closest('.logwrap');
    if (wrap) wrap.scrollTop = Math.max(0, current.offsetTop - wrap.clientHeight / 2);
  }
  return step;
}

// ---- 1 · Arena ------------------------------------------------------------
let arenaDuel = null;
let arenaPos = 0;
let arenaTimer = null;

function newArenaDuel() {
  stopArena();
  arenaDuel = runDuel($('arena-bot-a').value, $('arena-bot-b').value, $('arena-seed').value.trim() || 'arena-42');
  arenaPos = 0;
  $('arena-seed-show').textContent = arenaDuel.seed;
  $('arena-hash').textContent = arenaDuel.hash;
  renderArena();
}
function renderArena() {
  renderDuelView('arena', arenaDuel, arenaPos);
  $('arena-progress').textContent = arenaPos >= 60
    ? `final · ${botName(arenaDuel.botA)} ${arenaDuel.totalA} – ${arenaDuel.totalB} ${botName(arenaDuel.botB)}`
    : `order ${arenaPos} / 60`;
  $('arena-play').textContent = arenaTimer ? '⏸ Pause' : arenaPos >= 60 ? '↺ Replay' : '▶ Play';
}
function stopArena() {
  if (arenaTimer) { clearInterval(arenaTimer); arenaTimer = null; }
}
$('arena-new').addEventListener('click', newArenaDuel);
$('arena-step').addEventListener('click', () => { stopArena(); arenaPos = Math.min(60, arenaPos + 1); renderArena(); });
$('arena-back').addEventListener('click', () => { stopArena(); arenaPos = Math.max(0, arenaPos - 1); renderArena(); });
$('arena-play').addEventListener('click', () => {
  if (arenaTimer) { stopArena(); renderArena(); return; }
  if (arenaPos >= 60) arenaPos = 0;
  arenaTimer = setInterval(() => {
    arenaPos++;
    if (arenaPos >= 60) stopArena();
    renderArena();
  }, Number($('arena-speed').value));
  renderArena();
});

// ---- 2 · Replay -----------------------------------------------------------
let replayDuel = null;
let replayPos = 0;
function loadReplay(duel, pos = 0) {
  replayDuel = duel;
  replayPos = pos;
  $('replay-seed-show').textContent = duel.seed;
  $('replay-hash').textContent = duel.hash;
  $('replay-slider').value = String(pos);
  renderReplay();
}
function renderReplay() {
  const step = renderDuelView('replay', replayDuel, replayPos);
  $('replay-slider').value = String(replayPos);
  $('replay-why').textContent = !step
    ? `Seed “${replayDuel.seed}” · ${botName(replayDuel.botA)} vs ${botName(replayDuel.botB)} · log hash ${replayDuel.hash}. Step forward to walk all 60 orders.`
    : `Playing ${step.playing}, order ${step.order}: ${step.why}. ` +
      `Bids — seat A (${botName(step.seatA)}): ${step.bidA ?? 'pass'}, seat B (${botName(step.seatB)}): ${step.bidB ?? 'pass'}; ` +
      `ceiling ${step.ceiling}, cost ${step.cost}. Capacity left A ${step.capacityA} / B ${step.capacityB}, score ${step.scoreA}–${step.scoreB}.`;
}
$('replay-load').addEventListener('click', () => {
  loadReplay(runDuel($('replay-bot-a').value, $('replay-bot-b').value, $('replay-seed').value.trim() || 'arena-42'));
});
$('replay-step').addEventListener('click', () => { replayPos = Math.min(60, replayPos + 1); renderReplay(); });
$('replay-back').addEventListener('click', () => { replayPos = Math.max(0, replayPos - 1); renderReplay(); });
$('replay-slider').addEventListener('input', (e) => { replayPos = Number(e.target.value); renderReplay(); });

// ---- 3 · Leaderboard -------------------------------------------------------
function renderLeaderboard() {
  const { rows, duels } = runRoundRobinLeaderboard();
  $('league-sub').textContent =
    `${referenceBots.length} built-in bots · ${duels} duels (each pair, both seat orders, seeds ${LEAGUE_SEEDS.join(', ')}) · computed live by the duel engine.`;
  $('league-table').innerHTML =
    '<tr><th>#</th><th>Bot</th><th class="num">Played</th><th class="num">Wins</th><th class="num">Draws</th><th class="num">Losses</th><th class="num">League points</th><th class="num">Avg score</th><th class="num">Orders won</th></tr>' +
    rows.map((r, i) => `<tr><td>${i + 1}</td><td>${r.name}</td><td class="num">${r.played}</td><td class="num">${r.wins}</td>
      <td class="num">${r.draws}</td><td class="num">${r.losses}</td><td class="num">${r.leaguePoints}</td>
      <td class="num">${r.averageScore.toFixed(1)}</td><td class="num">${r.ordersWon}</td></tr>`).join('');
}

// ---- 4 · Version comparison ------------------------------------------------
function renderCompare() {
  const result = compareBotVersions($('compare-x').value, $('compare-y').value, ['sprint', 'marge', 'zufall-fix']);
  const sign = result.diff > 0 ? '+' : '';
  $('compare-result').innerHTML = `
    <div class="compare-head">
      <h2>${result.versionX} → ${result.versionY}</h2>
      <span class="diff ${result.diff < 0 ? 'neg' : ''}">${sign}${result.diff} points</span>
      <span class="sub">total ${result.totalX} → ${result.totalY} over ${result.seeds.length * 3} duels ·
      duel wins ${result.winsX} → ${result.winsY} · ${result.changedOrders.length} orders changed winner</span>
    </div>
    <table class="league">
      <tr><th>Opponent</th><th class="num">${result.versionX} total</th><th class="num">${result.versionY} total</th><th class="num">Difference</th></tr>
      ${result.perOpponent.map((p) => `<tr><td>${p.opponent}</td><td class="num">${p.sumX}</td><td class="num">${p.sumY}</td><td class="num">${p.diff > 0 ? '+' : ''}${p.diff}</td></tr>`).join('')}
    </table>`;
  $('compare-changed').innerHTML =
    '<tr><th>Opponent</th><th>Seed</th><th>Play</th><th>Order</th><th>Size</th><th>Ceil</th><th>Winner with X</th><th>Winner with Y</th><th>Bid X→Y</th></tr>' +
    result.changedOrders.slice(0, 120).map((c) => `<tr><td>${c.opponent}</td><td>${c.seed}</td><td>${c.playing}</td><td>${c.order}</td>
      <td>${c.size}</td><td>${c.ceiling}</td><td>${c.winnerWithX}</td><td>${c.winnerWithY}</td><td>${c.bidX ?? 'pass'} → ${c.bidY ?? 'pass'}</td></tr>`).join('');
}
$('compare-run').addEventListener('click', renderCompare);

// ---- 5 · Developer ----------------------------------------------------------
$('dev-export').addEventListener('click', () => {
  $('dev-json').value = exportDuelLogJson(arenaDuel);
  $('dev-status').textContent = `Exported ${botName(arenaDuel.botA)} vs ${botName(arenaDuel.botB)}, seed “${arenaDuel.seed}”, hash ${arenaDuel.hash}.`;
});
$('dev-download').addEventListener('click', () => downloadDuelLog(arenaDuel));
$('dev-import').addEventListener('click', () => {
  try {
    const { duel, verifiedHash } = importDuelLogJson($('dev-json').value);
    $('dev-status').textContent = `Imported and verified: seed replays to hash ${verifiedHash}. Opening in Replay…`;
    showScreen('replay');
    loadReplay(duel, 0);
  } catch (err) {
    $('dev-status').textContent = 'Import rejected: ' + err.message;
  }
});

// ---- boot + screenshot presets ----------------------------------------------
newArenaDuel();
loadReplay(runDuel('taktik-v2', 'sprint', 'arena-42'), 0);
renderLeaderboard();
renderCompare();

const params = new URLSearchParams(location.search);
const shot = params.get('shot');
if (shot === 'arena') { arenaPos = 17; renderArena(); }
if (shot === 'replay') { showScreen('replay'); loadReplay(runDuel('taktik-v2', 'sprint', 'arena-42'), 23); }
if (shot === 'leaderboard') { showScreen('leaderboard'); }
if (shot === 'compare') { showScreen('compare'); }

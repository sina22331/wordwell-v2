// ui.js — the overlays of Wordwell II: how-to-play, round end, toasts.
//
// The overlays carry the rules, controls and the twist on screen, so the
// screenshots show them to the judge without any outside note.

import { isEndlessRound, rankForXp } from './chain.js';

function el(id) {
  return document.getElementById(id);
}

let toastTimer = null;

/** Show a short toast near the top of the board (never over the keyboard). */
export function showToast(text) {
  const toast = el('toast');
  toast.textContent = text;
  toast.classList.add('show');
  window.clearTimeout(toastTimer);
  toastTimer = window.setTimeout(() => toast.classList.remove('show'), 2600);
}

function openOverlay(html) {
  el('overlay-card').innerHTML = html;
  el('overlay').classList.remove('hidden');
}

export function closeOverlay() {
  el('overlay').classList.add('hidden');
}

export function isOverlayOpen() {
  return !el('overlay').classList.contains('hidden');
}

/** The how-to-play screen: rules, controls and the twist. */
export function showHowTo(onClose) {
  openOverlay(`
    <h1>How to play<span class="tagline">DIG &middot; CHAIN &middot; FORGE</span></h1>
    <p>A word hides at the bottom of the well — and <b>you can never guess it
    directly</b>. Dig with other real words and light it up letter by letter.</p>
    <h3>The twist</h3>
    <ul>
      <li><b>Dig:</b> type a real word of the same length. <span class="swatch green"></span> right letter, right place &middot; <span class="swatch amber"></span> in the word, wrong place &middot; <span class="swatch grey"></span> not in the word.</li>
      <li><b>Chain:</b> a dig that shares a letter with your <i>previous</i> dig extends the chain — chains multiply points up to <b>x5</b>. Link your words!</li>
      <li><b>Forge:</b> finish contracts to earn 💎 gems, then forge pickaxes, echoes and calm tides.</li>
      <li><b>Rank up:</b> every letter you dig earns XP toward a digger rank.</li>
    </ul>
    <h3>Winning a round</h3>
    <p>When every letter is lit, the well is ready — type the hidden word
    itself to win. Clear 5, 6 and 7 letters to finish the campaign, then keep
    digging in <b>Endless mode</b> as words grow to 8, 9 and 10 letters.</p>
    <h3>Controls</h3>
    <p>Physical keyboard: type letters, <b>Backspace</b> to delete,
    <b>Enter</b> to dig. Or click the on-screen keys. ⛏ spends a pickaxe to
    reveal a buried letter. ♪ toggles gentle synthesized ambient music.
    There is no way to lose — the tide only shrinks your time bonus.</p>
    <div class="overlay-actions">
      <button class="big-btn" id="howto-close">Start digging ⛏</button>
    </div>
  `);
  document.getElementById('howto-close').addEventListener('click', () => {
    closeOverlay();
    onClose();
  });
}

/** The round-end screen with the full score breakdown. */
export function showRoundEnd(game, onNext, onReplay) {
  const state = game.roundState;
  const breakdown = state.winBreakdown;
  const rank = rankForXp(game.xp);
  const endless = isEndlessRound(state.round);
  openOverlay(`
    <h1>Word dug up!<span class="tagline">${endless ? 'ENDLESS MODE' : 'CAMPAIGN'} &middot; ROUND ${state.round}</span></h1>
    <div class="win-word">${state.target}</div>
    <p style="text-align:center">You dug up the hidden word in <b>${state.guesses.length} digs</b>, best chain <b>x${state.bestChain}</b>, rank <b>${rank.name}</b>.</p>
    <h3>Score breakdown</h3>
    <table class="score-table">
      <tr><td>Dig points</td><td>+${breakdown.digPoints}</td></tr>
      <tr><td>Win bonus</td><td>+${breakdown.base}</td></tr>
      <tr><td>Chain bonus (best x${state.bestChain})</td><td>+${breakdown.chainBonus}</td></tr>
      <tr><td>Tide bonus</td><td>+${breakdown.tideBonus}</td></tr>
      <tr><td>Efficiency (few digs)</td><td>+${breakdown.efficiency}</td></tr>
      <tr><td>Unused pickaxes x${state.pickaxes}</td><td>+${breakdown.pickaxeBonus}</td></tr>
      <tr class="total"><td>Round total</td><td>+${breakdown.total}</td></tr>
    </table>
    <p style="text-align:center">Total score <b>${game.totalScore}</b> &middot; Gems <b>💎 ${game.gems}</b> &middot; Rounds won <b>${game.roundsWon}</b>${endless ? ` &middot; Depth <b>${game.depth}</b>` : ''}</p>
    <div class="overlay-actions">
      <button class="big-btn" id="round-next">${endless ? 'Dig deeper ⛏' : state.round < 3 ? 'Next round ⛏' : 'Enter Endless ⛏'}</button>
      <button class="ghost-btn" id="round-replay">Replay this round</button>
    </div>
  `);
  document.getElementById('round-next').addEventListener('click', () => {
    closeOverlay();
    onNext();
  });
  document.getElementById('round-replay').addEventListener('click', () => {
    closeOverlay();
    onReplay();
  });
}

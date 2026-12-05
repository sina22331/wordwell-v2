// main.js — bootstrap for Wordwell II.
//
// Seeds the game (?seed= replays a round), builds the board, wires the
// keyboard, the music and how-to buttons, the tide clock and the win flow.
// ?shot=cover|play|howto|end renders a scripted state for the screenshots.

import {
  createGame,
  startRound,
} from './chain.js';
import { seededRandom } from './random.js';
import { buildKeyboard, renderGame, renderTide } from './render.js';
import { createView, handleAction, listenClicks, listenKeyboard } from './input.js';
import { isMusicOn, toggleMusic } from './audio.js';
import { closeOverlay, showHowTo, showRoundEnd, showToast } from './ui.js';
import { applyShot } from './shots.js';

const params = new URLSearchParams(window.location.search);
const seedParam = params.get('seed');
const shot = params.get('shot');

const randomFn = seedParam
  ? seededRandom(Number(seedParam))
  : seededRandom((Date.now() ^ Math.floor(Math.random() * 1e9)) >>> 0);

const game = createGame(randomFn);
const view = createView();

function rerender() {
  renderGame(game, view);
}

/** Start (or restart) a round and render it. */
function beginRound(round) {
  view.current = '';
  view.message = 'Type a real word of the same length, then press DIG.';
  startRound(game, round);
  rerender();
}

const hooks = {
  afterAction: () => rerender(),
  onWin: () => {
    rerender();
    showRoundEnd(
      game,
      () => beginRound(game.round + 1),
      () => beginRound(game.round),
    );
  },
  onHowTo: () => {
    showHowTo(() => rerender());
    rerender();
  },
  onContracts: (contracts) => {
    for (const contract of contracts) {
      showToast(`✅ Contract done: ${contract.label} — +1 💎`);
    }
  },
  onRankUp: (rank) => {
    showToast(`🎖 Rank up! You are now ${rank.name} — +2 💎`);
  },
};

buildKeyboard();
beginRound(1);
listenKeyboard(view, game, hooks);
listenClicks(view, game, hooks);

document.getElementById('music-btn').addEventListener('click', (event) => {
  const on = toggleMusic();
  event.currentTarget.classList.toggle('on', on);
  event.currentTarget.innerHTML = on ? '&#9834; Music on' : '&#9834; Music';
  event.currentTarget.blur();
});
document.getElementById('howto-btn').addEventListener('click', (event) => {
  showHowTo(() => rerender());
  rerender();
  event.currentTarget.blur();
});
document.getElementById('dig-btn').addEventListener('click', (event) => {
  handleAction({ type: 'dig' }, view, game, hooks);
  event.currentTarget.blur();
});
document.getElementById('pickaxe-btn').addEventListener('click', (event) => {
  handleAction({ type: 'pickaxe' }, view, game, hooks);
  event.currentTarget.blur();
});

// The tide gauge ticks once a second while a round is live.
window.setInterval(() => {
  if (!game.roundState?.won) renderTide(game);
}, 1000);

if (shot) {
  // Screenshot states play through the real rules, then render once.
  const shotHooks = {
    ...hooks,
    onWin: hooks.onWin,
    onHowTo: hooks.onHowTo,
  };
  applyShot(shot, game, view, shotHooks, beginRound);
  rerender();
} else {
  // A fresh player sees the rules first.
  showHowTo(() => rerender());
  rerender();
}

// Keep the Escape key closing overlays, for keyboard-only players.
document.addEventListener('keydown', (event) => {
  if (event.key === 'Escape') closeOverlay();
});

// render.js — draws Wordwell II into the DOM.
//
// One full re-render per change: the board is small, so rebuilding the DOM
// from the game state keeps every panel consistent and the code short. The
// keyboard is built once; its key colours come from the best mark each
// letter has earned across all digs.

import {
  FORGE_COSTS,
  MAX_CHAIN,
  RANKS,
  isEndlessRound,
  missingLetters,
  rankForXp,
  tideBonusLeft,
  tideLevel,
} from './chain.js';

const KEY_ROWS = ['QWERTYUIOP', 'ASDFGHJKL', 'ZXCVBNM'];
const HEAT_CLASS = { COLD: 'cold', COOL: 'cool', WARM: 'warm', HOT: 'hot', BLAZING: 'blazing' };

function el(id) {
  return document.getElementById(id);
}

function escapeHtml(text) {
  return text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}

/** Build the on-screen keyboard once. */
export function buildKeyboard() {
  const keyboard = el('keyboard');
  keyboard.innerHTML = '';
  for (const row of KEY_ROWS) {
    const rowEl = document.createElement('div');
    rowEl.className = 'kb-row';
    if (row === 'ZXCVBNM') {
      const enter = document.createElement('button');
      enter.className = 'key wide';
      enter.dataset.action = 'dig';
      enter.textContent = 'DIG ⏎';
      rowEl.appendChild(enter);
    }
    for (const letter of row) {
      const key = document.createElement('button');
      key.className = 'key';
      key.dataset.key = letter;
      key.dataset.action = 'letter';
      key.textContent = letter;
      rowEl.appendChild(key);
    }
    if (row === 'ZXCVBNM') {
      const back = document.createElement('button');
      back.className = 'key wide';
      back.dataset.action = 'backspace';
      back.textContent = '⌫';
      rowEl.appendChild(back);
    }
    keyboard.appendChild(rowEl);
  }
}

/** The best mark each letter has earned: hit beats warm beats miss. */
function keyStates(game) {
  const state = game.roundState;
  const best = {};
  const rank = { miss: 0, warm: 1, hit: 2 };
  if (!state) return best;
  for (const guess of state.guesses) {
    for (let i = 0; i < guess.word.length; i++) {
      const letter = guess.word[i];
      const mark = guess.marks[i];
      if (!best[letter] || rank[mark] > rank[best[letter]]) best[letter] = mark;
    }
  }
  return best;
}

/** Paint the keyboard keys with their earned colours. */
function renderKeyboard(game) {
  const states = keyStates(game);
  for (const key of document.querySelectorAll('#keyboard .key[data-key]')) {
    key.classList.remove('hit', 'warm', 'miss');
    const mark = states[key.dataset.key];
    if (mark) key.classList.add(mark);
  }
}

/** The well: slots, collected letters, chain meter and tide gauge. */
function renderWell(game) {
  const state = game.roundState;
  if (!state) return;
  const lit = state.collected.length;
  const total = new Set(state.target).size;
  el('well-sub').textContent = `${lit} / ${total} lit`;
  // Slot width fits the panel: big slots for short words, narrower ones
  // as words grow (5 letters -> 40px, 10 letters -> 20px).
  const slot = Math.min(40, Math.floor((244 - (state.length - 1) * 6) / state.length));
  el('well-slots').style.setProperty('--slot', `${slot}px`);
  el('well-slots').innerHTML = [...state.target]
    .map((letter, i) =>
      state.revealed[i]
        ? `<div class="well-slot lit">${letter}</div>`
        : `<div class="well-slot" title="still buried"></div>`,
    )
    .join('');
  el('well-caption').innerHTML = state.spellReady
    ? '<b>The well is ready!</b> Type the hidden word itself to win.'
    : state.won
      ? '<b>Word dug up!</b>'
      : `A <b>${state.length}-letter word</b> hides at the bottom.<br>Dig with real words to light its letters.`;
  el('collected-row').innerHTML =
    state.collected.length === 0
      ? '<span class="collected-empty">No letters lit yet — dig a word!</span>'
      : state.collected.map((letter) => `<span class="collected-letter">${letter}</span>`).join('');

  el('chain-value').textContent = `x${Math.max(1, state.chain)}`;
  el('chain-links').innerHTML = Array.from({ length: MAX_CHAIN }, (_, i) =>
    `<div class="chain-link${i < state.chain ? ' on' : ''}"></div>`,
  ).join('');
  renderTide(game);
}

/** The tide gauge alone (refreshed every second while playing). */
export function renderTide(game) {
  const state = game.roundState;
  if (!state) return;
  const bonus = tideBonusLeft(state, Date.now());
  const level = tideLevel(state, Date.now());
  el('tide-value').textContent = state.tideFrozen
    ? `+${bonus} frozen`
    : `+${bonus}`;
  el('tide-fill').style.width = `${Math.round((1 - level) * 100)}%`;
}

/** Guess history rows plus the current input row. */
function renderGuesses(game, current) {
  const state = game.roundState;
  if (!state) return;
  const rows = [];
  for (const guess of state.guesses) {
    const tiles = [...guess.word]
      .map((letter, i) => `<div class="guess-tile ${guess.marks[i]}">${letter}</div>`)
      .join('');
    const chainTag =
      guess.chain > 1
        ? `<span class="chain-tag">⛓ x${guess.chain}</span>`
        : guess.chainBroken
          ? '<span>chain broken</span>'
          : '';
    rows.push(
      `<div class="guess-row">${tiles}<div class="guess-meta"><b>+${guess.points}</b><br>${chainTag}</div></div>`,
    );
  }
  if (!state.won) {
    const tiles = Array.from({ length: state.length }, (_, i) => {
      const letter = current[i] ?? '';
      return `<div class="guess-tile current">${letter}</div>`;
    }).join('');
    const hint = state.spellReady
      ? '<div class="guess-meta"><b>SPELL IT!</b><br>type the word</div>'
      : '<div class="guess-meta">type a word<br>then DIG</div>';
    rows.push(`<div class="guess-row">${tiles}${hint}</div>`);
  }
  el('guess-list').innerHTML = rows.join('');
  const heat = state.lastHeat;
  el('heat-line').innerHTML = heat
    ? `<span class="${HEAT_CLASS[heat.label]}">${heat.label} ${'●'.repeat(heat.level)}${'○'.repeat(5 - heat.level)}</span>`
    : '';
}

/** Header: round pill, score, gems, rank. */
function renderHeader(game) {
  const state = game.roundState;
  if (!state) return;
  const mode = isEndlessRound(state.round)
    ? `Endless · Depth ${game.depth}`
    : state.round <= 3
      ? `Campaign ${state.round}/3`
      : '';
  el('round-pill').innerHTML =
    `Round ${state.round} &middot; <b>${state.length} letters</b>` +
    (mode ? ` &middot; ${mode}` : '');
  // After a win the round score is already inside totalScore; before the
  // win it is still separate, so add it only while the round is live.
  const shownScore = state.won
    ? game.totalScore
    : game.totalScore + state.roundScore;
  el('hud-score').textContent = String(shownScore);
  el('hud-gems').innerHTML = `&#128142; ${game.gems}`;
  el('hud-rank').textContent = rankForXp(game.xp).name;
}

/** Contracts, forge shop and rank progress. */
function renderSide(game) {
  const state = game.roundState;
  if (!state) return;
  el('contracts').innerHTML = state.contracts
    .map(
      (contract) =>
        `<div class="contract${contract.done ? ' done' : ''}">` +
        `<span class="gem">${contract.done ? '✅' : '💎'}</span>` +
        `<span class="contract-label">${escapeHtml(contract.label)}</span>` +
        `<span class="reward">${contract.done ? 'done' : '+1 💎'}</span></div>`,
    )
    .join('');
  const forge = [
    {
      key: 'pickaxe',
      icon: '⛏',
      title: 'Pickaxe',
      hint: 'Reveal one buried letter',
      cost: FORGE_COSTS.pickaxe,
      disabled: game.gems < FORGE_COSTS.pickaxe || state.pickaxes >= 4,
    },
    {
      key: 'echo',
      icon: '🔊',
      title: 'Echo',
      hint: 'Reveal a random buried letter',
      cost: FORGE_COSTS.echo,
      disabled: game.gems < FORGE_COSTS.echo,
    },
    {
      key: 'calm',
      icon: '🌊',
      title: 'Calm Tide',
      hint: 'Freeze the tide bonus now',
      cost: FORGE_COSTS.calm,
      disabled: game.gems < FORGE_COSTS.calm || state.tideFrozen,
    },
  ];
  el('forge').innerHTML = forge
    .map(
      (item) =>
        `<div class="forge-item"><span class="forge-icon">${item.icon}</span>` +
        `<span class="forge-text">${item.title}<small>${item.hint}</small></span>` +
        `<button data-action="forge" data-forge="${item.key}" ${item.disabled ? 'disabled' : ''}>💎 ${item.cost}</button></div>`,
    )
    .join('');

  const rank = rankForXp(game.xp);
  const next = RANKS[rank.index + 1];
  el('rank-name').textContent = rank.name;
  el('rank-sub').textContent = `${game.xp} XP`;
  const progress = next
    ? (game.xp - rank.xp) / (next.xp - rank.xp)
    : 1;
  el('rank-fill').style.width = `${Math.round(progress * 100)}%`;
  el('rank-note').textContent = next
    ? `${next.xp - game.xp} more letters dug to reach ${next.name} (+2 💎).`
    : 'Top rank reached — Master of the Well!';
}

/** The dig button and pickaxe button states. */
function renderButtons(game, current) {
  const state = game.roundState;
  if (!state) return;
  const dig = el('dig-btn');
  dig.textContent = state.spellReady ? 'SPELL IT! ✨' : 'DIG ⏎';
  dig.classList.toggle('spell', state.spellReady);
  const pickaxe = el('pickaxe-btn');
  pickaxe.innerHTML = `&#9978; Pickaxe (${state.pickaxes})`;
  pickaxe.disabled = state.pickaxes <= 0 || state.won;
}

/** Re-render the whole board from the game state. */
export function renderGame(game, view) {
  renderHeader(game);
  renderWell(game);
  renderGuesses(game, view.current);
  renderSide(game);
  renderButtons(game, view.current);
  renderKeyboard(game);
  const message = el('message-line');
  message.innerHTML = view.message;
  const missing = game.roundState ? missingLetters(game.roundState).length : 0;
  el('status').textContent =
    `Round ${game.round}. ${missing} letters still buried. ` +
    `Score ${game.totalScore}. ${game.gems} gems.`;
}

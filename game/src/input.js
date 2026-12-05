// input.js — physical keyboard and on-screen keys for Wordwell II.
//
// The view keeps the current typed word; this module turns key presses and
// clicks into game actions and returns plain results the caller renders.
// It never touches the DOM except to listen.

import {
  forgeCalm,
  forgeEcho,
  forgePickaxe,
  submitGuess,
  usePickaxe,
} from './chain.js';
import { playChain, playDig, playError, playKey, playWin } from './audio.js';

/** The mutable view state input and rendering share. */
export function createView() {
  return { current: '', message: 'Type a real word of the same length, then press DIG.' };
}

function setMessage(view, html) {
  view.message = html;
}

/** Submit the current word as a dig. */
function dig(view, game, hooks) {
  const state = game.roundState;
  if (!state || state.won) return;
  if (view.current.length !== state.length) {
    setMessage(view, `<span class="error">That word is ${view.current.length} letters — dig a ${state.length}-letter word.</span>`);
    playError();
    return;
  }
  const result = submitGuess(game, view.current);
  if (!result.ok) {
    if (result.reason === 'unknown') {
      setMessage(view, `<span class="error">"${view.current}" is not in the wordbook — try another real word.</span>`);
    } else if (result.reason === 'repeat') {
      setMessage(view, `<span class="error">You already dug "${view.current}".</span>`);
    } else if (result.reason === 'not-ready') {
      setMessage(
        view,
        `<span class="error">Not yet — ${result.missing} letter${result.missing === 1 ? '' : 's'} still buried. Keep digging!</span>`,
      );
    } else {
      setMessage(view, `<span class="error">That dig did not work.</span>`);
    }
    playError();
    return;
  }
  const wasWin = result.won;
  view.current = '';
  if (result.finishedContracts?.length) hooks.onContracts?.(result.finishedContracts);
  if (result.rankUp) hooks.onRankUp?.(result.rankUp);
  if (wasWin) {
    playWin();
    setMessage(view, `<span class="good"><b>${result.entry.word}</b> — the word is dug up! 🎉</span>`);
    hooks.onWin(result);
    return;
  }
  playDig(result.newLetters.length);
  if (result.entry.chain > 1) playChain(result.entry.chain);
  const lit = result.newLetters.length > 0
    ? `Lit <b>${result.newLetters.join(' ')}</b> · `
    : '';
  const chain = result.entry.chain > 1
    ? ` ⛓ chain x${result.entry.chain}!`
    : result.entry.chainBroken
      ? ' Chain broken.'
      : '';
  setMessage(
    view,
    `${lit}<b>+${result.points}</b> points.${chain}`,
  );
}

/** Spend a pickaxe through the real rules. */
function pickaxe(view, game, hooks) {
  const result = usePickaxe(game);
  if (!result.ok) {
    setMessage(view, `<span class="error">No pickaxes left — forge one with gems.</span>`);
    playError();
    return;
  }
  playDig(1);
  if (result.finishedContracts?.length) hooks.onContracts?.(result.finishedContracts);
  if (result.rankUp) hooks.onRankUp?.(result.rankUp);
  setMessage(
    view,
    `⛏ Pickaxe revealed <b>${result.letter}</b> at position ${result.index + 1}.`,
  );
}

/** Buy a forge item through the real rules. */
function forge(view, game, kind, hooks) {
  const result =
    kind === 'pickaxe' ? forgePickaxe(game) : kind === 'echo' ? forgeEcho(game) : forgeCalm(game);
  if (!result.ok) {
    setMessage(
      view,
      result.reason === 'gems'
        ? '<span class="error">Not enough gems — finish a contract first.</span>'
        : '<span class="error">That forge is not available right now.</span>',
    );
    playError();
    return;
  }
  if (kind === 'pickaxe') {
    setMessage(view, '⛏ Forged a pickaxe! Use it from the DIG row.');
  } else if (kind === 'echo') {
    playDig(1);
    if (result.finishedContracts?.length) hooks.onContracts?.(result.finishedContracts);
    if (result.rankUp) hooks.onRankUp?.(result.rankUp);
    setMessage(view, `🔊 Echo revealed <b>${result.letter}</b> at position ${result.index + 1}.`);
  } else {
    setMessage(view, `🌊 Tide calmed — bonus frozen at <b>+${result.frozenBonus}</b>.`);
  }
}

/** Handle one action: a letter, backspace, dig, pickaxe or forge buy. */
export function handleAction(action, view, game, hooks) {
  const state = game.roundState;
  if (!state) return;
  if (action.type === 'letter') {
    if (state.won) return;
    if (view.current.length < state.length) {
      view.current += action.letter;
      playKey();
    }
  } else if (action.type === 'backspace') {
    view.current = view.current.slice(0, -1);
    playKey();
  } else if (action.type === 'dig') {
    dig(view, game, hooks);
  } else if (action.type === 'pickaxe') {
    pickaxe(view, game, hooks);
  } else if (action.type === 'forge') {
    forge(view, game, action.kind, hooks);
  }
  hooks.afterAction();
}

/** Listen to the physical keyboard. */
export function listenKeyboard(view, game, hooks) {
  document.addEventListener('keydown', (event) => {
    if (event.metaKey || event.ctrlKey || event.altKey) return;
    // A clicked button keeps focus: Enter would both dig (here) and
    // re-click the focused button (the browser's native activation), and
    // Space would click it on keyup. Drop focus first so one keypress
    // means exactly one action, and swallow Enter's native activation.
    const focused = document.activeElement;
    if (focused && focused.tagName === 'BUTTON') {
      focused.blur();
      if (event.key === 'Enter' || event.key === ' ') event.preventDefault();
    }
    if (/^[a-zA-Z]$/.test(event.key)) {
      handleAction({ type: 'letter', letter: event.key.toUpperCase() }, view, game, hooks);
    } else if (event.key === 'Backspace') {
      handleAction({ type: 'backspace' }, view, game, hooks);
    } else if (event.key === 'Enter') {
      handleAction({ type: 'dig' }, view, game, hooks);
    }
  });
}

/** Listen to clicks on the on-screen keyboard and buttons (delegation). */
export function listenClicks(view, game, hooks) {
  document.addEventListener('click', (event) => {
    const target = event.target.closest('[data-action]');
    if (!target) return;
    const action = target.dataset.action;
    if (action === 'letter') {
      handleAction({ type: 'letter', letter: target.dataset.key }, view, game, hooks);
    } else if (action === 'backspace') {
      handleAction({ type: 'backspace' }, view, game, hooks);
    } else if (action === 'dig') {
      handleAction({ type: 'dig' }, view, game, hooks);
    } else if (action === 'pickaxe') {
      handleAction({ type: 'pickaxe' }, view, game, hooks);
    } else if (action === 'forge') {
      handleAction({ type: 'forge', kind: target.dataset.forge }, view, game, hooks);
    }
    // Don't leave the clicked button focused: the next Enter would
    // re-trigger it on top of the dig. (Forge buttons are rebuilt on
    // every render, so blurring a detached node is harmless.)
    if (target.tagName === 'BUTTON') target.blur();
  });
}

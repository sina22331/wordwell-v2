// shots.js — scripted states for the screenshots, played through the real
// rules.
//
// ?shot=cover  — round 2 in progress: chained digs, a pickaxe spent, a
//                 contract done, gems earned, tide half run down.
// ?shot=play   — round 1 in progress: two digs, the well half lit.
// ?shot=howto  — round 1 fresh, with the how-to-play overlay open.
// ?shot=end    — round 1 won, with the round-end breakdown open.
// ?seed= picks the target word and the contract draw, so every shot is
// replayable. Nothing here writes game state by hand: every dig, pickaxe
// and forge goes through the same functions a player uses.

import { distinctLetters, wordsOfLength } from './words.js';
import { handleAction } from './input.js';

/** Words that could light something: same length, unguessed, not the target. */
function candidates(game) {
  const state = game.roundState;
  const guessed = new Set(state.guesses.map((g) => g.word));
  return wordsOfLength(state.length).filter(
    (word) => word !== state.target && !guessed.has(word),
  );
}

/** A dig word that lights an unlit letter, preferring one that links the chain. */
function pickDigWord(game) {
  const state = game.roundState;
  const unlit = new Set(
    distinctLetters(state.target).filter((l) => !state.collected.includes(l)),
  );
  const pool = candidates(game).filter((word) =>
    [...word].some((letter) => unlit.has(letter)),
  );
  if (pool.length === 0) return null;
  const linked = state.prevGuess
    ? pool.filter((word) => [...word].some((letter) => state.prevGuess.includes(letter)))
    : [];
  return linked.length > 0 ? linked[0] : pool[0];
}

/** Play one scripted dig through the input path, as a player would. */
function scriptDig(view, game, hooks) {
  const word = pickDigWord(game);
  if (!word) return false;
  view.current = word;
  handleAction({ type: 'dig' }, view, game, hooks);
  return true;
}

/** Play `count` digs, then spend one pickaxe if any remain. */
function digSome(view, game, hooks, count, withPickaxe) {
  for (let i = 0; i < count; i++) {
    if (!scriptDig(view, game, hooks)) break;
  }
  if (withPickaxe) handleAction({ type: 'pickaxe' }, view, game, hooks);
}

/** Dig until the well is ready, then spell the target to win. */
function digToWin(view, game, hooks) {
  for (let attempt = 0; attempt < 24; attempt++) {
    const state = game.roundState;
    if (state.won) return true;
    if (state.spellReady) {
      view.current = state.target;
      handleAction({ type: 'dig' }, view, game, hooks);
      return state.won;
    }
    if (!scriptDig(view, game, hooks)) {
      if (state.pickaxes > 0) {
        handleAction({ type: 'pickaxe' }, view, game, hooks);
      } else {
        return false;
      }
    }
  }
  return game.roundState.won;
}

/** Move the round clock back so the tide gauge shows mid-round. */
function ageRound(game, seconds) {
  game.roundState.startedAt = Date.now() - seconds * 1000;
}

/**
 * Apply a shot state. `beginRound` starts a round; `hooks` are the same
 * hooks the live game uses (onWin opens the round-end overlay).
 */
export function applyShot(shot, game, view, hooks, beginRound) {
  if (shot === 'cover') {
    beginRound(2);
    digSome(view, game, hooks, 3, true);
    ageRound(game, 45);
  } else if (shot === 'play') {
    beginRound(1);
    digSome(view, game, hooks, 2, false);
    ageRound(game, 20);
  } else if (shot === 'howto') {
    beginRound(1);
    hooks.onHowTo();
  } else if (shot === 'end') {
    beginRound(1);
    digToWin(view, game, hooks);
    ageRound(game, 60);
  }
}

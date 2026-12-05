// chain.js — the rules of Wordwell II: dig, chain, forge.
//
// The well hides one target word. The player never guesses it directly:
// they dig with other real words of the same length. Every letter a dig
// word shares with the target lights up in the well (green = right letter,
// right place; amber = in the word, wrong place; grey = not in the word).
// Once every distinct letter is lit, the well is ready and the player
// spells the target itself to win the round.
//
// What v2 adds over a plain dig:
// - CHAINS: a dig that shares a letter with the previous dig word extends
//   the chain, and the chain multiplies the dig's points (up to x5). A dig
//   that shares nothing with the previous word breaks it. Picking dig words
//   that link to each other matters as much as picking ones that hit the
//   target.
// - CONTRACTS: three small goals per round (light letters, reach a chain,
//   dig a double letter, ...). Each finished contract pays one gem at once.
// - GEMS + FORGE: gems buy tools mid-round — a pickaxe, an echo that
//   reveals a buried letter, or a calm tide that freezes the time bonus.
// - RANKS: every letter dug up earns XP toward a digger rank; each rank-up
//   pays gems. Campaign rounds are 5, 6, 7 letters; after that Endless
//   mode digs deeper (8, 9, 10 letters) with a depth counter.
// - No way to lose: the tide only shrinks the time bonus, never ends the
//   game. Relax and dig.

import { distinctLetters, isKnownWord, pickTargetWord } from './words.js';
import { shuffled } from './random.js';

export const CAMPAIGN_ROUNDS = 3;
export const PICKAXES_PER_ROUND = 2;
export const MAX_PICKAXES = 4;
export const BASE_WIN_BONUS = 500;
export const PICKAXE_BONUS = 150;
export const TIDE_FULL_SECONDS = 150;
export const MAX_CHAIN = 5;
export const CHAIN_BONUS_PER_LINK = 50;

export const FORGE_COSTS = { pickaxe: 2, echo: 3, calm: 1 };

/** Digger ranks: XP is one point per distinct target letter dug up. */
export const RANKS = [
  { name: 'Pebble Digger', xp: 0 },
  { name: 'Shovel Hand', xp: 12 },
  { name: 'Lantern Keeper', xp: 30 },
  { name: 'Gold Delver', xp: 60 },
  { name: 'Master of the Well', xp: 100 },
];

/** Word length for a round: 5, 6, 7 through the campaign, then 8, 9, 10. */
export function wordLengthForRound(round) {
  if (round === 1) return 5;
  if (round === 2) return 6;
  if (round === 3) return 7;
  return Math.min(10, 4 + round);
}

/** True once the round number has passed the campaign into endless mode. */
export function isEndlessRound(round) {
  return round > CAMPAIGN_ROUNDS;
}

/** The rank a total XP belongs to. */
export function rankForXp(xp) {
  let index = 0;
  for (let i = 0; i < RANKS.length; i++) {
    if (xp >= RANKS[i].xp) index = i;
  }
  return { index, ...RANKS[index] };
}

/** A fresh game: rounds, score, gems, XP and the random source. */
export function createGame(randomFn) {
  return {
    randomFn,
    round: 1,
    totalScore: 0,
    gems: 0,
    xp: 0,
    rankIndex: 0,
    roundsWon: 0,
    depth: 0,
    roundState: null,
    lastRankUp: null,
  };
}

// ---- contracts ------------------------------------------------------------

/** The contract pool: each entry knows how to test itself. */
const CONTRACT_POOL = [
  {
    id: 'light',
    label: (state) => `Light ${Math.min(4, state.length - 1)} well letters`,
    check: (state) => state.collected.length >= Math.min(4, state.length - 1),
  },
  {
    id: 'chain',
    label: () => 'Reach a chain of x3',
    check: (state) => state.bestChain >= 3,
  },
  {
    id: 'double',
    label: () => 'Dig a word with a double letter',
    check: (state) => state.guesses.some((g) => /(.)\1/.test(g.word)),
  },
  {
    id: 'vowels',
    label: () => 'Dig a word with 3+ vowels',
    check: (state) =>
      state.guesses.some((g) => (g.word.match(/[AEIOU]/g) || []).length >= 3),
  },
  {
    id: 'thrifty',
    label: () => 'Win with a pickaxe to spare',
    check: (state) => state.won && state.pickaxes > 0,
  },
  {
    id: 'swift',
    label: () => 'Win within 6 digs',
    check: (state) => state.won && state.guesses.length <= 6,
  },
];

/** Draw three contracts for a round: always the light goal plus two more. */
function drawContracts(game, state) {
  const pool = shuffled(CONTRACT_POOL, game.randomFn);
  const picked = [CONTRACT_POOL[0]];
  for (const contract of pool) {
    if (picked.length >= 3) break;
    if (contract.id !== 'light') picked.push(contract);
  }
  return picked.map((contract) => ({
    id: contract.id,
    label: contract.label(state),
    done: false,
    check: contract.check,
  }));
}

/** Pay out any contract that just became true. Returns the ones completed. */
function checkContracts(game) {
  const state = game.roundState;
  if (!state) return [];
  const finished = [];
  for (const contract of state.contracts) {
    if (!contract.done && contract.check(state)) {
      contract.done = true;
      game.gems += 1;
      finished.push(contract);
    }
  }
  return finished;
}

// ---- rounds ---------------------------------------------------------------

/** Begin a round: pick its hidden word, draw contracts, reset the dig state. */
export function startRound(game, round) {
  const length = wordLengthForRound(round);
  const state = {
    round,
    length,
    target: pickTargetWord(length, game.randomFn),
    guesses: [],
    collected: [],
    revealed: Array(length).fill(false),
    pickaxes: PICKAXES_PER_ROUND,
    roundScore: 0,
    startedAt: Date.now(),
    won: false,
    spellReady: false,
    lastHeat: null,
    winBreakdown: null,
    chain: 0,
    bestChain: 0,
    prevGuess: null,
    contracts: [],
    tideFrozen: false,
    tideFrozenBonus: 0,
    forgeLog: [],
  };
  state.contracts = drawContracts(game, state);
  game.round = round;
  game.roundState = state;
  return state;
}

/** Every distinct target letter the player has dug up so far. */
export function missingLetters(state) {
  return distinctLetters(state.target).filter(
    (letter) => !state.collected.includes(letter),
  );
}

/** Recompute whether the well is ready to be spelled. */
export function refreshSpellReady(state) {
  state.spellReady = missingLetters(state).length === 0;
  return state.spellReady;
}

// ---- digging ---------------------------------------------------------------

/**
 * Score one dig word against the target, Wordle-style: exact-position hits
 * first, then shared letters limited by how many of each the target holds.
 */
export function scoreDigWord(guess, target) {
  const marks = Array(guess.length).fill('miss');
  const remaining = {};
  for (let i = 0; i < target.length; i++) {
    if (guess[i] === target[i]) {
      marks[i] = 'hit';
    } else {
      remaining[target[i]] = (remaining[target[i]] || 0) + 1;
    }
  }
  for (let i = 0; i < guess.length; i++) {
    if (marks[i] === 'hit') continue;
    const letter = guess[i];
    if (remaining[letter] > 0) {
      marks[i] = 'warm';
      remaining[letter] -= 1;
    }
  }
  const hits = marks.filter((mark) => mark === 'hit').length;
  const warms = marks.filter((mark) => mark === 'warm').length;
  const sharedDistinct = new Set(
    [...guess].filter((letter) => target.includes(letter)),
  ).size;
  return { marks, hits, warms, sharedDistinct };
}

/** Heat label for a dig, from how much of the target it touched. */
export function heatForDig(scored) {
  const warmth = scored.sharedDistinct + scored.hits;
  if (warmth >= 5) return { label: 'BLAZING', level: 5 };
  if (warmth >= 3) return { label: 'HOT', level: 4 };
  if (warmth === 2) return { label: 'WARM', level: 3 };
  if (warmth === 1) return { label: 'COOL', level: 2 };
  return { label: 'COLD', level: 1 };
}

/** Tide bonus left at this moment: full early, gone after 150 seconds. */
export function tideBonusLeft(state, nowMs) {
  if (state.tideFrozen) return state.tideFrozenBonus;
  const elapsed = Math.max(0, (nowMs - state.startedAt) / 1000);
  return Math.max(0, 300 - Math.floor(elapsed) * 2);
}

/** Tide level 0..1 for the water gauge: how much time has flowed by. */
export function tideLevel(state, nowMs) {
  if (state.tideFrozen) return 1 - state.tideFrozenBonus / 300;
  const elapsed = Math.max(0, (nowMs - state.startedAt) / 1000);
  return Math.min(1, elapsed / TIDE_FULL_SECONDS);
}

/** Award XP for newly dug letters; a rank-up pays 2 gems. */
function awardXp(game, letters) {
  const before = rankForXp(game.xp);
  game.xp += letters;
  const after = rankForXp(game.xp);
  if (after.index > before.index) {
    game.gems += 2;
    game.rankIndex = after.index;
    game.lastRankUp = after.name;
    return after;
  }
  return null;
}

/**
 * Dig with a word. Returns { ok, ... }:
 * - ok false with a reason when the word cannot be dug ('short', 'unknown',
 *   'repeat', 'not-ready', 'won').
 * - ok true with the scored guess, newly lit letters, chain and points.
 * Spelling the target itself wins the round, but only once the well is ready.
 */
export function submitGuess(game, word) {
  const state = game.roundState;
  if (!state || state.won) return { ok: false, reason: 'won' };
  const guess = word.toUpperCase();
  if (guess.length !== state.length) return { ok: false, reason: 'short' };
  if (guess === state.target && !state.spellReady) {
    return {
      ok: false,
      reason: 'not-ready',
      missing: missingLetters(state).length,
    };
  }
  if (!isKnownWord(guess)) return { ok: false, reason: 'unknown', word: guess };
  if (state.guesses.some((entry) => entry.word === guess)) {
    return { ok: false, reason: 'repeat', word: guess };
  }

  const scored = scoreDigWord(guess, state.target);
  const newLetters = [];
  for (const letter of distinctLetters(guess)) {
    if (state.target.includes(letter) && !state.collected.includes(letter)) {
      state.collected.push(letter);
      newLetters.push(letter);
    }
  }
  for (let i = 0; i < state.length; i++) {
    if (scored.marks[i] === 'hit') state.revealed[i] = true;
  }

  // Chain: a dig sharing a letter with the previous dig extends the chain.
  const linked =
    state.prevGuess !== null &&
    [...guess].some((letter) => state.prevGuess.includes(letter));
  state.chain = linked ? Math.min(MAX_CHAIN, state.chain + 1) : 1;
  state.bestChain = Math.max(state.bestChain, state.chain);
  state.prevGuess = guess;

  const basePoints =
    newLetters.length * 40 + scored.hits * 25 + scored.warms * 10;
  const points = basePoints * state.chain;
  state.roundScore += points;
  const entry = {
    word: guess,
    marks: scored.marks,
    hits: scored.hits,
    warms: scored.warms,
    sharedDistinct: scored.sharedDistinct,
    newLetters,
    points,
    chain: state.chain,
    chainBroken: !linked && state.guesses.length > 0,
  };
  state.guesses.push(entry);
  state.lastHeat = heatForDig(scored);
  refreshSpellReady(state);
  const rankUp = awardXp(game, newLetters.length);
  const finishedContracts = checkContracts(game);

  if (guess === state.target && state.spellReady) {
    const result = finishRound(game, entry);
    result.rankUp = rankUp;
    result.finishedContracts = finishedContracts;
    return result;
  }
  return {
    ok: true,
    entry,
    newLetters,
    points,
    won: false,
    rankUp,
    finishedContracts,
  };
}

/**
 * Spend one pickaxe: reveal the first still-buried slot of the target word.
 * The revealed letter joins the collected letters.
 */
export function usePickaxe(game) {
  const state = game.roundState;
  if (!state || state.won) return { ok: false, reason: 'won' };
  if (state.pickaxes <= 0) return { ok: false, reason: 'empty' };
  const index = state.revealed.findIndex((shown) => !shown);
  if (index === -1) return { ok: false, reason: 'done' };
  const letter = state.target[index];
  state.pickaxes -= 1;
  state.revealed[index] = true;
  let fresh = false;
  if (!state.collected.includes(letter)) {
    state.collected.push(letter);
    fresh = true;
  }
  state.roundScore += 15;
  refreshSpellReady(state);
  const rankUp = fresh ? awardXp(game, 1) : null;
  const finishedContracts = checkContracts(game);
  return {
    ok: true,
    index,
    letter,
    fresh,
    pickaxesLeft: state.pickaxes,
    rankUp,
    finishedContracts,
  };
}

// ---- forge (gem shop) -------------------------------------------------------

/** Buy a pickaxe with gems. */
export function forgePickaxe(game) {
  const state = game.roundState;
  if (!state || state.won) return { ok: false, reason: 'won' };
  if (game.gems < FORGE_COSTS.pickaxe) return { ok: false, reason: 'gems' };
  if (state.pickaxes >= MAX_PICKAXES) return { ok: false, reason: 'full' };
  game.gems -= FORGE_COSTS.pickaxe;
  state.pickaxes += 1;
  state.forgeLog.push('Forged a pickaxe');
  return { ok: true, pickaxes: state.pickaxes };
}

/** Echo: spend gems to reveal one buried letter and its place. */
export function forgeEcho(game) {
  const state = game.roundState;
  if (!state || state.won) return { ok: false, reason: 'won' };
  if (game.gems < FORGE_COSTS.echo) return { ok: false, reason: 'gems' };
  const hidden = state.revealed
    .map((shown, i) => (shown ? -1 : i))
    .filter((i) => i >= 0);
  if (hidden.length === 0) return { ok: false, reason: 'done' };
  game.gems -= FORGE_COSTS.echo;
  const index = hidden[Math.floor(game.randomFn() * hidden.length)];
  const letter = state.target[index];
  state.revealed[index] = true;
  let fresh = false;
  if (!state.collected.includes(letter)) {
    state.collected.push(letter);
    fresh = true;
  }
  state.forgeLog.push(`Echo revealed ${letter}`);
  refreshSpellReady(state);
  const rankUp = fresh ? awardXp(game, 1) : null;
  const finishedContracts = checkContracts(game);
  return {
    ok: true,
    index,
    letter,
    fresh,
    rankUp,
    finishedContracts,
  };
}

/** Calm tide: spend a gem to freeze the time bonus where it stands. */
export function forgeCalm(game) {
  const state = game.roundState;
  if (!state || state.won) return { ok: false, reason: 'won' };
  if (game.gems < FORGE_COSTS.calm) return { ok: false, reason: 'gems' };
  if (state.tideFrozen) return { ok: false, reason: 'frozen' };
  game.gems -= FORGE_COSTS.calm;
  // Freeze the bonus as it stands NOW: tideBonusLeft() returns the frozen
  // value once the flag is set, so read it before raising the flag.
  const bonus = tideBonusLeft(state, Date.now());
  state.tideFrozen = true;
  state.tideFrozenBonus = bonus;
  state.forgeLog.push('Tide calmed');
  return { ok: true, frozenBonus: state.tideFrozenBonus };
}

// ---- winning ----------------------------------------------------------------

/** Close out a won round: win bonus, tide bonus and the score breakdown. */
function finishRound(game, entry) {
  const state = game.roundState;
  state.won = true;
  const tideBonus = tideBonusLeft(state, Date.now());
  const efficiency = Math.max(0, 300 - state.guesses.length * 25);
  const pickaxeBonus = state.pickaxes * PICKAXE_BONUS;
  const chainBonus = state.bestChain * CHAIN_BONUS_PER_LINK;
  const winBonus =
    BASE_WIN_BONUS + pickaxeBonus + tideBonus + efficiency + chainBonus;
  state.roundScore += winBonus;
  game.totalScore += state.roundScore;
  game.roundsWon += 1;
  if (isEndlessRound(state.round)) game.depth += 1;
  const finishedContracts = checkContracts(game);
  game.gems += 1;
  state.winBreakdown = {
    digPoints: state.roundScore - winBonus,
    base: BASE_WIN_BONUS,
    pickaxeBonus,
    tideBonus,
    efficiency,
    chainBonus,
    total: state.roundScore,
  };
  return {
    ok: true,
    entry,
    newLetters: entry.newLetters,
    points: entry.points,
    won: true,
    breakdown: state.winBreakdown,
    finishedContracts,
  };
}

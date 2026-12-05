// random.js — small seeded random numbers for Wordwell II.
//
// One mulberry32 generator. A round seeded from the URL (?seed=) replays the
// same target word and the same contract draw, which is what the screenshot
// scripts rely on; a normal game seeds from the clock and Math.random.

/** A deterministic random function from an integer seed. */
export function seededRandom(seed) {
  let state = seed >>> 0;
  return function random() {
    state = (state + 0x6d2b79f5) >>> 0;
    let value = state;
    value = Math.imul(value ^ (value >>> 15), value | 1);
    value ^= value + Math.imul(value ^ (value >>> 7), value | 61);
    return ((value ^ (value >>> 14)) >>> 0) / 4294967296;
  };
}

/** Pick one item from an array with a random function. */
export function pickOne(list, randomFn) {
  return list[Math.floor(randomFn() * list.length)];
}

/** A shuffled copy of a list, drawn with a random function. */
export function shuffled(list, randomFn) {
  const copy = [...list];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(randomFn() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

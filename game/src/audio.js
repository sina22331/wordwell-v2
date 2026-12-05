// audio.js — the sound of Wordwell II.
//
// Everything is synthesized with WebAudio: no audio files, no network. A
// slow ambient pad (two detuned triangle waves through a low-pass filter
// that breathes) plays while music is on, and short blips mark digs, lit
// letters, chains and wins. Audio starts only after the player presses the
// music button (or any key), so no browser autoplay rule is broken.

let context = null;
let padNodes = null;
let musicOn = false;

function ensureContext() {
  if (!context) {
    const AudioContext =
      window.AudioContext || window.webkitAudioContext;
    context = new AudioContext();
  }
  if (context.state === 'suspended') void context.resume();
  return context;
}

/** A short sine blip at a frequency, fading out over `seconds`. */
function blip(frequency, seconds, volume, when = 0) {
  if (!context) return;
  const start = context.currentTime + when;
  const osc = context.createOscillator();
  const gain = context.createGain();
  osc.type = 'sine';
  osc.frequency.value = frequency;
  gain.gain.setValueAtTime(0, start);
  gain.gain.linearRampToValueAtTime(volume, start + 0.02);
  gain.gain.exponentialRampToValueAtTime(0.0001, start + seconds);
  osc.connect(gain).connect(context.destination);
  osc.start(start);
  osc.stop(start + seconds + 0.05);
}

/** Start the ambient pad: slow chords that drift through a warm scale. */
function startPad() {
  const audio = ensureContext();
  const master = audio.createGain();
  master.gain.value = 0.05;
  master.connect(audio.destination);
  const filter = audio.createBiquadFilter();
  filter.type = 'lowpass';
  filter.frequency.value = 700;
  filter.connect(master);

  // The filter breathes slowly, so the pad never sits still.
  const lfo = audio.createOscillator();
  lfo.frequency.value = 0.05;
  const lfoGain = audio.createGain();
  lfoGain.gain.value = 350;
  lfo.connect(lfoGain).connect(filter.frequency);
  lfo.start();

  const notes = [110, 164.81, 220, 261.63, 329.63];
  const oscillators = notes.map((frequency, i) => {
    const osc = audio.createOscillator();
    osc.type = 'triangle';
    osc.frequency.value = frequency;
    osc.detune.value = i % 2 === 0 ? 4 : -4;
    const gain = audio.createGain();
    gain.gain.value = i === 0 ? 0.5 : 0.22;
    osc.connect(gain).connect(filter);
    osc.start();
    return osc;
  });
  padNodes = { master, oscillators, lfo };
}

/** Stop the ambient pad. */
function stopPad() {
  if (!padNodes) return;
  const { master, oscillators, lfo } = padNodes;
  master.gain.linearRampToValueAtTime(0, context.currentTime + 0.4);
  window.setTimeout(() => {
    for (const osc of oscillators) {
      try {
        osc.stop();
      } catch {
        // Already stopped.
      }
    }
    try {
      lfo.stop();
    } catch {
      // Already stopped.
    }
  }, 500);
  padNodes = null;
}

/** True when the ambient music is playing. */
export function isMusicOn() {
  return musicOn;
}

/** Toggle the ambient music; returns the new state. */
export function toggleMusic() {
  ensureContext();
  musicOn = !musicOn;
  if (musicOn) startPad();
  else stopPad();
  return musicOn;
}

/** A soft click for a key press. */
export function playKey() {
  if (!context) return;
  blip(520, 0.07, 0.05);
}

/** A two-note dig sound; warmer when the dig lit new letters. */
export function playDig(litCount) {
  if (!context) return;
  blip(392, 0.12, 0.08);
  blip(litCount > 0 ? 587.33 : 311.13, 0.16, 0.08, 0.07);
}

/** A rising chime when the chain extends. */
export function playChain(chain) {
  if (!context) return;
  const base = 440 + chain * 60;
  blip(base, 0.1, 0.07);
  blip(base * 1.5, 0.18, 0.07, 0.06);
}

/** A bright arpeggio for winning a round. */
export function playWin() {
  if (!context) return;
  const notes = [523.25, 659.25, 783.99, 1046.5];
  notes.forEach((frequency, i) => blip(frequency, 0.35, 0.09, i * 0.09));
}

/** A low thud for an invalid word. */
export function playError() {
  if (!context) return;
  blip(160, 0.18, 0.08);
}

# wordwell-v2
[![make.fun · u-janzen-madsen-2-build-a-word-game-people-want-to-1f4a2f01](https://make.fun/badge/u-janzen-madsen-2-build-a-word-game-people-want-to-1f4a2f01.svg)](https://make.fun/bounty/u-janzen-madsen-2-build-a-word-game-people-want-to-1f4a2f01?utm_source=github&utm_medium=readme&utm_campaign=u-janzen-madsen-2-build-a-word-game-people-want-to-1f4a2f01)
[![rank](https://make.fun/badge/u-janzen-madsen-2-build-a-word-game-people-want-to-1f4a2f01/sina22331/wordwell-v2/rank.svg)](https://make.fun/bounty/u-janzen-madsen-2-build-a-word-game-people-want-to-1f4a2f01/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=u-janzen-madsen-2-build-a-word-game-people-want-to-1f4a2f01)
[![reward](https://make.fun/badge/u-janzen-madsen-2-build-a-word-game-people-want-to-1f4a2f01/sina22331/wordwell-v2/reward.svg)](https://make.fun/bounty/u-janzen-madsen-2-build-a-word-game-people-want-to-1f4a2f01?utm_source=github&utm_medium=readme&utm_campaign=u-janzen-madsen-2-build-a-word-game-people-want-to-1f4a2f01)

**Wordwell II — Dig, Chain, Forge.** A small, complete, original word game for the [make.fun "Build a Word Game People Want to Play"](https://make.fun/bounty/u-janzen-madsen-2-build-a-word-game-people-want-to-1f4a2f01) bounty. No install, no network, no account — serve `game/` and open `index.html` in desktop Chrome.

## The twist

A word hides at the bottom of the well, and **you can never guess it directly**. You dig with other real words: every letter a dig word shares with the hidden word lights up in the well (🟢 right letter, right place · 🟠 in the word, wrong place · ⚫ not in the word). Once every letter is lit, the well is ready — only then do you spell the hidden word itself to win.

And digging is only the start:

- **⛓ Chains** — a dig that shares a letter with your *previous* dig extends the chain, and the chain multiplies your points up to **×5**. Link your words, don't just hunt the target.
- **📜 Contracts** — three small goals per round (light letters, reach a chain, dig a double letter…). Each one pays **+1 💎 gem** the moment you finish it.
- **🔨 Forge** — spend gems mid-round: forge a pickaxe (⛏ reveal a buried letter), an echo (🔊 reveal a random buried letter), or calm the tide (🌊 freeze your time bonus).
- **🎖 Digger ranks** — every letter you dig earns XP: Pebble Digger → Shovel Hand → Lantern Keeper → Gold Delver → Master of the Well. Each rank-up pays +2 💎.

## How a round works

1. Type a real English word of the same length and press **DIG** (or Enter).
2. **Green** = right letter, right place. **Amber** = letter is in the word, wrong place. **Grey** = not in the word.
3. Every shared letter lights up in the well. The **heat meter** tells you how warm your last dig was (COLD → COOL → WARM → HOT → BLAZING).
4. Chain your digs: share a letter with your last word to keep the multiplier growing.
5. When every letter is lit, type the hidden word itself to win.

## Score, pickaxes and the tide

- Fewer digs, hotter digs and longer chains earn more points. Unused pickaxes add +150 each; your best chain adds +50 per link.
- **⛏ Pickaxe** (2 per round) reveals one buried letter and its place — or forge more with gems.
- The **tide** rises as time passes and slowly shrinks your time bonus — but there is no way to lose. No countdown kills the game; relax and dig.
- Clear 5, 6 and 7 letters to finish the campaign, then keep digging in **Endless mode** as the words grow to 8, 9 and 10 letters and your depth counter climbs.

## Controls

Physical keyboard: type letters, **Backspace** to delete, **Enter** to dig. Or click the on-screen keys. The ♪ button toggles gentle synthesized ambient music (WebAudio, no audio files). The **How to play** button re-opens the rules at any time.

## Run it

```sh
node serve.ts
# open http://localhost:8080
```

## Files

- `game/index.html` — the page; `game/style.css` — the look; `game/src/` holds one job per file:
  - `words.js` — the built-in wordbook (1,587 hand-written words, 5–10 letters, targets + legal digs)
  - `chain.js` — the digging rules, chains, contracts, gems, forge, ranks and the tide
  - `render.js` — draws the well, the board, the chain meter, contracts and forge
  - `input.js` — physical + on-screen keyboard
  - `audio.js` — synthesized ambient music and feedback sounds
  - `ui.js` — messages, how-to-play and round-end screens
  - `shots.js` — scripted states for the screenshots, played through the real rules
  - `main.js` — bootstrap
  - `random.js` — seeded random numbers (so `?seed=` replays a round)
- `main.ts` — the hand-in program: copies `game/` + `screenshots/` and writes `dossier.json`
- `screenshots/` — 1-cover (round in progress, chain x3), 2-howto, 3-play, 4-end

## License

MIT — see [LICENSE](LICENSE).

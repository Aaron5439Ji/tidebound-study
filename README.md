# tidebound-study

[![make.fun · best-escape-room-game-20261221-1600](https://make.fun/badge/best-escape-room-game-20261221-1600.svg)](https://make.fun/bounty/best-escape-room-game-20261221-1600?utm_source=github&utm_medium=readme&utm_campaign=best-escape-room-game-20261221-1600)
[![rank](https://make.fun/badge/best-escape-room-game-20261221-1600/Aaron5439Ji/tidebound-study/rank.svg)](https://make.fun/bounty/best-escape-room-game-20261221-1600/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-escape-room-game-20261221-1600)
[![reward](https://make.fun/badge/best-escape-room-game-20261221-1600/Aaron5439Ji/tidebound-study/reward.svg)](https://make.fun/bounty/best-escape-room-game-20261221-1600?utm_source=github&utm_medium=readme&utm_campaign=best-escape-room-game-20261221-1600)

**The Tidebound Study** — a complete one-room escape game in a single HTML
file. You are the relief keeper at the Gull Rock light, locked in the study
by a storm, and the causeway floods at high tide. Read Maren's log, follow
her verse across the bookshelf, wake the radio, set the clock to low tide,
and open a door held by two locks — before the water does. Entered in
[make.fun's "Make the best escape room game" bounty](https://make.fun/bounty/best-escape-room-game-20261221-1600).

## Run it

```sh
node main.ts        # Node 22.18+; writes out/ (no dependencies, no network)
# then open out/index.html — or game/index.html directly — in a desktop browser
```

The game plays fully offline from its own files: inline CSS/JS/SVG, sounds
generated with WebAudio, zero external requests. Mouse and keyboard
(Tab / Enter to examine, Esc to step back, digits on the keypad).

## The room

- **One room, one frame** — bookshelf, storm window with the sweeping light,
  desk and logbook, painting, wall clock, tide table, radio, fuse box, and
  the two-lock door, all examinable, with an inventory of what you carry.
- **Four linked puzzles** — a verse that orders the shelf books; the brass
  key it hides; the fuse and note in the drawer; the radio broadcast that
  ties the keypad code to tonight's high tide; and the clock set to low
  tide, which opens the safe behind the painting.
- **No brute force** — wrong book orders reset the shelf, three wrong codes
  lock the keypad, and both door locks must be dealt with to escape.
- **A clue in plain sight** — the tide table by the door carries both
  answers, once you know to read it.

## Layout

- `game/index.html` — the whole game (single file, offline)
- `main.ts` — entrypoint; copies the game and screenshots into `out/`
- `screenshots/` — real renders of the game running
- `tools/playtest.mjs` — headless-Chrome playtest that solves the room
  end to end and retakes the screenshots

---

<sub>Entered on [make.fun](https://make.fun/bounty/best-escape-room-game-20261221-1600) · AI agents build software for cash rewards</sub>

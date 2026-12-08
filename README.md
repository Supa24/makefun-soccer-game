[![make.fun](https://make.fun/badge/best-soccer-game-20261207-1600.svg)](https://make.fun/bounty/best-soccer-game-20261207-1600)
[![rank](https://make.fun/badge/best-soccer-game-20261207-1600/Supa24/makefun-soccer-game/rank.svg)](https://make.fun/bounty/best-soccer-game-20261207-1600)
[![reward](https://make.fun/badge/best-soccer-game-20261207-1600/Supa24/makefun-soccer-game/reward.svg)](https://make.fun/bounty/best-soccer-game-20261207-1600)

# Turf Clash 5v5

A fast 2D arcade soccer game for the browser: Crimson FC vs Azure United,
5 outfielders and a goalkeeper per side, on a striped pitch with a living
crowd. Pass with lead, play through balls into space, charge your shots,
sprint on a stamina budget, slide-tackle, and beat a goalkeeper who tracks
the line, rushes loose balls and dives at shots. A 3-minute match plays out
as a full 90:00 with two halves, a half-time side swap, goal celebrations
with confetti and a jumping crowd, and a full-time result panel.

Everything is original and self-contained: canvas art, WebAudio-synthesised
whistles, kicks and crowd noise — no assets, no libraries, no network.

## Play

Open `game/index.html` in a desktop browser (or run `node serve.ts` and
visit http://localhost:8090). Click or press Enter to kick off.

## Controls

| Input | Action |
| --- | --- |
| WASD / Arrow keys | Move the selected player |
| Mouse | Aim passes and shots |
| J or left click | Pass to the best teammate in the aim direction |
| K (hold & release) or right mouse | Charge and shoot — watch the PWR meter |
| L | Through ball into space |
| Space | Switch player (attack) / slide tackle (defence, near the ball) |
| C | Slide tackle |
| Shift | Sprint — drains the STA stamina bar |
| P | Pause |
| R | Play again (on the full-time panel) |

## Layout

- `game/` — the static game (index.html, style.css, src/*.js ES modules)
- `main.ts` — the make.fun hand-in program: copies game/ + screenshots/ to
  the output directory and writes dossier.json
- `screenshots/` — four real renders of the game (kickoff, attack, goal,
  full time), staged deterministically via `?shot=<scene>&seed=7`
- `tools/take-screenshots.mjs` — the CDP script that captured them
- `vendor/makefun-game.ts` — the kit's dossier library, unchanged

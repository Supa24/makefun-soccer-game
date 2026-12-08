// main.js — boot and game loop for Turf Clash 5v5.
// One job: wire the modules together. Owns the canvas loop, the human
// player's actions (pass, shoot with a charge meter, through ball, slide
// tackle, player switching), the DOM scoreboard, the overlay panels, and
// the deterministic ?shot= scenes used to take the entry screenshots.

import { createInput } from './input.js';
import { drawPitch, CENTER_X, CENTER_Y } from './pitch.js';
import { createBall, updateBall, drawBall, kickBall, ballSpeed } from './ball.js';
import {
  createSquad, updatePlayers, updateHuman, drawPlayer, findHuman,
  pickSwitchPlayer, bestPassTarget, attackSign, targetGoalX, TEAM_HOME, TEAM_AWAY,
} from './players.js';
import { createMatch, startMatch, updateMatch, clockText, resultText } from './match.js';
import { createCrowd, updateCrowd, drawCrowd, drawConfetti, exciteCrowd, burstConfetti } from './crowd.js';
import { createSound } from './sound.js';

const canvas = document.getElementById('pitch');
const ctx = canvas.getContext('2d');
const el = (id) => document.getElementById(id);
const scoreEl = el('score'), clockEl = el('clock'), halfEl = el('half');
const staminaEl = el('stamina-fill'), powerEl = el('power-fill');

const input = createInput(canvas);
const sound = createSound();
const ball = createBall();
const squads = [createSquad(TEAM_HOME), createSquad(TEAM_AWAY)];
const match = createMatch();
const crowd = createCrowd(7);

let humanId = squads[TEAM_HOME][5].id; // start on the crimson forward
let paused = false;
let charge = 0;         // 0..1 shot charge while K / right mouse is held
let charging = false;
let time = 0;
let staged = false;     // true when a ?shot scene froze the game

// ---- human actions --------------------------------------------------------

function aimVector(from) {
  const dx = input.mouseX - from.x, dy = input.mouseY - from.y;
  const d = Math.hypot(dx, dy) || 1;
  return { x: dx / d, y: dy / d };
}

function doPass(through) {
  const human = findHuman(squads, humanId);
  if (!human || ball.owner !== human) return;
  const aim = aimVector(human);
  const target = bestPassTarget(squads[TEAM_HOME], human, aim.x, aim.y, through);
  if (!target) return;
  let tx, ty;
  if (through) {
    // Into space: ahead of the runner, towards the goal they attack.
    const sign = attackSign(TEAM_HOME, match.half);
    tx = target.x + sign * 120;
    ty = target.y + (target.y - CENTER_Y) * 0.2;
  } else {
    const lead = 0.32;
    tx = target.x + target.vx * lead;
    ty = target.y + target.vy * lead;
  }
  const dx = tx - ball.x, dy = ty - ball.y;
  const d = Math.hypot(dx, dy) || 1;
  const speed = Math.min(620, Math.max(280, d * 2.6));
  kickBall(ball, (dx / d) * speed, (dy / d) * speed, through ? 30 : 0);
  ball.lastTouch = TEAM_HOME;
  sound.pass();
}

function doShoot(power01) {
  const human = findHuman(squads, humanId);
  if (!human || ball.owner !== human) return;
  const aim = aimVector(human);
  const power = 480 + power01 * 480;
  kickBall(ball, aim.x * power, aim.y * power, power01 > 0.55 ? 120 : 30);
  ball.lastTouch = TEAM_HOME;
  sound.kick(power01);
}

function doSlideTackle() {
  const human = findHuman(squads, humanId);
  if (!human || ball.owner === human) return;
  const carrier = ball.owner;
  // Lunge in the facing direction.
  human.x += Math.cos(human.angle) * 16;
  human.y += Math.sin(human.angle) * 16;
  if (carrier && carrier.team !== TEAM_HOME
      && Math.hypot(carrier.x - human.x, carrier.y - human.y) < human.radius + carrier.radius + 10) {
    if (Math.random() < 0.62) {
      ball.owner = null;
      kickBall(ball, Math.cos(human.angle) * 190, Math.sin(human.angle) * 190, 0);
      ball.lastTouch = TEAM_HOME;
      sound.kick(0.3);
    }
  }
}

function handleHumanActions(dt) {
  const human = findHuman(squads, humanId);
  if (!human) return;
  updateHuman(human, input, ball, dt);

  if (input.pressed.has('Space')) {
    if (ball.owner && ball.owner.team !== TEAM_HOME) doSlideTackle();
    else {
      const next = pickSwitchPlayer(squads, ball, humanId);
      humanId = next.id;
    }
  }
  if (input.pressed.has('KeyC')) doSlideTackle();
  if (input.pressed.has('KeyJ') || input.mouseClicked) doPass(false);
  if (input.pressed.has('KeyL')) doPass(true);

  // Shooting: hold K or the right mouse button to charge, release to fire.
  const holdShoot = input.keys.has('KeyK') || input.rightDown;
  if (holdShoot && ball.owner === human) {
    charging = true;
    charge = Math.min(1, charge + dt * 1.5);
  } else if (charging) {
    doShoot(charge);
    charging = false;
    charge = 0;
  }
  powerEl.style.width = `${Math.round(charge * 100)}%`;
}

// ---- event plumbing -------------------------------------------------------

function react(events) {
  for (const ev of events) {
    if (ev.type === 'goal') {
      sound.whistle(1);
      sound.crowdSwell();
      exciteCrowd(crowd, 1.2);
      burstConfetti(crowd, ball.x, ball.y, 150);
    } else if (ev.type === 'whistle') {
      sound.whistle(ev.times);
    } else if (ev.type === 'kick') {
      sound.kick(ev.power ?? 0.5);
    } else if (ev.type === 'pass') {
      sound.pass();
    } else if (ev.type === 'save') {
      exciteCrowd(crowd, 0.5);
      sound.crowdSwell();
    }
  }
}

// ---- rendering ------------------------------------------------------------

function panel(title, lines, accent = '#ffd75e') {
  ctx.fillStyle = 'rgba(5,10,16,0.72)';
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.fillStyle = 'rgba(10,18,28,0.92)';
  const w = 620, h = 210, x = (canvas.width - w) / 2, y = (canvas.height - h) / 2;
  ctx.beginPath(); ctx.roundRect(x, y, w, h, 16); ctx.fill();
  ctx.strokeStyle = accent; ctx.lineWidth = 3; ctx.stroke();
  ctx.textAlign = 'center';
  ctx.fillStyle = accent;
  ctx.font = '900 52px "Segoe UI", Arial, sans-serif';
  ctx.fillText(title, canvas.width / 2, y + 78);
  ctx.fillStyle = '#eef3f7';
  ctx.font = '600 22px "Segoe UI", Arial, sans-serif';
  lines.forEach((text, i) => ctx.fillText(text, canvas.width / 2, y + 122 + i * 32));
}

function drawAimGuide() {
  const human = findHuman(squads, humanId);
  if (!human || ball.owner !== human || staged) return;
  ctx.strokeStyle = 'rgba(255,233,58,0.5)';
  ctx.lineWidth = 2;
  ctx.setLineDash([6, 7]);
  ctx.beginPath();
  ctx.moveTo(ball.x, ball.y);
  ctx.lineTo(input.mouseX, input.mouseY);
  ctx.stroke();
  ctx.setLineDash([]);
}

function render() {
  // Pitch first (its track fill covers the whole canvas), then the crowd in
  // the stands band around it, then the play itself.
  drawPitch(ctx, canvas.width, canvas.height);
  drawCrowd(ctx, crowd, time);
  // Players sorted by y so lower players overlap naturally.
  const everyone = [...squads[0], ...squads[1]].sort((a, b) => a.y - b.y);
  for (const p of everyone) drawPlayer(ctx, p, p.id === humanId && !staged, time);
  drawAimGuide();
  drawBall(ctx, ball);
  drawConfetti(ctx, crowd);

  if (match.phase === 'goal') {
    ctx.textAlign = 'center';
    ctx.fillStyle = 'rgba(5,10,16,0.35)';
    ctx.fillRect(0, canvas.height / 2 - 84, canvas.width, 150);
    ctx.font = '900 84px "Segoe UI", Arial, sans-serif';
    ctx.fillStyle = match.lastScorer === TEAM_HOME ? '#ff5b6a' : '#57a8ff';
    ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 2;
    ctx.fillText('GOAL!', canvas.width / 2, canvas.height / 2 + 12);
    ctx.font = '700 24px "Segoe UI", Arial, sans-serif';
    ctx.fillStyle = '#ffffff';
    ctx.fillText(match.lastScorer === TEAM_HOME ? 'CRIMSON FC SCORE!' : 'AZURE UNITED SCORE!', canvas.width / 2, canvas.height / 2 + 48);
  } else if (match.phase === 'title') {
    panel('TURF CLASH 5v5', ['CRIMSON FC  vs  AZURE UNITED', 'Click or press Enter to kick off'], '#37d67a');
  } else if (match.phase === 'halftime') {
    panel('HALF TIME', [`Crimson FC ${match.score[0]} – ${match.score[1]} Azure United`, 'Teams swap sides for the second half']);
  } else if (match.phase === 'fulltime') {
    panel('FULL TIME', [
      `Crimson FC ${match.score[0]} – ${match.score[1]} Azure United`,
      resultText(match),
      'Press R to play again',
    ]);
  }
  if (paused && match.phase === 'play') {
    panel('PAUSED', ['Press P to resume'], '#9fb4c7');
  }

  scoreEl.textContent = `${match.score[0]} – ${match.score[1]}`;
  clockEl.textContent = clockText(match);
  halfEl.textContent = match.half === 1 ? '1ST HALF' : '2ND HALF';
  const human = findHuman(squads, humanId);
  if (human) staminaEl.style.width = `${Math.round(human.stamina * 100)}%`;
}

// ---- main loop --------------------------------------------------------------

let lastTs = 0;
function frame(ts) {
  requestAnimationFrame(frame);
  const dt = Math.min(0.033, lastTs ? (ts - lastTs) / 1000 : 0.016);
  lastTs = ts;
  time += dt;

  if (input.anyGesture) sound.unlock();

  if (input.pressed.has('KeyP') && match.phase === 'play') paused = !paused;
  if ((input.pressed.has('Enter') || input.mouseClicked) && match.phase === 'title') {
    startMatch(match, squads, ball);
    sound.whistle(1);
  }
  if (input.pressed.has('KeyR') && match.phase === 'fulltime') {
    startMatch(match, squads, ball);
    sound.whistle(1);
  }

  if (!paused && !staged) {
    if (match.phase === 'play' || match.phase === 'goal') {
      const events = [];
      if (match.phase === 'play') {
        handleHumanActions(dt);
        updatePlayers(squads, ball, match.half, dt, humanId, events);
        // If the AI took the ball from us, keep control sensible: the human
        // stays selected even without the ball (defending / chasing).
      }
      updateBall(ball, dt);
      react(events);
    }
    react(updateMatch(match, squads, ball, dt));
    updateCrowd(crowd, dt);
  }

  render();
  input.endFrame();
}

// ---- deterministic screenshot scenes ---------------------------------------

function stageScene(name) {
  staged = true;
  const setClock = (mins, score, half) => {
    match.footballMinutes = mins;
    match.score = [...score];
    match.half = half;
  };
  const put = (team, idx, x, y, angle) => {
    const p = squads[team][idx];
    p.x = x; p.y = y; p.vx = 0; p.vy = 0; p.angle = angle ?? p.angle;
    return p;
  };

  if (name === 'kickoff') {
    startMatch(match, squads, ball);
    setClock(0, [0, 0], 1);
    match.phase = 'play';
  } else if (name === 'attack') {
    startMatch(match, squads, ball);
    setClock(63.4, [1, 1], 2);
    match.phase = 'play';
    // Staged geometry: crimson pour forward towards the right goal while
    // azure press. (In a live second half the sides have swapped; the scene
    // is a frozen picture, so positions are placed by hand.)
    put(TEAM_HOME, 5, 830, 300, 0);            // crimson FW carrying wide
    put(TEAM_HOME, 4, 980, 380, 0);            // runner arriving at the far post
    put(TEAM_HOME, 3, 700, 420, 0);
    put(TEAM_HOME, 1, 480, 260, 0);
    put(TEAM_HOME, 2, 460, 430, 0);
    put(TEAM_HOME, 0, 92, 330, 0);
    put(TEAM_AWAY, 1, 1010, 300, Math.PI);     // azure defenders pressing
    put(TEAM_AWAY, 2, 1060, 420, Math.PI);
    put(TEAM_AWAY, 3, 940, 480, Math.PI);
    put(TEAM_AWAY, 4, 880, 210, Math.PI);
    put(TEAM_AWAY, 5, 760, 330, Math.PI);
    put(TEAM_AWAY, 0, 1148, 320, Math.PI);
    // A pass mid-flight from the carrier towards the runner.
    ball.owner = null;
    ball.x = 905; ball.y = 338; ball.vx = 340; ball.vy = 120; ball.z = 6;
    ball.lastTouch = TEAM_HOME;
    humanId = squads[TEAM_HOME][5].id;
  } else if (name === 'goal') {
    startMatch(match, squads, ball);
    setClock(78.17, [2, 1], 2);
    match.phase = 'goal';
    match.lastScorer = TEAM_HOME;
    put(TEAM_HOME, 5, 1090, 318, 0);           // scorer wheeling away
    put(TEAM_HOME, 4, 1030, 390, 0);
    put(TEAM_HOME, 3, 950, 300, 0);
    put(TEAM_HOME, 1, 520, 280, 0);
    put(TEAM_HOME, 2, 500, 420, 0);
    put(TEAM_HOME, 0, 92, 330, 0);
    put(TEAM_AWAY, 0, 1152, 392, Math.PI);     // keeper beaten, on the ground line
    squads[TEAM_AWAY][0].diveTime = 0.3; squads[TEAM_AWAY][0].diveDir = 1;
    put(TEAM_AWAY, 1, 1080, 240, Math.PI);
    put(TEAM_AWAY, 2, 1100, 430, Math.PI);
    put(TEAM_AWAY, 3, 960, 470, Math.PI);
    put(TEAM_AWAY, 4, 900, 220, Math.PI);
    put(TEAM_AWAY, 5, 830, 350, Math.PI);
    ball.owner = null;
    ball.x = 1186; ball.y = 330; ball.vx = 0; ball.vy = 0; ball.z = 0;
    exciteCrowd(crowd, 1.3);
    burstConfetti(crowd, 1150, 300, 170);
    // Let a few confetti pieces fall into frame deterministically.
    for (let i = 0; i < 26; i++) updateCrowd(crowd, 0.06);
  } else if (name === 'fulltime') {
    startMatch(match, squads, ball);
    setClock(90, [3, 2], 2);
    match.phase = 'fulltime';
    ball.x = CENTER_X; ball.y = CENTER_Y; ball.owner = null;
  }
  render();
  window.__sceneReady = true;
}

const params = new URLSearchParams(window.location.search);
if (params.has('shot')) {
  stageScene(params.get('shot'));
} else {
  // Title screen behind the panel: teams in kickoff formation.
  startMatch(match, squads, ball);
  match.phase = 'title';
}
requestAnimationFrame(frame);

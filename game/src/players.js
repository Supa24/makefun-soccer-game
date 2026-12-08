// players.js — the twelve footballers of Turf Clash 5v5 (6-a-side squads).
// One job: build both squads (5 outfield + 1 goalkeeper per side), then run
// human control for the selected crimson player, teammate and opponent AI
// (formation anchors that shift with the ball, pressing, marking, forward
// runs), goalkeeper AI (line tracking, rushes, diving saves) and stamina.

import { PITCH, PITCH_RIGHT, PITCH_BOTTOM, CENTER_X, CENTER_Y, GOAL_Y0, GOAL_Y1 } from './pitch.js';
import { BALL_RADIUS, ballSpeed, kickBall } from './ball.js';

export const TEAM_HOME = 0; // CRIMSON FC — attacks the right goal in half 1
export const TEAM_AWAY = 1; // AZURE UNITED — attacks the left goal in half 1

const ROLES = ['GK', 'DF', 'DF', 'MF', 'MF', 'FW'];
// Formation anchors in a team's own half, as fractions of pitch size.
// x is measured from the team's own goal towards the halfway line.
const ANCHORS = [
  { x: 0.045, y: 0.50 }, // GK
  { x: 0.20, y: 0.28 },  // DF
  { x: 0.20, y: 0.72 },  // DF
  { x: 0.36, y: 0.38 },  // MF
  { x: 0.36, y: 0.64 },  // MF
  { x: 0.44, y: 0.50 },  // FW
];

let nextId = 1;

export function createSquad(team) {
  return ROLES.map((role, i) => ({
    id: nextId++,
    team,
    role,
    number: role === 'GK' ? 1 : i + 3,
    x: 0, y: 0, vx: 0, vy: 0,
    angle: team === TEAM_HOME ? 0 : Math.PI,
    radius: 13,
    stamina: 1,
    speedBase: role === 'GK' ? 265 : role === 'FW' ? 252 : role === 'MF' ? 242 : 232,
    anchorIndex: i,
    diveTime: 0, diveDir: 0,
    tackleCooldown: 0,
    kickCooldown: 0,
  }));
}

export function allPlayers(home, away) {
  return [...home, ...away];
}

// Which goal does this team attack? Sides swap at half time.
export function attackSign(team, half) {
  const homeAttacksRight = half === 1;
  if (team === TEAM_HOME) return homeAttacksRight ? 1 : -1;
  return homeAttacksRight ? -1 : 1;
}

export function ownGoalX(team, half) {
  return attackSign(team, half) === 1 ? PITCH.x : PITCH_RIGHT;
}

export function targetGoalX(team, half) {
  return attackSign(team, half) === 1 ? PITCH_RIGHT : PITCH.x;
}

export function formationSpot(player, half, ball) {
  const a = ANCHORS[player.anchorIndex];
  const sign = attackSign(player.team, half); // +1 attacks right, defends left
  const defendX = sign === 1 ? PITCH.x : PITCH_RIGHT;
  const homeX = defendX + sign * a.x * PITCH.w;
  const homeY = PITCH.y + a.y * PITCH.h;
  if (player.role === 'GK') return { x: homeX, y: homeY };
  // The whole formation slides towards the ball: more when defending deep,
  // and the forwards push up when their team has the ball.
  const ballTeam = ball.lastTouch;
  const weHaveBall = ballTeam === player.team;
  const shiftX = (ball.x - CENTER_X) * (player.role === 'FW' ? 0.34 : 0.26);
  const shiftY = (ball.y - CENTER_Y) * 0.22;
  const push = weHaveBall && player.role !== 'DF' ? sign * 55 : 0;
  return {
    x: clamp(homeX + shiftX + push, PITCH.x + 22, PITCH_RIGHT - 22),
    y: clamp(homeY + shiftY, PITCH.y + 22, PITCH_BOTTOM - 22),
  };
}

export function placeKickoff(squads, half, concedingTeam) {
  for (const squad of squads) {
    for (const p of squad) {
      const spot = formationSpot(p, half, { x: CENTER_X, y: CENTER_Y, lastTouch: concedingTeam });
      p.x = spot.x; p.y = spot.y;
      p.vx = 0; p.vy = 0; p.diveTime = 0;
      p.angle = attackSign(p.team, half) === 1 ? 0 : Math.PI;
    }
  }
  // The conceding team restarts: its forward stands on the centre spot.
  const fw = squads[concedingTeam].find((p) => p.role === 'FW');
  fw.x = CENTER_X - attackSign(concedingTeam, half) * 16;
  fw.y = CENTER_Y;
}

function clamp(v, lo, hi) { return v < lo ? lo : v > hi ? hi : v; }
function dist(ax, ay, bx, by) { return Math.hypot(ax - bx, ay - by); }

export function movePlayer(p, tx, ty, dt, sprintWanted) {
  const dx = tx - p.x, dy = ty - p.y;
  const d = Math.hypot(dx, dy);
  const tired = 0.62 + 0.38 * p.stamina;
  const sprinting = sprintWanted && p.stamina > 0.08 && d > 6;
  const speed = p.speedBase * tired * (sprinting ? 1.38 : 1);
  if (sprinting) p.stamina = Math.max(0, p.stamina - dt * 0.30);
  else p.stamina = Math.min(1, p.stamina + dt * 0.075);
  if (d < 3) { p.vx *= 0.6; p.vy *= 0.6; return; }
  const step = Math.min(d, speed * dt);
  p.vx = (dx / d) * (step / dt);
  p.vy = (dy / d) * (step / dt);
  p.x += (dx / d) * step;
  p.y += (dy / d) * step;
  p.angle = Math.atan2(dy, dx);
  p.x = clamp(p.x, PITCH.x - 14, PITCH_RIGHT + 14);
  p.y = clamp(p.y, PITCH.y + 10, PITCH_BOTTOM - 10);
}

function steerTo(p, tx, ty, dt, sprint) {
  movePlayer(p, tx, ty, dt, sprint);
}

// ---- goalkeeper -----------------------------------------------------------

function updateGoalkeeper(gk, ball, half, dt, events) {
  const sign = attackSign(gk.team, half);
  const goalX = sign === 1 ? PITCH.x : PITCH_RIGHT;
  const ballComing = ballSpeed(ball) > 240 && Math.sign(ball.vx) === -sign && ball.owner == null;
  const ballClose = Math.abs(ball.x - goalX) < 200 && ball.z < 46;

  if (gk.diveTime > 0) {
    gk.diveTime -= dt;
    gk.y = clamp(gk.y + gk.diveDir * 340 * dt, GOAL_Y0 - 8, GOAL_Y1 + 8);
    if (ballClose && dist(gk.x, gk.y, ball.x, ball.y) < gk.radius + BALL_RADIUS + 7) {
      // The dive reaches the ball: parry it back out.
      kickBall(ball, sign * (260 + Math.random() * 120), (Math.random() - 0.5) * 320, 120);
      ball.lastTouch = gk.team;
      events.push({ type: 'save', team: gk.team });
    }
    return;
  }

  if (ballComing && ballClose) {
    // Read the shot's line and dive towards where it crosses the goal.
    const t = (goalX - ball.x) / ball.vx;
    const crossY = ball.y + ball.vy * t;
    if (crossY > GOAL_Y0 - 26 && crossY < GOAL_Y1 + 26) {
      gk.diveTime = 0.34;
      gk.diveDir = Math.sign(crossY - gk.y) || 1;
      events.push({ type: 'dive', team: gk.team });
      return;
    }
  }

  // Rush a loose through ball that is running into the box.
  const looseInBox = ball.owner == null && ballSpeed(ball) < 300 && Math.abs(ball.x - goalX) < 130
    && ball.y > GOAL_Y0 - 60 && ball.y < GOAL_Y1 + 60;
  if (looseInBox) {
    steerTo(gk, ball.x, ball.y, dt, true);
    if (dist(gk.x, gk.y, ball.x, ball.y) < gk.radius + BALL_RADIUS + 3) {
      kickBall(ball, sign * 430, (ball.y < CENTER_Y ? -1 : 1) * 190, 190); // clear upfield
      ball.lastTouch = gk.team;
      events.push({ type: 'kick', power: 0.8 });
    }
    return;
  }

  // Default: guard the line, tracking the ball's height on it.
  const lineX = goalX + sign * 16;
  const trackY = clamp(ball.y, GOAL_Y0 + 14, GOAL_Y1 - 14);
  steerTo(gk, lineX, trackY, dt, Math.abs(trackY - gk.y) > 50);
  // Collect a slow ball that rolls to the keeper.
  if (ball.owner == null && dist(gk.x, gk.y, ball.x, ball.y) < gk.radius + BALL_RADIUS + 2 && ballSpeed(ball) < 200) {
    kickBall(ball, sign * 400, (Math.random() - 0.5) * 260, 150);
    ball.lastTouch = gk.team;
    events.push({ type: 'kick', power: 0.6 });
  }
}

// ---- outfield AI ----------------------------------------------------------

function nearestOf(squad, x, y, roles) {
  let best = null, bestD = Infinity;
  for (const p of squad) {
    if (roles && !roles.includes(p.role)) continue;
    const d = dist(p.x, p.y, x, y);
    if (d < bestD) { bestD = d; best = p; }
  }
  return best;
}

export function bestPassTarget(squad, from, aimX, aimY, through) {
  // The teammate whose position best matches the aim direction.
  let best = null, bestScore = -Infinity;
  for (const p of squad) {
    if (p === from || p.role === 'GK') continue;
    const dx = p.x - from.x, dy = p.y - from.y;
    const d = Math.hypot(dx, dy) || 1;
    const dot = (dx / d) * aimX + (dy / d) * aimY;
    const score = dot * 2 - d / 900 + (through ? (p.role === 'FW' ? 0.35 : 0) : 0);
    if (score > bestScore) { bestScore = score; best = p; }
  }
  return best;
}

function aiPossession(p, squads, ball, half, dt, events) {
  // The AI ball carrier: dribble towards goal, pass or shoot when sensible.
  const sign = attackSign(p.team, half);
  const gx = targetGoalX(p.team, half);
  const distGoal = Math.abs(gx - p.x);
  p.kickCooldown -= dt;
  const pressure = nearestOf(squads[1 - p.team], p.x, p.y);
  const pressured = pressure && dist(pressure.x, pressure.y, p.x, p.y) < 64;

  if (p.kickCooldown <= 0 && distGoal < 215 && ball.z === 0) {
    const aimY = CENTER_Y + (Math.random() - 0.5) * 110;
    const power = 640 + Math.random() * 160;
    const dx = gx - p.x, dy = aimY - p.y;
    const d = Math.hypot(dx, dy) || 1;
    kickBall(ball, (dx / d) * power, (dy / d) * power, 40);
    ball.lastTouch = p.team;
    p.kickCooldown = 1.4;
    events.push({ type: 'kick', power: 0.9 });
    return;
  }
  if (p.kickCooldown <= 0 && (pressured || Math.random() < 0.006)) {
    const mate = bestPassTarget(squads[p.team], p, sign, (Math.random() - 0.5) * 0.8, false);
    if (mate) {
      const lead = 0.35;
      const tx = mate.x + mate.vx * lead, ty = mate.y + mate.vy * lead;
      const dx = tx - ball.x, dy = ty - ball.y;
      const d = Math.hypot(dx, dy) || 1;
      const speed = clamp(d * 2.4, 260, 560);
      kickBall(ball, (dx / d) * speed, (dy / d) * speed, 0);
      ball.lastTouch = p.team;
      p.kickCooldown = 1.1;
      events.push({ type: 'pass' });
      return;
    }
  }
  // Dribble: goal-wards, veering away from the nearest presser.
  let tx = gx, ty = CENTER_Y + Math.sin(p.id * 7.3) * 60;
  if (pressure) {
    ty = p.y + (p.y < pressure.y ? -70 : 70);
    tx = p.x + sign * 130;
  }
  steerTo(p, tx, ty, dt, distGoal > 320);
}

function updateOutfieldAI(p, squads, ball, half, dt, events, humanId) {
  if (p.id === humanId) return;
  const mySquad = squads[p.team];
  const theirSquad = squads[1 - p.team];
  const carrier = ball.owner;

  if (carrier && carrier.team === p.team) {
    if (carrier === p) { aiPossession(p, squads, ball, half, dt, events); return; }
    // Teammate of the carrier: forwards make a run, others hold shape.
    const spot = formationSpot(p, half, ball);
    if (p.role === 'FW' || (p.role === 'MF' && Math.random() < 0.5)) {
      const sign = attackSign(p.team, half);
      steerTo(p, spot.x + sign * 95, spot.y + (p.anchorIndex % 2 ? 46 : -46), dt, true);
    } else {
      steerTo(p, spot.x, spot.y, dt, false);
    }
    return;
  }

  if (carrier && carrier.team !== p.team) {
    // Defending: the nearest two press, everyone else marks or holds shape.
    const pressers = [...theirSquad]
      .filter((q) => q.role !== 'GK')
      .sort((a, b) => dist(a.x, a.y, ball.x, ball.y) - dist(b.x, b.y, ball.x, ball.y));
    const pressRank = pressers.indexOf(p);
    if (pressRank === 0 || pressRank === 1) {
      steerTo(p, carrier.x, carrier.y, dt, dist(p.x, p.y, carrier.x, carrier.y) > 60);
      tryTackle(p, carrier, ball, dt, events);
    } else {
      const spot = formationSpot(p, half, ball);
      steerTo(p, spot.x, spot.y, dt, false);
    }
    return;
  }

  // Loose ball: the nearest outfielder of each side chases it.
  const chaser = nearestOf(mySquad.filter((q) => q.role !== 'GK'), ball.x, ball.y);
  if (chaser === p) steerTo(p, ball.x, ball.y, dt, dist(p.x, p.y, ball.x, ball.y) > 90);
  else {
    const spot = formationSpot(p, half, ball);
    steerTo(p, spot.x, spot.y, dt, false);
  }
}

function tryTackle(p, carrier, ball, dt, events) {
  p.tackleCooldown -= dt;
  if (p.tackleCooldown > 0) return;
  if (dist(p.x, p.y, carrier.x, carrier.y) < p.radius + carrier.radius + 4) {
    p.tackleCooldown = 0.9;
    if (Math.random() < 0.45) {
      ball.owner = null;
      kickBall(ball, (Math.random() - 0.5) * 160, (Math.random() - 0.5) * 160, 0);
      ball.lastTouch = p.team;
      events.push({ type: 'tackle', team: p.team });
    }
  }
}

// ---- human control --------------------------------------------------------

export function findHuman(squads, humanId) {
  return allPlayers(squads[0], squads[1]).find((p) => p.id === humanId) || null;
}

export function pickSwitchPlayer(squads, ball, currentId) {
  // Switch to the crimson outfielder best placed: nearest to the ball,
  // preferring a different player than the current one.
  const candidates = squads[TEAM_HOME].filter((p) => p.role !== 'GK' && p.id !== currentId);
  candidates.sort((a, b) => dist(a.x, a.y, ball.x, ball.y) - dist(b.x, b.y, ball.x, ball.y));
  return candidates[0] || squads[TEAM_HOME][1];
}

export function updateHuman(p, input, ball, dt) {
  const mv = input.moveVector();
  const sprint = input.sprinting();
  if (mv.x !== 0 || mv.y !== 0) {
    movePlayer(p, p.x + mv.x * 100, p.y + mv.y * 100, dt, sprint);
  } else {
    p.vx *= 0.5; p.vy *= 0.5;
    p.stamina = Math.min(1, p.stamina + dt * 0.09);
  }
  // Face the mouse when standing on the ball, else face the run direction.
  if (ball.owner === p) {
    p.angle = Math.atan2(input.mouseY - p.y, input.mouseX - p.x);
  }
}

// ---- shared update --------------------------------------------------------

export function updatePlayers(squads, ball, half, dt, humanId, events) {
  for (const squad of squads) {
    for (const p of squad) {
      if (p.kickCooldown > 0) p.kickCooldown -= dt;
      if (p.role === 'GK') updateGoalkeeper(p, ball, half, dt, events);
      else updateOutfieldAI(p, squads, ball, half, dt, events, humanId);
    }
  }
  // Ball pickup: a free ball rolling slowly can be claimed by a close player.
  if (!ball.owner && ball.z < 30 && ballSpeed(ball) < 330) {
    for (const p of allPlayers(squads[0], squads[1])) {
      if (p.role === 'GK') continue;
      if (dist(p.x, p.y, ball.x, ball.y) < p.radius + BALL_RADIUS + 2) {
        ball.owner = p;
        ball.lastTouch = p.team;
        break;
      }
    }
  }
  // Soft separation so players do not stack into one blob.
  const everyone = allPlayers(squads[0], squads[1]);
  for (let i = 0; i < everyone.length; i++) {
    for (let j = i + 1; j < everyone.length; j++) {
      const a = everyone[i], b = everyone[j];
      const dx = b.x - a.x, dy = b.y - a.y;
      const d = Math.hypot(dx, dy);
      const min = a.radius + b.radius - 2;
      if (d > 0.01 && d < min) {
        const push = ((min - d) / 2) * 0.7;
        a.x -= (dx / d) * push; a.y -= (dy / d) * push;
        b.x += (dx / d) * push; b.y += (dy / d) * push;
      }
    }
  }
}

// ---- drawing --------------------------------------------------------------

const KITS = [
  { shirt: '#d21f3c', shorts: '#ffffff', trim: '#ffffff' },  // crimson
  { shirt: '#1f7ad2', shorts: '#10243c', trim: '#ffffff' },  // azure
];

export function drawPlayer(ctx, p, isHuman, time) {
  const kit = KITS[p.team];
  const diving = p.diveTime > 0;
  // Shadow.
  ctx.fillStyle = 'rgba(0,0,0,0.30)';
  ctx.beginPath(); ctx.ellipse(p.x, p.y + 9, 12, 4.5, 0, 0, Math.PI * 2); ctx.fill();

  if (isHuman) {
    // Bright selection ring with a soft pulse.
    const pulse = 2 + Math.sin(time * 6) * 1.2;
    ctx.strokeStyle = '#ffe93a';
    ctx.lineWidth = 3;
    ctx.beginPath(); ctx.arc(p.x, p.y, p.radius + 5 + pulse * 0.4, 0, Math.PI * 2); ctx.stroke();
  }

  ctx.save();
  ctx.translate(p.x, p.y);
  if (diving) ctx.rotate(p.diveDir * 1.15);
  // Legs (shorts) then shirt body.
  ctx.fillStyle = kit.shorts;
  ctx.beginPath(); ctx.arc(0, 3, p.radius - 3, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = p.role === 'GK' ? '#f5b921' : kit.shirt;
  ctx.beginPath(); ctx.arc(0, 0, p.radius, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = 'rgba(0,0,0,0.35)';
  ctx.lineWidth = 1.5;
  ctx.beginPath(); ctx.arc(0, 0, p.radius, 0, Math.PI * 2); ctx.stroke();
  // Direction tick.
  ctx.strokeStyle = kit.trim;
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.lineTo(Math.cos(p.angle) * (p.radius + 3), Math.sin(p.angle) * (p.radius + 3));
  ctx.stroke();
  // Shirt number.
  ctx.fillStyle = '#ffffff';
  ctx.font = '800 11px "Segoe UI", Arial, sans-serif';
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.fillText(String(p.number), 0, 0.5);
  ctx.restore();

  if (isHuman) {
    ctx.fillStyle = '#ffe93a';
    ctx.font = '800 11px "Segoe UI", Arial, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('YOU', p.x, p.y - p.radius - 12);
    // Little marker triangle.
    ctx.beginPath();
    ctx.moveTo(p.x - 5, p.y - p.radius - 9);
    ctx.lineTo(p.x + 5, p.y - p.radius - 9);
    ctx.lineTo(p.x, p.y - p.radius - 3);
    ctx.closePath(); ctx.fill();
  }
}

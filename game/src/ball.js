// ball.js — the match ball for Turf Clash 5v5.
// One job: ball physics (rolling friction, height and gravity for chips and
// shots, wall bounces off the goal posts) and drawing the ball with its
// drop shadow and pentagon spots.

import { PITCH, PITCH_RIGHT, PITCH_BOTTOM, GOAL_Y0, GOAL_Y1, GOAL_DEPTH } from './pitch.js';

export const BALL_RADIUS = 9;

export function createBall() {
  return {
    x: 620, y: 330,       // ground position on the pitch
    vx: 0, vy: 0,          // ground velocity, px per second
    z: 0, vz: 0,           // height above the grass and its velocity
    spin: 0,               // roll angle for the pentagon pattern
    owner: null,           // player currently dribbling, or null
    lastTouch: null,       // team index that touched the ball last
  };
}

export function resetBall(ball, x, y) {
  ball.x = x; ball.y = y;
  ball.vx = 0; ball.vy = 0;
  ball.z = 0; ball.vz = 0;
  ball.owner = null;
}

export function kickBall(ball, vx, vy, lift = 0) {
  ball.vx = vx; ball.vy = vy;
  if (lift > 0) ball.vz = lift;
  ball.owner = null;
}

const FRICTION_GROUND = 0.55;  // fraction of speed kept after 1s on the ground... applied smoothly below
const FRICTION_AIR = 0.92;
const GRAVITY = 1500;          // px/s^2 pulling the ball back to the grass

export function updateBall(ball, dt) {
  if (ball.owner) {
    // Dribbling: the ball sticks just in front of its owner.
    const o = ball.owner;
    const fx = Math.cos(o.angle), fy = Math.sin(o.angle);
    ball.x = o.x + fx * (o.radius + BALL_RADIUS - 2);
    ball.y = o.y + fy * (o.radius + BALL_RADIUS - 2);
    ball.vx = o.vx; ball.vy = o.vy;
    ball.z = 0; ball.vz = 0;
    ball.spin += Math.hypot(o.vx, o.vy) * dt / BALL_RADIUS;
    return;
  }

  ball.x += ball.vx * dt;
  ball.y += ball.vy * dt;

  // Height: gravity, then a damped bounce when the ball lands.
  if (ball.z > 0 || ball.vz > 0) {
    ball.vz -= GRAVITY * dt;
    ball.z += ball.vz * dt;
    if (ball.z <= 0) {
      ball.z = 0;
      ball.vz = Math.abs(ball.vz) > 140 ? -ball.vz * 0.45 : 0;
    }
  }

  const keep = ball.z > 0 ? Math.pow(FRICTION_AIR, dt * 60) : Math.pow(FRICTION_GROUND, dt);
  if (ball.z === 0) {
    ball.vx *= Math.pow(0.35, dt); // strong grass friction so passes settle
    ball.vy *= Math.pow(0.35, dt);
  } else {
    ball.vx *= keep; ball.vy *= keep;
  }
  if (Math.hypot(ball.vx, ball.vy) < 4) { ball.vx = 0; ball.vy = 0; }
  ball.spin += Math.hypot(ball.vx, ball.vy) * dt / BALL_RADIUS;

  bounceOffWalls(ball);
}

function bounceOffWalls(ball) {
  const inMouthY = ball.y > GOAL_Y0 + 4 && ball.y < GOAL_Y1 - 4;
  // Top and bottom touchlines always bounce (the ball stays in play, arcade style).
  if (ball.y < PITCH.y + BALL_RADIUS) { ball.y = PITCH.y + BALL_RADIUS; ball.vy = Math.abs(ball.vy) * 0.6; }
  if (ball.y > PITCH_BOTTOM - BALL_RADIUS) { ball.y = PITCH_BOTTOM - BALL_RADIUS; ball.vy = -Math.abs(ball.vy) * 0.6; }
  // Left and right: bounce unless the ball is entering the goal mouth.
  if (!inMouthY) {
    if (ball.x < PITCH.x + BALL_RADIUS) { ball.x = PITCH.x + BALL_RADIUS; ball.vx = Math.abs(ball.vx) * 0.6; }
    if (ball.x > PITCH_RIGHT - BALL_RADIUS) { ball.x = PITCH_RIGHT - BALL_RADIUS; ball.vx = -Math.abs(ball.vx) * 0.6; }
  } else {
    // Inside the mouth the net absorbs the ball.
    if (ball.x < PITCH.x - GOAL_DEPTH + BALL_RADIUS) { ball.x = PITCH.x - GOAL_DEPTH + BALL_RADIUS; ball.vx *= 0.2; ball.vy *= 0.2; }
    if (ball.x > PITCH_RIGHT + GOAL_DEPTH - BALL_RADIUS) { ball.x = PITCH_RIGHT + GOAL_DEPTH - BALL_RADIUS; ball.vx *= 0.2; ball.vy *= 0.2; }
    if (ball.y < GOAL_Y0 + BALL_RADIUS - 4) { ball.y = GOAL_Y0 + BALL_RADIUS - 4; ball.vy = Math.abs(ball.vy) * 0.4; }
    if (ball.y > GOAL_Y1 - BALL_RADIUS + 4) { ball.y = GOAL_Y1 - BALL_RADIUS + 4; ball.vy = -Math.abs(ball.vy) * 0.4; }
  }
}

export function ballSpeed(ball) {
  return Math.hypot(ball.vx, ball.vy);
}

export function drawBall(ctx, ball) {
  // Shadow: separates from the ball and shrinks as the ball rises.
  const lift = Math.min(ball.z, 90);
  ctx.fillStyle = `rgba(0,0,0,${0.34 - lift * 0.0022})`;
  ctx.beginPath();
  ctx.ellipse(ball.x + lift * 0.25, ball.y + 5, BALL_RADIUS * (1 - lift * 0.003), BALL_RADIUS * 0.45, 0, 0, Math.PI * 2);
  ctx.fill();

  const drawY = ball.y - ball.z;
  const r = BALL_RADIUS + Math.min(ball.z * 0.02, 2);
  ctx.fillStyle = '#fbfcfe';
  ctx.strokeStyle = '#20262e';
  ctx.lineWidth = 1.4;
  ctx.beginPath(); ctx.arc(ball.x, drawY, r, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
  // Pentagon spots rotating with the roll.
  ctx.fillStyle = '#20262e';
  for (let i = 0; i < 5; i++) {
    const a = ball.spin + (i * Math.PI * 2) / 5;
    const px = ball.x + Math.cos(a) * r * 0.58;
    const py = drawY + Math.sin(a) * r * 0.58;
    ctx.beginPath(); ctx.arc(px, py, r * 0.21, 0, Math.PI * 2); ctx.fill();
  }
  ctx.beginPath(); ctx.arc(ball.x, drawY, r * 0.26, 0, Math.PI * 2); ctx.fill();
}

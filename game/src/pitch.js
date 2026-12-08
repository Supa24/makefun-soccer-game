// pitch.js — the stadium floor for Turf Clash 5v5.
// One job: own the field geometry constants and paint the track, advertising
// boards, striped grass, line markings and both goals. No physics here.

export const PITCH = { x: 70, y: 60, w: 1100, h: 540 };
export const PITCH_RIGHT = PITCH.x + PITCH.w;
export const PITCH_BOTTOM = PITCH.y + PITCH.h;
export const CENTER_X = PITCH.x + PITCH.w / 2;
export const CENTER_Y = PITCH.y + PITCH.h / 2;
export const GOAL_MOUTH = 156;      // height of the goal opening, px
export const GOAL_DEPTH = 26;       // how far the net box sticks out, px
export const GOAL_Y0 = CENTER_Y - GOAL_MOUTH / 2;
export const GOAL_Y1 = CENTER_Y + GOAL_MOUTH / 2;

const BOARDS = ['TURF CLASH', 'JIGATIPI ARENA', 'MAKE.FUN CUP', 'PIXEL BOOTS CO.', 'GRASS & GLORY', 'SUNNY SODA'];
const BOARD_COLORS = ['#173a5e', '#5e1717', '#174e2e', '#4a2a6e', '#6e4a12', '#0f4d5c'];

function line(ctx, x0, y0, x1, y1) {
  ctx.beginPath(); ctx.moveTo(x0, y0); ctx.lineTo(x1, y1); ctx.stroke();
}

function drawBoards(ctx) {
  // Top and bottom advertising strips between the track and the grass.
  const segW = PITCH.w / BOARDS.length;
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.font = '800 17px "Segoe UI", Arial, sans-serif';
  for (let i = 0; i < BOARDS.length; i++) {
    const x = PITCH.x + i * segW;
    ctx.fillStyle = BOARD_COLORS[i];
    ctx.fillRect(x, PITCH.y - 26, segW - 3, 22);
    ctx.fillRect(x, PITCH_BOTTOM + 4, segW - 3, 22);
    ctx.fillStyle = '#f4f8fb';
    ctx.fillText(BOARDS[i], x + segW / 2, PITCH.y - 15);
    ctx.fillText(BOARDS[(i + 3) % BOARDS.length], x + segW / 2, PITCH_BOTTOM + 15);
  }
}

function drawGrass(ctx) {
  // Mowing bands: alternating vertical stripes.
  const bands = 14;
  const bandW = PITCH.w / bands;
  for (let i = 0; i < bands; i++) {
    ctx.fillStyle = i % 2 === 0 ? '#35963c' : '#2f8a35';
    ctx.fillRect(PITCH.x + i * bandW, PITCH.y, bandW + 1, PITCH.h);
  }
  // A soft vignette so the centre of the pitch reads brighter.
  const grad = ctx.createRadialGradient(CENTER_X, CENTER_Y, 120, CENTER_X, CENTER_Y, 720);
  grad.addColorStop(0, 'rgba(255,255,255,0.07)');
  grad.addColorStop(1, 'rgba(0,0,0,0.16)');
  ctx.fillStyle = grad;
  ctx.fillRect(PITCH.x, PITCH.y, PITCH.w, PITCH.h);
}

function drawMarkings(ctx) {
  ctx.strokeStyle = 'rgba(255,255,255,0.92)';
  ctx.fillStyle = 'rgba(255,255,255,0.92)';
  ctx.lineWidth = 3;
  ctx.strokeRect(PITCH.x, PITCH.y, PITCH.w, PITCH.h);
  // Halfway line and centre circle.
  line(ctx, CENTER_X, PITCH.y, CENTER_X, PITCH_BOTTOM);
  ctx.beginPath(); ctx.arc(CENTER_X, CENTER_Y, 78, 0, Math.PI * 2); ctx.stroke();
  ctx.beginPath(); ctx.arc(CENTER_X, CENTER_Y, 4, 0, Math.PI * 2); ctx.fill();

  for (const side of [-1, 1]) {
    const edgeX = side < 0 ? PITCH.x : PITCH_RIGHT;
    const inward = -side; // direction into the pitch
    const boxW = 150, boxH = 330, sixW = 55, sixH = 180;
    // Penalty box and six-yard box.
    ctx.strokeRect(Math.min(edgeX, edgeX + inward * boxW), CENTER_Y - boxH / 2, boxW, boxH);
    ctx.strokeRect(Math.min(edgeX, edgeX + inward * sixW), CENTER_Y - sixH / 2, sixW, sixH);
    // Penalty spot and the "D": the part of the 78px circle around the spot
    // that lies outside the penalty box.
    const spotX = edgeX + inward * 105;
    ctx.beginPath(); ctx.arc(spotX, CENTER_Y, 4, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath();
    const a = Math.acos((boxW - 105) / 78);
    if (side < 0) ctx.arc(spotX, CENTER_Y, 78, -a, a);
    else ctx.arc(spotX, CENTER_Y, 78, Math.PI - a, Math.PI + a);
    ctx.stroke();
  }
  // Corner arcs: quarter circles inside the pitch at each corner.
  const corners = [
    [PITCH.x, PITCH.y, 0],
    [PITCH_RIGHT, PITCH.y, Math.PI / 2],
    [PITCH_RIGHT, PITCH_BOTTOM, Math.PI],
    [PITCH.x, PITCH_BOTTOM, Math.PI * 1.5],
  ];
  for (const [cx, cy, start] of corners) {
    ctx.beginPath();
    ctx.arc(cx, cy, 14, start, start + Math.PI / 2);
    ctx.stroke();
  }
}

function drawGoal(ctx, sideSign) {
  // sideSign -1 = left goal (crimson defends), +1 = right goal.
  const mouthX = sideSign < 0 ? PITCH.x : PITCH_RIGHT;
  const backX = mouthX - sideSign * GOAL_DEPTH;
  const left = Math.min(mouthX, backX);
  // Net box with a woven pattern.
  ctx.fillStyle = 'rgba(230,240,248,0.30)';
  ctx.fillRect(left, GOAL_Y0, GOAL_DEPTH, GOAL_MOUTH);
  ctx.strokeStyle = 'rgba(255,255,255,0.55)';
  ctx.lineWidth = 1;
  for (let gx = 0; gx <= GOAL_DEPTH; gx += 6) line(ctx, left + gx, GOAL_Y0, left + gx, GOAL_Y1);
  for (let gy = GOAL_Y0; gy <= GOAL_Y1; gy += 6) line(ctx, left, gy, left + GOAL_DEPTH, gy);
  // Frame.
  ctx.strokeStyle = '#f8fafc';
  ctx.lineWidth = 4;
  ctx.strokeRect(left, GOAL_Y0, GOAL_DEPTH, GOAL_MOUTH);
}

export function drawPitch(ctx, canvasW, canvasH) {
  // Surrounding track.
  ctx.fillStyle = '#7a4a2b';
  ctx.fillRect(0, 0, canvasW, canvasH);
  ctx.fillStyle = '#8a5636';
  ctx.fillRect(14, 14, canvasW - 28, canvasH - 28);
  ctx.strokeStyle = 'rgba(255,255,255,0.25)';
  ctx.lineWidth = 2;
  ctx.strokeRect(20, 20, canvasW - 40, canvasH - 40);
  drawBoards(ctx);
  drawGrass(ctx);
  drawMarkings(ctx);
  drawGoal(ctx, -1);
  drawGoal(ctx, 1);
}

// Is a point inside either goal net (used for goal detection)?
export function inGoalMouth(x, y) {
  if (y <= GOAL_Y0 || y >= GOAL_Y1) return 0;
  if (x < PITCH.x - GOAL_DEPTH + 4) return -1; // left net
  if (x > PITCH_RIGHT + GOAL_DEPTH - 4) return 1; // right net
  return 0;
}

export function clampToPitch(v, min, max) {
  return v < min ? min : v > max ? max : v;
}

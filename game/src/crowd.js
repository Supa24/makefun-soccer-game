// crowd.js — the living crowd and goal confetti for Turf Clash 5v5.
// One job: paint the stands (a grid of coloured fans that idle-bob and jump
// when a goal goes in) and run the confetti that falls over the pitch.

const FAN_COLORS = ['#e74c3c', '#f1c40f', '#ecf0f1', '#3498db', '#e67e22', '#2ecc71', '#f39ac1', '#9b59b6'];
const CONFETTI_COLORS = ['#ff4757', '#ffa502', '#2ed573', '#1e90ff', '#eccc68', '#ff6b81', '#7bed9f'];

export function createCrowd(seed = 7) {
  // Deterministic pseudo-random fans so screenshots are reproducible.
  let s = seed * 7919 + 13;
  const rand = () => { s = (s * 16807) % 2147483647; return s / 2147483647; };
  const fans = [];
  const rows = [
    { y: 13, count: 110 }, { y: 25, count: 110 },          // top stand (above the boards)
    { y: 636, count: 110 }, { y: 649, count: 110 },        // bottom stand (below the boards)
  ];
  for (const row of rows) {
    for (let i = 0; i < row.count; i++) {
      fans.push({
        x: 30 + (1210 * i) / row.count + rand() * 6,
        y: row.y + rand() * 3,
        color: FAN_COLORS[Math.floor(rand() * FAN_COLORS.length)],
        phase: rand() * Math.PI * 2,
      });
    }
  }
  for (let i = 0; i < 34; i++) { // side stands
    fans.push({ x: 22 + rand() * 6, y: 90 + i * 15, color: FAN_COLORS[Math.floor(rand() * FAN_COLORS.length)], phase: rand() * 6 });
    fans.push({ x: 1212 + rand() * 6, y: 90 + i * 15, color: FAN_COLORS[Math.floor(rand() * FAN_COLORS.length)], phase: rand() * 6 });
  }
  return { fans, excitement: 0, confetti: [] };
}

export function exciteCrowd(crowd, amount = 1) {
  crowd.excitement = Math.min(1.4, crowd.excitement + amount);
}

export function burstConfetti(crowd, x, y, count = 130) {
  for (let i = 0; i < count; i++) {
    const a = Math.random() * Math.PI * 2;
    const sp = 40 + Math.random() * 190;
    crowd.confetti.push({
      x, y,
      vx: Math.cos(a) * sp,
      vy: Math.sin(a) * sp - 130,
      rot: Math.random() * Math.PI,
      vr: (Math.random() - 0.5) * 9,
      color: CONFETTI_COLORS[i % CONFETTI_COLORS.length],
      life: 2.6 + Math.random() * 1.4,
    });
  }
}

export function updateCrowd(crowd, dt) {
  crowd.excitement = Math.max(0, crowd.excitement - dt * 0.35);
  for (const piece of crowd.confetti) {
    piece.vy += 260 * dt;
    piece.vx *= Math.pow(0.4, dt);
    piece.x += piece.vx * dt;
    piece.y += piece.vy * dt;
    piece.rot += piece.vr * dt;
    piece.life -= dt;
  }
  crowd.confetti = crowd.confetti.filter((p) => p.life > 0 && p.y < 680);
}

export function drawCrowd(ctx, crowd, time) {
  const jumpAmp = 1 + crowd.excitement * 7;
  const speed = 2 + crowd.excitement * 7;
  for (const fan of crowd.fans) {
    const bob = Math.abs(Math.sin(time * speed + fan.phase)) * jumpAmp;
    ctx.fillStyle = fan.color;
    ctx.beginPath();
    ctx.arc(fan.x, fan.y - bob, 3.1, 0, Math.PI * 2);
    ctx.fill();
  }
}

export function drawConfetti(ctx, crowd) {
  for (const piece of crowd.confetti) {
    ctx.save();
    ctx.translate(piece.x, piece.y);
    ctx.rotate(piece.rot);
    ctx.fillStyle = piece.color;
    ctx.globalAlpha = Math.min(1, piece.life);
    ctx.fillRect(-4, -2.4, 8, 4.8);
    ctx.restore();
  }
  ctx.globalAlpha = 1;
}

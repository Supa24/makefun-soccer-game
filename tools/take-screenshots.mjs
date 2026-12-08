// take-screenshots.mjs — capture the four staged scenes of Turf Clash 5v5.
// Launches the headless Chromium shell with a DevTools port, serves game/
// over http://localhost:8077, visits index.html?shot=<scene>&seed=7 for each
// scene, waits for window.__sceneReady, and saves JPEG screenshots into
// screenshots/. Uses only Node's built-in WebSocket (Node 22+) — no deps.
//
// Usage: node tools/take-screenshots.mjs
// Prerequisite: python3 -m http.server 8077 running inside game/ (this
// script starts one itself if the port is free).

import { spawn } from 'node:child_process';
import { writeFileSync, mkdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const repoDir = join(here, '..');
const shotsDir = join(repoDir, 'screenshots');
const CHROME = '/home/hatch/.cache/ms-playwright/chromium_headless_shell-1255/chrome-headless-shell-linux64/chrome-headless-shell';
const PORT = 8077;
const CDP_PORT = 9222;
const SCENES = [
  ['kickoff', '1-kickoff.jpg'],
  ['attack', '2-attack.jpg'],
  ['goal', '3-goal.jpg'],
  ['fulltime', '4-fulltime.jpg'],
];

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function waitFor(fn, timeoutMs, label) {
  const start = Date.now();
  while (Date.now() - start < timeoutMs) {
    try { const v = await fn(); if (v) return v; } catch { /* keep waiting */ }
    await sleep(250);
  }
  throw new Error(`timed out waiting for ${label}`);
}

const server = spawn('python3', ['-m', 'http.server', String(PORT)], {
  cwd: join(repoDir, 'game'), stdio: 'ignore',
});
const chrome = spawn(CHROME, [
  `--remote-debugging-port=${CDP_PORT}`,
  '--window-size=1280,800',
  '--hide-scrollbars',
  '--force-device-scale-factor=1',
  '--no-sandbox',
  'about:blank',
], { stdio: 'ignore' });

try {
  const target = await waitFor(async () => {
    const res = await fetch(`http://localhost:${CDP_PORT}/json/new?about:blank`, { method: 'PUT' });
    if (!res.ok) return null;
    return res.json();
  }, 15000, 'CDP target');

  const ws = new WebSocket(target.webSocketDebuggerUrl);
  await new Promise((resolve, reject) => {
    ws.addEventListener('open', resolve, { once: true });
    ws.addEventListener('error', reject, { once: true });
  });

  let msgId = 0;
  const pending = new Map();
  const consoleErrors = [];
  ws.addEventListener('message', (event) => {
    const msg = JSON.parse(event.data);
    if (msg.id && pending.has(msg.id)) {
      const { resolve, reject } = pending.get(msg.id);
      pending.delete(msg.id);
      if (msg.error) reject(new Error(JSON.stringify(msg.error)));
      else resolve(msg.result);
    } else if (msg.method === 'Runtime.consoleAPICalled' && msg.params.type === 'error') {
      consoleErrors.push(JSON.stringify(msg.params.args?.map((a) => a.value ?? a.description)));
    } else if (msg.method === 'Runtime.exceptionThrown') {
      consoleErrors.push('exception: ' + (msg.params.exceptionDetails?.exception?.description ?? 'unknown'));
    }
  });
  const send = (method, params = {}) => new Promise((resolve, reject) => {
    const id = ++msgId;
    pending.set(id, { resolve, reject });
    ws.send(JSON.stringify({ id, method, params }));
  });

  await send('Page.enable');
  await send('Runtime.enable');
  await send('Emulation.setDeviceMetricsOverride', { width: 1280, height: 800, deviceScaleFactor: 1, mobile: false });

  mkdirSync(shotsDir, { recursive: true });
  for (const [scene, file] of SCENES) {
    const url = `http://localhost:${PORT}/index.html?shot=${scene}&seed=7`;
    await send('Page.navigate', { url });
    await waitFor(async () => {
      const r = await send('Runtime.evaluate', { expression: 'window.__sceneReady === true', returnByValue: true });
      return r.result && r.result.value === true;
    }, 15000, `scene ${scene} ready`);
    await sleep(350); // let one more frame paint
    const shot = await send('Page.captureScreenshot', { format: 'jpeg', quality: 82, fromSurface: true });
    writeFileSync(join(shotsDir, file), Buffer.from(shot.data, 'base64'));
    console.log(`saved screenshots/${file}`);
  }

  // Live play-test: load the real game, kick off, run a few seconds.
  await send('Page.navigate', { url: `http://localhost:${PORT}/index.html` });
  await sleep(1200);
  await send('Runtime.evaluate', { expression: `document.dispatchEvent(new KeyboardEvent('keydown', {code:'Enter'}))` });
  await send('Input.dispatchKeyEvent', { type: 'keyDown', code: 'Enter', key: 'Enter' });
  await sleep(2500);
  const live = await send('Page.captureScreenshot', { format: 'jpeg', quality: 82, fromSurface: true });
  writeFileSync('/tmp/soccer-live.jpg', Buffer.from(live.data, 'base64'));
  console.log('saved /tmp/soccer-live.jpg (live play-test)');
  console.log('console errors:', consoleErrors.length ? consoleErrors.join(' | ') : 'none');

  ws.close();
} finally {
  chrome.kill('SIGKILL');
  server.kill('SIGKILL');
}

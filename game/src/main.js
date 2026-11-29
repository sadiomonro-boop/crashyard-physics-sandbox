/* Crashyard main — game loop, HUD, toolbar wiring, scoring and effects.
 * Owns the animation frame, steps the physics world, drains physics events
 * into particles / score / toasts, and keeps the challenge status honest. */

import { newWorld, stepWorld, makeJoint, bodyAt } from './physics.js';
import {
  WORLD_W, WORLD_H, GROUND_Y, setupChallenge, spawnPart, spawnCart,
  spawnWreckingBall, buildDemoTower, explode, scoreState,
} from './world.js';
import { makeParticles, burst, stepParticles, render } from './render.js';
import { makeInput } from './input.js';
import { CHALLENGES } from './levels.js';

const canvas = document.getElementById('stage');
const ctx = canvas.getContext('2d');

const $ = (id) => document.getElementById(id);
const hudScore = $('hud-score'), hudParts = $('hud-parts'),
  hudTargets = $('hud-targets'), hudTime = $('hud-time'),
  statusTitle = $('status-title'), statusText = $('status-text'),
  statusFill = $('status-fill'), statusResult = $('status-result'),
  toastEl = $('toast'), bannerEl = $('banner');

const world = newWorld(WORLD_W, WORLD_H);
const particles = makeParticles();

const state = {
  challengeId: 'demolition',
  challenge: null,
  paused: false,
  slow: false,
  tool: 'block',
  score: 0,
  won: false,
  elapsed: 0,
  preview: null, // {x, y, angle} ghost plank while dragging
  toastTimer: 0,
  bannerTimer: 0,
  booms: 0,
};

let toastTimerId = 0;
function toast(msg, ms = 2200) {
  toastEl.textContent = msg;
  toastEl.classList.add('show');
  clearTimeout(toastTimerId);
  toastTimerId = setTimeout(() => toastEl.classList.remove('show'), ms);
}

let bannerTimerId = 0;
function banner(msg, ms = 1800) {
  bannerEl.textContent = msg;
  bannerEl.classList.add('show');
  clearTimeout(bannerTimerId);
  bannerTimerId = setTimeout(() => bannerEl.classList.remove('show'), ms);
}

function loadChallenge(id) {
  state.challengeId = id;
  state.challenge = setupChallenge(world, id);
  state.won = false;
  state.score = 0;
  state.elapsed = 0;
  state.booms = 0;
  const def = CHALLENGES[id];
  statusTitle.textContent = def.title;
  statusText.textContent = state.challenge.message || def.hint;
  statusResult.textContent = '';
  document.querySelectorAll('.challenge').forEach((el) => {
    el.classList.toggle('active', el.dataset.challenge === id);
  });
  toast(`${def.title} — ${def.hint}`);
}

function setTool(tool) {
  state.tool = tool;
  // The input handler keeps its own current tool: keep it in sync, or the
  // toolbar highlight and the tool that actually places would disagree.
  if (typeof input !== 'undefined') input.tool = tool;
  document.querySelectorAll('#toolbar .tool[data-tool]').forEach((el) => {
    el.classList.toggle('selected', el.dataset.tool === tool);
  });
  canvas.style.cursor = tool === 'erase' ? 'not-allowed' : 'crosshair';
}

function launch() {
  // One wrecking ball only: a second Launch just shoves the one that's there.
  const existing = world.bodies.find((b) => b.wrecker && !b.dead);
  if (existing) {
    existing.vx += existing.vx > 0 ? 320 : 420;
    existing.vy -= 60;
    burst(particles, existing.x, existing.y, 14, '#ffd166', 200, 0.5, 3);
    toast('Wrecking ball away!');
    state.paused = false;
    updatePauseBtn();
    return;
  }
  const ball = spawnWreckingBall(world);
  burst(particles, ball.x, ball.y, 14, '#ffd166', 200, 0.5, 3);
  toast('Wrecking ball away!');
  state.paused = false;
  updatePauseBtn();
}

function demoBuild() {
  buildDemoTower(world);
  toast('Demo tower built — hit Launch to smash it!');
}

function reset() {
  loadChallenge(state.challengeId);
  toast('Yard cleared.');
}

function updatePauseBtn() {
  $('btn-pause').innerHTML = state.paused ? '&#9654; Resume' : '&#10074;&#10074; Pause';
  $('btn-slow').classList.toggle('selected', state.slow);
}

function drainEvents(events) {
  for (const ev of events) {
    if (ev.type === 'impact') {
      ev.a.hitFlash = 1; ev.b.hitFlash = 1;
      const n = Math.min(14, Math.floor(ev.power / 60));
      burst(particles, ev.x, ev.y, n, '#d8c9a3', 220, 0.45, 3);
      if (ev.power > 700) {
        burst(particles, ev.x, ev.y, 6, '#ffb347', 320, 0.35, 4);
      }
      // A hard hit on a barrel sets it off.
      for (const b of [ev.a, ev.b]) {
        if (b.barrel && !b.dead && ev.power > 420) {
          explode(world, b, events);
          state.booms++;
          state.score += 40;
          toast('BOOM! +40');
        }
      }
    } else if (ev.type === 'snap') {
      burst(particles, ev.x, ev.y, 8, '#c9a86a', 160, 0.5, 2);
      toast('Rope snapped!');
    } else if (ev.type === 'boom') {
      burst(particles, ev.x, ev.y, 42, '#ff9d2e', 520, 0.8, 5);
      burst(particles, ev.x, ev.y, 24, '#5a5a5a', 260, 1.1, 6);
      burst(particles, ev.x, ev.y, 12, '#ffd166', 380, 0.5, 4);
    }
  }
}

function updateHud() {
  const s = scoreState(world, state.challenge);
  hudScore.textContent = state.score;
  hudParts.textContent = s.parts;
  hudTargets.textContent = `${s.knocked}/${s.total}`;
  const m = Math.floor(state.elapsed / 60), sec = Math.floor(state.elapsed % 60);
  hudTime.textContent = `${String(m).padStart(2, '0')}:${String(sec).padStart(2, '0')}`;
  const def = CHALLENGES[state.challengeId];
  const prog = def.progress(s, world);
  statusFill.style.width = `${Math.round(prog * 100)}%`;
  if (!state.won && def.goal(s, world)) {
    state.won = true;
    const bonus = def.score(s);
    state.score += bonus;
    statusResult.textContent = `${def.winText} Bonus +${bonus}!`;
    banner(def.winText || 'CHALLENGE CLEAR!');
    burst(particles, 640, 300, 60, '#ffd166', 420, 1.2, 5);
    burst(particles, 640, 300, 40, '#2ecc71', 360, 1.0, 5);
  }
}

/* ---------------- input hooks ---------------- */
const input = makeInput(canvas, {
  bodies: () => world.bodies,
  setTool,
  togglePause: () => { state.paused = !state.paused; updatePauseBtn(); },
  toggleSlow: () => { state.slow = !state.slow; updatePauseBtn(); toast(state.slow ? 'Slow motion on' : 'Full speed'); },
  toggleSnap: () => {
    input.snap = !input.snap;
    $('chk-snap').checked = input.snap;
    toast(input.snap ? 'Grid snap on' : 'Free placement');
  },
  launch,
  reset,
  toast,
  place: (tool, x, y, angle) => {
    if (y > GROUND_Y - 20) y = GROUND_Y - 20;
    const b = spawnPart(world, tool, x, y, angle);
    if (b) {
      b.vx = 0; b.vy = 0;
      burst(particles, x, y, 6, '#ffffff', 120, 0.3, 2);
    }
  },
  previewPlank: (x, y, angle) => { state.preview = { x, y, angle }; },
  clearPreview: () => { state.preview = null; },
  eraseAt: (x, y) => {
    const b = bodyAt(world.bodies, x, y);
    if (b) {
      b.dead = true;
      world.joints = world.joints.filter((j) => j.a !== b && j.b !== b);
      burst(particles, b.x, b.y, 10, '#b9c9d8', 180, 0.4, 3);
    }
  },
  addRope: (a, b) => {
    const dx = b.x - a.x, dy = b.y - a.y;
    const dist = Math.hypot(dx, dy);
    const j = makeJoint(a, b, 0, 0, 0, 0, { rest: dist, stiffness: 0.95, breakForce: 700 });
    world.joints.push(j);
    toast('Rope tied — it snaps under too much force!');
  },
});

/* ---------------- toolbar wiring ---------------- */
document.querySelectorAll('#toolbar .tool[data-tool]').forEach((el) => {
  el.addEventListener('click', () => setTool(el.dataset.tool));
});
$('btn-launch').addEventListener('click', launch);
$('btn-demo').addEventListener('click', demoBuild);
$('btn-pause').addEventListener('click', () => { state.paused = !state.paused; updatePauseBtn(); });
$('btn-slow').addEventListener('click', () => { state.slow = !state.slow; updatePauseBtn(); });
$('btn-reset').addEventListener('click', reset);
$('chk-snap').addEventListener('change', (e) => { input.snap = e.target.checked; });
document.querySelectorAll('.challenge').forEach((el) => {
  el.addEventListener('click', () => loadChallenge(el.dataset.challenge));
});

/* ---------------- main loop ---------------- */
let last = performance.now();
let fpsFrames = 0, fpsTime = 0;
function frame(now) {
  const rawDt = Math.min(0.05, (now - last) / 1000);
  last = now;
  const events = [];
  if (!state.paused) {
    const dt = state.slow ? rawDt * 0.4 : rawDt;
    state.elapsed += dt;
    stepWorld(world, dt, events);
    stepParticles(particles, dt);
    drainEvents(events);
    // Knock-down scoring: count targets as they fall, once each.
    const s = scoreState(world, state.challenge);
    if (s.knocked > (state._knocked || 0)) {
      const gain = (s.knocked - (state._knocked || 0)) * 50;
      state.score += gain;
      toast(`Target down! +${gain}`);
    }
    state._knocked = s.knocked;
  }
  render(ctx, world, particles, { width: WORLD_W, height: WORLD_H }, now / 1000);
  // Ghost preview of the plank being dragged out.
  if (state.preview) {
    ctx.save();
    ctx.translate(state.preview.x, state.preview.y);
    ctx.rotate(state.preview.angle);
    ctx.globalAlpha = 0.55;
    ctx.fillStyle = '#d9a75f';
    ctx.fillRect(-66, -8, 132, 16);
    ctx.strokeStyle = '#fff'; ctx.lineWidth = 1.5;
    ctx.strokeRect(-66, -8, 132, 16);
    ctx.restore();
  }
  // Rope-pending marker.
  if (input.ropeFrom) {
    ctx.save();
    ctx.strokeStyle = '#ffd166'; ctx.lineWidth = 3;
    ctx.setLineDash([6, 6]);
    ctx.beginPath(); ctx.arc(input.ropeFrom.x, input.ropeFrom.y, 34, 0, Math.PI * 2); ctx.stroke();
    ctx.restore();
  }
  updateHud();
  fpsFrames++; fpsTime += rawDt;
  if (fpsTime >= 1) { state.fps = Math.round(fpsFrames / fpsTime); fpsFrames = 0; fpsTime = 0; }
  requestAnimationFrame(frame);
}

/* ---------------- boot ---------------- */
const params = new URLSearchParams(location.search);
const startChallenge = params.get('challenge') || 'demolition';
loadChallenge(CHALLENGES[startChallenge] ? startChallenge : 'demolition');
setTool('block');
updatePauseBtn();
// Screenshot / automation hook: ?demo=1 builds a tower and launches the ball.
if (params.get('demo') === '1') {
  setTimeout(() => { demoBuild(); launch(); }, 400);
}
// Exposed for play-testing and screenshot automation only.
window.__crashyard = { world, state, loadChallenge, launch, demoBuild, setTool };
requestAnimationFrame(frame);

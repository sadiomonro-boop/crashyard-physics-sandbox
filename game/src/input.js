/* Crashyard input — mouse + touch placement, drag-to-shove, drag-to-rotate
 * for planks. With Rope armed, click two parts to tie them; keyboard shortcuts. */

import { bodyAt } from './physics.js';

export function makeInput(canvas, hooks) {
  const state = {
    tool: 'block',
    snap: true,
    mouse: { x: 0, y: 0, down: false, button: 0 },
    dragBody: null,
    dragOffset: { x: 0, y: 0 },
    dragStart: null,
    ropeFrom: null,
    placingAngle: 0,
  };

  function toWorld(e) {
    const r = canvas.getBoundingClientRect();
    const cx = (e.touches ? e.touches[0].clientX : e.clientX) - r.left;
    const cy = (e.touches ? e.touches[0].clientY : e.clientY) - r.top;
    return { x: (cx / r.width) * 1280, y: (cy / r.height) * 720 };
  }

  function snap(v) {
    return state.snap ? Math.round(v / 16) * 16 : v;
  }

  canvas.addEventListener('contextmenu', (e) => e.preventDefault());

  // Double-click deletes the part under the cursor, whatever tool is armed.
  canvas.addEventListener('dblclick', (e) => {
    const p = toWorld(e);
    hooks.eraseAt(p.x, p.y);
  });

  canvas.addEventListener('pointerdown', (e) => {
    const p = toWorld(e);
    state.mouse.down = true;
    state.mouse.button = e.button;
    state.mouse.x = p.x; state.mouse.y = p.y;
    canvas.setPointerCapture(e.pointerId);
    // Rope: armed tool, click body A then body B — no dragging involved.
    if (state.tool === 'rope') {
      const b = bodyAt(hooks.bodies(), p.x, p.y);
      if (b) {
        if (!state.ropeFrom) { state.ropeFrom = b; hooks.toast('Rope: now click a second part'); }
        else if (b !== state.ropeFrom) { hooks.addRope(state.ropeFrom, b); state.ropeFrom = null; }
      }
      return;
    }
    if (state.tool === 'erase') {
      hooks.eraseAt(p.x, p.y);
      return;
    }
    const hit = bodyAt(hooks.bodies(), p.x, p.y);
    if (hit && state.tool !== 'bomb') {
      // Grab an existing part and shove it.
      state.dragBody = hit;
      state.dragOffset = { x: hit.x - p.x, y: hit.y - p.y };
      state.dragStart = { x: p.x, y: p.y };
      return;
    }
    state.dragStart = { x: p.x, y: p.y };
    state.placingAngle = 0;
  });

  canvas.addEventListener('pointermove', (e) => {
    const p = toWorld(e);
    state.mouse.x = p.x; state.mouse.y = p.y;
    if (state.dragBody) {
      const b = state.dragBody;
      const tx = snap(p.x + state.dragOffset.x), ty = snap(p.y + state.dragOffset.y);
      // Spring the body toward the cursor: a shove, not a teleport.
      b.vx += (tx - b.x) * 0.35;
      b.vy += (ty - b.y) * 0.35;
      b.vx *= 0.82; b.vy *= 0.82;
      b.angVel *= 0.8;
      return;
    }
    if (state.mouse.down && state.dragStart && state.tool === 'plank') {
      // Drag out a plank: angle follows the drag direction.
      state.placingAngle = Math.atan2(p.y - state.dragStart.y, p.x - state.dragStart.x);
      hooks.previewPlank(state.dragStart.x, state.dragStart.y, state.placingAngle);
    }
  });

  function endPointer(e) {
    const p = toWorld(e);
    state.mouse.down = false;
    if (state.dragBody) { state.dragBody = null; state.dragStart = null; return; }
    if (!state.dragStart) return;
    const moved = Math.hypot(p.x - state.dragStart.x, p.y - state.dragStart.y);
    if (state.tool === 'plank' && moved > 30) {
      hooks.place('plank', state.dragStart.x, state.dragStart.y, state.placingAngle);
    } else if (state.tool !== 'erase' && state.tool !== 'rope') {
      hooks.place(state.tool, snap(p.x), snap(p.y), 0);
    }
    hooks.clearPreview();
    state.dragStart = null;
  }
  canvas.addEventListener('pointerup', endPointer);
  canvas.addEventListener('pointercancel', () => {
    state.mouse.down = false; state.dragBody = null; state.dragStart = null;
    hooks.clearPreview();
  });

  window.addEventListener('keydown', (e) => {
    if (e.target && (e.target.tagName === 'INPUT' || e.target.tagName === 'TEXTAREA')) return;
    const k = e.key.toLowerCase();
    const map = { b: 'block', p: 'plank', o: 'ball', w: 'wheel', r: 'rope', x: 'bomb' };
    if (map[k]) { hooks.setTool(map[k]); e.preventDefault(); }
    else if (k === ' ') { hooks.togglePause(); e.preventDefault(); }
    else if (k === 's') { hooks.toggleSlow(); }
    else if (k === 'l') { hooks.launch(); }
    else if (k === 'c') { hooks.reset(); }
    else if (k === 'delete' || k === 'backspace') { hooks.setTool('erase'); }
    else if (k === 'g') { hooks.toggleSnap(); }
  });

  return state;
}

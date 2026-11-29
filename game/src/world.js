/* Crashyard world — static scenery, spawn helpers, challenge setups and
 * scoring. The yard is 1280x720 world units; the ground is a static body. */

import { makeBody, makeJoint, newWorld } from './physics.js';

export const WORLD_W = 1280;
export const WORLD_H = 720;
export const GROUND_Y = 648;

export const MATERIALS = {
  wood:   { color: '#c98f4e', dark: '#8a5a26', density: 1.0, restitution: 0.1, friction: 0.55 },
  plank:  { color: '#d9a75f', dark: '#9c6f31', density: 0.8, restitution: 0.1, friction: 0.5 },
  steel:  { color: '#8fa3b5', dark: '#4d6478', density: 2.6, restitution: 0.25, friction: 0.3 },
  crate:  { color: '#e0a83c', dark: '#9c7414', density: 0.9, restitution: 0.08, friction: 0.6 },
  target: { color: '#e4572e', dark: '#8f2f14', density: 0.9, restitution: 0.1, friction: 0.5 },
  stone:  { color: '#9aa5ad', dark: '#5d6b75', density: 2.0, restitution: 0.05, friction: 0.7 },
  wheel:  { color: '#33393f', dark: '#14181b', density: 1.4, restitution: 0.3, friction: 0.9 },
  barrel: { color: '#c0392b', dark: '#7b241c', density: 1.1, restitution: 0.2, friction: 0.5 },
  cart:   { color: '#2e86c1', dark: '#1a5276', density: 1.2, restitution: 0.15, friction: 0.4 },
};

function groundBody(world) {
  const g = makeBody({
    kind: 'box', x: WORLD_W / 2, y: GROUND_Y + 36, w: WORLD_W * 2, h: 72,
    static: true, material: 'stone', color: '#6b7c5e', label: 'ground',
  });
  world.bodies.push(g);
  return g;
}

function platform(world, x, y, w) {
  const p = makeBody({
    kind: 'box', x, y, w, h: 18, static: true,
    material: 'stone', color: '#7d8b96', label: 'platform',
  });
  world.bodies.push(p);
  return p;
}

function flagPole(world, x, y) {
  const pole = makeBody({
    kind: 'box', x, y: y - 40, w: 8, h: 80, static: true,
    material: 'steel', color: '#5d6d7e', label: 'flagpole',
  });
  const flag = makeBody({
    kind: 'box', x: x + 22, y: y - 66, w: 40, h: 26, static: true,
    material: 'target', color: '#2ecc71', label: 'flag', flag: true,
  });
  world.bodies.push(pole, flag);
  return flag;
}

export function spawnPart(world, tool, x, y, angle = 0) {
  const m = MATERIALS;
  let b = null;
  if (tool === 'block') {
    b = makeBody({ kind: 'box', x, y, w: 52, h: 52, angle, ...m.wood, material: 'wood' });
  } else if (tool === 'plank') {
    b = makeBody({ kind: 'box', x, y, w: 132, h: 16, angle, ...m.plank, material: 'plank' });
  } else if (tool === 'ball') {
    b = makeBody({ kind: 'circle', x, y, r: 24, ...m.steel, material: 'steel' });
  } else if (tool === 'wheel') {
    b = makeBody({ kind: 'circle', x, y, r: 30, ...m.wheel, material: 'wheel', wheel: true, friction: 0.9 });
  } else if (tool === 'bomb') {
    b = makeBody({ kind: 'circle', x, y, r: 22, ...m.barrel, material: 'barrel', barrel: true });
  } else if (tool === 'crate') {
    b = makeBody({ kind: 'box', x, y, w: 46, h: 46, angle, ...m.crate, material: 'crate' });
  } else if (tool === 'target') {
    b = makeBody({ kind: 'box', x, y, w: 46, h: 46, angle, ...m.target, material: 'target', target: true });
  }
  if (b) world.bodies.push(b);
  return b;
}

export function spawnCart(world, x, y) {
  // The cart is ONE physics body: a box whose bottom edge is the wheels'
  // contact line. The wheels are drawn, not simulated — axle joints between
  // separate wheel bodies fought the rolling friction and spun the cart
  // (measured: angle -15 rad in 3 s). The renderer draws the body in the
  // top 34 px of the 56 px box and the wheels at the bottom corners.
  const cart = makeBody({
    kind: 'box', x, y, w: 86, h: 56, friction: 0.25,
    ...MATERIALS.cart, material: 'cart', cart: true, stable: true,
  });
  world.bodies.push(cart);
  return { cart };
}

export function spawnWreckingBall(world) {
  // A crane arm at the top-left, a rope, and a heavy steel ball.
  const anchor = makeBody({
    kind: 'box', x: 150, y: 60, w: 90, h: 22, static: true,
    material: 'steel', color: '#5d6d7e', label: 'crane',
  });
  const ball = makeBody({
    kind: 'circle', x: 150, y: 260, r: 34, ...MATERIALS.steel, material: 'steel',
    wrecker: true,
  });
  ball.vx = 420; // swung in with momentum so the smash starts at once
  world.bodies.push(anchor, ball);
  world.joints.push(makeJoint(anchor, ball, 40, 0, 0, -30, {
    rest: 200, stiffness: 1, breakForce: 6000,
  }));
  return ball;
}

export function explode(world, barrel, events) {
  // A barrel going off: shove everything nearby, spawn sparks, remove it.
  const R = 190, POWER = 1500;
  for (const b of world.bodies) {
    if (b.static || b === barrel) continue;
    const dx = b.x - barrel.x, dy = b.y - barrel.y;
    const d = Math.hypot(dx, dy) || 1;
    if (d < R) {
      const f = (1 - d / R) * POWER * b.invMass;
      b.vx += (dx / d) * f; b.vy += (dy / d) * f - 120;
      b.angVel += (Math.random() - 0.5) * 14;
      b.hitFlash = 1;
    }
  }
  barrel.dead = true;
  if (events) events.push({ type: 'boom', x: barrel.x, y: barrel.y, power: 900 });
}

/* ---------------- challenges ---------------- */

export function setupChallenge(world, name) {
  world.bodies = [];
  world.joints = [];
  groundBody(world);
  const s = { name, targets: [], total: 0, done: false, message: '' };

  if (name === 'demolition') {
    // A tower of crates and blocks on a platform, three red targets on top.
    platform(world, 900, 520, 340);
    const baseY = 520;
    for (let row = 0; row < 3; row++) {
      for (let i = 0; i < 3 - row; i++) {
        const x = 820 + i * 56 + row * 28;
        const y = baseY - 26 - row * 52;
        const b = spawnPart(world, row === 2 ? 'target' : 'crate', x, y);
        if (b && b.target) s.targets.push(b);
      }
    }
    // A leaning plank tower beside it for good measure.
    spawnPart(world, 'plank', 700, 560, 0.5);
    spawnPart(world, 'plank', 700, 500, -0.5);
    spawnWreckingBall(world);
    s.total = s.targets.length;
    s.message = 'Knock every red target crate off the platform!';
  } else if (name === 'bridge') {
    // A canyon in the middle: two cliffs, a gap, a cart and a flag.
    const left = makeBody({ kind: 'box', x: 260, y: GROUND_Y - 40, w: 520, h: 150, static: true, material: 'stone', color: '#7d8b96', label: 'cliff' });
    const right = makeBody({ kind: 'box', x: 1020, y: GROUND_Y - 40, w: 520, h: 150, static: true, material: 'stone', color: '#7d8b96', label: 'cliff' });
    world.bodies.push(left, right);
    flagPole(world, 1120, GROUND_Y - 115);
    // Cart rests exactly on the cliff top (56 px body, bottom at y=533).
    spawnCart(world, 180, GROUND_Y - 143);
    // Starter planks stacked at the far left, clear of the cart (cart spans x 137+).
    spawnPart(world, 'plank', 60, GROUND_Y - 130, 0);
    spawnPart(world, 'plank', 60, GROUND_Y - 160, 0.12);
    s.message = 'Bridge the gap with planks and rope, then roll the cart to the green flag!';
  } else if (name === 'flight') {
    // A cliff on the left, a landing pad far right, a ramp kit.
    const cliff = makeBody({ kind: 'box', x: 180, y: GROUND_Y - 60, w: 360, h: 190, static: true, material: 'stone', color: '#7d8b96', label: 'cliff' });
    world.bodies.push(cliff);
    const pad = platform(world, 1080, GROUND_Y - 30, 220);
    pad.color = '#2ecc71';
    flagPole(world, 1080, GROUND_Y - 30);
    spawnCart(world, 180, GROUND_Y - 183);
    spawnPart(world, 'plank', 300, GROUND_Y - 190, -0.45);
    spawnPart(world, 'plank', 380, GROUND_Y - 170, -0.3);
    s.message = 'Build a launch ramp, give the cart a push and land it on the green pad!';
  } else {
    // Free play: a starter tower + ramp so the yard never looks empty.
    buildDemoTower(world);
    s.message = 'Free play — build anything, then smash it.';
  }
  return s;
}

export function buildDemoTower(world) {
  // A chunky tower of crates with a red target crown, a plank ramp and balls.
  const baseY = GROUND_Y;
  for (let row = 0; row < 4; row++) {
    const n = 4 - row;
    for (let i = 0; i < n; i++) {
      const x = 760 + i * 54 + row * 27;
      const y = baseY - 24 - row * 50;
      spawnPart(world, row === 3 ? 'target' : 'crate', x, y);
    }
  }
  spawnPart(world, 'plank', 620, 560, -0.6);
  spawnPart(world, 'plank', 620, 500, 0.6);
  spawnPart(world, 'ball', 520, 480);
  spawnPart(world, 'ball', 560, 420);
  spawnPart(world, 'wheel', 420, 600);
  spawnPart(world, 'bomb', 980, 600);
  return world;
}

/* Score: targets knocked off their perch + barrels popped + distance driven. */
export function scoreState(world, challenge) {
  let knocked = 0;
  for (const t of challenge.targets || []) {
    if (t.dead || t.y > GROUND_Y - 60 || Math.abs(t.x - 900) > 260) knocked++;
  }
  const parts = world.bodies.filter((b) => !b.static).length;
  return { knocked, total: challenge.total || 0, parts };
}

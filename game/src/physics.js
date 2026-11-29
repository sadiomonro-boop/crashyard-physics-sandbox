/* Crashyard physics engine — original impulse solver, written for this game.
 * Bodies: circles, boxes and planks (boxes with a long side). Joints: distance
 * constraints between anchor points, with a break force. Solver: substeps,
 * sequential impulses, positional correction, friction + restitution. */

export const GRAVITY = 980; // px / s^2, downward

let nextBodyId = 1;
let nextJointId = 1;

export function makeBody(opts) {
  const b = {
    id: nextBodyId++,
    kind: opts.kind || 'box', // 'circle' | 'box'
    x: opts.x || 0, y: opts.y || 0,
    vx: opts.vx || 0, vy: opts.vy || 0,
    angle: opts.angle || 0, angVel: opts.angVel || 0,
    w: opts.w || 40, h: opts.h || 40, r: opts.r || 20,
    density: opts.density || 1,
    restitution: opts.restitution ?? 0.15,
    friction: opts.friction ?? 0.45,
    static: !!opts.static,
    material: opts.material || 'wood',
    color: opts.color || '#c98f4e',
    label: opts.label || '',
    target: !!opts.target, // a knock-down target crate
    cart: !!opts.cart, // the bridge/flight cart
    flag: !!opts.flag,
    barrel: !!opts.barrel,
    wheel: !!opts.wheel,
    wrecker: !!opts.wrecker, // the crane's wrecking ball (launch reuses it)
    stable: !!opts.stable, // self-righting vehicle: damps spin, eases to level
    group: opts.group || 0, // bodies sharing a group never collide (cart + wheels)
    dead: false,
    sleep: 0,
    hitFlash: 0,
  };
  const area = b.kind === 'circle' ? Math.PI * b.r * b.r : b.w * b.h;
  b.mass = b.static ? Infinity : area * b.density * 0.0012;
  b.invMass = b.static ? 0 : 1 / b.mass;
  // Moment of inertia: circle 0.5*m*r^2, box m*(w^2+h^2)/12.
  const inertia = b.kind === 'circle'
    ? 0.5 * b.mass * b.r * b.r
    : b.mass * (b.w * b.w + b.h * b.h) / 12;
  b.inertia = b.static ? Infinity : inertia;
  b.invInertia = b.static ? 0 : 1 / inertia;
  return b;
}

export function makeJoint(a, b, ax, ay, bx, by, opts = {}) {
  return {
    id: nextJointId++,
    a, b,
    ax, ay, bx, by, // local anchor offsets
    rest: opts.rest ?? Math.hypot((b.x + bx) - (a.x + ax), (b.y + by) - (a.y + ay)),
    stiffness: opts.stiffness ?? 0.9,
    breakForce: opts.breakForce ?? 900,
    broken: false,
    strain: 0,
  };
}

function rotate(px, py, cos, sin) {
  return [px * cos - py * sin, px * sin + py * cos];
}

export function bodyPoint(b, lx, ly) {
  const c = Math.cos(b.angle), s = Math.sin(b.angle);
  const [rx, ry] = rotate(lx, ly, c, s);
  return [b.x + rx, b.y + ry];
}

export function bodyCorners(b) {
  const hw = b.w / 2, hh = b.h / 2;
  return [
    bodyPoint(b, -hw, -hh), bodyPoint(b, hw, -hh),
    bodyPoint(b, hw, hh), bodyPoint(b, -hw, hh),
  ];
}

function projectOnto(points, ax, ay) {
  let mn = Infinity, mx = -Infinity;
  for (const [px, py] of points) {
    const d = px * ax + py * ay;
    if (d < mn) mn = d;
    if (d > mx) mx = d;
  }
  return [mn, mx];
}

function axesOf(b) {
  const c = Math.cos(b.angle), s = Math.sin(b.angle);
  return [[c, s], [-s, c]];
}

/* SAT test for two boxes. Returns {nx, ny, depth, px, py} or null.
 * The contact point is the average of the clipped incident-face points, so a
 * small box landing on a huge surface gets its impulse under its own centre
 * instead of at the midpoint between the two centres (which would spin it). */
function boxBox(a, b) {
  const ca = bodyCorners(a), cb = bodyCorners(b);
  const axes = [...axesOf(a), ...axesOf(b)];
  let bestDepth = Infinity, bestAxis = null;
  for (const [ax, ay] of axes) {
    const [mnA, mxA] = projectOnto(ca, ax, ay);
    const [mnB, mxB] = projectOnto(cb, ax, ay);
    const overlap = Math.min(mxA, mxB) - Math.max(mnA, mnB);
    if (overlap <= 0) return null;
    if (overlap < bestDepth) { bestDepth = overlap; bestAxis = [ax, ay]; }
  }
  // Face the normal from a toward b.
  let [nx, ny] = bestAxis;
  if ((b.x - a.x) * nx + (b.y - a.y) * ny < 0) { nx = -nx; ny = -ny; }
  const pt = boxContactPoint(a, b, nx, ny);
  return { nx, ny, depth: bestDepth, px: pt[0], py: pt[1] };
}

function faceCorners(corners, fx, fy) {
  let best = -Infinity;
  for (const [px, py] of corners) best = Math.max(best, px * fx + py * fy);
  return corners.filter(([px, py]) => px * fx + py * fy > best - 0.01);
}

/* Clip segment [p1, p2] to the slab |dot(p - c0, t)| <= half. */
function clipSegment(p1, p2, c0, tx, ty, half) {
  const d1 = (p1[0] - c0[0]) * tx + (p1[1] - c0[1]) * ty;
  const d2 = (p2[0] - c0[0]) * tx + (p2[1] - c0[1]) * ty;
  const out = [];
  if (d1 <= half) out.push(p1);
  if (d1 <= half !== d2 <= half) {
    const f = (half - d1) / (d2 - d1 || 1);
    out.push([p1[0] + (p2[0] - p1[0]) * f, p1[1] + (p2[1] - p1[1]) * f]);
  }
  if (d2 <= half) out.push(p2);
  // Second plane: dot >= -half.
  const kept = [];
  for (const p of out) {
    const d = (p[0] - c0[0]) * tx + (p[1] - c0[1]) * ty;
    if (d >= -half) kept.push(p);
  }
  if (out.length === 2) {
    const dd1 = (out[0][0] - c0[0]) * tx + (out[0][1] - c0[1]) * ty;
    const dd2 = (out[1][0] - c0[0]) * tx + (out[1][1] - c0[1]) * ty;
    if (dd1 >= -half !== dd2 >= -half) {
      const f = (-half - dd1) / (dd2 - dd1 || 1);
      kept.push([out[0][0] + (out[1][0] - out[0][0]) * f, out[0][1] + (out[1][1] - out[0][1]) * f]);
    }
  }
  return kept;
}

function boxContactPoint(a, b, nx, ny) {
  // Reference body: the one whose face is most parallel to the normal.
  const align = (body) => {
    const [u, v] = axesOf(body);
    return Math.max(Math.abs(u[0] * nx + u[1] * ny), Math.abs(v[0] * nx + v[1] * ny));
  };
  const refIsA = align(a) >= align(b);
  const ref = refIsA ? a : b;
  const inc = refIsA ? b : a;
  const refN = refIsA ? [nx, ny] : [-nx, -ny];
  const incN = [-refN[0], -refN[1]];
  const refCorners = bodyCorners(ref), incCorners = bodyCorners(inc);
  const refFace = faceCorners(refCorners, refN[0], refN[1]);
  const incFace = faceCorners(incCorners, incN[0], incN[1]);
  if (refFace.length < 2 || incFace.length < 2) return [(a.x + b.x) / 2, (a.y + b.y) / 2];
  const c0 = [(refFace[0][0] + refFace[1][0]) / 2, (refFace[0][1] + refFace[1][1]) / 2];
  const tx = -refN[1], ty = refN[0];
  const half = Math.abs((refFace[0][0] - c0[0]) * tx + (refFace[0][1] - c0[1]) * ty);
  const clipped = clipSegment(incFace[0], incFace[1], c0, tx, ty, half);
  if (clipped.length === 0) return [(a.x + b.x) / 2, (a.y + b.y) / 2];
  // Average the clipped points, projected onto the reference face: one
  // contact point under the middle of the contact face. A flat landing then
  // pushes straight through the centre of mass (no phantom spin), while a
  // corner landing still gets its single corner point and tips correctly.
  let px = 0, py = 0;
  for (const p of clipped) {
    const d = (p[0] - c0[0]) * refN[0] + (p[1] - c0[1]) * refN[1];
    px += p[0] - refN[0] * d; py += p[1] - refN[1] * d;
  }
  return [px / clipped.length, py / clipped.length];
}

/* Circle vs box: closest point on the box to the circle centre, in box space. */
function circleBox(circle, box) {
  const c = Math.cos(-box.angle), s = Math.sin(-box.angle);
  const dx = circle.x - box.x, dy = circle.y - box.y;
  const lx = dx * c - dy * s, ly = dx * s + dy * c;
  const qx = Math.max(-box.w / 2, Math.min(box.w / 2, lx));
  const qy = Math.max(-box.h / 2, Math.min(box.h / 2, ly));
  const ddx = lx - qx, ddy = ly - qy;
  const d2 = ddx * ddx + ddy * ddy;
  if (d2 > circle.r * circle.r) return null;
  // Contact point: the closest point on the box, in world coordinates.
  const bc0 = Math.cos(box.angle), bs0 = Math.sin(box.angle);
  const px = box.x + qx * bc0 - qy * bs0, py = box.y + qx * bs0 + qy * bc0;
  let nx, ny, depth;
  if (d2 > 0.0001) {
    const d = Math.sqrt(d2);
    const bc = Math.cos(box.angle), bs = Math.sin(box.angle);
    nx = (ddx * bc - ddy * bs) / d; ny = (ddx * bs + ddy * bc) / d;
    depth = circle.r - d;
  } else {
    // Centre inside the box: push out along the smallest penetration axis.
    const px2 = box.w / 2 - Math.abs(lx), py2 = box.h / 2 - Math.abs(ly);
    const bc = Math.cos(box.angle), bs = Math.sin(box.angle);
    if (px2 < py2) { nx = (lx < 0 ? -1 : 1) * bc; ny = (lx < 0 ? -1 : 1) * bs; depth = circle.r + px2; }
    else { nx = (ly < 0 ? -1 : 1) * -bs; ny = (ly < 0 ? -1 : 1) * bc; depth = circle.r + py2; }
  }
  return { nx, ny, depth, px, py };
}

function circleCircle(a, b) {
  const dx = b.x - a.x, dy = b.y - a.y;
  const d = Math.hypot(dx, dy), min = a.r + b.r;
  if (d >= min || d === 0) return null;
  const nx = dx / d, ny = dy / d;
  return { nx, ny, depth: min - d, px: a.x + nx * a.r, py: a.y + ny * a.r };
}

export function collide(a, b) {
  if (a.static && b.static) return null;
  if (a.kind === 'circle' && b.kind === 'circle') return circleCircle(a, b);
  if (a.kind === 'circle') { const c = circleBox(a, b); return c ? { nx: -c.nx, ny: -c.ny, depth: c.depth, px: c.px, py: c.py } : null; }
  if (b.kind === 'circle') return circleBox(b, a);
  return boxBox(a, b);
}

function applyImpulse(b, ix, iy, px, py) {
  if (b.static) return;
  b.vx += ix * b.invMass;
  b.vy += iy * b.invMass;
  const rx = px - b.x, ry = py - b.y;
  b.angVel += b.invInertia * (rx * iy - ry * ix);
}

function pointVelocity(b, px, py) {
  const rx = px - b.x, ry = py - b.y;
  return [b.vx - b.angVel * ry, b.vy + b.angVel * rx];
}

function resolveImpulse(a, b, col, applyRestitution, events) {
  const { nx, ny } = col;
  // One impulse at the contact point (the middle of the contact face for a
  // flat landing, the touching corner for a tilted one). The solver calls
  // this several times per substep; each pass recomputes the relative
  // velocity, so the contact converges instead of leaving the body falling.
  const px = col.px ?? (a.x + b.x) / 2, py = col.py ?? (a.y + b.y) / 2;
  const [vax, vay] = pointVelocity(a, px, py);
  const [vbx, vby] = pointVelocity(b, px, py);
  const rvx = vbx - vax, rvy = vby - vay;
  const vn = rvx * nx + rvy * ny;
  const ra = [px - a.x, py - a.y], rb = [px - b.x, py - b.y];
  const raCn = ra[0] * ny - ra[1] * nx, rbCn = rb[0] * ny - rb[1] * nx;
  const effMass = a.invMass + b.invMass + raCn * raCn * a.invInertia + rbCn * rbCn * b.invInertia;
  if (effMass === 0) return { hitPower: 0, hitX: px, hitY: py, a, b };
  let hitPower = 0;
  if (vn < 0) {
    // Restitution only on the first pass, or the bounce feeds itself.
    const rest = applyRestitution ? Math.max(a.restitution, b.restitution) : 0;
    const jn = -(1 + rest) * vn / effMass;
    applyImpulse(a, -jn * nx, -jn * ny, px, py);
    applyImpulse(b, jn * nx, jn * ny, px, py);
    hitPower = -vn;
    // Friction along the tangent, from the post-impulse velocities.
    const tx = -ny, ty = nx;
    const [vax2, vay2] = pointVelocity(a, px, py);
    const [vbx2, vby2] = pointVelocity(b, px, py);
    const vt = (vbx2 - vax2) * tx + (vby2 - vay2) * ty;
    const raCt = ra[0] * ty - ra[1] * tx, rbCt = rb[0] * ty - rb[1] * tx;
    const effT = a.invMass + b.invMass + raCt * raCt * a.invInertia + rbCt * rbCt * b.invInertia;
    const mu = Math.sqrt(a.friction * b.friction);
    let jt = -vt / effT;
    jt = Math.max(-mu * jn, Math.min(mu * jn, jt));
    applyImpulse(a, -jt * tx, -jt * ty, px, py);
    applyImpulse(b, jt * tx, jt * ty, px, py);
  }
  return { hitPower, hitX: px, hitY: py, a, b };
}

function resolvePosition(a, b, col) {
  const { nx, ny, depth } = col;
  // Positional correction (Baumgarte-lite, split by inverse mass).
  const percent = 0.6, slop = 0.5;
  const corr = Math.max(depth - slop, 0) * percent / (a.invMass + b.invMass || 1);
  if (!a.static) { a.x -= nx * corr * a.invMass; a.y -= ny * corr * a.invMass; }
  if (!b.static) { b.x += nx * corr * b.invMass; b.y += ny * corr * b.invMass; }
}

function solveJoint(j, events) {
  if (j.broken) return;
  const [ax, ay] = bodyPoint(j.a, j.ax, j.ay);
  const [bx, by] = bodyPoint(j.b, j.bx, j.by);
  if (j.rest === 0) {
    // Pin joint (cart axle): glue b's centre to a's anchor point, hard.
    // Only the centre is pinned, so b still spins freely around it.
    const dx = ax - j.b.x, dy = ay - j.b.y;
    const total = j.a.invMass + j.b.invMass || 1;
    // Split by inverse mass: the lighter body moves most of the way.
    if (!j.b.static) { j.b.x += dx * (j.b.invMass / total); j.b.y += dy * (j.b.invMass / total); }
    if (!j.a.static) { j.a.x -= dx * (j.a.invMass / total); j.a.y -= dy * (j.a.invMass / total); }
    const [vax, vay] = pointVelocity(j.a, ax, ay);
    if (!j.b.static) { j.b.vx += (vax - j.b.vx) * 0.5; j.b.vy += (vay - j.b.vy) * 0.5; }
    return;
  }
  let dx = bx - ax, dy = by - ay;
  const dist = Math.hypot(dx, dy) || 0.0001;
  const diff = dist - j.rest;
  j.strain = Math.abs(diff);
  // Snap when stretched far past the break force.
  if (Math.abs(diff) > j.breakForce * 0.02) {
    j.broken = true;
    if (events) events.push({ type: 'snap', x: (ax + bx) / 2, y: (ay + by) / 2, power: 300 });
    return;
  }
  dx /= dist; dy /= dist;
  const k = j.stiffness * 0.5;
  const corr = diff * k;
  const total = j.a.invMass + j.b.invMass || 1;
  if (!j.a.static) { j.a.x += dx * corr * (j.a.invMass / total); j.a.y += dy * corr * (j.a.invMass / total); }
  if (!j.b.static) { j.b.x -= dx * corr * (j.b.invMass / total); j.b.y -= dy * corr * (j.b.invMass / total); }
  // Damp the relative velocity along the rope so it does not jitter.
  const [vax, vay] = pointVelocity(j.a, ax, ay);
  const [vbx, vby] = pointVelocity(j.b, bx, by);
  const rel = (vbx - vax) * dx + (vby - vay) * dy;
  const damp = rel * 0.12;
  applyImpulse(j.a, dx * damp, dy * damp, ax, ay);
  applyImpulse(j.b, -dx * damp, -dy * damp, bx, by);
}

export function stepWorld(world, dt, events) {
  const sub = 3;
  const h = dt / sub;
  for (let s = 0; s < sub; s++) {
    for (const b of world.bodies) {
      if (b.static || b.dead) continue;
      b.vy += GRAVITY * world.gravityScale * h;
      // Mild air drag so chaos settles instead of bouncing forever.
      b.vx *= (1 - 0.02 * h); b.vy *= (1 - 0.01 * h);
      b.angVel *= (1 - 0.08 * h);
      b.x += b.vx * h; b.y += b.vy * h;
      b.angle += b.angVel * h;
      // Self-righting vehicles (the cart): a sliding box on a flat surface
      // can flip its SAT axis and bounce off its own corner, so the cart
      // damps its spin and eases back to level instead of tumbling.
      if (b.stable) {
        b.angVel *= Math.pow(0.02, h);
        b.angle *= Math.pow(0.05, h);
      }
      if (b.hitFlash > 0) b.hitFlash -= h * 3;
    }
    // Gather this substep's contacts, then solve them with several velocity
    // iterations: one pass leaves a long plank or a wide cart still falling,
    // because a corner contact's effective mass is several times the body's
    // own inverse mass. Iterating converges the contact velocities to zero.
    const contacts = [];
    for (let i = 0; i < world.bodies.length; i++) {
      for (let k = i + 1; k < world.bodies.length; k++) {
        const a = world.bodies[i], b = world.bodies[k];
        if (a.dead || b.dead) continue;
        // Same vehicle group (a cart and its own wheels) never collides.
        if (a.group && a.group === b.group) continue;
        // Broad phase: skip pairs far apart.
        const dx = b.x - a.x, dy = b.y - a.y;
        const reach = (a.kind === 'circle' ? a.r : Math.hypot(a.w, a.h) / 2)
          + (b.kind === 'circle' ? b.r : Math.hypot(b.w, b.h) / 2);
        if (dx * dx + dy * dy > reach * reach) continue;
        const col = collide(a, b);
        if (col) contacts.push({ a, b, col });
      }
    }
    for (let iter = 0; iter < 10; iter++) {
      for (const c of contacts) {
        const hit = resolveImpulse(c.a, c.b, c.col, iter === 0, events);
        if (iter === 0 && hit.hitPower > 260 && events) {
          events.push({ type: 'impact', x: hit.hitX, y: hit.hitY, power: hit.hitPower, a: hit.a, b: hit.b });
        }
      }
    }
    for (const c of contacts) resolvePosition(c.a, c.b, c.col);
    for (const j of world.joints) solveJoint(j, events);
    // Keep bodies inside the yard; floor and walls are hard bounds.
    for (const b of world.bodies) {
      if (b.static || b.dead) continue;
      const rad = b.kind === 'circle' ? b.r : Math.hypot(b.w, b.h) / 2;
      if (b.y > world.height - rad * 0.4 && Math.abs(b.vy) < 4) { b.sleep += h; }
      else b.sleep = 0;
      if (b.x < rad) { b.x = rad; if (b.vx < 0) b.vx *= -0.4; }
      if (b.x > world.width - rad) { b.x = world.width - rad; if (b.vx > 0) b.vx *= -0.4; }
      if (b.y < rad) { b.y = rad; if (b.vy < 0) b.vy *= -0.4; }
      if (b.y > world.height + 400) b.dead = true; // fell out of the world
    }
  }
  world.bodies = world.bodies.filter((b) => !b.dead);
  world.joints = world.joints.filter((j) => !j.broken && !j.a.dead && !j.b.dead);
}

export function newWorld(width, height) {
  return {
    width, height,
    bodies: [], joints: [],
    gravityScale: 1,
    time: 0,
  };
}

/* Distance from a point to a body (for picking / erasing). */
export function bodyAt(bodies, x, y) {
  for (let i = bodies.length - 1; i >= 0; i--) {
    const b = bodies[i];
    if (b.static) continue;
    if (b.kind === 'circle') {
      if (Math.hypot(x - b.x, y - b.y) <= b.r + 4) return b;
    } else {
      const c = Math.cos(-b.angle), s = Math.sin(-b.angle);
      const dx = x - b.x, dy = y - b.y;
      const lx = dx * c - dy * s, ly = dx * s + dy * c;
      if (Math.abs(lx) <= b.w / 2 + 4 && Math.abs(ly) <= b.h / 2 + 4) return b;
    }
  }
  return null;
}

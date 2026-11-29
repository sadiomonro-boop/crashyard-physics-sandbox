/* Crashyard challenges — the goal layer on top of free play. Each challenge
 * names its win condition, its hint text and how the score is counted, so the
 * HUD and the status panel never hard-code challenge logic. */

export const CHALLENGES = {
  demolition: {
    id: 'demolition',
    title: 'Knock-Down',
    par: 6, // par parts: clearing it with 6 or fewer placed parts is a clean win
    hint: 'Build a tower or aim the wrecking ball, then hit Launch.',
    winText: 'All targets knocked down!',
    goal: (s) => s.total > 0 && s.knocked >= s.total,
    progress: (s) => (s.total ? s.knocked / s.total : 0),
    score: (s) => 100 + Math.max(0, 60 - s.parts) * 5 + s.knocked * 50,
  },
  bridge: {
    id: 'bridge',
    title: 'Bridge the Gap',
    hint: 'Span the canyon with planks & rope, then roll the cart to the flag.',
    winText: 'The cart reached the flag!',
    goal: (s, world) => cartNearFlag(world),
    progress: (s, world) => cartProgress(world),
    score: (s) => 200 + Math.max(0, 40 - s.parts) * 5,
  },
  flight: {
    id: 'flight',
    title: 'Sky Launch',
    hint: 'Build a launch ramp, give the cart a push and land it on the pad.',
    winText: 'Landed on the far pad!',
    goal: (s, world) => cartOnPad(world),
    progress: (s, world) => cartProgress(world),
    score: (s) => 250 + Math.max(0, 40 - s.parts) * 5,
  },
  free: {
    id: 'free',
    title: 'Free Play',
    hint: 'No rules. Just build, break and rebuild.',
    winText: '',
    goal: () => false,
    progress: () => 0,
    score: (s) => s.knocked * 25,
  },
};

export function findCart(world) {
  return world.bodies.find((b) => b.cart);
}

export function findFlag(world) {
  return world.bodies.find((b) => b.flag);
}

/* Cart within 90px of the flag pole counts as arrived. */
export function cartNearFlag(world) {
  const cart = findCart(world), flag = findFlag(world);
  if (!cart || !flag) return false;
  return Math.hypot(cart.x - flag.x, cart.y - flag.y) < 110;
}

/* Cart resting on the green landing pad (right side, above the ground). */
export function cartOnPad(world) {
  const cart = findCart(world);
  if (!cart) return false;
  return cart.x > 980 && cart.x < 1190 && cart.y > 560 && cart.y < 640
    && Math.abs(cart.vx) < 60 && Math.abs(cart.vy) < 60;
}

/* 0..1 progress: how far the cart has travelled toward the flag. */
export function cartProgress(world) {
  const cart = findCart(world), flag = findFlag(world);
  if (!cart || !flag) return 0;
  const startX = 180, endX = flag.x;
  const p = (cart.x - startX) / Math.max(1, endX - startX);
  return Math.max(0, Math.min(1, p));
}

export function challengeTitle(id) {
  return (CHALLENGES[id] || CHALLENGES.free).title;
}

// The Kestrel system: seven worlds on fixed orbits around the star, each hiding
// one discovery. Planets move on their orbits; their positions are a pure
// function of the mission clock, so a given clock always shows the same sky.
// Gravity is what makes the game: every world pulls the ship, and a close pass
// bends the flight for free — the slingshot the whole route plan hangs on.

import { PLANETS, STAR, STATION } from './config.js';

export function createPlanets() {
  const worlds = PLANETS.map((def) => ({
    ...def,
    charted: false,
    // Current position, recomputed from the clock each step.
    x: 0,
    y: 0,
  }));

  /** Place every world at its orbit position for this mission clock. */
  function place(clock) {
    for (const world of worlds) {
      const angle = world.angle + (Math.PI * 2 * clock) / world.period;
      world.x = STAR.x + Math.cos(angle) * world.orbit;
      world.y = STAR.y + Math.sin(angle) * world.orbit;
    }
  }

  /** The home station rides Cinder's orbit, a little ahead of the planet. */
  function stationPosition(clock) {
    const first = worlds[0];
    const angle = first.angle + STATION.angleOffset + (Math.PI * 2 * clock) / first.period;
    return {
      x: STAR.x + Math.cos(angle) * STATION.orbit,
      y: STAR.y + Math.sin(angle) * STATION.orbit,
    };
  }

  /** The same, written into `out` instead of allocating (one call per step). */
  function stationPositionInto(clock, out) {
    const first = worlds[0];
    const angle = first.angle + STATION.angleOffset + (Math.PI * 2 * clock) / first.period;
    out.x = STAR.x + Math.cos(angle) * STATION.orbit;
    out.y = STAR.y + Math.sin(angle) * STATION.orbit;
    return out;
  }

  /**
   * Gravity acceleration on a point (px, py), as { ax, ay }. The star and every
   * world pull; the pull softens inside a body's own radius so a close pass
   * bends the ship hard without ever dividing by zero.
   */
  function gravityAt(px, py) {
    let ax = 0;
    let ay = 0;
    const pull = (cx, cy, strength, soften) => {
      const dx = cx - px;
      const dy = cy - py;
      const d2 = dx * dx + dy * dy + soften * soften;
      const d = Math.sqrt(d2);
      const a = strength / d2;
      ax += (a * dx) / d;
      ay += (a * dy) / d;
    };
    pull(STAR.x, STAR.y, STAR.gravity, STAR.softening);
    for (const world of worlds) pull(world.x, world.y, world.gravity, world.radius * 2);
    return { ax, ay };
  }

  /** The nearest uncharted world to a point, within range, or null. */
  function nearestUncharted(px, py, range) {
    let best = null;
    let bestD = range;
    for (const world of worlds) {
      if (world.charted) continue;
      const d = Math.hypot(world.x - px, world.y - py) - world.radius;
      if (d < bestD) {
        bestD = d;
        best = world;
      }
    }
    return best;
  }

  /** The world whose disc contains the point, or null. */
  function worldAt(px, py) {
    for (const world of worlds) {
      if (Math.hypot(world.x - px, world.y - py) <= world.radius) return world;
    }
    return null;
  }

  function chartedCount() {
    let n = 0;
    for (const world of worlds) if (world.charted) n += 1;
    return n;
  }

  function reset() {
    for (const world of worlds) world.charted = false;
    place(0);
  }

  place(0);
  return { worlds, place, stationPosition, stationPositionInto, gravityAt, nearestUncharted, worldAt, chartedCount, reset };
}

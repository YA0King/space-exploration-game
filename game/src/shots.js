// The screenshot scenes behind ?shot=cover|route|scan|return. Each one plays the
// real rules forward from a fresh world for a fixed script, steered by a simple
// autopilot (a velocity-target controller toward a stand-off point off each
// planet, a deadband so it coasts instead of burning fuel to hover, and a trip
// home to refuel when the tank runs low), so the frame is what a real game
// looks like and the same seed always gives the same frame. No scene is posed:
// the ship flies, scans, charts and refuels under the same rules a player does.

import { STAR, STEP } from './config.js';
import { SCREEN_OVER, SCREEN_PLAY, SCREEN_WIN } from './render.js';

const STAND_OFF = 120; // px off a planet's surface to hold station for a scan
const DEADBAND = 18; // velocity error below this: coast, save the fuel
const REFUEL_BELOW = 35; // fuel under this: go home and refuel
const REFUEL_UNTIL = 90;
const MAX_SECONDS = 300;

/** The point to hold off a planet: on the line from the planet to the ship, just outside its surface. */
function standOffPoint(ship, planet) {
  const dx = ship.x - planet.x;
  const dy = ship.y - planet.y;
  const d = Math.hypot(dx, dy) || 1;
  const stand = planet.radius + STAND_OFF;
  return { x: planet.x + (dx / d) * stand, y: planet.y + (dy / d) * stand };
}

/**
 * A gravity well pulls harder the closer you get, so a ship coasting toward
 * a body can be yanked in faster than the target-speed controller can brake.
 * This guard watches the nearest body — a planet, or the star itself, which
 * gets extra clearance because its pull reaches further. If the ship is
 * closing on it faster than the distance allows, it overrides the thrust
 * with a radial brake.
 */
function brakeIfClosing(ship, bodies) {
  let nearest = null;
  let nearestDist = Infinity;
  for (const b of bodies) {
    const d = Math.hypot(ship.x - b.x, ship.y - b.y) - b.radius - (b.margin || 0);
    if (d < nearestDist) { nearestDist = d; nearest = b; }
  }
  if (nearest === null || nearestDist > 220) return null;
  const dx = ship.x - nearest.x;
  const dy = ship.y - nearest.y;
  const d = Math.hypot(dx, dy) || 1;
  // Too close to the body at all: get out, whatever the velocity is. A slow
  // ship hovering inside a gravity well would otherwise drift in unnoticed.
  if (nearestDist < 30) return { x: dx / d, y: dy / d };
  // Component of velocity toward the body (positive = closing).
  const closing = -(ship.vx * dx + ship.vy * dy) / d;
  const safe = Math.max(15, nearestDist * 0.4);
  if (closing <= safe) return null;
  return { x: dx / d, y: dy / d };
}

/**
 * Where a planet will be when the ship gets there: the planets orbit, so
 * aiming at where one is now means chasing it forever. Lead it by the time
 * the ship needs to close the distance.
 */
function leadPoint(ship, planet) {
  const dx = planet.x - STAR.x;
  const dy = planet.y - STAR.y;
  const r = Math.hypot(dx, dy) || 1;
  const theta = Math.atan2(dy, dx);
  const omega = (Math.PI * 2) / planet.period;
  const pvx = -Math.sin(theta) * r * omega;
  const pvy = Math.cos(theta) * r * omega;
  const dist = Math.hypot(ship.x - planet.x, ship.y - planet.y);
  const lead = Math.min(3, dist / 120);
  return { x: planet.x + pvx * lead, y: planet.y + pvy * lead, radius: planet.radius };
}

/** Thrust toward a point, as a velocity-target controller with a deadband. */
function thrustToward(ship, point) {
  const dx = point.x - ship.x;
  const dy = point.y - ship.y;
  const dist = Math.hypot(dx, dy);
  if (dist < 1) return { x: 0, y: 0 };
  // Fly fast enough that gravity wells bend the path instead of capturing
  // the ship: a slow ship spirals in and never escapes.
  const desired = Math.min(260, Math.max(80, dist * 1.0));
  const dvx = (dx / dist) * desired - ship.vx;
  const dvy = (dy / dist) * desired - ship.vy;
  const err = Math.hypot(dvx, dvy);
  if (err < DEADBAND) return { x: 0, y: 0 };
  return { x: dvx / err, y: dvy / err };
}

const SHOTS = {
  // Mid-game, the cover: three worlds charted, the ship holding off the ringed
  // giant Aurelia with its discovery card up and the log full behind it.
  cover: { visit: ['Cinder', 'Thalassa', 'Aurelia'], settle: 1.2 },
  // A route decision: Thalassa charted, the ship mid-transit with a nav line
  // to Glacier and the fuel question open.
  route: { visit: ['Thalassa'], thenTarget: 'Glacier', transit: 6 },
  // A scan landing: the pulse ring still fading, the relic card up, the log
  // showing the find and the credit line.
  scan: { visit: ['Cinder', 'Glacier'], settle: 0.5 },
  // The whole survey: every world charted, the ship home at the station.
  return: { visit: ['Cinder', 'Thalassa', 'Aurelia', 'Glacier', 'Umbra', 'Ember', 'Halcyon'], settle: 0.5 },
};

/**
 * Set `world` to the named scene and return the screen to draw over it and the
 * best score to show. Any other name stages the cover.
 */
export function stageShot(name, world) {
  const spec = SHOTS[name] || SHOTS.cover;
  world.reset();
  const state = world.state;
  const byName = new Map(state.planets.map((p) => [p.name, p]));
  const queue = spec.visit.map((n) => byName.get(n));
  const lastTarget = queue[queue.length - 1];
  // Every body the brake guard watches: the planets, plus the star with extra
  // clearance because its pull reaches further than its visible disc.
  const bodies = [...state.planets, { x: STAR.x, y: STAR.y, radius: STAR.radius, margin: 24 }];
  let index = 0;
  let mode = 'tour';
  let settleTimer = spec.settle ?? 1;
  let transitTimer = spec.transit ?? 0;

  for (let step = 0; step < MAX_SECONDS / STEP; step += 1) {
    if (state.over) break;
    let thrust = { x: 0, y: 0 };
    let wantsScan = false;

    if (mode === 'tour' && state.ledger.fuel < REFUEL_BELOW && index < queue.length) mode = 'refuel';

    if (mode === 'refuel') {
      thrust = thrustToward(state.ship, state.stationPos);
      const brake = brakeIfClosing(state.ship, bodies);
      if (brake !== null) thrust = brake;
      if (state.docked && state.ledger.fuel >= REFUEL_UNTIL) mode = 'tour';
    } else if (mode === 'tour') {
      const target = queue[index];
      if (target === undefined) {
        if (spec.thenTarget) {
          mode = 'transit';
          world.setTarget(byName.get(spec.thenTarget));
        } else {
          mode = 'settle';
        }
      } else if (target.charted) {
        index += 1;
      } else {
        // Chase where the target will be, not where it is, and brake if a
        // gravity well is pulling the ship in too fast.
        thrust = thrustToward(state.ship, standOffPoint(state.ship, leadPoint(state.ship, target)));
        const brake = brakeIfClosing(state.ship, bodies);
        if (brake !== null) thrust = brake;
        // Fire only when the target is the nearest uncharted world in range:
        // the scanner locks the strongest signal, so a scan fired at the
        // wrong planet would chart the wrong world.
        const reach = Math.hypot(target.x - state.ship.x, target.y - state.ship.y) - target.radius;
        const locked = world.planets.nearestUncharted(state.ship.x, state.ship.y, state.ledger.scanRange);
        if (locked === target && reach < state.ledger.scanRange && !state.scanner.active && !state.scanner.done && state.ledger.scanCooldown <= 0) {
          wantsScan = true;
        }
      }
    } else if (mode === 'transit') {
      const target = byName.get(spec.thenTarget);
      thrust = thrustToward(state.ship, standOffPoint(state.ship, leadPoint(state.ship, target)));
      const brake = brakeIfClosing(state.ship, bodies);
      if (brake !== null) thrust = brake;
      transitTimer -= STEP;
      if (transitTimer <= 0) break;
    } else if (mode === 'settle') {
      // Hold station off the last world charted, so the frame keeps the ship
      // beside the discovery instead of drifting away from it.
      if (lastTarget !== undefined) {
        thrust = thrustToward(state.ship, standOffPoint(state.ship, leadPoint(state.ship, lastTarget)));
      }
      const brake = brakeIfClosing(state.ship, bodies);
      if (brake !== null) thrust = brake;
      settleTimer -= STEP;
      if (settleTimer <= 0) break;
    }

    world.step(STEP, thrust, wantsScan, false);
  }

  if (state.over) {
    return { screen: state.reason === 'charted' ? SCREEN_WIN : SCREEN_OVER, best: state.best };
  }
  return { screen: SCREEN_PLAY, best: state.best };
}

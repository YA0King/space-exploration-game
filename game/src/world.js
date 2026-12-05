// The world: the game's rules and state, with no drawing and no browser in it.
// The ship, the planets, the scanner, the ledger, the log and the meteors all
// meet here. step() advances one fixed step and returns what happened as bit
// flags, so the caller can react — a chime, a popup, a screen change — without
// the world knowing about screens or sound. Nothing here allocates after
// createWorld returns: meteors come from a fixed pool.

import { DAMAGE, FIELD, METEOR, PAR_TIME, PLANETS, RESOURCES, SHIP, STAR, STATION, STRANDED } from './config.js';
import { createRandom, range } from './random.js';
import { createPlanets } from './planets.js';
import { createShip } from './ship.js';
import { createLedger } from './fuel.js';
import { createScanner } from './scan.js';
import { createLog } from './log.js';

export const EVENT_SCAN = 1; // a scan resolved
export const EVENT_CHARTED = 2; // a world was charted
export const EVENT_HIT = 4; // the hull took damage
export const EVENT_WIN = 8; // every world charted
export const EVENT_OVER = 16; // destroyed or stranded
export const EVENT_REFUEL = 32; // docked and refuelling

export const REASON_DESTROYED = 'destroyed';
export const REASON_STRANDED = 'stranded';
export const REASON_CHARTED = 'charted';

function overlapsShip(ship, x, y, radius) {
  const dx = ship.x - x;
  const dy = ship.y - y;
  const reach = SHIP.radius + radius;
  return dx * dx + dy * dy < reach * reach;
}

export function createWorld(random) {
  const planets = createPlanets();
  const shipApi = createShip();
  const ledger = createLedger();
  const scanner = createScanner();
  const log = createLog();

  const meteors = [];
  for (let i = 0; i < METEOR.maxActive; i += 1) {
    meteors.push({ active: false, x: 0, y: 0, vx: 0, vy: 0, radius: 0, spin: 0, angle: 0 });
  }

  const state = {
    ship: shipApi.ship,
    planets: planets.worlds,
    meteors,
    ledger: ledger.state,
    scanner: scanner.scan,
    log: log.entries,
    clock: 0,
    score: 0,
    best: 0,
    over: false,
    reason: '',
    charted: 0,
    stationPos: { x: 0, y: 0 },
    strandedTimer: 0,
    meteorTimer: METEOR.interval,
    popup: null, // the discovery card the renderer shows, or null
    popupTimer: 0,
    target: null, // the world the player clicked as a nav target
    docked: false,
  };

  function reset() {
    planets.reset();
    ledger.reset();
    scanner.reset();
    log.clear();
    for (const meteor of meteors) meteor.active = false;
    const station = planets.stationPosition(0);
    shipApi.park(station.x + 44, station.y + 30);
    // Leave the station on a circular orbit around the star: the speed that
    // balances the star's pull at this radius, tangential to the radius, in
    // the direction the system turns. Anything slower falls into the star.
    const dx = state.ship.x - STAR.x;
    const dy = state.ship.y - STAR.y;
    const radius = Math.hypot(dx, dy);
    const orbitSpeed = Math.sqrt(STAR.gravity / radius);
    const phi = Math.atan2(dy, dx);
    state.ship.vx = -Math.sin(phi) * orbitSpeed;
    state.ship.vy = Math.cos(phi) * orbitSpeed;
    state.clock = 0;
    state.score = 0;
    state.over = false;
    state.reason = '';
    state.charted = 0;
    planets.stationPositionInto(0, state.stationPos);
    state.strandedTimer = 0;
    state.meteorTimer = METEOR.interval;
    state.popup = null;
    state.popupTimer = 0;
    state.target = null;
    state.docked = false;
    log.add('note', 'Meridian away. Chart all seven worlds, then come home.', 0);
  }

  function freeMeteor() {
    for (const meteor of meteors) if (!meteor.active) return meteor;
    return null;
  }

  function spawnMeteor() {
    const meteor = freeMeteor();
    if (meteor === null) return;
    const edge = Math.floor(random() * 4);
    const speed = range(random, METEOR.minSpeed, METEOR.maxSpeed);
    const angle = range(random, 0, Math.PI * 2);
    meteor.active = true;
    meteor.radius = range(random, METEOR.minRadius, METEOR.maxRadius);
    meteor.spin = range(random, -1.2, 1.2);
    meteor.angle = angle;
    if (edge === 0) { meteor.x = -20; meteor.y = random() * FIELD.height; meteor.vx = speed; meteor.vy = range(random, -30, 30); }
    else if (edge === 1) { meteor.x = FIELD.width + 20; meteor.y = random() * FIELD.height; meteor.vx = -speed; meteor.vy = range(random, -30, 30); }
    else if (edge === 2) { meteor.x = random() * FIELD.width; meteor.y = -20; meteor.vx = range(random, -30, 30); meteor.vy = speed; }
    else { meteor.x = random() * FIELD.width; meteor.y = FIELD.height + 20; meteor.vx = range(random, -30, 30); meteor.vy = -speed; }
  }

  function fireScan() {
    if (scanner.scan.active || scanner.scan.done) return false;
    if (!ledger.payScan()) return false;
    const found = planets.nearestUncharted(state.ship.x, state.ship.y, ledger.state.scanRange);
    scanner.fire(state.ship.x, state.ship.y, ledger.state.scanRange, found);
    return true;
  }

  function setTarget(world) {
    state.target = state.target === world ? null : world;
  }

  /**
   * One fixed step. `thrust` is { x, y } already normalised. `wantsScan` asks
   * to fire the scanner. With `attract` set (the title screen's backdrop) the
   * ship drifts, nothing scores and nothing can hurt it.
   */
  function step(dt, thrust, wantsScan, attract) {
    let events = 0;
    if (state.over) return events;
    state.clock += dt;
    planets.place(state.clock);
    planets.stationPositionInto(state.clock, state.stationPos);
    state.charted = planets.chartedCount();
    ledger.tick(dt);

    if (wantsScan && !attract) fireScan();
    const resolved = scanner.step(dt);
    if (resolved) events |= EVENT_SCAN;
    const answer = scanner.takeAnswer();
    if (answer !== null) {
      answer.charted = true;
      ledger.collectDiscovery(answer.kind, answer.pay);
      log.addDiscovery(answer.name, answer.kind, answer.pay.credits, answer.pay.data, state.clock);
      state.popup = { world: answer, timer: 3.5 };
      state.popupTimer = 3.5;
      state.charted = planets.chartedCount();
      events |= EVENT_CHARTED;
      if (planets.chartedCount() === PLANETS.length) {
        state.over = true;
        state.reason = REASON_CHARTED;
        state.score = ledger.finalScore(state.clock, PAR_TIME);
        events |= EVENT_WIN;
        return events;
      }
    }
    if (state.popup !== null) {
      state.popupTimer -= dt;
      if (state.popupTimer <= 0) state.popup = null;
    }

    const gravity = planets.gravityAt(state.ship.x, state.ship.y);
    const burning = !attract && (thrust.x !== 0 || thrust.y !== 0) && ledger.state.fuel > 0;
    if (burning) ledger.burnThrust(dt);
    shipApi.step(dt, thrust, gravity, burning);

    // Docking: slow and close to the station refuels the tank.
    const station = planets.stationPosition(state.clock);
    const stationD = Math.hypot(state.ship.x - station.x, state.ship.y - station.y);
    state.docked = !attract && stationD < RESOURCES.refuelRadius && shipApi.speed() < 70;
    if (state.docked) {
      ledger.refuel(dt);
      events |= EVENT_REFUEL;
    }

    // Stranded: no fuel, barely moving, far from help.
    if (!attract && ledger.state.fuel <= 0 && shipApi.speed() < STRANDED.minSpeed && stationD > STRANDED.stationDistance) {
      state.strandedTimer += dt;
      if (state.strandedTimer >= STRANDED.grace) {
        state.over = true;
        state.reason = REASON_STRANDED;
        state.score = ledger.finalScore(state.clock, PAR_TIME);
        events |= EVENT_OVER;
        return events;
      }
    } else {
      state.strandedTimer = 0;
    }

    if (!attract) {
      // Meteors: spawn, drift, spin, and hurt on contact.
      state.meteorTimer -= dt;
      if (state.meteorTimer <= 0) {
        spawnMeteor();
        state.meteorTimer = METEOR.interval + random() * METEOR.intervalJitter;
      }
      for (const meteor of meteors) {
        if (!meteor.active) continue;
        meteor.x += meteor.vx * dt;
        meteor.y += meteor.vy * dt;
        meteor.angle += meteor.spin * dt;
        if (meteor.x < -40 || meteor.x > FIELD.width + 40 || meteor.y < -40 || meteor.y > FIELD.height + 40) {
          meteor.active = false;
          continue;
        }
        if (state.ship.invulnerable === 0 && overlapsShip(state.ship, meteor.x, meteor.y, meteor.radius)) {
          meteor.active = false;
          state.ship.invulnerable = DAMAGE.invulnerable;
          if (ledger.damageHull(DAMAGE.meteor)) {
            state.over = true;
            state.reason = REASON_DESTROYED;
            state.score = ledger.finalScore(state.clock, PAR_TIME);
            events |= EVENT_HIT | EVENT_OVER;
            return events;
          }
          events |= EVENT_HIT;
        }
      }

      // Planet and star impacts: heavy damage and a bounce off the surface.
      const hitWorld = planets.worldAt(state.ship.x, state.ship.y);
      if (hitWorld !== null && state.ship.invulnerable === 0) {
        const nx = (state.ship.x - hitWorld.x) / hitWorld.radius;
        const ny = (state.ship.y - hitWorld.y) / hitWorld.radius;
        const len = Math.hypot(nx, ny) || 1;
        shipApi.bounce(nx / len, ny / len);
        state.ship.x = hitWorld.x + (nx / len) * (hitWorld.radius + SHIP.radius + 1);
        state.ship.y = hitWorld.y + (ny / len) * (hitWorld.radius + SHIP.radius + 1);
        state.ship.invulnerable = DAMAGE.invulnerable;
        if (ledger.damageHull(DAMAGE.planet)) {
          state.over = true;
          state.reason = REASON_DESTROYED;
          state.score = ledger.finalScore(state.clock, PAR_TIME);
          events |= EVENT_HIT | EVENT_OVER;
          return events;
        }
        events |= EVENT_HIT;
      }
      const starD = Math.hypot(state.ship.x - STAR.x, state.ship.y - STAR.y);
      if (starD < STAR.radius + SHIP.radius && state.ship.invulnerable === 0) {
        const nx = (state.ship.x - STAR.x) / (starD || 1);
        const ny = (state.ship.y - STAR.y) / (starD || 1);
        shipApi.bounce(nx, ny);
        state.ship.x = STAR.x + nx * (STAR.radius + SHIP.radius + 1);
        state.ship.y = STAR.y + ny * (STAR.radius + SHIP.radius + 1);
        state.ship.invulnerable = DAMAGE.invulnerable;
        if (ledger.damageHull(DAMAGE.star)) {
          state.over = true;
          state.reason = REASON_DESTROYED;
          state.score = ledger.finalScore(state.clock, PAR_TIME);
          events |= EVENT_HIT | EVENT_OVER;
          return events;
        }
        events |= EVENT_HIT;
      }
    }

    return events;
  }

  reset();
  return { state, reset, step, fireScan, setTarget, planets, shipApi, ledger, scanner, log };
}

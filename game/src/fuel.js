// The resource ledger: fuel, hull, credits and data, and what each costs.
// Fuel is the game's clock and its leash at once — thrust burns it, scans burn
// it, and only the home station gives it back. Credits and data are the score;
// relics widen the scanner, which is the game's one permanent upgrade.

import { RESOURCES, SHIP } from './config.js';

export function createLedger() {
  const state = {
    fuel: SHIP.startFuel,
    hull: SHIP.startHull,
    credits: 0,
    data: 0,
    relics: 0,
    scanRange: RESOURCES.scanBaseRange,
    scanCooldown: 0,
  };

  /** Fuel spent by one step of thrust. Returns false when the tank is empty. */
  function burnThrust(dt) {
    if (state.fuel <= 0) return false;
    state.fuel = Math.max(0, state.fuel - SHIP.fuelBurn * dt);
    return true;
  }

  /** Fuel spent by one scan. Returns false when the tank cannot pay. */
  function payScan() {
    if (state.fuel < RESOURCES.scanCost || state.scanCooldown > 0) return false;
    state.fuel -= RESOURCES.scanCost;
    state.scanCooldown = RESOURCES.scanCooldown;
    return true;
  }

  /** The payout of a discovery: ore pays credits, relic pays data and widens
   *  the scanner, biosignature pays both. */
  function collectDiscovery(kind, pay) {
    state.credits += pay.credits;
    state.data += pay.data;
    if (kind === 'relic') {
      state.relics += 1;
      state.scanRange = RESOURCES.scanBaseRange + state.relics * RESOURCES.scanRelicBonus;
    }
  }

  /** Hull damage. Returns true when the hull is gone. */
  function damageHull(amount) {
    state.hull = Math.max(0, state.hull - amount);
    return state.hull === 0;
  }

  /** Docked refuelling: fuel flows back while the ship holds station. */
  function refuel(dt) {
    state.fuel = Math.min(SHIP.startFuel, state.fuel + RESOURCES.refuelRate * dt);
  }

  function tick(dt) {
    if (state.scanCooldown > 0) state.scanCooldown = Math.max(0, state.scanCooldown - dt);
  }

  /** Final score: credits, data at double weight, fuel left, and a time bonus. */
  function finalScore(elapsed, parTime) {
    const timeBonus = Math.max(0, Math.round(parTime - elapsed));
    return state.credits + state.data * 2 + Math.round(state.fuel) + timeBonus;
  }

  function reset() {
    state.fuel = SHIP.startFuel;
    state.hull = SHIP.startHull;
    state.credits = 0;
    state.data = 0;
    state.relics = 0;
    state.scanRange = RESOURCES.scanBaseRange;
    state.scanCooldown = 0;
  }

  return { state, burnThrust, payScan, collectDiscovery, damageHull, refuel, tick, finalScore, reset };
}

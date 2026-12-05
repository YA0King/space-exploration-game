// The scanner: the game's second system. A scan spends fuel, throws a pulse
// out to the scanner's range, and after a short resolve reveals what the pulse
// touched — the nearest uncharted world inside the ring. What it finds changes
// the next move: ore is money now, a relic widens every later scan, and a
// biosignature pays both. Scanning empty space still costs fuel, so range
// management is a decision, not a button to mash.

import { RESOURCES } from './config.js';

export const SCAN_RESOLVE = 1.2; // seconds from pulse to answer

export function createScanner() {
  const scan = {
    active: false, // a pulse is travelling
    progress: 0, // 0..1 of the resolve
    x: 0,
    y: 0,
    range: 0,
    found: null, // the world the pulse will reveal, decided at fire time
    done: false, // the answer landed this step and waits to be collected
    echo: 0, // seconds the ring keeps fading after the answer lands
  };

  /** Fire a pulse from (x, y) out to `range`. Returns false when a pulse is already out. */
  function fire(x, y, range, found) {
    if (scan.active) return false;
    scan.active = true;
    scan.progress = 0;
    scan.x = x;
    scan.y = y;
    scan.range = range;
    scan.found = found;
    scan.done = false;
    scan.echo = 0;
    return true;
  }

  /** Advance the pulse. When it resolves, the answer waits in `scan.done`. */
  function step(dt) {
    if (scan.echo > 0) scan.echo = Math.max(0, scan.echo - dt);
    if (!scan.active) return false;
    scan.progress += dt / SCAN_RESOLVE;
    if (scan.progress >= 1) {
      scan.progress = 1;
      scan.active = false;
      scan.done = true;
      scan.echo = 1.6; // the ring lingers, fading, beside the discovery card
      return true;
    }
    return false;
  }

  /** Take the resolved answer (the world found, or null) and clear it. */
  function takeAnswer() {
    if (!scan.done) return null;
    scan.done = false;
    const found = scan.found;
    scan.found = null;
    return found;
  }

  function reset() {
    scan.active = false;
    scan.progress = 0;
    scan.found = null;
    scan.done = false;
    scan.echo = 0;
  }

  return { scan, fire, step, takeAnswer, reset };
}

/** The ring's current radius as the pulse expands to full range. */
export function pulseRadius(scanner) {
  return scanner.scan.range * easeOut(scanner.scan.progress);
}

function easeOut(t) {
  return 1 - (1 - t) * (1 - t);
}

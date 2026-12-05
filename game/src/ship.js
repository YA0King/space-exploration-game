// The survey ship *Meridian*: position, velocity, and the flight model. Thrust
// is 8-way and costs fuel; gravity does the rest, free. The ship points along
// its velocity, so a slingshot reads on screen — you see the nose swing around
// a planet as the well bends the flight. Speed is capped so a long fall cannot
// turn the ship into an uncontrollable comet.

import { SHIP, STAR } from './config.js';

export function createShip() {
  const ship = {
    x: 0,
    y: 0,
    vx: 0,
    vy: 0,
    angle: -Math.PI / 2,
    thrusting: false,
    invulnerable: 0,
    docked: false,
  };

  /** Park the ship beside the home station, at rest, nose pointing out. */
  function park(x, y) {
    ship.x = x;
    ship.y = y;
    ship.vx = 0;
    ship.vy = 0;
    ship.angle = Math.atan2(STAR.y - y, STAR.x - x) + Math.PI;
    ship.thrusting = false;
    ship.invulnerable = 0;
    ship.docked = false;
  }

  function speed() {
    return Math.hypot(ship.vx, ship.vy);
  }

  /**
   * One step. `thrust` is { x, y } in [-1, 1] each (already normalised by the
   * caller); `gravity` is the acceleration from the system; `canBurn` says
   * whether the tank can pay for thrust this step. Gravity always applies —
   * even out of fuel, a slingshot can still save you.
   */
  function step(dt, thrust, gravity, canBurn) {
    ship.thrusting = false;
    if (canBurn && (thrust.x !== 0 || thrust.y !== 0)) {
      ship.vx += thrust.x * SHIP.thrust * dt;
      ship.vy += thrust.y * SHIP.thrust * dt;
      ship.thrusting = true;
    }
    ship.vx += gravity.ax * dt;
    ship.vy += gravity.ay * dt;
    const v = speed();
    if (v > SHIP.maxSpeed) {
      ship.vx = (ship.vx / v) * SHIP.maxSpeed;
      ship.vy = (ship.vy / v) * SHIP.maxSpeed;
    }
    ship.x += ship.vx * dt;
    ship.y += ship.vy * dt;
    if (speed() > 8) ship.angle = Math.atan2(ship.vy, ship.vx);
    if (ship.invulnerable > 0) ship.invulnerable = Math.max(0, ship.invulnerable - dt);
  }

  /** Bounce off a body: reflect the velocity and halve it, nose out. */
  function bounce(nx, ny) {
    const dot = ship.vx * nx + ship.vy * ny;
    ship.vx = (ship.vx - 2 * dot * nx) * 0.5;
    ship.vy = (ship.vy - 2 * dot * ny) * 0.5;
    ship.angle = Math.atan2(ship.vy, ship.vx);
  }

  return { ship, park, speed, step, bounce };
}

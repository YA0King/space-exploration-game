// GRAVITY CHART — tuning, palette and the Kestrel system, all in one place.
// The playfield is a fixed 1280x720 logical area; the renderer scales it to the
// window, so no rule below depends on the screen size. The whole star system is
// visible at once: the game is a system map you fly across, not a scrolling view.

export const FIELD = { width: 1280, height: 720 };

/** The star sits slightly below centre so the top HUD bar never covers an orbit. */
export const STAR = { x: 640, y: 382, radius: 46, gravity: 30000, softening: 90 };

/** The simulation's fixed step, in seconds: 60 updates a second whatever the display rate. */
export const STEP = 1 / 60;

/** Ship handling: thrust acceleration, top speed, and how much fuel a second of burn costs. */
export const SHIP = {
  radius: 11,
  thrust: 330,
  maxSpeed: 360,
  turn: 0, // thrust is 8-way; the ship points along its velocity, so no turning stat
  fuelBurn: 3.2, // fuel units per second of thrust
  startFuel: 100,
  startHull: 100,
};

/** Fuel, hull and the score currencies. Scan range grows when a relic is found. */
export const RESOURCES = {
  scanCost: 3,
  scanCooldown: 2.0,
  scanBaseRange: 175,
  scanRelicBonus: 70,
  refuelRadius: 52,
  refuelRate: 45, // fuel units per second while docked
};

/** A meteor hit, a planet graze and a brush with the star, in hull points. */
export const DAMAGE = {
  meteor: 12,
  planet: 25,
  star: 40,
  invulnerable: 1.5, // seconds of grace after any hit
};

/** Meteors drift across the map on seeded paths. */
export const METEOR = {
  interval: 8,
  intervalJitter: 3.0,
  maxActive: 4,
  minRadius: 6,
  maxRadius: 12,
  minSpeed: 45,
  maxSpeed: 95,
};

/** Stranded: out of fuel, barely moving, far from help, for this many seconds. */
export const STRANDED = { minSpeed: 15, grace: 8, stationDistance: 220 };

/** Mission clock target for the time bonus: finish faster than this and it pays. */
export const PAR_TIME = 180;

/** Where the best score is kept between visits (this browser only). */
export const BEST_KEY = 'gravity-chart.best';

/** The seven worlds of the Kestrel system. Orbit radius in px from the star,
 *  period in seconds, size in px, gravity pull, and the one discovery each hides.
 *  Discovery kinds: ore pays credits, relic pays data and widens the scanner,
 *  biosignature pays both. Farther worlds pay more, so the route is a decision. */
export const PLANETS = [
  {
    name: 'Cinder', kind: 'ore', orbit: 100, period: 38, radius: 13, gravity: 42000,
    angle: 0.6, colors: { light: '#e07840', mid: '#a34a24', dark: '#5e2410', glow: '#ff8c42' },
    pay: { credits: 90, data: 0 },
  },
  {
    name: 'Thalassa', kind: 'bio', orbit: 140, period: 52, radius: 16, gravity: 52000,
    angle: 2.4, colors: { light: '#4fd8c8', mid: '#1f8f86', dark: '#0b4a44', glow: '#5ee6d8' },
    pay: { credits: 60, data: 60 },
  },
  {
    name: 'Aurelia', kind: 'relic', orbit: 182, period: 70, radius: 26, gravity: 120000,
    angle: 4.4, colors: { light: '#ffd28a', mid: '#e09a3e', dark: '#8a5a1c', glow: '#ffc46b' },
    ring: true, pay: { credits: 40, data: 90 },
  },
  {
    name: 'Glacier', kind: 'ore', orbit: 222, period: 92, radius: 15, gravity: 48000,
    angle: 1.2, colors: { light: '#cfe8ff', mid: '#7fb2dd', dark: '#33597e', glow: '#bcdfff' },
    pay: { credits: 130, data: 0 },
  },
  {
    name: 'Umbra', kind: 'relic', orbit: 258, period: 118, radius: 18, gravity: 64000,
    angle: 5.5, colors: { light: '#b48ae0', mid: '#6d4a9e', dark: '#2e1d4e', glow: '#a879e0' },
    pay: { credits: 40, data: 110 },
  },
  {
    name: 'Ember', kind: 'ore', orbit: 290, period: 148, radius: 14, gravity: 46000,
    angle: 3.3, colors: { light: '#ff7a4d', mid: '#c23c1e', dark: '#5f1508', glow: '#ff6a3d' },
    pay: { credits: 170, data: 0 },
  },
  {
    name: 'Halcyon', kind: 'bio', orbit: 295, period: 185, radius: 17, gravity: 56000,
    angle: 0.1, colors: { light: '#a8e6a1', mid: '#4d9e57', dark: '#1d4d2a', glow: '#9fe6a8' },
    pay: { credits: 80, data: 90 },
  },
];

/** The home station rides Cinder's orbit, well clear of the planet itself. */
export const STATION = { orbit: 100, angleOffset: 1.2, radius: 10 };

export const PALETTE = {
  backdrop: '#04060d',
  spaceTop: '#070d1d',
  spaceBottom: '#03040a',
  starCore: '#fff7e0',
  starMid: '#ffd27a',
  starGlow: '#ff9a3d',
  shipHull: '#f2f6fa',
  shipTrim: '#5ee6ff',
  thrust: '#ff9a3d',
  thrustCore: '#ffe9a8',
  cyan: '#5ee6ff',
  cyanDim: '#2b7f96',
  amber: '#ffb454',
  danger: '#ff5a4e',
  text: '#e8f0f8',
  muted: '#8fa3b8',
  dim: '#5b6b7d',
  panel: 'rgba(8, 14, 26, 0.82)',
  panelEdge: 'rgba(94, 230, 255, 0.28)',
  logNew: '#d8f6ff',
};

export const FONT = 'system-ui, -apple-system, "Segoe UI", sans-serif';
export const MONO = '"SF Mono", ui-monospace, Menlo, Consolas, monospace';

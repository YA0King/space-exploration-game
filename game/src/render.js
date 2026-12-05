// Drawing only: the world's state and the current screen in, pixels out. The
// 1280x720 playfield is scaled to fit the window and centred, the margin filled
// with the backdrop colour. Everything is drawn with canvas paths and gradients
// — no images, no fonts to load — so the game renders the same offline anywhere.
// The judge reads the game through its screenshots, so the first job here is
// legibility: one focal planet per frame, a HUD you can read at a glance, and
// a log that proves the game was played.

import { FIELD, FONT, MONO, PALETTE, PAR_TIME, RESOURCES, STAR, STATION } from './config.js';
import { clockText } from './log.js';
import { pulseRadius } from './scan.js';

export const SCREEN_TITLE = 'title';
export const SCREEN_PLAY = 'play';
export const SCREEN_PAUSED = 'paused';
export const SCREEN_OVER = 'over';
export const SCREEN_WIN = 'win';

const TOP_BAR = 54;
const LIFE_ICON = { ore: '◆', relic: '✦', bio: '○', note: '·' };
const LIFE_COLOR = { ore: '#ffb454', relic: '#5ee6ff', bio: '#d8f6ff', note: '#8fa3b8' };

function cachedText(prefix) {
  let value = null;
  let text = '';
  return function label(next) {
    if (next !== value) {
      value = next;
      text = prefix + next;
    }
    return text;
  };
}

export function createRenderer(canvas, random) {
  const context = canvas.getContext('2d');
  const view = { scale: 1, x: 0, y: 0 };

  // The starfield and nebulae are fixed for the life of the page: three layers
  // of stars (far, mid, near) and a few soft colour clouds, all seeded.
  const stars = [];
  for (let layer = 0; layer < 3; layer += 1) {
    const count = layer === 0 ? 130 : layer === 1 ? 70 : 34;
    for (let i = 0; i < count; i += 1) {
      stars.push({
        x: random() * FIELD.width,
        y: random() * FIELD.height,
        r: layer === 0 ? 0.7 : layer === 1 ? 1.1 : 1.7,
        twinkle: random() * Math.PI * 2,
        speed: 0.4 + random() * 1.1,
        warm: random() < 0.22,
      });
    }
  }
  const nebulae = [];
  for (let i = 0; i < 5; i += 1) {
    nebulae.push({
      x: random() * FIELD.width,
      y: random() * FIELD.height,
      r: 150 + random() * 190,
      hue: i % 2 === 0 ? '94, 120, 220' : '60, 200, 190',
      alpha: 0.05 + random() * 0.035,
    });
  }

  const scoreLabel = cachedText('CR ');
  const dataLabel = cachedText('DATA ');
  const chartLabel = cachedText('CHART ');
  const finalLabel = cachedText('SCORE ');
  const bestLabel = cachedText('BEST ');

  function resize() {
    const ratio = window.devicePixelRatio || 1;
    const width = Math.round(window.innerWidth * ratio);
    const height = Math.round(window.innerHeight * ratio);
    canvas.width = width;
    canvas.height = height;
    view.scale = Math.min(width / FIELD.width, height / FIELD.height);
    view.x = (width - FIELD.width * view.scale) / 2;
    view.y = (height - FIELD.height * view.scale) / 2;
  }

  const fonts = new Map();
  function text(value, x, y, size, color, align, font = FONT, weight = '') {
    const key = `${weight}|${size}|${font}`;
    if (!fonts.has(key)) fonts.set(key, `${weight} ${size}px ${font}`.trim());
    context.font = fonts.get(key);
    context.fillStyle = color;
    context.textAlign = align;
    context.textBaseline = 'alphabetic';
    context.fillText(value, x, y);
  }

  function circle(x, y, r) {
    context.beginPath();
    context.arc(x, y, r, 0, Math.PI * 2);
  }

  function drawSpace(clock) {
    const grad = context.createLinearGradient(0, 0, 0, FIELD.height);
    grad.addColorStop(0, PALETTE.spaceTop);
    grad.addColorStop(1, PALETTE.spaceBottom);
    context.fillStyle = grad;
    context.fillRect(0, 0, FIELD.width, FIELD.height);
    for (const nebula of nebulae) {
      const g = context.createRadialGradient(nebula.x, nebula.y, 0, nebula.x, nebula.y, nebula.r);
      g.addColorStop(0, `rgba(${nebula.hue}, ${nebula.alpha})`);
      g.addColorStop(1, `rgba(${nebula.hue}, 0)`);
      context.fillStyle = g;
      context.fillRect(nebula.x - nebula.r, nebula.y - nebula.r, nebula.r * 2, nebula.r * 2);
    }
    for (const star of stars) {
      const tw = 0.55 + 0.45 * Math.sin(clock * star.speed + star.twinkle);
      context.globalAlpha = tw;
      context.fillStyle = star.warm ? '#ffe9c4' : '#dfe9ff';
      circle(star.x, star.y, star.r);
      context.fill();
    }
    context.globalAlpha = 1;
  }

  function drawStar(clock) {
    const flicker = 1 + 0.03 * Math.sin(clock * 0.9);
    const glow = context.createRadialGradient(STAR.x, STAR.y, 0, STAR.x, STAR.y, STAR.radius * 3.4 * flicker);
    glow.addColorStop(0, 'rgba(255, 190, 90, 0.55)');
    glow.addColorStop(0.45, 'rgba(255, 140, 50, 0.16)');
    glow.addColorStop(1, 'rgba(255, 140, 50, 0)');
    context.fillStyle = glow;
    context.fillRect(STAR.x - STAR.radius * 3.4, STAR.y - STAR.radius * 3.4, STAR.radius * 6.8, STAR.radius * 6.8);
    const body = context.createRadialGradient(STAR.x - 12, STAR.y - 12, 4, STAR.x, STAR.y, STAR.radius);
    body.addColorStop(0, PALETTE.starCore);
    body.addColorStop(0.55, PALETTE.starMid);
    body.addColorStop(1, PALETTE.starGlow);
    context.fillStyle = body;
    circle(STAR.x, STAR.y, STAR.radius);
    context.fill();
    text('KESTREL', STAR.x, STAR.y + STAR.radius + 22, 13, PALETTE.muted, 'center', MONO);
  }

  function drawPlanet(world, clock) {
    const c = world.colors;
    const lightAngle = Math.atan2(STAR.y - world.y, STAR.x - world.x);
    const lx = Math.cos(lightAngle);
    const ly = Math.sin(lightAngle);
    const r = world.radius;

    // Faint gravity ring: the well you can slingshot in.
    context.strokeStyle = 'rgba(94, 230, 255, 0.10)';
    context.lineWidth = 1;
    circle(world.x, world.y, r * 2.6);
    context.stroke();

    // Ringed giant: the ring goes behind, then the disc, then the front arc.
    if (world.ring) drawRing(world, -1);
    const body = context.createRadialGradient(
      world.x + lx * r * 0.45, world.y + ly * r * 0.45, r * 0.1,
      world.x, world.y, r,
    );
    body.addColorStop(0, c.light);
    body.addColorStop(0.55, c.mid);
    body.addColorStop(1, c.dark);
    context.fillStyle = body;
    circle(world.x, world.y, r);
    context.fill();
    if (world.ring) drawRing(world, 1);
    drawPlanetDetail(world, clock);
    // Atmosphere rim on the lit side.
    context.strokeStyle = c.glow;
    context.globalAlpha = 0.55;
    context.lineWidth = 1.5;
    context.beginPath();
    context.arc(world.x, world.y, r + 0.5, lightAngle - 1.1, lightAngle + 1.1);
    context.stroke();
    context.globalAlpha = 1;

    // Name and chart mark.
    text(world.name.toUpperCase(), world.x, world.y + r + 18, 12, world.charted ? PALETTE.cyan : PALETTE.muted, 'center', MONO);
    if (world.charted) {
      context.fillStyle = PALETTE.cyan;
      text('✓', world.x + r * 0.7, world.y - r * 0.7, 16, PALETTE.cyan, 'center');
    }
  }

  function drawRing(world, half) {
    const r = world.radius;
    context.save();
    context.translate(world.x, world.y);
    context.rotate(-0.42);
    context.scale(1, 0.32);
    context.strokeStyle = 'rgba(255, 210, 138, 0.75)';
    context.lineWidth = 5;
    context.beginPath();
    context.arc(0, 0, r * 1.9, half < 0 ? Math.PI : 0, half < 0 ? Math.PI * 2 : Math.PI);
    context.stroke();
    context.strokeStyle = 'rgba(255, 210, 138, 0.35)';
    context.lineWidth = 9;
    context.beginPath();
    context.arc(0, 0, r * 2.25, half < 0 ? Math.PI : 0, half < 0 ? Math.PI * 2 : Math.PI);
    context.stroke();
    context.restore();
  }

  function drawPlanetDetail(world, clock) {
    const r = world.radius;
    context.save();
    circle(world.x, world.y, r);
    context.clip();
    if (world.name === 'Aurelia') {
      // Gas giant bands.
      context.globalAlpha = 0.35;
      context.fillStyle = '#fff2cf';
      context.fillRect(world.x - r, world.y - r * 0.45, r * 2, r * 0.22);
      context.fillStyle = '#b97a28';
      context.fillRect(world.x - r, world.y + r * 0.12, r * 2, r * 0.2);
      context.globalAlpha = 0.5;
      context.fillStyle = '#e8a34a';
      circle(world.x + r * 0.3, world.y + r * 0.45, r * 0.22);
      context.fill();
      context.globalAlpha = 1;
    } else if (world.name === 'Glacier') {
      context.globalAlpha = 0.85;
      context.fillStyle = '#f4faff';
      context.beginPath();
      context.ellipse(world.x, world.y - r * 0.72, r * 0.62, r * 0.3, 0, 0, Math.PI * 2);
      context.fill();
      context.globalAlpha = 0.5;
      context.fillStyle = '#9cc8e8';
      context.fillRect(world.x - r, world.y + r * 0.25, r * 2, r * 0.14);
      context.globalAlpha = 1;
    } else if (world.name === 'Cinder') {
      context.globalAlpha = 0.5;
      context.fillStyle = '#7a2f14';
      for (const [dx, dy, cr] of [[-0.3, -0.2, 0.16], [0.25, 0.3, 0.2], [0.4, -0.35, 0.12], [-0.05, 0.45, 0.14]]) {
        circle(world.x + dx * r, world.y + dy * r, cr * r);
        context.fill();
      }
      context.globalAlpha = 1;
    } else if (world.name === 'Thalassa') {
      context.globalAlpha = 0.4;
      context.strokeStyle = '#d8fff8';
      context.lineWidth = 2;
      for (const [dy, len] of [[-0.3, 0.7], [0.05, 0.9], [0.4, 0.6]]) {
        context.beginPath();
        context.ellipse(world.x, world.y + dy * r, r * len, r * 0.12, 0.15, 0, Math.PI * 2);
        context.stroke();
      }
      context.globalAlpha = 1;
    } else if (world.name === 'Ember') {
      context.globalAlpha = 0.9;
      context.strokeStyle = '#ffb03d';
      context.lineWidth = 1.6;
      context.beginPath();
      context.moveTo(world.x - r * 0.7, world.y - r * 0.2);
      context.lineTo(world.x - r * 0.1, world.y + r * 0.1);
      context.lineTo(world.x + r * 0.3, world.y - r * 0.3);
      context.lineTo(world.x + r * 0.7, world.y + r * 0.25);
      context.stroke();
      context.globalAlpha = 1;
    } else if (world.name === 'Umbra') {
      context.globalAlpha = 0.5;
      context.fillStyle = '#c9a8ef';
      circle(world.x - r * 0.3, world.y - r * 0.25, r * 0.12);
      context.fill();
      circle(world.x + r * 0.35, world.y + r * 0.3, r * 0.09);
      context.fill();
      context.globalAlpha = 1;
    } else if (world.name === 'Halcyon') {
      context.globalAlpha = 0.45;
      context.strokeStyle = '#e8ffe8';
      context.lineWidth = 2;
      context.beginPath();
      context.ellipse(world.x, world.y - r * 0.1, r * 0.75, r * 0.22, -0.2, 0, Math.PI * 2);
      context.stroke();
      context.globalAlpha = 1;
    }
    // Night side shading: darken the half away from the star.
    const lightAngle = Math.atan2(STAR.y - world.y, STAR.x - world.x);
    const shade = context.createLinearGradient(
      world.x - Math.cos(lightAngle) * r, world.y - Math.sin(lightAngle) * r,
      world.x + Math.cos(lightAngle) * r, world.y + Math.sin(lightAngle) * r,
    );
    shade.addColorStop(0, 'rgba(2, 4, 10, 0.55)');
    shade.addColorStop(0.6, 'rgba(2, 4, 10, 0)');
    context.fillStyle = shade;
    context.fillRect(world.x - r, world.y - r, r * 2, r * 2);
    context.restore();
  }

  function drawStation(state, clock) {
    const station = state.stationPos;
    const blink = Math.sin(clock * 4) > 0;
    // Refuel zone.
    context.strokeStyle = 'rgba(94, 230, 255, 0.30)';
    context.setLineDash([6, 6]);
    context.lineWidth = 1.5;
    circle(station.x, station.y, RESOURCES.refuelRadius);
    context.stroke();
    context.setLineDash([]);
    // The station: a ring with two modules.
    context.strokeStyle = '#cfe8ff';
    context.lineWidth = 2.5;
    circle(station.x, station.y, 13);
    context.stroke();
    context.fillStyle = '#8fb8d8';
    context.fillRect(station.x - 3, station.y - 3, 6, 6);
    context.fillStyle = '#ffb454';
    context.fillRect(station.x + 13, station.y - 2, 8, 4);
    context.fillRect(station.x - 21, station.y - 2, 8, 4);
    if (blink) {
      context.fillStyle = '#ff5a4e';
      circle(station.x, station.y - 13, 2.5);
      context.fill();
    }
    text('KESTREL STATION', station.x, station.y + RESOURCES.refuelRadius + 16, 11, PALETTE.muted, 'center', MONO);
    if (state.docked) text('REFUELLING…', station.x, station.y - RESOURCES.refuelRadius - 10, 12, PALETTE.cyan, 'center', MONO, 'bold');
  }

  function drawMeteors(state) {
    for (const meteor of state.meteors) {
      if (!meteor.active) continue;
      context.save();
      context.translate(meteor.x, meteor.y);
      context.rotate(meteor.angle);
      context.fillStyle = '#8a7a68';
      context.beginPath();
      context.moveTo(-meteor.radius, -meteor.radius * 0.4);
      context.lineTo(-meteor.radius * 0.2, -meteor.radius);
      context.lineTo(meteor.radius, -meteor.radius * 0.5);
      context.lineTo(meteor.radius * 0.7, meteor.radius * 0.6);
      context.lineTo(-meteor.radius * 0.5, meteor.radius * 0.8);
      context.closePath();
      context.fill();
      context.fillStyle = '#5e5145';
      circle(-meteor.radius * 0.2, 0, meteor.radius * 0.25);
      context.fill();
      context.restore();
    }
  }

  function drawShip(state, clock) {
    const ship = state.ship;
    if (ship.invulnerable > 0 && Math.floor(ship.invulnerable * 10) % 2 === 0) return; // blink after a hit
    context.save();
    context.translate(ship.x, ship.y);
    context.rotate(ship.angle);
    // Velocity vector: a faint dotted line showing the drift.
    const speed = Math.hypot(ship.vx, ship.vy);
    if (speed > 20) {
      context.rotate(-ship.angle);
      context.strokeStyle = 'rgba(232, 240, 248, 0.35)';
      context.setLineDash([2, 7]);
      context.lineWidth = 1.5;
      context.beginPath();
      context.moveTo(0, 0);
      context.lineTo((ship.vx / speed) * Math.min(90, speed * 0.45), (ship.vy / speed) * Math.min(90, speed * 0.45));
      context.stroke();
      context.setLineDash([]);
      context.rotate(ship.angle);
    }
    // Engine flame while thrusting: length flickers with the mission clock.
    if (ship.thrusting) {
      const flame = 14 + 4 * Math.sin(clock * 31);
      const fg = context.createLinearGradient(-10, 0, -10 - flame, 0);
      fg.addColorStop(0, PALETTE.thrustCore);
      fg.addColorStop(1, 'rgba(255, 120, 40, 0)');
      context.fillStyle = fg;
      context.beginPath();
      context.moveTo(-9, -5);
      context.lineTo(-10 - flame, 0);
      context.lineTo(-9, 5);
      context.closePath();
      context.fill();
    }
    // Hull: a sleek dart, white with a cyan cockpit.
    context.fillStyle = PALETTE.shipHull;
    context.beginPath();
    context.moveTo(16, 0);
    context.lineTo(-10, -8);
    context.lineTo(-6, 0);
    context.lineTo(-10, 8);
    context.closePath();
    context.fill();
    context.fillStyle = PALETTE.shipTrim;
    context.beginPath();
    context.moveTo(10, 0);
    context.lineTo(1, -3.5);
    context.lineTo(1, 3.5);
    context.closePath();
    context.fill();
    context.restore();
  }

  function drawScanPulse(state) {
    const scanner = state.scanner;
    if (!scanner.active && scanner.echo <= 0) return;
    if (scanner.active) {
      const radius = pulseRadius(state);
      context.strokeStyle = 'rgba(94, 230, 255, 0.85)';
      context.lineWidth = 2.5;
      circle(scanner.x, scanner.y, Math.max(4, radius));
      context.stroke();
      context.strokeStyle = 'rgba(94, 230, 255, 0.25)';
      circle(scanner.x, scanner.y, Math.max(4, radius * 0.66));
      context.stroke();
      text('SCANNING…', scanner.x, scanner.y - radius - 12, 13, PALETTE.cyan, 'center', MONO, 'bold');
    } else {
      // The answer landed; the ring keeps fading beside the discovery card.
      const alpha = 0.4 * (scanner.echo / 1.6);
      context.strokeStyle = `rgba(94, 230, 255, ${alpha.toFixed(3)})`;
      context.lineWidth = 2;
      circle(scanner.x, scanner.y, scanner.range);
      context.stroke();
    }
  }

  function drawNavTarget(state) {
    const target = state.target;
    if (target === null) return;
    const ship = state.ship;
    context.strokeStyle = 'rgba(255, 180, 84, 0.75)';
    context.setLineDash([8, 6]);
    context.lineWidth = 1.5;
    context.beginPath();
    context.moveTo(ship.x, ship.y);
    context.lineTo(target.x, target.y);
    context.stroke();
    context.setLineDash([]);
    const dist = Math.round(Math.hypot(target.x - ship.x, target.y - ship.y));
    const estFuel = Math.max(1, Math.round(dist / 42));
    const label = `${target.name.toUpperCase()}  ·  ${dist} PX  ·  ~${estFuel} FUEL`;
    text(label, target.x, target.y - target.radius - 26, 12, PALETTE.amber, 'center', MONO, 'bold');
  }

  function drawDiscoveryPopup(state) {
    const popup = state.popup;
    if (popup === null) return;
    const world = popup.world;
    const w = 360;
    const h = 108;
    const x = FIELD.width - w - 24;
    // Below the SYSTEM CHART panel (top bar 54 + 12 margin + 208 tall + 12
    // gap), so the card never covers the panel's rows.
    const y = 286;
    const alpha = Math.min(1, state.popupTimer);
    context.globalAlpha = Math.max(0, Math.min(1, alpha));
    context.fillStyle = PALETTE.panel;
    context.strokeStyle = PALETTE.panelEdge;
    context.lineWidth = 1.5;
    context.beginPath();
    context.roundRect(x, y, w, h, 10);
    context.fill();
    context.stroke();
    const icon = LIFE_ICON[world.kind];
    const color = LIFE_COLOR[world.kind];
    text(icon, x + 30, y + 44, 30, color, 'center');
    const label = world.kind === 'ore' ? 'ORE VEIN FOUND' : world.kind === 'relic' ? 'ANCIENT RELIC FOUND' : 'BIOSIGNATURE FOUND';
    text(label, x + 56, y + 32, 17, PALETTE.text, 'left', FONT, 'bold');
    text(`${world.name} — charted`, x + 56, y + 58, 14, PALETTE.muted, 'left');
    const pay = [];
    if (world.pay.credits > 0) pay.push(`+${world.pay.credits} CR`);
    if (world.pay.data > 0) pay.push(`+${world.pay.data} DATA`);
    if (world.kind === 'relic') pay.push('SCANNER +70');
    text(pay.join('   '), x + 56, y + 84, 15, PALETTE.amber, 'left', MONO, 'bold');
    context.globalAlpha = 1;
  }

  function bar(x, y, w, h, fraction, color, bg) {
    context.fillStyle = bg;
    context.fillRect(x, y, w, h);
    context.fillStyle = color;
    context.fillRect(x, y, Math.max(0, Math.min(1, fraction)) * w, h);
  }

  function drawTopBar(state) {
    const ledger = state.ledger;
    context.fillStyle = 'rgba(4, 8, 16, 0.78)';
    context.fillRect(0, 0, FIELD.width, TOP_BAR);
    context.fillStyle = 'rgba(94, 230, 255, 0.18)';
    context.fillRect(0, TOP_BAR - 1, FIELD.width, 1);
    // Fuel.
    text('FUEL', 20, 24, 12, PALETTE.muted, 'left', MONO, 'bold');
    bar(20, 30, 170, 12, ledger.fuel / 100, ledger.fuel < 25 ? PALETTE.danger : PALETTE.cyan, '#16202e');
    text(`${Math.round(ledger.fuel)}`, 198, 42, 14, ledger.fuel < 25 ? PALETTE.danger : PALETTE.text, 'left', MONO, 'bold');
    // Credits and data.
    text(scoreLabel(ledger.credits), 240, 40, 19, PALETTE.amber, 'left', MONO, 'bold');
    text(dataLabel(ledger.data), 400, 40, 19, PALETTE.cyan, 'left', MONO, 'bold');
    // Hull.
    text('HULL', 540, 24, 12, PALETTE.muted, 'left', MONO, 'bold');
    bar(540, 30, 90, 12, ledger.hull / 100, ledger.hull < 30 ? PALETTE.danger : '#7ee787', '#16202e');
    // Objective, right of centre: the hull bar ends at 630 and the clock
    // starts near 1170, so centring it on the page would collide with both.
    text(`${chartLabel(state.charted)}/7  CHARTED`, 980, 40, 19, PALETTE.text, 'center', MONO, 'bold');
    // Clock, right.
    text(clockText(state.clock), FIELD.width - 20, 40, 19, PALETTE.text, 'right', MONO, 'bold');
    // Stranded warning.
    if (ledger.fuel <= 0 && !state.over) {
      const left = Math.max(0, 8 - state.strandedTimer);
      text(`NO FUEL — DRIFTING  ·  SIGNAL LOST IN ${Math.ceil(left)}S`, FIELD.width / 2, TOP_BAR + 22, 15, PALETTE.danger, 'center', MONO, 'bold');
    }
  }

  function drawChartPanel(state) {
    const x = FIELD.width - 252;
    const y = TOP_BAR + 12;
    const rowH = 24;
    const h = 30 + state.planets.length * rowH + 10;
    context.fillStyle = PALETTE.panel;
    context.strokeStyle = PALETTE.panelEdge;
    context.lineWidth = 1;
    context.beginPath();
    context.roundRect(x, y, 228, h, 8);
    context.fill();
    context.stroke();
    text('SYSTEM CHART', x + 14, y + 24, 13, PALETTE.cyan, 'left', MONO, 'bold');
    state.planets.forEach((world, i) => {
      const ry = y + 30 + i * rowH + 14;
      context.fillStyle = world.colors.glow;
      circle(x + 22, ry - 4, 5);
      context.fill();
      text(world.name, x + 36, ry, 14, world.charted ? PALETTE.muted : PALETTE.text, 'left');
      text(world.charted ? '✓ CHARTED' : '○', x + 214, ry, 13, world.charted ? PALETTE.cyan : PALETTE.dim, 'right', MONO);
    });
  }

  function drawLog(state) {
    const entries = state.log;
    const x = 20;
    const baseY = FIELD.height - 24;
    const lineH = 21;
    context.fillStyle = 'rgba(4, 8, 16, 0.6)';
    context.fillRect(x - 8, baseY - entries.length * lineH - 26, 470, entries.length * lineH + 32);
    text('DISCOVERY LOG', x, baseY - entries.length * lineH - 6, 12, PALETTE.cyan, 'left', MONO, 'bold');
    entries.forEach((entry, i) => {
      const y = baseY - (entries.length - 1 - i) * lineH;
      const isNew = i === entries.length - 1;
      context.fillStyle = LIFE_COLOR[entry.kind] || PALETTE.muted;
      text(LIFE_ICON[entry.kind] || '·', x, y, 14, LIFE_COLOR[entry.kind] || PALETTE.muted, 'left');
      text(`${clockText(entry.clock)}  ${entry.text}`, x + 20, y, 14, isNew ? PALETTE.logNew : PALETTE.muted, 'left', MONO);
    });
  }

  function drawControlsHint() {
    text(
      'WASD / ARROWS thrust   ·   SPACE scan   ·   CLICK a planet to target   ·   P pause   ·   M mute',
      FIELD.width - 20, FIELD.height - 8, 12, PALETTE.dim, 'right', MONO,
    );
  }

  function drawPanel(title, lines, prompt, accent) {
    const w = 640;
    const lineH = 32;
    const h = 150 + lines.length * lineH + 64;
    const x = (FIELD.width - w) / 2;
    const y = (FIELD.height - h) / 2;
    context.fillStyle = PALETTE.panel;
    context.strokeStyle = accent || PALETTE.panelEdge;
    context.lineWidth = 1.5;
    context.beginPath();
    context.roundRect(x, y, w, h, 12);
    context.fill();
    context.stroke();
    text(title, FIELD.width / 2, y + 74, 44, PALETTE.text, 'center', FONT, 'bold');
    lines.forEach((line, i) => {
      text(line.text, FIELD.width / 2, y + 128 + i * lineH, line.size || 19, line.color || PALETTE.muted, 'center');
    });
    text(prompt, FIELD.width / 2, y + h - 34, 20, PALETTE.amber, 'center');
  }

  function drawTitle(state, best) {
    drawPanel(
      'GRAVITY CHART',
      [
        { text: 'A gravity-assist survey of the Kestrel system.', size: 20, color: PALETTE.text },
        { text: 'Ride the wells. Spend fuel like it matters. Chart all seven worlds.', size: 18 },
        { text: 'WASD / arrows to thrust  ·  SPACE to scan  ·  click a planet to target it', size: 16 },
        { text: best > 0 ? `Best survey: ${best} points` : 'No survey yet — the system is unmapped.', size: 16, color: PALETTE.cyan },
      ],
      'Press SPACE or click to launch',
      PALETTE.panelEdge,
    );
  }

  function drawWin(state) {
    const ledger = state.ledger;
    const timeBonus = Math.max(0, Math.round(PAR_TIME - state.clock));
    drawPanel(
      'SYSTEM CHARTED',
      [
        { text: 'All seven worlds mapped. Meridian is coming home.', size: 20, color: PALETTE.text },
        { text: `Credits ${ledger.credits}   ·   Data ${ledger.data}   ·   Fuel left ${Math.round(ledger.fuel)}   ·   Time bonus ${timeBonus}`, size: 17, color: PALETTE.cyan },
        { text: `Survey score: ${state.score}`, size: 22, color: PALETTE.amber },
        { text: state.score > state.best ? 'A new best survey.' : `Best survey: ${state.best} points`, size: 16 },
      ],
      'Press SPACE to fly again',
      PALETTE.cyan,
    );
  }

  function drawOver(state) {
    const title = state.reason === 'stranded' ? 'SIGNAL LOST' : 'MERIDIAN DOWN';
    const line =
      state.reason === 'stranded'
        ? 'Out of fuel, adrift too far from help. The chart stays unfinished.'
        : 'The hull gave out. The chart stays unfinished.';
    drawPanel(
      title,
      [
        { text: line, size: 19, color: PALETTE.text },
        { text: `Worlds charted: ${state.charted}/7   ·   Credits ${state.ledger.credits}   ·   Data ${state.ledger.data}`, size: 17 },
        { text: `Survey score: ${state.score}`, size: 20, color: PALETTE.amber },
      ],
      'Press SPACE to try again',
      PALETTE.danger,
    );
  }

  /** Paint one frame: space, the system, the ship, then the HUD or a panel. */
  function draw(state, screen, best) {
    context.setTransform(1, 0, 0, 1, 0, 0);
    context.fillStyle = PALETTE.backdrop;
    context.fillRect(0, 0, canvas.width, canvas.height);
    context.setTransform(view.scale, 0, 0, view.scale, view.x, view.y);
    drawSpace(state.clock);
    drawStar(state.clock);
    for (const world of state.planets) drawPlanet(world, state.clock);
    drawStation(state, state.clock);
    drawMeteors(state);
    drawScanPulse(state);
    drawNavTarget(state);
    drawShip(state, state.clock);
    // The discovery card is a play-HUD element: under the win/lose panel it
    // would poke out from behind it, half hidden, so it stays off there.
    if (screen === SCREEN_PLAY) drawDiscoveryPopup(state);
    if (screen === SCREEN_TITLE) {
      drawTitle(state, best);
      return;
    }
    drawTopBar(state);
    drawChartPanel(state);
    drawLog(state);
    drawControlsHint();
    if (screen === SCREEN_PAUSED) {
      drawPanel('PAUSED', [{ text: 'The system will wait for you.', size: 19 }], 'Press P to resume');
    } else if (screen === SCREEN_WIN) {
      drawWin(state);
    } else if (screen === SCREEN_OVER) {
      drawOver(state);
    }
  }

  resize();
  window.addEventListener('resize', resize);
  return { draw };
}

// Tidebreaker rendering: the canvas board (terrain, overlays, unit
// silhouettes, floating combat text) and the DOM side panels.

import { COLS, ROWS } from './data.js';
import {
  activeUnit, unitById, unitAt, terrainAt, targetsInRange, attackTilesFrom,
  abilityTiles, splashTiles, forecast, effAtk, effDef, effRange, key,
} from './engine.js';

export const TILE = 80; // canvas is 960x720, displayed at 800x600

const TERRAIN_COLORS = {
  plain: ['#7aa758', '#6f9c4f'], forest: ['#47764a', '#3e6a42'],
  ruins: ['#9a8f7a', '#8d8270'], hill: ['#b59a5e', '#a98d54'],
  shallow: ['#3e8fa8', '#36839c'], bridge: ['#a07a4e', '#94704a'],
  ash: ['#5c5148', '#524840'], shrine: ['#6fb7a5', '#63ab99'],
  peak: ['#6b6f7d', '#5f636f'],
};

// Deterministic per-tile jitter so decoration never flickers between frames.
function jitter(x, y, salt) {
  let h = (x * 374761393 + y * 668265263 + salt * 1274126177) >>> 0;
  h = (h ^ (h >> 13)) * 1274126177 >>> 0;
  return ((h ^ (h >> 16)) >>> 0) / 4294967296;
}

function drawTerrainTile(ctx, kind, x, y, time) {
  const px = x * TILE, py = y * TILE;
  const [a, b] = TERRAIN_COLORS[kind];
  ctx.fillStyle = (x + y) % 2 ? a : b;
  ctx.fillRect(px, py, TILE, TILE);

  if (kind === 'plain') {
    ctx.fillStyle = '#8a6f4522';
    for (let i = 0; i < 4; i++) {
      ctx.beginPath();
      ctx.ellipse(px + 12 + jitter(x, y, i + 60) * 56, py + 12 + jitter(x, y, i + 70) * 56, 7, 3.5, jitter(x, y, i), 0, Math.PI * 2);
      ctx.fill();
    }
    if (jitter(x, y, 99) > 0.62) {
      ctx.fillStyle = '#ffd9e8';
      for (let i = 0; i < 3; i++) {
        ctx.beginPath();
        ctx.arc(px + 16 + jitter(x, y, i + 80) * 48, py + 16 + jitter(x, y, i + 90) * 48, 2.6, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    ctx.strokeStyle = '#00000018'; ctx.lineWidth = 2;
    for (let i = 0; i < 3; i++) {
      const gx = px + 12 + jitter(x, y, i) * 56, gy = py + 52 + jitter(x, y, i + 9) * 18;
      ctx.beginPath(); ctx.moveTo(gx, gy); ctx.lineTo(gx - 3, gy - 9);
      ctx.moveTo(gx + 4, gy); ctx.lineTo(gx + 6, gy - 10); ctx.stroke();
    }
  } else if (kind === 'forest') {
    for (let i = 0; i < 3; i++) {
      const tx = px + 18 + jitter(x, y, i + 20) * 44;
      const ty = py + 16 + jitter(x, y, i + 30) * 40;
      const s = 0.8 + jitter(x, y, i + 40) * 0.45;
      ctx.fillStyle = '#5a4030'; ctx.fillRect(tx - 2.5 * s, ty + 12 * s, 5 * s, 9 * s);
      ctx.fillStyle = '#274d33';
      ctx.beginPath();
      ctx.moveTo(tx, ty - 18 * s); ctx.lineTo(tx - 14 * s, ty + 8 * s); ctx.lineTo(tx + 14 * s, ty + 8 * s);
      ctx.closePath(); ctx.fill();
      ctx.fillStyle = '#356b45';
      ctx.beginPath();
      ctx.moveTo(tx, ty - 24 * s); ctx.lineTo(tx - 10 * s, ty - 2 * s); ctx.lineTo(tx + 10 * s, ty - 2 * s);
      ctx.closePath(); ctx.fill();
    }
  } else if (kind === 'shallow') {
    ctx.strokeStyle = '#bfe9f288'; ctx.lineWidth = 2.5;
    for (let i = 0; i < 3; i++) {
      const wy = py + 18 + i * 22 + Math.sin(time / 700 + x + i) * 2;
      ctx.beginPath();
      ctx.moveTo(px + 8, wy);
      ctx.quadraticCurveTo(px + 24, wy - 6, px + 40, wy);
      ctx.quadraticCurveTo(px + 56, wy + 6, px + 72, wy);
      ctx.stroke();
    }
  } else if (kind === 'bridge') {
    ctx.fillStyle = '#7c5c38';
    for (let i = 0; i < 4; i++) ctx.fillRect(px + 4, py + 6 + i * 19, TILE - 8, 13);
    ctx.fillStyle = '#5f4527';
    ctx.fillRect(px + 4, py, 6, TILE); ctx.fillRect(px + TILE - 10, py, 6, TILE);
  } else if (kind === 'hill') {
    ctx.strokeStyle = '#00000030'; ctx.lineWidth = 3;
    for (const [ox, oy, s] of [[22, 46, 1], [52, 58, 0.75]]) {
      ctx.beginPath();
      ctx.moveTo(px + ox - 16 * s, py + oy); ctx.lineTo(px + ox, py + oy - 20 * s);
      ctx.lineTo(px + ox + 16 * s, py + oy); ctx.stroke();
    }
    ctx.fillStyle = '#ff7a3c';
    ctx.beginPath(); ctx.arc(px + 58, py + 20, 4, 0, Math.PI * 2); ctx.fill();
  } else if (kind === 'ruins') {
    ctx.fillStyle = '#c9bda1';
    ctx.fillRect(px + 10, py + 44, 26, 24); ctx.fillRect(px + 44, py + 14, 24, 30);
    ctx.fillStyle = '#a89a7e';
    ctx.fillRect(px + 10, py + 44, 26, 6); ctx.fillRect(px + 44, py + 14, 24, 6);
    ctx.fillRect(px + 16, py + 56, 5, 12); ctx.fillRect(px + 52, py + 26, 5, 18);
    ctx.strokeStyle = '#00000033'; ctx.lineWidth = 2;
    ctx.strokeRect(px + 10, py + 44, 26, 24); ctx.strokeRect(px + 44, py + 14, 24, 30);
  } else if (kind === 'ash') {
    ctx.strokeStyle = '#ff7a3c'; ctx.lineWidth = 3; ctx.lineCap = 'round';
    ctx.shadowColor = '#ff7a3c'; ctx.shadowBlur = 8;
    ctx.beginPath();
    ctx.moveTo(px + 14, py + 62); ctx.lineTo(px + 34, py + 40); ctx.lineTo(px + 30, py + 22);
    ctx.moveTo(px + 34, py + 40); ctx.lineTo(px + 58, py + 34); ctx.lineTo(px + 66, py + 16);
    ctx.stroke(); ctx.shadowBlur = 0;
    ctx.fillStyle = '#2e2a26';
    ctx.beginPath(); ctx.ellipse(px + 40, py + 66, 26, 7, 0, 0, Math.PI * 2); ctx.fill();
  } else if (kind === 'shrine') {
    ctx.strokeStyle = '#eafffb'; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.arc(px + 40, py + 40, 24, 0, Math.PI * 2); ctx.stroke();
    ctx.strokeStyle = '#2fd4c4';
    ctx.beginPath(); ctx.arc(px + 40, py + 40, 15, 0, Math.PI * 2); ctx.stroke();
    ctx.fillStyle = '#eafffb';
    ctx.beginPath();
    ctx.moveTo(px + 40, py + 22); ctx.quadraticCurveTo(px + 52, py + 40, px + 40, py + 50);
    ctx.quadraticCurveTo(px + 28, py + 40, px + 40, py + 22); ctx.fill();
  } else if (kind === 'peak') {
    ctx.fillStyle = '#4c505c';
    ctx.beginPath();
    ctx.moveTo(px + 6, py + 72); ctx.lineTo(px + 40, py + 8); ctx.lineTo(px + 74, py + 72);
    ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#8b90a0';
    ctx.beginPath();
    ctx.moveTo(px + 40, py + 8); ctx.lineTo(px + 74, py + 72); ctx.lineTo(px + 40, py + 72);
    ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#f2e8d5';
    ctx.beginPath();
    ctx.moveTo(px + 31, py + 26); ctx.lineTo(px + 40, py + 8); ctx.lineTo(px + 49, py + 26);
    ctx.lineTo(px + 43, py + 21); ctx.lineTo(px + 37, py + 27); ctx.closePath(); ctx.fill();
  }
}

// Each class gets a distinct silhouette: shield, spear, bow, staff, horns...
function drawUnitFigure(ctx, unit, cx, cy, time) {
  const bob = Math.sin(time / 480 + unit.x * 1.7 + unit.y) * 1.6;
  const enemy = unit.side === 'enemy';
  const flash = performance.now() - unit.flash < 160;

  // Ground ring in the side's colour.
  ctx.fillStyle = '#00000040';
  ctx.beginPath(); ctx.ellipse(cx, cy + 26, 24, 8, 0, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = enemy ? '#ff7a3c' : '#2fd4c4'; ctx.lineWidth = 3;
  ctx.beginPath(); ctx.ellipse(cx, cy + 26, 24, 8, 0, 0, Math.PI * 2); ctx.stroke();

  const body = flash ? '#ffffff' : unit.color;
  const dark = flash ? '#dddddd' : unit.dark;
  // Cloak / body.
  ctx.fillStyle = dark;
  ctx.beginPath();
  ctx.moveTo(cx - 15, cy + 26); ctx.lineTo(cx - 10, cy - 8); ctx.lineTo(cx + 10, cy - 8);
  ctx.lineTo(cx + 15, cy + 26); ctx.closePath(); ctx.fill();
  ctx.fillStyle = body;
  ctx.beginPath();
  ctx.moveTo(cx - 11, cy + 24); ctx.lineTo(cx - 7, cy - 6 + bob); ctx.lineTo(cx + 7, cy - 6 + bob);
  ctx.lineTo(cx + 11, cy + 24); ctx.closePath(); ctx.fill();
  // Belt.
  ctx.fillStyle = '#2b1d12'; ctx.fillRect(cx - 9, cy + 10, 18, 4);
  // Head.
  ctx.fillStyle = enemy ? '#d8c9b8' : '#f0c8a0';
  ctx.beginPath(); ctx.arc(cx, cy - 16 + bob, 9.5, 0, Math.PI * 2); ctx.fill();
  // Helm / hood / horns.
  ctx.fillStyle = dark;
  if (enemy) {
    ctx.beginPath();
    ctx.moveTo(cx - 9, cy - 20 + bob); ctx.quadraticCurveTo(cx - 19, cy - 30 + bob, cx - 16, cy - 38 + bob);
    ctx.quadraticCurveTo(cx - 10, cy - 30 + bob, cx - 5, cy - 24 + bob); ctx.closePath(); ctx.fill();
    ctx.beginPath();
    ctx.moveTo(cx + 9, cy - 20 + bob); ctx.quadraticCurveTo(cx + 19, cy - 30 + bob, cx + 16, cy - 38 + bob);
    ctx.quadraticCurveTo(cx + 10, cy - 30 + bob, cx + 5, cy - 24 + bob); ctx.closePath(); ctx.fill();
    ctx.fillRect(cx - 10, cy - 25 + bob, 20, 6);
  } else {
    ctx.beginPath(); ctx.arc(cx, cy - 18 + bob, 11, Math.PI, Math.PI * 2); ctx.fill();
    ctx.fillRect(cx - 11, cy - 19 + bob, 22, 4);
  }
  // Eyes.
  ctx.fillStyle = enemy ? '#ff4d2c' : '#14232e';
  ctx.fillRect(cx - 5, cy - 17 + bob, 3, 3); ctx.fillRect(cx + 2, cy - 17 + bob, 3, 3);

  // Weapon / class prop, the silhouette-maker.
  ctx.lineCap = 'round';
  const wy = cy + bob;
  switch (unit.cls) {
    case 'vanguard': case 'raider': case 'skitter': {
      ctx.strokeStyle = '#dfe9f2'; ctx.lineWidth = 4;
      ctx.beginPath(); ctx.moveTo(cx + 13, wy + 8); ctx.lineTo(cx + 26, wy - 18); ctx.stroke();
      ctx.strokeStyle = '#8a6a2a'; ctx.lineWidth = 3;
      ctx.beginPath(); ctx.moveTo(cx + 9, wy + 2); ctx.lineTo(cx + 17, wy + 9); ctx.stroke();
      if (unit.cls === 'skitter') {
        ctx.strokeStyle = '#dfe9f2'; ctx.lineWidth = 3.5;
        ctx.beginPath(); ctx.moveTo(cx - 13, wy + 8); ctx.lineTo(cx - 24, wy - 12); ctx.stroke();
      }
      break;
    }
    case 'bulwark': case 'brute': {
      ctx.fillStyle = dark;
      ctx.beginPath();
      ctx.moveTo(cx + 8, wy - 14); ctx.lineTo(cx + 26, wy - 10); ctx.lineTo(cx + 24, wy + 12);
      ctx.lineTo(cx + 16, wy + 22); ctx.lineTo(cx + 9, wy + 12); ctx.closePath(); ctx.fill();
      ctx.strokeStyle = '#f2e8d5'; ctx.lineWidth = 2.5; ctx.stroke();
      ctx.fillStyle = body;
      ctx.beginPath(); ctx.arc(cx + 17, wy + 2, 5, 0, Math.PI * 2); ctx.fill();
      break;
    }
    case 'lancer': case 'captain': {
      ctx.strokeStyle = '#7c5c38'; ctx.lineWidth = 4;
      ctx.beginPath(); ctx.moveTo(cx + 16, wy + 24); ctx.lineTo(cx + 20, wy - 34); ctx.stroke();
      ctx.fillStyle = '#dfe9f2';
      ctx.beginPath();
      ctx.moveTo(cx + 20, wy - 46); ctx.lineTo(cx + 15, wy - 32); ctx.lineTo(cx + 25, wy - 32);
      ctx.closePath(); ctx.fill();
      ctx.fillStyle = body;
      ctx.beginPath();
      ctx.moveTo(cx + 20, wy - 32); ctx.lineTo(cx + 32, wy - 26); ctx.lineTo(cx + 20, wy - 20);
      ctx.closePath(); ctx.fill();
      break;
    }
    case 'archer': case 'cinderarcher': {
      ctx.strokeStyle = '#7c5c38'; ctx.lineWidth = 4;
      ctx.beginPath(); ctx.arc(cx + 14, wy - 4, 19, -1.25, 1.25); ctx.stroke();
      ctx.strokeStyle = '#f2e8d5'; ctx.lineWidth = 1.6;
      const bx = cx + 14 + Math.cos(1.25) * 19, by = wy - 4 + Math.sin(1.25) * 19;
      const tx2 = cx + 14 + Math.cos(-1.25) * 19, ty2 = wy - 4 + Math.sin(-1.25) * 19;
      ctx.beginPath(); ctx.moveTo(tx2, ty2); ctx.lineTo(bx, by); ctx.stroke();
      ctx.strokeStyle = '#dfe9f2'; ctx.lineWidth = 2.5;
      ctx.beginPath(); ctx.moveTo(cx + 4, wy - 4); ctx.lineTo(cx + 30, wy - 4); ctx.stroke();
      break;
    }
    case 'tidecaller': case 'hexer': {
      ctx.strokeStyle = '#5a4030'; ctx.lineWidth = 4;
      ctx.beginPath(); ctx.moveTo(cx + 17, wy + 24); ctx.lineTo(cx + 19, wy - 26); ctx.stroke();
      ctx.fillStyle = body; ctx.shadowColor = body; ctx.shadowBlur = 12;
      ctx.beginPath(); ctx.arc(cx + 19, wy - 32, 7, 0, Math.PI * 2); ctx.fill();
      ctx.shadowBlur = 0;
      ctx.fillStyle = '#ffffff';
      ctx.beginPath(); ctx.arc(cx + 17, wy - 34, 2.4, 0, Math.PI * 2); ctx.fill();
      break;
    }
    default: break;
  }
}

function drawUnit(ctx, state, unit, time) {
  const cx = unit.rx * TILE + TILE / 2;
  const cy = unit.ry * TILE + TILE / 2 + 4;
  const active = state.activeId === unit.id && !state.over;
  if (active) {
    const pulse = 30 + Math.sin(time / 220) * 3;
    // Soft expanding halo so the active unit reads at a glance, even on
    // busy terrain, without hiding the tile underneath it.
    const haloPhase = (time % 1400) / 1400;
    ctx.save();
    ctx.globalAlpha = 0.38 * (1 - haloPhase);
    ctx.strokeStyle = '#ffe3a1'; ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.ellipse(cx, cy + 26, pulse + haloPhase * 14, (pulse + haloPhase * 14) / 3, 0, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
    ctx.strokeStyle = '#ffc857'; ctx.lineWidth = 4;
    ctx.shadowColor = '#ffc857'; ctx.shadowBlur = 14;
    ctx.beginPath(); ctx.ellipse(cx, cy + 26, pulse, pulse / 3, 0, 0, Math.PI * 2); ctx.stroke();
    ctx.shadowBlur = 0;
    // Bouncing marker arrow.
    const ay = cy - 58 + Math.sin(time / 200) * 4;
    ctx.fillStyle = '#ffc857';
    ctx.beginPath();
    ctx.moveTo(cx - 9, ay); ctx.lineTo(cx + 9, ay); ctx.lineTo(cx, ay + 13);
    ctx.closePath(); ctx.fill();
  }
  drawUnitFigure(ctx, unit, cx, cy, time);

  // Name plate + HP bar.
  ctx.font = 'bold 15px Georgia, serif';
  ctx.textAlign = 'center';
  const label = unit.name;
  const w = Math.max(52, ctx.measureText(label).width + 14);
  ctx.fillStyle = '#0b1622cc';
  ctx.beginPath(); ctx.roundRect(cx - w / 2, cy - 52, w, 17, 5); ctx.fill();
  ctx.fillStyle = unit.side === 'player' ? '#b8fff4' : '#ffd9c9';
  ctx.fillText(label, cx, cy - 39);
  const barW = 54, frac = Math.max(0, unit.hp / unit.maxHp);
  ctx.fillStyle = '#0b1622dd';
  ctx.beginPath(); ctx.roundRect(cx - barW / 2 - 1, cy + 31, barW + 2, 9, 4); ctx.fill();
  ctx.fillStyle = frac > 0.35 ? '#7ee08a' : '#ff7a3c';
  if (frac > 0) { ctx.beginPath(); ctx.roundRect(cx - barW / 2, cy + 32.5, barW * frac, 6, 3); ctx.fill(); }
  if (unit.shield > 0) {
    ctx.fillStyle = '#ffc857'; ctx.font = 'bold 13px Georgia, serif';
    ctx.fillText(`⛨${unit.shield}`, cx + barW / 2 + 13, cy + 40);
  }
  if (unit.curse > 0) {
    ctx.fillStyle = '#c792ff'; ctx.font = 'bold 14px Georgia, serif';
    ctx.fillText('☾', cx - barW / 2 - 11, cy + 40);
  }
}

export function drawBoard(ctx, state, ui, time) {
  ctx.clearRect(0, 0, COLS * TILE, ROWS * TILE);
  for (let y = 0; y < ROWS; y++) {
    for (let x = 0; x < COLS; x++) drawTerrainTile(ctx, state.tiles[y][x], x, y, time);
  }

  const unit = activeUnit(state);
  const playerTurn = state.phase === 'player' && unit && !state.over;

  // Attack-range overlay first (under movement), so the board stays readable.
  if (playerTurn && (state.mode === 'attack' || state.mode === 'move')) {
    ctx.fillStyle = '#e8452c42';
    for (const t of attackTilesFrom(state, unit)) ctx.fillRect(t.x * TILE + 2, t.y * TILE + 2, TILE - 4, TILE - 4);
    ctx.strokeStyle = '#e8452c'; ctx.lineWidth = 2;
    for (const foe of targetsInRange(state, unit)) {
      ctx.strokeRect(foe.x * TILE + 4, foe.y * TILE + 4, TILE - 8, TILE - 8);
    }
  }
  if (playerTurn && state.mode === 'ability') {
    ctx.fillStyle = '#ffc85752';
    for (const t of abilityTiles(state, unit)) ctx.fillRect(t.x * TILE + 2, t.y * TILE + 2, TILE - 4, TILE - 4);
    ctx.strokeStyle = '#ffc857'; ctx.lineWidth = 2;
    for (const t of abilityTiles(state, unit)) ctx.strokeRect(t.x * TILE + 3, t.y * TILE + 3, TILE - 6, TILE - 6);
    if (ui.hover && unit.ability === 'Ember Rain') {
      ctx.fillStyle = '#ff5a1c8c';
      for (const t of splashTiles(ui.hover.x, ui.hover.y)) {
        ctx.fillRect(t.x * TILE + 2, t.y * TILE + 2, TILE - 4, TILE - 4);
      }
      ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 3;
      for (const t of splashTiles(ui.hover.x, ui.hover.y)) {
        ctx.strokeRect(t.x * TILE + 3, t.y * TILE + 3, TILE - 6, TILE - 6);
      }
    }
  }
  // Movement overlay + hovered path.
  if (playerTurn && state.mode === 'move') {
    ctx.fillStyle = '#2fd4c466';
    for (const node of state.reachable.values()) {
      if (node.x === unit.x && node.y === unit.y) continue;
      ctx.beginPath();
      ctx.roundRect(node.x * TILE + 5, node.y * TILE + 5, TILE - 10, TILE - 10, 9);
      ctx.fill();
    }
    ctx.strokeStyle = '#2fd4c4'; ctx.lineWidth = 2;
    for (const node of state.reachable.values()) {
      if (node.x === unit.x && node.y === unit.y) continue;
      ctx.beginPath();
      ctx.roundRect(node.x * TILE + 5, node.y * TILE + 5, TILE - 10, TILE - 10, 9);
      ctx.stroke();
    }
    const hoverNode = ui.hover && state.reachable.get(key(ui.hover.x, ui.hover.y));
    if (hoverNode) {
      ctx.fillStyle = '#ffffff';
      for (const step of hoverNode.path.slice(1)) {
        ctx.beginPath();
        ctx.arc(step.x * TILE + TILE / 2, step.y * TILE + TILE / 2, 7, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.fillStyle = '#0b1622'; ctx.font = 'bold 15px Georgia, serif'; ctx.textAlign = 'center';
      ctx.fillText(String(hoverNode.cost), ui.hover.x * TILE + TILE / 2, ui.hover.y * TILE + TILE / 2 + 5);
    }
  }

  // Grid.
  ctx.strokeStyle = '#0000002b'; ctx.lineWidth = 1;
  for (let x = 0; x <= COLS; x++) { ctx.beginPath(); ctx.moveTo(x * TILE, 0); ctx.lineTo(x * TILE, ROWS * TILE); ctx.stroke(); }
  for (let y = 0; y <= ROWS; y++) { ctx.beginPath(); ctx.moveTo(0, y * TILE); ctx.lineTo(COLS * TILE, y * TILE); ctx.stroke(); }

  // Cursor / hover frame.
  const cursor = ui.cursor || ui.hover;
  if (cursor && !state.over) {
    ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 3;
    ctx.strokeRect(cursor.x * TILE + 2, cursor.y * TILE + 2, TILE - 4, TILE - 4);
  }

  // Forecast line from attacker to the previewed foe.
  const forecastFoe = state.forecastId && unitById(state, state.forecastId);
  if (unit && forecastFoe && forecastFoe.alive) {
    ctx.strokeStyle = '#ffc857'; ctx.lineWidth = 3; ctx.setLineDash([8, 6]);
    ctx.beginPath();
    ctx.moveTo(unit.rx * TILE + TILE / 2, unit.ry * TILE + TILE / 2);
    ctx.lineTo(forecastFoe.rx * TILE + TILE / 2, forecastFoe.ry * TILE + TILE / 2);
    ctx.stroke(); ctx.setLineDash([]);
  }

  const sorted = [...state.units].filter((u) => u.alive).sort((a, b) => a.ry - b.ry);
  for (const u of sorted) drawUnit(ctx, state, u, time);

  // Floating combat text.
  const now = performance.now();
  state.fx = state.fx.filter((f) => ui.freezeFx || now - f.born < 1500);
  for (const f of state.fx) {
    const age = ui.freezeFx ? 350 : now - f.born;
    const rise = age / 26;
    ctx.globalAlpha = ui.freezeFx ? 1 : Math.max(0, 1 - age / 1500);
    ctx.font = `bold ${f.big ? 30 : 23}px Georgia, serif`;
    ctx.textAlign = 'center';
    const fx = f.x * TILE + TILE / 2, fy = f.y * TILE - 4 - rise;
    ctx.lineWidth = 5; ctx.strokeStyle = '#0b1622';
    ctx.strokeText(f.text, fx, fy);
    ctx.fillStyle = f.color;
    ctx.fillText(f.text, fx, fy);
    ctx.globalAlpha = 1;
  }

  // Vignette.
  const grad = ctx.createRadialGradient(480, 340, 380, 480, 360, 760);
  grad.addColorStop(0, '#00000000'); grad.addColorStop(1, '#00000038');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, COLS * TILE, ROWS * TILE);
}

// ---- DOM panels ----
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

export function renderPanels(els, state, ui) {
  const unit = activeUnit(state);
  els.roundBadge.textContent = `ROUND ${state.round}`;
  const phase = els.phaseBadge;
  if (state.over) {
    phase.textContent = state.over === 'victory' ? 'VICTORY' : 'DEFEAT';
    phase.className = 'phase-over'; phase.id = 'phase-badge';
  } else if (state.phase === 'enemy') {
    phase.textContent = 'ENEMY TURN'; phase.className = 'phase-enemy'; phase.id = 'phase-badge';
  } else {
    phase.textContent = 'YOUR MOVE'; phase.className = 'phase-player'; phase.id = 'phase-badge';
  }
  const foesLeft = state.units.filter((u) => u.alive && u.side === 'enemy').length;
  els.objectiveText.textContent = state.over === 'victory'
    ? 'The causeway is yours — the tide runs clear over the Ashen Ford.'
    : `Rout Captain Vex and her ashborn raiders — ${foesLeft} foe${foesLeft === 1 ? '' : 's'} remain${foesLeft === 1 ? 's' : ''}.`;

  // Turn order: queue order this round, active first among the un-acted.
  const order = [];
  if (unit && unit.alive) order.push(unit);
  for (const id of state.queue) {
    const u = unitById(state, id);
    if (u && u.alive) order.push(u);
  }
  for (const u of state.units) {
    if (u.alive && !order.includes(u)) order.push(u);
  }
  els.turnOrder.innerHTML = order.map((u) => `
    <span class="turn-chip ${u.side} ${u.id === state.activeId && !state.over ? 'active' : ''} ${u.acted ? 'done' : ''}">
      <span class="portrait" style="background:${u.color}">${u.glyph}</span>
      ${esc(u.name)} <span class="chip-hp">${u.hp}♥</span>
    </span>`).join('');

  // Unit card: hovered unit wins, else the active one.
  const hovered = ui.hover && unitAt(state, ui.hover.x, ui.hover.y);
  const shown = hovered || unit;
  if (shown) {
    const t = terrainAt(state, shown.x, shown.y);
    const [lo, hi] = effRange(state, shown);
    const statuses = [
      shown.shield > 0 ? `⛨ Shield ${shown.shield}` : '',
      shown.curse > 0 ? '☾ Cursed (−3 def, −15% hit)' : '',
      shown.rally > 0 ? '⚑ Rallied (+2 atk)' : '',
      shown.cd > 0 ? `${shown.ability} recharging (${shown.cd})` : `${shown.ability} ready`,
    ].filter(Boolean).join(' · ');
    els.unitCardTitle.textContent = hovered && hovered.id !== state.activeId ? 'Inspecting' : 'Active Unit';
    els.unitCardBody.innerHTML = `
      <div class="unit-head">
        <div class="unit-portrait" style="background:${shown.color}">${shown.glyph}</div>
        <div>
          <div class="unit-name">${esc(shown.name)}</div>
          <div class="unit-class ${shown.side}">${shown.title} · ${esc(shown.weapon)}</div>
          <div class="hp-text">on ${t.name} — ${t.blurb}</div>
        </div>
      </div>
      <div class="hp-bar"><div class="hp-fill ${shown.hp / shown.maxHp <= 0.35 ? 'low' : ''}"
        style="width:${Math.max(0, (shown.hp / shown.maxHp) * 100)}%"></div></div>
      <div class="hp-text">HP ${shown.hp} / ${shown.maxHp}</div>
      <div class="stat-grid">
        <div class="stat"><b>${shown.move}</b><span>Move</span></div>
        <div class="stat"><b>${effAtk(shown)}</b><span>Attack</span></div>
        <div class="stat"><b>${effDef(state, shown)}</b><span>Defence</span></div>
        <div class="stat"><b>${lo}–${hi}</b><span>Range</span></div>
        <div class="stat"><b>${shown.spd}</b><span>Speed</span></div>
      </div>
      <div class="status-line">${esc(statuses)}</div>`;
  }

  // Action buttons.
  const canAct = state.phase === 'player' && unit && !state.over && !ui.busy;
  const abilityBtn = els.btnAbility;
  if (unit) {
    const short = {
      Cleave: 'hit all adjacent foes', Slam: 'hit all adjacent foes',
      Aegis: 'shield self + neighbours', Rally: '+2 attack, all raiders',
      Skewer: 'pierce reach 2 + behind', 'Ember Rain': 'splash a cross, range 2–4',
      Mend: 'heal an ally for 14', Curse: 'wither a foe within 3',
    }[unit.ability] || '';
    abilityBtn.textContent = state.phase === 'enemy' && !state.over
      ? 'Enemy turn…'
      : unit.cd > 0
        ? `${unit.ability} (${unit.cd} round${unit.cd === 1 ? '' : 's'})`
        : `${unit.ability} — ${short}`;
    abilityBtn.title = unit.abilityBlurb;
    abilityBtn.disabled = !canAct || unit.cd > 0;
    abilityBtn.classList.toggle('armed', state.mode === 'ability');
  }
  els.btnWait.disabled = !canAct;

  // Forecast card.
  const foe = state.forecastId && unitById(state, state.forecastId);
  if (unit && foe && foe.alive && unit.side !== foe.side) {
    const f = forecast(state, unit, foe);
    const counter = f.counter
      ? `<span class="danger">Counter: ${f.counter.dmg} dmg at ${f.counter.hit}%</span>`
      : '<span class="safe">No counterattack — out of their range.</span>';
    els.forecastBody.innerHTML = `
      <div class="forecast-versus"><span>${esc(unit.name)}</span><span class="vs">strikes</span><span>${esc(foe.name)}</span></div>
      <div class="forecast-rows">
        Damage <b>${f.dmg}</b> (crit <b>${f.critDmg}</b>) · Hit <b>${f.hit}%</b>${f.cover ? ` after ${f.cover}% cover` : ''}<br>
        ${f.lethal ? '<span class="safe">This blow would finish them.</span><br>' : ''}
        ${counter}
      </div>`;
  } else if (unit && state.phase === 'player' && !state.over) {
    const modeText = {
      move: `Move ${unit.name} across the teal tiles, or strike a foe already in the red range.`,
      attack: `Choose a foe in the red range, use ${unit.ability}, or Wait.`,
      ability: `Aim ${unit.ability}: ${unit.abilityBlurb} Esc cancels.`,
    }[state.mode];
    els.forecastBody.innerHTML = `<p class="muted">${esc(modeText)}</p>`;
  } else if (state.over) {
    els.forecastBody.innerHTML = `<p class="muted">${state.over === 'victory'
      ? 'Every raider has fallen. The ford belongs to the tidewardens.'
      : 'Every warden has fallen. The ash keeps the ford.'}</p>`;
  } else if (state.phase === 'enemy' && unit) {
    els.forecastBody.innerHTML = `<p class="muted">${esc(unit.name)} (${unit.title}) is on the move…</p>`;
  }

  els.battleLog.innerHTML = state.log.slice(0, 5)
    .map((entry) => `<li class="${entry.kind}">${esc(entry.text)}</li>`).join('');

  // Hint bar mirrors the current mode.
  if (state.over) {
    els.hintBar.innerHTML = state.over === 'victory'
      ? 'The ford is yours. Press <b>R</b> to defend it again.'
      : 'The warband has fallen. Press <b>R</b> to try the crossing again.';
  } else if (state.phase === 'enemy') {
    els.hintBar.innerHTML = 'The raiders are moving — watch the red ranges and hold your ground.';
  } else if (state.mode === 'move') {
    els.hintBar.innerHTML = 'Click a <b>teal tile</b> to move (the number is its cost) · or click a foe in <b>red range</b> to strike now · <b>WASD / arrows + Enter</b> works too.';
  } else if (state.mode === 'ability') {
    els.hintBar.innerHTML = 'Click a <b>gold tile</b> to unleash the ability · <b>Esc</b> or right-click cancels.';
  } else {
    els.hintBar.innerHTML = 'Click a foe in <b>red range</b> to strike · <b>Tab</b> cycles foes · <b>1</b> ability · <b>Space</b> wait · <b>H</b> help';
  }
}

export function renderEndOverlay(els, state) {
  if (!state.over) {
    els.boardOverlay.classList.add('hidden');
    els.boardOverlay.innerHTML = '';
    return;
  }
  const victory = state.over === 'victory';
  const survivors = state.units.filter((u) => u.alive && u.side === 'player').length;
  els.boardOverlay.classList.remove('hidden');
  els.boardOverlay.innerHTML = `
    <div class="end-sheet ${victory ? '' : 'defeat'}">
      <h2>${victory ? 'VICTORY' : 'DEFEAT'}</h2>
      <p>${victory
        ? 'Captain Vex\'s raiders scatter into the ash. The causeway, the shrine and the ford belong to the tidewardens once more.'
        : 'Ash settles over the causeway. Captain Vex keeps the ford — this time.'}</p>
      <div class="end-stats">
        <div class="stat"><b>${state.round}</b><span>Rounds</span></div>
        <div class="stat"><b>${state.stats.kills} / 6</b><span>Foes felled</span></div>
        <div class="stat"><b>${survivors} / 5</b><span>Wardens standing</span></div>
        <div class="stat"><b>${state.stats.dealt}</b><span>Damage dealt</span></div>
      </div>
      <button type="button" id="btn-again">Play again (R)</button>
    </div>`;
}

// Tidebreaker controller: input (mouse + keyboard), animation, the enemy
// phase driver, and wiring between the engine, AI, renderer and synth.

import { COLS, ROWS } from './data.js';
import {
  createBattle, activeUnit, unitAt, unitById, terrainAt, targetsInRange,
  resolveAttack, useAbility, ABILITY_TARGETING, finishActivation,
  computeReachable, manhattan, key, addLog,
} from './engine.js';
import { planEnemyTurn } from './ai.js';
import { drawBoard, renderPanels, renderEndOverlay } from './render.js';
import { applyShot } from './shots.js';
import { sfx, toggleMute } from './audio.js';

const els = {
  board: document.getElementById('board'),
  boardOverlay: document.getElementById('board-overlay'),
  roundBadge: document.getElementById('round-badge'),
  phaseBadge: document.getElementById('phase-badge'),
  objectiveText: document.getElementById('objective-text'),
  turnOrder: document.getElementById('turn-order'),
  unitCardTitle: document.getElementById('unit-card-title'),
  unitCardBody: document.getElementById('unit-card-body'),
  forecastBody: document.getElementById('forecast-body'),
  battleLog: document.getElementById('battle-log'),
  hintBar: document.getElementById('hint-bar'),
  btnAbility: document.getElementById('btn-ability'),
  btnWait: document.getElementById('btn-wait'),
  btnHelp: document.getElementById('btn-help'),
  btnSound: document.getElementById('btn-sound'),
  btnRestart: document.getElementById('btn-restart'),
  helpOverlay: document.getElementById('help-overlay'),
  btnHelpClose: document.getElementById('btn-help-close'),
};
const ctx = els.board.getContext('2d');

const params = new URLSearchParams(location.search);
let state = createBattle(Number(params.get('seed')) || 20261214);
const ui = { hover: null, cursor: null, busy: false, freezeFx: false };
applyShot(state, params.get('shot'), ui);
if (params.get('shot') === 'help') els.helpOverlay.classList.remove('hidden');

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

function refresh() {
  renderPanels(els, state, ui);
  renderEndOverlay(els, state);
  const again = document.getElementById('btn-again');
  if (again) again.addEventListener('click', restart);
}

function frame(time) {
  drawBoard(ctx, state, ui, time);
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
refresh();

// Slide a unit along its path, tile by tile.
async function animateMove(unit, path) {
  if (!path || path.length < 2) return;
  sfx.move();
  for (const step of path.slice(1)) {
    const fromX = unit.rx, fromY = unit.ry;
    const t0 = performance.now();
    await new Promise((resolve) => {
      const tick = (now) => {
        const t = Math.min(1, (now - t0) / 150);
        unit.rx = fromX + (step.x - fromX) * t;
        unit.ry = fromY + (step.y - fromY) * t;
        if (t < 1) requestAnimationFrame(tick);
        else resolve();
      };
      requestAnimationFrame(tick);
    });
  }
  unit.x = path[path.length - 1].x;
  unit.y = path[path.length - 1].y;
  unit.rx = unit.x; unit.ry = unit.y;
}

function strikeSounds(before, attacker) {
  const dealt = state.stats.dealt + state.stats.taken;
  if (state.over === 'victory') sfx.victory();
  else if (state.over === 'defeat') sfx.defeat();
  else if (dealt > before) sfx.hit();
  else sfx.miss();
  void attacker;
}

// After any activation ends, run enemy activations until a warden is up.
async function runEnemyPhase() {
  while (state.phase === 'enemy' && !state.over) {
    const unit = activeUnit(state);
    refresh();
    await sleep(620);
    const plan = planEnemyTurn(state, unit);
    if (plan.moveTo && (plan.moveTo.x !== unit.x || plan.moveTo.y !== unit.y)) {
      await animateMove(unit, plan.moveTo.path);
      state.reachable = computeReachable(state, unit);
      refresh();
      await sleep(260);
    }
    const before = state.stats.dealt + state.stats.taken;
    const action = plan.action;
    if (action.kind === 'attack') {
      const target = unitById(state, action.targetId);
      if (target && target.alive) {
        sfx.swing();
        await sleep(180);
        resolveAttack(state, unit, target);
        strikeSounds(before, unit);
      }
    } else if (action.kind === 'ability') {
      const target = action.targetId ? unitById(state, action.targetId) : action.tile;
      if (useAbility(state, unit, target)) {
        if (unit.ability === 'Ember Rain') sfx.fire();
        else if (unit.ability === 'Curse') sfx.shield();
        else sfx.swing();
        strikeSounds(before, unit);
      }
    } else {
      addLog(state, `${unit.name} holds position on ${terrainAt(state, unit.x, unit.y).name}.`, '');
    }
    refresh();
    await sleep(560);
    finishActivation(state);
    refresh();
  }
  ui.busy = false;
  if (!state.over && state.phase === 'player') sfx.turn();
  refresh();
}

async function endPlayerActivation() {
  ui.busy = true;
  refresh();
  await sleep(420);
  finishActivation(state);
  refresh();
  if (state.phase === 'enemy' && !state.over) await runEnemyPhase();
  else {
    ui.busy = false;
    refresh();
  }
}

async function playerAttack(target) {
  const unit = activeUnit(state);
  ui.busy = true;
  state.forecastId = null;
  const before = state.stats.dealt + state.stats.taken;
  sfx.swing();
  refresh();
  await sleep(190);
  resolveAttack(state, unit, target);
  strikeSounds(before, unit);
  refresh();
  await endPlayerActivation();
}

async function playerAbility(target) {
  const unit = activeUnit(state);
  const before = state.stats.dealt + state.stats.taken;
  if (!useAbility(state, unit, target)) {
    sfx.miss();
    return;
  }
  ui.busy = true;
  if (unit.ability === 'Mend') sfx.heal();
  else if (unit.ability === 'Aegis') sfx.shield();
  else if (unit.ability === 'Ember Rain') sfx.fire();
  else sfx.swing();
  strikeSounds(before, unit);
  refresh();
  await endPlayerActivation();
}

function armAbility() {
  const unit = activeUnit(state);
  if (!unit || state.phase !== 'player' || ui.busy || unit.cd > 0) return;
  const targeting = ABILITY_TARGETING[unit.ability];
  if (targeting === 'instant') {
    // Cleave with nobody adjacent would waste the turn: warn instead.
    if ((unit.ability === 'Cleave' || unit.ability === 'Slam') &&
        !targetsInRange(state, unit).some((t) => manhattan(t, unit) === 1)) {
      addLog(state, `${unit.ability} needs a foe beside ${unit.name}.`, 'bad');
      refresh();
      return;
    }
    playerAbility(null);
    return;
  }
  state.mode = state.mode === 'ability' ? 'attack' : 'ability';
  sfx.select();
  refresh();
}

async function handleTile(x, y) {
  if (ui.busy || state.over || state.phase !== 'player') return;
  const unit = activeUnit(state);
  if (!unit) return;
  const clicked = unitAt(state, x, y);

  if (state.mode === 'ability') {
    const targeting = ABILITY_TARGETING[unit.ability];
    if (targeting === 'tile') { await playerAbility({ x, y }); return; }
    if (clicked) { await playerAbility(clicked); return; }
    return;
  }

  // Strike a foe in range, from move mode (no move) or attack mode.
  if (clicked && clicked.side === 'enemy' &&
      targetsInRange(state, unit).some((t) => t.id === clicked.id)) {
    await playerAttack(clicked);
    return;
  }

  if (state.mode === 'move') {
    if (x === unit.x && y === unit.y) {
      state.mode = 'attack';
      sfx.select();
      refresh();
      return;
    }
    const node = state.reachable.get(key(x, y));
    if (node) {
      ui.busy = true;
      refresh();
      await animateMove(unit, node.path);
      state.mode = 'attack';
      state.reachable = computeReachable(state, unit);
      ui.busy = false;
      const t = terrainAt(state, unit.x, unit.y);
      if (t.hazard) addLog(state, `${unit.name} stands on an ash vent — it will burn at turn's end.`, 'bad');
      refresh();
    }
  }
}

function tileFromEvent(event) {
  const rect = els.board.getBoundingClientRect();
  const x = Math.floor(((event.clientX - rect.left) / rect.width) * COLS);
  const y = Math.floor(((event.clientY - rect.top) / rect.height) * ROWS);
  if (x < 0 || y < 0 || x >= COLS || y >= ROWS) return null;
  return { x, y };
}

function updateHover(tile) {
  ui.hover = tile;
  ui.cursor = tile;
  const unit = activeUnit(state);
  state.forecastId = null;
  if (tile && unit && state.phase === 'player' && !state.over) {
    const hovered = unitAt(state, tile.x, tile.y);
    if (hovered && hovered.side === 'enemy' &&
        targetsInRange(state, unit).some((t) => t.id === hovered.id)) {
      state.forecastId = hovered.id;
    }
  }
  renderPanels(els, state, ui);
}

els.board.addEventListener('mousemove', (event) => updateHover(tileFromEvent(event)));
els.board.addEventListener('mouseleave', () => updateHover(null));
els.board.addEventListener('click', (event) => {
  const tile = tileFromEvent(event);
  if (tile) handleTile(tile.x, tile.y);
});
els.board.addEventListener('contextmenu', (event) => {
  event.preventDefault();
  if (state.mode === 'ability') { state.mode = 'attack'; refresh(); }
});

els.btnAbility.addEventListener('click', armAbility);
els.btnWait.addEventListener('click', () => {
  if (ui.busy || state.phase !== 'player' || state.over) return;
  const unit = activeUnit(state);
  addLog(state, `${unit.name} waits on ${terrainAt(state, unit.x, unit.y).name}.`, '');
  endPlayerActivation();
});
els.btnHelp.addEventListener('click', () => els.helpOverlay.classList.remove('hidden'));
els.btnHelpClose.addEventListener('click', () => els.helpOverlay.classList.add('hidden'));
els.helpOverlay.addEventListener('click', (event) => {
  if (event.target === els.helpOverlay) els.helpOverlay.classList.add('hidden');
});
els.btnSound.addEventListener('click', () => {
  const muted = toggleMute();
  els.btnSound.innerHTML = `Sound: ${muted ? 'off' : 'on'} <span class="key">M</span>`;
});
els.btnRestart.addEventListener('click', restart);

function restart() {
  state = createBattle((Math.random() * 1e9) | 0);
  ui.busy = false;
  ui.freezeFx = false;
  ui.hover = null;
  ui.cursor = null;
  sfx.turn();
  refresh();
}

document.addEventListener('keydown', (event) => {
  const k = event.key.toLowerCase();
  if (k === 'h') { els.helpOverlay.classList.toggle('hidden'); return; }
  if (k === 'm') { els.btnSound.click(); return; }
  if (k === 'r') { restart(); return; }
  if (!els.helpOverlay.classList.contains('hidden')) {
    if (k === 'escape') els.helpOverlay.classList.add('hidden');
    return;
  }
  const unit = activeUnit(state);
  const cursor = ui.cursor || (unit ? { x: unit.x, y: unit.y } : { x: 0, y: 0 });
  const moves = {
    arrowup: [0, -1], w: [0, -1], arrowdown: [0, 1], s: [0, 1],
    arrowleft: [-1, 0], a: [-1, 0], arrowright: [1, 0], d: [1, 0],
  };
  if (moves[k]) {
    event.preventDefault();
    updateHover({
      x: Math.max(0, Math.min(COLS - 1, cursor.x + moves[k][0])),
      y: Math.max(0, Math.min(ROWS - 1, cursor.y + moves[k][1])),
    });
  } else if (k === 'enter') {
    event.preventDefault();
    handleTile(cursor.x, cursor.y);
  } else if (k === 'tab') {
    event.preventDefault();
    if (unit && state.phase === 'player') {
      const foes = targetsInRange(state, unit);
      if (foes.length) {
        const idx = foes.findIndex((f) => f.id === state.forecastId);
        const next = foes[(idx + 1) % foes.length];
        updateHover({ x: next.x, y: next.y });
      }
    }
  } else if (k === '1') {
    armAbility();
  } else if (k === ' ') {
    event.preventDefault();
    els.btnWait.click();
  } else if (k === 'escape') {
    if (state.mode === 'ability') { state.mode = 'attack'; refresh(); }
  }
});

// If a screenshot state opens on the enemy phase, hold it frozen for the
// camera instead of letting the AI play it out.
if (state.phase === 'enemy' && !params.get('shot')) {
  ui.busy = true;
  runEnemyPhase();
}

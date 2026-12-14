// Screenshot states (?shot=1..4): real mid-battle positions reached by
// playing the same rules, frozen so the maker can photograph the game.
// 1 = move + attack range + forecast, 2 = enemy turn, 3 = victory,
// 4 = Ember Rain targeting. No shot param = a fresh battle.

import {
  unitById, computeReachable, addLog, checkEnd,
} from './engine.js';

function place(state, id, x, y, hp) {
  const u = unitById(state, id);
  u.x = x; u.y = y; u.rx = x; u.ry = y;
  if (hp !== undefined) u.hp = hp;
  return u;
}

function setTurn(state, activeId, queueIds, actedIds = []) {
  for (const u of state.units) u.acted = actedIds.includes(u.id);
  state.activeId = activeId;
  state.queue = [...queueIds];
  const active = unitById(state, activeId);
  state.phase = active.side === 'player' ? 'player' : 'enemy';
  state.mode = 'move';
  state.reachable = computeReachable(state, active);
}

function fx(state, x, y, text, color, big = false) {
  state.fx.push({ x, y, text, color, big, born: performance.now() });
}

function midBattle(state) {
  state.round = 2;
  state.log = [];
  place(state, 'mara', 6, 4, 26);
  place(state, 'odo', 5, 4, 35).shield = 7;
  place(state, 'sen', 6, 6, 22);
  place(state, 'ivy', 4, 3, 26);
  place(state, 'wren', 4, 5, 24);
  place(state, 'vex', 8, 4, 38);
  place(state, 'ruk', 7, 4, 17);
  place(state, 'garr', 8, 6, 40);
  place(state, 'nyx', 10, 2, 22);
  place(state, 'pale', 10, 7, 23);
  const tik = place(state, 'tik', 7, 6, 0);
  tik.alive = false;
  state.stats = { dealt: 41, taken: 27, kills: 1, lost: 0 };
}

export function applyShot(state, shot, ui) {
  if (!shot) return false;
  ui.freezeFx = true;

  if (shot === '1') {
    midBattle(state);
    setTurn(state, 'mara', ['sen', 'nyx', 'wren', 'vex', 'odo', 'garr', 'pale'], ['ruk', 'ivy']);
    state.forecastId = 'ruk';
    ui.hover = { x: 6, y: 3 };
    ui.cursor = { x: 6, y: 3 };
    addLog(state, '— Round 2 —', '');
    addLog(state, 'Ruk hits Mara for 7.', 'bad');
    addLog(state, 'Sen skewers Tik for 11 — a critical blow!', 'good');
    addLog(state, 'Tik falls!', 'good');
    addLog(state, 'Ivy burns Ruk for 8 from the fordgrass.', 'good');
    fx(state, 7, 4, '-8', '#ffffff');
    return true;
  }

  if (shot === '2') {
    midBattle(state);
    place(state, 'mara', 6, 4, 17);
    place(state, 'vex', 7, 4, 34);
    place(state, 'ruk', 8, 3, 12);
    place(state, 'sen', 7, 5, 19);
    place(state, 'ivy', 2, 4, 26);
    unitById(state, 'odo').curse = 2;
    for (const id of ['vex', 'ruk', 'garr', 'nyx', 'pale']) unitById(state, id).rally = 2;
    setTurn(state, 'vex', ['odo', 'garr', 'wren', 'pale'], ['sen', 'nyx', 'mara', 'ruk', 'ivy']);
    state.forecastId = 'mara';
    ui.hover = { x: 6, y: 4 };
    ui.cursor = { x: 6, y: 4 };
    addLog(state, 'Mara cleaves Ruk for 7.', 'good');
    addLog(state, 'Capt. Vex rallies the raiders — +2 attack!', 'bad');
    addLog(state, 'Pale curses Odo — defence and aim wither.', 'bad');
    addLog(state, 'Capt. Vex hits Mara for 9 — a critical blow!', 'bad');
    addLog(state, 'Nyx misses Ivy — Saltpine Forest cover (64% to hit).', 'good');
    fx(state, 6, 4, '-9 CRIT', '#ffc857', true);
    fx(state, 2, 4, 'MISS', '#cfe3ee');
    return true;
  }

  if (shot === '3') {
    state.round = 5;
    state.log = [];
    place(state, 'mara', 7, 4, 19);
    place(state, 'odo', 6, 4, 28);
    place(state, 'sen', 8, 5, 0).alive = false;
    place(state, 'ivy', 5, 3, 21);
    place(state, 'wren', 6, 5, 24);
    for (const id of ['vex', 'garr', 'nyx', 'pale', 'ruk', 'tik']) {
      const u = unitById(state, id);
      u.hp = 0; u.alive = false;
    }
    state.stats = { dealt: 151, taken: 74, kills: 6, lost: 1 };
    state.queue = [];
    state.activeId = 'mara';
    addLog(state, 'Mara hits Capt. Vex for 10 — a critical blow!', 'good');
    addLog(state, 'Capt. Vex falls!', 'good');
    checkEnd(state);
    ui.hover = null; ui.cursor = null;
    return true;
  }

  if (shot === '4') {
    midBattle(state);
    place(state, 'ivy', 5, 4, 26);
    place(state, 'odo', 4, 4, 38);
    place(state, 'ruk', 8, 4, 20);
    place(state, 'vex', 8, 3, 40);
    place(state, 'garr', 8, 5, 40);
    setTurn(state, 'ivy', ['wren', 'vex', 'odo', 'garr', 'pale'], ['sen', 'nyx', 'mara', 'ruk']);
    state.mode = 'ability';
    ui.hover = { x: 8, y: 4 };
    ui.cursor = { x: 8, y: 4 };
    addLog(state, '— Round 2 —', '');
    addLog(state, 'Odo\'s Aegis wards Odo, Mara, Ivy.', 'good');
    addLog(state, 'The raiders bunch up on the causeway — a gift for Ember Rain.', 'good');
    return true;
  }

  return false;
}

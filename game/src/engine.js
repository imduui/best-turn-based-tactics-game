// Tidebreaker engine: battle state, movement, combat maths, abilities, turns.
// Pure rules only — rendering, input and animation live in their own files.

import { COLS, ROWS, TERRAIN, CLASSES, ROSTER, buildTiles } from './data.js';

export const key = (x, y) => `${x},${y}`;
export const inBounds = (x, y) => x >= 0 && y >= 0 && x < COLS && y < ROWS;
export const manhattan = (a, b) => Math.abs(a.x - b.x) + Math.abs(a.y - b.y);

// Small seeded RNG so a battle (and every screenshot state) is reproducible.
export function makeRng(seed) {
  let s = (seed >>> 0) || 1;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

export function createBattle(seed = 20261214) {
  const units = ROSTER.map((r) => {
    const c = CLASSES[r.cls];
    return {
      ...r, title: c.title, glyph: c.glyph, color: c.color, dark: c.dark,
      hp: c.hp, maxHp: c.hp, move: c.move, atk: c.atk, def: c.def, spd: c.spd,
      range: [...c.range], hit: c.hit, weapon: c.weapon,
      ability: c.ability, abilityCd: c.abilityCd, abilityBlurb: c.abilityBlurb,
      cd: 0, shield: 0, curse: 0, rally: 0, alive: true, acted: false,
      rx: r.x, ry: r.y, flash: 0,
    };
  });
  const state = {
    tiles: buildTiles(), units, rng: makeRng(seed),
    round: 1, queue: [], activeId: null, phase: 'player', mode: 'move',
    reachable: new Map(), log: [], fx: [], over: null,
    stats: { dealt: 0, taken: 0, kills: 0, lost: 0 },
    forecastId: null, abilityTarget: null,
  };
  addLog(state, 'Captain Vex holds the causeway. Break her line, wardens.', '');
  startRound(state);
  return state;
}

export const unitById = (state, id) => state.units.find((u) => u.id === id);
export const activeUnit = (state) => unitById(state, state.activeId);
export const unitAt = (state, x, y) =>
  state.units.find((u) => u.alive && u.x === x && u.y === y) || null;
export const terrainAt = (state, x, y) => TERRAIN[state.tiles[y][x]];
export const living = (state, side) =>
  state.units.filter((u) => u.alive && (!side || u.side === side));

export function addLog(state, text, kind = '') {
  state.log.unshift({ text, kind });
  if (state.log.length > 40) state.log.pop();
}

function pushFx(state, x, y, text, color, big = false) {
  state.fx.push({ x, y, text, color, big, born: performance.now() });
}

// ---- effective stats (terrain + status folded in) ----
export function effAtk(unit) { return unit.atk + (unit.rally > 0 ? 2 : 0); }
export function effDef(state, unit) {
  const t = terrainAt(state, unit.x, unit.y);
  return Math.max(0, unit.def - (unit.curse > 0 ? 3 : 0) - (t.exposed || 0));
}
export function effRange(state, unit) {
  const [lo, hi] = unit.range;
  const hillBonus = terrainAt(state, unit.x, unit.y).hill && hi > 1 ? 1 : 0;
  return [lo, hi + hillBonus];
}
export function effHit(state, attacker, defender) {
  let hit = attacker.hit;
  if (terrainAt(state, attacker.x, attacker.y).hill) hit += 15;
  if (attacker.curse > 0) hit -= 15;
  hit -= terrainAt(state, defender.x, defender.y).cover;
  return Math.max(15, Math.min(98, hit));
}

// ---- movement: Dijkstra over terrain costs, foes block, allies pass ----
export function computeReachable(state, unit) {
  const best = new Map();
  const start = { x: unit.x, y: unit.y, cost: 0, path: [{ x: unit.x, y: unit.y }] };
  best.set(key(unit.x, unit.y), start);
  const frontier = [start];
  while (frontier.length) {
    frontier.sort((a, b) => a.cost - b.cost);
    const cur = frontier.shift();
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const x = cur.x + dx, y = cur.y + dy;
      if (!inBounds(x, y)) continue;
      const step = terrainAt(state, x, y).cost;
      if (!isFinite(step)) continue;
      const blocker = unitAt(state, x, y);
      if (blocker && blocker.side !== unit.side) continue;
      const cost = cur.cost + step;
      if (cost > unit.move) continue;
      const k = key(x, y);
      if (best.has(k) && best.get(k).cost <= cost) continue;
      const node = { x, y, cost, path: [...cur.path, { x, y }] };
      best.set(k, node);
      frontier.push(node);
    }
  }
  // You may pass through allies but never end sharing a tile.
  for (const [k, node] of best) {
    const occupant = unitAt(state, node.x, node.y);
    if (occupant && occupant.id !== unit.id) best.delete(k);
  }
  return best;
}

// Tiles a unit could strike from where it stands (for the red overlay).
export function attackTilesFrom(state, unit, from = unit) {
  const [lo, hi] = effRange(state, { ...unit, x: from.x, y: from.y });
  const tiles = [];
  for (let y = 0; y < ROWS; y++) for (let x = 0; x < COLS; x++) {
    const d = Math.abs(x - from.x) + Math.abs(y - from.y);
    if (d >= lo && d <= hi) tiles.push({ x, y });
  }
  return tiles;
}

export function targetsInRange(state, unit, from = unit) {
  const [lo, hi] = effRange(state, { ...unit, x: from.x, y: from.y });
  return living(state).filter((u) => {
    if (u.side === unit.side) return false;
    const d = Math.abs(u.x - from.x) + Math.abs(u.y - from.y);
    return d >= lo && d <= hi;
  });
}

// ---- combat forecast: exactly what the panel shows before you commit ----
export function forecast(state, attacker, defender) {
  const hit = effHit(state, attacker, defender);
  const dmg = Math.max(1, effAtk(attacker) - effDef(state, defender));
  const cover = terrainAt(state, defender.x, defender.y).cover;
  const [lo, hi] = effRange(state, defender);
  const d = manhattan(attacker, defender);
  const counter = d >= lo && d <= hi
    ? {
        hit: effHit(state, defender, attacker),
        dmg: Math.max(1, Math.floor((effAtk(defender) - effDef(state, attacker)) / 2)),
      }
    : null;
  return { hit, dmg, critDmg: Math.ceil(dmg * 1.6), cover, counter, lethal: dmg >= defender.hp + defender.shield };
}

export function applyDamage(state, target, amount, sourceSide) {
  let left = amount;
  if (target.shield > 0) {
    const absorbed = Math.min(target.shield, left);
    target.shield -= absorbed;
    left -= absorbed;
  }
  target.hp -= left;
  target.flash = performance.now();
  if (sourceSide === 'player') state.stats.dealt += amount;
  if (target.side === 'player') state.stats.taken += amount;
  if (target.hp <= 0 && target.alive) {
    target.hp = 0;
    target.alive = false;
    if (target.side === 'enemy') state.stats.kills++;
    else state.stats.lost++;
    addLog(state, `${target.name} falls!`, target.side === 'enemy' ? 'good' : 'bad');
    pushFx(state, target.x, target.y, 'FALLEN', '#ffffff', true);
  }
  return left;
}

// One strike. Returns a short event list the controller animates/logs.
export function resolveStrike(state, attacker, defender, opts = {}) {
  const scale = opts.scale ?? 1;
  const hitChance = opts.guaranteed ? 100 : effHit(state, attacker, defender);
  const roll = state.rng() * 100;
  if (roll >= hitChance) {
    const cover = terrainAt(state, defender.x, defender.y).cover;
    const why = cover > 0 ? ` — ${terrainAt(state, defender.x, defender.y).name} cover` : '';
    addLog(state, `${attacker.name} misses ${defender.name}${why} (${hitChance}% to hit).`,
      attacker.side === 'player' ? 'bad' : 'good');
    pushFx(state, defender.x, defender.y, 'MISS', '#cfe3ee');
    return { hit: false };
  }
  const crit = !opts.noCrit && state.rng() < 0.12;
  let dmg = Math.max(1, Math.round((effAtk(attacker) - effDef(state, defender)) * scale));
  if (crit) dmg = Math.ceil(dmg * 1.6);
  const dealt = applyDamage(state, defender, dmg, attacker.side);
  pushFx(state, defender.x, defender.y, crit ? `-${dmg} CRIT` : `-${dmg}`,
    crit ? '#ffc857' : defender.side === 'player' ? '#ff9d7a' : '#ffffff', crit);
  addLog(state, `${attacker.name} ${opts.verb || 'hits'} ${defender.name} for ${dmg}${crit ? ' — a critical blow!' : ''}` +
    (dealt < dmg ? ` (${dmg - dealt} soaked by shield)` : '') + '.',
    attacker.side === 'player' ? 'good' : 'bad');
  return { hit: true, dmg, crit };
}

// A normal attack plus the defender's counterattack when in range.
export function resolveAttack(state, attacker, defender) {
  const result = resolveStrike(state, attacker, defender);
  if (defender.alive && attacker.alive) {
    const [lo, hi] = effRange(state, defender);
    const d = manhattan(attacker, defender);
    if (d >= lo && d <= hi) {
      addLog(state, `${defender.name} counterattacks!`, '');
      resolveStrike(state, defender, attacker, { scale: 0.5, verb: 'counters' });
    }
  }
  return result;
}

// ---- abilities. Each returns true when it fired. ----
export const ABILITY_TARGETING = {
  Cleave: 'instant', Slam: 'instant', Aegis: 'instant', Rally: 'instant',
  Skewer: 'foe2', 'Ember Rain': 'tile', Mend: 'ally', Curse: 'foe3',
};

export function abilityTiles(state, unit) {
  const kind = ABILITY_TARGETING[unit.ability];
  const tiles = [];
  const push = (x, y) => { if (inBounds(x, y)) tiles.push({ x, y }); };
  if (kind === 'tile') {
    for (let y = 0; y < ROWS; y++) for (let x = 0; x < COLS; x++) {
      const d = Math.abs(x - unit.x) + Math.abs(y - unit.y);
      if (d >= 2 && d <= 4) push(x, y);
    }
  } else if (kind === 'foe2' || kind === 'foe3' || kind === 'ally') {
    const max = kind === 'foe2' ? 2 : 3;
    for (let y = 0; y < ROWS; y++) for (let x = 0; x < COLS; x++) {
      const d = Math.abs(x - unit.x) + Math.abs(y - unit.y);
      if (d >= 1 && d <= max) push(x, y);
    }
  } else {
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1], [0, 0]]) push(unit.x + dx, unit.y + dy);
  }
  return tiles;
}

// Cross-shaped splash preview for Ember Rain.
export function splashTiles(x, y) {
  return [[0, 0], [1, 0], [-1, 0], [0, 1], [0, -1]]
    .map(([dx, dy]) => ({ x: x + dx, y: y + dy }))
    .filter((t) => inBounds(t.x, t.y));
}

export function useAbility(state, unit, target) {
  const foes = living(state).filter((u) => u.side !== unit.side);
  const allies = living(state, unit.side);
  switch (unit.ability) {
    case 'Cleave':
    case 'Slam': {
      const scale = unit.ability === 'Slam' ? 0.75 : 0.7;
      const adjacent = foes.filter((u) => manhattan(u, unit) === 1);
      if (!adjacent.length) return false;
      addLog(state, `${unit.name} unleashes ${unit.ability}!`, unit.side === 'player' ? 'good' : 'bad');
      for (const foe of adjacent) resolveStrike(state, unit, foe, { scale, verb: 'cleaves' });
      break;
    }
    case 'Aegis': {
      const warded = allies.filter((u) => manhattan(u, unit) <= 1);
      for (const ally of warded) {
        ally.shield = Math.max(ally.shield, 7);
        pushFx(state, ally.x, ally.y, 'AEGIS +7', '#ffc857');
      }
      addLog(state, `${unit.name}'s Aegis wards ${warded.map((u) => u.name).join(', ')}.`, 'good');
      break;
    }
    case 'Rally': {
      for (const ally of allies) { ally.rally = 2; pushFx(state, ally.x, ally.y, 'RALLY +2 ATK', '#ff9d7a'); }
      addLog(state, `${unit.name} rallies the raiders — +2 attack!`, 'bad');
      break;
    }
    case 'Skewer': {
      if (!target || target.side === unit.side || manhattan(target, unit) !== 2) return false;
      const dx = Math.sign(target.x - unit.x), dy = Math.sign(target.y - unit.y);
      if (dx !== 0 && dy !== 0) return false; // straight lines only
      addLog(state, `${unit.name} skewers through ${target.name}!`, 'good');
      resolveStrike(state, unit, target, { verb: 'skewers' });
      const behind = unitAt(state, target.x + dx, target.y + dy);
      if (behind && behind.side !== unit.side) {
        resolveStrike(state, unit, behind, { scale: 0.7, verb: 'pierces' });
      }
      break;
    }
    case 'Ember Rain': {
      if (!target) return false;
      const d = Math.abs(target.x - unit.x) + Math.abs(target.y - unit.y);
      if (d < 2 || d > 4) return false;
      addLog(state, `${unit.name} calls down Ember Rain!`, unit.side === 'player' ? 'good' : 'bad');
      for (const tile of splashTiles(target.x, target.y)) {
        pushFx(state, tile.x, tile.y, '✦', '#ff7a3c', true);
        const victim = unitAt(state, tile.x, tile.y);
        if (victim && victim.side !== unit.side) {
          resolveStrike(state, unit, victim, { scale: 0.65, verb: 'burns' });
        }
      }
      break;
    }
    case 'Mend': {
      if (!target || target.side !== unit.side || manhattan(target, unit) > 3) return false;
      const healed = Math.min(14, target.maxHp - target.hp);
      target.hp += healed;
      pushFx(state, target.x, target.y, `+${healed}`, '#7ee08a', true);
      addLog(state, `${unit.name} mends ${target.name} for ${healed}.`, 'good');
      break;
    }
    case 'Curse': {
      if (!target || target.side === unit.side || manhattan(target, unit) > 3) return false;
      target.curse = 2;
      pushFx(state, target.x, target.y, 'CURSED', '#c792ff', true);
      addLog(state, `${unit.name} curses ${target.name} — defence and aim wither.`, 'bad');
      break;
    }
    default:
      return false;
  }
  unit.cd = unit.abilityCd;
  return true;
}

// ---- turn flow ----
export function initiativeOrder(state) {
  return living(state).sort((a, b) => b.spd - a.spd || a.name.localeCompare(b.name));
}

export function startRound(state) {
  for (const unit of state.units) {
    unit.acted = false;
    if (unit.cd > 0) unit.cd--;
    if (unit.curse > 0) unit.curse--;
    if (unit.rally > 0) unit.rally--;
  }
  state.queue = initiativeOrder(state).map((u) => u.id);
  advance(state);
}

// Move to the next living unit in the queue; wraps into a new round.
export function advance(state) {
  if (checkEnd(state)) return;
  while (state.queue.length) {
    const id = state.queue.shift();
    const unit = unitById(state, id);
    if (!unit.alive) continue;
    state.activeId = id;
    state.mode = 'move';
    state.forecastId = null;
    state.abilityTarget = null;
    const shrine = terrainAt(state, unit.x, unit.y);
    if (shrine.heal && unit.hp < unit.maxHp) {
      const healed = Math.min(shrine.heal, unit.maxHp - unit.hp);
      unit.hp += healed;
      pushFx(state, unit.x, unit.y, `+${healed}`, '#7ee08a');
      addLog(state, `The Tide Shrine restores ${unit.name} (+${healed}).`,
        unit.side === 'player' ? 'good' : 'bad');
    }
    state.phase = unit.side === 'player' ? 'player' : 'enemy';
    state.reachable = computeReachable(state, unit);
    return;
  }
  state.round++;
  addLog(state, `— Round ${state.round} —`, '');
  startRound(state);
}

// End the active unit's activation (ash vents bite on the way out).
export function finishActivation(state) {
  const unit = activeUnit(state);
  if (unit && unit.alive) {
    unit.acted = true;
    const t = terrainAt(state, unit.x, unit.y);
    if (t.hazard) {
      applyDamage(state, unit, t.hazard, unit.side === 'player' ? 'enemy' : 'player');
      pushFx(state, unit.x, unit.y, `-${t.hazard} ASH`, '#ff7a3c');
      addLog(state, `The ash vent scorches ${unit.name} for ${t.hazard}.`,
        unit.side === 'player' ? 'bad' : 'good');
    }
  }
  advance(state);
}

export function checkEnd(state) {
  if (state.over) return true;
  const players = living(state, 'player').length;
  const enemies = living(state, 'enemy').length;
  if (enemies === 0) {
    state.over = 'victory';
    state.phase = 'over';
    addLog(state, 'The ford is ours. The tide runs clear again.', 'good');
    return true;
  }
  if (players === 0) {
    state.over = 'defeat';
    state.phase = 'over';
    addLog(state, 'The warband has fallen. Ash covers the ford.', 'bad');
    return true;
  }
  return false;
}

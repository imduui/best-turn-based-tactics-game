// Enemy AI for Captain Vex's raiders: score every reachable tile by the
// strike it enables, the ground it holds, and how exposed it leaves them.

import {
  computeReachable, targetsInRange, forecast, terrainAt, manhattan, living, key,
} from './engine.js';

// How much a raider wants to hit this warden: finish the wounded, fear the healer.
function targetValue(state, unit, foe) {
  let value = 10 - foe.hp / 6;
  if (foe.cls === 'tidecaller') value += 5;
  if (foe.cls === 'archer') value += 3;
  if (foe.hp <= 10) value += 8; // a kill is a kill
  return value;
}

// Safety of standing on a tile: cover and hills good, shallows and ash bad,
// and don't loiter inside three wardens' reach.
function tileSafety(state, unit, tile) {
  const t = terrainAt(state, tile.x, tile.y);
  let score = t.cover / 8;
  if (t.hill) score += 1.5;
  if (t.exposed) score -= 3;
  if (t.hazard) score -= 4;
  if (t.heal) score += 1;
  const threats = living(state, 'player').filter((p) => {
    const reach = p.move + p.range[1];
    return Math.abs(p.x - tile.x) + Math.abs(p.y - tile.y) <= reach;
  }).length;
  score -= Math.max(0, threats - 1) * 1.6;
  return score;
}

// Ability opportunities worth taking right now, from a given tile.
function abilityPlan(state, unit, from) {
  if (unit.cd > 0) return null;
  const foes = living(state, 'player');
  const ghost = { ...unit, x: from.x, y: from.y };
  switch (unit.ability) {
    case 'Rally': {
      const allies = living(state, 'enemy').filter((u) => u.rally === 0).length;
      return allies >= 3 && state.round >= 1 ? { kind: 'ability', score: 9 } : null;
    }
    case 'Curse': {
      const victim = foes
        .filter((f) => manhattan(f, ghost) <= 3 && f.curse === 0)
        .sort((a, b) => b.def - a.def)[0];
      return victim ? { kind: 'ability', targetId: victim.id, score: 8 } : null;
    }
    case 'Ember Rain': {
      let best = null;
      for (const foe of foes) {
        const d = manhattan(foe, ghost);
        if (d < 2 || d > 4) continue;
        const splashed = foes.filter((f) =>
          Math.abs(f.x - foe.x) + Math.abs(f.y - foe.y) <= 1).length;
        const score = splashed * 7;
        if (splashed >= 2 && (!best || score > best.score)) {
          best = { kind: 'ability', tile: { x: foe.x, y: foe.y }, score };
        }
      }
      return best;
    }
    case 'Cleave':
    case 'Slam': {
      const adjacent = foes.filter((f) => manhattan(f, ghost) === 1).length;
      return adjacent >= 2 ? { kind: 'ability', score: adjacent * 6.5 } : null;
    }
    default:
      return null;
  }
}

// Decide one raider activation: where to move, then what to do there.
export function planEnemyTurn(state, unit) {
  const reachable = computeReachable(state, unit);
  let best = null;
  for (const tile of reachable.values()) {
    const safety = tileSafety(state, unit, tile);
    const ghost = { ...unit, x: tile.x, y: tile.y };

    for (const foe of targetsInRange(state, unit, tile)) {
      const f = forecast(state, ghost, foe);
      let score = (f.dmg * f.hit) / 10 + targetValue(state, unit, foe) + safety;
      if (f.lethal) score += 14;
      if (f.counter) score -= (f.counter.dmg * f.counter.hit) / 22;
      if (unit.range[0] > 1 && manhattan(foe, tile) === 1) score -= 6;
      if (!best || score > best.score) {
        best = { score, moveTo: tile, action: { kind: 'attack', targetId: foe.id } };
      }
    }

    const ability = abilityPlan(state, unit, tile);
    if (ability) {
      const score = ability.score + safety;
      if (!best || score > best.score) {
        best = { score, moveTo: tile, action: ability };
      }
    }

    // No strike from here: closing distance is worth something, holding
    // good ground a little, so ranged raiders don't charge into melee.
    const nearest = Math.min(...living(state, 'player').map((p) => manhattan(p, tile)));
    const advanceScore = -nearest * 1.35 + safety + (unit.range[1] > 1 && nearest <= 3 ? -2 : 0);
    if (!best || advanceScore > best.score) {
      best = { score: advanceScore, moveTo: tile, action: { kind: 'wait' } };
    }
  }
  if (!best) return { moveTo: { x: unit.x, y: unit.y, path: [{ x: unit.x, y: unit.y }] }, action: { kind: 'wait' } };
  best.moveTo = reachable.get(key(best.moveTo.x, best.moveTo.y)) || best.moveTo;
  return best;
}

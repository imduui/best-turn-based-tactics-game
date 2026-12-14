// Tidebreaker data: the Ashen Ford map, terrain rules, and the two warbands.
// Everything here is original: names, classes, stats and the map itself.

export const COLS = 12;
export const ROWS = 9;

// Terrain key -> how it plays. cover = hit-chance penalty for attackers shooting in.
export const TERRAIN = {
  plain:   { name: 'Fordgrass', cost: 1, cover: 0,  blurb: 'Open ground.' },
  forest:  { name: 'Saltpine Forest', cost: 2, cover: 20, blurb: 'Cost 2 · 20% cover.' },
  ruins:   { name: 'Drowned Ruins', cost: 2, cover: 30, blurb: 'Cost 2 · 30% cover.' },
  hill:    { name: 'Ember Hill', cost: 2, cover: 0, hill: true, blurb: 'Cost 2 · +15% hit, +1 ranged reach.' },
  shallow: { name: 'The Shallows', cost: 3, cover: 0, exposed: 2, blurb: 'Cost 3 · exposed, −2 defence.' },
  bridge:  { name: 'Old Causeway', cost: 1, cover: 0, blurb: 'Dry crossing over the ford.' },
  ash:     { name: 'Ash Vent', cost: 1, cover: 0, hazard: 3, blurb: 'Ending a turn here burns for 3.' },
  shrine:  { name: 'Tide Shrine', cost: 1, cover: 10, heal: 4, blurb: 'Start a turn here to heal 4 · 10% cover.' },
  peak:    { name: 'Basalt Peak', cost: Infinity, cover: 0, blurb: 'Impassable.' },
};

// One char per tile. The river runs down columns 5-6; the causeway (B) and
// the shrine (S) are the prizes in the middle, peaks split the lanes.
const MAP_ROWS = [
  '..F..~~..FH.',
  '.F..R~~.F...',
  '...F.BB^..A.',
  'H....~~..R..',
  '..F..BBS.F..',
  '.R...~~..RF.',
  '...A.BB^F...',
  '..F..~~.R.F.',
  '.H...~~..F..',
];
const CHAR_TO_TERRAIN = {
  '.': 'plain', F: 'forest', R: 'ruins', H: 'hill', '~': 'shallow',
  B: 'bridge', A: 'ash', S: 'shrine', '^': 'peak',
};

export function buildTiles() {
  return MAP_ROWS.map((row) => [...row].map((ch) => CHAR_TO_TERRAIN[ch]));
}

// Class templates. range = [min, max] Manhattan distance; abilityCd in rounds.
export const CLASSES = {
  vanguard: {
    title: 'Vanguard', glyph: 'V', color: '#2fd4c4', dark: '#0f6e64',
    hp: 37, move: 4, atk: 14, def: 5, spd: 7, range: [1, 1], hit: 88,
    weapon: 'Tideglass Sword', ability: 'Cleave', abilityCd: 3,
    abilityBlurb: 'Strike every adjacent foe for 70% damage. No counter.',
  },
  bulwark: {
    title: 'Bulwark', glyph: 'B', color: '#ffc857', dark: '#9a6a10',
    hp: 45, move: 3, atk: 11, def: 8, spd: 4, range: [1, 1], hit: 85,
    weapon: 'Breakwater Maul', ability: 'Aegis', abilityCd: 3,
    abilityBlurb: 'Shield yourself and adjacent allies for 7.',
  },
  lancer: {
    title: 'Lancer', glyph: 'L', color: '#7ee08a', dark: '#2e7d3c',
    hp: 32, move: 5, atk: 13, def: 4, spd: 9, range: [1, 2], hit: 86,
    weapon: 'Reed Spear', ability: 'Skewer', abilityCd: 3,
    abilityBlurb: 'Pierce a foe at reach 2 and the unit directly behind it.',
  },
  archer: {
    title: 'Ember Archer', glyph: 'A', color: '#ffb35c', dark: '#a35a12',
    hp: 28, move: 4, atk: 13, def: 3, spd: 8, range: [2, 3], hit: 84,
    weapon: 'Cinderbow', ability: 'Ember Rain', abilityCd: 3,
    abilityBlurb: 'Rain fire on a cross-shaped area at range 2–4 for 65%.',
  },
  tidecaller: {
    title: 'Tidecaller', glyph: 'T', color: '#6fc3ff', dark: '#2b6ea8',
    hp: 30, move: 4, atk: 11, def: 4, spd: 6, range: [1, 2], hit: 86,
    weapon: 'Moonpool Staff', ability: 'Mend', abilityCd: 2,
    abilityBlurb: 'Heal an ally within range 3 for 14.',
  },
  raider: {
    title: 'Ash Raider', glyph: 'R', color: '#ff7a3c', dark: '#8a3a14',
    hp: 26, move: 5, atk: 11, def: 3, spd: 8, range: [1, 1], hit: 84,
    weapon: 'Hooked Cleaver', ability: 'Cleave', abilityCd: 3,
    abilityBlurb: 'Strike every adjacent foe for 70% damage.',
  },
  brute: {
    title: 'Cinder Brute', glyph: 'C', color: '#e8452c', dark: '#7c2415',
    hp: 40, move: 3, atk: 13, def: 5, spd: 3, range: [1, 1], hit: 80,
    weapon: 'Slag Hammer', ability: 'Slam', abilityCd: 3,
    abilityBlurb: 'Slam every adjacent foe for 75% damage.',
  },
  cinderarcher: {
    title: 'Cinder Archer', glyph: 'A', color: '#ff9d5c', dark: '#96501a',
    hp: 22, move: 4, atk: 11, def: 2, spd: 7, range: [2, 3], hit: 83,
    weapon: 'Ashbow', ability: 'Ember Rain', abilityCd: 3,
    abilityBlurb: 'Rain fire on a cross-shaped area at range 2–4.',
  },
  hexer: {
    title: 'Smoke Hexer', glyph: 'H', color: '#c792ff', dark: '#5f3a96',
    hp: 23, move: 4, atk: 10, def: 2, spd: 6, range: [1, 2], hit: 86,
    weapon: 'Hexbrand', ability: 'Curse', abilityCd: 3,
    abilityBlurb: 'Curse a foe within 3: −3 defence, −15% hit, 2 rounds.',
  },
  skitter: {
    title: 'Skitter', glyph: 'S', color: '#ffd23c', dark: '#8a6d10',
    hp: 20, move: 6, atk: 9, def: 2, spd: 11, range: [1, 1], hit: 90,
    weapon: 'Twin Fangs', ability: 'Cleave', abilityCd: 3,
    abilityBlurb: 'Strike every adjacent foe for 70% damage.',
  },
  captain: {
    title: 'Ash Captain', glyph: 'V', color: '#ff4d6d', dark: '#8c1d35',
    hp: 42, move: 4, atk: 12, def: 5, spd: 7, range: [1, 2], hit: 88,
    weapon: 'Vex, the Ember Pike', ability: 'Rally', abilityCd: 3,
    abilityBlurb: 'Rally all raiders: +2 attack for 2 rounds.',
  },
};

// The two warbands as they take the field.
export const ROSTER = [
  { id: 'mara',   side: 'player', cls: 'vanguard',   name: 'Mara',   x: 1, y: 4 },
  { id: 'odo',    side: 'player', cls: 'bulwark',    name: 'Odo',    x: 2, y: 3 },
  { id: 'sen',    side: 'player', cls: 'lancer',     name: 'Sen',    x: 1, y: 6 },
  { id: 'ivy',    side: 'player', cls: 'archer',     name: 'Ivy',    x: 1, y: 1 },
  { id: 'wren',   side: 'player', cls: 'tidecaller', name: 'Wren',   x: 0, y: 5 },
  { id: 'vex',    side: 'enemy',  cls: 'captain',    name: 'Capt. Vex', x: 11, y: 4 },
  { id: 'garr',   side: 'enemy',  cls: 'brute',      name: 'Garr',   x: 10, y: 6 },
  { id: 'nyx',    side: 'enemy',  cls: 'cinderarcher', name: 'Nyx',  x: 11, y: 2 },
  { id: 'pale',   side: 'enemy',  cls: 'hexer',      name: 'Pale',   x: 11, y: 7 },
  { id: 'ruk',    side: 'enemy',  cls: 'raider',     name: 'Ruk',    x: 9,  y: 3 },
  { id: 'tik',    side: 'enemy',  cls: 'skitter',    name: 'Tik',    x: 9,  y: 6 },
];

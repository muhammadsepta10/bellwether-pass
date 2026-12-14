// data.js - every number and map of Bellwether Pass: terrain, unit kinds, the 3 battles, story text.
// Classic script: everything hangs on the shared global BP so no module loader is needed (file:// safe).
var BP = (window.BP = window.BP || {});

BP.W = 12;
BP.H = 9;

// Terrain codes used in the map rows. cost = move points to enter, def = DEF bonus, elev = height steps.
BP.TERRAIN = {
  '.': { id: 'grass', name: 'Grass', cost: 1, def: 0, elev: 0, top: '#6d9a4c', side: '#47703a', note: 'Open ground.' },
  s: { id: 'snow', name: 'Snow', cost: 2, def: 0, elev: 0, top: '#eaf3f8', side: '#a9c0d1', note: 'Deep snow: costs 2 to enter.' },
  p: { id: 'pine', name: 'Pine forest', cost: 2, def: 2, elev: 0, top: '#2f7050', side: '#1d4a35', note: 'Cover: +2 DEF. Costs 2.' },
  r: { id: 'rock', name: 'Rock', cost: 99, def: 0, elev: 2, block: true, top: '#8c8f99', side: '#5d606b', note: 'Blocks movement. A foe pushed into it takes 3.' },
  i: { id: 'ice', name: 'Ice', cost: 1, def: 0, elev: 0, slide: true, top: '#8fe3f2', side: '#4ea9c4', note: 'Slippery: units slide until stopped.' },
  L: { id: 'ledge', name: 'High ledge', cost: 1, def: 0, elev: 1, climb: 1, top: '#c9a56a', side: '#8d6d3c', note: 'High ground: +1 range, +3 damage to those below. Climbing costs +1.' },
  c: { id: 'chasm', name: 'Chasm', cost: 99, def: 0, elev: -1, hole: true, top: '#0b1220', side: '#05080f', note: 'Anything that falls in is lost.' },
  e: { id: 'edge', name: 'Cliff edge', cost: 1, def: -1, elev: 0, top: '#9a8f6e', side: '#6a5f45', note: 'Crumbling ground: -1 DEF. Mind the drop.' },
};

// Unit kinds. rng = [min, max] attack distance (Manhattan). side w = Warden, e = Frostgnaw.
BP.UNITS = {
  shield: { name: 'Shieldbearer', who: 'Tamsin', side: 'w', hp: 30, atk: 8, def: 5, mov: 3, rng: [1, 1], spd: 4, c1: '#f0a82a', c2: '#a8641f', sp: 'Guard', spText: 'Guard an adjacent ally: they take 3 less damage until your next turn.' },
  halberd: { name: 'Halberdier', who: 'Orrin', side: 'w', hp: 26, atk: 10, def: 3, mov: 4, rng: [1, 2], spd: 5, c1: '#f7c04a', c2: '#b87a2a', sp: 'Sweep', spText: 'Strike every foe next to you for 75% damage.' },
  scout: { name: 'Crossbow Scout', who: 'Wren', side: 'w', hp: 18, atk: 10, def: 1, mov: 4, rng: [2, 4], spd: 7, c1: '#e8993a', c2: '#8e5a24', crit: 20, sp: 'Aimed Shot', spText: 'Deals +50% damage, but only if you did not move this turn.' },
  monk: { name: 'Bellmonk', who: 'Brother Ulf', side: 'w', hp: 20, atk: 5, def: 2, mov: 4, rng: [1, 2], spd: 6, c1: '#ffd27a', c2: '#c0822f', sp: 'Mend', spText: 'Heal an ally within 2 tiles for 8 HP. Rings bells from 2 tiles away.' },
  ram: { name: 'Ram Rider', who: 'Kestrel', side: 'w', hp: 28, atk: 9, def: 3, mov: 6, rng: [1, 1], spd: 8, c1: '#ff9f3a', c2: '#9b5a1e', sp: 'Charge', spText: 'Rush 2+ tiles in a line: +1 damage per tile and shove the foe back.' },
  gnawer: { name: 'Gnawer', side: 'e', hp: 12, atk: 7, def: 1, mov: 4, rng: [1, 1], spd: 5, c1: '#4fd8ea', c2: '#2c6f93', sp: '', spText: 'A raider that bites whatever is closest.' },
  slinger: { name: 'Slinger', side: 'e', hp: 9, atk: 6, def: 0, mov: 4, rng: [2, 3], spd: 6, c1: '#7be8f5', c2: '#3b7fb0', sp: '', spText: 'Throws ice shards from behind its pack.' },
  howler: { name: 'Howler', side: 'e', hp: 11, atk: 4, def: 1, mov: 4, rng: [1, 1], spd: 4, c1: '#b58cf5', c2: '#5d3fb0', sp: 'Howl', spText: 'Rallies raiders within 3 tiles: +2 ATK for 2 rounds.' },
  brute: { name: 'Brute', side: 'e', hp: 26, atk: 9, def: 3, mov: 3, rng: [1, 1], spd: 2, c1: '#8f6cf0', c2: '#4a2f9c', sp: 'Slam', spText: 'Every blow shoves the victim 1 tile. Cliffs are its friend.' },
  icewright: { name: 'Icewright', side: 'e', hp: 10, atk: 5, def: 1, mov: 3, rng: [2, 3], spd: 3, c1: '#9ff3ff', c2: '#6a58d6', sp: 'Ice Wall', spText: 'Raises a wall of ice (3 rounds) on an empty tile within 4.' },
  wolf: { name: 'Drift Wolf', side: 'e', hp: 11, atk: 7, def: 0, mov: 6, rng: [1, 1], spd: 9, c1: '#6fe3ff', c2: '#3c55b8', crit: 20, sp: '', spText: 'Flanks fast and hunts the weak.' },
  boss: { name: 'Rime Matriarch', side: 'e', hp: 56, atk: 10, def: 3, mov: 3, rng: [1, 2], spd: 4, c1: '#c9a8ff', c2: '#6a3fc4', boss: true, sp: 'Rime', spText: 'Calls the pack, then freezes the summit. Cannot be pushed.' },
};

// The three battles. rows[y][x]; bells and unit starts are [x, y].
BP.MAPS = [
  {
    name: 'Foothill Gate',
    objective: 'Rout every Frostgnaw raider.',
    intro: 'The first bell tolls over the gate. Raiders pour down the foothills. Ring the bells at the cliff edges and shove them into the drop.',
    rows: ['rrss..s.ssrr', 'rs..pp...ssr', 's..p...sp..s', '..rr..ii.rr.', 'ce..s.....ec', 'c..p..s..p.c', '.p...s..p...', '...L....L...', '.p.........p'],
    bells: [[3, 4], [8, 4]],
    wardens: { shield: [6, 6], halberd: [4, 6], scout: [3, 7], monk: [5, 8], ram: [8, 7] },
    enemies: [['gnawer', 3, 1], ['gnawer', 8, 1], ['gnawer', 6, 2], ['slinger', 4, 0], ['slinger', 7, 0], ['howler', 6, 1], ['wolf', 10, 2]],
  },
  {
    name: 'Bell Ravine',
    objective: 'Rout every Frostgnaw raider.',
    intro: 'A ravine splits the pass and only two bridges cross it. Three bells hang on the south rim. Let them come, then ring.',
    rows: ['rrs.ssp.ssrr', 'rs..p.ss..sr', 's.pL..ii.Lp.', 'eee..ee..eee', 'ccc..cc..ccc', 'ccc..cc..ccc', 'eee..ee..eee', '..p.s..s.p..', '...L....L...'],
    bells: [[1, 7], [5, 7], [10, 7]],
    wardens: { shield: [3, 6], halberd: [8, 6], scout: [3, 8], monk: [4, 7], ram: [6, 7] },
    enemies: [['gnawer', 2, 1], ['gnawer', 9, 1], ['wolf', 3, 0], ['wolf', 7, 0], ['brute', 5, 1], ['slinger', 3, 2], ['slinger', 9, 2], ['howler', 6, 1], ['icewright', 8, 1]],
  },
  {
    name: 'The Summit',
    objective: 'Bring down the Rime Matriarch.',
    intro: 'The Matriarch waits above the frozen summit. Her pack comes first. When she is hurt the whole ice sheet will slide. Use it, and the bells.',
    rows: ['crsLLLLLLsrc', 'rss.LLLL.ssr', 'ss.p....p.ss', '.p..iiii..p.', 'ce.iiccii.ec', 'c..iiiiii..c', '.s.p....p.s.', '..sLL..LLs..', '.rs......sr.'],
    bells: [[2, 4], [9, 4], [5, 6]],
    wardens: { shield: [4, 6], halberd: [7, 6], scout: [4, 7], monk: [5, 7], ram: [7, 7] },
    enemies: [['boss', 5, 1], ['gnawer', 3, 2], ['gnawer', 8, 2], ['brute', 6, 2], ['slinger', 4, 1], ['icewright', 7, 1]],
  },
];

// Combat numbers shared by rules.js and the forecast panel.
BP.RULE = { crit: 10, critMult: 1.5, high: 3, guard: 3, defend: 2, rally: 2, mend: 8, bellCd: 2, bellRadius: 2, collide: 3, collideOther: 2, wallLife: 3, frostLife: 3 };

BP.STORY = {
  title: 'Bellwether Pass',
  tagline: 'Shepherd-knights. Bronze bells. One narrow pass.',
  intro: 'The Wardens guard the bronze bells of the pass. Their ringing keeps the Frostgnaw raiders in the glacier. Tonight the bells are failing.',
  win: 'The last raider falls and the bells ring clear across the valley.',
  done: 'The Matriarch is gone. The bells of Bellwether Pass ring on.',
  lose: 'The Wardens are down. The bells fall silent.',
};

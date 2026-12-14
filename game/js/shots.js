// shots.js - debug states for the store screenshots: index.html?shot=cover|enemy|victory (&seed=7).
// Each one stages a real battle state, drives the same rules, animation and UI code the game uses, draws a frame,
// then adds a caption band. Nothing here is mocked art: it is the game rendering itself.
'use strict';

function runShot(G, name, q) {
  Math.random = seededRandom(parseInt(q.get('seed'), 10) || 7);
  V.clock = 3.3; V.shake = 0;
  var fn = { cover: stageCover, bell: stageBellRing, enemy: stageEnemyTurn, victory: stageVictory }[name];
  if (fn) { fn(G); document.title = 'shot ready: ' + name; return; }
  if (name === 'help') { stageCover(G); G.help = true; UI.draw(G.ctx, G); return; }
  // extra debug frames for development: title, map, brief
  G.screen = { title: 'title', map: 'map', brief: 'brief' }[name] || 'title'; UI.draw(G.ctx, G);
}

var R = BP.Rules, V = BP.View, UI = BP.UI, AI = BP.AI, Shots = (BP.Shots = {});

function seededRandom(seed) { var a = seed >>> 0; return function () { a = (a + 0x6d2b79f5) >>> 0; var t = Math.imul(a ^ (a >>> 15), a | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
function unitOfKind(S, k, n) { return S.units.filter(function (u) { return u.k === k; })[n || 0]; }
function placeUnit(S, k, n, x, y, hp) { var u = unitOfKind(S, k, n); u.x = x; u.y = y; if (hp != null) u.hp = hp; return u; }
function makeActive(S, u) {
  S.order = [u.id].concat(S.order.filter(function (id) { return id !== u.id; })); S.cur = 0; S.active = u.id;
  S.tp = { id: u.id, moved: false, acted: false, sx: u.x, sy: u.y };
}
function drawCaptionBand(c, s) {
  var g = c.createLinearGradient(0, 916, 0, 1000); g.addColorStop(0, '#d98a22'); g.addColorStop(1, '#7a420f');
  c.fillStyle = g; c.fillRect(0, 916, 1600, 84); c.fillStyle = '#fff1cf'; c.fillRect(0, 916, 1600, 4); c.fillStyle = '#3b1d06'; c.fillRect(0, 996, 1600, 4);
  V.text(c, s, 800, 960, 58, '#fff8e0', 'center', '#3b1d06');
}
function runUntil(S, pred, limit) {
  for (var t = 0; t < limit; t += 1 / 60) { V.update(S, 1 / 60); if (pred()) return; }
}

// 1. The Summit mid-battle: selected Scout, blue/red overlays, forecast, bell push preview with arrows.
function stageCover(G) {
  var S = R.newBattle(2, 7), sc, hv = { x: 4, y: 5 };
  S.round = 3; S.ev = [];
  placeUnit(S, 'shield', 0, 3, 6, 22); placeUnit(S, 'halberd', 0, 7, 6, 19); sc = placeUnit(S, 'scout', 0, 4, 7); placeUnit(S, 'monk', 0, 5, 7); placeUnit(S, 'ram', 0, 7, 7, 15);
  placeUnit(S, 'boss', 0, 5, 1, 41); placeUnit(S, 'gnawer', 0, 5, 5); placeUnit(S, 'gnawer', 1, 4, 5); placeUnit(S, 'brute', 0, 7, 4, 20); placeUnit(S, 'slinger', 0, 6, 5, 5); placeUnit(S, 'icewright', 0, 8, 2);
  S.bells[1].cd = 1; S.walls.push({ x: 3, y: 3, t: 2 });
  makeActive(S, sc);
  G.S = S; G.screen = 'battle'; V.sync(S);
  UI.logLines = ['Round 2: Rime Matriarch calls a Gnawer from the snow.', 'Brute hits Halberdier for 9.', 'Ram Rider charges the Brute: 12, shoved 1.', 'The bell tolls! 2 raider(s) driven back.', 'Gnawer plunges into the chasm.'];
  UI.refresh(G); UI.hover = hv; UI.b.cursor = hv; UI.b.showBell = 2; UI.pinCard = sc; UI.update(G);
  UI.banner = null;
  V.cam.z = 1.3; V.cam.fx = 700; V.cam.fy = 395;   // camera zoom on the fight
  UI.draw(G.ctx, G);
  drawCaptionBand(G.ctx, 'GRID · RANGES · TURN ORDER · BELLS PUSH FOES');
}

// 3. Bell Ravine on the Frostgnaw turn: AI moves, a strike in flight, combat log, ice, ledges and the chasm.
// 2. The signature moment: a Scout rings Bell C and the shockwave drives raiders into the chasm.
function stageBellRing(G) {
  stageCover(G);
  var S = G.S, b = S.bells[2], p = V.at(S, b.x, b.y), cam = V.cam;
  var sx = (p.x - cam.fx) * cam.z + 800, sy = (p.y - cam.fy) * cam.z + 440 - 34;
  UI.pinCard = null; UI.onMove(G, sx, sy); UI.onClick(G, sx, sy, 0); UI.onClick(G, sx, sy, 0);   // arm, then confirm
  runUntil(S, function () { return V.cur && V.cur.e.t === 'push' && V.cur.e.kind === 'fall' && V.cur.t > 0.1; }, 8);
  UI.draw(G.ctx, G);
  drawCaptionBand(G.ctx, 'RING THE BELL · SHOCKWAVE · FOES FALL');
}

// 3. Bell Ravine on the Frostgnaw turn: AI moves, a strike in flight, combat log, ice, ledges and the chasm.
function stageEnemyTurn(G) {
  var S = R.newBattle(1, 11), wolf, i;
  S.round = 2; S.ev = [];
  placeUnit(S, 'shield', 0, 3, 6, 17); placeUnit(S, 'halberd', 0, 8, 6); placeUnit(S, 'scout', 0, 3, 8); placeUnit(S, 'monk', 0, 4, 7, 12); placeUnit(S, 'ram', 0, 6, 7);
  wolf = placeUnit(S, 'wolf', 0, 3, 5); placeUnit(S, 'wolf', 1, 8, 4); placeUnit(S, 'brute', 0, 4, 3); placeUnit(S, 'slinger', 0, 3, 2); placeUnit(S, 'slinger', 1, 9, 2);
  placeUnit(S, 'gnawer', 0, 2, 1); placeUnit(S, 'gnawer', 1, 9, 1); placeUnit(S, 'howler', 0, 6, 2); placeUnit(S, 'icewright', 0, 7, 1);
  S.bells[0].cd = 1;
  S.walls.push({ x: 6, y: 3, t: 2 });
  makeActive(S, wolf);
  G.S = S; G.screen = 'battle'; V.sync(S); UI.logLines = [];
  UI.logLines = ['Round 2 begins. Frostgnaw raiders advance.', 'Howler howls: raiders rally (+2 ATK).', 'Slinger hits Bellmonk for 6 [Cover -2].'];
  UI.hover = null; UI.b.cursor = { x: wolf.x, y: wolf.y }; UI.enemyForecast = null;
  var plan = AI.plan(S, wolf);
  if (plan.move) R.doMove(S, wolf, plan.move.x, plan.move.y);
  if (plan.act && plan.act.type === 'attack') R.doAttack(S, wolf, R.unitAt(S, plan.act.tx, plan.act.ty));
  V.play(S.ev); S.ev = [];
  runUntil(S, function () { return V.cur && V.cur.e.t === 'hit' && V.cur.t > 0.2; }, 5);
  UI.update(G); UI.pinCard = null;
  UI.showBanner('FROSTGNAW TURN', 'Raiders hunt the weak and avoid the bells', '#6fe6ff', 3); UI.banner.t0 = V.clock - 0.6;
  V.cam.z = 1.25; V.cam.fx = 700; V.cam.fy = 400;
  UI.draw(G.ctx, G);
  drawCaptionBand(G.ctx, 'ENEMY AI · ICE · LEDGES · CHASMS · COMBAT LOG');
}

// 3. Campaign complete: the victory screen with stats, MVP and the banner.
function stageVictory(G) {
  var S = R.newBattle(2, 5), by = S.stats.by;
  S.ev = [];
  S.units.forEach(function (u) { if (u.side === 'e') { u.dead = true; u.hp = 0; } });
  placeUnit(S, 'shield', 0, 5, 5, 12); placeUnit(S, 'halberd', 0, 6, 4, 9); placeUnit(S, 'scout', 0, 4, 6); placeUnit(S, 'monk', 0, 5, 6); placeUnit(S, 'ram', 0, 6, 6, 4);
  unitOfKind(S, 'halberd', 0).dead = false;
  S.over = 'win'; S.round = 8; S.stats.turns = 37; S.stats.dmg = 286; S.stats.routed = 9; S.stats.lost = 1;
  by[unitOfKind(S, 'scout', 0).id] = { dmg: 121, kills: 4, heal: 0 }; by[unitOfKind(S, 'ram', 0).id] = { dmg: 74, kills: 3, heal: 0 }; by[unitOfKind(S, 'monk', 0).id] = { dmg: 12, kills: 0, heal: 40 };
  unitOfKind(S, 'shield', 0).dead = true;
  G.camp.idx = 2; G.S = S; G.screen = 'result'; V.sync(S); UI.logLines = ['The Rime Matriarch falls. The pack scatters.'];
  UI.update(G); UI.draw(G.ctx, G);
  drawCaptionBand(G.ctx, 'VICTORY · 3 BATTLES · CAMPAIGN COMPLETE');
}

// Public API of this file, shared through the global BP namespace.
Object.assign(Shots, {
  run: runShot,
});

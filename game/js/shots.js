// shots.js - debug states for the store screenshots: index.html?shot=cover|enemy|victory (&seed=7).
// Each one stages a real battle state, drives the same rules, animation and UI code the game uses, draws a frame,
// then adds a caption band. Nothing here is mocked art: it is the game rendering itself.
(function (BP) {
  'use strict';
  var R = BP.Rules, V = BP.View, UI = BP.UI, AI = BP.AI, Shots = (BP.Shots = {});

  function seeded(seed) { var a = seed >>> 0; return function () { a = (a + 0x6d2b79f5) >>> 0; var t = Math.imul(a ^ (a >>> 15), a | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
  function byKind(S, k, n) { return S.units.filter(function (u) { return u.k === k; })[n || 0]; }
  function put(S, k, n, x, y, hp) { var u = byKind(S, k, n); u.x = x; u.y = y; if (hp != null) u.hp = hp; return u; }
  function makeActive(S, u) {
    S.order = [u.id].concat(S.order.filter(function (id) { return id !== u.id; })); S.cur = 0; S.active = u.id;
    S.tp = { id: u.id, moved: false, acted: false, sx: u.x, sy: u.y };
  }
  function caption(c, s) {
    var g = c.createLinearGradient(0, 916, 0, 1000); g.addColorStop(0, '#d98a22'); g.addColorStop(1, '#7a420f');
    c.fillStyle = g; c.fillRect(0, 916, 1600, 84); c.fillStyle = '#fff1cf'; c.fillRect(0, 916, 1600, 4); c.fillStyle = '#3b1d06'; c.fillRect(0, 996, 1600, 4);
    V.text(c, s, 800, 960, 58, '#fff8e0', 'center', '#3b1d06');
  }
  function runUntil(S, pred, limit) {
    for (var t = 0; t < limit; t += 1 / 60) { V.update(S, 1 / 60); if (pred()) return; }
  }

  // 1. The Summit mid-battle: selected Scout, blue/red overlays, forecast, bell push preview with arrows.
  function cover(G) {
    var S = R.newBattle(2, 7), sc, hv = { x: 4, y: 5 };
    S.round = 3; S.ev = [];
    put(S, 'shield', 0, 3, 6, 22); put(S, 'halberd', 0, 7, 6, 19); sc = put(S, 'scout', 0, 4, 7); put(S, 'monk', 0, 5, 7); put(S, 'ram', 0, 7, 7, 15);
    put(S, 'boss', 0, 5, 1, 41); put(S, 'gnawer', 0, 5, 5); put(S, 'gnawer', 1, 4, 5); put(S, 'brute', 0, 7, 4, 20); put(S, 'slinger', 0, 6, 5, 5); put(S, 'icewright', 0, 8, 2);
    S.bells[1].cd = 1; S.walls.push({ x: 3, y: 3, t: 2 });
    makeActive(S, sc);
    G.S = S; G.screen = 'battle'; V.sync(S);
    UI.logLines = ['Round 2: Rime Matriarch calls a Gnawer from the snow.', 'Brute hits Halberdier for 9.', 'Ram Rider charges the Brute: 12, shoved 1.', 'The bell tolls! 2 raider(s) driven back.', 'Gnawer plunges into the chasm.'];
    UI.refresh(G); UI.hover = hv; UI.b.cursor = hv; UI.b.showBell = 2; UI.pinCard = sc; UI.update(G);
    UI.banner = null;
    UI.draw(G.ctx, G);
    caption(G.ctx, 'GRID · RANGES · TURN ORDER · BELLS PUSH FOES');
  }

  // 2. Bell Ravine on the Frostgnaw turn: AI moves, a strike in flight, combat log, ice, ledges and the chasm.
  function enemy(G) {
    var S = R.newBattle(1, 11), wolf, i;
    S.round = 2; S.ev = [];
    put(S, 'shield', 0, 3, 6, 17); put(S, 'halberd', 0, 8, 6); put(S, 'scout', 0, 3, 8); put(S, 'monk', 0, 4, 7, 12); put(S, 'ram', 0, 6, 7);
    wolf = put(S, 'wolf', 0, 3, 5); put(S, 'wolf', 1, 8, 4); put(S, 'brute', 0, 4, 3); put(S, 'slinger', 0, 3, 2); put(S, 'slinger', 1, 9, 2);
    put(S, 'gnawer', 0, 2, 1); put(S, 'gnawer', 1, 9, 1); put(S, 'howler', 0, 6, 2); put(S, 'icewright', 0, 7, 1);
    S.bells[0].cd = 1;
    S.walls.push({ x: 6, y: 3, t: 2 });
    makeActive(S, wolf);
    G.S = S; G.screen = 'battle'; V.sync(S); UI.logLines = []; V.hook = function (e) { if (e.t === 'log') UI.logLines.push(e.s); };
    UI.logLines = ['Round 2 begins. Frostgnaw raiders advance.', 'Howler howls: raiders rally (+2 ATK).', 'Slinger hits Bellmonk for 6 [Cover -2].'];
    UI.hover = null; UI.b.cursor = { x: wolf.x, y: wolf.y };
    var plan = AI.plan(S, wolf);
    if (plan.move) R.doMove(S, wolf, plan.move.x, plan.move.y);
    if (plan.act && plan.act.type === 'attack') R.doAttack(S, wolf, R.unitAt(S, plan.act.tx, plan.act.ty));
    V.play(S.ev); S.ev = [];
    runUntil(S, function () { return V.cur && V.cur.e.t === 'hit' && V.cur.t > 0.12; }, 5);
    UI.update(G); UI.pinCard = null;
    UI.showBanner('FROSTGNAW TURN', 'Raiders hunt the weak and avoid the bells', '#6fe6ff', 3); UI.banner.t0 = V.clock - 0.6;
    UI.draw(G.ctx, G);
    caption(G.ctx, 'ENEMY AI · ICE · LEDGES · CHASMS · COMBAT LOG');
  }

  // 3. Campaign complete: the victory screen with stats, MVP and the banner.
  function victory(G) {
    var S = R.newBattle(2, 5), by = S.stats.by;
    S.ev = [];
    S.units.forEach(function (u) { if (u.side === 'e') { u.dead = true; u.hp = 0; } });
    put(S, 'shield', 0, 5, 5, 12); put(S, 'halberd', 0, 6, 4, 9); put(S, 'scout', 0, 4, 6); put(S, 'monk', 0, 5, 6); put(S, 'ram', 0, 6, 6, 4);
    byKind(S, 'halberd', 0).dead = false;
    S.over = 'win'; S.round = 8; S.stats.turns = 37; S.stats.dmg = 286; S.stats.routed = 9; S.stats.lost = 1;
    by[byKind(S, 'scout', 0).id] = { dmg: 121, kills: 4, heal: 0 }; by[byKind(S, 'ram', 0).id] = { dmg: 74, kills: 3, heal: 0 }; by[byKind(S, 'monk', 0).id] = { dmg: 12, kills: 0, heal: 40 };
    byKind(S, 'shield', 0).dead = true;
    G.camp.idx = 2; G.S = S; G.screen = 'result'; V.sync(S); UI.logLines = ['The Rime Matriarch falls. The pack scatters.'];
    UI.update(G); UI.draw(G.ctx, G);
    caption(G.ctx, 'VICTORY · 3 BATTLES · CAMPAIGN COMPLETE');
  }

  Shots.run = function (G, name, q) {
    Math.random = seeded(parseInt(q.get('seed'), 10) || 7);
    V.clock = 3.3; V.shake = 0;
    var fn = { cover: cover, enemy: enemy, victory: victory }[name];
    if (fn) { fn(G); document.title = 'shot ready: ' + name; return; }
    // extra debug frames for development: title, map, brief
    G.screen = { title: 'title', map: 'map', brief: 'brief' }[name] || 'title'; UI.draw(G.ctx, G);
  };
})(window.BP);

// main.js - boots the game and runs the flow: title, campaign map, briefing, battle, result, campaign complete.
// It owns the frame loop, the player's undo stack and the enemy-turn driver; rules.js decides, render.js animates.
'use strict';

function frameLoop(t) {
  var dt = Math.min(0.05, (t - last) / 1000 || 0.016);
  last = t;
  updateGame(dt);
  UI.draw(G.ctx, G);
  requestAnimationFrame(frameLoop);
}

function updateGame(dt) {
  var S = G.S;
  if (G.screen !== 'battle' && G.screen !== 'result') { V.clock += dt; return; }
  V.update(S, dt);
  followCamera(dt);
  if (G.screen === 'result') return;
  if (G.pendingEnd) { if (!V.busy()) { G.wait -= dt; if (G.wait <= 0) { G.pendingEnd = false; if (!S.over) { R.endTurn(S); G.flush(); } } } }
  else enemyTurn(dt);
  if (S.over && !V.busy()) {
    G.endTimer += dt;
    if (G.endTimer > 1.4) {
      if (S.over === 'win') { var t = G.camp.total, st = S.stats; t.turns += st.turns; t.dmg += st.dmg; t.routed += st.routed; t.lost += st.lost; }
      G.screen = 'result';
    }
  }
  playerSync();
}

function startBattle() {
  var c = G.camp;
  G.S = R.newBattle(c.idx, (c.seed * 101 + c.idx * 13 + c.tries * 7) | 0);
  V.disp = {}; V.fx = []; V.q = []; V.cur = null; V.sync(G.S);
  UI.logLines = []; UI.banner = null; UI.hover = null; UI.b.showBell = null;
  G.undo = []; G.ai = null; G.pendingEnd = false; G.lastSide = null; G.endTimer = 0; G.key = ''; G.help = false; G.blockInput = false;
  G.screen = 'battle';
  G.flush();
  if (c.idx === 0 && c.tries === 0) UI.logLines.push('Tip: press H for the rules. Blue tiles are moves, red tiles are attacks.');
}

// A command from the player: snapshot for undo, run it, hand the events to the animator.
function runPlayerCommand(fn) {
  var S = G.S;
  if (!UI.canInput(G)) return;
  var snap = R.snapshot(S), key = function () { return S.ev.length + '|' + S.cur + '|' + S.tp.moved + '|' + S.tp.acted + '|' + S.active; }, before = key();
  fn();
  if (key() === before) return;
  G.undo.push(snap);
  G.flush();
  if (S.tp && S.tp.acted && !S.over) { G.pendingEnd = true; G.wait = 0.35; }
  UI.b.armed = null; UI.b.mode = null;
  V.ov = {}; UI.forecast = null; UI.bellLine = null;   // drop the previews while the result animates
  G.key = '';
}

function undoLastCommand() {
  if (!G.undo.length || !UI.canInput(G)) return;
  R.restore(G.S, G.undo.pop());
  V.q = []; V.cur = null; V.fx = []; V.sync(G.S);
  UI.logLines.push('Undo: the last command is taken back.');
  G.key = '';
  BP.Audio.play('click');
}

var R = BP.Rules, V = BP.View, UI = BP.UI, AI = BP.AI;
var G = (BP.G = { screen: 'title', S: null, camp: { idx: 0, seed: 1, tries: 0, total: { turns: 0, dmg: 0, routed: 0, lost: 0 } }, undo: [], ai: null, pendingEnd: false, wait: 0, lastSide: null, key: '', endTimer: 0, ctx: null });
var canvas, last = 0;

// ---------- flow ----------
function flushEvents() {V.play(G.S.ev); G.S.ev = []; }
function pressMenu(id) {
  var c = G.camp, A = BP.Audio;
  A.play('click');
  if (id === 'start') G.screen = 'map';
  else if (id === 'go') G.screen = 'brief';
  else if (id === 'deploy') G.startBattle();
  else if (id === 'next') {
    if (G.S.over === 'win') { if (c.idx >= BP.MAPS.length - 1) G.screen = 'done'; else { c.idx++; c.tries = 0; G.screen = 'map'; } }
    else { c.tries++; G.startBattle(); }
  } else if (id === 'title') { c.idx = 0; c.tries = 0; c.total = { turns: 0, dmg: 0, routed: 0, lost: 0 }; G.screen = 'title'; }
  else UI.press(G, id);
}


V.hook = function (e) {
  if (e.t === 'log') { UI.logLines.push(e.s); if (UI.logLines.length > 60) UI.logLines.shift(); }
  if (e.t === 'turn') UI.enemyForecast = null;
  if (e.t === 'atk') UI.lastAtk = e.id;
  if (e.t === 'hit' && UI.lastAtk) {
    var a = R.unit(G.S, UI.lastAtk), t = R.unit(G.S, e.id), d = V.disp[e.id];
    if (a && t && a.side !== t.side) UI.enemyForecast = { kind: 'hit', title: BP.UNITS[a.k].name + ' → ' + BP.UNITS[t.k].name, head: '-' + e.n + (e.crit ? ' CRIT' : ''), hp: Math.ceil(d ? d.hp : t.hp), max: t.max, after: e.hp, kill: e.hp <= 0, lines: (e.mods || []).map(function (m) { return { s: m.l + ' ' + m.v, c: '#ffcf8a' }; }).concat(e.crit ? [{ s: 'Critical hit!', c: '#ffe08a' }] : []) };
    UI.lastAtk = 0;
  }
  UI.bannerFor(G, e);
  BP.Audio.forEvent(e, G.S);
};

function playerSync() {
  var S = G.S, k = S.round + ':' + S.cur + ':' + S.active + ':' + S.tp.moved + ':' + S.tp.acted + ':' + G.undo.length;
  if (k !== G.key && UI.canInput(G)) { G.key = k; UI.refresh(G); UI.update(G); }
}
function enemyTurn(dt) {
  var S = G.S, u = R.active(S);
  if (S.over || !u || u.side !== 'e') { G.ai = null; return; }
  if (V.busy() || G.help) return;
  var a = G.ai;
  if (!a) { G.ai = { id: u.id, plan: AI.plan(S, u), step: 0, wait: 0.5 }; G.undo = []; V.ov = {}; return; }
  a.wait -= dt;
  if (a.wait > 0) return;
  var p = a.plan;
  if (a.step === 0) { a.step = 1; a.wait = 0.25; if (p && p.move) { R.doMove(S, u, p.move.x, p.move.y); G.flush(); } }
  else if (a.step === 1) {
    a.step = 2; a.wait = 0.45;
    if (p && p.act) { if (p.act.type === 'attack') R.doAttack(S, u, R.unitAt(S, p.act.tx, p.act.ty)); else R.special(S, u, p.act.tx, p.act.ty); G.flush(); }
  } else { G.ai = null; if (!S.over) R.endTurn(S); G.flush(); }
}

G.update = updateGame;   // exposed so a test harness can fast-forward the game

// ---------- input ----------
function toLogical(e) { var r = canvas.getBoundingClientRect(); return { x: (e.clientX - r.left) * 1600 / r.width, y: (e.clientY - r.top) * 1000 / r.height }; }
function fitCanvas() {
  var k = Math.min(window.innerWidth / 1600, window.innerHeight / 1000);
  canvas.style.width = 1600 * k + 'px'; canvas.style.height = 1000 * k + 'px';
  canvas.style.left = (window.innerWidth - 1600 * k) / 2 + 'px'; canvas.style.top = (window.innerHeight - 1000 * k) / 2 + 'px';
}
// Camera: G.zoom (1 to 1.5, set by +/- or the mouse wheel) eases in and follows the active unit.
function followCamera(dt) {
  var cam = V.cam, z = G.zoom || 1, u = G.S && R.active(G.S), fx = 800, fy = 440;
  if (z > 1 && u) { var p = V.unitPos(G.S, u); fx = p.x; fy = p.y - 40; }
  var k = Math.min(1, dt * 6);
  cam.z += (z - cam.z) * k; cam.fx += (fx - cam.fx) * k; cam.fy += (fy - cam.fy) * k;
}
function zoomBy(step) { G.zoom = Math.max(1, Math.min(1.5, Math.round(((G.zoom || 1) + step) * 100) / 100)); }
function onGameKey(e) {
  BP.Audio.wake();
  var k = e.key, s = G.screen;
  if (k === '+' || k === '=') { zoomBy(0.1); return; }
  if (k === '-' || k === '_') { zoomBy(-0.1); return; }
  if (s === 'battle' && UI.onKey(G, e)) { e.preventDefault(); return; }
  if (k === 'm' || k === 'M') { BP.Audio.toggle(); return; }
  if (k === 'Enter' || k === ' ') {
    e.preventDefault();
    if (s === 'title') G.press('start'); else if (s === 'map') G.press('go'); else if (s === 'brief') G.press('deploy'); else if (s === 'result') G.press('next'); else if (s === 'done') G.press('title');
  } else if (k === 'Escape' && s === 'brief') G.screen = 'map';
}

function bootGame() {
  canvas = document.getElementById('game');
  G.ctx = canvas.getContext('2d');
  var q = new URLSearchParams(location.search);
  if (q.get('seed')) G.camp.seed = parseInt(q.get('seed'), 10) || 1;
  fitCanvas();
  window.addEventListener('resize', fitCanvas);
  if (q.get('shot') && BP.Shots) { BP.Shots.run(G, q.get('shot'), q); return; }
  document.addEventListener('keydown', onGameKey);
  canvas.addEventListener('contextmenu', function (e) { e.preventDefault(); });
  canvas.addEventListener('wheel', function (e) { zoomBy(e.deltaY < 0 ? 0.1 : -0.1); e.preventDefault(); }, { passive: false });
  canvas.addEventListener('mousemove', function (e) { var p = toLogical(e); UI.onMove(G, p.x, p.y); });
  canvas.addEventListener('mousedown', function (e) { BP.Audio.wake(); var p = toLogical(e); UI.mouse = p; UI.onClick(G, p.x, p.y, e.button); e.preventDefault(); });
  if (q.get('map')) { G.camp.idx = Math.max(0, Math.min(2, parseInt(q.get('map'), 10) || 0)); G.screen = 'brief'; }
  requestAnimationFrame(frameLoop);
}
if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', bootGame); else bootGame();

// Public API of this file, shared through the global BP namespace.
Object.assign(G, {
  flush: flushEvents,
  startBattle: startBattle,
  press: pressMenu,
  cmd: runPlayerCommand,
  doUndo: undoLastCommand,
});

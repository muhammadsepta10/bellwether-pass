// ui.js - the interface: initiative bar, unit card, damage forecast, combat log, buttons, banners, the title /
// map / briefing / result screens, and the battle input state machine (mouse and keyboard share it).
'use strict';

function onPointerClick(G, x, y, button) {
  for (var i = UI.hits.length - 1; i >= 0; i--) {
    var h = UI.hits[i];
    if (x >= h.x && x < h.x + h.w && y >= h.y && y < h.y + h.h) { G.press(h.id); return true; }
  }
  if (G.screen !== 'battle') return false;
  if (!UI.canInput(G)) return false;
  if (button === 2) { UI.cancel(G); return true; }
  var t = V.pick(G.S, x, y);
  if (!t) { UI.cancel(G); return true; }
  clickTile(G, t);
  return true;
}

function onKeyPress(G, e) {
  var k = e.key, S = G.S;
  if (G.screen !== 'battle') return false;
  if (k === 'm' || k === 'M') { BP.Audio.toggle(); return true; }
  if (k === 'h' || k === 'H' || k === '?') { toggleHelp(G); return true; }
  if (G.help) { if (k === 'Escape' || k === 'Enter' || k === ' ') toggleHelp(G); return true; }
  if (!UI.canInput(G)) return false;
  var B = UI.b, u = R.active(S), d = { ArrowUp: [0, -1], ArrowDown: [0, 1], ArrowLeft: [-1, 0], ArrowRight: [1, 0], w: [0, -1], s: [0, 1], a: [-1, 0], d: [1, 0], W: [0, -1], S: [0, 1], A: [-1, 0], D: [1, 0] }[k];
  if (d) { var nx = Math.max(0, Math.min(BP.W - 1, B.cursor.x + d[0])), ny = Math.max(0, Math.min(BP.H - 1, B.cursor.y + d[1])); B.cursor = { x: nx, y: ny }; UI.hover = null; UI.update(G); return true; }
  if (k === 'Enter') { if (B.armed) confirmArmed(G); else clickTile(G, B.cursor); return true; }
  if (k === 'Escape') { UI.cancel(G); return true; }
  if (k === '1') { UI.setMode(G, 'attack'); return true; }
  if (k === '2') { UI.setMode(G, 'special'); return true; }
  if (k === '3' || k === 'r' || k === 'R') { UI.setMode(G, 'ring'); return true; }
  if (k === ' ') { G.cmd(function () { R.wait(S, u); }); return true; }
  if (k === 'e' || k === 'E') { G.cmd(function () { S.tp.acted = true; }); return true; }
  if (k === 'z' || k === 'Z') { G.doUndo(); return true; }
  if (k === 'Tab') { var us = R.alive(S, 'e'); if (us.length) { var i = us.findIndex(function (q) { return q.x === B.cursor.x && q.y === B.cursor.y; }); var n = us[(i + 1) % us.length]; B.cursor = { x: n.x, y: n.y }; UI.hover = null; UI.update(G); } return true; }
  return false;
}

function updatePreview(G) {
  var S = G.S, u = R.active(S), B = UI.b, ov = {}, a = B.armed, h = UI.hover || null;
  V.ov = ov; UI.forecast = null; UI.bellLine = null;
  if (!u || S.over || G.screen !== 'battle') return;
  ov.cur = UI.hover || B.cursor;
  if (u.side !== 'w') return;
  // Hovering a raider shows its threat: every tile it could walk to and then strike.
  var hu = h && R.unitAt(S, h.x, h.y);
  if (hu && hu.side === 'e' && !a && !R.inRange(S, u, u.x, u.y, hu.x, hu.y)) {
    ov.threat = {};
    R.moves(S, hu).forEach(function (n) { R.attackTiles(S, hu, n.x, n.y).forEach(function (t) { ov.threat[t.x + ',' + t.y] = 1; }); });
  }
  // Bells this Warden could ring from where it stands get a floating RING tag.
  ov.ringTag = {};
  if (!S.tp.acted) R.ringable(S, u).forEach(function (i) { ov.ringTag[S.bells[i].x + ',' + S.bells[i].y] = 1; });
  var pos =a && a.from ? a.from : (h && B.moves && B.moves[h.x + ',' + h.y] && !R.unitAt(S, h.x, h.y) && !a ? h : { x: u.x, y: u.y });
  if (B.moves && !a && S.tp.moved === false) { ov.move = {}; Object.keys(B.moves).forEach(function (k) { ov.move[k] = 1; }); }
  var rangeKind = B.mode === 'special' ? 'spec' : 'atk';
  if (B.mode !== 'special') { ov.atk = {}; R.attackTiles(S, u, pos.x, pos.y).forEach(function (t) { ov.atk[t.x + ',' + t.y] = 1; }); }
  else { ov.spec = {}; R.specialTargets(S, u).forEach(function (t) { ov.spec[t.x + ',' + t.y] = 1; }); }
  if (!S.tp.moved && !a && h && B.moves[h.x + ',' + h.y] && (h.x !== u.x || h.y !== u.y) && !R.unitAt(S, h.x, h.y)) { var nd = B.reach[h.x + ',' + h.y]; ov.path = [{ x: u.x, y: u.y }].concat(nd.path); ov.cost = nd.c; }
  if (a && a.from) { ov.path = [{ x: u.x, y: u.y }].concat(a.from.path); ov.cost = a.from.c; }
  // forecast: armed first, else the hovered tile
  var tgt = a ? { x: a.tx, y: a.ty } : h, fo = tgt && R.unitAt(S, tgt.x, tgt.y), bell = tgt && R.bellAt(S, tgt.x, tgt.y), bi = a && a.kind === 'ring' ? a.bell : (bell ? S.bells.indexOf(bell) : -1);
  if (a && a.kind === 'attack' || (!a && fo && fo.side === 'e')) {
    ov.tgt = { x: fo.x, y: fo.y }; UI.forecast = attackForecast(G, u, fo, pos);
  } else if (a && a.kind === 'special') {
    var fs = R.unitAt(S, a.tx, a.ty);
    if (u.k === 'scout' && fs) UI.forecast = attackForecast(G, u, fs, pos, { mult: 1.5, label: 'Aimed shot' }, 'Aimed Shot');
    else if (u.k === 'halberd') { var adj = R.specialTargets(S, u); UI.forecast = adj.length ? attackForecast(G, u, adj[0], pos, { mult: 0.75, label: 'Sweep' }, 'Sweep (' + adj.length + ' foes)') : null; adj.forEach(function (q) { ov.tgt = { x: q.x, y: q.y }; }); }
    else if (u.k === 'ram' && fs) { var co = R.chargeOptions(S, u).filter(function (q) { return q.target === fs; })[0]; if (co) { UI.forecast = attackForecast(G, u, fs, co.to, { bonus: co.n - 1 }, 'Charge'); ov.path = [{ x: u.x, y: u.y }].concat(Array.apply(null, Array(co.n)).map(function (_, i) { return { x: u.x + co.dir[0] * (i + 1), y: u.y + co.dir[1] * (i + 1) }; })); var pp = R.pushPlan(S, fs, co.dir[0], co.dir[1]); ov.arrows = [{ from: { x: fs.x, y: fs.y }, path: pp.path, kind: pp.kind, dir: pp.dir, n: BP.RULE.collide }]; } }
    else if (u.k === 'monk' && fs) UI.forecast = { kind: 'hit', title: 'Mend ' + BP.UNITS[fs.k].name, head: '+' + Math.min(BP.RULE.mend, fs.max - fs.hp) + ' HP', hp: fs.hp, max: fs.max, after: Math.min(fs.max, fs.hp + BP.RULE.mend), lines: [] };
    else if (u.k === 'shield' && fs) UI.forecast = { kind: 'ring', title: 'Guard ' + BP.UNITS[fs.k].name, head: '-' + BP.RULE.guard + ' damage taken', lines: [{ s: 'Until Tamsin acts again', c: '#9fd8ff' }] };
    if (fs) ov.tgt = { x: fs.x, y: fs.y };
  }
  if (bi >= 0 && S.bells[bi]) {
    var bb = S.bells[bi]; ov.bellZone = {};
    for (var dy = -2; dy <= 2; dy++) for (var dx = -2; dx <= 2; dx++) if (Math.abs(dx) + Math.abs(dy) <= 2 && R.inb(bb.x + dx, bb.y + dy)) ov.bellZone[(bb.x + dx) + ',' + (bb.y + dy)] = 1;
    if (bb.cd === 0) {
      var plan = R.planRing(S, bi);
      ov.arrows = plan.map(function (p) { return { from: p.from, path: p.path, kind: p.kind, dir: p.dir, n: p.n }; });
      if (!UI.forecast || a && a.kind === 'ring') UI.forecast = ringForecast(G, bi);
      else { var rf = ringForecast(G, bi); UI.bellLine = { s: 'Bell ' + 'ABC'[bi] + ': ' + rf.head, c: rf.falls ? '#ff8a96' : '#ffe08a' }; }
    } else if (!UI.forecast) UI.forecast = { kind: 'ring', title: 'BELL ' + 'ABC'[bi], head: 'Cooling: ' + bb.cd + ' round(s)', lines: [] };
  } else if (B.showBell != null && S.bells[B.showBell]) {
    var sb = B.showBell, sp = R.planRing(S, sb); ov.bellZone = {};
    for (var yy = -2; yy <= 2; yy++) for (var xx = -2; xx <= 2; xx++) if (Math.abs(xx) + Math.abs(yy) <= 2) ov.bellZone[(S.bells[sb].x + xx) + ',' + (S.bells[sb].y + yy)] = 1;
    ov.arrows = sp.map(function (p) { return { from: p.from, path: p.path, kind: p.kind, dir: p.dir, n: p.n }; });
    var rf2 = ringForecast(G, sb); UI.bellLine = { s: 'Bell ' + 'ABC'[sb] + ': ' + rf2.head, c: rf2.falls ? '#ff8a96' : '#ffe08a' };
  } else if (u.side === 'w') {
    var rb2 = R.ringable(S, u);
    if (rb2.length && !UI.forecast) { var rf3 = ringForecast(G, rb2[0]); UI.bellLine = { s: 'Bell ' + 'ABC'[rb2[0]] + ' in reach: ' + rf3.head, c: rf3.falls ? '#ff8a96' : '#ffe08a' }; }
  }
}

function drawScreen(c, G) {
  if (G.screen === 'title') UI.drawTitle(c, G);
  else if (G.screen === 'map') UI.drawMap(c, G);
  else if (G.screen === 'brief') UI.drawBrief(c, G);
  else if (G.screen === 'done') UI.drawDone(c, G);
  else { UI.drawBattle(c, G); if (G.screen === 'result') UI.drawResult(c, G); }
}

function drawBattleScreen(c, G) {
  var S = G.S, u = UI.pinCard || (UI.hover && R.unitAt(S, UI.hover.x, UI.hover.y)) || R.active(S);
  UI.hits = [];
  V.drawBackground(c); V.drawBoard(c, S); V.drawSnow(c); V.drawVignette(c);
  drawInitiative(c, S); drawBossBar(c, S); drawCorners(c, G); if (u) drawCard(c, G, u); drawForecast(c, G); drawLog(c, G); drawHints(c); drawBanner(c); drawToast(c);
  if (G.help) drawHelp(c, G);
}

var R = BP.Rules, V = BP.View, UI = (BP.UI = {});
var FONT = V.FONT, text = V.text, poly = V.poly, ell = V.ell;
var GOLD = '#ffc23a', BRONZE = '#c98a35', INK = '#f4efe3', CYAN = '#6fe6ff';

UI.hits = [];         // clickable rectangles of the current frame
UI.banner = null;     // {t, s, sub, col, t0}
UI.logLines = [];     // lines shown in the combat log as their events play
UI.b = { u: null, mode: null, armed: null, cursor: { x: 6, y: 5 }, hover: null, reach: null };
UI.mouse = { x: 800, y: 500 };

// ---------- widgets ----------
function roundRect(c, x, y, w, h, r) { c.beginPath(); c.moveTo(x + r, y); c.arcTo(x + w, y, x + w, y + h, r); c.arcTo(x + w, y + h, x, y + h, r); c.arcTo(x, y + h, x, y, r); c.arcTo(x, y, x + w, y, r); c.closePath(); }
function drawPanel(c, x, y, w, h, title, col) {
  roundRect(c, x, y, w, h, 12); c.fillStyle = 'rgba(11,17,36,.9)'; c.fill(); c.strokeStyle = col || BRONZE; c.lineWidth = 3; c.stroke();
  if (title) { text(c, title, x + 14, y + 20, 20, col || GOLD, 'left', false); }
}
function wrapText(c, s, w, size) {
  c.font = 'bold ' + size + 'px ' + FONT;
  var words = s.split(' '), lines = [], line = '';
  words.forEach(function (wd) { var t = line ? line + ' ' + wd : wd; if (c.measureText(t).width > w && line) { lines.push(line); line = wd; } else line = t; });
  if (line) lines.push(line);
  return lines;
}
function drawParagraph(c, s, x, y, w, size, col, lh) {
  wrapText(c, s, w, size).forEach(function (l, i) { text(c, l, x, y + i * (lh || size * 1.22), size, col || INK, 'left', false); });
}
function drawButton(c, id, x, y, w, h, label, key, on, hot) {
  var hov = on && UI.mouse.x >= x && UI.mouse.x < x + w && UI.mouse.y >= y && UI.mouse.y < y + h;
  if (on) UI.hits.push({ x: x, y: y, w: w, h: h, id: id });
  var g = c.createLinearGradient(0, y, 0, y + h);
  g.addColorStop(0, hot ? '#f0a82a' : hov ? '#4a5f86' : '#2b3a5c'); g.addColorStop(1, hot ? '#a8641f' : hov ? '#2c3a5a' : '#18233f');
  roundRect(c, x, y, w, h, 10); c.fillStyle = on ? g : '#1a2133'; c.fill(); c.strokeStyle = hot ? '#fff1cf' : on ? BRONZE : '#3b4560'; c.lineWidth = hov ? 4 : 3; c.stroke();
  text(c, label, x + (key ? w / 2 + 14 : w / 2), y + h / 2 + 1, Math.min(26, h * 0.5), on ? '#fff' : '#7b86a0', 'center', false);
  if (key) { roundRect(c, x + 8, y + h / 2 - 15, 30, 30, 6); c.fillStyle = on ? '#0b1224' : '#141b2c'; c.fill(); c.strokeStyle = on ? GOLD : '#3b4560'; c.lineWidth = 2; c.stroke(); text(c, key, x + 23, y + h / 2 + 1, 20, on ? GOLD : '#5b6580', 'center', false); }
}
function drawBar(c, x, y, w, h, hp, max) {
  var r = Math.max(0, hp / max);
  c.fillStyle = '#0b0f1e'; c.fillRect(x, y, w, h); c.fillStyle = r > 0.5 ? '#4fd36a' : r > 0.25 ? '#f2c230' : '#f0524a'; c.fillRect(x + 2, y + 2, (w - 4) * r, h - 4);
  text(c, Math.ceil(hp) + ' / ' + max, x + w / 2, y + h / 2 + 1, h - 6, '#fff');
}

// ---------- initiative bar ----------
function drawInitiative(c, S) {
  var g = c.createLinearGradient(0, 0, 0, 104);
  g.addColorStop(0, 'rgba(6,10,24,.96)'); g.addColorStop(1, 'rgba(18,28,52,.9)');
  c.fillStyle = g; c.fillRect(0, 0, 1600, 104); c.fillStyle = BRONZE; c.fillRect(0, 102, 1600, 3);
  roundRect(c, 12, 8, 152, 86, 12); c.fillStyle = '#0b1224'; c.fill(); c.strokeStyle = BRONZE; c.lineWidth = 3; c.stroke();
  text(c, 'ROUND', 88, 30, 22, GOLD, 'center', false); text(c, String(S.round), 88, 68, 48, '#fff', 'center', false);
  var up = R.upcoming(S), x = 182, gap = 8;
  function card(id, sz, y, first) {
    var u = R.unit(S, id), d = V.disp[id];
    V.portrait(c, u.k, x, y, sz, u.side, !first && sz < 60);
    c.strokeStyle = first ? '#fff' : u.side === 'w' ? GOLD : CYAN; c.lineWidth = first ? 5 : 3; c.strokeRect(x, y, sz, sz);
    var hp = d ? d.hp : u.hp;
    c.fillStyle = '#0b0f1e'; c.fillRect(x, y + sz - 10, sz, 10); c.fillStyle = hp / u.max > 0.5 ? '#4fd36a' : hp / u.max > 0.25 ? '#f2c230' : '#f0524a'; c.fillRect(x, y + sz - 10, sz * Math.max(0, hp / u.max), 10);
    roundRect(c, x + 2, y + 2, 30, 22, 5); c.fillStyle = 'rgba(8,10,24,.85)'; c.fill(); text(c, String(u.spd), x + 17, y + 14, 18, '#ffe9a8', 'center', false);
    x += sz + gap;
  }
  up.now.forEach(function (id, i) { card(id, i === 0 ? 88 : 70, i === 0 ? 9 : 17, i === 0); });
  var next = up.next, limit = 1580;
  if (x + 40 < limit) {
    c.fillStyle = BRONZE; c.fillRect(x + 4, 14, 3, 78); text(c, 'R' + (S.round + 1), x + 34, 22, 20, GOLD, 'center', false); x += 14;
    for (var i = 0; i < next.length && x + 58 < limit; i++) card(next[i], 52, 28, false);
  }
}

// ---------- panels ----------
function statBox(c, x, y, label, val, col) {
  text(c, label, x, y, 18, '#9fb0d0', 'left', false); text(c, String(val), x + 52, y, 26, col || '#fff', 'left', false);
}
function drawCard(c, G, u) {
  var X = 12, Y = 764, W = 490, H = 150;
  drawPanel(c, X, Y, W, H, null, u.side === 'w' ? GOLD : CYAN);
  var b = BP.UNITS[u.k], S = G.S;
  V.portrait(c, u.k, X + 10, Y + 10, 84, u.side, false); c.strokeStyle = u.side === 'w' ? GOLD : CYAN; c.lineWidth = 3; c.strokeRect(X + 10, Y + 10, 84, 84);
  text(c, b.name, X + 106, Y + 24, 27, '#fff', 'left', false);
  text(c, b.who ? b.who : (u.side === 'w' ? 'Warden' : 'Frostgnaw raider'), X + 106, Y + 49, 19, u.side === 'w' ? GOLD : CYAN, 'left', false);
  drawBar(c, X + 106, Y + 62, 190, 24, u.hp, u.max);
  var t = R.terr(S, u.x, u.y), st = [];
  if (u.st.guard) st.push('Guarded'); if (u.st.rally > 0) st.push('Rallied'); if (u.st.defend) st.push('Braced'); if (u.st.waited) st.push('Waited');
  text(c, st.join(' · '), X + 308, Y + 74, 18, '#9fe0ff', 'left', false);
  var rg = R.range(S, u, u.x, u.y);
  statBox(c, X + 12, Y + 110, 'ATK', u.atk); statBox(c, X + 108, Y + 110, 'DEF', u.def + t.def); statBox(c, X + 204, Y + 110, 'MOVE', u.mov); statBox(c, X + 312, Y + 110, 'RNG', rg[0] === rg[1] ? rg[0] : rg[0] + '-' + rg[1]); statBox(c, X + 408, Y + 110, 'SPD', u.spd);
  c.save(); c.beginPath(); c.rect(X + 8, Y + 124, W - 16, 24); c.clip();
  text(c, (b.sp ? b.sp.toUpperCase() + ': ' : '') + b.spText, X + 12, Y + 137, 16, b.sp ? '#ffe9a8' : '#d8e2f5', 'left', false); c.restore();
}
// The forecast panel: who hits whom, the exact damage, HP before and after, and every modifier by name.
function forecastBlock(c, G, f, x, y, w) {
  if (!f) { text(c, 'Hover a foe or a bell for a forecast.', x, y + 14, 21, '#9fb0d0', 'left', false); text(c, 'Damage is exact. Only crits are rolled.', x, y + 44, 19, '#7f90b2', 'left', false); return; }
  text(c, f.title, x, y, 21, GOLD, 'left', false);
  if (f.kind === 'ring') {
    text(c, f.head, x, y + 36, 31, f.falls ? '#ff8a96' : '#fff', 'left', false);
    f.lines.slice(0, 2).forEach(function (l, i) { text(c, l.s, x, y + 66 + i * 22, 21, l.c, 'left', false); });
    return;
  }
  text(c, f.head, x, y + 36, 40, f.kill ? '#ff8a96' : '#fff', 'left', false);
  if (f.after != null) {
    var bw = 150, bx = x + w - bw; c.fillStyle = '#0b0f1e'; c.fillRect(bx - 2, y + 2, bw + 4, 22);
    var r1 = f.hp / f.max, r2 = f.after / f.max; c.fillStyle = '#7a2a3a'; c.fillRect(bx, y + 4, bw * r1, 18); c.fillStyle = '#4fd36a'; c.fillRect(bx, y + 4, bw * r2, 18);
    text(c, 'HP ' + f.hp + ' → ' + f.after, bx + bw / 2, y + 14, 17, '#fff');
  }
  f.lines.slice(0, 2).forEach(function (l, i) { text(c, l.s, x, y + 66 + i * 22, 21, l.c, 'left', false); });
}
function drawForecast(c, G) {
  var X = 512, Y = 764, W = 480, H = 150;
  drawPanel(c, X, Y, W, H, null);
  var enemyTurn = G.S && R.active(G.S) && R.active(G.S).side === 'e';
  forecastBlock(c, G, UI.forecast || (enemyTurn ? UI.enemyForecast : null), X + 16, Y + 26, W - 32);
  if (UI.bellLine) text(c, UI.bellLine.s, X + 16, Y + H - 14, 21, UI.bellLine.c, 'left', false);
}
function drawLog(c, G) {
  var X = 1004, Y = 764, W = 584, H = 150;
  drawPanel(c, X, Y, W, H, 'COMBAT LOG');
  UI.logLines.slice(-4).forEach(function (l, i) {
    var col = /CRIT|plunges|crushed|down|slammed/.test(l) ? '#ffb3a8' : /mends|rings|tolls/.test(l) ? '#ffe08a' : '#e6ecf8';
    c.save(); c.beginPath(); c.rect(X + 12, Y + 36 + i * 28, W - 24, 28); c.clip(); text(c, l, X + 16, Y + 50 + i * 28, 22, col, 'left', false); c.restore();
  });
}
function drawCorners(c, G) {
  var S = G.S, u = R.active(S), B = UI.b, can = UI.canInput(G), p = u && u.side === 'w';
  var tg = p ? R.specialTargets(S, u) : [], rg = p ? R.ringable(S, u) : [];
  var y = 118;
  drawButton(c, 'attack', 12, y, 196, 54, 'Attack', '1', can && !S.tp.acted && R.targetsFrom(S, u, u.x, u.y).length > 0, B.mode === 'attack'); y += 60;
  drawButton(c, 'special', 12, y, 196, 54, p ? BP.UNITS[u.k].sp : 'Special', '2', can && tg.length > 0, B.mode === 'special'); y += 60;
  drawButton(c, 'ring', 12, y, 196, 54, 'Ring bell', '3', can && !S.tp.acted && S.bells.some(function (b) { return b.cd === 0; }), B.mode === 'ring'); y += 60;
  drawButton(c, 'wait', 12, y, 196, 54, R.canWait(S, u) ? 'Wait' : 'Brace', '␣', can, false);
  drawButton(c, 'end', 1392, 118, 196, 54, 'End turn', 'E', can, false);
  drawButton(c, 'undo', 1392, 178, 196, 54, 'Undo', 'Z', can && G.undo.length > 0, false);
  drawButton(c, 'mute', 1392, 238, 196, 54, BP.Audio.muted ? 'Sound off' : 'Sound on', 'M', true, false);
  drawButton(c, 'help', 12, 358, 196, 54, 'Rules', 'H', true, false);
  // tile info
  var h = UI.hover || B.cursor, t = h && R.inb(h.x, h.y) ? R.terr(S, h.x, h.y) : null;
  if (t) {
    drawPanel(c, 1392, 302, 196, 190, 'TILE ' + h.x + ',' + h.y);
    text(c, t.name, 1404, 352, 24, '#fff', 'left', false);
    var fr = S.frost[h.x + ',' + h.y] > 0 ? ' Frozen: thaws in ' + S.frost[h.x + ',' + h.y] + '.' : '';
    drawParagraph(c, t.note + fr, 1404, 384, 172, 18, '#d8e2f5', 22);
  }
  // objective and bells
  drawPanel(c, 12, 544, 400, 206, 'OBJECTIVE');
  drawParagraph(c, BP.MAPS[S.map].objective, 26, 584, 372, 24, '#fff', 28);
  text(c, 'Raiders left: ' + R.alive(S, 'e').length, 26, 622, 20, CYAN, 'left', false);
  S.bells.forEach(function (b, i) {
    var yy = 662 + i * 30; ell(c, 38, yy, 11, 11, b.cd ? '#5a6678' : GOLD, '#1a1322', 2);
    text(c, 'Bell ' + 'ABC'[i] + (b.cd ? ': cooling, ready in ' + b.cd + (b.cd > 1 ? ' rounds' : ' round') : ': ready'), 58, yy, 20, b.cd ? '#9fb0d0' : '#ffe08a', 'left', false);
  });
}
// Big name banner and HP bar for the Rime Matriarch, drawn only while she stands.
function drawBossBar(c, S) {
  var b = S.units.filter(function (u) { return u.boss && !u.dead; })[0];
  if (!b) return;
  var d = V.dispOf(S, b), x = 862, y = 114, w = 520;
  roundRect(c, x, y, w, 60, 10); c.fillStyle = 'rgba(14,8,34,.92)'; c.fill(); c.strokeStyle = '#d6a8ff'; c.lineWidth = 3; c.stroke();
  text(c, 'RIME MATRIARCH', x + 14, y + 17, 26, '#e9d6ff', 'left', false);
  text(c, S.phase === 1 ? 'PHASE 1: THE PACK' : 'PHASE 2: THE FREEZE', x + w - 14, y + 17, 19, S.phase === 1 ? '#9fe0ff' : '#ffb3d6', 'right', false);
  var r = Math.max(0, d.hp / b.max);
  c.fillStyle = '#0b0f1e'; c.fillRect(x + 12, y + 32, w - 24, 22); c.fillStyle = '#9a5cf0'; c.fillRect(x + 14, y + 34, (w - 28) * r, 18);
  c.fillStyle = 'rgba(255,255,255,.25)'; c.fillRect(x + 14, y + 34, (w - 28) * r, 5); c.fillStyle = '#fff'; c.fillRect(x + 14 + (w - 28) / 2 - 1, y + 30, 3, 26);
  text(c, Math.ceil(d.hp) + ' / ' + b.max, x + w / 2, y + 44, 17, '#fff');
}
// The help sheet (H): terrain legend, the bell rule and what each Warden does. Any click or key closes it.
function toggleHelp(G) {
  G.help = !G.help;
  G.blockInput = G.help;
}
function drawHelp(c, G) {
  c.fillStyle = 'rgba(4,8,20,.86)'; c.fillRect(0, 0, 1600, 1000);
  UI.hits = [{ x: 0, y: 0, w: 1600, h: 1000, id: 'help' }];
  drawPanel(c, 130, 110, 1340, 800, null, GOLD);
  text(c, 'HOW TO PLAY', 800, 152, 44, GOLD, 'center');
  text(c, 'TERRAIN', 170, 214, 26, CYAN, 'left', false);
  ['.', 's', 'p', 'r', 'i', 'L', 'e', 'c'].forEach(function (k, i) {
    var T = BP.TERRAIN[k], y = 262 + i * 70;
    poly(c, [[196, y - 22], [236, y - 2], [196, y + 18], [156 + 0, y - 2]], T.top, '#101826', 3);
    text(c, T.name, 262, y - 12, 24, '#fff', 'left', false);
    text(c, T.note, 262, y + 14, 17, '#c9d6ee', 'left', false);
  });
  text(c, 'BELLS', 830, 214, 26, CYAN, 'left', false);
  drawParagraph(c, 'Stand next to a bell (the Bellmonk: within 2 tiles) and Ring it as your action. Every raider within 2 tiles is shoved 1 tile straight away. Rock, ice walls and other units hurt; a chasm ends the raider. Diagonal foes slide along their column. A rung bell rests 2 rounds. The Matriarch cannot be pushed.', 830, 250, 600, 21, '#f4efe3', 28);
  text(c, 'THE WARDENS', 830, 460, 26, GOLD, 'left', false);
  ['shield', 'halberd', 'scout', 'monk', 'ram'].forEach(function (k, i) {
    var b = BP.UNITS[k], y = 486 + i * 66;
    V.portrait(c, k, 830, y, 52, 'w', false);
    text(c, b.name + ' (' + b.who + ')  ' + b.sp, 896, y + 14, 21, '#fff', 'left', false);
    text(c, b.spText, 896, y + 40, 17, '#ffe9a8', 'left', false);
  });
  text(c, 'Order: units act by SPD. Space waits (act later, braced). Z undoes. Wheel or +/- zooms. Damage is exact; only crits roll.', 800, 868, 20, '#9fb0d0', 'center', false);
  text(c, 'Press H, Esc or click to close', 800, 894, 20, GOLD, 'center', false);
}
function drawHints(c) {
  c.fillStyle = 'rgba(8,12,26,.88)'; c.fillRect(0, 944, 1600, 56);
  text(c, 'MOUSE  click blue tiles to move · click a foe (twice) to attack · click a bell to ring · right-click cancels', 800, 962, 21, '#c9d6ee', 'center', false);
  text(c, 'KEYS  WASD / arrows cursor · Enter confirm · Esc cancel · 1-3 actions · R bell · Space wait · E end turn · Z undo · M mute', 800, 986, 21, '#c9d6ee', 'center', false);
}

// ---------- banners ----------
function showBanner(s, sub, col, dur) {UI.banner = { s: s, sub: sub, col: col || GOLD, t0: V.clock, dur: dur || 1.5 }; }
function drawBanner(c) {
  var b = UI.banner;
  if (!b) return;
  var k = (V.clock - b.t0) / b.dur;
  if (k >= 1) { UI.banner = null; return; }
  var a = k < 0.15 ? k / 0.15 : k > 0.8 ? (1 - k) / 0.2 : 1, off = (1 - Math.min(1, k / 0.15)) * 60;
  c.save(); c.globalAlpha = a;
  var g = c.createLinearGradient(0, 108, 0, 180); g.addColorStop(0, 'rgba(8,12,28,0)'); g.addColorStop(0.15, 'rgba(8,12,28,.9)'); g.addColorStop(0.85, 'rgba(8,12,28,.9)'); g.addColorStop(1, 'rgba(8,12,28,0)');
  c.fillStyle = g; c.fillRect(430, 108, 740, 72);
  text(c, b.s, 800 - off, 134, 46, b.col, 'center'); if (b.sub) text(c, b.sub, 800 + off, 164, 22, '#e6ecf8', 'center', false);
  c.restore();
}
function drawToast(c) {
  if (!UI.toast) return;
  var k = V.clock - UI.toast.t0;
  if (k > 2.2) { UI.toast = null; return; }
  c.globalAlpha = Math.min(1, 2.2 - k); roundRect(c, 520, 690, 560, 46, 10); c.fillStyle = 'rgba(40,14,22,.92)'; c.fill(); c.strokeStyle = '#ff8a96'; c.lineWidth = 3; c.stroke();
  text(c, UI.toast.s, 800, 714, 24, '#ffd0d6', 'center', false); c.globalAlpha = 1;
}
function showToast(s) {UI.toast = { s: s, t0: V.clock }; BP.Audio.play('deny'); }

// ---------- battle input state ----------
function canPlayerAct(G) {
  var S = G.S, u = S && R.active(S);
  return G.screen === 'battle' && u && u.side === 'w' && !S.over && !V.busy() && !G.ai && !G.pendingEnd && !G.blockInput;
}
function refreshTurnState(G) {
  var S = G.S, u = R.active(S), B = UI.b;
  B.u = u; B.armed = null; B.mode = null;
  B.reach = u && u.side === 'w' && !S.tp.moved ? R.reach(S, u) : null;
  B.moves = {};
  if (B.reach) R.moves(S, u).forEach(function (n) { B.moves[n.x + ',' + n.y] = n; });
  if (u) B.cursor = { x: u.x, y: u.y };
  UI.forecast = null; UI.bellLine = null;
}
function posOf(B, u) { var a = B.armed; return a && a.from ? a.from : { x: u.x, y: u.y }; }
function bestFrom(G, u, test) {
  var best = null;
  R.moves(G.S, u).forEach(function (n) {
    if (!test(n)) return;
    var T = R.terr(G.S, n.x, n.y), sc = n.c * 2 - T.def - (R.elev(G.S, n.x, n.y) ? 2 : 0);
    if (!best || sc < best.sc) best = { x: n.x, y: n.y, sc: sc, path: n.path, c: n.c };
  });
  return best;
}
function armAction(G, kind, tx, ty, extra) {
  var S = G.S, u = R.active(S), B = UI.b, a = Object.assign({ kind: kind, tx: tx, ty: ty, from: null }, extra || {});
  if (kind === 'attack') {
    var f = R.unitAt(S, tx, ty);
    if (!f || f.side === u.side) return UI.say('Pick a Frostgnaw raider.');
    if (!R.inRange(S, u, u.x, u.y, tx, ty)) {
      if (S.tp.moved) return UI.say('Out of range from here.');
      var n = bestFrom(G, u, function (m) { return R.inRange(S, u, m.x, m.y, tx, ty); });
      if (!n) return UI.say('No reachable tile has that foe in range.');
      a.from = { x: n.x, y: n.y, path: n.path, c: n.c };
    }
  } else if (kind === 'ring') {
    if (R.ringable(S, u).indexOf(a.bell) < 0) {
      if (S.tp.moved) return UI.say(u.k === 'monk' ? 'Stand within 2 tiles of the bell.' : 'Stand next to the bell.');
      var m2 = bestFrom(G, u, function (m) { return R.ringable(S, u, m.x, m.y).indexOf(a.bell) >= 0; });
      if (!m2) return UI.say('Cannot reach that bell this turn (or it is cooling).');
      a.from = { x: m2.x, y: m2.y, path: m2.path, c: m2.c };
    }
  }
  B.armed = a; BP.Audio.play('click');
  UI.update(G);
}
function confirmArmed(G) {
  var S = G.S, u = R.active(S), a = UI.b.armed;
  if (!a) return;
  G.cmd(function () {
    if (a.from && !R.doMove(S, u, a.from.x, a.from.y)) return;
    if (a.kind === 'attack') R.doAttack(S, u, R.unitAt(S, a.tx, a.ty));
    else if (a.kind === 'ring') R.ring(S, u, a.bell);
    else R.special(S, u, a.tx, a.ty);
  });
}
function moveToTile(G, x, y) {
  var S = G.S, u = R.active(S);
  if (!UI.b.moves[x + ',' + y]) return false;
  if (x === u.x && y === u.y) { UI.say('Already standing there.'); return true; }
  G.cmd(function () { R.doMove(S, u, x, y); });
  return true;
}
function setActionMode(G, mode) {
  var S = G.S, u = R.active(S), B = UI.b;
  if (!UI.canInput(G)) return;
  if (B.mode === mode) { B.mode = null; B.armed = null; return; }
  B.armed = null; B.mode = mode;
  if (mode === 'special') {
    var tg = R.specialTargets(S, u);
    if (!tg.length) { B.mode = null; return UI.say(u.k === 'scout' && S.tp.moved ? 'Aimed Shot needs you to stand still.' : 'No target for ' + BP.UNITS[u.k].sp + '.'); }
    if (tg.length === 1 && (u.k === 'howler' || u.k === 'boss')) armAction(G, 'special', u.x, u.y);
    else if (u.k === 'halberd') armAction(G, 'special', tg[0].x, tg[0].y);
  }
  if (mode === 'ring') {
    var rb = R.ringable(S, u);
    if (rb.length) armAction(G, 'ring', S.bells[rb[0]].x, S.bells[rb[0]].y, { bell: rb[0] });
    else { var near = nearestBell(S, u); if (near >= 0) armAction(G, 'ring', S.bells[near].x, S.bells[near].y, { bell: near }); else { B.mode = null; UI.say('No bell is ready.'); } }
  }
  UI.update(G);
}
function nearestBell(S, u) {
  var best = -1, bd = 99;
  S.bells.forEach(function (b, i) { var d = Math.abs(b.x - u.x) + Math.abs(b.y - u.y); if (b.cd === 0 && d < bd) { bd = d; best = i; } });
  return best;
}
function clickTile(G, t) {
  var S = G.S, u = R.active(S), B = UI.b, o = R.unitAt(S, t.x, t.y), bell = R.bellAt(S, t.x, t.y), a = B.armed;
  B.cursor = { x: t.x, y: t.y };
  if (a && a.tx === t.x && a.ty === t.y) return confirmArmed(G);
  if (a) B.armed = null;
  if (bell) { var bi = S.bells.indexOf(bell); if (bell.cd) return UI.say('That bell is cooling for ' + bell.cd + ' more round(s).'); return armAction(G, 'ring', t.x, t.y, { bell: bi }); }
  if (B.mode === 'special' && (R.specialTargets(S, u).some(function (q) { return q.x === t.x && q.y === t.y; }))) return armAction(G, 'special', t.x, t.y);
  if (o && o.side === 'e') return armAction(G, 'attack', t.x, t.y);
  if (o && o !== u && o.side === 'w' && (u.k === 'monk' || u.k === 'shield')) { if (R.specialTargets(S, u).indexOf(o) >= 0) return armAction(G, 'special', t.x, t.y); }
  if (!o && B.moves[t.x + ',' + t.y]) return moveToTile(G, t.x, t.y);
  if (u.k === 'icewright') return;
  BP.Audio.play('click');
}
function cancelSelection(G) {var B = UI.b; if (B.armed) B.armed = null; else B.mode = null; UI.update(G); }

// ---------- forecast text for the hovered or armed thing ----------
function attackForecast(G, u, f, from, o, title) {
  var S = G.S, c = R.calc(S, u, f, Object.assign({ x: from.x, y: from.y }, o || {}));
  var lines = c.mods.map(function (m) { return { s: m.l + ' ' + m.v, c: m.v[0] === '+' || m.v[0] === 'x' ? '#ffcf8a' : '#9fd8ff' }; });
  lines.push({ s: 'Crit ' + c.crit + '%: ' + c.critDmg + ' dmg' + (c.killCrit && !c.kill ? ' (would rout)' : ''), c: '#ffe08a' });
  return { kind: 'hit', title: title || (BP.UNITS[u.k].name + ' → ' + BP.UNITS[f.k].name), head: (c.kill ? 'ROUT ' : '') + c.dmg + ' dmg', hp: f.hp, max: f.max, after: c.after, kill: c.kill, lines: lines };
}
function ringForecast(G, bi) {
  var rank = { fall: 0, bump: 1, move: 2 }, plan = R.planRing(G.S, bi).sort(function (a, b) { return rank[a.kind] - rank[b.kind]; }), falls = plan.filter(function (p) { return p.kind === 'fall'; }).length;
  var lines = plan.map(function (p) {
    var u = R.unit(G.S, p.id), nm = BP.UNITS[u.k].name;
    return p.kind === 'fall' ? { s: nm + ' plunges into the chasm!', c: '#ff8a96' } : p.kind === 'bump' ? { s: nm + ' slams in: -' + p.n, c: '#ffb36a' } : { s: nm + ' is pushed ' + p.path.length + (p.path.length > 1 ? ' tiles' : ' tile'), c: '#ffe08a' };
  });
  return { kind: 'ring', title: 'RING BELL ' + 'ABC'[bi], head: plan.length ? plan.length + ' raiders pushed' + (falls ? ', ' + falls + ' fall!' : '') : 'No raider in reach', falls: falls, lines: lines };
}

// ---------- events from main.js ----------
function onPointerMove(G, x, y) {
  UI.mouse = { x: x, y: y };
  if (G.screen !== 'battle') return;
  var t = V.pick(G.S, x, y);
  UI.hover = t;
  if (t) UI.b.cursor = t;
  if (UI.canInput(G)) UI.update(G);
}
function pressButton(G, id) {
  var S = G.S, u = S && R.active(S);
  if (id === 'attack') UI.setMode(G, 'attack');
  else if (id === 'special') UI.setMode(G, 'special');
  else if (id === 'ring') UI.setMode(G, 'ring');
  else if (id === 'wait') G.cmd(function () { R.wait(S, u); });
  else if (id === 'end') G.cmd(function () { S.tp.acted = true; });
  else if (id === 'undo') G.doUndo();
  else if (id === 'mute') BP.Audio.toggle();
  else if (id === 'help') toggleHelp(G);
  else return false;
  return true;
}

// ---------- screens ----------
function drawLogo(c, cx, cy, s) {
  var gl = c.createLinearGradient(0, cy - 60 * s, 0, cy + 60 * s);
  gl.addColorStop(0, '#fff3c4'); gl.addColorStop(0.45, '#ffc23a'); gl.addColorStop(1, '#a8641f');
  c.save(); c.translate(cx, cy); c.scale(s, s);
  c.lineJoin = 'round';
  c.font = 'bold 118px ' + FONT; c.textAlign = 'center'; c.textBaseline = 'middle';
  c.lineWidth = 22; c.strokeStyle = '#1a1322'; c.strokeText('BELLWETHER', 0, -42); c.strokeText('PASS', 0, 66);
  c.fillStyle = gl; c.fillText('BELLWETHER', 0, -42);
  c.font = 'bold 150px ' + FONT; c.lineWidth = 24; c.strokeText('PASS', 0, 66); c.fillText('PASS', 0, 66);
  c.restore();
}
function bigBell(c, x, y, s, swing) {
  c.save(); c.translate(x, y); c.scale(s, s);
  c.fillStyle = '#5d4630'; c.fillRect(-70, -150, 18, 170); c.fillRect(52, -150, 18, 170); c.fillRect(-84, -166, 168, 24);
  c.rotate(swing); c.shadowColor = 'rgba(255,200,80,.7)'; c.shadowBlur = 40;
  var g = c.createLinearGradient(-50, 0, 50, 0); g.addColorStop(0, '#f4c25a'); g.addColorStop(0.5, '#fff0b0'); g.addColorStop(1, '#b8742c');
  c.beginPath(); c.moveTo(-16, -140); c.quadraticCurveTo(-24, -60, -54, -10); c.lineTo(54, -10); c.quadraticCurveTo(24, -60, 16, -140); c.closePath();
  c.fillStyle = g; c.fill(); c.shadowBlur = 0; c.strokeStyle = '#1a1322'; c.lineWidth = 6; c.stroke();
  ell(c, 0, -8, 54, 12, '#8e5a24', '#1a1322', 5); ell(c, 0, 14, 12, 12, '#d8a24a', '#1a1322', 4);
  c.restore();
}
function drawTitleScreen(c, G) {
  V.drawBackground(c); V.drawSnow(c);
  var sw = Math.sin(V.clock * 1.6) * 0.12;
  bigBell(c, 250, 700, 1.5, sw); bigBell(c, 1350, 700, 1.5, -sw);
  V.sprite && [['shield', 470], ['halberd', 600], ['scout', 730], ['monk', 860], ['ram', 1010]].forEach(function (a) { c.save(); c.translate(a[1], 900); c.scale(2.1, 2.1); V.sprite(c, a[0], 1); c.restore(); });
  [['gnawer', 1170], ['brute', 1260]].forEach(function (a) { c.save(); c.translate(a[1], 920); c.scale(1.7, 1.7); V.sprite(c, a[0], 1); c.restore(); });
  drawLogo(c, 800, 250, 1);
  text(c, BP.STORY.tagline, 800, 410, 34, '#e6ecf8', 'center');
  UI.hits = [];
  drawButton(c, 'start', 600, 470, 400, 76, 'NEW CAMPAIGN', '↵', true, true);
  drawParagraph(c, BP.STORY.intro, 400, 580, 800, 24, '#c9d6ee', 30);
  text(c, 'A turn-based tactics game in 3 battles. Mouse and keyboard.', 800, 960, 22, '#9fb0d0', 'center', false);
}
function drawCampaignMap(c, G) {
  V.drawBackground(c); V.drawSnow(c); UI.hits = [];
  text(c, 'THE PASS', 800, 70, 56, GOLD, 'center');
  var pts = [[300, 760], [800, 520], [1260, 300]];
  c.strokeStyle = '#0b1224'; c.lineWidth = 16; c.lineCap = 'round'; c.beginPath(); c.moveTo(pts[0][0], pts[0][1]); c.quadraticCurveTo(520, 520, pts[1][0], pts[1][1]); c.quadraticCurveTo(1100, 560, pts[2][0], pts[2][1]); c.stroke();
  c.strokeStyle = BRONZE; c.lineWidth = 6; c.setLineDash([4, 16]); c.stroke(); c.setLineDash([]);
  BP.MAPS.forEach(function (m, i) {
    var p = pts[i], done = i < G.camp.idx, cur = i === G.camp.idx, pul = 1 + 0.06 * Math.sin(V.clock * 4);
    c.save(); c.translate(p[0], p[1]); c.scale(cur ? pul : 1, cur ? pul : 1);
    ell(c, 0, 12, 58, 20, 'rgba(0,0,0,.4)'); bigBell(c, 0, 0, 0.5, done ? 0.0 : 0);
    c.restore();
    ell(c, p[0], p[1] + 16, 64, 24, null, done ? '#6dff9a' : cur ? '#fff' : '#5b6580', 5);
    text(c, (i + 1) + '. ' + m.name, p[0], p[1] + 70, 30, done ? '#9fffc0' : cur ? '#fff' : '#8a96b4', 'center');
    if (done) text(c, 'CLEARED', p[0], p[1] + 100, 22, '#6dff9a', 'center', false);
    if (cur) UI.hits.push({ x: p[0] - 90, y: p[1] - 140, w: 180, h: 260, id: 'go' });
  });
  ['shield', 'halberd', 'scout', 'monk', 'ram'].forEach(function (k, i) { V.portrait(c, k, 40 + i * 100, 880, 88, 'w', false); c.strokeStyle = GOLD; c.lineWidth = 3; c.strokeRect(40 + i * 100, 880, 88, 88); });
  text(c, 'The Wardens', 40, 862, 24, GOLD, 'left');
  drawButton(c, 'go', 640, 900, 320, 70, 'MARCH', '↵', true, true);
}
function drawBriefing(c, G) {
  var m = BP.MAPS[G.camp.idx];
  V.drawBackground(c); V.drawSnow(c); UI.hits = [];
  drawPanel(c, 200, 110, 1200, 780, null, GOLD);
  text(c, 'BATTLE ' + (G.camp.idx + 1) + ' OF 3', 800, 160, 26, '#9fb0d0', 'center', false);
  text(c, m.name.toUpperCase(), 800, 224, 72, GOLD, 'center');
  drawParagraph(c, m.intro, 260, 300, 1080, 30, '#f4efe3', 38);
  text(c, 'OBJECTIVE', 260, 460, 24, GOLD, 'left', false); text(c, m.objective, 260, 500, 32, '#fff', 'left', false);
  text(c, 'DEFEAT', 800, 460, 24, '#ff8a96', 'left', false); text(c, 'All five Wardens fall.', 800, 500, 32, '#fff', 'left', false);
  text(c, 'THE FROSTGNAW', 260, 548, 24, CYAN, 'left', false);
  var kinds = {}; m.enemies.forEach(function (e) { kinds[e[0]] = (kinds[e[0]] || 0) + 1; });
  Object.keys(kinds).forEach(function (k, i) { V.portrait(c, k, 260 + i * 112, 572, 92, 'e', false); c.strokeStyle = CYAN; c.lineWidth = 3; c.strokeRect(260 + i * 112, 572, 92, 92); text(c, BP.UNITS[k].name + ' x' + kinds[k], 306 + i * 112, 684, 15, '#d8e2f5', 'center', false); });
  drawParagraph(c, G.camp.idx === 0 ? 'Tip: stand next to a bell and Ring it. Raiders within 2 tiles are pushed 1 tile away. A push into the chasm is defeat.' : G.camp.idx === 1 ? 'Tip: a bell south of a foe pushes it north. Ice carries a pushed unit on until something stops it.' : 'Tip: the Matriarch cannot be pushed, but her pack can. In phase 2 she freezes the ground: ice slides everything.', 260, 724, 1080, 24, '#ffe08a', 30);
  drawButton(c, 'deploy', 560, 806, 480, 62, 'DEPLOY', '↵', true, true);
}
function drawResultScreen(c, G) {
  var S = G.S, win = S.over === 'win', st = S.stats, mv = R.mvp(S), last = win && G.camp.idx >= 2;
  c.fillStyle = 'rgba(6,10,24,.78)'; c.fillRect(0, 0, 1600, 1000); UI.hits = [];
  drawPanel(c, 260, 70, 1080, 800, null, win ? GOLD : '#ff8a96');
  if (last) { poly(c, [[360, 100], [1240, 100], [1210, 150], [1240, 200], [360, 200], [390, 150]], '#a8641f', '#fff1cf', 4); text(c, 'CAMPAIGN COMPLETE', 800, 152, 62, '#fff6d6', 'center'); }
  text(c, win ? 'VICTORY' : 'DEFEAT', 800, last ? 280 : 190, last ? 96 : 110, win ? GOLD : '#ff8a96', 'center');
  text(c, win ? BP.STORY.win : BP.STORY.lose, 800, last ? 352 : 280, 28, '#e6ecf8', 'center', false);
  var rows = [['Turns taken', st.turns], ['Damage dealt', st.dmg], ['Raiders routed', st.routed], ['Wardens lost', st.lost]], y0 = last ? 390 : 330;
  rows.forEach(function (r, i) { var x = 330 + i * 235; text(c, r[0], x, y0, 23, '#9fb0d0', 'left', false); text(c, String(r[1]), x, y0 + 52, 66, '#fff', 'left'); });
  if (mv) {
    var by = S.stats.by[mv.id], my = y0 + 110;
    text(c, 'MVP', 330, my + 8, 24, GOLD, 'left', false);
    V.portrait(c, mv.k, 330, my + 30, 110, 'w', false); c.strokeStyle = GOLD; c.lineWidth = 4; c.strokeRect(330, my + 30, 110, 110);
    text(c, BP.UNITS[mv.k].who + ', ' + BP.UNITS[mv.k].name, 462, my + 62, 34, '#fff', 'left'); text(c, by.dmg + ' damage · ' + by.kills + ' routed · ' + by.heal + ' healed', 462, my + 106, 24, '#ffe08a', 'left', false);
  }
  if (last) BP.MAPS.forEach(function (m, i) { var bx = 420 + i * 380; bigBell(c, bx, 760, 0.3, Math.sin(V.clock * 3 + i) * 0.1); text(c, m.name, bx + 40, 726, 22, '#ffe08a', 'left', false); text(c, 'cleared', bx + 40, 752, 20, '#9fffc0', 'left', false); });
  drawButton(c, 'next', 560, last ? 790 : 740, 480, 66, win ? (last ? 'CONTINUE' : 'NEXT BATTLE') : 'RETRY BATTLE', '↵', true, true);
}
function drawCampaignComplete(c, G) {
  V.drawBackground(c); V.drawSnow(c); UI.hits = [];
  bigBell(c, 800, 560, 1.7, Math.sin(V.clock * 3) * 0.2 * Math.max(0, 1 - V.clock * 0.1));
  drawLogo(c, 800, 190, 0.8);
  text(c, 'CAMPAIGN COMPLETE', 800, 380, 64, GOLD, 'center');
  drawParagraph(c, BP.STORY.done, 400, 440, 800, 30, '#e6ecf8', 38);
  var t = G.camp.total;
  text(c, 'Turns ' + t.turns + '   ·   Damage ' + t.dmg + '   ·   Raiders routed ' + t.routed + '   ·   Wardens lost ' + t.lost, 800, 840, 28, '#ffe08a', 'center');
  drawButton(c, 'title', 600, 880, 400, 70, 'TITLE SCREEN', '↵', true, true);
}
function bannerForEvent(G, e) {
  var S = G.S;
  if (e.t === 'turn') {
    var u = R.unit(S, e.id);
    if (G.lastSide !== u.side) { G.lastSide = u.side; UI.showBanner(u.side === 'w' ? 'YOUR TURN' : 'FROSTGNAW TURN', u.side === 'w' ? 'Wardens act in initiative order' : 'The raiders advance', u.side === 'w' ? GOLD : CYAN, 1.3); }
  } else if (e.t === 'round' && e.n > 1) UI.showBanner('ROUND ' + e.n, 'Bells cool, walls and ice fade', '#fff', 1.1);
  else if (e.t === 'phase') UI.showBanner('THE MATRIARCH ROARS', 'Phase 2: she freezes the ground', '#d6a8ff', 1.8);
}

// Public API of this file, shared through the global BP namespace.
Object.assign(UI, {
  showBanner: showBanner,
  say: showToast,
  canInput: canPlayerAct,
  refresh: refreshTurnState,
  setMode: setActionMode,
  cancel: cancelSelection,
  update: updatePreview,
  onMove: onPointerMove,
  onKey: onKeyPress,
  onClick: onPointerClick,
  press: pressButton,
  drawTitle: drawTitleScreen,
  drawMap: drawCampaignMap,
  drawBrief: drawBriefing,
  drawResult: drawResultScreen,
  drawDone: drawCampaignComplete,
  drawBattle: drawBattleScreen,
  draw: drawScreen,
  bannerFor: bannerForEvent,
  toast: null,
});

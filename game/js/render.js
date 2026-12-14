// render.js - everything drawn on the board: tilted 3/4 projection, terrain blocks with visible heights,
// overlays, hand-drawn unit silhouettes, bells, effects, and the event player that animates rules.js events.
'use strict';

function drawBoard(c, S) {
  c.save();
  c.translate(800, 440); c.scale(V.cam.z, V.cam.z); c.translate(-V.cam.fx, -V.cam.fy);   // camera zoom (1 = whole board)
  if (V.shake > 0.3) c.translate((Math.random() - 0.5) * V.shake, (Math.random() - 0.5) * V.shake);
  fillEllipse(c, 800, 735, 600, 90, 'rgba(0,0,10,.38)');   // the board floats: soft shadow below it
  var s, x, y, ents = S.units.filter(function (u) { return V.dispOf(S, u).a > 0.01; });
  for (s = 0; s <= BP.W + BP.H - 2; s++) {
    for (x = 0; x < BP.W; x++) {
      y = s - x;
      if (y < 0 || y >= BP.H) continue;
      drawTile(c, S, x, y); drawOverlay(c, S, x, y);
    }
    for (x = 0; x < BP.W; x++) { y = s - x; if (y >= 0 && y < BP.H) drawDecor(c, S, x, y); }
    ents.filter(function (u) { var d = V.disp[u.id]; return Math.round(d.x + d.y) === s; }).sort(function (a, b) { return V.disp[a.id].x + V.disp[a.id].y - V.disp[b.id].x - V.disp[b.id].y; }).forEach(function (u) { drawUnit(c, S, u); });
  }
  drawPath(c, S); drawUnitLabels(c, S); drawPushArrows(c, S); drawFx(c, S);
  c.restore();
}

function updateAnimation(S, dt) {
  V.clock += dt;
  V.shake *= Math.pow(0.002, dt);
  V.ringSwing = Math.max(0, (V.ringSwing || 0) - dt * 1.2);
  S.units.forEach(function (u) { var d = V.disp[u.id]; if (d && d.fl > 0) d.fl = Math.max(0, d.fl - dt); });
  var guard = 0;
  while (guard++ < 40) {
    if (!V.cur) {
      if (!V.q.length) break;
      var e = V.q.shift(), fn = DUR[e.t];
      V.cur = { e: e, t: 0, dur: fn ? fn(e) : 0 };
      startEvent(S, e, V.cur);
      if (V.hook) V.hook(e);
    }
    var c = V.cur;
    if (c.dur > 0) { c.t += dt; dt = 0; tickEvent(S, c.e, c, Math.min(1, c.t / c.dur)); if (c.t < c.dur) break; dt = c.t - c.dur; }
    finishEvent(S, c.e);
    V.cur = null;
  }
  if (!V.busy()) S.units.forEach(function (u) { var d = V.disp[u.id]; if (!d || Math.abs(d.x - u.x) + Math.abs(d.y - u.y) > 0.01 || (u.dead && d.a > 0)) { V.disp[u.id] = null; delete V.disp[u.id]; V.dispOf(S, u).a = u.dead ? 0 : 1; } else if (Math.abs(d.hp - u.hp) > 0.01) d.hp = u.hp; });
}

function queueEvents(events) {for (var i = 0; i < events.length; i++) V.q.push(events[i]); }

// Mouse to tile: sprites first (front to back), then tile tops.
function pickTile(S, mx, my) {
  var best = null;
  mx = (mx - 800) / V.cam.z + V.cam.fx; my = (my - 440) / V.cam.z + V.cam.fy;   // undo the camera zoom
  S.units.forEach(function (u) {
    if (u.dead) return;
    var p = V.unitPos(S, u), sc = (BP.UNITS[u.k].boss ? 1.5 : 1) * US;
    if (Math.abs(mx - p.x) < 20 * sc && my > p.y - 46 * sc && my < p.y + 10 && (!best || u.x + u.y > best.x + best.y)) best = u;
  });
  // Bells stand tall: clicking the bronze bell itself must pick its tile, not the one behind it.
  S.bells.forEach(function (b) {
    var p = V.at(S, b.x, b.y);
    if (Math.abs(mx - p.x) < 24 && my > p.y - 76 && my < p.y + 10 && (!best || b.x + b.y > best.x + best.y)) best = b;
  });
  if (best) return { x: best.x, y: best.y };
  for (var s = BP.W + BP.H - 2; s >= 0; s--) for (var x = BP.W - 1; x >= 0; x--) {
    var y = s - x;
    if (y < 0 || y >= BP.H) continue;
    var p2 = V.at(S, x, y);
    if (Math.abs(mx - p2.x) / HW + Math.abs(my - p2.y) / HH <= 1) return { x: x, y: y };
  }
  return null;
}

function drawTile(c, S, x, y) {
  var code = R.code(S, x, y), T = BP.TERRAIN[code], h = ZH[code] || 0, p = V.tile(x, y, h), k = x + ',' + y, frost = S.frost[k] > 0;
  var par = (x + y) & 1 ? 0.045 : 0, sh = SIDE + h * ZP;
  if (code === 'c') {
    var dp = V.tile(x, y, -1.5), wd = ZP * 1.5, gl = c.createLinearGradient(0, p.y - HH, 0, p.y - HH + wd + HH);
    gl.addColorStop(0, '#6d86b4'); gl.addColorStop(0.5, '#27365a'); gl.addColorStop(1, '#06080f');
    fillPoly(c, [[p.x - HW, p.y], [p.x, p.y - HH], [p.x, p.y - HH + wd], [p.x - HW, p.y + wd]], gl);
    fillPoly(c, [[p.x + HW, p.y], [p.x, p.y - HH], [p.x, p.y - HH + wd], [p.x + HW, p.y + wd]], '#101a32');
    fillPoly(c, [[dp.x, dp.y - HH], [dp.x + HW, dp.y], [dp.x, dp.y + HH], [dp.x - HW, dp.y]], '#04060c');
    fillEllipse(c, dp.x, dp.y, 30, 12, 'rgba(70,110,190,.22)');
    c.strokeStyle = 'rgba(190,215,255,.7)'; c.lineWidth = 3; c.beginPath(); c.moveTo(p.x - HW, p.y); c.lineTo(p.x, p.y - HH); c.lineTo(p.x + HW, p.y); c.stroke();
    return;
  }
  drawBlock(c, p, T.top, T.side, sh, par);
  var q;
  if (code === '.') {   // wildflowers and darker turf patches
    fillEllipse(c, p.x + (hash2d(x, y, 20) - 0.5) * 50, p.y + (hash2d(x, y, 21) - 0.5) * 18, 16, 6, 'rgba(25,80,30,.18)');
    for (q = 0; q < 3; q++) if (hash2d(x, y, 30 + q) > 0.55) { var fx = p.x + (hash2d(x, y, 40 + q) - 0.5) * 62, fy = p.y + (hash2d(x, y, 50 + q) - 0.5) * 24; fillEllipse(c, fx, fy, 3, 2, ['#fff7d6', '#ffd24a', '#ff9ab8'][q]); fillEllipse(c, fx, fy, 1, 0.8, '#d98a1a'); }
  }
  if (code === 's') {   // soft drift shadows
    fillEllipse(c, p.x + 12, p.y + 7, 24, 7, 'rgba(120,150,190,.28)'); fillEllipse(c, p.x - 14, p.y - 5, 16, 4, 'rgba(255,255,255,.55)');
  }
  if (code === 'L') {   // cut-stone grid on the ledge top
    c.strokeStyle = 'rgba(80,50,15,.35)'; c.lineWidth = 1.5; c.beginPath();
    c.moveTo(p.x - HW / 2, p.y - HH / 2); c.lineTo(p.x + HW / 2, p.y + HH / 2); c.moveTo(p.x + HW / 2, p.y - HH / 2); c.lineTo(p.x - HW / 2, p.y + HH / 2);
    c.moveTo(p.x - HW * 0.2, p.y - HH * 0.8); c.lineTo(p.x + HW * 0.8, p.y + HH * 0.2); c.moveTo(p.x - HW * 0.8, p.y - HH * 0.2); c.lineTo(p.x + HW * 0.2, p.y + HH * 0.8); c.stroke();
  }
  if (code === 'i' || S.frost[k] > 0) {   // glossy glare across the ice
    fillPoly(c, [[p.x - 6, p.y - HH + 4], [p.x + 20, p.y - 4], [p.x + 4, p.y - 2], [p.x - 18, p.y - HH + 10]], 'rgba(255,255,255,.35)');
  }
  var i, r1, r2;
  if (code === '.') for (i = 0; i < 4; i++) { r1 = hash2d(x, y, i); r2 = hash2d(x, y, i + 9); var tx = p.x + (r1 - 0.5) * 60, ty = p.y + (r2 - 0.5) * 24; c.strokeStyle = '#4f7d3a'; c.lineWidth = 2; c.beginPath(); c.moveTo(tx, ty); c.lineTo(tx - 2, ty - 6); c.moveTo(tx + 3, ty); c.lineTo(tx + 4, ty - 5); c.stroke(); }
  if (code === 's') for (i = 0; i < 3; i++) { r1 = hash2d(x, y, i); r2 = hash2d(x, y, i + 5); fillEllipse(c, p.x + (r1 - 0.5) * 56, p.y + (r2 - 0.5) * 22, 4, 2, '#cfe3f0'); }
  if (code === 'i' || frost) {
    if (frost) fillPoly(c, [[p.x, p.y - HH], [p.x + HW, p.y], [p.x, p.y + HH], [p.x - HW, p.y]], 'rgba(150,235,255,.7)', 'rgba(210,190,255,.9)', 2);
    c.strokeStyle = 'rgba(255,255,255,.75)'; c.lineWidth = 3;
    c.beginPath(); c.moveTo(p.x - 24, p.y + 4); c.lineTo(p.x - 6, p.y - 8); c.moveTo(p.x + 4, p.y + 10); c.lineTo(p.x + 26, p.y - 2); c.stroke();
  }
  if (code === 'L') { c.strokeStyle = 'rgba(70,45,15,.5)'; c.lineWidth = 2; c.beginPath(); c.moveTo(p.x - HW + 6, p.y + 12); c.lineTo(p.x - 4, p.y + HH + 10); c.moveTo(p.x + 4, p.y + HH + 14); c.lineTo(p.x + HW - 6, p.y + 14); c.stroke(); fillPoly(c, [[p.x, p.y - HH + 6], [p.x + HW - 12, p.y], [p.x, p.y + HH - 6], [p.x - HW + 12, p.y]], null, 'rgba(255,230,160,.55)', 2); }
  if (code === 'e') { c.strokeStyle = 'rgba(45,30,10,.7)'; c.lineWidth = 2.5; c.beginPath(); c.moveTo(p.x - 30, p.y + 2); c.lineTo(p.x - 14, p.y + 7); c.lineTo(p.x - 6, p.y - 2); c.lineTo(p.x + 14, p.y + 6); c.lineTo(p.x + 30, p.y); c.stroke(); c.setLineDash([6, 5]); c.strokeStyle = 'rgba(255,200,90,.8)'; c.lineWidth = 2; fillPoly(c, [[p.x, p.y - HH + 4], [p.x + HW - 8, p.y], [p.x, p.y + HH - 4], [p.x - HW + 8, p.y]], null, 'rgba(255,200,90,.8)', 2); c.setLineDash([]); }
  if (code === 'r') { c.strokeStyle = 'rgba(30,30,45,.6)'; c.lineWidth = 2; c.beginPath(); c.moveTo(p.x - 10, p.y + 6); c.lineTo(p.x - 2, p.y + 22); c.lineTo(p.x - 12, p.y + 34); c.moveTo(p.x + 18, p.y + 12); c.lineTo(p.x + 26, p.y + 26); c.stroke(); fillPoly(c, [[p.x, p.y - 12], [p.x + 26, p.y], [p.x, p.y + 12], [p.x - 26, p.y]], 'rgba(255,255,255,.18)'); }
}

var R = BP.Rules, V = (BP.View = {});
var TW = 112, TH = 56, SIDE = 40, ZP = 24, OX = 716, OY = 176;
var HW = TW / 2, HH = TH / 2;
var FONT = "'Trebuchet MS','Segoe UI',Verdana,Arial,sans-serif";
var ZH = { r: 1.5, L: 1 };
var OUT = '#1a1322';
var US = 1.3;  // sprite scale on the board
var SH = { shield: 82, halberd: 108, scout: 70, monk: 78, ram: 72, gnawer: 48, slinger: 78, howler: 80, brute: 68, icewright: 90, wolf: 44, boss: 120 };

V.clock = 0;           // seconds; shots.js freezes it so screenshots are reproducible
V.disp = {};           // per-unit display state (position, hp, alpha) the animations tween
V.fx = [];             // floating text, shockwaves, projectiles
V.q = [];              // events waiting to be animated
V.hook = null;         // called as each event starts (log, banners, sound)
V.ov = {};             // overlays set by ui.js each frame
V.cam = { z: 1, fx: 800, fy: 440 };   // camera: zoom factor and the board point kept at the screen centre

// ---------- small drawing helpers ----------
function fillPoly(c, pts, fill, stroke, lw) {
  c.beginPath();
  c.moveTo(pts[0][0], pts[0][1]);
  for (var i = 1; i < pts.length; i++) c.lineTo(pts[i][0], pts[i][1]);
  c.closePath();
  if (fill) { c.fillStyle = fill; c.fill(); }
  if (stroke) { c.strokeStyle = stroke; c.lineWidth = lw || 2; c.lineJoin = 'round'; c.stroke(); }
}
function fillEllipse(c, x, y, rx, ry, fill, stroke, lw) {
  c.beginPath(); c.ellipse(x, y, rx, ry, 0, 0, 6.2832);
  if (fill) { c.fillStyle = fill; c.fill(); }
  if (stroke) { c.strokeStyle = stroke; c.lineWidth = lw || 2; c.stroke(); }
}
function shadeColor(hex, f) {
  var n = parseInt(hex.slice(1), 16), r = n >> 16, g = (n >> 8) & 255, b = n & 255, t = f < 0 ? 0 : 255, p = Math.abs(f);
  return 'rgb(' + Math.round((t - r) * p + r) + ',' + Math.round((t - g) * p + g) + ',' + Math.round((t - b) * p + b) + ')';
}
function hash2d(x, y, n) { var h = (x * 73856093) ^ (y * 19349663) ^ (n * 83492791); h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; }
function drawText(c, s, x, y, size, color, align, stroke) {
  c.font = 'bold ' + size + 'px ' + FONT;
  c.textAlign = align || 'center'; c.textBaseline = 'middle';
  if (stroke !== false) { c.lineWidth = Math.max(3, size / 5); c.strokeStyle = stroke || 'rgba(10,8,20,.92)'; c.lineJoin = 'round'; c.strokeText(s, x, y); }
  c.fillStyle = color || '#fff'; c.fillText(s, x, y);
}

// ---------- projection ----------
function tileToScreen(x, y, z) { return { x: OX + (x - y) * HW, y: OY + (x + y) * HH - (z || 0) * ZP }; }
// Height level of the tile under (x, y); points off the board (a push arrow aimed at the edge) read as flat.
function tileHeight(S, x, y) {
  var tx = Math.round(x), ty = Math.round(y);
  return R.inb(tx, ty) ? ZH[R.code(S, tx, ty)] || 0 : 0;
}
function groundPoint(S, x, y) { return V.tile(x, y, V.height(S, x, y)); }
function unitScreenPos(S, u) {var d = V.dispOf(S, u); return V.tile(d.x, d.y, d.z); }
function displayOf(S, u) {
  var d = V.disp[u.id];
  if (!d) d = V.disp[u.id] = { x: u.x, y: u.y, z: V.height(S, u.x, u.y), hp: u.hp, a: 0, s: 1, fl: 0, ox: 0, oy: 0 };
  return d;
}
function syncDisplay(S) {
  S.units.forEach(function (u) { V.disp[u.id] = { x: u.x, y: u.y, z: V.height(S, u.x, u.y), hp: u.hp, a: u.dead ? 0 : 1, s: 1, fl: 0, ox: 0, oy: 0 }; });
}

// ---------- terrain ----------
function drawBlock(c, p, top, side, sh, par) {
  var lg = c.createLinearGradient(0, p.y, 0, p.y + sh + HH), rg = c.createLinearGradient(0, p.y, 0, p.y + sh + HH);
  lg.addColorStop(0, shadeColor(side, 0.14)); lg.addColorStop(1, shadeColor(side, -0.42));
  rg.addColorStop(0, shadeColor(side, -0.1)); rg.addColorStop(1, shadeColor(side, -0.58));
  fillPoly(c, [[p.x - HW, p.y], [p.x, p.y + HH], [p.x, p.y + HH + sh], [p.x - HW, p.y + sh]], lg);
  fillPoly(c, [[p.x + HW, p.y], [p.x, p.y + HH], [p.x, p.y + HH + sh], [p.x + HW, p.y + sh]], rg);
  c.strokeStyle = 'rgba(0,0,0,.16)'; c.lineWidth = 2;   // rock strata along both faces
  for (var k = 1; k < 3; k++) {
    var o = sh * k / 3;
    c.beginPath(); c.moveTo(p.x - HW, p.y + o); c.lineTo(p.x, p.y + HH + o); c.lineTo(p.x + HW, p.y + o); c.stroke();
  }
  var tg = c.createLinearGradient(p.x - HW, p.y - HH, p.x + HW, p.y + HH);
  tg.addColorStop(0, shadeColor(top, 0.16 + par)); tg.addColorStop(1, shadeColor(top, -0.1 + par));
  fillPoly(c, [[p.x, p.y - HH], [p.x + HW, p.y], [p.x, p.y + HH], [p.x - HW, p.y]], tg, 'rgba(18,26,44,.5)', 1.5);
  c.strokeStyle = 'rgba(255,255,255,.3)'; c.lineWidth = 2;   // lit upper edges
  c.beginPath(); c.moveTo(p.x - HW + 3, p.y); c.lineTo(p.x, p.y - HH + 1.5); c.lineTo(p.x + HW - 3, p.y); c.stroke();
}
function drawPine(c, x, y, k) {
  c.fillStyle = '#4b3524'; c.fillRect(x - 3, y - 8, 6, 9);
  fillPoly(c, [[x - 16, y - 8], [x + 16, y - 8], [x, y - 34]], '#2c7a52', OUT, 2);
  fillPoly(c, [[x - 13, y - 22], [x + 13, y - 22], [x, y - 46]], '#36905f', OUT, 2);
  fillPoly(c, [[x - 9, y - 36], [x + 9, y - 36], [x, y - 54 - k * 3]], '#44a870', OUT, 2);
  fillPoly(c, [[x - 5, y - 45], [x + 5, y - 45], [x, y - 54 - k * 3]], '#eef6fa');
}
function drawDecor(c, S, x, y) {
  var code = R.code(S, x, y), p = V.at(S, x, y);
  if (code === 'p') { drawPine(c, p.x - 22, p.y + 6, hash2d(x, y, 3)); if (!R.unitAt(S, x, y)) drawPine(c, p.x + 20, p.y + 2, hash2d(x, y, 4)); else drawPine(c, p.x + 30, p.y - 2, 0); }
  var w = R.wallAt(S, x, y);
  if (w) {
    var q = V.tile(x, y, 0), wh = 40;
    fillPoly(c, [[q.x - HW + 8, q.y], [q.x, q.y + HH - 6], [q.x, q.y + HH - 6 - wh], [q.x - HW + 8, q.y - wh]], 'rgba(120,225,245,.9)', OUT, 2);
    fillPoly(c, [[q.x + HW - 8, q.y], [q.x, q.y + HH - 6], [q.x, q.y + HH - 6 - wh], [q.x + HW - 8, q.y - wh]], 'rgba(70,160,205,.92)', OUT, 2);
    fillPoly(c, [[q.x, q.y - HH + 6 - wh], [q.x + HW - 8, q.y - wh], [q.x, q.y + HH - 6 - wh], [q.x - HW + 8, q.y - wh]], 'rgba(205,250,255,.95)', OUT, 2);
    drawText(c, String(w.t), q.x, q.y - wh - 2, 22, '#0b3a52', 'center', 'rgba(220,250,255,.9)');
  }
  var b = R.bellAt(S, x, y);
  if (b) drawBell(c, p, b);
}
function drawBell(c, p, b) {
  var ready = b.cd === 0, pul = 0.5 + 0.5 * Math.sin(V.clock * 4), sw = V.ringSwing || 0;
  if (V.ov.ringTag && V.ov.ringTag[b.x + ',' + b.y]) {
    var ty = p.y - 104 + Math.sin(V.clock * 6) * 4;
    fillPoly(c, [[p.x - 38, ty - 15], [p.x + 38, ty - 15], [p.x + 38, ty + 15], [p.x + 8, ty + 15], [p.x, ty + 25], [p.x - 8, ty + 15], [p.x - 38, ty + 15]], '#c98a35', OUT, 3);
    drawText(c, 'RING', p.x, ty, 22, '#fff8e0');
  }
  fillEllipse(c, p.x, p.y + 4, 24, 11, 'rgba(0,0,0,.35)');
  fillEllipse(c, p.x, p.y, 20, 9, '#8d8f99', OUT, 2);
  c.fillStyle = '#5d4630'; c.fillRect(p.x - 22, p.y - 62, 6, 62); c.fillRect(p.x + 16, p.y - 62, 6, 62); c.fillRect(p.x - 26, p.y - 68, 52, 9);
  c.strokeStyle = OUT; c.lineWidth = 2; c.strokeRect(p.x - 26, p.y - 68, 52, 9);
  c.save(); c.translate(p.x, p.y - 58); c.rotate(Math.sin(V.clock * 14) * sw * 0.35);
  if (ready) { c.shadowColor = 'rgba(255,200,80,' + (0.6 + 0.4 * pul) + ')'; c.shadowBlur = 18; }
  var g = c.createLinearGradient(-16, 0, 16, 0);
  g.addColorStop(0, ready ? '#f4c25a' : '#7d8794'); g.addColorStop(0.5, ready ? '#fff0b0' : '#aab4c2'); g.addColorStop(1, ready ? '#b8742c' : '#5e6a78');
  c.beginPath(); c.moveTo(-6, 0); c.quadraticCurveTo(-8, 22, -17, 40); c.lineTo(17, 40); c.quadraticCurveTo(8, 22, 6, 0); c.closePath();
  c.fillStyle = g; c.fill(); c.shadowBlur = 0; c.strokeStyle = OUT; c.lineWidth = 2.5; c.stroke();
  fillEllipse(c, 0, 41, 17, 5, ready ? '#8e5a24' : '#4a5563', OUT, 2); fillEllipse(c, 0, 47, 4, 4, '#d8a24a', OUT, 1.5);
  c.restore();
  if (!ready) { fillEllipse(c, p.x + 24, p.y - 70, 15, 15, '#2a3342', '#9fb4c8', 3); drawText(c, String(b.cd), p.x + 24, p.y - 70, 22, '#fff'); }
  else {
    fillEllipse(c, p.x, p.y + 2, 30 + pul * 4, 14 + pul * 2, null, 'rgba(255,205,90,' + (0.35 + 0.35 * pul) + ')', 3);
    for (var m = 0; m < 4; m++) {   // golden motes drifting up from a bell that is ready to ring
      var ph = (V.clock * 0.7 + m / 4) % 1;
      fillEllipse(c, p.x + Math.sin(ph * 9 + m * 2) * 16, p.y - 20 - ph * 64, 2.4, 2.4, 'rgba(255,225,130,' + (1 - ph) + ')');
    }
  }
}

// ---------- overlays (set by ui.js) ----------
function tintTile(c, p, col, a, line, inset) {
  var i = inset || 3, pts = [[p.x, p.y - HH + i], [p.x + HW - i * 1.6, p.y], [p.x, p.y + HH - i], [p.x - HW + i * 1.6, p.y]];
  c.globalAlpha = a; fillPoly(c, pts, col); c.globalAlpha = 1;
  if (line) fillPoly(c, pts, null, line, 3);
}
function drawOverlay(c, S, x, y) {
  var o = V.ov, k = x + ',' + y, p = V.at(S, x, y);
  if (o.threat && o.threat[k]) tintTile(c, p, '#ff9a2a', 0.2, 'rgba(255,170,60,.85)', 5);
  if (o.bellZone && o.bellZone[k])tintTile(c, p, '#ffb733', 0.28, 'rgba(255,200,90,.85)', 6);
  if (o.move && o.move[k]) tintTile(c, p, '#3d8bff', 0.3, '#8cc2ff');
  if (o.atk && o.atk[k]) tintTile(c, p, '#ff4048', 0.2, '#ff8d8d');
  if (o.spec && o.spec[k]) tintTile(c, p, '#5df0a0', 0.4, '#b6ffd9');
  if (o.tgt && o.tgt.x === x && o.tgt.y === y) { var a = 0.55 + 0.25 * Math.sin(V.clock * 8); tintTile(c, p, '#ff2030', a, '#fff', 2); }
  if (o.cur && o.cur.x === x && o.cur.y === y) fillPoly(c, [[p.x, p.y - HH + 2], [p.x + HW - 3, p.y], [p.x, p.y + HH - 2], [p.x - HW + 3, p.y]], 'rgba(255,255,255,.14)', '#fff', 4);
}
function drawPath(c, S) {
  var pa = V.ov.path;
  if (!pa || !pa.length) return;
  c.save(); c.lineCap = 'round'; c.lineJoin = 'round';
  var pts = pa.map(function (t) { var p = V.at(S, t.x, t.y); return [p.x, p.y]; });
  c.beginPath(); pts.forEach(function (q, i) { i ? c.lineTo(q[0], q[1]) : c.moveTo(q[0], q[1]); });
  c.strokeStyle = 'rgba(8,20,50,.8)'; c.lineWidth = 12; c.stroke();
  c.strokeStyle = '#ffffff'; c.lineWidth = 6; c.setLineDash([2, 12]); c.stroke(); c.setLineDash([]);
  var e = pts[pts.length - 1];
  fillEllipse(c, e[0], e[1], 15, 8, '#3d8bff', '#fff', 3);
  if (V.ov.cost != null) drawText(c, String(V.ov.cost), e[0], e[1] - 26, 24, '#cfe6ff');
  c.restore();
}

// ---------- unit sprites: foot centre at (0,0), about 70px tall ----------
var SP = {};
// Sprite fills get a light-to-dark diagonal gradient so every silhouette has volume.
function shadedFill(c, fill, x0, y0, x1, y1) {
  if (typeof fill !== 'string' || fill.length !== 7 || fill[0] !== '#') return fill;
  var g = c.createLinearGradient(x0, y0, x1, y1);
  g.addColorStop(0, shadeColor(fill, 0.3)); g.addColorStop(0.55, fill); g.addColorStop(1, shadeColor(fill, -0.3));
  return g;
}
function outlinedPoly(c, pts, fill) {
  var x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9;
  pts.forEach(function (q) { x0 = Math.min(x0, q[0]); x1 = Math.max(x1, q[0]); y0 = Math.min(y0, q[1]); y1 = Math.max(y1, q[1]); });
  fillPoly(c, pts, shadedFill(c, fill, x0, y0, x1, y1), OUT, 2);
}
function outlinedEllipse(c, x, y, rx, ry, fill) {
  fillEllipse(c, x, y, rx, ry, shadedFill(c, fill, x - rx, y - ry, x + rx, y + ry), OUT, 2);
  if (rx >= 7 && ry >= 7) fillEllipse(c, x - rx * 0.35, y - ry * 0.4, rx * 0.28, ry * 0.2, 'rgba(255,255,255,.4)');
}
// Two eyes with a glint, for heads and faces.
function drawEyes(c, x, y, gap, col) {
  [-1, 1].forEach(function (d) { fillEllipse(c, x + d * gap, y, 2.6, 3, col || '#241626'); fillEllipse(c, x + d * gap - 0.8, y - 1, 0.9, 0.9, '#fff'); });
}
function outlinedLine(c, x1, y1, x2, y2, col, w) { c.strokeStyle = OUT; c.lineWidth = w + 3; c.lineCap = 'round'; c.beginPath(); c.moveTo(x1, y1); c.lineTo(x2, y2); c.stroke(); c.strokeStyle = col; c.lineWidth = w; c.stroke(); }
var SKIN = '#f0c9a0', STEEL = '#d6dee8';
SP.shield = function (c, a, b) {
  outlinedPoly(c, [[-13, 0], [13, 0], [11, -34], [-11, -34]], a);
  outlinedPoly(c, [[-11, -34], [11, -34], [7, -45], [-7, -45]], STEEL);
  outlinedEllipse(c, 0, -53, 9, 9, SKIN); drawEyes(c, 0, -52, 3.4); outlinedPoly(c, [[-11, -54], [11, -54], [8, -66], [-8, -66]], STEEL); outlinedPoly(c, [[-2, -66], [3, -66], [9, -80], [-4, -72]], b);
  outlinedEllipse(c, -16, -24, 15, 19, b); outlinedEllipse(c, -16, -24, 10, 13, a); outlinedEllipse(c, -16, -24, 4, 4, '#fff1cf');
  outlinedLine(c, 16, -6, 16, -40, '#9ca7b4', 4);
};
SP.halberd = function (c, a, b) {
  outlinedPoly(c, [[-9, 0], [9, 0], [8, -34], [-8, -34]], a); c.fillStyle = b; c.fillRect(-9, -22, 18, 5);
  outlinedEllipse(c, 0, -43, 8, 9, SKIN); drawEyes(c, 0, -42, 3); outlinedPoly(c, [[-9, -44], [9, -44], [7, -56], [-7, -56]], STEEL); outlinedPoly(c, [[-1, -56], [4, -56], [6, -66], [-2, -62]], b);
  outlinedLine(c, 14, 4, 14, -92, '#7a5a38', 4);
  outlinedPoly(c, [[14, -92], [36, -86], [30, -70], [14, -74]], '#e6edf5'); outlinedPoly(c, [[11, -90], [17, -90], [14, -106]], '#e6edf5');
};
SP.scout = function (c, a, b) {
  outlinedPoly(c, [[-12, 0], [12, 0], [9, -32], [0, -40], [-9, -32]], b);
  outlinedPoly(c, [[-10, -36], [10, -36], [6, -58], [0, -68], [-6, -58]], a); outlinedEllipse(c, 1, -50, 5, 6, '#2b1d14');
  outlinedPoly(c, [[-13, -38], [-8, -38], [-9, -58], [-14, -56]], '#6b4a2b');
  outlinedLine(c, -4, -28, 26, -30, '#6b4a2b', 5);
  c.strokeStyle = OUT; c.lineWidth = 6; c.beginPath(); c.moveTo(18, -46); c.quadraticCurveTo(34, -29, 18, -12); c.stroke(); c.strokeStyle = '#d9c9a0'; c.lineWidth = 3; c.stroke();
  outlinedPoly(c, [[8, -32], [32, -30], [8, -28]], '#e6edf5');
};
SP.monk = function (c, a, b) {
  outlinedPoly(c, [[-15, 0], [15, 0], [9, -42], [-9, -42]], a); c.fillStyle = b; c.fillRect(-12, -18, 24, 6);
  outlinedPoly(c, [[-9, -40], [-20, -26], [-12, -22], [-6, -34]], a); outlinedEllipse(c, 0, -52, 9, 9, SKIN); drawEyes(c, 0, -51, 3.4);
  c.strokeStyle = '#ffd86a'; c.lineWidth = 4; c.beginPath(); c.ellipse(0, -68, 13, 4, 0, 0, 6.3); c.stroke();
  outlinedLine(c, 18, 2, 18, -76, '#7a5a38', 4);
  outlinedPoly(c, [[10, -76], [26, -76], [29, -58], [7, -58]], '#e0a43c'); outlinedEllipse(c, 18, -57, 4, 4, '#8e5a24');
};
SP.ram = function (c, a, b) {
  outlinedLine(c, -14, -8, -14, 0, '#4b3a2a', 5); outlinedLine(c, -2, -8, -2, 0, '#4b3a2a', 5); outlinedLine(c, 14, -8, 14, 0, '#4b3a2a', 5); outlinedLine(c, 24, -8, 24, 0, '#4b3a2a', 5);
  outlinedEllipse(c, 0, -18, 28, 14, '#f1e8d8'); outlinedEllipse(c, 30, -22, 10, 9, '#efe3cc'); outlinedEllipse(c, 33, -24, 2, 2, OUT);
  c.strokeStyle = OUT; c.lineWidth = 8; c.beginPath(); c.arc(26, -22, 8, -1.2, 3.6); c.stroke(); c.strokeStyle = '#c98a35'; c.lineWidth = 4; c.stroke();
  outlinedPoly(c, [[-9, -26], [7, -26], [5, -50], [-7, -50]], a); outlinedEllipse(c, -1, -57, 7, 8, SKIN); drawEyes(c, -1, -56, 2.6); outlinedPoly(c, [[-8, -58], [6, -58], [4, -66], [-6, -66]], b);
  outlinedLine(c, 4, -40, 38, -64, '#7a5a38', 3); outlinedPoly(c, [[36, -63], [52, -70], [38, -54]], a);
};
SP.gnawer = function (c, a, b) {
  outlinedPoly(c, [[-16, -22], [-10, -34], [-4, -24], [2, -38], [8, -26]], b);
  outlinedEllipse(c, -2, -18, 16, 17, a); outlinedEllipse(c, 11, -30, 11, 10, '#8cecf6');
  outlinedPoly(c, [[6, -22], [10, -12], [13, -22]], '#fff'); outlinedPoly(c, [[13, -22], [17, -12], [19, -22]], '#fff');
  outlinedEllipse(c, 14, -33, 2.5, 2.5, '#3a1d6e'); outlinedLine(c, -14, -14, -22, -4, a, 5); outlinedLine(c, 12, -10, 22, -2, a, 5);
};
SP.slinger = function (c, a, b) {
  outlinedPoly(c, [[-7, 0], [7, 0], [6, -36], [-6, -36]], b); outlinedEllipse(c, 0, -44, 8, 8, '#bdf4fb'); outlinedPoly(c, [[-10, -48], [10, -48], [0, -76]], a);
  outlinedLine(c, 6, -34, 22, -56, '#bdf4fb', 4); c.strokeStyle = '#e8d9b0'; c.lineWidth = 2; c.beginPath(); c.moveTo(22, -56); c.quadraticCurveTo(36, -52, 30, -66); c.stroke();
  outlinedPoly(c, [[30, -76], [37, -66], [30, -56], [23, -66]], '#9ff3ff');
};
SP.howler = function (c, a, b) {
  outlinedPoly(c, [[-15, 0], [15, 0], [10, -38], [-10, -38]], a); outlinedLine(c, -9, -34, -22, -58, b, 5); outlinedLine(c, 9, -34, 22, -58, b, 5);
  outlinedEllipse(c, 0, -52, 13, 12, '#ece1fb'); outlinedPoly(c, [[-12, -58], [-20, -78], [-5, -62]], b); outlinedPoly(c, [[12, -58], [20, -78], [5, -62]], b); outlinedEllipse(c, 0, -47, 5, 7, '#2a1458');
  outlinedEllipse(c, -5, -55, 2.5, 2.5, '#2a1458'); outlinedEllipse(c, 5, -55, 2.5, 2.5, '#2a1458');
  c.strokeStyle = 'rgba(200,170,255,.8)'; c.lineWidth = 3; c.beginPath(); c.arc(0, -48, 22, -0.5, 0.5); c.moveTo(0, 0); c.stroke(); c.beginPath(); c.arc(0, -48, 30, -0.5, 0.5); c.stroke();
};
SP.brute = function (c, a, b) {
  outlinedEllipse(c, 0, -28, 27, 27, a); outlinedPoly(c, [[-24, -44], [-14, -62], [-6, -44]], b); outlinedPoly(c, [[24, -44], [14, -62], [6, -44]], b);
  outlinedEllipse(c, 0, -60, 10, 9, '#a58af5'); outlinedPoly(c, [[-5, -53], [-3, -45], [0, -53]], '#fff'); outlinedPoly(c, [[5, -53], [3, -45], [0, -53]], '#fff');
  outlinedEllipse(c, -3, -63, 2, 2, '#fff'); outlinedEllipse(c, 4, -63, 2, 2, '#fff');
  outlinedEllipse(c, -30, -14, 12, 12, '#a58af5'); outlinedEllipse(c, 30, -14, 12, 12, '#a58af5'); c.fillStyle = b; c.fillRect(-20, -20, 40, 6);
};
SP.icewright = function (c, a, b) {
  outlinedPoly(c, [[-11, 0], [11, 0], [7, -40], [-7, -40]], b); outlinedPoly(c, [[-11, -38], [11, -38], [0, -66]], a); outlinedEllipse(c, 0, -46, 5, 6, '#0d1a33');
  outlinedEllipse(c, -2, -47, 1.5, 1.5, '#9ff3ff'); outlinedEllipse(c, 2, -47, 1.5, 1.5, '#9ff3ff'); outlinedLine(c, 16, 2, 16, -62, '#8d9cd8', 4);
  outlinedPoly(c, [[16, -86], [24, -70], [16, -58], [8, -70]], '#bff7ff');
  var t = V.clock * 2; outlinedPoly(c, [[-24, -52 + Math.sin(t) * 4], [-19, -44 + Math.sin(t) * 4], [-24, -36 + Math.sin(t) * 4], [-29, -44 + Math.sin(t) * 4]], '#9ff3ff');
  outlinedPoly(c, [[-18, -22 + Math.cos(t) * 4], [-14, -16 + Math.cos(t) * 4], [-18, -10 + Math.cos(t) * 4], [-22, -16 + Math.cos(t) * 4]], '#bff7ff');
};
SP.wolf = function (c, a, b) {
  outlinedLine(c, -16, -10, -18, 0, b, 5); outlinedLine(c, -6, -10, -4, 0, b, 5); outlinedLine(c, 12, -10, 14, 0, b, 5); outlinedLine(c, 22, -10, 26, 0, b, 5);
  outlinedPoly(c, [[-26, -22], [-34, -34], [-20, -26]], a); outlinedEllipse(c, 0, -20, 26, 12, b);
  outlinedPoly(c, [[-12, -30], [-6, -42], [0, -30]], a); outlinedPoly(c, [[2, -30], [8, -42], [14, -30]], a);
  outlinedPoly(c, [[18, -32], [38, -24], [37, -14], [18, -12]], b); outlinedPoly(c, [[20, -32], [24, -42], [28, -32]], b);
  outlinedEllipse(c, 27, -26, 2.5, 2.5, '#fff'); outlinedPoly(c, [[34, -14], [36, -8], [38, -14]], '#fff');
};
SP.boss = function (c, a, b) {
  outlinedPoly(c, [[-24, 0], [24, 0], [14, -50], [-14, -50]], b); outlinedPoly(c, [[-14, -48], [-38, -6], [-22, 0]], a); outlinedPoly(c, [[14, -48], [38, -6], [22, 0]], a);
  for (var i = -4; i <= 4; i++) outlinedPoly(c, [[i * 5 - 2.5, 0], [i * 5 + 2.5, 0], [i * 5, 10 + (i & 1) * 5]], '#d8f6ff');
  outlinedPoly(c, [[-15, -48], [15, -48], [10, -60], [-10, -60]], '#e9e0ff'); outlinedEllipse(c, 0, -68, 11, 12, '#f1eaff'); outlinedEllipse(c, -4, -69, 2, 3, '#4a2f9c'); outlinedEllipse(c, 4, -69, 2, 3, '#4a2f9c');
  c.strokeStyle = '#d8f6ff'; c.lineWidth = 4; c.beginPath(); c.moveTo(-8, -78); c.quadraticCurveTo(-26, -90, -22, -108); c.moveTo(8, -78); c.quadraticCurveTo(26, -90, 22, -108); c.stroke();
  for (var j = -3; j <= 3; j++) outlinedPoly(c, [[j * 4 - 2, -78], [j * 4 + 2, -78], [j * 4, -92 - (3 - Math.abs(j)) * 3]], '#e9faff');
  outlinedLine(c, 30, 2, 30, -86, '#9aa6e8', 4); outlinedPoly(c, [[30, -114], [40, -94], [30, -80], [20, -94]], '#c4f6ff');
};
// Extra detail drawn behind (BACK) or over (FRONT) each base silhouette: capes, belts, pauldrons, auras.
function halo(c, x, y, r, col) {
  var g = c.createRadialGradient(x, y, 1, x, y, r); g.addColorStop(0, col); g.addColorStop(1, 'rgba(255,255,255,0)');
  c.fillStyle = g; c.fillRect(x - r, y - r, r * 2, r * 2);
}
function boots(c, w, col) { outlinedPoly(c, [[-w, 0], [-2, 0], [-2, -6], [-w, -6]], col); outlinedPoly(c, [[2, 0], [w, 0], [w, -6], [2, -6]], col); }
var BACK = {
  shield: function (c, a, b) { outlinedPoly(c, [[-12, -42], [12, -42], [20, -4], [-2, 2]], b); },
  halberd: function (c, a, b) { outlinedPoly(c, [[-8, -36], [8, -36], [13, -4], [-6, 2]], b); },
  boss: function (c) { halo(c, 0, -70, 34, 'rgba(200,170,255,.5)'); },
  icewright: function (c) { halo(c, 16, -72, 26, 'rgba(160,240,255,.6)'); },
  howler: function (c) { halo(c, 0, -52, 26, 'rgba(190,150,255,.4)'); },
};
var FRONT = {
  shield: function (c, a, b) { boots(c, 11, '#4b3524'); c.fillStyle = b; c.fillRect(-11, -21, 22, 5); outlinedEllipse(c, 0, -18.5, 3, 3, '#ffe9a8'); outlinedEllipse(c, -11, -41, 6, 5, STEEL); outlinedEllipse(c, 11, -41, 6, 5, STEEL); },
  halberd: function (c, a, b) { boots(c, 9, '#4b3524'); c.fillStyle = b; c.fillRect(-9, -20, 18, 4); outlinedEllipse(c, -9, -35, 5, 4, STEEL); outlinedEllipse(c, 9, -35, 5, 4, STEEL); },
  scout: function (c) { boots(c, 10, '#3d2a18'); outlinedEllipse(c, -9, -16, 4, 5, '#6b4a2b'); },
  monk: function (c) { for (var i = 0; i < 5; i++) outlinedEllipse(c, -6 + i * 3, -34 + Math.abs(i - 2) * 1.6, 1.9, 1.9, '#c0822f'); boots(c, 10, '#7a5a38'); },
  ram: function (c, a, b) { outlinedPoly(c, [[-13, -23], [13, -23], [17, -11], [-17, -11]], b); outlinedEllipse(c, 0, -17, 3, 3, '#ffe9a8'); },
  boss: function (c) { outlinedEllipse(c, -15, -52, 9, 6, '#f4f0ff'); outlinedEllipse(c, 15, -52, 9, 6, '#f4f0ff'); outlinedEllipse(c, 0, -57, 11, 5, '#f4f0ff'); },
  brute: function (c) { outlinedPoly(c, [[-38, -16], [-30, -26], [-30, -10]], '#d8d0ff'); outlinedPoly(c, [[38, -16], [30, -26], [30, -10]], '#d8d0ff'); },
  gnawer: function (c) { drawEyes(c, 14, -33, 0.1, '#ffe27a'); },
  wolf: function (c) { drawEyes(c, 27, -26, 0.1, '#fff2a0'); },
};
Object.keys(SP).forEach(function (k) {
  var base = SP[k];
  if (BACK[k] || FRONT[k]) SP[k] = function (c, a, b) { if (BACK[k]) BACK[k](c, a, b); base(c, a, b); if (FRONT[k]) FRONT[k](c, a, b); };
});
var SCALE = { boss: 1.5, brute: 1.2 };
function drawSprite(c, k, scale) {
  var b = BP.UNITS[k], s = (scale || 1) * (SCALE[k] || 1);
  c.save(); c.scale(s, s); SP[k](c, b.c1, b.c2); c.restore();
}

function drawUnit(c, S, u) {
  var d = V.dispOf(S, u);
  if (d.a <= 0.01) return;
  var p = V.tile(d.x, d.y, d.z), b = BP.UNITS[u.k], bob = Math.sin(V.clock * 2.2 + u.id) * 1.6, big = SCALE[u.k] || 1;
  var ring = u.side === 'w' ? '#ffc23a' : (u.k === 'boss' ? '#d6a8ff' : '#52e6ff');
  c.save(); c.globalAlpha = d.a; c.translate(p.x + (d.ox || 0), p.y + (d.oy || 0));
  fillEllipse(c, 0, 2, 34 * big, 16 * big, 'rgba(0,0,0,.4)');
  fillEllipse(c, 0, 0, 31 * big, 14.5 * big, u.side === 'w' ? 'rgba(255,196,64,.30)' : 'rgba(80,220,255,.26)', ring, 4);
  if (S.active === u.id && !S.over) { halo(c, 0, -40, 58 * big, u.side === 'w' ? 'rgba(255,226,130,.38)' : 'rgba(130,235,255,.34)'); fillEllipse(c, 0, 0, (37 + 3 * Math.sin(V.clock * 6)) * big, 17.5 * big, null, '#fff', 3); }
  c.translate(0, bob * (u.k === 'boss' ? 0.5 : 1)); c.scale(d.s * US, d.s * US * (1 + 0.022 * Math.sin(V.clock * 3 + u.id)));   // idle breathing
  if (d.fl > 0) { c.shadowColor = '#fff'; c.shadowBlur = 40 * Math.min(1, d.fl * 4); }
  SP[u.k](c, b.c1, b.c2);
  c.restore();
}
function drawHpBar(c, x, y, w, hp, max, side, boss) {
  var h = boss ? 16 : 14, r = Math.max(0, hp / max), col = r > 0.5 ? '#4fd36a' : r > 0.25 ? '#f2c230' : '#f0524a';
  c.fillStyle = 'rgba(8,8,18,.92)'; c.fillRect(x - w / 2 - 3, y - 3, w + 6, h + 6);
  c.strokeStyle = side === 'w' ? '#ffc23a' : '#6fe6ff'; c.lineWidth = 2; c.strokeRect(x - w / 2 - 3, y - 3, w + 6, h + 6);
  c.fillStyle = '#2a2236'; c.fillRect(x - w / 2, y, w, h);
  c.fillStyle = col; c.fillRect(x - w / 2, y, w * r, h);
  c.fillStyle = 'rgba(255,255,255,.25)'; c.fillRect(x - w / 2, y, w * r, 4);
  drawText(c, Math.ceil(hp) + '/' + max, x, y + h / 2 + 1, 16, '#fff');
}
function drawUnitLabels(c, S) {
  S.units.forEach(function (u) {
    var d = V.dispOf(S, u);
    if (d.a <= 0.05) return;
    var p = V.tile(d.x, d.y, d.z), big = u.boss ? 1.55 : (u.k === 'brute' ? 1.25 : 1), top = p.y - (SH[u.k] * US * (u.boss ? 1.5 : u.k === 'brute' ? 1.2 : 1)) / (u.boss ? 1.5 : 1) - 26;
    c.save(); c.globalAlpha = d.a;
    drawHpBar(c, p.x, top, u.boss ? 120 : 58, d.hp, u.max, u.side, u.boss);
    var ic = [];
    if (u.st.guard) ic.push('#6fd0ff'); if (u.st.rally > 0) ic.push('#ff8a3a'); if (u.st.defend) ic.push('#b9c7d8'); if (u.st.waited) ic.push('#ffe27a');
    ic.forEach(function (col, i) { fillEllipse(c, p.x - 22 + i * 16, top - 11, 6, 6, col, OUT, 2); });
    if (S.active === u.id && !S.over) { var bounce = Math.sin(V.clock * 6) * 4; fillPoly(c, [[p.x - 11, top - 30 + bounce], [p.x + 11, top - 30 + bounce], [p.x, top - 12 + bounce]], '#ffd23a', OUT, 3); }
    c.restore();
  });
}

// ---------- push arrows and previews ----------
function drawArrowHead(c, x1, y1, x2, y2, col) {
  var a = Math.atan2(y2 - y1, x2 - x1);
  c.save(); c.translate(x2, y2); c.rotate(a);
  fillPoly(c, [[0, 0], [-22, -13], [-22, 13]], col, OUT, 3); c.restore();
}
function drawPushArrows(c, S) {
  var ar = V.ov.arrows;
  if (!ar) return;
  ar.forEach(function (a) {
    var pts = [V.at(S, a.from.x, a.from.y)].concat(a.path.map(function (t) { return V.at(S, t.x, t.y); }));
    var fall = a.kind === 'fall', bump = a.kind === 'bump', col = fall ? '#ff3b4d' : bump ? '#ff9a3a' : '#ffd23a';
    if (bump) { var d = a.dir, f = pts[0], to = V.at(S, a.from.x + d[0] * 0.55, a.from.y + d[1] * 0.55); pts = [f, to]; }
    if (pts.length < 2) return;
    c.save(); c.lineCap = 'round'; c.lineJoin = 'round';
    c.beginPath(); pts.forEach(function (q, i) { i ? c.lineTo(q.x, q.y - 18) : c.moveTo(q.x, q.y - 18); });
    c.strokeStyle = OUT; c.lineWidth = 15; c.stroke(); c.strokeStyle = col; c.lineWidth = 8; c.stroke();
    var l = pts[pts.length - 1], pr = pts[pts.length - 2];
    drawArrowHead(c, pr.x, pr.y - 18, l.x, l.y - 18, col);
    var label = fall ? 'FALLS!' : bump ? 'SLAM -' + a.n : '';
    if (label) drawText(c, label, l.x, l.y - 52, 26, fall ? '#ff9aa4' : '#ffd0a0');
    c.restore();
  });
}

// ---------- effects ----------
function addEffect(f) {f.t0 = V.clock; V.fx.push(f); return f; }
function floatText(S, x, y, s, col, size, dy) {var p = V.at(S, x, y); V.addFx({ k: 'float', x: p.x, y: p.y - 70 - (dy || 0), s: s, col: col || '#fff', size: size || 34, dur: 1.2 }); }
// ---------- particles: sparks, dust, shards and plus signs, flying on simple ballistic arcs ----------
function spawnParts(x, y, n, o) {
  for (var i = 0; i < n; i++) {
    var a = Math.random() * 6.2832, sp = o.sp * (0.4 + Math.random() * 0.8);
    V.addFx({ k: 'part', x: x, y: y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp * (o.flat ? 0.45 : 1) - (o.up || 0), g: o.g || 0, col: Array.isArray(o.col) ? o.col[i % o.col.length] : o.col, r: o.r || 4, shape: o.shape || 'dot', dur: o.dur * (0.6 + Math.random() * 0.7), delay: o.delay || 0 });
  }
}
// A dust puff (snow flurry on snow and ice) at every tile a unit walks or slides through, timed to its footsteps.
function dustAlong(S, pts, step) {
  for (var i = 1; i < pts.length; i++) {
    var code = R.code(S, pts[i].x, pts[i].y), g = V.at(S, pts[i].x, pts[i].y), cold = code === 's' || code === 'i';
    spawnParts(g.x, g.y + 4, 4, { sp: 46, flat: true, col: cold ? '#f2f8ff' : '#c4b48a', r: 7, shape: 'puff', dur: 0.6, delay: (i - 0.4) * step });
  }
}
function drawFx(c, S) {
  V.fx = V.fx.filter(function (f) { return V.clock - f.t0 < f.dur + (f.delay || 0); });
  V.fx.forEach(function (f) {
    var tt = V.clock - f.t0 - (f.delay || 0), k = tt / f.dur;
    if (tt < 0) return;
    if (f.k === 'float') { var e = 1 - (1 - Math.min(1, k * 2.2)) * (1 - Math.min(1, k * 2.2)); c.globalAlpha = k > 0.7 ? 1 - (k - 0.7) / 0.3 : 1; drawText(c, f.s, f.x, f.y - 48 * e, f.size, f.col); c.globalAlpha = 1; }
    else if (f.k === 'part') {
      var px = f.x + f.vx * tt, py = f.y + f.vy * tt + 0.5 * f.g * tt * tt, al = Math.max(0, 1 - k);
      c.globalAlpha = al; c.fillStyle = f.col;
      if (f.shape === 'plus') { c.fillRect(px - f.r, py - f.r / 3, f.r * 2, f.r * 2 / 3); c.fillRect(px - f.r / 3, py - f.r, f.r * 2 / 3, f.r * 2); }
      else if (f.shape === 'puff') { c.globalAlpha = 0.55 * al; c.beginPath(); c.arc(px, py, f.r * (1 + k * 1.6), 0, 6.3); c.fill(); }
      else if (f.shape === 'shard') { c.save(); c.translate(px, py); c.rotate(tt * 7 + f.vx); c.fillRect(-f.r, -f.r / 2, f.r * 2, f.r); c.restore(); }
      else { c.globalCompositeOperation = 'lighter'; c.beginPath(); c.arc(px, py, Math.max(0.5, f.r * (1 - k * 0.5)), 0, 6.3); c.fill(); c.globalCompositeOperation = 'source-over'; }
      c.globalAlpha = 1;
    } else if (f.k === 'slash') {
      c.globalAlpha = 1 - k; c.strokeStyle = f.col; c.lineWidth = 11 * (1 - k) + 2; c.lineCap = 'round';
      c.beginPath(); c.arc(f.x, f.y, 36, f.a0 + k * 1.3, f.a0 + 1.7 + k * 1.3); c.stroke(); c.globalAlpha = 1;
    } else if (f.k === 'flash') {
      c.globalAlpha = (1 - k) * f.a; c.fillStyle = f.col; c.fillRect(-3000, -3000, 8000, 8000); c.globalAlpha = 1;
    } else if (f.k === 'wave') {
      var r = 0.4 + Math.sqrt(k) * 3.1; c.globalAlpha = Math.pow(1 - k, 0.7);
      var cp = V.tile(f.x, f.y, 0), rx = r * HW * 1.1, ry = r * HH * 1.1;   // a round shockwave lying on the ground
      fillEllipse(c, cp.x, cp.y - 8, rx, ry, 'rgba(255,200,80,' + (0.28 * (1 - k)) + ')', '#ffe27a', 16 * (1 - k) + 3);
      fillEllipse(c, cp.x, cp.y - 8, rx * 0.94, ry * 0.94, null, 'rgba(255,255,255,.85)', 4 * (1 - k) + 0.5); c.globalAlpha = 1;
    } else if (f.k === 'shot') {
      var x = f.a.x + (f.b.x - f.a.x) * k, y = f.a.y + (f.b.y - f.a.y) * k - Math.sin(k * 3.14) * 24;
      fillEllipse(c, x, y, 8, 8, f.col, '#fff', 2);
    } else if (f.k === 'burst') {
      c.globalAlpha = 1 - k; for (var i = 0; i < 8; i++) { var an = i * 0.785 + f.seed, rr = 10 + k * 34; c.fillStyle = f.col; c.beginPath(); c.arc(f.x + Math.cos(an) * rr, f.y + Math.sin(an) * rr * 0.7, 5 * (1 - k) + 1, 0, 6.3); c.fill(); } c.globalAlpha = 1;
    } else if (f.k === 'trail') {
      c.save(); c.globalAlpha = Math.min(1, 1.6 * (1 - k)); c.lineCap = 'round'; c.lineJoin = 'round'; c.setLineDash([12, 12]); c.lineWidth = 9; c.strokeStyle = f.col; c.beginPath();
      f.pts.forEach(function (q, i) { var p = V.at(S, q.x, q.y); i ? c.lineTo(p.x, p.y) : c.moveTo(p.x, p.y); }); c.stroke(); c.restore();
      var lp = V.at(S, f.pts[f.pts.length - 1].x, f.pts[f.pts.length - 1].y); fillEllipse(c, lp.x, lp.y, 18, 9, null, f.col, 4);
    } else if (f.k === 'tile') {
      c.globalAlpha = (1 - k) * 0.8; var tp = V.at(S, f.x, f.y); fillPoly(c, [[tp.x, tp.y - HH], [tp.x + HW, tp.y], [tp.x, tp.y + HH], [tp.x - HW, tp.y]], f.col); c.globalAlpha = 1;
    }
  });
}

// ---------- event player ----------
var DUR = { move: function (e) { return e.path.length * (e.fast ? 0.07 : 0.13) + 0.05; }, atk: function () { return 0.34; }, hit: function () { return 0.4; }, push: function (e) { return e.kind === 'bump' ? 0.34 : e.path.length * 0.12 + (e.kind === 'fall' ? 0.7 : 0.15); }, die: function () { return 0.5; }, heal: function () { return 0.55; }, ring: function () { return 0.55; }, guard: function () { return 0.4; }, buff: function () { return 0.6; }, wall: function () { return 0.4; }, wallbreak: function () { return 0.15; }, frost: function () { return 0.8; }, summon: function () { return 0.6; }, phase: function () { return 1.4; }, text: function () { return 0.05; } };
function startEvent(S, e, cur) {
  var d = e.id && V.disp[e.id], u = e.id && R.unit(S, e.id);
  if (e.t === 'move' || e.t === 'push') {
    if (d && e.path.length) { var hs = [d.z].concat(e.path.map(function (t) { return V.height(S, t.x, t.y); })); cur.pts = [{ x: d.x, y: d.y }].concat(e.path); cur.hs = hs; }
    if (e.t === 'push' && e.kind === 'bump' && d) cur.dir = e.dir;
  }
  if (e.t === 'move' && d && u && e.path.length > 1 && !e.fast || e.t === 'move' && u && e.fast) V.addFx({ k: 'trail', pts: [{ x: d.x, y: d.y }].concat(e.path), col: u.side === 'w' ? '#ffd86a' : '#7be8ff', dur: 2.4 });
  if (e.t === 'move' && d && e.path.length) dustAlong(S, [{ x: d.x, y: d.y }].concat(e.path), e.fast ? 0.07 : 0.13);
  if (e.t === 'push' && d && e.path.length) {
    dustAlong(S, [{ x: d.x, y: d.y }].concat(e.path), 0.12);
    if (e.kind === 'fall') { var fl = V.at(S, e.path[e.path.length - 1].x, e.path[e.path.length - 1].y); spawnParts(fl.x, fl.y, 18, { sp: 210, up: 110, g: 420, col: ['#9fd8ff', '#ffffff', '#6fb4ff'], r: 4, dur: 0.9, delay: e.path.length * 0.12 + 0.1 }); }
  }
  if (e.t === 'push' && e.kind === 'bump' && d) { var bp = V.unitPos(S, u); spawnParts(bp.x, bp.y - 22, 12, { sp: 170, up: 60, g: 460, col: ['#8c8f99', '#c9ccd6', '#5d606b'], shape: 'shard', r: 4, dur: 0.7 }); }
  if (e.t === 'atk' && d) {
    var a = V.tile(d.x, d.y, d.z), b = V.at(S, e.tx, e.ty), len = Math.hypot(b.x - a.x, b.y - a.y) || 1;
    cur.dx = (b.x - a.x) / len; cur.dy = (b.y - a.y) / len;
    if (e.ranged) V.addFx({ k: 'shot', a: { x: a.x, y: a.y - 40 }, b: { x: b.x, y: b.y - 36 }, dur: 0.3, col: u && u.side === 'w' ? '#ffe9a8' : '#9ff3ff' });
  }
  if (e.t === 'hit' && d) {
    cur.from = d.hp; d.fl = 0.3; V.shake = Math.max(V.shake, e.crit ? 9 : 4);
    var p = V.unitPos(S, u);
    V.addFx({ k: 'burst', x: p.x, y: p.y - 34, col: e.crit ? '#ffd23a' : '#fff', seed: e.id, dur: 0.4 });
    spawnParts(p.x, p.y - 36, e.crit ? 28 : 12, { sp: e.crit ? 280 : 180, g: 320, col: e.crit ? ['#ffd23a', '#fff', '#ff9a3a'] : ['#ffffff', '#ffe9a8', '#ff8a8a'], r: 5.5, dur: 0.65 });
    V.addFx({ k: 'slash', x: p.x, y: p.y - 38, a0: Math.random() * 6, col: e.crit ? '#ffd23a' : '#ffffff', dur: 0.32 });
    if (e.crit) V.addFx({ k: 'flash', col: '#fff6c0', a: 0.3, dur: 0.28 });
    V.addFx({ k: 'float', x: p.x, y: p.y - 80, s: (e.crit ? 'CRIT ' : '') + '-' + e.n, col: e.crit ? '#ffd23a' : '#ff6a6a', size: e.crit ? 44 : 36, dur: 1.2 });
    (e.mods || []).slice(0, 2).forEach(function (m, i) { if (m.l === 'High ground' || m.l === 'Cover' || m.l === 'Guarded' || m.l === 'Braced') V.addFx({ k: 'float', x: p.x, y: p.y - 80 + 22 + i * 22, s: m.l.toUpperCase() + ' ' + m.v, col: '#ffcf8a', size: 20, dur: 1.2 }); });
  }
  if (e.t === 'push' && e.kind === 'bump' && d) { V.shake = Math.max(V.shake, 6); }
  if (e.t === 'heal') { var tu = R.unit(S, e.to), td = tu && V.dispOf(S, tu); if (td) { cur.from = td.hp; var tp = V.unitPos(S, tu); V.float(S, tu.x, tu.y, '+' + e.n, '#6dff9a', 36); spawnParts(tp.x, tp.y - 30, 14, { sp: 50, up: 90, g: -30, col: ['#6dff9a', '#c9ffd9'], shape: 'plus', r: 7, dur: 1.0 }); V.addFx({ k: 'burst', x: tp.x, y: tp.y - 34, col: '#6dff9a', seed: 1, dur: 0.5 }); } }
  if (e.t === 'ring') {
    V.addFx({ k: 'wave', x: e.x, y: e.y, dur: 1.4 }); V.addFx({ k: 'wave', x: e.x, y: e.y, dur: 1.6, delay: 0.16 }); V.addFx({ k: 'wave', x: e.x, y: e.y, dur: 1.8, delay: 0.32 });
    V.shake = 8; V.ringSwing = 1;
    var rp = V.at(S, e.x, e.y); spawnParts(rp.x, rp.y - 50, 64, { sp: 190, up: 130, g: 240, col: ['#ffd86a', '#fff0b0', '#ffb733'], r: 8, dur: 1.9 });
    V.addFx({ k: 'flash', col: '#ffe9a0', a: 0.28, dur: 0.4 });
  }
  if (e.t === 'wall' || e.t === 'wallbreak') { V.addFx({ k: 'tile', x: e.x, y: e.y, col: '#aef2ff', dur: 0.5 }); var wp = V.at(S, e.x, e.y); spawnParts(wp.x, wp.y - 10, 14, { sp: 140, up: 100, g: 380, col: ['#aef2ff', '#ffffff', '#6fd0ff'], shape: 'shard', r: 5, dur: 0.8 }); }
  if (e.t === 'frost') e.tiles.forEach(function (t, i) { V.addFx({ k: 'tile', x: t.x, y: t.y, col: '#c8b6ff', dur: 0.9, delay: i * 0.05 }); var fp = V.at(S, t.x, t.y); spawnParts(fp.x, fp.y, 6, { sp: 60, up: 60, g: 40, col: ['#ffffff', '#d8ccff'], r: 3, dur: 1.1, delay: i * 0.05 }); });
  if (e.t === 'buff') e.ids.forEach(function (id) { var bu = R.unit(S, id); if (bu) { V.float(S, bu.x, bu.y, 'RALLIED +2', '#ff9a4a', 22); var bq = V.unitPos(S, bu); spawnParts(bq.x, bq.y - 20, 10, { sp: 50, up: 90, g: -30, col: ['#ff9a3a', '#ffd23a'], r: 4, dur: 0.9 }); } });
  if (e.t === 'guard') { var gu = R.unit(S, e.id); if (gu) V.float(S, gu.x, gu.y, 'GUARDED', '#6fd0ff', 26); }
  if (e.t === 'text') V.float(S, e.x, e.y, e.s, e.c, 26);
  if (e.t === 'summon' && d) { d.a = 0; d.s = 0.2; var sm = V.unitPos(S, u); spawnParts(sm.x, sm.y - 20, 22, { sp: 160, up: 40, g: 120, col: ['#c9a8ff', '#8a5be0', '#ffffff'], r: 4, dur: 0.9 }); }
  if (e.t === 'phase') { V.addFx({ k: 'flash', col: '#d6b8ff', a: 0.4, dur: 0.6 }); S.units.forEach(function (bs) { if (bs.boss && !bs.dead) { var bb = V.unitPos(S, bs); spawnParts(bb.x, bb.y - 50, 44, { sp: 300, g: 100, col: ['#d6a8ff', '#ffffff', '#8a5be0'], r: 5, dur: 1.2 }); } }); }
  if (e.t === 'die' && d && d.a > 0.5) {
    cur.fade = true; var dp = V.unitPos(S, u);
    spawnParts(dp.x, dp.y - 30, 20, u.side === 'e' ? { sp: 190, up: 70, g: 240, col: ['#9ff3ff', '#6fe6ff', '#ffffff'], shape: 'shard', r: 5, dur: 0.9 } : { sp: 150, up: 60, g: 200, col: ['#ffd86a', '#fff1cf'], r: 4, dur: 0.9 });
  }
}
function tickEvent(S, e, cur, k) {
  var d = e.id && V.disp[e.id];
  if ((e.t === 'move' || e.t === 'push') && d && cur.pts) {
    var n = cur.pts.length - 1, f = Math.min(n, k * n * 1.0), i = Math.min(n - 1, Math.floor(f)), t = f - i, A = cur.pts[i], B = cur.pts[i + 1];
    if (n >= 1 && (e.t === 'move' || e.kind !== 'bump')) {
      d.x = A.x + (B.x - A.x) * t; d.y = A.y + (B.y - A.y) * t;
      d.z = cur.hs[i] + (cur.hs[i + 1] - cur.hs[i]) * t + (e.t === 'move' ? Math.sin(t * 3.14) * 0.18 : 0);
      if (e.kind === 'fall' && k > 0.55) { var fk = (k - 0.55) / 0.45; d.a = 1 - fk; d.s = 1 - fk * 0.7; d.z -= fk * 1.6; }
    }
    if (e.t === 'push' && e.kind === 'bump' && cur.dir) { var off = Math.sin(k * 3.14) * 0.28; d.ox = (cur.dir[0] - cur.dir[1]) * HW * off; d.oy = (cur.dir[0] + cur.dir[1]) * HH * off; }
  }
  if (e.t === 'atk' && d) { var s = Math.sin(Math.min(1, k * 1.3) * 3.14) * (e.ranged ? 4 : 22); d.ox = cur.dx * s; d.oy = cur.dy * s; }
  if (e.t === 'hit' && d) d.hp = cur.from + (e.hp - cur.from) * Math.min(1, k * 2);
  if (e.t === 'heal') { var tu = R.unit(S, e.to), td = tu && V.disp[tu.id]; if (td) td.hp = cur.from + (e.hp - cur.from) * Math.min(1, k * 2); }
  if (e.t === 'die' && d && cur.fade) { d.a = 1 - k; d.s = 1 - k * 0.3; }
  if (e.t === 'summon' && d) { d.a = Math.min(1, k * 2); d.s = 0.2 + 0.8 * Math.min(1, k * 1.6); }
}
function finishEvent(S, e) {
  var d = e.id && V.disp[e.id], u = e.id && R.unit(S, e.id);
  if (d) { d.ox = 0; d.oy = 0; d.fl = 0; }
  if (e.t === 'move' && d && u) { d.x = u.x; d.y = u.y; d.z = V.height(S, u.x, u.y); }
  if (e.t === 'push' && d && u) { d.x = u.x; d.y = u.y; d.z = V.height(S, u.x, u.y); if (e.kind === 'fall') d.a = 0; }
  if (e.t === 'hit' && d) d.hp = e.hp;
  if (e.t === 'die' && d) { d.a = 0; }
  if (e.t === 'summon' && d) { d.a = 1; d.s = 1; }
  if (e.t === 'heal') { var tu = R.unit(S, e.to); if (tu && V.disp[tu.id]) V.disp[tu.id].hp = e.hp; }
}
function isAnimating() { return !!V.cur || V.q.length > 0; }

// ---------- scene ----------
function drawBackdrop(c) {
  var g = c.createLinearGradient(0, 0, 0, 1000), i;
  g.addColorStop(0, '#070f26'); g.addColorStop(0.45, '#1d3a66'); g.addColorStop(1, '#4a6d8f');
  c.fillStyle = g; c.fillRect(0, 0, 1600, 1000);
  for (i = 0; i < 70; i++) fillEllipse(c, hash2d(i, 1, 7) * 1600, hash2d(i, 2, 7) * 380, 1.5, 1.5, 'rgba(255,255,255,' + (0.3 + 0.5 * Math.abs(Math.sin(V.clock * 0.8 + i))) + ')');
  [['rgba(80,255,190,', 150, 0.0], ['rgba(110,150,255,', 215, 1.7], ['rgba(190,110,255,', 275, 3.1]].forEach(function (b) {   // aurora ribbons
    var ag = c.createLinearGradient(0, b[1] - 90, 0, b[1] + 90);
    ag.addColorStop(0, b[0] + '0)'); ag.addColorStop(0.5, b[0] + '0.2)'); ag.addColorStop(1, b[0] + '0)');
    c.fillStyle = ag; c.beginPath(); c.moveTo(0, b[1] + 120);
    for (var x = 0; x <= 1600; x += 80) c.lineTo(x, b[1] + Math.sin(x * 0.004 + V.clock * 0.25 + b[2]) * 50);
    c.lineTo(1600, b[1] + 120); c.closePath(); c.fill();
  });
  var mg = c.createRadialGradient(1330, 150, 10, 1330, 150, 120); mg.addColorStop(0, 'rgba(255,245,210,.5)'); mg.addColorStop(1, 'rgba(255,245,210,0)');
  c.fillStyle = mg; c.fillRect(1190, 10, 280, 280);
  fillEllipse(c, 1330, 150, 46, 46, '#f6efd2'); fillEllipse(c, 1346, 140, 40, 40, '#0b1730');
  function ridge(pts, top, bot, y0, y1) { var rg = c.createLinearGradient(0, y0, 0, y1); rg.addColorStop(0, top); rg.addColorStop(1, bot); fillPoly(c, pts, rg); }
  ridge([[0, 700], [120, 430], [250, 560], [420, 330], [600, 580], [760, 400], [940, 600], [1130, 360], [1320, 590], [1470, 440], [1600, 620], [1600, 1000], [0, 1000]], '#3a5683', '#16294a', 330, 800);
  fillPoly(c, [[420, 330], [470, 400], [430, 385], [400, 410], [380, 360]], '#eef6fb'); fillPoly(c, [[1130, 360], [1190, 440], [1150, 424], [1110, 450], [1090, 398]], '#eef6fb'); fillPoly(c, [[120, 430], [165, 490], [130, 478], [95, 500]], '#eef6fb'); fillPoly(c, [[760, 400], [800, 455], [765, 445], [735, 462]], '#eef6fb');
  ridge([[0, 820], [180, 640], [360, 760], [560, 650], [760, 790], [1000, 660], [1240, 800], [1440, 680], [1600, 780], [1600, 1000], [0, 1000]], '#223b63', '#0d1a31', 640, 900);
  for (i = 0; i < 5; i++) {   // drifting mist
    var mx = (hash2d(i, 9, 3) * 1800 + V.clock * (8 + i * 3)) % 1900 - 150, my = 780 + i * 32;
    var fg = c.createRadialGradient(mx, my, 10, mx, my, 220); fg.addColorStop(0, 'rgba(210,230,255,.16)'); fg.addColorStop(1, 'rgba(210,230,255,0)');
    c.fillStyle = fg; c.fillRect(mx - 220, my - 90, 440, 180);
  }
}
// A soft dark vignette over the scene (drawn before the HUD) pulls the eye to the board.
function drawVignette(c) {
  var vg = c.createRadialGradient(800, 440, 380, 800, 440, 1000);
  vg.addColorStop(0, 'rgba(0,0,12,0)'); vg.addColorStop(1, 'rgba(0,0,12,.5)');
  c.fillStyle = vg; c.fillRect(0, 0, 1600, 1000);
}
function drawSnowfall(c) {
  for (var i = 0; i < 60; i++) { var x = (hash2d(i, 3, 1) * 1600 + V.clock * (14 + hash2d(i, 4, 1) * 18)) % 1640, y = (hash2d(i, 5, 1) * 1000 + V.clock * (30 + hash2d(i, 6, 1) * 40)) % 1000; c.fillStyle = 'rgba(255,255,255,' + (0.35 + hash2d(i, 7, 1) * 0.4) + ')'; c.beginPath(); c.arc(x, y, 1.6 + hash2d(i, 8, 1) * 1.8, 0, 6.3); c.fill(); }
}

// Portrait for the initiative bar: the sprite squeezed into a framed tile.
function drawPortrait(c, k, x, y, size, side, dim) {
  var b = BP.UNITS[k], g = c.createLinearGradient(x, y, x, y + size);
  g.addColorStop(0, side === 'w' ? '#6a4a1e' : '#1f4a68'); g.addColorStop(1, side === 'w' ? '#2c1d0c' : '#0e2036');
  c.save(); c.beginPath(); c.rect(x, y, size, size); c.clip(); c.fillStyle = g; c.fillRect(x, y, size, size);
  c.translate(x + size / 2, y + size * 0.97); var s = size / (k === 'boss' ? 165 : 110); c.scale(s, s); SP[k](c, b.c1, b.c2); c.restore();
  if (dim) { c.fillStyle = 'rgba(8,10,24,.45)'; c.fillRect(x, y, size, size); }
}

// Public API of this file, shared through the global BP namespace.
Object.assign(V, {
  tile: tileToScreen,
  height: tileHeight,
  at: groundPoint,
  unitPos: unitScreenPos,
  dispOf: displayOf,
  sync: syncDisplay,
  pick: pickTile,
  sprite: drawSprite,
  addFx: addEffect,
  float: floatText,
  play: queueEvents,
  busy: isAnimating,
  update: updateAnimation,
  drawBackground: drawBackdrop,
  drawSnow: drawSnowfall,
  drawVignette: drawVignette,
  drawBoard: drawBoard,
  portrait: drawPortrait,
  FONT: FONT,
  cur: null,
  shake: 0,
  text: drawText,
  poly: fillPoly,
  ell: fillEllipse,
  shade: shadeColor,
});

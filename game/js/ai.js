// ai.js - Frostgnaw tactics. Every reachable tile is scored (position + the best action from it) and the
// highest wins. Raiders go for kills, low HP and the Bellmonk, shy away from ready bells and cliff edges,
// ranged raiders keep their distance, Brutes shove Wardens toward the drop. Pure: reads state, returns a plan.
(function (BP) {
  'use strict';
  var R = BP.Rules, A = (BP.AI = {});
  var RU = BP.RULE;

  // Walking distance from every tile to the nearest Warden, ignoring units (for approaching).
  function distField(S) {
    var f = [], q = [], x, y;
    for (y = 0; y < BP.H; y++) { f.push([]); for (x = 0; x < BP.W; x++) f[y].push(99); }
    R.alive(S, 'w').forEach(function (w) { f[w.y][w.x] = 0; q.push(w); });
    while (q.length) {
      var n = q.shift();
      R.D4.forEach(function (d) {
        var nx = n.x + d[0], ny = n.y + d[1];
        if (!R.inb(nx, ny) || f[ny][nx] <= f[n.y][n.x] + 1) return;
        var T = R.terr(S, nx, ny);
        if (T.block || T.hole || R.wallAt(S, nx, ny)) return;
        f[ny][nx] = f[n.y][n.x] + 1;
        q.push({ x: nx, y: ny });
      });
    }
    return f;
  }

  // How good it is to stand on (x,y): cover, height, the drop, ready bells, Warden reach, distance rules.
  function posScore(S, u, x, y, field) {
    var T = R.terr(S, x, y), s = 0;
    s += T.def * 1.5;
    if (T.id === 'ledge') s += 1.5;
    if (T.slide) s -= 2.5;
    if (T.id === 'edge') s -= 1;
    R.D4.forEach(function (d) { if (R.inb(x + d[0], y + d[1]) && R.terr(S, x + d[0], y + d[1]).hole) s -= 1.5; });
    S.bells.forEach(function (b) {
      var d = Math.abs(b.x - x) + Math.abs(b.y - y);
      if (b.cd > 1 || d > RU.bellRadius || u.boss) return;
      var dir = R.awayDir(b, { x: x, y: y }), p = R.pushPlan(S, { x: x, y: y, boss: u.boss }, dir[0], dir[1]);
      s -= (b.cd === 0 ? 1 : 0.5) * (p.kind === 'fall' ? 14 : p.kind === 'bump' ? 3.5 : 1.5);
    });
    var dmin = 99;
    R.alive(S, 'w').forEach(function (w) {
      var d = Math.abs(w.x - x) + Math.abs(w.y - y);
      dmin = Math.min(dmin, d);
      if (d <= w.mov + w.rmax) s -= Math.max(1, w.atk - u.def - T.def) / u.max * 1.6;
    });
    if (u.rmax > 1 && !u.boss && dmin < u.rmin + 1) s -= (u.rmin + 1 - dmin) * 2.5;
    if (u.k === 'howler') {
      s += R.friends(S, u).filter(function (f) { return f !== u && Math.abs(f.x - x) + Math.abs(f.y - y) <= 3; }).length * 0.8;
      if (dmin <= 1) s -= 2;
    }
    s -= field[y][x] * 0.9;
    return s;
  }

  // Value of striking f from tile pos; opt carries Sweep/Aimed-like multipliers (unused by raiders today).
  function hitValue(S, u, f, pos) {
    var c = R.calc(S, u, f, { x: pos.x, y: pos.y }), s = c.dmg * 1.4 + (c.kill ? 16 : 0) + (1 - c.after / f.max) * 7;
    if (f.k === 'monk') s += 5; else if (f.k === 'scout') s += 2;
    if (u.k === 'wolf' && f.def <= 2) s += 3;
    if (u.k === 'brute') {
      var p = R.pushPlan(S, f, Math.sign(f.x - pos.x), Math.sign(f.y - pos.y));
      if (p.kind === 'fall') s += 26;
      else if (p.kind === 'bump') s += p.other ? (p.other.side === u.side ? -3 : 4) : 4;
    }
    return s;
  }

  function wallValue(S, u, t) {
    var s = 0;
    R.alive(S, 'w').forEach(function (w) { var d = Math.abs(w.x - t.x) + Math.abs(w.y - t.y); if (d === 1) s += 2.5; else if (d === 2) s += 1; });
    R.friends(S, u).forEach(function (f) { if (Math.abs(f.x - t.x) + Math.abs(f.y - t.y) === 1) s -= 3; });
    return s;
  }

  // Best action from tile (x,y): {s, act}. act.type: attack | special.
  function bestAction(S, u, x, y) {
    var best = { s: 0, act: null };
    function offer(s, act) { if (s > best.s) best = { s: s, act: act }; }
    R.targetsFrom(S, u, x, y).forEach(function (f) { offer(hitValue(S, u, f, { x: x, y: y }), { type: 'attack', tx: f.x, ty: f.y }); });
    if (u.k === 'howler') {
      var n = R.friends(S, u).filter(function (f) { return f !== u && Math.abs(f.x - x) + Math.abs(f.y - y) <= 3 && f.st.rally === 0; }).length;
      if (n >= 2) offer(n * 4.5, { type: 'special', tx: u.x, ty: u.y });
    } else if (u.k === 'icewright' && S.walls.length < 4) {
      for (var ty = 0; ty < BP.H; ty++) for (var tx = 0; tx < BP.W; tx++) {
        var d = Math.abs(tx - x) + Math.abs(ty - y), T = R.terr(S, tx, ty);
        if (d < 1 || d > 4 || T.block || T.hole || T.slide || R.unitAt(S, tx, ty) || R.wallAt(S, tx, ty) || R.bellAt(S, tx, ty)) continue;
        offer(wallValue(S, u, { x: tx, y: ty }) + 0.5, { type: 'special', tx: tx, ty: ty });
      }
    } else if (u.boss) {
      var kids = R.alive(S, 'e').filter(function (k) { return k.sum; }).length;
      if (S.phase === 1 && kids < 2 && S.round % 2 === 1 && R.freeAround(S, u).length) offer(30, { type: 'special', tx: u.x, ty: u.y });
      if (S.phase === 2 && S.round % 2 === 0) offer(30, { type: 'special', tx: u.x, ty: u.y });
    }
    return best;
  }

  A.plan = function (S, u) {
    var field = distField(S), best = null;
    R.moves(S, u).forEach(function (n) {
      var act = bestAction(S, u, n.x, n.y), s = posScore(S, u, n.x, n.y, field) + act.s * 1.6;
      if (!act.act && n.c === 0 && !n.path.length) s -= 0.2;
      if (!best || s > best.s) best = { s: s, x: n.x, y: n.y, path: n.path, act: act.act };
    });
    return best && { move: best.path.length ? { x: best.x, y: best.y } : null, act: best.act, score: best.s };
  };

  // Run a plan straight through the rules (used by the headless sim; the game animates the same calls).
  A.exec = function (S, u, plan) {
    if (plan && plan.move) R.doMove(S, u, plan.move.x, plan.move.y);
    if (plan && plan.act && !S.over) {
      if (plan.act.type === 'attack') R.doAttack(S, u, R.unitAt(S, plan.act.tx, plan.act.ty));
      else R.special(S, u, plan.act.tx, plan.act.ty);
    }
    R.endTurn(S);
  };
})(window.BP);

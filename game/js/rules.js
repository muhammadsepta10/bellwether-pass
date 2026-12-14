// rules.js - the whole battle engine: grid, pathfinding with ice slides, damage forecasts, pushes, bells,
// turn order and win checks. Pure state in, events out: render.js animates S.ev, ai.js and the sim reuse it.
(function (BP) {
  'use strict';
  var R = (BP.Rules = {});
  var RU = BP.RULE;
  var D4 = [[1, 0], [-1, 0], [0, 1], [0, -1]];
  var K = function (x, y) { return x + ',' + y; };

  // ---------- small helpers ----------
  R.K = K;
  R.D4 = D4;
  R.inb = function (x, y) { return x >= 0 && y >= 0 && x < BP.W && y < BP.H; };
  R.dist = function (a, b) { return Math.abs(a.x - b.x) + Math.abs(a.y - b.y); };
  R.code = function (S, x, y) { return S.frost[K(x, y)] > 0 ? 'i' : S.tiles[y][x]; };
  R.terr = function (S, x, y) { return BP.TERRAIN[R.code(S, x, y)]; };
  R.elev = function (S, x, y) { var e = R.terr(S, x, y).elev; return e === 1 ? 1 : 0; };
  R.unit = function (S, id) { for (var i = 0; i < S.units.length; i++) if (S.units[i].id === id) return S.units[i]; return null; };
  R.unitAt = function (S, x, y) { for (var i = 0; i < S.units.length; i++) { var u = S.units[i]; if (!u.dead && u.x === x && u.y === y) return u; } return null; };
  R.wallAt = function (S, x, y) { for (var i = 0; i < S.walls.length; i++) if (S.walls[i].x === x && S.walls[i].y === y) return S.walls[i]; return null; };
  R.bellAt = function (S, x, y) { for (var i = 0; i < S.bells.length; i++) if (S.bells[i].x === x && S.bells[i].y === y) return S.bells[i]; return null; };
  R.alive = function (S, side) { return S.units.filter(function (u) { return !u.dead && (!side || u.side === side); }); };
  R.foes = function (S, u) { return R.alive(S, u.side === 'w' ? 'e' : 'w'); };
  R.friends = function (S, u) { return R.alive(S, u.side); };
  R.active = function (S) { return R.unit(S, S.active); };
  R.clone = function (S) { return structuredClone(S); };

  function rand(S) {
    S.rng = (S.rng + 0x6d2b79f5) >>> 0;
    var t = S.rng;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  }
  R.rand = rand;
  function ev(S, e) { S.ev.push(e); return e; }
  function say(S, s) { S.log.push(s); if (S.log.length > 60) S.log.shift(); ev(S, { t: 'log', s: s }); }
  R.say = say;

  // ---------- setup ----------
  function addUnit(S, kind, x, y) {
    var b = BP.UNITS[kind];
    var u = { id: S.nextId++, k: kind, side: b.side, x: x, y: y, hp: b.hp, max: b.hp, atk: b.atk, def: b.def, mov: b.mov, rmin: b.rng[0], rmax: b.rng[1], spd: b.spd, crit: b.crit || RU.crit, boss: !!b.boss, dead: false, st: { defend: 0, guard: 0, rally: 0, waited: false } };
    S.units.push(u);
    return u;
  }
  R.addUnit = addUnit;

  R.newBattle = function (mi, seed) {
    var M = BP.MAPS[mi];
    var S = { map: mi, seed: seed, rng: (seed * 2654435761) >>> 0, round: 0, tiles: M.rows.map(function (r) { return r.split(''); }), frost: {}, walls: [], bells: M.bells.map(function (b) { return { x: b[0], y: b[1], cd: 0 }; }), units: [], order: [], cur: 0, active: 0, tp: null, ev: [], log: [], nextId: 1, over: null, phase: 1,
      stats: { turns: 0, dmg: 0, taken: 0, routed: 0, lost: 0, by: {} } };
    ['shield', 'halberd', 'scout', 'monk', 'ram'].forEach(function (k) { var p = M.wardens[k]; addUnit(S, k, p[0], p[1]); });
    M.enemies.forEach(function (e) { addUnit(S, e[0], e[1], e[2]); });
    S.units.forEach(function (u) { S.stats.by[u.id] = { dmg: 0, kills: 0, heal: 0 }; });
    say(S, 'Battle: ' + M.name + '. ' + M.objective);
    newRound(S);
    return S;
  };

  // ---------- turn order ----------
  function sortedOrder(S) {
    return R.alive(S).sort(function (a, b) { return b.spd - a.spd || (a.side === b.side ? a.id - b.id : (a.side === 'w' ? -1 : 1)); }).map(function (u) { return u.id; });
  }
  function newRound(S) {
    S.round++;
    if (S.round > 1) {
      S.bells.forEach(function (b) { if (b.cd > 0) b.cd--; });
      S.walls.forEach(function (w) { w.t--; });
      S.walls = S.walls.filter(function (w) { if (w.t > 0) return true; ev(S, { t: 'wallbreak', x: w.x, y: w.y }); return false; });
      Object.keys(S.frost).forEach(function (k) { S.frost[k]--; if (S.frost[k] <= 0) delete S.frost[k]; });
      S.units.forEach(function (u) { if (u.st.rally > 0) u.st.rally--; u.st.waited = false; });
    }
    S.order = sortedOrder(S);
    S.cur = 0;
    ev(S, { t: 'round', n: S.round });
    beginTurn(S);
  }
  function beginTurn(S) {
    while (S.cur < S.order.length && R.unit(S, S.order[S.cur]).dead) S.cur++;
    if (S.cur >= S.order.length) return newRound(S);
    var u = R.unit(S, S.order[S.cur]);
    S.active = u.id;
    u.st.defend = 0;
    S.units.forEach(function (g) { if (g.st.guard === u.id) g.st.guard = 0; });
    S.tp = { id: u.id, moved: false, acted: false, sx: u.x, sy: u.y };
    ev(S, { t: 'turn', id: u.id });
  }
  R.endTurn = function (S) {
    if (S.over) return;
    S.stats.turns++;
    S.cur++;
    beginTurn(S);
  };
  // Units still to act this round, then the next round's order (for the initiative bar).
  R.upcoming = function (S) {
    var now = S.order.slice(S.cur).filter(function (id) { return !R.unit(S, id).dead; });
    return { now: now, next: sortedOrder(S) };
  };

  // ---------- movement ----------
  R.passable = function (S, u, x, y) {
    if (!R.inb(x, y)) return false;
    var T = R.terr(S, x, y);
    if (T.block || T.hole || R.wallAt(S, x, y) || R.bellAt(S, x, y)) return false;
    var o = R.unitAt(S, x, y);
    return !o || o.side === u.side;
  };
  // Dijkstra over stopping tiles; stepping onto ice slides on until something stops the unit.
  R.reach = function (S, u, maxc) {
    var best = {}, open = [], s = { x: u.x, y: u.y, c: 0, path: [] };
    best[K(u.x, u.y)] = s;
    open.push(s);
    if (maxc == null) maxc = u.mov;
    while (open.length) {
      var bi = 0, i;
      for (i = 1; i < open.length; i++) if (open[i].c < open[bi].c) bi = i;
      var n = open.splice(bi, 1)[0];
      if (n.c > best[K(n.x, n.y)].c) continue;
      for (var di = 0; di < 4; di++) {
        var d = D4[di], nx = n.x + d[0], ny = n.y + d[1];
        if (!R.passable(S, u, nx, ny)) continue;
        var T = R.terr(S, nx, ny), step = T.cost;
        if (T.climb && R.elev(S, nx, ny) > R.elev(S, n.x, n.y)) step += T.climb;
        var c = n.c + step;
        if (c > maxc || (T.slide && R.unitAt(S, nx, ny))) continue;
        var path = n.path.concat([{ x: nx, y: ny }]), ex = nx, ey = ny, fall = false;
        if (T.slide) {
          for (;;) {
            var sx = ex + d[0], sy = ey + d[1];
            if (!R.inb(sx, sy)) break;
            var ST = R.terr(S, sx, sy);
            if (ST.hole) { fall = true; break; }
            if (!ST.slide || !R.passable(S, u, sx, sy) || R.unitAt(S, sx, sy)) break;
            ex = sx; ey = sy;
            path.push({ x: ex, y: ey });
          }
        }
        if (fall) continue;
        var old = best[K(ex, ey)];
        if (old && old.c <= c) continue;
        var node = { x: ex, y: ey, c: c, path: path };
        best[K(ex, ey)] = node;
        open.push(node);
      }
    }
    return best;
  };
  // Tiles the unit may stop on (not occupied by another unit).
  R.moves = function (S, u) {
    var r = R.reach(S, u), out = [];
    Object.keys(r).forEach(function (k) {
      var n = r[k], o = R.unitAt(S, n.x, n.y);
      if (!o || o === u) out.push(n);
    });
    return out;
  };

  // ---------- attack geometry ----------
  R.range = function (S, u, x, y) { return [u.rmin, u.rmax + (u.rmax > 1 && R.elev(S, x, y) > 0 ? 1 : 0)]; };
  R.inRange = function (S, u, x, y, tx, ty) {
    var r = R.range(S, u, x, y), d = Math.abs(x - tx) + Math.abs(y - ty);
    return d >= r[0] && d <= r[1];
  };
  R.attackTiles = function (S, u, x, y) {
    var out = [];
    for (var ty = 0; ty < BP.H; ty++) for (var tx = 0; tx < BP.W; tx++) if (R.inRange(S, u, x, y, tx, ty)) out.push({ x: tx, y: ty });
    return out;
  };
  R.targetsFrom = function (S, u, x, y) {
    return R.foes(S, u).filter(function (f) { return R.inRange(S, u, x, y, f.x, f.y); });
  };

  // ---------- damage ----------
  // The forecast: every modifier is listed so the panel can say exactly why the number is what it is.
  R.calc = function (S, a, d, o) {
    o = o || {};
    var ax = o.x == null ? a.x : o.x, ay = o.y == null ? a.y : o.y;
    var mods = [], atk = a.atk, def = d.def, T = R.terr(S, d.x, d.y);
    if (a.st.rally > 0) { atk += RU.rally; mods.push({ l: 'Rallied', v: '+' + RU.rally }); }
    if (R.elev(S, ax, ay) > R.elev(S, d.x, d.y)) { atk += RU.high; mods.push({ l: 'High ground', v: '+' + RU.high }); }
    if (o.bonus) { atk += o.bonus; mods.push({ l: 'Charge', v: '+' + o.bonus }); }
    if (T.def > 0) { def += T.def; mods.push({ l: 'Cover', v: '-' + T.def }); }
    if (T.def < 0) { def += T.def; mods.push({ l: 'Cliff edge', v: '+' + -T.def }); }
    if (d.st.defend) { def += RU.defend; mods.push({ l: 'Braced', v: '-' + RU.defend }); }
    var dmg = Math.max(1, atk - def);
    if (o.mult) { dmg = Math.max(1, Math.floor(dmg * o.mult)); mods.push({ l: o.label || 'Power', v: 'x' + o.mult }); }
    var g = d.st.guard ? R.unit(S, d.st.guard) : null;
    if (g && !g.dead) { dmg = Math.max(1, dmg - RU.guard); mods.push({ l: 'Guarded', v: '-' + RU.guard }); }
    var cd = Math.floor(dmg * RU.critMult);
    return { dmg: dmg, crit: a.crit, critDmg: cd, mods: mods, hp: d.hp, after: Math.max(0, d.hp - dmg), kill: dmg >= d.hp, killCrit: cd >= d.hp };
  };

  function credit(S) { var a = S.tp && R.unit(S, S.tp.id); return a; }
  function hurt(S, u, n, how) {
    if (u.dead) return;
    u.hp = Math.max(0, u.hp - n);
    var a = credit(S);
    if (u.side === 'e') { S.stats.dmg += n; if (a && a.side === 'w') S.stats.by[a.id].dmg += n; } else S.stats.taken += n;
    if (u.boss && S.phase === 1 && u.hp > 0 && u.hp <= u.max / 2) { S.phase = 2; ev(S, { t: 'phase' }); say(S, 'The Matriarch roars: the ice sheet shudders!'); }
    if (u.hp <= 0) die(S, u, how);
  }
  function die(S, u, how) {
    if (u.dead) return;
    u.dead = true; u.hp = 0;
    var a = credit(S);
    if (u.side === 'e') { S.stats.routed++; if (a && a.side === 'w') S.stats.by[a.id].kills++; } else S.stats.lost++;
    ev(S, { t: 'die', id: u.id, how: how || 'falls' });
    say(S, BP.UNITS[u.k].name + ' ' + (how === 'is routed' && u.side === 'w' ? 'is down' : how || 'falls') + '.');
    R.check(S);
  }
  R.check = function (S) {
    if (S.over) return S.over;
    var wardens = R.alive(S, 'w').length, raiders = R.alive(S, 'e');
    var bossDown = S.map === 2 && !raiders.some(function (e) { return e.boss; });
    if (!wardens) S.over = 'lose';
    else if (!raiders.length || bossDown) S.over = 'win';
    if (S.over) ev(S, { t: 'end', result: S.over });
    return S.over;
  };

  // ---------- pushes (bells, slams, charges) ----------
  // Pure: where would a shove of u by (dx,dy) end? kind: move | bump | fall.
  R.pushPlan = function (S, u, dx, dy) {
    var x = u.x + dx, y = u.y + dy;
    if (u.boss) return { kind: 'rooted', path: [], dir: [dx, dy] };
    if (!R.inb(x, y)) return { kind: 'bump', path: [], what: 'the cliff wall', dir: [dx, dy] };
    var T = R.terr(S, x, y);
    if (T.hole) return { kind: 'fall', path: [{ x: x, y: y }], dir: [dx, dy] };
    var o = R.unitAt(S, x, y), w = R.wallAt(S, x, y);
    if (T.block) return { kind: 'bump', path: [], what: 'rock', dir: [dx, dy] };
    if (R.bellAt(S, x, y)) return { kind: 'bump', path: [], what: 'a bell', dir: [dx, dy] };
    if (w) return { kind: 'bump', path: [], what: 'an ice wall', wall: w, dir: [dx, dy] };
    if (o) return { kind: 'bump', path: [], what: BP.UNITS[o.k].name, other: o, dir: [dx, dy] };
    var path = [{ x: x, y: y }], kind = 'move';
    if (T.slide) {
      for (;;) {
        var e = path[path.length - 1], sx = e.x + dx, sy = e.y + dy;
        if (!R.inb(sx, sy)) break;
        var ST = R.terr(S, sx, sy);
        if (ST.hole) { path.push({ x: sx, y: sy }); kind = 'fall'; break; }
        if (ST.block || !ST.slide || R.unitAt(S, sx, sy) || R.wallAt(S, sx, sy) || R.bellAt(S, sx, sy)) break;
        path.push({ x: sx, y: sy });
      }
    }
    return { kind: kind, path: path, dir: [dx, dy] };
  };
  function pushUnit(S, u, dx, dy) {
    var p = R.pushPlan(S, u, dx, dy);
    if (p.kind === 'rooted') {
      ev(S, { t: 'text', x: u.x, y: u.y, s: 'UNSHAKEN', c: '#ffd27a' });
      return p;
    }
    if (p.kind === 'bump') {
      ev(S, { t: 'push', id: u.id, path: [], kind: 'bump', dir: p.dir, n: RU.collide });
      if (p.wall) { S.walls.splice(S.walls.indexOf(p.wall), 1); ev(S, { t: 'wallbreak', x: p.wall.x, y: p.wall.y }); }
      say(S, BP.UNITS[u.k].name + ' is slammed into ' + p.what + ' for ' + RU.collide + '.');
      hurt(S, u, RU.collide, 'is crushed');
      if (p.other && !p.other.dead) { ev(S, { t: 'hit', id: p.other.id, n: RU.collideOther, crit: false, hp: Math.max(0, p.other.hp - RU.collideOther) }); hurt(S, p.other, RU.collideOther, 'is crushed'); }
      return p;
    }
    var last = p.path[p.path.length - 1];
    ev(S, { t: 'push', id: u.id, path: p.path, kind: p.kind, dir: p.dir, n: 0 });
    if (p.kind === 'fall') { u.x = last.x; u.y = last.y; die(S, u, 'plunges into the chasm'); } else { u.x = last.x; u.y = last.y; }
    return p;
  }
  R.pushUnit = pushUnit;

  // ---------- bells ----------
  R.ringable = function (S, u, x, y) {
    if (u.side !== 'w') return [];
    if (x == null) { x = u.x; y = u.y; }
    var reach = u.k === 'monk' ? 2 : 1;
    var out = [];
    S.bells.forEach(function (b, i) { if (b.cd === 0 && Math.abs(b.x - x) + Math.abs(b.y - y) <= reach) out.push(i); });
    return out;
  };
  R.bellTargets = function (S, i) {
    var b = S.bells[i];
    return R.alive(S, 'e').filter(function (u) { return Math.abs(u.x - b.x) + Math.abs(u.y - b.y) <= RU.bellRadius; })
      .sort(function (p, q) { return (Math.abs(q.x - b.x) + Math.abs(q.y - b.y)) - (Math.abs(p.x - b.x) + Math.abs(p.y - b.y)); });
  };
  function awayDir(b, u) {
    var dx = u.x - b.x, dy = u.y - b.y;
    return Math.abs(dx) > Math.abs(dy) ? [Math.sign(dx), 0] : [0, Math.sign(dy) || 1];
  }
  R.awayDir = awayDir;
  function ringApply(S, i) {
    var b = S.bells[i];
    b.cd = RU.bellCd;
    ev(S, { t: 'ring', x: b.x, y: b.y, i: i });
    var hit = R.bellTargets(S, i);
    say(S, 'The bell tolls! ' + (hit.length ? hit.length + ' raider(s) driven back.' : 'No raider in reach.'));
    hit.forEach(function (u) {
      if (u.dead) return;
      var d = awayDir(b, u);
      if (u.boss) { ev(S, { t: 'hit', id: u.id, n: 2, crit: false, hp: Math.max(0, u.hp - 2) }); hurt(S, u, 2, 'falls'); ev(S, { t: 'text', x: u.x, y: u.y - 1, s: 'UNSHAKEN', c: '#ffd27a' }); return; }
      pushUnit(S, u, d[0], d[1]);
    });
  }
  // What a ring would do, without doing it: [{id, from, to, kind}] for the push arrows.
  R.planRing = function (S, i) {
    var C = R.clone(S), before = {};
    C.ev = [];
    C.units.forEach(function (u) { before[u.id] = { x: u.x, y: u.y, hp: u.hp }; });
    C.tp = C.tp || { id: 0 };
    ringApply(C, i);
    var out = [];
    C.ev.forEach(function (e) {
      if (e.t !== 'push') return;
      var f = before[e.id], last = e.path.length ? e.path[e.path.length - 1] : f;
      out.push({ id: e.id, from: { x: f.x, y: f.y }, to: { x: last.x, y: last.y }, kind: e.kind, dir: e.dir, n: e.n, path: e.path });
    });
    return out;
  };

  // ---------- actions ----------
  R.doMove = function (S, u, x, y) {
    if (S.tp.moved || S.tp.acted) return false;
    var n = R.reach(S, u)[K(x, y)];
    if (!n || (R.unitAt(S, x, y) && (x !== u.x || y !== u.y))) return false;
    S.tp.moved = true;
    if (!n.path.length) return true;
    u.x = n.path[n.path.length - 1].x; u.y = n.path[n.path.length - 1].y;
    if (u.side === 'e') say(S, BP.UNITS[u.k].name + ' advances ' + n.path.length + ' tile' + (n.path.length > 1 ? 's' : '') + '.');
    ev(S, { t: 'move', id: u.id, path: n.path });
    return true;
  };

  function strike(S, a, d, o) {
    o = o || {};
    var f = R.calc(S, a, d, o), crit = rand(S) * 100 < a.crit, n = crit ? f.critDmg : f.dmg;
    var why = f.mods.map(function (m) { return m.l + ' ' + m.v; }).join(', ');
    say(S, BP.UNITS[a.k].name + ' hits ' + BP.UNITS[d.k].name + ' for ' + n + (crit ? ' (CRIT)' : '') + (why ? ' [' + why + ']' : '') + '.');
    ev(S, { t: 'atk', id: a.id, tx: d.x, ty: d.y, ranged: a.rmax > 1 && !o.melee });
    ev(S, { t: 'hit', id: d.id, n: n, crit: crit, hp: Math.max(0, d.hp - n), mods: f.mods });
    hurt(S, d, n, 'is routed');
    return n;
  }

  function finish(S, u) { S.tp.acted = true; R.check(S); }

  R.doAttack = function (S, a, d) {
    if (S.tp.acted || !R.inRange(S, a, a.x, a.y, d.x, d.y) || d.side === a.side) return false;
    strike(S, a, d);
    if (a.k === 'brute' && !d.dead) { var dx = Math.sign(d.x - a.x), dy = Math.sign(d.y - a.y); if (dx && dy) dy = 0; pushUnit(S, d, dx, dy); }
    finish(S, a);
    return true;
  };

  R.ring = function (S, u, i) {
    if (S.tp.acted || R.ringable(S, u).indexOf(i) < 0) return false;
    say(S, BP.UNITS[u.k].name + ' rings the bell.');
    ringApply(S, i);
    finish(S, u);
    return true;
  };

  // Every special returns the list of legal targets as {x,y} (or null when it needs no target).
  R.specialTargets = function (S, u) {
    var out = [];
    if (S.tp.acted) return out;
    var all = R.alive(S);
    if (u.k === 'shield') return R.friends(S, u).filter(function (f) { return f !== u && R.dist(f, u) === 1 && f.st.guard !== u.id; });
    if (u.k === 'halberd') return R.foes(S, u).filter(function (f) { return R.dist(f, u) === 1; });
    if (u.k === 'scout') return S.tp.moved ? [] : R.targetsFrom(S, u, u.x, u.y);
    if (u.k === 'monk') return R.friends(S, u).filter(function (f) { return R.dist(f, u) <= 2 && f.hp < f.max; });
    if (u.k === 'ram') return S.tp.moved ? [] : R.chargeOptions(S, u).map(function (o) { return o.target; });
    if (u.k === 'howler') return R.friends(S, u).filter(function (f) { return f !== u && R.dist(f, u) <= 3 && f.st.rally === 0; }).length ? [u] : [];
    if (u.k === 'icewright') {
      for (var y = 0; y < BP.H; y++) for (var x = 0; x < BP.W; x++) {
        var d = Math.abs(x - u.x) + Math.abs(y - u.y), T = R.terr(S, x, y);
        if (d >= 1 && d <= 4 && !T.block && !T.hole && !T.slide && !R.unitAt(S, x, y) && !R.wallAt(S, x, y) && !R.bellAt(S, x, y) && S.walls.length < 4) out.push({ x: x, y: y });
      }
      return out;
    }
    if (u.boss) {
      var kids = all.filter(function (k) { return k.sum && !k.dead; }).length;
      return S.phase === 1 ? (kids < 3 && R.freeAround(S, u).length ? [u] : []) : [u];
    }
    return out;
  };
  R.freeAround = function (S, u) {
    return D4.map(function (d) { return { x: u.x + d[0], y: u.y + d[1] }; }).filter(function (p) { return R.inb(p.x, p.y) && R.passable(S, { side: 'x' }, p.x, p.y) && !R.unitAt(S, p.x, p.y) && !R.terr(S, p.x, p.y).slide; });
  };
  // Straight-line charges for the Ram Rider: stop next to a foe 2..mov tiles away over clear ground.
  R.chargeOptions = function (S, u) {
    var out = [];
    D4.forEach(function (d) {
      for (var n = 1; n <= u.mov; n++) {
        var x = u.x + d[0] * n, y = u.y + d[1] * n;
        if (!R.inb(x, y)) break;
        var o = R.unitAt(S, x, y);
        if (o) { if (o.side !== u.side && n >= 3) out.push({ target: o, to: { x: x - d[0], y: y - d[1] }, n: n - 1, dir: d }); break; }
        if (!R.passable(S, u, x, y) || R.terr(S, x, y).slide) break;
      }
    });
    return out;
  };

  R.special = function (S, u, tx, ty) {
    if (S.tp.acted) return false;
    var tg = R.specialTargets(S, u), t = R.unitAt(S, tx, ty), name = BP.UNITS[u.k].name;
    if (u.k === 'shield') {
      if (!t || tg.indexOf(t) < 0) return false;
      t.st.guard = u.id;
      ev(S, { t: 'guard', id: t.id, by: u.id });
      say(S, name + ' guards ' + BP.UNITS[t.k].name + ': -' + RU.guard + ' damage.');
    } else if (u.k === 'halberd') {
      if (!tg.length) return false;
      ev(S, { t: 'text', x: u.x, y: u.y, s: 'SWEEP', c: '#ffd27a' });
      tg.forEach(function (f) { if (!f.dead) strike(S, u, f, { mult: 0.75, label: 'Sweep', melee: true }); });
    } else if (u.k === 'scout') {
      if (!t || tg.indexOf(t) < 0) return false;
      strike(S, u, t, { mult: 1.5, label: 'Aimed shot' });
    } else if (u.k === 'monk') {
      if (!t || tg.indexOf(t) < 0) return false;
      var h = Math.min(RU.mend, t.max - t.hp);
      t.hp += h;
      S.stats.by[u.id].heal += h;
      ev(S, { t: 'heal', id: u.id, to: t.id, n: h, hp: t.hp });
      say(S, name + ' mends ' + BP.UNITS[t.k].name + ' for ' + h + '.');
    } else if (u.k === 'ram') {
      var opt = R.chargeOptions(S, u).filter(function (o) { return o.target === t; })[0];
      if (!opt || S.tp.moved) return false;
      var path = [];
      for (var i = 1; i <= opt.n; i++) path.push({ x: u.x + opt.dir[0] * i, y: u.y + opt.dir[1] * i });
      u.x = opt.to.x; u.y = opt.to.y;
      ev(S, { t: 'move', id: u.id, path: path, fast: true });
      strike(S, u, t, { bonus: opt.n - 1, melee: true });
      if (!t.dead) pushUnit(S, t, opt.dir[0], opt.dir[1]);
    } else if (u.k === 'howler') {
      if (!tg.length) return false;
      var ids = [];
      R.friends(S, u).forEach(function (f) { if (R.dist(f, u) <= 3) { f.st.rally = 2; ids.push(f.id); } });
      ev(S, { t: 'buff', ids: ids, x: u.x, y: u.y });
      say(S, 'The Howler howls: raiders rally (+' + RU.rally + ' ATK).');
    } else if (u.k === 'icewright') {
      if (!tg.some(function (p) { return p.x === tx && p.y === ty; })) return false;
      S.walls.push({ x: tx, y: ty, t: RU.wallLife });
      ev(S, { t: 'wall', x: tx, y: ty });
      say(S, 'The Icewright raises an ice wall.');
    } else if (u.boss) {
      if (!tg.length) return false;
      if (S.phase === 1) summon(S, u); else freeze(S, u);
    } else return false;
    finish(S, u);
    return true;
  };

  function summon(S, u) {
    var spots = R.freeAround(S, u);
    if (!spots.length) return;
    var p = spots[Math.floor(rand(S) * spots.length)], k = addUnit(S, 'gnawer', p.x, p.y);
    k.sum = true;
    S.stats.by[k.id] = { dmg: 0, kills: 0, heal: 0 };
    S.order.push(k.id);
    ev(S, { t: 'summon', id: k.id });
    say(S, 'The Matriarch calls a Gnawer from the snow.');
  }
  function freeze(S, u) {
    var ws = R.alive(S, 'w'), cand = [];
    for (var y = 0; y < BP.H; y++) for (var x = 0; x < BP.W; x++) {
      var c = S.tiles[y][x];
      if (c === 'r' || c === 'c' || c === 'L' || c === 'i' || S.frost[K(x, y)]) continue;
      var near = ws.filter(function (w) { return Math.abs(w.x - x) + Math.abs(w.y - y) <= 2; }).length;
      var rim = R.D4.some(function (d) { return R.inb(x + d[0], y + d[1]) && R.terr(S, x + d[0], y + d[1]).hole; }) ? 2 : 0;
      if (near || rim) cand.push({ x: x, y: y, s: near * 3 + rim + rand(S) });
    }
    cand.sort(function (a, b) { return b.s - a.s; });
    var tiles = cand.slice(0, 7).map(function (p) { S.frost[K(p.x, p.y)] = RU.frostLife; return { x: p.x, y: p.y }; });
    ev(S, { t: 'frost', tiles: tiles });
    say(S, 'The Matriarch freezes the ground around the Wardens.');
  }

  // Wait: act later this round (once), braced. A second Wait just braces and ends the turn.
  R.canWait = function (S, u) { return !S.tp.acted && !S.tp.moved && !u.st.waited; };
  R.wait = function (S, u) {
    if (S.tp.acted) return false;
    u.st.defend = 1;
    ev(S, { t: 'text', x: u.x, y: u.y, s: 'BRACED', c: '#9fd8ff' });
    if (R.canWait(S, u)) {
      u.st.waited = true;
      S.order.splice(S.cur, 1);
      S.order.push(u.id);
      say(S, BP.UNITS[u.k].name + ' waits and braces (acts later).');
      beginTurn(S);
    } else {
      say(S, BP.UNITS[u.k].name + ' braces.');
      R.endTurn(S);
    }
    return true;
  };

  // ---------- undo ----------
  R.snapshot = function (S) { var e = S.ev; S.ev = []; var c = structuredClone(S); S.ev = e; return c; };
  R.restore = function (S, snap) { var c = structuredClone(snap); Object.keys(c).forEach(function (k) { S[k] = c[k]; }); S.ev = []; };

  R.mvp = function (S) {
    var best = null, bs = -1;
    S.units.forEach(function (u) {
      if (u.side !== 'w') return;
      var b = S.stats.by[u.id], s = b.dmg + b.kills * 8 + b.heal;
      if (s > bs) { bs = s; best = u; }
    });
    return best;
  };
})(window.BP);

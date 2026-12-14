// Headless play-test: runs rules.js and ai.js (the exact browser files) in a Node vm and plays every battle
// over many seeds with three player policies. Checks: nothing throws, nothing stalls, each battle can be won
// AND lost, and a sensible player wins most of the time.   usage: node tools/sim.mjs [seeds=200] [-v]
import { readFileSync } from 'node:fs';
import vm from 'node:vm';

const dir = new URL('../game/js/', import.meta.url);
const ctx = vm.createContext({ console, structuredClone, Math });
ctx.window = ctx;
for (const f of ['data.js', 'rules.js', 'ai.js']) vm.runInContext(readFileSync(new URL(f, dir), 'utf8'), ctx, { filename: f });
const BP = ctx.BP, R = BP.Rules, A = BP.AI;
const SEEDS = Number(process.argv[2]) || 200;
const VERBOSE = process.argv.includes('-v');
const MAX_ROUNDS = 40;

// ---- player policies: each returns a plan {move, act} for the active Warden ----
function smartPlan(S, u) {
  const ringVal = {};
  S.bells.forEach((b, i) => {
    if (b.cd !== 0) return;
    let v = 0;
    for (const p of R.planRing(S, i)) v += p.kind === 'fall' ? 22 : p.kind === 'bump' ? 4 : 1.5;
    ringVal[i] = v;
  });
  const foes = R.foes(S, u);
  const ox = u.x, oy = u.y, om = S.tp.moved;
  let best = null;
  for (const n of R.moves(S, u)) {
    const T = R.terr(S, n.x, n.y);
    let pen = 0;
    for (const f of foes) if (R.dist(f, n) <= f.mov + f.rmax) pen += Math.min(1, Math.max(1, f.atk - u.def - T.def) / u.hp) * (S.round >= 4 ? 3 : 5);
    let near = 99;
    for (const f of foes) near = Math.min(near, R.dist(f, n));
    const opts = [{ s: -near * (S.round >= 4 ? 0.6 : 0.05) - (S.round < 4 ? 0 : 0), act: null }];
    for (const f of R.targetsFrom(S, u, n.x, n.y)) {
      const c = R.calc(S, u, f, { x: n.x, y: n.y });
      opts.push({ s: c.dmg * 1.4 + (c.kill ? 14 : 0) + (1 - c.after / f.max) * 5, act: { type: 'attack', tx: f.x, ty: f.y } });
    }
    for (const i of R.ringable(S, u, n.x, n.y)) if (ringVal[i] > 3) opts.push({ s: ringVal[i], act: { type: 'ring', i } });
    u.x = n.x; u.y = n.y; S.tp.moved = om || n.x !== ox || n.y !== oy;
    const tg = R.specialTargets(S, u);
    if (tg.length) {
      if (u.k === 'shield') opts.push({ s: 2.5, act: { type: 'special', tx: tg[0].x, ty: tg[0].y } });
      if (u.k === 'halberd') {
        let v = 0;
        for (const f of tg) { const c = R.calc(S, u, f, { mult: 0.75 }); v += c.dmg * 1.4 + (c.kill ? 14 : 0); }
        opts.push({ s: v, act: { type: 'special', tx: tg[0].x, ty: tg[0].y } });
      }
      if (u.k === 'scout') for (const f of tg) { const c = R.calc(S, u, f, { x: n.x, y: n.y, mult: 1.5 }); opts.push({ s: c.dmg * 1.4 + (c.kill ? 14 : 0) + (1 - c.after / f.max) * 5, act: { type: 'special', tx: f.x, ty: f.y } }); }
      if (u.k === 'monk') for (const f of tg) opts.push({ s: Math.min(8, f.max - f.hp) * 1.3 + (f.hp / f.max < 0.4 ? 6 : 0), act: { type: 'special', tx: f.x, ty: f.y } });
      if (u.k === 'ram') for (const o of R.chargeOptions(S, u)) {
        const c = R.calc(S, u, o.target, { x: o.to.x, y: o.to.y, bonus: o.n - 1 }), p = R.pushPlan(S, o.target, o.dir[0], o.dir[1]);
        opts.push({ s: c.dmg * 1.4 + (c.kill ? 14 : 0) + (p.kind === 'fall' ? 22 : 0), act: { type: 'special', tx: o.target.x, ty: o.target.y } });
      }
    }
    u.x = ox; u.y = oy; S.tp.moved = om;
    for (const o of opts) {
      const s = o.s - pen;
      if (!best || s > best.s) best = { s, move: n.path.length ? { x: n.x, y: n.y } : null, act: o.act };
    }
  }
  return best;
}
const dumbPlan = (S, u, rng) => {
  const ms = R.moves(S, u), n = ms[Math.floor(rng() * ms.length)];
  const foes = R.targetsFrom(S, u, n.x, n.y);
  return { move: n.path.length ? { x: n.x, y: n.y } : null, act: foes.length && rng() < 0.7 ? { type: 'attack', tx: foes[0].x, ty: foes[0].y } : null };
};
const idlePlan = () => ({ move: null, act: null });
const casualPlan = (S, u, rng) => (rng() < 0.3 ? dumbPlan(S, u, rng) : smartPlan(S, u));

function exec(S, u, plan) {
  if (plan && plan.move) R.doMove(S, u, plan.move.x, plan.move.y);
  const a = plan && plan.act;
  if (a && !S.over) {
    if (a.type === 'attack') R.doAttack(S, u, R.unitAt(S, a.tx, a.ty));
    else if (a.type === 'ring') R.ring(S, u, a.i);
    else R.special(S, u, a.tx, a.ty);
  }
  if (!S.over) R.endTurn(S);
}

function mulberry(a) { return () => { a |= 0; a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }

function play(map, seed, policy) {
  const S = R.newBattle(map, seed), rng = mulberry(seed * 7 + 1);
  let steps = 0;
  while (!S.over && S.round <= MAX_ROUNDS && steps++ < 4000) {
    const u = R.active(S);
    S.ev = [];
    const plan = u.side === 'e' ? A.plan(S, u) : policy(S, u, rng);
    exec(S, u, plan);
  }
  return S;
}

let failed = false;
const feats = { 'bell rung': /rings the bell/, 'fell in chasm': /plunges/, 'slammed': /slammed/, 'Matriarch summons': /calls a Gnawer/, 'ground frozen': /freezes the ground/, 'ice wall raised': /raises an ice wall/, 'howl rally': /howls/, 'mend': /mends/, 'guard': /guards/, 'crit': /CRIT/, 'sweep': /Sweep/, 'aimed shot': /Aimed shot/, 'charge': /Charge/ };
const featCount = Object.fromEntries(Object.keys(feats).map((k) => [k, 0]));
const policies = { smart: smartPlan, casual: casualPlan, dumb: dumbPlan, idle: idlePlan };
for (let m = 0; m < 3; m++) {
  const line = [`${BP.MAPS[m].name}:`];
  let anyWin = false, anyLose = false;
  for (const [name, pol] of Object.entries(policies)) {
    let win = 0, lose = 0, stall = 0, rounds = 0, lost = 0, crash = 0;
    for (let seed = 1; seed <= SEEDS; seed++) {
      try {
        const S = play(m, seed, pol);
        if (S.over === 'win') win++; else if (S.over === 'lose') lose++; else { stall++; if (stall < 3) console.log('  stall', name, 'map', m, 'seed', seed, 'round', S.round, S.units.filter(x => !x.dead).map(x => x.k + '@' + x.x + ',' + x.y).join(' ')); }
        rounds += S.round; lost += S.stats.lost;
        for (const line of S.log) for (const [k, re] of Object.entries(feats)) if (re.test(line)) featCount[k]++;
      } catch (e) { crash++; if (crash < 3) console.error(e.stack); }
    }
    line.push(`${name} win ${(100 * win / SEEDS).toFixed(0)}% lose ${(100 * lose / SEEDS).toFixed(0)}% stall ${stall} crash ${crash} rounds ${(rounds / SEEDS).toFixed(1)} lost ${(lost / SEEDS).toFixed(1)}`);
    if (crash || stall) failed = true;
    if (name === 'smart' && win < SEEDS * 0.6) failed = true;
    anyWin ||= win > 0; anyLose ||= lose > 0;
    if (name === 'idle' && win > 0) console.log('  note: idle policy can win');
    if (name === 'dumb' && lose === 0) failed = true;
  }
  if (!anyWin || !anyLose) { failed = true; line.push('cannot be both won and lost'); }
  console.log(line.join('\n  '));
}
console.log('feature coverage over all battles:', JSON.stringify(featCount));
for (const [k, n] of Object.entries(featCount)) if (n === 0) { failed = true; console.log('  never happened:', k); }
if (VERBOSE) { const S = play(2, 3, smartPlan); console.log(S.log.join('\n')); }
console.log(failed ? 'SIM: PROBLEMS FOUND' : 'SIM: ok');
process.exitCode = failed ? 1 : 0;

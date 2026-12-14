// audio.js - every sound is synthesised with WebAudio (no files): bronze bells from inharmonic partials,
// noise for wind, hits and pushes. M mutes. The context starts on the first click or key press.
(function (BP) {
  'use strict';
  var A = (BP.Audio = { muted: false, ready: false, ctx: null, master: null, wind: null });

  function ctx() {
    if (!A.ready) return null;   // browsers only allow audio after a click or key press
    if (!A.ctx) {
      try {
        var C = window.AudioContext || window.webkitAudioContext;
        A.ctx = new C(); A.master = A.ctx.createGain(); A.master.gain.value = A.muted ? 0 : 0.8; A.master.connect(A.ctx.destination);
      } catch (e) { A.ctx = null; }
    }
    if (A.ctx && A.ctx.state === 'suspended') A.ctx.resume();
    return A.ctx;
  }
  function env(g, t, a, d, v) { g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(v, t + a); g.gain.exponentialRampToValueAtTime(0.0001, t + a + d); }
  function tone(f, d, type, v, when, to) {
    var c = ctx(); if (!c) return;
    var t = c.currentTime + (when || 0), o = c.createOscillator(), g = c.createGain();
    o.type = type || 'sine'; o.frequency.setValueAtTime(f, t); if (to) o.frequency.exponentialRampToValueAtTime(to, t + d);
    env(g, t, 0.01, d, v || 0.2); o.connect(g); g.connect(A.master); o.start(t); o.stop(t + d + 0.05);
  }
  var noiseBuf = null;
  function noise(d, v, f0, f1, when, q) {
    var c = ctx(); if (!c) return;
    if (!noiseBuf) { noiseBuf = c.createBuffer(1, c.sampleRate * 2, c.sampleRate); var a = noiseBuf.getChannelData(0); for (var i = 0; i < a.length; i++) a[i] = Math.random() * 2 - 1; }
    var t = c.currentTime + (when || 0), s = c.createBufferSource(), fl = c.createBiquadFilter(), g = c.createGain();
    s.buffer = noiseBuf; fl.type = 'bandpass'; fl.Q.value = q || 1; fl.frequency.setValueAtTime(f0, t); fl.frequency.exponentialRampToValueAtTime(f1, t + d);
    env(g, t, 0.01, d, v); s.connect(fl); fl.connect(g); g.connect(A.master); s.start(t); s.stop(t + d + 0.05);
  }
  // A struck bronze bell: partials at the classic inharmonic ratios, long decay.
  function bell(base, v, when) {
    [[1, 1, 3.2], [2.0, 0.6, 2.4], [2.76, 0.5, 1.8], [5.4, 0.3, 1.1], [8.93, 0.2, 0.7]].forEach(function (p) { tone(base * p[0], p[2], 'sine', v * p[1], when); });
  }

  var S = {
    click: function () { tone(660, 0.07, 'triangle', 0.12); },
    deny: function () { tone(150, 0.16, 'square', 0.09, 0, 90); },
    turn: function () { tone(523, 0.18, 'sine', 0.12); tone(784, 0.25, 'sine', 0.1, 0.09); },
    step: function () { noise(0.06, 0.08, 900, 400, 0, 2); },
    hit: function () { noise(0.14, 0.3, 1400, 300, 0, 1); tone(110, 0.16, 'sine', 0.35, 0, 55); },
    crit: function () { noise(0.2, 0.4, 2200, 400, 0, 1); tone(90, 0.25, 'sine', 0.45, 0, 45); tone(1320, 0.4, 'triangle', 0.14, 0.03); },
    shoot: function () { noise(0.12, 0.2, 3000, 800, 0, 3); tone(880, 0.1, 'triangle', 0.08, 0, 300); },
    heal: function () { [523, 659, 784, 1047].forEach(function (f, i) { tone(f, 0.3, 'sine', 0.1, i * 0.07); }); },
    bell: function () { bell(220, 0.25, 0); bell(330, 0.1, 0.05); },
    push: function () { noise(0.3, 0.25, 500, 2200, 0, 1.4); },
    bump: function () { noise(0.1, 0.35, 500, 150, 0, 1); tone(70, 0.2, 'sine', 0.5, 0, 40); },
    fall: function () { tone(700, 0.8, 'sine', 0.16, 0, 70); noise(0.6, 0.12, 2000, 200, 0.1, 1); },
    die: function () { tone(220, 0.4, 'sawtooth', 0.12, 0, 60); },
    wall: function () { [1800, 2400, 3100].forEach(function (f, i) { tone(f, 0.25, 'triangle', 0.07, i * 0.04); }); },
    frost: function () { noise(0.8, 0.2, 5000, 800, 0, 4); tone(300, 0.8, 'sine', 0.1, 0, 120); },
    howl: function () { tone(300, 0.7, 'sawtooth', 0.1, 0, 520); tone(310, 0.7, 'sawtooth', 0.08, 0, 540); },
    phase: function () { tone(55, 1.2, 'sawtooth', 0.3, 0, 40); noise(1.0, 0.25, 300, 80, 0, 1); },
    win: function () { [523, 659, 784, 1047, 1319].forEach(function (f, i) { tone(f, 0.6, 'triangle', 0.16, i * 0.14); }); bell(262, 0.2, 0.2); bell(392, 0.15, 0.55); },
    lose: function () { [392, 330, 262, 196].forEach(function (f, i) { tone(f, 0.7, 'sine', 0.16, i * 0.25); }); },
  };
  A.play = function (name) { if (A.muted || !S[name]) return; try { ctx(); S[name](); } catch (e) { /* audio is optional */ } };
  A.wake = function () {
    A.ready = true;
    if (A.wind || !ctx()) return;
    var c = A.ctx, s = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain(), lfo = c.createOscillator(), lg = c.createGain();
    var b = c.createBuffer(1, c.sampleRate * 3, c.sampleRate), d = b.getChannelData(0), last = 0;
    for (var i = 0; i < d.length; i++) { last = (last + 0.02 * (Math.random() * 2 - 1)) / 1.02; d[i] = last * 3.5; }
    s.buffer = b; s.loop = true; f.type = 'lowpass'; f.frequency.value = 520; g.gain.value = 0.05;
    lfo.frequency.value = 0.12; lg.gain.value = 0.03; lfo.connect(lg); lg.connect(g.gain); s.connect(f); f.connect(g); g.connect(A.master); s.start(); lfo.start();
    A.wind = s;
  };
  A.toggle = function () {
    A.muted = !A.muted;
    if (ctx() && A.master) A.master.gain.value = A.muted ? 0 : 0.8;
    if (!A.muted) A.play('click');
  };
  // Map an animation event to its sound (called by main.js as each event starts).
  A.forEvent = function (e, S0) {
    var u = e.id && BP.Rules.unit(S0, e.id);
    if (e.t === 'move') A.play('step');
    else if (e.t === 'atk') A.play(e.ranged ? 'shoot' : 'step');
    else if (e.t === 'hit') A.play(e.crit ? 'crit' : 'hit');
    else if (e.t === 'push') A.play(e.kind === 'fall' ? 'fall' : e.kind === 'bump' ? 'bump' : 'push');
    else if (e.t === 'ring') A.play('bell');
    else if (e.t === 'heal') A.play('heal');
    else if (e.t === 'die') A.play('die');
    else if (e.t === 'wall' || e.t === 'wallbreak') A.play('wall');
    else if (e.t === 'frost') A.play('frost');
    else if (e.t === 'buff') A.play('howl');
    else if (e.t === 'phase') A.play('phase');
    else if (e.t === 'turn' && u && u.side === 'w') A.play('turn');
    else if (e.t === 'end') A.play(e.result === 'win' ? 'win' : 'lose');
  };
})(window.BP);

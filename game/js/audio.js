// audio.js - every sound is synthesised with WebAudio (no files): bronze bells from inharmonic partials,
// noise for wind, hits and pushes. M mutes. The context starts on the first click or key press.
'use strict';

function playSound(name) {if (Sound.muted || !SFX[name]) return; try { audioContext(); SFX[name](); } catch (e) { /* audio is optional */ } }

// Map an animation event to its sound (called by main.js as each event starts).
function soundForEvent(e, S0) {
  var u = e.id && BP.Rules.unit(S0, e.id);
  if (e.t === 'move') Sound.play('step');
  else if (e.t === 'atk') Sound.play(e.ranged ? 'shoot' : 'step');
  else if (e.t === 'hit') Sound.play(e.crit ? 'crit' : 'hit');
  else if (e.t === 'push') Sound.play(e.kind === 'fall' ? 'fall' : e.kind === 'bump' ? 'bump' : 'push');
  else if (e.t === 'ring') Sound.play('bell');
  else if (e.t === 'heal') Sound.play('heal');
  else if (e.t === 'die') Sound.play('die');
  else if (e.t === 'wall' || e.t === 'wallbreak') Sound.play('wall');
  else if (e.t === 'frost') Sound.play('frost');
  else if (e.t === 'buff') Sound.play('howl');
  else if (e.t === 'phase') Sound.play('phase');
  else if (e.t === 'turn' && u && u.side === 'w') Sound.play('turn');
  else if (e.t === 'end') Sound.play(e.result === 'win' ? 'win' : 'lose');
}

var Sound = (BP.Audio = { muted: false, ready: false, ctx: null, master: null, wind: null });

function audioContext() {
  if (!Sound.ready) return null;   // browsers only allow audio after a click or key press
  if (!Sound.ctx) {
    try {
      var C = window.AudioContext || window.webkitAudioContext;
      Sound.ctx = new C(); Sound.master = Sound.ctx.createGain(); Sound.master.gain.value = Sound.muted ? 0 : 0.8; Sound.master.connect(Sound.ctx.destination);
    } catch (e) { Sound.ctx = null; }
  }
  if (Sound.ctx && Sound.ctx.state === 'suspended') Sound.ctx.resume();
  return Sound.ctx;
}
function envelope(g, t, a, d, v) { g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(v, t + a); g.gain.exponentialRampToValueAtTime(0.0001, t + a + d); }
function playTone(f, d, type, v, when, to) {
  var c = audioContext(); if (!c) return;
  var t = c.currentTime + (when || 0), o = c.createOscillator(), g = c.createGain();
  o.type = type || 'sine'; o.frequency.setValueAtTime(f, t); if (to) o.frequency.exponentialRampToValueAtTime(to, t + d);
  envelope(g, t, 0.01, d, v || 0.2); o.connect(g); g.connect(Sound.master); o.start(t); o.stop(t + d + 0.05);
}
var noiseBuf = null;
function playNoise(d, v, f0, f1, when, q) {
  var c = audioContext(); if (!c) return;
  if (!noiseBuf) { noiseBuf = c.createBuffer(1, c.sampleRate * 2, c.sampleRate); var a = noiseBuf.getChannelData(0); for (var i = 0; i < a.length; i++) a[i] = Math.random() * 2 - 1; }
  var t = c.currentTime + (when || 0), s = c.createBufferSource(), fl = c.createBiquadFilter(), g = c.createGain();
  s.buffer = noiseBuf; fl.type = 'bandpass'; fl.Q.value = q || 1; fl.frequency.setValueAtTime(f0, t); fl.frequency.exponentialRampToValueAtTime(f1, t + d);
  envelope(g, t, 0.01, d, v); s.connect(fl); fl.connect(g); g.connect(Sound.master); s.start(t); s.stop(t + d + 0.05);
}
// Sound struck bronze bell: partials at the classic inharmonic ratios, long decay.
function bellTone(base, v, when) {
  [[1, 1, 3.2], [2.0, 0.6, 2.4], [2.76, 0.5, 1.8], [5.4, 0.3, 1.1], [8.93, 0.2, 0.7]].forEach(function (p) { playTone(base * p[0], p[2], 'sine', v * p[1], when); });
}

var SFX = {
  click: function () { playTone(660, 0.07, 'triangle', 0.12); },
  deny: function () { playTone(150, 0.16, 'square', 0.09, 0, 90); },
  turn: function () { playTone(523, 0.18, 'sine', 0.12); playTone(784, 0.25, 'sine', 0.1, 0.09); },
  step: function () { playNoise(0.06, 0.08, 900, 400, 0, 2); },
  hit: function () { playNoise(0.14, 0.3, 1400, 300, 0, 1); playTone(110, 0.16, 'sine', 0.35, 0, 55); },
  crit: function () { playNoise(0.2, 0.4, 2200, 400, 0, 1); playTone(90, 0.25, 'sine', 0.45, 0, 45); playTone(1320, 0.4, 'triangle', 0.14, 0.03); },
  shoot: function () { playNoise(0.12, 0.2, 3000, 800, 0, 3); playTone(880, 0.1, 'triangle', 0.08, 0, 300); },
  heal: function () { [523, 659, 784, 1047].forEach(function (f, i) { playTone(f, 0.3, 'sine', 0.1, i * 0.07); }); },
  bell: function () { bellTone(220, 0.25, 0); bellTone(330, 0.1, 0.05); },
  push: function () { playNoise(0.3, 0.25, 500, 2200, 0, 1.4); },
  bump: function () { playNoise(0.1, 0.35, 500, 150, 0, 1); playTone(70, 0.2, 'sine', 0.5, 0, 40); },
  fall: function () { playTone(700, 0.8, 'sine', 0.16, 0, 70); playNoise(0.6, 0.12, 2000, 200, 0.1, 1); },
  die: function () { playTone(220, 0.4, 'sawtooth', 0.12, 0, 60); },
  wall: function () { [1800, 2400, 3100].forEach(function (f, i) { playTone(f, 0.25, 'triangle', 0.07, i * 0.04); }); },
  frost: function () { playNoise(0.8, 0.2, 5000, 800, 0, 4); playTone(300, 0.8, 'sine', 0.1, 0, 120); },
  howl: function () { playTone(300, 0.7, 'sawtooth', 0.1, 0, 520); playTone(310, 0.7, 'sawtooth', 0.08, 0, 540); },
  phase: function () { playTone(55, 1.2, 'sawtooth', 0.3, 0, 40); playNoise(1.0, 0.25, 300, 80, 0, 1); },
  win: function () { [523, 659, 784, 1047, 1319].forEach(function (f, i) { playTone(f, 0.6, 'triangle', 0.16, i * 0.14); }); bellTone(262, 0.2, 0.2); bellTone(392, 0.15, 0.55); },
  lose: function () { [392, 330, 262, 196].forEach(function (f, i) { playTone(f, 0.7, 'sine', 0.16, i * 0.25); }); },
};
function wakeAudio() {
  Sound.ready = true;
  if (Sound.wind || !audioContext()) return;
  var c = Sound.ctx, s = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain(), lfo = c.createOscillator(), lg = c.createGain();
  var b = c.createBuffer(1, c.sampleRate * 3, c.sampleRate), d = b.getChannelData(0), last = 0;
  for (var i = 0; i < d.length; i++) { last = (last + 0.02 * (Math.random() * 2 - 1)) / 1.02; d[i] = last * 3.5; }
  s.buffer = b; s.loop = true; f.type = 'lowpass'; f.frequency.value = 520; g.gain.value = 0.05;
  lfo.frequency.value = 0.12; lg.gain.value = 0.03; lfo.connect(lg); lg.connect(g.gain); s.connect(f); f.connect(g); g.connect(Sound.master); s.start(); lfo.start();
  Sound.wind = s;
}
function toggleMute() {
  Sound.muted = !Sound.muted;
  if (audioContext() && Sound.master) Sound.master.gain.value = Sound.muted ? 0 : 0.8;
  if (!Sound.muted) Sound.play('click');
}

// Public API of this file, shared through the global BP namespace.
Object.assign(Sound, {
  play: playSound,
  wake: wakeAudio,
  toggle: toggleMute,
  forEvent: soundForEvent,
});

/* Mochi Cat Merge — Web Audio synthesized SFX (no audio files) © DAONSOFT */
(function () {
  'use strict';

  var ctx = null;
  var master = null;
  var noiseBuf = null;
  var muted = false;
  var lastLand = 0;

  var MASTER_VOL = 0.5;
  var SCALE = [523.25, 587.33, 659.25, 698.46, 783.99, 880.0, 987.77, 1046.5, 1174.66, 1318.51, 1396.91, 1567.98, 1760.0, 1975.53];

  function ensure() {
    if (ctx) return true;
    var AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return false;
    try { ctx = new AC(); } catch (e) { ctx = null; return false; }
    master = ctx.createGain();
    master.gain.value = muted ? 0 : MASTER_VOL;
    master.connect(ctx.destination);
    var len = Math.floor(ctx.sampleRate * 0.4);
    noiseBuf = ctx.createBuffer(1, len, ctx.sampleRate);
    var d = noiseBuf.getChannelData(0);
    for (var i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
    return true;
  }

  function ready() {
    return ensure() && ctx && ctx.state === 'running';
  }

  function unlock() {
    if (!ensure()) return;
    if (ctx.state === 'suspended') {
      var p = ctx.resume();
      if (p && p.catch) p.catch(function () {});
    }
  }

  function setMuted(m) {
    muted = !!m;
    if (master && ctx) {
      try { master.gain.setTargetAtTime(muted ? 0 : MASTER_VOL, ctx.currentTime, 0.02); }
      catch (e) { master.gain.value = muted ? 0 : MASTER_VOL; }
    }
  }

  function tone(type, f0, f1, t0, dur, peak) {
    var o = ctx.createOscillator();
    var g = ctx.createGain();
    o.type = type;
    o.frequency.setValueAtTime(f0, t0);
    if (f1 && f1 !== f0) o.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t0 + dur);
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.exponentialRampToValueAtTime(Math.max(0.0002, peak), t0 + 0.007);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    o.connect(g); g.connect(master);
    o.start(t0); o.stop(t0 + dur + 0.04);
  }

  function bell(freq, t0, dur, peak, bright) {
    var b = bright == null ? 1 : bright;
    // warm marimba / music-box fundamental
    var o = ctx.createOscillator(), g = ctx.createGain();
    o.type = 'sine'; o.frequency.setValueAtTime(freq, t0);
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.exponentialRampToValueAtTime(Math.max(0.0002, peak), t0 + 0.006);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    o.connect(g); g.connect(master); o.start(t0); o.stop(t0 + dur + 0.04);
    // octave shimmer
    var o2 = ctx.createOscillator(), g2 = ctx.createGain();
    o2.type = 'sine'; o2.frequency.setValueAtTime(freq * 2, t0);
    g2.gain.setValueAtTime(0.0001, t0);
    g2.gain.exponentialRampToValueAtTime(Math.max(0.0001, peak * 0.28), t0 + 0.004);
    g2.gain.exponentialRampToValueAtTime(0.0001, t0 + dur * 0.5);
    o2.connect(g2); g2.connect(master); o2.start(t0); o2.stop(t0 + dur * 0.5 + 0.04);
    // mallet attack partial
    if (b > 0) {
      var o3 = ctx.createOscillator(), g3 = ctx.createGain();
      o3.type = 'triangle'; o3.frequency.setValueAtTime(freq * 4, t0);
      g3.gain.setValueAtTime(0.0001, t0);
      g3.gain.exponentialRampToValueAtTime(Math.max(0.0001, peak * 0.12 * b), t0 + 0.002);
      g3.gain.exponentialRampToValueAtTime(0.0001, t0 + dur * 0.16);
      o3.connect(g3); g3.connect(master); o3.start(t0); o3.stop(t0 + dur * 0.2 + 0.03);
    }
  }

  function noise(t0, dur, peak, cutoff) {
    if (!noiseBuf) return;
    var s = ctx.createBufferSource(); s.buffer = noiseBuf;
    var f = ctx.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = cutoff || 900;
    var g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.exponentialRampToValueAtTime(Math.max(0.0002, peak), t0 + 0.004);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    s.connect(f); f.connect(g); g.connect(master);
    s.start(t0); s.stop(t0 + dur + 0.05);
  }

  function pop() {
    if (!ready()) return;
    var t = ctx.currentTime + 0.005;
    tone('sine', 520, 210, t, 0.11, 0.24);
    tone('triangle', 1040, 640, t, 0.045, 0.07);
  }

  function land(strength) {
    if (!ready()) return;
    var ms = performance.now();
    if (ms - lastLand < 55) return;
    lastLand = ms;
    var s = Math.max(0.2, Math.min(1, strength || 0.4));
    var t = ctx.currentTime + 0.004;
    tone('sine', 148, 66, t, 0.11, 0.07 + 0.10 * s);
    noise(t, 0.045, 0.035 + 0.05 * s, 420);
  }

  function merge(combo, level) {
    if (!ready()) return;
    var t = ctx.currentTime + 0.005;
    var idx = Math.max(0, Math.min(SCALE.length - 1, combo - 1));
    var f = SCALE[idx];
    // higher-level merges get a richer, slightly louder chime
    var boost = level >= 9 ? 1.25 : (level >= 6 ? 1.1 : 1);
    bell(f, t, 0.46 * (level >= 8 ? 1.3 : 1), 0.26 * boost, level >= 7 ? 1.2 : 0.9);
    if (combo > 1) bell(f * 2, t + 0.045, 0.30, 0.085, 0.7);
    // 🎹 콤보가 올라갈수록 화음이 켜켜이 — 3콤보부터 3화음, 5콤보부터 반짝 아르페지오, 7콤보+ 피버 하모니
    if (combo >= 3) {
      var cg = 0.085 + Math.min(0.06, (combo - 3) * 0.01);
      bell(f * (combo >= 7 ? 1.5 : 1.25), t + 0.03, 0.4, cg, 0.95);
      bell(f * 1.5, t + 0.06, 0.42, cg * 0.92, 0.95);
      bell(f * 2, t + 0.1, 0.34, cg * 0.72, 0.85);
    }
    if (combo >= 5) {
      var arp = [f * 2, f * 2.5, f * 3, f * 4];
      var ap = 0.06 + Math.min(0.05, (combo - 5) * 0.008);
      for (var i = 0; i < arp.length; i++) bell(arp[i], t + 0.12 + i * 0.05, 0.28, ap, 1.15);
    }
    if (combo >= 7) {
      // 피버 콤보 — 반짝이는 고음 스파클 + 부드러운 저음 패드 + 상승 글리스
      tone('sine', f * 2, f * 4, t, 0.3, 0.05);
      bell(f * 0.5, t, 0.52, 0.065 * boost, 0.45);
      for (var k = 0; k < 4; k++) bell(f * (3 + Math.random() * 3), t + 0.2 + Math.random() * 0.26, 0.26, 0.05, 0.75);
    }
    if (level >= 9) {
      bell(f * 1.5, t + 0.085, 0.34, 0.11, 0.8);
      bell(f * 2, t + 0.14, 0.36, 0.09, 0.8);
    }
  }

  function unlockCat() {
    if (!ready()) return;
    var t = ctx.currentTime + 0.005;
    bell(1046.5, t, 0.26, 0.13, 0.8);
    bell(1318.51, t + 0.085, 0.32, 0.13, 0.8);
  }

  function shake() {
    if (!ready()) return;
    var t = ctx.currentTime + 0.01;
    // 🐾 paw grab chime + five sloshing wobbles (찰랑찰랑)
    bell(1046.5, t, 0.2, 0.1, 0.8);
    bell(1567.98, t + 0.04, 0.18, 0.07, 0.7);
    for (var i = 0; i < 5; i++) {
      noise(t + i * 0.17, 0.13, 0.11, 520 + (i % 2) * 260);
      tone('sine', 320 + (i % 2) * 50, 180, t + i * 0.17, 0.15, 0.1);
    }
    bell(1318.51, t + 0.72, 0.24, 0.09, 0.8);
  }

  function clearPop(i) {
    if (!ready()) return;
    var t = ctx.currentTime + 0.005;
    var idx = Math.max(0, Math.min(SCALE.length - 1, (i || 0)));
    var f = SCALE[idx] * 1.5;
    // cute "팡!" pop — rises in pitch as the wave of mochi pops
    tone('sine', f * 0.55, f * 1.45, t, 0.09, 0.22);
    bell(f, t + 0.012, 0.26, 0.16, 1.0);
    noise(t, 0.05, 0.055, 1900);
  }

  function grand() {
    if (!ready()) return;
    var t = ctx.currentTime + 0.01;
    var arp = [523.25, 659.25, 783.99, 1046.5, 1318.51, 1567.98, 2093.0];
    for (var i = 0; i < arp.length; i++) bell(arp[i], t + i * 0.085, 0.65, 0.24, 1.1);
    var chord = [523.25, 659.25, 783.99, 1046.5];
    for (var j = 0; j < chord.length; j++) bell(chord[j], t + 0.66, 1.1, 0.14, 0.6);
    // sparkle dust
    for (var k = 0; k < 8; k++) {
      bell(1568 + Math.random() * 1400, t + 0.7 + Math.random() * 0.55, 0.22, 0.05, 0.5);
    }
  }

  function stageUp() {
    if (!ready()) return;
    var t = ctx.currentTime + 0.01;
    // bright rising sparkle arpeggio — distinct from the longer grand fanfare
    var notes = [659.25, 783.99, 1046.5, 1318.51, 1567.98];
    for (var i = 0; i < notes.length; i++) bell(notes[i], t + i * 0.075, 0.5, 0.2, 1.0);
    bell(2093.0, t + 0.42, 0.7, 0.14, 0.8);
    bell(1046.5, t + 0.42, 0.85, 0.12, 0.6);
    for (var k = 0; k < 5; k++) {
      bell(1800 + Math.random() * 900, t + 0.5 + Math.random() * 0.4, 0.2, 0.04, 0.5);
    }
  }

  /* 🌈 무지개 조커 — 맑은 하프/차임 글리스산도 */
  function rainbow() {
    if (!ready()) return;
    var t = ctx.currentTime + 0.006;
    var notes = [1046.5, 1318.51, 1567.98, 2093.0, 2349.32, 2637.02, 3135.96];
    for (var i = 0; i < notes.length; i++) bell(notes[i], t + i * 0.055, 0.55, 0.19, 1.15);
    for (var k = 0; k < 6; k++) bell(1568 + Math.random() * 1500, t + 0.36 + Math.random() * 0.42, 0.24, 0.05, 0.6);
    noise(t, 0.1, 0.025, 6500);
  }

  /* 💣 젤리 폭탄 — 도화선 찌직! 점멸 */
  function bombFuse() {
    if (!ready()) return;
    var t = ctx.currentTime + 0.005;
    for (var i = 0; i < 10; i++) noise(t + i * 0.07 + Math.random() * 0.02, 0.028, 0.06 + Math.random() * 0.05, 3600 + Math.random() * 1800);
    tone('triangle', 1400, 2500, t, 0.55, 0.045);
  }

  /* 💣 펑!! — 묵직한 팝 + 젤리 스파클 */
  function boom() {
    if (!ready()) return;
    var t = ctx.currentTime + 0.005;
    tone('sine', 210, 42, t, 0.34, 0.34);
    tone('triangle', 340, 82, t, 0.2, 0.15);
    noise(t, 0.22, 0.22, 1300);
    noise(t + 0.012, 0.1, 0.1, 4200);
    bell(1567.98, t + 0.06, 0.34, 0.1, 1.0);
    bell(2093.0, t + 0.13, 0.3, 0.07, 0.8);
  }

  /* 🧲 자석 모찌 — 찌잉~ 끌리는 자기장 + 톡 붙는 핑 */
  function magnet() {
    if (!ready()) return;
    var t = ctx.currentTime + 0.005;
    tone('sine', 170, 430, t, 0.3, 0.16);
    tone('triangle', 340, 620, t + 0.05, 0.24, 0.07);
    bell(1318.51, t + 0.2, 0.32, 0.13, 1.0);
    bell(1760.0, t + 0.27, 0.3, 0.09, 0.9);
    noise(t, 0.16, 0.03, 3200);
  }

  /* 🔨 뿅망치 — 콩! 말랑 한 방 + 별 종 */
  function bonk() {
    if (!ready()) return;
    var t = ctx.currentTime + 0.005;
    tone('sine', 480, 160, t, 0.13, 0.28);
    tone('triangle', 980, 520, t, 0.06, 0.1);
    noise(t, 0.05, 0.08, 2200);
    bell(1567.98, t + 0.07, 0.34, 0.12, 1.1);
    bell(2093.0, t + 0.14, 0.3, 0.08, 0.9);
  }

  /* 🔨 거대 뿅망치 — 휘익! (0.16초 하강 휘두름) */
  function hammerSwing() {
    if (!ready()) return;
    var t = ctx.currentTime + 0.002;
    tone('sine', 1500, 420, t, 0.17, 0.11);
    noise(t, 0.16, 0.09, 2600);
    noise(t + 0.08, 0.09, 0.12, 5200);
  }

  /* 🔨 쿵!! 펑! — 거대 황금 뿅망치 착탄 (묵직한 저음 + 강한 타격•폭발) */
  function hammerSmash() {
    if (!ready()) return;
    var t = ctx.currentTime + 0.004;
    tone('sine', 240, 38, t, 0.42, 0.42);
    tone('triangle', 420, 70, t, 0.24, 0.2);
    noise(t, 0.26, 0.3, 900);
    noise(t + 0.012, 0.12, 0.16, 4200);
    noise(t + 0.06, 0.3, 0.1, 2000);
    bell(1046.5, t + 0.05, 0.36, 0.1, 1.0);
    bell(1567.98, t + 0.11, 0.34, 0.08, 0.9);
  }

  /* 🔔 딩! — 대왕 모찌 보호(안전) 맑은 종소리 */
  function ding() {
    if (!ready()) return;
    var t = ctx.currentTime + 0.005;
    bell(1567.98, t, 0.5, 0.16, 1.2);
    bell(2093.0, t + 0.07, 0.42, 0.1, 1.0);
  }

  /* ✨ 피버 별 — 반짝반짝 솟아오르는 황금 아르페지오 */
  function fever() {
    if (!ready()) return;
    var t = ctx.currentTime + 0.006;
    var notes = [783.99, 987.77, 1174.66, 1567.98, 1975.53, 2349.32, 3135.96];
    for (var i = 0; i < notes.length; i++) bell(notes[i], t + i * 0.06, 0.6, 0.18, 1.2);
    for (var k = 0; k < 5; k++) bell(1568 + Math.random() * 1400, t + 0.42 + Math.random() * 0.45, 0.26, 0.05, 0.6);
    tone('sine', 392, 784, t, 0.4, 0.07);
  }

  /* ❄️ 쿨 젤리 — 사르르 차가운 눈꽃 차임 */
  function chill() {
    if (!ready()) return;
    var t = ctx.currentTime + 0.006;
    var notes = [2093.0, 2637.02, 1975.53, 2349.32, 1567.98];
    for (var i = 0; i < notes.length; i++) bell(notes[i], t + i * 0.07, 0.5, 0.09, 0.7);
    noise(t, 0.4, 0.03, 5200);
    tone('sine', 660, 330, t, 0.45, 0.06);
  }

  /* 🃏 모찌 짝맞추기 — 카드 뒤집기 · 짝 성공(콤보 화음) · 짝 실패 · 클리어 팡파르 */
  function matchFlip() {
    if (!ready()) return;
    var t = ctx.currentTime + 0.004;
    noise(t, 0.05, 0.075, 2800);
    tone('sine', 420, 690, t, 0.09, 0.11);
  }

  function matchPair(combo) {
    if (!ready()) return;
    var t = ctx.currentTime + 0.005;
    var c = Math.max(1, combo || 1);
    var idx = Math.max(0, Math.min(SCALE.length - 1, c + 1));
    var f = SCALE[idx];
    bell(f, t, 0.42, 0.24, 1.0);
    bell(f * 1.5, t + 0.055, 0.34, 0.11, 0.9);
    if (c >= 2) {
      bell(f * 2, t + 0.11, 0.32, 0.09, 0.95);
      bell(f * 1.25, t + 0.03, 0.36, 0.075, 0.85);
    }
    if (c >= 3) {
      var arp = [f * 2, f * 2.5, f * 3, f * 4];
      for (var i = 0; i < arp.length; i++) bell(arp[i], t + 0.16 + i * 0.05, 0.28, 0.07, 1.1);
    }
  }

  function matchWrong() {
    if (!ready()) return;
    var t = ctx.currentTime + 0.004;
    tone('triangle', 330, 240, t, 0.13, 0.12);
    tone('sine', 294, 210, t + 0.09, 0.15, 0.085);
  }

  function matchWin() {
    if (!ready()) return;
    var t = ctx.currentTime + 0.01;
    var arp = [523.25, 659.25, 783.99, 1046.5, 1318.51, 1567.98, 2093.0];
    for (var i = 0; i < arp.length; i++) bell(arp[i], t + i * 0.07, 0.6, 0.2, 1.1);
    var chord = [523.25, 659.25, 783.99, 1046.5];
    for (var j = 0; j < chord.length; j++) bell(chord[j], t + 0.58, 0.95, 0.12, 0.65);
    for (var k = 0; k < 8; k++) bell(1568 + Math.random() * 1400, t + 0.62 + Math.random() * 0.5, 0.22, 0.05, 0.55);
  }

  /* 🔨 모찌 뿅망치 — 톡! 올라옴 · 콩! 타격(콤보 음계) · 황금 차임 · 폭탄 펑 · 헛방 · 종료 팡파르 */
  function whackPop(type) {
    if (!ready()) return;
    var t = ctx.currentTime + 0.004;
    if (type === 'bomb') { tone('sawtooth', 230, 150, t, 0.12, 0.055); return; }
    if (type === 'gold') { tone('sine', 660, 1180, t, 0.11, 0.085); bell(1567.98, t + 0.02, 0.22, 0.05, 1.0); return; }
    tone('sine', 420, 760, t, 0.1, 0.085);
  }
  function whackBonk(combo) {
    if (!ready()) return;
    var t = ctx.currentTime + 0.004;
    var c = Math.max(1, combo || 1);
    var idx = Math.max(0, Math.min(SCALE.length - 1, c + 2));
    var f = SCALE[idx];
    tone('sine', 520, 180, t, 0.1, 0.25);
    tone('triangle', 1040, 560, t, 0.05, 0.095);
    noise(t, 0.045, 0.08, 2400);
    bell(f, t + 0.05, 0.34, 0.16, 1.05);
    if (c >= 2) bell(f * 1.5, t + 0.1, 0.28, 0.08, 0.9);
  }
  function whackGold() {
    if (!ready()) return;
    var t = ctx.currentTime + 0.004;
    var arp = [1046.5, 1318.51, 1567.98, 2093.0, 2637.02];
    for (var i = 0; i < arp.length; i++) bell(arp[i], t + i * 0.045, 0.42, 0.17, 1.15);
    tone('sine', 480, 200, t, 0.1, 0.22);
  }
  function whackBomb() {
    if (!ready()) return;
    var t = ctx.currentTime + 0.004;
    tone('sine', 210, 36, t, 0.36, 0.4);
    tone('sawtooth', 120, 44, t, 0.26, 0.14);
    noise(t, 0.3, 0.3, 1100);
    noise(t + 0.015, 0.12, 0.14, 3600);
  }
  function whackMiss() {
    if (!ready()) return;
    var t = ctx.currentTime + 0.004;
    noise(t, 0.07, 0.07, 1800);
    tone('sine', 240, 160, t, 0.08, 0.09);
  }
  function whackEnd() {
    if (!ready()) return;
    var t = ctx.currentTime + 0.01;
    var arp = [659.25, 783.99, 1046.5, 1318.51, 1567.98];
    for (var i = 0; i < arp.length; i++) bell(arp[i], t + i * 0.075, 0.5, 0.18, 1.05);
    bell(1046.5, t + 0.42, 0.8, 0.12, 0.7);
  }

  function gameover() {
    if (!ready()) return;
    var t = ctx.currentTime + 0.01;
    var notes = [783.99, 698.46, 659.25, 587.33, 523.25, 392.0];
    for (var i = 0; i < notes.length; i++) {
      var o = ctx.createOscillator(), g = ctx.createGain();
      o.type = 'triangle';
      o.frequency.setValueAtTime(notes[i], t + i * 0.16);
      if (i === notes.length - 1) o.frequency.exponentialRampToValueAtTime(notes[i] * 0.72, t + i * 0.16 + 0.5);
      g.gain.setValueAtTime(0.0001, t + i * 0.16);
      g.gain.exponentialRampToValueAtTime(0.2, t + i * 0.16 + 0.02);
      g.gain.exponentialRampToValueAtTime(0.0001, t + i * 0.16 + (i === notes.length - 1 ? 0.62 : 0.34));
      o.connect(g); g.connect(master);
      o.start(t + i * 0.16); o.stop(t + i * 0.16 + 0.7);
      bell(notes[i] * 2, t + i * 0.16, 0.2, 0.04, 0.5);
    }
  }

  /* ---------------- BGM — cute bakery loop (HTMLAudioElement) ---------------- */
  var BGM_VOL = 0.32;        // gentle default volume so merge / combo SFX stay crisp
  var BGM_DUCK = 0.10;       // lowered level while the game-over modal is up
  var BGM_FADE_STEP = 0.012; // volume step per tick (~1.1s soft fade-in from 0)
  var BGM_TICK = 40;
  var bgmEl = null;
  var bgmOn = true;
  var bgmWanted = false;     // the game is in a state that wants music
  var bgmDucked = false;
  var bgmFadeTimer = null;

  function bgmTarget() { return bgmDucked ? BGM_DUCK : BGM_VOL; }

  function bgmStopFade() {
    if (bgmFadeTimer) { clearInterval(bgmFadeTimer); bgmFadeTimer = null; }
  }

  function bgmFadeTo(target, onDone) {
    if (!bgmEl) return;
    bgmStopFade();
    if (Math.abs(bgmEl.volume - target) < 0.002) {
      try { bgmEl.volume = target; } catch (e) {}
      if (onDone) onDone();
      return;
    }
    bgmFadeTimer = setInterval(function () {
      if (!bgmEl) { bgmStopFade(); return; }
      var v = bgmEl.volume;
      var next = v < target ? Math.min(target, v + BGM_FADE_STEP) : Math.max(target, v - BGM_FADE_STEP);
      try { bgmEl.volume = next; } catch (e) {}
      if (next === target) {
        bgmStopFade();
        if (onDone) onDone();
      }
    }, BGM_TICK);
  }

  function bgmPlay() {
    if (!bgmEl || !bgmOn) return;
    bgmWanted = true;
    if (bgmEl.paused) {
      try { bgmEl.volume = 0; } catch (e) {}
      var p = bgmEl.play();
      if (p && p.catch) p.catch(function () {});
    }
    bgmFadeTo(bgmTarget());
  }

  function initBgm(el, on) {
    bgmEl = el || document.getElementById('bgm');
    if (!bgmEl) return;
    bgmEl.loop = true;
    bgmOn = on !== false;
    try { bgmEl.volume = 0; } catch (e) {}
    // safety: keep looping even if the loop attribute is ignored
    bgmEl.addEventListener('ended', function () {
      if (!bgmOn || !bgmWanted) return;
      try { bgmEl.currentTime = 0; } catch (e) {}
      var p = bgmEl.play();
      if (p && p.catch) p.catch(function () {});
    });
  }

  function setBgmOn(on) {
    bgmOn = !!on;
    if (!bgmEl) return;
    if (bgmOn) {
      bgmWanted = true;
      if (bgmEl.paused) {
        var p = bgmEl.play();
        if (p && p.catch) p.catch(function () {});
      }
      bgmFadeTo(bgmTarget());
    } else {
      bgmWanted = false;
      bgmFadeTo(0, function () { try { bgmEl.pause(); } catch (e) {} });
    }
  }

  function bgmGameStart() {
    bgmDucked = false;
    if (bgmOn) bgmPlay();
  }

  function bgmGameOver() {
    bgmDucked = true;
    if (bgmEl && !bgmEl.paused) bgmFadeTo(BGM_DUCK);
  }

  function bgmPause() {
    if (!bgmEl) return;
    bgmStopFade();
    if (!bgmEl.paused) { try { bgmEl.pause(); } catch (e) {} }
  }

  function bgmResume() {
    if (!bgmEl || !bgmOn || !bgmWanted) return;
    if (bgmEl.paused) {
      var p = bgmEl.play();
      if (p && p.catch) p.catch(function () {});
    }
    bgmFadeTo(bgmTarget());
  }

  function bgmState() {
    if (!bgmEl) return { ok: false };
    return {
      ok: true, on: bgmOn, wanted: bgmWanted, ducked: bgmDucked,
      paused: bgmEl.paused, volume: +bgmEl.volume.toFixed(3), target: bgmTarget(),
      currentTime: +bgmEl.currentTime.toFixed(2),
      duration: isFinite(bgmEl.duration) ? +bgmEl.duration.toFixed(2) : null,
      readyState: bgmEl.readyState, loop: bgmEl.loop,
      src: bgmEl.currentSrc || bgmEl.src,
      error: bgmEl.error ? bgmEl.error.code : null
    };
  }

  window.MochiAudio = {
    unlock: unlock,
    setMuted: setMuted,
    pop: pop,
    land: land,
    merge: merge,
    unlockCat: unlockCat,
    grand: grand,
    shake: shake,
    clearPop: clearPop,
    stageUp: stageUp,
    rainbow: rainbow,
    bombFuse: bombFuse,
    boom: boom,
    magnet: magnet,
    bonk: bonk,
    hammerSwing: hammerSwing,
    hammerSmash: hammerSmash,
    ding: ding,
    fever: fever,
    chill: chill,
    matchFlip: matchFlip,
    matchPair: matchPair,
    matchWrong: matchWrong,
    matchWin: matchWin,
    whackPop: whackPop,
    whackBonk: whackBonk,
    whackGold: whackGold,
    whackBomb: whackBomb,
    whackMiss: whackMiss,
    whackEnd: whackEnd,
    gameover: gameover,
    initBgm: initBgm,
    setBgmOn: setBgmOn,
    bgmGameStart: bgmGameStart,
    bgmGameOver: bgmGameOver,
    bgmPause: bgmPause,
    bgmResume: bgmResume,
    bgmState: bgmState
  };
})();

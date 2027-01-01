/* Mochi Cat Merge — Web Audio synthesized SFX (no audio files) © DAONSOFT */
(function () {
  'use strict';

  var ctx = null;
  var master = null, sfxGain = null, bgmGain = null, limiter = null, bgmTone = null, sfxTone = null;
  var reverbSend = null, reverb = null, reverbReturn = null;
  var noiseBuf = null;
  var muted = false;
  var lastLand = 0;
  var ctxLatencyHint = 'default';

  var MASTER_VOL = 0.5;
  var SFX_BUS_VOL = 0.68;   // SFX는 앰비언트보다 살짝 앞으로, 그래도 헤드룸 확보
  var BGM_BUS_VOL = 0.92;   // BGM 안전 레벨
  var SCALE = [523.25, 587.33, 659.25, 698.46, 783.99, 880.0, 987.77, 1046.5, 1174.66, 1318.51, 1396.91, 1567.98, 1760.0, 1975.53];

  function ensure() {
    if (ctx) return true;
    var AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return false;
    try { ctx = new AC({ latencyHint: 'playback' }); ctxLatencyHint = 'playback'; }
    catch (e) {
      try { ctx = new AC(); ctxLatencyHint = 'default'; } catch (e2) { ctx = null; return false; }
    }
    /* 마스터 버스: SFX + BGM → 소프트 리미터 → masterGain → destination
       어떤 화음/효과음이 겹쳐도 1.0 클리핑 없이 따뜻하게 정리한다 */
    sfxGain = ctx.createGain(); sfxGain.gain.value = SFX_BUS_VOL;
    bgmGain = ctx.createGain(); bgmGain.gain.value = BGM_BUS_VOL;
    bgmTone = ctx.createBiquadFilter(); bgmTone.type = 'lowpass'; bgmTone.frequency.value = 4800; bgmTone.Q.value = 0.45;
    sfxTone = ctx.createBiquadFilter(); sfxTone.type = 'lowpass'; sfxTone.frequency.value = 3600; sfxTone.Q.value = 0.45;
    limiter = ctx.createDynamicsCompressor();
    try {
      limiter.threshold.value = -10; limiter.knee.value = 12; limiter.ratio.value = 8;
      limiter.attack.value = 0.003; limiter.release.value = 0.15;
    } catch (e) {}
    master = ctx.createGain();
    master.gain.value = muted ? 0 : MASTER_VOL;
    sfxGain.connect(sfxTone); sfxTone.connect(limiter);
    /* BGM: 건조음 + 아주 말콤한 어두운 숏 리버브 send (클리핑 없음) */
    bgmGain.connect(bgmTone); bgmTone.connect(limiter);
    try {
      reverbSend = ctx.createGain(); reverbSend.gain.value = 0.20;
      reverb = ctx.createConvolver(); reverb.buffer = makeReverbIR(0.85, 2.8);
      reverbReturn = ctx.createGain(); reverbReturn.gain.value = 0.34;
      bgmTone.connect(reverbSend); reverbSend.connect(reverb); reverb.connect(reverbReturn); reverbReturn.connect(limiter);
    } catch (e) { reverbSend = reverb = reverbReturn = null; }
    limiter.connect(master); master.connect(ctx.destination);
    /* 거친 화이트 노이즈 대신 부드러운 핑크 노이즈 (고역 치찰음 억제) */
    var len = Math.floor(ctx.sampleRate * 0.4);
    noiseBuf = ctx.createBuffer(1, len, ctx.sampleRate);
    var d = noiseBuf.getChannelData(0);
    var b0 = 0, b1 = 0, b2 = 0, b3 = 0, b4 = 0, b5 = 0, b6 = 0, pk = 0;
    for (var i = 0; i < len; i++) {
      var w = Math.random() * 2 - 1;
      b0 = 0.99886 * b0 + w * 0.0555179; b1 = 0.99332 * b1 + w * 0.0750759;
      b2 = 0.96900 * b2 + w * 0.1538520; b3 = 0.86650 * b3 + w * 0.3104856;
      b4 = 0.55000 * b4 + w * 0.5329522; b5 = -0.7616 * b5 - w * 0.0168980;
      var v = (b0 + b1 + b2 + b3 + b4 + b5 + b6 + w * 0.5362) * 0.11; b6 = w * 0.115926;
      d[i] = v; if (Math.abs(v) > pk) pk = Math.abs(v);
    }
    if (pk > 0) for (var j = 0; j < len; j++) d[j] = d[j] / pk * 0.85;
    return true;
  }

  /* 어두운 숏 컨볼버 IR — 0.85초 자연 감쇠, 로우패스된 노이즈로 포근한 방 느낌만 살짝 */
  function makeReverbIR(seconds, decay) {
    var rate = ctx.sampleRate, len = Math.max(256, Math.floor(rate * seconds));
    var buf = ctx.createBuffer(2, len, rate);
    for (var ch = 0; ch < 2; ch++) {
      var d = buf.getChannelData(ch), lp = 0, pk = 0;
      for (var i = 0; i < len; i++) {
        var x = Math.random() * 2 - 1;
        lp = lp + 0.16 * (x - lp);
        var env = Math.pow(1 - i / len, decay);
        var fadeIn = Math.min(1, i / (rate * 0.012));
        var v = lp * env * fadeIn;
        d[i] = v; if (Math.abs(v) > pk) pk = Math.abs(v);
      }
      if (pk > 0) for (var j = 0; j < len; j++) d[j] = d[j] / pk * 0.5;
    }
    return buf;
  }

  /* 안티팝 ADSR — 시작 5~12ms 페이드인 + 끝 5~12ms 페이드아웃, 0까지 정확히 내려 클릭 차단
     sustain 을 넘기면 지속음(패드·플루트), 없으면 자연스러운 감쇠(마림바·벨·칼림바) */
  function envGain(g, t0, dur, peak, attack, sustain) {
    var d = Math.max(0.02, dur || 0.02);
    var a = Math.max(0.005, attack || 0.006);
    if (a > d * 0.45) a = d * 0.45;
    var r = Math.min(0.012, Math.max(0.005, d * 0.35));
    if (a + r > d * 0.92) r = Math.max(0.005, d * 0.92 - a);
    var top = Math.max(0.0003, peak);
    var held = sustain != null;
    var midT = held ? Math.max(a + 0.004, d - Math.min(0.04, d * 0.18)) : Math.max(a + 0.008, d * 0.42);
    var mid = held ? top * Math.max(0.25, Math.min(1, sustain)) : Math.max(0.0003, top * 0.24);
    try {
      g.gain.cancelScheduledValues(t0);
      g.gain.setValueAtTime(0, t0);
      g.gain.linearRampToValueAtTime(top, t0 + a);
      g.gain.exponentialRampToValueAtTime(mid, t0 + midT);
      g.gain.exponentialRampToValueAtTime(0.0001, t0 + d);
      g.gain.linearRampToValueAtTime(0, t0 + d + r);
    } catch (e) { try { g.gain.value = peak; } catch (e2) {} }
    return d + r;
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
    if (f1 && f1 !== f0) o.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t0 + Math.max(0.02, dur));
    var end = envGain(g, t0, dur, peak, 0.006);
    o.connect(g); g.connect(sfxGain);
    o.start(t0); o.stop(t0 + end + 0.012);
  }

  function bell(freq, t0, dur, peak, bright) {
    var b = bright == null ? 1 : bright;
    // warm marimba / music-box fundamental
    var o = ctx.createOscillator(), g = ctx.createGain();
    o.type = 'sine'; o.frequency.setValueAtTime(freq, t0);
    var e1 = envGain(g, t0, dur, peak, 0.006);
    o.connect(g); g.connect(sfxGain); o.start(t0); o.stop(t0 + e1 + 0.012);
    // octave shimmer
    var o2 = ctx.createOscillator(), g2 = ctx.createGain();
    o2.type = 'sine'; o2.frequency.setValueAtTime(freq * 2, t0);
    var e2 = envGain(g2, t0, Math.max(0.03, dur * 0.5), peak * 0.26, 0.005);
    o2.connect(g2); g2.connect(sfxGain); o2.start(t0); o2.stop(t0 + e2 + 0.012);
    // mallet attack partial — 4배 고음 대신 2배음으로 부드럽게
    if (b > 0) {
      var o3 = ctx.createOscillator(), g3 = ctx.createGain();
      o3.type = 'triangle'; o3.frequency.setValueAtTime(freq * 2, t0);
      var e3 = envGain(g3, t0, Math.max(0.02, dur * 0.14), peak * 0.065 * b, 0.005);
      o3.connect(g3); g3.connect(sfxGain); o3.start(t0); o3.stop(t0 + e3 + 0.012);
    }
  }

  function noise(t0, dur, peak, cutoff) {
    if (!noiseBuf) return;
    var s = ctx.createBufferSource(); s.buffer = noiseBuf;
    var f = ctx.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = Math.min(3200, cutoff || 900); f.Q.value = 0.5;
    var g = ctx.createGain();
    var end = envGain(g, t0, dur, peak, 0.005);
    s.connect(f); f.connect(g); g.connect(sfxGain);
    s.start(t0); s.stop(t0 + end + 0.012);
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
    // 🐾 2027-01-02 — 아주 가벼운 "톡 · 짤랑" (앞발 2개 그랩 연출 0.14s 등장 → 0.85s 흔들기와 같은 박자)
    //   0.14s 접촉 "톡" — 짧고 부드러운 톤 다운 + 작은 노이즈 (5~12ms 안티팝은 envGain 이 보장)
    tone('sine', 640, 340, t + 0.125, 0.065, 0.075);
    noise(t + 0.125, 0.032, 0.045, 1400);
    // 등장 스파클 (아주 작은 벨 하나)
    bell(1318.51, t + 0.03, 0.16, 0.045, 0.5);
    // 짤랑짤랑 — 펄스 박자(0.05·0.23·0.41·0.59·0.77초)에 맞춘 가벼운 유리 흔들림 5번
    for (var i = 0; i < 5; i++) {
      var pt = t + 0.05 + i * 0.18;
      noise(pt, 0.11, 0.058, 620 + (i % 2) * 240);
      tone('sine', 300 + (i % 2) * 46, 190, pt, 0.13, 0.052);
      bell(1567.98 + (i % 2) * 120, pt + 0.01, 0.11, 0.026, 0.45);
    }
    bell(1760.0, t + 0.9, 0.2, 0.045, 0.65);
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
    noise(t, 0.1, 0.016, 2400);
  }

  /* 💣 젤리 폭탄 — 도화선 찌직! 점멸 */
  function bombFuse() {
    if (!ready()) return;
    var t = ctx.currentTime + 0.005;
    for (var i = 0; i < 10; i++) noise(t + i * 0.07 + Math.random() * 0.02, 0.028, 0.035 + Math.random() * 0.025, 1900 + Math.random() * 600);
    tone('triangle', 1400, 2500, t, 0.55, 0.04);
  }

  /* 💣 펑!! — 묵직한 팝 + 젤리 스파클 */
  function boom() {
    if (!ready()) return;
    var t = ctx.currentTime + 0.005;
    tone('sine', 210, 42, t, 0.34, 0.34);
    tone('triangle', 340, 82, t, 0.2, 0.15);
    noise(t, 0.22, 0.22, 1300);
    noise(t + 0.012, 0.1, 0.07, 2400);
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
    noise(t, 0.16, 0.03, 2200);
  }

  /* 🔨 뿅망치 — 콩! 말랑 한 방 + 별 종 */
  function bonk() {
    if (!ready()) return;
    var t = ctx.currentTime + 0.005;
    tone('sine', 480, 160, t, 0.13, 0.28);
    tone('triangle', 980, 520, t, 0.06, 0.1);
    noise(t, 0.05, 0.08, 1800);
    bell(1567.98, t + 0.07, 0.34, 0.12, 1.1);
    bell(2093.0, t + 0.14, 0.3, 0.08, 0.9);
  }

  /* 🔨 거대 뿅망치 — 휘익! (0.16초 하강 휘두름) */
  function hammerSwing() {
    if (!ready()) return;
    var t = ctx.currentTime + 0.002;
    tone('sine', 1500, 420, t, 0.17, 0.11);
    noise(t, 0.16, 0.09, 2000);
    noise(t + 0.08, 0.09, 0.08, 2800);
  }

  /* 🔨 쿵!! 펑! — 거대 황금 뿅망치 착탄 (묵직한 저음 + 강한 타격•폭발) */
  function hammerSmash() {
    if (!ready()) return;
    var t = ctx.currentTime + 0.004;
    tone('sine', 240, 38, t, 0.42, 0.42);
    tone('triangle', 420, 70, t, 0.24, 0.2);
    noise(t, 0.26, 0.3, 900);
    noise(t + 0.012, 0.12, 0.11, 2500);
    noise(t + 0.06, 0.3, 0.1, 1800);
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
    noise(t, 0.4, 0.02, 2600);
    tone('sine', 660, 330, t, 0.45, 0.06);
  }

  /* 🃏 모찌 짝맞추기 — 카드 뒤집기 · 짝 성공(콤보 화음) · 짝 실패 · 클리어 팡파르 */
  function matchFlip() {
    if (!ready()) return;
    var t = ctx.currentTime + 0.004;
    noise(t, 0.05, 0.055, 2200);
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
    if (type === 'bomb') { tone('triangle', 230, 150, t, 0.12, 0.05); return; }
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
    noise(t, 0.045, 0.08, 1900);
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
    tone('triangle', 120, 44, t, 0.26, 0.12);
    noise(t, 0.3, 0.3, 1100);
    noise(t + 0.015, 0.12, 0.1, 2400);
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
      var eEnd = envGain(g, t + i * 0.16, i === notes.length - 1 ? 0.62 : 0.34, 0.2, 0.008);
      o.connect(g); g.connect(sfxGain);
      o.start(t + i * 0.16); o.stop(t + i * 0.16 + eEnd + 0.012);
      bell(notes[i] * 2, t + i * 0.16, 0.2, 0.04, 0.5);
    }
  }
  /* ============================================================
     🎵 BGM ENGINE — 테마·단계별 전용 Web Audio 루프
     · 본게임 7테마 : main-cat / main-dog / main-bunny / main-bear / main-fox / main-dino / main-sweet
     · 짝맞추기 3단계: match-easy / match-normal / match-hard
     · 뿅망치 3단계  : whack-easy / whack-normal / whack-hard  (+ 피버 가속·아르페지오 레이어)
     모두 SFX 와 같은 master 버스로 나가므로 🔊 음소거 · 🎵 BGM 토글이 그대로 연동된다.
     #bgm <audio> 는 Web Audio 미지원 환경 폴백으로만 남긴다 → 두 소리가 겹치는 일 없음.
     ============================================================ */
  var HAS_WA = !!(window.AudioContext || window.webkitAudioContext);

  var bgmOn = true;
  var bgmEl = null;
  var mainWanted = false;      // 본게임이 BGM 을 원하는 상태 (startGame ~ )
  var mainDucked = false;      // 게임오버 결과 카드 위에서 살짝 낮춤
  var mainTheme = 'cat';       // 현재 본게임 테마 id
  var mainFever = false;
  var modalKind = null;        // null | 'match' | 'whack'
  var modalDiff = '';
  var modalDucked = false;
  var modalFever = false;
  var hiddenPaused = false;    // 탭이 숨겨진 동안 잠시 멈춤
  var resumeTimer = 0;

  var bgm = {
    active: false,             // 트랙이 물려 있음 (재생 의사 포함)
    kind: null,                // 'main' | 'match' | 'whack'
    trackId: null,
    def: null,
    step: 0,
    nextTime: 0,
    timer: 0,
    bus: null,
    buses: 0,
    ducked: false,
    fever: false,
    startedAt: 0,
    switches: 0,
    notes: 0,
    lastNoteAt: 0,
    history: []
  };
  var bgmAnalyser = null, bgmProbeBuf = null;
  function ensureProbe() {
    if (bgmAnalyser || !ctx || !master) return;
    try {
      bgmAnalyser = ctx.createAnalyser(); bgmAnalyser.fftSize = 256;
      master.connect(bgmAnalyser);
      bgmProbeBuf = new Float32Array(bgmAnalyser.fftSize);
    } catch (e) { bgmAnalyser = null; bgmProbeBuf = null; }
  }
  function bgmLevel() {
    if (!ctx || !bgmAnalyser || !bgmProbeBuf) return 0;
    try {
      bgmAnalyser.getFloatTimeDomainData(bgmProbeBuf);
      var s = 0;
      for (var i = 0; i < bgmProbeBuf.length; i++) s += bgmProbeBuf[i] * bgmProbeBuf[i];
      return +Math.sqrt(s / bgmProbeBuf.length).toFixed(5);
    } catch (e) { return 0; }
  }

  function midiHz(m) { return 440 * Math.pow(2, (m - 69) / 12); }

  /* ---------------- synth primitives (트랙 bus 로 출력) ---------------- */
  function o1(bus, type, f, t0, dur, peak, attack, f1, detune, sustain) {
    var o = ctx.createOscillator(), g = ctx.createGain();
    o.type = type;
    o.frequency.setValueAtTime(Math.max(20, f), t0);
    if (f1) o.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t0 + Math.max(0.02, dur));
    if (detune) o.detune.setValueAtTime(detune, t0);
    var end = envGain(g, t0, dur, peak, Math.max(0.005, attack || 0.006), sustain);
    o.connect(g); g.connect(bus);
    o.start(t0); o.stop(t0 + end + 0.012);
  }

  function eNoise(bus, t0, dur, peak, cutoff, type) {
    if (!noiseBuf) return;
    var s = ctx.createBufferSource(); s.buffer = noiseBuf;
    var f = ctx.createBiquadFilter();
    f.type = type || 'lowpass'; f.frequency.value = Math.min(3200, cutoff || 900); f.Q.value = 0.65;
    var g = ctx.createGain();
    var end = envGain(g, t0, dur, peak, 0.005);
    s.connect(f); f.connect(g); g.connect(bus);
    s.start(t0); s.stop(t0 + end + 0.012);
  }

  var INST = {
    /* 마림바 — 따뜻한 나무 말렛 (배이커리/카페) */
    marimba: function (bus, f, t, dur, vel) {
      var p = 0.17 * vel;
      o1(bus, 'sine', f, t, dur, p, 0.006);
      o1(bus, 'sine', f * 2, t, dur * 0.55, p * 0.17, 0.005);
      o1(bus, 'sine', f * 3, t, Math.min(0.06, dur * 0.3), p * 0.04, 0.005);
    },
    /* 뮤직박스 / 글로켄슈필 — 맑고 둥근 오르골 벨 */
    bell: function (bus, f, t, dur, vel) {
      var p = 0.115 * vel;
      o1(bus, 'sine', f, t, dur, p, 0.006);
      o1(bus, 'sine', f * 2.01, t, dur * 0.6, p * 0.20, 0.005);
      o1(bus, 'sine', f * 3.0, t, dur * 0.3, p * 0.035, 0.005);
    },
    /* 칼림바 — 부드러운 엄지 피아노 */
    kalimba: function (bus, f, t, dur, vel) {
      var p = 0.14 * vel;
      o1(bus, 'sine', f, t, dur, p, 0.006);
      o1(bus, 'triangle', f * 2, t, Math.min(0.07, dur * 0.35), p * 0.10, 0.005);
      o1(bus, 'sine', f * 2, t, dur * 0.4, p * 0.14, 0.005);
    },
    /* 피치카토 / 나일론 플럭 */
    pluck: function (bus, f, t, dur, vel) {
      var p = 0.16 * vel, d = Math.min(dur, 0.27);
      o1(bus, 'triangle', f, t, d, p, 0.006, f * 0.995);
      o1(bus, 'sine', f * 2, t, d * 0.55, p * 0.20, 0.005);
    },
    /* 소프트 일렉트릭 피아노 */
    ep: function (bus, f, t, dur, vel) {
      var p = 0.125 * vel, d = Math.min(dur, 1.4);
      o1(bus, 'sine', f, t, d, p, 0.008);
      o1(bus, 'triangle', f * 2, t, d * 0.55, p * 0.12, 0.006);
      o1(bus, 'sine', f * 1.003, t, d, p * 0.36, 0.012);
    },
    /* 부드러운 플루트 */
    flute: function (bus, f, t, dur, vel) {
      var p = 0.105 * vel, d = Math.min(dur, 1.2);
      o1(bus, 'sine', f, t, d, p, 0.035, 0, 0, 0.64);
      o1(bus, 'triangle', f * 2, t, d * 0.8, p * 0.07, 0.055, 0, 0, 0.45);
    },
    /* 부드러운 칩튠 리드 — triangle + sine, 트랙 로우패스가 고역을 정리 */
    chip: function (bus, f, t, dur, vel) {
      var p = 0.052 * vel, d = Math.min(dur, 0.22);
      o1(bus, 'triangle', f, t, d, p, 0.007);
      o1(bus, 'sine', f, t, d, p * 0.65, 0.006);
    },
    /* 아케이드 리드 — 거친 sawtooth 제거, 따뜻한 triangle + sine */
    saw: function (bus, f, t, dur, vel) {
      var p = 0.05 * vel, d = Math.min(dur, 0.2);
      o1(bus, 'triangle', f, t, d, p, 0.007);
      o1(bus, 'sine', f, t, d, p * 0.6, 0.006);
    },
    /* 은은한 패드 화음 — 느린 어택 + 긴 서스테인 */
    pad: function (bus, f, t, dur, vel) {
      var p = 0.032 * vel, d = Math.min(dur, 2.4);
      o1(bus, 'triangle', f, t, d, p, 0.09, 0, 0, 0.72);
      o1(bus, 'sine', f * 1.004, t, d, p * 0.8, 0.12, 0, 0, 0.78);
      o1(bus, 'sine', f * 0.5, t, d, p * 0.5, 0.1, 0, 0, 0.78);
    },
    /* 짧은 화음 스탭 */
    stab: function (bus, f, t, dur, vel) {
      var p = 0.05 * vel, d = Math.min(dur, 0.2);
      o1(bus, 'sine', f, t, d, p, 0.006);
      o1(bus, 'triangle', f * 2, t, d * 0.6, p * 0.18, 0.005);
    }
  };

  function bassNote(bus, tone, f, t, dur, vel) {
    var d = Math.min(dur, 0.9);
    if (tone === 'saw') {
      var p = 0.175 * vel;
      var o = ctx.createOscillator(), g = ctx.createGain(), lp = ctx.createBiquadFilter();
      o.type = 'triangle'; o.frequency.setValueAtTime(f, t);
      lp.type = 'lowpass'; lp.frequency.value = 380; lp.Q.value = 0.6;
      var end = envGain(g, t, d, p, 0.006);
      o.connect(lp); lp.connect(g); g.connect(bus); o.start(t); o.stop(t + end + 0.012);
      o1(bus, 'sine', f, t, d, p * 0.8, 0.006);
    } else if (tone === 'chip') {
      var p2 = 0.16 * vel;
      o1(bus, 'triangle', f, t, d, p2, 0.006);
      o1(bus, 'sine', f, t, d, p2 * 0.8, 0.006);
    } else {
      var p3 = 0.22 * vel;
      o1(bus, 'sine', f, t, d, p3, 0.006);
      o1(bus, 'triangle', f, t, d * 0.8, p3 * 0.42, 0.005);
      o1(bus, 'sine', f * 2, t, d * 0.35, p3 * 0.12, 0.004);
    }
  }

  function drum(bus, kind, t, vel) {
    if (kind === 'kick') {
      o1(bus, 'sine', 150, t, 0.16, 0.34 * vel, 0.003, 46);
    } else if (kind === 'snare') {
      eNoise(bus, t, 0.085, 0.095 * vel, 1700, 'bandpass');
      o1(bus, 'triangle', 230, t, 0.07, 0.065 * vel, 0.005, 150);
    } else if (kind === 'hat') {
      /* 7.2kHz 하이패스 화이트 노이즈 → 2.6kHz 부드러운 밴드패스 핑크 노이즈 */
      eNoise(bus, t, 0.03, 0.036 * vel, 2600, 'bandpass');
    } else if (kind === 'ohat') {
      eNoise(bus, t, 0.085, 0.034 * vel, 2300, 'bandpass');
    } else if (kind === 'shaker') {
      eNoise(bus, t, 0.05, 0.038 * vel, 2000, 'bandpass');
    } else if (kind === 'clap') {
      eNoise(bus, t, 0.02, 0.075 * vel, 1300, 'bandpass');
      eNoise(bus, t + 0.018, 0.03, 0.058 * vel, 1500, 'bandpass');
    } else if (kind === 'tok') {
      o1(bus, 'triangle', 1050, t, 0.045, 0.06 * vel, 0.005, 820);
    } else if (kind === 'rim') {
      o1(bus, 'triangle', 1700, t, 0.03, 0.045 * vel, 0.005, 1200);
    } else if (kind === 'brush') {
      eNoise(bus, t, 0.14, 0.026 * vel, 1800, 'bandpass');
    }
  }

  /* ---------------- pattern builders ---------------- */
  function melody(bars, spb) {
    spb = spb || 16;
    var out = [];
    for (var b = 0; b < bars.length; b++) {
      for (var i = 0; i < bars[b].length; i++) {
        var e = bars[b][i];
        out.push([b * spb + e[0], e[1], e[2], e[3]]);
      }
    }
    return out;
  }
  function bassBars(roots, spb, pat) {
    var out = [];
    for (var b = 0; b < roots.length; b++) {
      for (var i = 0; i < pat.length; i++) {
        out.push([b * spb + pat[i][0], roots[b] + pat[i][1], pat[i][2], pat[i][3]]);
      }
    }
    return out;
  }
  function chordBars(chords, spb, pat) {
    var out = [];
    for (var b = 0; b < chords.length; b++) {
      for (var i = 0; i < pat.length; i++) {
        out.push([b * spb + pat[i][0], pat[i][1], chords[b], pat[i][2]]);
      }
    }
    return out;
  }
  function percBars(nBars, spb, evs) {
    var out = [];
    for (var b = 0; b < nBars; b++) {
      for (var i = 0; i < evs.length; i++) out.push([evs[i][0], b * spb + evs[i][1], evs[i][2]]);
    }
    return out;
  }
  /* 화음 톤 순환 아르페지오 — pattern 값: k = chord 인덱스 + 3×옥타브 */
  function cycleEvents(chords, spb, gap, pattern, add, vHi, vLo) {
    var out = [], n = 0;
    for (var b = 0; b < chords.length; b++) {
      var ch = chords[b];
      for (var s = 0; s < spb; s += gap) {
        var k = pattern[n % pattern.length];
        var idx = k % ch.length, oct = Math.floor(k / ch.length) * 12;
        out.push([b * spb + s, ch[idx] + add + oct, 1, (n % 2 === 0) ? vHi : vLo]);
        n++;
      }
    }
    return out;
  }

  /* ============================================================
     TRACK DEFINITIONS
     ============================================================ */

  /* ---------- 🐱 main-cat — 모찌 베이커리 (F major · 100 BPM · 마림바 + 패드) ---------- */
  var CH_CAT = [[65, 69, 72], [62, 65, 69], [58, 62, 65], [60, 64, 67]];
  var T_MAIN_CAT = {
    id: 'main-cat', kind: 'main', tag: 'cat', name: '모찌 베이커리', nameEn: 'Mochi Bakery', keyName: 'F major',
    bpm: 100, feverBoost: 1.14, stepsPerBar: 16, loopSteps: 64, gain: 0.9,
    bars: CH_CAT, inst: { lead: 'marimba', chord: 'pad', bass: 'warm' },
    lead: melody([
      [[0, 69, 2.5, .95], [2, 72, 1.5, .8], [4, 77, 2, .95], [6, 76, 1.5, .82], [8, 77, 2.2, 1], [10, 72, 1.5, .8], [12, 69, 1.8, .86], [14, 72, 1.5, .82]],
      [[0, 69, 2.5, .95], [2, 74, 1.5, .8], [4, 77, 2, .95], [6, 76, 1.5, .82], [8, 74, 2.2, 1], [10, 77, 1.5, .8], [12, 69, 1.8, .86], [14, 74, 1.5, .82]],
      [[0, 70, 2.5, .95], [2, 74, 1.5, .8], [4, 77, 2, .95], [6, 79, 1.5, .86], [8, 77, 2.2, 1], [10, 74, 1.5, .8], [12, 70, 1.8, .86], [14, 74, 1.5, .82]],
      [[0, 67, 2.5, .95], [2, 72, 1.5, .8], [4, 76, 2, .95], [6, 74, 1.5, .82], [8, 72, 2.2, 1], [10, 76, 1.5, .86], [12, 79, 1.8, .9], [14, 76, 1.5, .82]]
    ]),
    bass: bassBars([41, 38, 46, 48], 16, [[0, 0, 3, .9], [8, 7, 2, .7], [12, 0, 1.6, .75]]),
    chord: chordBars(CH_CAT, 16, [[0, 12, .5]]),
    perc: percBars(4, 16, [['shaker', 2, .42], ['shaker', 6, .42], ['shaker', 10, .42], ['shaker', 14, .42], ['tok', 4, .5], ['tok', 12, .5]]),
    fever: { inst: 'bell', add: 24, every: 2, seq: [0, 1, 2, 1], dur: .32, vel: .8 }
  };

  /* ---------- 🐶 main-dog — 강아지 산책 (G major · 124 BPM · 피치카토 플럭 + 클랩) ---------- */
  var CH_DOG = [[67, 71, 74], [64, 67, 71], [60, 64, 67], [62, 66, 69]];
  var T_MAIN_DOG = {
    id: 'main-dog', kind: 'main', tag: 'dog', name: '강아지 산책', nameEn: 'Puppy Stroll', keyName: 'G major',
    bpm: 124, feverBoost: 1.13, stepsPerBar: 16, loopSteps: 64, gain: 0.86,
    bars: CH_DOG, inst: { lead: 'pluck', chord: 'stab', bass: 'warm' },
    lead: melody([
      [[0, 74, 1.5, .95], [2, 79, 1.2, .85], [3, 79, 1, .6], [4, 76, 1.5, .9], [6, 74, 1.5, .8], [8, 71, 1.5, .9], [10, 74, 1.5, .8], [12, 76, 1.5, .9], [14, 74, 1.2, .8]],
      [[0, 76, 1.5, .95], [2, 79, 1.2, .85], [3, 79, 1, .6], [4, 76, 1.5, .9], [6, 71, 1.5, .8], [8, 76, 1.5, .9], [10, 74, 1.5, .8], [12, 71, 1.8, .85]],
      [[0, 72, 1.5, .95], [2, 76, 1.2, .85], [4, 79, 1.5, .9], [6, 76, 1.5, .8], [8, 74, 1.5, .9], [10, 72, 1.5, .8], [12, 76, 1.5, .9], [14, 79, 1.2, .85]],
      [[0, 74, 1.5, .95], [2, 78, 1.2, .85], [4, 81, 1.5, .95], [6, 78, 1.5, .8], [8, 76, 1.5, .9], [10, 74, 1.5, .8], [12, 69, 1.5, .85], [14, 74, 1.3, .85]]
    ]),
    bass: bassBars([43, 40, 48, 38], 16, [[0, 0, 1.6, .9], [4, 0, 1.4, .75], [6, 7, 1.2, .7], [8, 0, 1.6, .85], [12, 0, 1.4, .75], [14, 7, 1.2, .7]]),
    chord: chordBars(CH_DOG, 16, [[2, 1, .5], [6, 1, .5], [10, 1, .5], [14, 1, .55]]),
    perc: percBars(4, 16, [['clap', 4, .55], ['clap', 12, .55], ['tok', 2, .45], ['tok', 6, .45], ['tok', 10, .45], ['tok', 14, .45], ['hat', 0, .3], ['hat', 2, .3], ['hat', 4, .3], ['hat', 6, .3], ['hat', 8, .3], ['hat', 10, .3], ['hat', 12, .3], ['hat', 14, .3]]),
    fever: { inst: 'bell', add: 24, every: 2, seq: [1, 2, 0, 2], dur: .3, vel: .8 }
  };

  /* ---------- 🐰 main-bunny — 토끼 오르골 (A major · 138 BPM · 뮤직박스 벨) ---------- */
  var CH_BUNNY = [[69, 73, 76], [66, 69, 73], [62, 66, 69], [64, 68, 71]];
  var T_MAIN_BUNNY = {
    id: 'main-bunny', kind: 'main', tag: 'bunny', name: '토끼 오르골', nameEn: 'Bunny Music Box', keyName: 'A major',
    bpm: 138, feverBoost: 1.12, stepsPerBar: 16, loopSteps: 64, gain: 0.82,
    bars: CH_BUNNY, inst: { lead: 'bell', arp: 'pluck', chord: 'pad', bass: 'warm' },
    lead: melody([
      [[0, 76, 1.5, .9], [1, 81, 1.2, .75], [2, 85, 1.5, .9], [4, 83, 1.5, .85], [6, 81, 1.5, .8], [8, 76, 1.5, .85], [10, 81, 1.5, .8], [12, 85, 1.5, .9], [14, 83, 1.5, .8]],
      [[0, 78, 1.5, .9], [1, 81, 1.2, .75], [2, 85, 1.5, .9], [4, 83, 1.5, .85], [6, 81, 1.5, .8], [8, 78, 1.5, .85], [10, 81, 1.5, .8], [12, 85, 1.5, .9], [14, 81, 1.5, .8]],
      [[0, 74, 1.5, .9], [2, 78, 1.5, .8], [4, 81, 1.5, .9], [6, 83, 1.5, .85], [8, 81, 1.5, .85], [10, 78, 1.5, .8], [12, 74, 1.5, .85], [14, 78, 1.5, .8]],
      [[0, 76, 1.5, .9], [2, 80, 1.5, .82], [4, 83, 1.5, .9], [6, 81, 1.5, .85], [8, 80, 1.5, .85], [10, 76, 1.5, .8], [12, 71, 1.5, .85], [14, 76, 1.5, .85]]
    ]),
    arp: melody([
      [[0, 69, 1, .55], [4, 73, 1, .5], [8, 76, 1, .55], [12, 81, 1, .5]],
      [[0, 66, 1, .55], [4, 69, 1, .5], [8, 73, 1, .55], [12, 78, 1, .5]],
      [[0, 62, 1, .55], [4, 66, 1, .5], [8, 69, 1, .55], [12, 74, 1, .5]],
      [[0, 64, 1, .55], [4, 68, 1, .5], [8, 71, 1, .55], [12, 76, 1, .5]]
    ]),
    bass: bassBars([45, 42, 50, 40], 16, [[0, 0, 3, .85], [8, 7, 2, .62], [12, 0, 1.5, .62]]),
    perc: percBars(4, 16, [['tok', 4, .3], ['tok', 12, .3], ['hat', 2, .22], ['hat', 6, .22], ['hat', 10, .22], ['hat', 14, .22]]),
    fever: { inst: 'bell', add: 24, every: 2, seq: [2, 1, 0, 1], dur: .3, vel: .8 }
  };

  /* ---------- 🐻 main-bear — 곰돌이 왈츠 (D major 3/4 · 96 BPM · 재즈 EP + 브러시) ---------- */
  var CH_BEAR = [[62, 66, 69], [59, 62, 66], [62, 67, 71], [61, 64, 69]];
  var T_MAIN_BEAR = {
    id: 'main-bear', kind: 'main', tag: 'bear', name: '곰돌이 왈츠', nameEn: 'Bear Waltz', keyName: 'D major (3/4)',
    bpm: 96, feverBoost: 1.15, stepsPerBar: 12, loopSteps: 48, gain: 0.86,
    bars: CH_BEAR, inst: { lead: 'ep', chord: 'ep', bass: 'warm' },
    lead: melody([
      [[0, 66, 3, .9], [4, 69, 2, .8], [6, 74, 2, .85], [8, 78, 3, .95]],
      [[0, 74, 3, .9], [4, 71, 2, .8], [6, 66, 2, .8], [8, 71, 3, .9]],
      [[0, 67, 2.5, .85], [4, 71, 2, .8], [6, 74, 2, .85], [8, 79, 3, .95]],
      [[0, 76, 3, .9], [4, 73, 2, .8], [6, 69, 2, .8], [8, 64, 3, .85]]
    ], 12),
    chord: chordBars(CH_BEAR, 12, [[4, 1.4, .5], [8, 1.4, .46]]),
    bass: bassBars([38, 47, 43, 45], 12, [[0, 0, 2.6, .9], [4, 7, 2, .72], [8, 9, 2.2, .76]]),
    perc: percBars(4, 12, [['brush', 4, .5], ['brush', 8, .45], ['hat', 0, .28]]),
    fever: { inst: 'bell', add: 24, every: 2, seq: [0, 2, 1, 2], dur: .34, vel: .78 }
  };

  /* ---------- 🦊 main-fox — 여우 보사노바 (F major · 112 BPM · 플루트 + 나일론 컴핑 + 셰이커) ---------- */
  var CH_FOX = [[57, 60, 64, 65], [57, 60, 62, 65], [58, 62, 65, 67], [58, 60, 64, 67]];
  var T_MAIN_FOX = {
    id: 'main-fox', kind: 'main', tag: 'fox', name: '여우 보사노바', nameEn: 'Fox Bossa', keyName: 'F major (bossa)',
    bpm: 112, feverBoost: 1.13, stepsPerBar: 16, loopSteps: 64, gain: 0.86,
    bars: CH_FOX, inst: { lead: 'flute', chord: 'pluck', bass: 'warm' },
    lead: melody([
      [[0, 76, 3, .85], [4, 72, 2, .75], [8, 69, 2, .8], [12, 72, 2, .8], [14, 76, 1.5, .75]],
      [[0, 74, 3, .85], [4, 69, 2, .75], [8, 65, 2, .8], [12, 69, 2, .8], [14, 72, 1.5, .75]],
      [[0, 70, 3, .85], [4, 74, 2, .75], [8, 67, 2, .8], [12, 70, 2, .8], [14, 74, 1.5, .75]],
      [[0, 72, 3, .85], [4, 76, 2, .75], [8, 67, 2, .8], [12, 76, 2, .8]]
    ]),
    chord: chordBars(CH_FOX, 16, [[0, 1.2, .5], [3, 1.2, .46], [6, 1.2, .5], [10, 1.2, .46], [13, 1.2, .5]]),
    bass: bassBars([41, 38, 43, 48], 16, [[0, 0, 2.4, .9], [6, 7, 1.5, .7], [8, 0, 1.5, .75], [12, 7, 1.2, .68]]),
    perc: percBars(4, 16, [['shaker', 0, .42], ['shaker', 2, .28], ['shaker', 4, .4], ['shaker', 6, .28], ['shaker', 8, .42], ['shaker', 10, .28], ['shaker', 12, .4], ['shaker', 14, .28], ['shaker', 3, .2], ['shaker', 7, .2], ['shaker', 11, .2], ['shaker', 15, .2]]),
    fever: { inst: 'bell', add: 24, every: 2, seq: [0, 1, 2, 3], dur: .32, vel: .75 }
  };

  /* ---------- 🦕 main-dino — 공룡 아케이드 (D minor · 142 BPM · 칩튠 스퀘어 + 칩 베이스) ---------- */
  var CH_DINO = [[62, 65, 69], [58, 62, 65], [60, 65, 69], [60, 64, 67]];
  var T_MAIN_DINO = {
    id: 'main-dino', kind: 'main', tag: 'dino', name: '공룡 아케이드', nameEn: 'Dino Arcade', keyName: 'D minor',
    bpm: 142, feverBoost: 1.12, stepsPerBar: 16, loopSteps: 64, gain: 0.78,
    bars: CH_DINO, inst: { lead: 'chip', chord: 'stab', bass: 'chip' },
    lead: melody([
      [[0, 74, 1.2, .9], [2, 81, 1.2, .85], [4, 86, 1.2, .95], [5, 84, 1, .7], [6, 81, 1.2, .8], [8, 86, 1.2, .95], [9, 89, 1, .75], [10, 88, 1.2, .85], [12, 86, 1.5, .9], [14, 81, 1.2, .8]],
      [[0, 70, 1.2, .9], [2, 77, 1.2, .85], [4, 82, 1.2, .95], [5, 81, 1, .7], [6, 77, 1.2, .8], [8, 82, 1.2, .95], [9, 86, 1, .75], [10, 84, 1.2, .85], [12, 82, 1.5, .9], [14, 77, 1.2, .8]],
      [[0, 65, 1.2, .9], [2, 72, 1.2, .85], [4, 77, 1.2, .95], [5, 76, 1, .7], [6, 72, 1.2, .8], [8, 77, 1.2, .95], [9, 81, 1, .75], [10, 79, 1.2, .85], [12, 77, 1.5, .9], [14, 72, 1.2, .8]],
      [[0, 72, 1.2, .9], [2, 79, 1.2, .85], [4, 84, 1.2, .95], [5, 82, 1, .7], [6, 79, 1.2, .8], [8, 84, 1.2, .95], [9, 88, 1, .75], [10, 86, 1.2, .85], [12, 84, 1.5, .9], [14, 79, 1.2, .8]]
    ]),
    bass: (function () {
      var roots = [38, 46, 41, 48], out = [];
      for (var b = 0; b < 4; b++) {
        var r = roots[b], fifth = (b === 0) ? 45 : (b === 1 ? 53 : (b === 2 ? 48 : 55));
        out.push([b * 16 + 0, r, 1.2, .85], [b * 16 + 2, r, 1.2, .7], [b * 16 + 4, r + 12, 1.2, .8], [b * 16 + 6, r, 1.2, .7],
                 [b * 16 + 8, r, 1.2, .85], [b * 16 + 10, r + 12, 1.2, .8], [b * 16 + 12, r, 1.2, .75], [b * 16 + 14, fifth, 1.2, .72]);
      }
      return out;
    })(),
    perc: percBars(4, 16, [['kick', 0, .8], ['kick', 4, .65], ['kick', 8, .8], ['kick', 12, .65], ['snare', 4, .6], ['snare', 12, .6], ['hat', 2, .4], ['hat', 6, .4], ['hat', 10, .4], ['hat', 14, .4]]),
    fever: { inst: 'bell', add: 24, every: 2, seq: [0, 2, 1, 2], dur: .28, vel: .8 }
  };

  /* ---------- 🍰 main-sweet — 스위트 디저트 팝 (E♭ major · 128 BPM · 칼림바 + 디스코) ---------- */
  var CH_SWEET = [[63, 67, 70], [60, 63, 67], [56, 60, 63], [58, 62, 65]];
  var T_MAIN_SWEET = {
    id: 'main-sweet', kind: 'main', tag: 'sweet', name: '스위트 디저트 팝', nameEn: 'Sweet Dessert Pop', keyName: 'E-flat major',
    bpm: 128, feverBoost: 1.13, stepsPerBar: 16, loopSteps: 64, gain: 0.8,
    bars: CH_SWEET, inst: { lead: 'kalimba', chord: 'stab', bass: 'warm' },
    lead: melody([
      [[0, 70, 1.5, .95], [2, 75, 1.2, .85], [4, 79, 1.5, .95], [6, 77, 1.2, .82], [8, 75, 1.5, .9], [10, 79, 1.2, .85], [12, 84, 1.5, .95], [14, 82, 1.2, .82]],
      [[0, 72, 1.5, .95], [2, 75, 1.2, .85], [4, 79, 1.5, .95], [6, 77, 1.2, .82], [8, 75, 1.5, .9], [10, 72, 1.2, .85], [12, 67, 1.5, .88], [14, 72, 1.2, .82]],
      [[0, 68, 1.5, .95], [2, 72, 1.2, .85], [4, 75, 1.5, .95], [6, 79, 1.2, .82], [8, 77, 1.5, .9], [10, 75, 1.2, .85], [12, 72, 1.5, .88], [14, 68, 1.2, .82]],
      [[0, 70, 1.5, .95], [2, 74, 1.2, .85], [4, 77, 1.5, .95], [6, 75, 1.2, .82], [8, 74, 1.5, .9], [10, 77, 1.2, .85], [12, 82, 1.5, .95], [14, 77, 1.2, .82]]
    ]),
    bass: (function () {
      var roots = [39, 36, 44, 46], out = [];
      for (var b = 0; b < 4; b++) {
        var r = roots[b];
        for (var s = 0; s < 16; s += 2) {
          var oct = (s % 4 === 2) ? 12 : 0;
          out.push([b * 16 + s, r + oct, 1.4, (s % 4 === 0) ? .85 : .68]);
        }
      }
      return out;
    })(),
    chord: chordBars(CH_SWEET, 16, [[6, 1, .5], [14, 1, .5]]),
    perc: percBars(4, 16, [['kick', 0, .82], ['kick', 4, .72], ['kick', 8, .82], ['kick', 12, .72], ['clap', 4, .55], ['clap', 12, .55], ['ohat', 2, .42], ['ohat', 6, .42], ['ohat', 10, .42], ['ohat', 14, .42]]),
    fever: { inst: 'bell', add: 24, every: 2, seq: [1, 2, 0, 2], dur: .3, vel: .8 }
  };

  /* ---------- 🃏 match — 차분하고 집중되는 퍼즐 BGM 3종 ---------- */
  var CH_M_EASY = [[60, 64, 67], [57, 60, 64], [57, 60, 65], [59, 62, 67]];
  var T_MATCH_EASY = {
    id: 'match-easy', kind: 'match', tag: 'easy', name: '퍼즐 · 새벽 창가', nameEn: 'Puzzle · Dawn Window', keyName: 'C major',
    bpm: 84, feverBoost: 1, stepsPerBar: 16, loopSteps: 64, gain: 0.82,
    bars: CH_M_EASY, inst: { lead: 'ep', chord: 'pad', bass: 'warm' },
    lead: melody([
      [[0, 76, 3, .8], [4, 79, 2, .7], [8, 76, 2, .72], [12, 74, 3, .75]],
      [[0, 72, 3, .8], [4, 76, 2, .7], [8, 72, 2, .72], [12, 69, 3, .75]],
      [[0, 72, 3, .8], [4, 77, 2, .7], [8, 81, 2, .72], [12, 79, 3, .78]],
      [[0, 79, 3, .8], [4, 76, 2, .7], [8, 74, 2, .72], [12, 72, 3, .75]]
    ]),
    bass: bassBars([48, 45, 41, 43], 16, [[0, 0, 4, .8], [8, 7, 2, .6], [12, 12, 2, .55]]),
    chord: chordBars(CH_M_EASY, 16, [[0, 14, .42]]),
    perc: percBars(4, 16, [['shaker', 4, .22], ['shaker', 12, .22]]),
    fever: null
  };

  var CH_M_NORMAL = [[62, 66, 69], [59, 62, 66], [62, 67, 71], [61, 64, 69]];
  var T_MATCH_NORMAL = {
    id: 'match-normal', kind: 'match', tag: 'normal', name: '퍼즐 · 창가의 오후', nameEn: 'Puzzle · Afternoon Window', keyName: 'D major',
    bpm: 94, feverBoost: 1, stepsPerBar: 16, loopSteps: 64, gain: 0.82,
    bars: CH_M_NORMAL, inst: { lead: 'kalimba', arp: 'kalimba', chord: 'pad', bass: 'warm' },
    lead: melody([
      [[0, 78, 2, .85], [4, 81, 2, .75], [8, 78, 2, .78], [12, 74, 3, .8]],
      [[0, 74, 2, .85], [4, 78, 2, .75], [8, 74, 2, .78], [12, 71, 3, .8]],
      [[0, 71, 2, .85], [4, 74, 2, .75], [8, 79, 2, .75], [12, 78, 3, .8]],
      [[0, 76, 2, .85], [4, 73, 2, .75], [8, 69, 3, .78], [12, 76, 3, .8]]
    ]),
    arp: cycleEvents(CH_M_NORMAL, 16, 2, [0, 1, 2, 1], 12, .58, .46),
    bass: bassBars([38, 47, 43, 45], 16, [[0, 0, 3.4, .82], [8, 7, 2.4, .62]]),
    chord: chordBars(CH_M_NORMAL, 16, [[0, 14, .4]]),
    perc: percBars(4, 16, [['rim', 4, .28], ['rim', 12, .28], ['shaker', 2, .2], ['shaker', 6, .2], ['shaker', 10, .2], ['shaker', 14, .2]]),
    fever: null
  };

  var CH_M_HARD = [[57, 60, 64], [57, 60, 65], [57, 62, 65], [56, 59, 64]];
  var T_MATCH_HARD = {
    id: 'match-hard', kind: 'match', tag: 'hard', name: '퍼즐 · 집중 모드', nameEn: 'Puzzle · Focus Mode', keyName: 'A minor',
    bpm: 104, feverBoost: 1, stepsPerBar: 16, loopSteps: 64, gain: 0.8,
    bars: CH_M_HARD, inst: { lead: 'ep', arp: 'marimba', chord: 'pad', bass: 'warm' },
    lead: melody([
      [[0, 76, 3, .85], [4, 72, 2, .75], [8, 76, 2, .78], [12, 79, 3, .82]],
      [[0, 77, 3, .85], [4, 72, 2, .75], [8, 77, 2, .78], [12, 76, 3, .8]],
      [[0, 74, 3, .85], [4, 77, 2, .75], [8, 74, 2, .78], [12, 69, 3, .8]],
      [[0, 71, 3, .85], [4, 76, 2, .75], [8, 74, 2, .78], [12, 71, 3, .8]]
    ]),
    arp: cycleEvents(CH_M_HARD, 16, 2, [0, 1, 2, 1], 0, .55, .44),
    bass: bassBars([45, 41, 38, 40], 16, [[0, 0, 1.6, .8], [4, 0, 1.6, .64], [8, 0, 1.6, .74], [12, 7, 1.6, .64]]),
    chord: chordBars(CH_M_HARD, 16, [[0, 14, .38]]),
    perc: percBars(4, 16, [['shaker', 2, .24], ['shaker', 6, .24], ['shaker', 10, .24], ['shaker', 14, .24], ['tok', 4, .26], ['tok', 12, .26]]),
    fever: null
  };

  /* ---------- 🔨 whack — 뿅망치 3단계 전용 BGM (+ 피버 가속) ---------- */
  var CH_W_EASY = [[60, 64, 67], [57, 60, 64], [57, 60, 65], [59, 62, 67]];
  var T_WHACK_EASY = {
    id: 'whack-easy', kind: 'whack', tag: 'easy', name: '뿅망치 · 베이커리 카페', nameEn: 'Whack · Bakery Café', keyName: 'C major',
    bpm: 116, feverBoost: 1.15, stepsPerBar: 16, loopSteps: 64, gain: 0.86,
    bars: CH_W_EASY, inst: { lead: 'marimba', chord: 'pad', bass: 'warm' },
    lead: melody([
      [[0, 67, 1.5, .95], [2, 72, 1.2, .82], [4, 76, 1.5, .95], [6, 72, 1.2, .82], [8, 74, 1.5, .9], [10, 76, 1.2, .85], [12, 79, 1.5, .95], [14, 76, 1.2, .8]],
      [[0, 69, 1.5, .95], [2, 72, 1.2, .82], [4, 76, 1.5, .95], [6, 72, 1.2, .82], [8, 74, 1.2, .88], [10, 72, 1.2, .82], [12, 69, 1.5, .88], [14, 72, 1.2, .8]],
      [[0, 69, 1.5, .95], [2, 72, 1.2, .82], [4, 77, 1.5, .95], [6, 76, 1.2, .85], [8, 74, 1.2, .88], [10, 72, 1.2, .82], [12, 69, 1.5, .88], [14, 72, 1.2, .8]],
      [[0, 71, 1.5, .95], [2, 74, 1.2, .82], [4, 79, 1.5, .95], [6, 74, 1.2, .82], [8, 76, 1.2, .88], [10, 74, 1.2, .82], [12, 71, 1.5, .88], [14, 67, 1.2, .85]]
    ]),
    bass: bassBars([48, 45, 41, 43], 16, [[0, 0, 2.5, .85], [6, 7, 1.2, .6], [8, 0, 1.5, .75], [12, 7, 1.2, .6], [14, 0, 1.2, .65]]),
    chord: chordBars(CH_W_EASY, 16, [[0, 10, .42]]),
    perc: percBars(4, 16, [['shaker', 2, .42], ['shaker', 6, .42], ['shaker', 10, .42], ['shaker', 14, .42], ['tok', 4, .5], ['tok', 12, .5]]),
    fever: { inst: 'bell', add: 24, every: 2, seq: [0, 1, 2, 1], dur: .3, vel: .85 }
  };

  var CH_W_NORMAL = [[67, 71, 74], [64, 67, 71], [60, 64, 67], [62, 66, 69]];
  var T_WHACK_NORMAL = {
    id: 'whack-normal', kind: 'whack', tag: 'normal', name: '뿅망치 · 피치카토 팝', nameEn: 'Whack · Pizzicato Pop', keyName: 'G major',
    bpm: 134, feverBoost: 1.14, stepsPerBar: 16, loopSteps: 64, gain: 0.8,
    bars: CH_W_NORMAL, inst: { lead: 'chip', chord: 'pluck', bass: 'chip' },
    lead: melody([
      [[0, 71, 1, .9], [2, 74, 1, .85], [4, 79, 1.2, .95], [5, 74, .8, .65], [6, 76, 1, .85], [8, 74, 1, .88], [10, 71, 1, .85], [12, 74, 1, .85], [14, 79, 1, .9]],
      [[0, 71, 1, .9], [2, 76, 1, .85], [4, 79, 1.2, .95], [5, 76, .8, .65], [6, 78, 1, .85], [8, 76, 1, .88], [10, 71, 1, .85], [12, 76, 1, .85], [14, 79, 1, .9]],
      [[0, 72, 1, .9], [2, 76, 1, .85], [4, 79, 1.2, .95], [5, 76, .8, .65], [6, 78, 1, .85], [8, 79, 1, .88], [10, 76, 1, .85], [12, 72, 1, .85], [14, 76, 1, .9]],
      [[0, 74, 1, .9], [2, 78, 1, .85], [4, 81, 1.2, .95], [5, 78, .8, .65], [6, 79, 1, .85], [8, 81, 1, .88], [10, 78, 1, .85], [12, 74, 1, .85], [14, 69, 1, .88]]
    ]),
    chord: chordBars(CH_W_NORMAL, 16, [[2, .9, .5], [6, .9, .5], [10, .9, .5], [14, .9, .52]]),
    bass: (function () {
      var roots = [43, 40, 48, 38], out = [];
      for (var b = 0; b < 4; b++) {
        var r = roots[b];
        var seq = [r, r, r + 12, r, r, r + 12, r, r + 7];
        for (var i = 0; i < 8; i++) out.push([b * 16 + i * 2, seq[i], 1.2, (i % 2 === 0) ? .82 : .68]);
      }
      return out;
    })(),
    perc: percBars(4, 16, [['hat', 0, .36], ['hat', 2, .3], ['hat', 4, .36], ['hat', 6, .3], ['hat', 8, .36], ['hat', 10, .3], ['hat', 12, .36], ['hat', 14, .3], ['tok', 4, .45], ['tok', 12, .45], ['kick', 0, .5], ['kick', 8, .5]]),
    fever: { inst: 'bell', add: 24, every: 2, seq: [1, 2, 0, 2], dur: .28, vel: .85 }
  };

  var CH_W_HARD = [[57, 60, 64], [53, 57, 60], [55, 59, 62], [57, 60, 64]];
  var T_WHACK_HARD = {
    id: 'whack-hard', kind: 'whack', tag: 'hard', name: '뿅망치 · 아케이드 추격', nameEn: 'Whack · Arcade Chase', keyName: 'A minor',
    bpm: 154, feverBoost: 1.12, stepsPerBar: 16, loopSteps: 64, gain: 0.74,
    bars: CH_W_HARD, inst: { lead: 'saw', chord: 'stab', bass: 'saw' },
    lead: cycleEvents(CH_W_HARD, 16, 1, [0, 1, 2, 3, 1, 2, 3, 2], 12, .82, .58),
    bass: (function () {
      var roots = [45, 41, 43, 45], out = [];
      for (var b = 0; b < 4; b++) {
        var r = roots[b];
        var seq = [r, r, r + 12, r, r, r + 12, r, r + 7];
        for (var i = 0; i < 8; i++) out.push([b * 16 + i * 2, seq[i], 1.1, (i % 2 === 0) ? .85 : .68]);
      }
      return out;
    })(),
    perc: percBars(4, 16, [['kick', 0, .85], ['kick', 4, .7], ['kick', 8, .85], ['kick', 12, .7], ['snare', 4, .62], ['snare', 12, .62], ['hat', 2, .45], ['hat', 6, .45], ['hat', 10, .45], ['hat', 14, .45]]),
    fever: { inst: 'bell', add: 24, every: 2, seq: [2, 1, 0, 1], dur: .26, vel: .85 }
  };

  var TRACK_LIST = [T_MAIN_CAT, T_MAIN_DOG, T_MAIN_BUNNY, T_MAIN_BEAR, T_MAIN_FOX, T_MAIN_DINO, T_MAIN_SWEET,
                    T_MATCH_EASY, T_MATCH_NORMAL, T_MATCH_HARD,
                    T_WHACK_EASY, T_WHACK_NORMAL, T_WHACK_HARD];
  var TRACKS = {};
  (function () {
    for (var i = 0; i < TRACK_LIST.length; i++) TRACKS[TRACK_LIST[i].id] = TRACK_LIST[i];
  })();

  /* step → events 인덱스 (트랙당 1회) */
  function indexDef(def) {
    if (def._idx) return def._idx;
    var idx = { lead: {}, arp: {}, bass: {}, chord: {}, perc: {} };
    var i, k, e;
    for (i = 0; def.lead && i < def.lead.length; i++) { e = def.lead[i]; (idx.lead[e[0]] || (idx.lead[e[0]] = [])).push(e); }
    for (i = 0; def.arp && i < def.arp.length; i++) { e = def.arp[i]; (idx.arp[e[0]] || (idx.arp[e[0]] = [])).push(e); }
    for (i = 0; def.bass && i < def.bass.length; i++) { e = def.bass[i]; (idx.bass[e[0]] || (idx.bass[e[0]] = [])).push(e); }
    for (i = 0; def.chord && i < def.chord.length; i++) { e = def.chord[i]; (idx.chord[e[0]] || (idx.chord[e[0]] = [])).push(e); }
    for (i = 0; def.perc && i < def.perc.length; i++) { e = def.perc[i]; (idx.perc[e[1]] || (idx.perc[e[1]] = [])).push(e); }
    def._idx = idx;
    return idx;
  }

  /* ---------------- scheduler ---------------- */
  function bgmStepLen() {
    var d = bgm.def;
    if (!d) return 0.15;
    var bpm = d.bpm * ((bgm.fever && d.feverBoost) ? d.feverBoost : 1);
    return 60 / bpm / 4;                 // 16분음표 1칸
  }

  function scheduleStep(step, t) {
    var def = bgm.def, bus = bgm.bus;
    if (!def || !bus) return;
    var sd = bgmStepLen();
    var spb = def.stepsPerBar;
    var bar = Math.floor(step / spb), s = step - bar * spb;
    var chord = def.bars[bar] || def.bars[0];
    var idx = indexDef(def);
    var arr, i, n, e;

    arr = idx.lead[step];
    if (arr) for (i = 0; i < arr.length; i++) { e = arr[i]; INST[def.inst.lead](bus, midiHz(e[1]), t, e[2] * sd, e[3]); }
    arr = idx.arp[step];
    if (arr) for (i = 0; i < arr.length; i++) { e = arr[i]; INST[def.inst.arp](bus, midiHz(e[1]), t, e[2] * sd, e[3]); }
    arr = idx.bass[step];
    if (arr) for (i = 0; i < arr.length; i++) { e = arr[i]; bassNote(bus, def.inst.bass, midiHz(e[1]), t, e[2] * sd, e[3]); }
    arr = idx.chord[step];
    if (arr) for (i = 0; i < arr.length; i++) {
      e = arr[i];
      for (n = 0; n < e[2].length; n++) INST[def.inst.chord](bus, midiHz(e[2][n]), t + n * 0.012, e[1] * sd, e[3]);
    }
    arr = idx.perc[step];
    if (arr) for (i = 0; i < arr.length; i++) drum(bus, arr[i][0], t, arr[i][2]);
    bgm.notes += 1; bgm.lastNoteAt = t;

    /* 🔥 피버 레이어 — 반짝이는 고음 아르페지오 + 화음 */
    if (bgm.fever && def.fever) {
      var fv = def.fever;
      if (s % fv.every === 0) {
        var k = fv.seq[((s / fv.every) | 0) % fv.seq.length];
        INST[fv.inst](bus, midiHz(chord[k % chord.length] + fv.add), t, fv.dur, fv.vel);
      }
      if (s === 0) {
        for (n = 0; n < chord.length; n++) INST[fv.inst](bus, midiHz(chord[n] + fv.add - 12), t + n * 0.02, fv.dur * 1.5, fv.vel * 0.7);
      }
    }
  }

  function bgmTick() {
    if (!bgm.active || !bgm.def || !ctx) return;
    if (!bgmOn || hiddenPaused) return;
    if (ctx.state !== 'running' || muted) { bgm.nextTime = ctx.currentTime + 0.08; return; }
    var now = ctx.currentTime;
    /* 메인 스레드가 물리/렌더링으로 잠깐 멈춰도 끊기지 않도록 0.35초 미리 스케줄한다.
       (lookahead 0.14초는 안드로이드 WebView 에서 버퍼 언더런·지직거림을 만들었다) */
    if (bgm.nextTime < now - 0.10) bgm.nextTime = now + 0.06;
    var guard = 0;
    while (bgm.nextTime < now + 0.35 && guard < 80) {
      scheduleStep(bgm.step, bgm.nextTime);
      bgm.step = (bgm.step + 1) % bgm.def.loopSteps;
      bgm.nextTime += bgmStepLen();
      guard++;
    }
  }
  function startBgmLoop() { if (!bgm.timer) bgm.timer = setInterval(bgmTick, 25); }
  function stopBgmLoop() { if (bgm.timer) { clearInterval(bgm.timer); bgm.timer = 0; } }

  function busTarget(def) {
    if (!def) return 0.0001;
    var g = def.gain * (bgm.ducked ? 0.34 : 1);
    if (!bgmOn || hiddenPaused) return 0.0001;
    return g;
  }
  function fadeBus(bus, target, seconds) {
    if (!bus) return;
    try {
      var now = ctx.currentTime;
      if (typeof bus.gain.cancelAndHoldAtTime === 'function') bus.gain.cancelAndHoldAtTime(now);
      else bus.gain.cancelScheduledValues(now);
      bus.gain.linearRampToValueAtTime(Math.max(0.0001, target), now + Math.max(0.05, seconds || 0.1));
    } catch (e) { try { bus.gain.value = target; } catch (e2) {} }
  }
  function killBus(bus, delayMs) {
    if (!bus) return;
    var old = bus, oldTone = bus.__tone || null;
    setTimeout(function () {
      try { old.gain.value = 0; old.disconnect(); } catch (e) {}
      try { if (oldTone) oldTone.disconnect(); } catch (e2) {}
      bgm.buses = Math.max(0, bgm.buses - 1);
    }, delayMs || 240);
  }

  /* 트랙별 따뜻한 로우패스 — 1.95~2.2kHz, 거친 고조파를 부드럽게 눕힌다 */
  var TRACK_LP = {
    'main-cat': 2100, 'main-dog': 2200, 'main-bunny': 2200, 'main-bear': 1950,
    'main-fox': 2000, 'main-dino': 2200, 'main-sweet': 2200,
    'match-easy': 2100, 'match-normal': 2200, 'match-hard': 2100,
    'whack-easy': 2150, 'whack-normal': 2200, 'whack-hard': 2200
  };

  function loadTrack(id, opts) {
    opts = opts || {};
    var def = TRACKS[id];
    if (!def || !ensure()) return false;
    if (ctx.state === 'suspended') {
      var pr = ctx.resume();
      if (pr && pr.catch) pr.catch(function () {});
    }
    var old = bgm.bus;
    if (old) { fadeBus(old, 0.0001, 0.12); killBus(old, 260); }
    var bus = ctx.createGain();
    bus.gain.value = 0.0001;
    var trackLp = ctx.createBiquadFilter();
    trackLp.type = 'lowpass'; trackLp.frequency.value = TRACK_LP[id] || 2100; trackLp.Q.value = 0.5;
    bus.connect(trackLp); trackLp.connect(bgmGain);
    bus.__tone = trackLp;
    bgm.buses += 1;
    bgm.def = def; bgm.trackId = id; bgm.kind = def.kind;
    bgm.bus = bus;
    bgm.step = 0;
    bgm.fever = !!opts.fever;
    bgm.ducked = !!opts.ducked;
    bgm.active = true;
    bgm.startedAt = ctx.currentTime;
    bgm.nextTime = ctx.currentTime + 0.08;
    bgm.notes = 0; bgm.lastNoteAt = 0;
    bgm.switches += 1;
    ensureProbe();
    bgm.history.push(id);
    if (bgm.history.length > 16) bgm.history.shift();
    fadeBus(bus, busTarget(def), 0.09);
    startBgmLoop();
    return true;
  }

  function stopTrack() {
    stopBgmLoop();
    if (bgm.bus) { fadeBus(bgm.bus, 0.0001, 0.1); killBus(bgm.bus, 220); bgm.bus = null; }
    bgm.active = false; bgm.kind = null; bgm.trackId = null; bgm.def = null; bgm.step = 0;
    bgm.fever = false; bgm.ducked = false;
  }

  function applyBgmDuck(ducked) {
    bgm.ducked = !!ducked;
    if (bgm.bus && bgm.def) fadeBus(bgm.bus, busTarget(bgm.def), 0.15);
  }

  /* ---------------- high-level routing ---------------- */
  function mainTrackId(theme) { return TRACKS['main-' + theme] ? ('main-' + theme) : 'main-cat'; }

  function startMainNow() {
    if (!HAS_WA || modalKind || !mainWanted) return false;
    return loadTrack(mainTrackId(mainTheme), { fever: mainFever, ducked: mainDucked });
  }

  function bgmGameStart() {
    mainWanted = true; mainDucked = false; mainFever = false;
    if (!HAS_WA) { elBgmGameStart(); return; }
    if (modalKind) return;                 // 모달 BGM 이 끝나면 그때 본게임 곡으로 복귀
    ensure(); unlock();
    startMainNow();
  }

  function bgmGameOver() {
    mainDucked = true;
    if (!HAS_WA) { elBgmGameOver(); return; }
    if (modalKind) return;
    if (bgm.active && bgm.kind === 'main') applyBgmDuck(true);
  }

  function mainBgmTheme(themeId) {
    if (!TRACKS['main-' + themeId]) themeId = 'cat';
    var changed = themeId !== mainTheme;
    mainTheme = themeId;
    if (!HAS_WA || !changed) return mainTheme;
    if (bgmOn && mainWanted && !modalKind && bgm.active && bgm.kind === 'main') {
      ensure();
      loadTrack(mainTrackId(mainTheme), { fever: mainFever, ducked: mainDucked });
    }
    return mainTheme;
  }

  function mainBgmFever(on) {
    mainFever = !!on;
    if (bgm.active && bgm.kind === 'main') bgm.fever = mainFever;
    return mainFever;
  }

  function whackBgmStart(diff) {
    if (!TRACKS['whack-' + diff]) diff = 'normal';
    modalKind = 'whack'; modalDiff = diff; modalFever = false; modalDucked = false;
    if (resumeTimer) { clearTimeout(resumeTimer); resumeTimer = 0; }
    if (!HAS_WA) return null;
    ensure(); unlock();
    loadTrack('whack-' + diff, { fever: false, ducked: false });
    return 'whack-' + diff;
  }
  function whackBgmFever(on) {
    modalFever = !!on;
    if (bgm.active && bgm.kind === 'whack') bgm.fever = modalFever;
    return bgm.fever;
  }
  function whackBgmDuck(on) {
    modalDucked = !!on;
    if (bgm.active && bgm.kind === 'whack') applyBgmDuck(modalDucked);
    return modalDucked;
  }
  function whackBgmStop() {
    if (modalKind !== 'whack') return false;
    modalKind = null; modalDiff = ''; modalFever = false; modalDucked = false;
    if (!HAS_WA) { elBgmResume(); return true; }
    stopTrack();
    scheduleMainResume();
    return true;
  }

  function matchBgmStart(diff) {
    if (!TRACKS['match-' + diff]) diff = 'easy';
    modalKind = 'match'; modalDiff = diff; modalFever = false; modalDucked = false;
    if (resumeTimer) { clearTimeout(resumeTimer); resumeTimer = 0; }
    if (!HAS_WA) return null;
    ensure(); unlock();
    loadTrack('match-' + diff, { fever: false, ducked: false });
    return 'match-' + diff;
  }
  function matchBgmFever(on) {
    modalFever = !!on;
    if (bgm.active && bgm.kind === 'match') bgm.fever = modalFever;
    return bgm.fever;
  }
  function matchBgmDuck(on) {
    modalDucked = !!on;
    if (bgm.active && bgm.kind === 'match') applyBgmDuck(modalDucked);
    return modalDucked;
  }
  function matchBgmStop() {
    if (modalKind !== 'match') return false;
    modalKind = null; modalDiff = ''; modalFever = false; modalDucked = false;
    if (!HAS_WA) { elBgmResume(); return true; }
    stopTrack();
    scheduleMainResume();
    return true;
  }

  function scheduleMainResume() {
    if (resumeTimer) clearTimeout(resumeTimer);
    if (!mainWanted || !bgmOn) { resumeTimer = 0; return; }
    resumeTimer = setTimeout(function () {
      resumeTimer = 0;
      if (!modalKind && mainWanted && bgmOn) startMainNow();
    }, 45);
  }

  /* ---------------- toggle / pause / state ---------------- */
  function setBgmOn(on) {
    bgmOn = !!on;
    if (!HAS_WA) { elSetBgmOn(bgmOn); return; }
    if (!bgmOn) {
      stopBgmLoop();
      if (bgm.bus) fadeBus(bgm.bus, 0.0001, 0.08);
      return;
    }
    ensure(); unlock();
    if (modalKind) {
      var want = (modalKind === 'whack' ? 'whack-' : 'match-') + (modalDiff || (modalKind === 'whack' ? 'normal' : 'easy'));
      if (!bgm.active || bgm.trackId !== want) loadTrack(want, { fever: modalFever, ducked: modalDucked });
      else { bgm.nextTime = ctx.currentTime + 0.04; startBgmLoop(); fadeBus(bgm.bus, busTarget(bgm.def), 0.08); }
    } else if (mainWanted) {
      if (!bgm.active || bgm.kind !== 'main') startMainNow();
      else { bgm.nextTime = ctx.currentTime + 0.04; startBgmLoop(); fadeBus(bgm.bus, busTarget(bgm.def), 0.08); }
    }
  }

  function bgmPause() {
    if (!HAS_WA) { elBgmPause(); return; }
    hiddenPaused = true;
    stopBgmLoop();
    if (bgm.bus) fadeBus(bgm.bus, 0.0001, 0.06);
  }
  function bgmResume() {
    if (!HAS_WA) { elBgmResume(); return; }
    hiddenPaused = false;
    if (!bgm.active || !bgmOn) return;
    if (ctx) bgm.nextTime = ctx.currentTime + 0.05;
    if (bgm.bus) fadeBus(bgm.bus, busTarget(bgm.def), 0.1);
    startBgmLoop();
  }

  function bgmPlaying() { return !!(bgm.active && bgmOn && !hiddenPaused && ctx && ctx.state === 'running'); }

  function bgmState() {
    var def = bgm.def;
    var bpm = def ? def.bpm * ((bgm.fever && def.feverBoost) ? def.feverBoost : 1) : 0;
    var sd = def ? 60 / (bpm || 60) / 4 : 0;
    var dur = def ? +(def.loopSteps * sd).toFixed(2) : null;
    var cur = (def && ctx) ? Math.max(0, ctx.currentTime - bgm.startedAt) : 0;
    if (!HAS_WA) return elBgmState();
    return {
      ok: true, engine: 'webaudio',
      on: bgmOn, wanted: mainWanted, ducked: bgm.ducked, paused: !bgmPlaying(),
      volume: bgm.bus ? +bgm.bus.gain.value.toFixed(4) : 0,
      target: +(bgm.active ? busTarget(def) : 0.0001).toFixed(4),
      currentTime: +cur.toFixed(2), duration: dur, readyState: 4, loop: true,
      src: 'synth:' + (bgm.trackId || 'none'), error: null,
      active: !!bgm.active, kind: bgm.kind, trackId: bgm.trackId,
      name: def ? def.name : null, nameEn: def ? def.nameEn : null, key: def ? def.keyName : null,
      theme: mainTheme, diff: modalKind ? modalDiff : null,
      bpm: +bpm.toFixed(1), baseBpm: def ? def.bpm : 0,
      fever: !!bgm.fever, feverBoost: def ? (def.feverBoost || 1) : 1,
      feverBpm: def ? +(def.bpm * (def.feverBoost || 1)).toFixed(1) : 0,
      step: bgm.step, loopSteps: def ? def.loopSteps : 0, notes: bgm.notes,
      lastNoteAge: (ctx && bgm.lastNoteAt) ? +(ctx.currentTime - bgm.lastNoteAt).toFixed(2) : null,
      level: bgmLevel(),
      switches: bgm.switches, activeTracks: bgm.buses, history: bgm.history.slice(-10),
      modalKind: modalKind, mainWanted: mainWanted, mainDucked: mainDucked, mainFever: mainFever,
      modalDucked: modalDucked, modalFever: modalFever,
      hidden: hiddenPaused, muted: muted, ctxState: ctx ? ctx.state : 'none',
      latencyHint: ctxLatencyHint,
      buses: { sfx: sfxGain ? +sfxGain.gain.value.toFixed(3) : null, bgm: bgmGain ? +bgmGain.gain.value.toFixed(3) : null, limiter: !!limiter },
      limiter: limiter ? { threshold: limiter.threshold.value, knee: limiter.knee.value, ratio: limiter.ratio.value, attack: limiter.attack.value, release: limiter.release.value } : null,
      masterGain: master ? +master.gain.value.toFixed(3) : null,
      elementPaused: bgmEl ? !!bgmEl.paused : null,
      elementSrc: bgmEl ? (bgmEl.currentSrc || bgmEl.src || '') : ''
    };
  }

  function bgmTracks() {
    var out = [];
    for (var i = 0; i < TRACK_LIST.length; i++) {
      var d = TRACK_LIST[i];
      out.push({ id: d.id, kind: d.kind, tag: d.tag, name: d.name, nameEn: d.nameEn, key: d.keyName, bpm: d.bpm, feverBoost: d.feverBoost || 1, gain: d.gain, bars: d.bars.length, stepsPerBar: d.stepsPerBar });
    }
    return out;
  }

  function initBgm(el, on) {
    bgmEl = el || document.getElementById('bgm');
    bgmOn = on !== false;
    if (!bgmEl) return;
    bgmEl.loop = true;
    try { bgmEl.volume = 0; } catch (e) {}
    if (HAS_WA) {
      /* Web Audio 테마 BGM 을 쓰므로 mp3 엘리먼트는 재생하지 않는다 (이중 재생 0) */
      try { bgmEl.preload = 'none'; bgmEl.pause(); } catch (e) {}
      return;
    }
    elInitBgm(bgmEl, bgmOn);
  }

  /* ---------------- HTMLAudioElement 폴백 (Web Audio 미지원 환경 전용) ---------------- */
  var BGM_VOL = 0.32, BGM_DUCK = 0.10, BGM_FADE_STEP = 0.012, BGM_TICK = 40;
  var elFadeTimer = null, elWanted = false, elDucked = false;
  function elTarget() { return elDucked ? BGM_DUCK : BGM_VOL; }
  function elStopFade() { if (elFadeTimer) { clearInterval(elFadeTimer); elFadeTimer = null; } }
  function elFadeTo(target, onDone) {
    if (!bgmEl) return;
    elStopFade();
    if (Math.abs(bgmEl.volume - target) < 0.002) {
      try { bgmEl.volume = target; } catch (e) {}
      if (onDone) onDone();
      return;
    }
    elFadeTimer = setInterval(function () {
      if (!bgmEl) { elStopFade(); return; }
      var v = bgmEl.volume;
      var next = v < target ? Math.min(target, v + BGM_FADE_STEP) : Math.max(target, v - BGM_FADE_STEP);
      try { bgmEl.volume = next; } catch (e) {}
      if (next === target) { elStopFade(); if (onDone) onDone(); }
    }, BGM_TICK);
  }
  function elPlay() {
    if (!bgmEl || !bgmOn) return;
    elWanted = true;
    if (bgmEl.paused) {
      try { bgmEl.volume = 0; } catch (e) {}
      var p = bgmEl.play();
      if (p && p.catch) p.catch(function () {});
    }
    elFadeTo(elTarget());
  }
  function elInitBgm(el, on) {
    bgmOn = on !== false;
    el.addEventListener('ended', function () {
      if (!bgmOn || !elWanted) return;
      try { el.currentTime = 0; } catch (e) {}
      var p = el.play();
      if (p && p.catch) p.catch(function () {});
    });
  }
  function elSetBgmOn(on) {
    if (!bgmEl) return;
    if (on) { elWanted = true; if (bgmEl.paused) { var p = bgmEl.play(); if (p && p.catch) p.catch(function () {}); } elFadeTo(elTarget()); }
    else { elWanted = false; elFadeTo(0, function () { try { bgmEl.pause(); } catch (e) {} }); }
  }
  function elBgmGameStart() { elDucked = false; if (bgmOn) elPlay(); }
  function elBgmGameOver() { elDucked = true; if (bgmEl && !bgmEl.paused) elFadeTo(BGM_DUCK); }
  function elBgmPause() { if (!bgmEl) return; elStopFade(); if (!bgmEl.paused) { try { bgmEl.pause(); } catch (e) {} } }
  function elBgmResume() {
    if (!bgmEl || !bgmOn || !elWanted) return;
    if (bgmEl.paused) { var p = bgmEl.play(); if (p && p.catch) p.catch(function () {}); }
    elFadeTo(elTarget());
  }
  function elBgmState() {
    if (!bgmEl) return { ok: false };
    return {
      ok: true, engine: 'element', on: bgmOn, wanted: elWanted, ducked: elDucked,
      paused: bgmEl.paused, volume: +bgmEl.volume.toFixed(3), target: elTarget(),
      currentTime: +bgmEl.currentTime.toFixed(2),
      duration: isFinite(bgmEl.duration) ? +bgmEl.duration.toFixed(2) : null,
      readyState: bgmEl.readyState, loop: bgmEl.loop,
      src: bgmEl.currentSrc || bgmEl.src, error: bgmEl.error ? bgmEl.error.code : null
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
    bgmState: bgmState,
    bgmTracks: bgmTracks,
    bgmLevel: bgmLevel,
    mainBgmTheme: mainBgmTheme,
    mainBgmFever: mainBgmFever,
    whackBgmStart: whackBgmStart,
    whackBgmFever: whackBgmFever,
    whackBgmDuck: whackBgmDuck,
    whackBgmStop: whackBgmStop,
    matchBgmStart: matchBgmStart,
    matchBgmFever: matchBgmFever,
    matchBgmDuck: matchBgmDuck,
    matchBgmStop: matchBgmStop
  };
})();

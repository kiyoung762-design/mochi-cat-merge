/* ============================================================
   MOCHI CAT MERGE — 🔨 모찌 뿅망치 (whack-a-mole mini-game)
   3×3 bakery wood holes · real mochi cat characters · gold ×3 · bomb · fever ×2
   © DAONSOFT
   ============================================================ */
(function () {
  'use strict';

  var I18N = (window.MOCHI_I18N && window.MOCHI_I18N.dict) || {};
  var LS_BEST = 'mochi.whackBest';
  var LS_DIFF = 'mochi.whackDiff';
  var HOLES = 9;
  var COMBO_FEVER = 5;          // 이 콤보 이상이면 피버 타임
  var BASE_POINT = 100;
  var GOLD_MULT = 3;            // 황금 모찌 ×3
  var FEVER_MULT = 2;           // 피버 ×2
  var BOMB_PENALTY = 150;       // 폭탄 감점
  var FEVER_SPEED = 0.8;        // 피버 속도 업 (유지 시간·스폰 간격 ×0.8)
  var HIT_LOCK_MS = 250;

  /* 실제 떡고양이 캐릭터 (assets/whack = cat-01..09 / mochi-bomb 최적화 webp) */
  var NORMAL_CATS = [
    'assets/whack/mochi-01.webp', 'assets/whack/mochi-02.webp', 'assets/whack/mochi-03.webp',
    'assets/whack/mochi-04.webp', 'assets/whack/mochi-05.webp', 'assets/whack/mochi-06.webp',
    'assets/whack/mochi-07.webp', 'assets/whack/mochi-08.webp'
  ];
  var GOLD_SRC = 'assets/whack/mochi-09.webp';
  var BOMB_SRC = 'assets/whack/mochi-bomb.webp';

  var DIFFS = {
    easy:   { nameKey: 'whackDiffEasy',   metaKey: 'whackMetaEasy',   dur: 45000, up: 1500, upMin: 1150, spawn: 780, spawnMin: 640, maxUp: 3, gold: 0.13, bomb: 0.08, ramp: 0.10, star2: 1000, star3: 2500 },
    normal: { nameKey: 'whackDiffNormal', metaKey: 'whackMetaNormal', dur: 60000, up: 1200, upMin: 900,  spawn: 620, spawnMin: 500, maxUp: 4, gold: 0.15, bomb: 0.13, ramp: 0.20, star2: 2000, star3: 4500 },
    hard:   { nameKey: 'whackDiffHard',   metaKey: 'whackMetaHard',   dur: 60000, up: 900,  upMin: 620,  spawn: 470, spawnMin: 330, maxUp: 5, gold: 0.17, bomb: 0.19, ramp: 0.35, star2: 2800, star3: 6000 }
  };
  var DIFF_ORDER = ['easy', 'normal', 'hard'];

  function lang() { return document.documentElement.lang || 'ko'; }
  function tr(key) {
    var d = I18N[lang()] || I18N.ko || {};
    return d[key] != null ? d[key] : (I18N.ko && I18N.ko[key] != null ? I18N.ko[key] : key);
  }
  function fmt(key, vars) {
    var s = tr(key);
    if (vars) for (var k in vars) if (Object.prototype.hasOwnProperty.call(vars, k)) s = s.split('{' + k + '}').join(String(vars[k]));
    return s;
  }
  function lsGet(k, d) { try { var v = localStorage.getItem(k); return v == null ? d : v; } catch (e) { return d; } }
  function lsSet(k, v) { try { localStorage.setItem(k, String(v)); } catch (e) {} }
  function now() { return (window.performance && performance.now) ? performance.now() : Date.now(); }
  function pad2(n) { return (n < 10 ? '0' : '') + n; }
  function fmtNum(n) { return String(Math.max(0, Math.round(+n || 0))).replace(/\B(?=(\d{3})+(?!\d))/g, ','); }
  function fmtLeft(ms) {
    var s = Math.max(0, Math.ceil((ms || 0) / 1000));
    return pad2(Math.floor(s / 60)) + ':' + pad2(s % 60);
  }
  function sfx(name, a) {
    var S = window.MochiAudio;
    if (!S) return;
    if (S.unlock) S.unlock();
    if (typeof S[name] === 'function') S[name](a);
  }
  function bgm(name, a) {
    var S = window.MochiAudio;
    if (S && typeof S[name] === 'function') return S[name](a);
  }
  function haptic(p) { if (navigator.vibrate) { try { navigator.vibrate(p); } catch (e) {} } }

  var els = {};
  var opened = false;
  var diff = 'normal';
  var phase = 'idle';            // idle | playing | over
  var holes = [];
  var score = 0, combo = 0, maxCombo = 0, mistakes = 0;
  var hitsNormal = 0, hitsGold = 0, hitsBomb = 0, escapes = 0;
  var fever = false, feverCount = 0;
  var timeLeft = 0, lastTs = 0, rafId = 0, nextSpawnAt = 0, roundStartAt = 0;
  var spawnPaused = false;       // 테스트용: 자동 스폰 일시정지
  var bests = {};
  var lastResult = null;
  var preloaded = false;
  var hammerTimer = 0, bannerTimer = 0, shakeTimer = 0, flashTimer = 0;
  var hudCache = {};

  /* ---------------- records ---------------- */
  function loadBests() {
    var o = null;
    try { o = JSON.parse(lsGet(LS_BEST, 'null')); } catch (e) { o = null; }
    bests = {};
    if (o && typeof o === 'object') {
      for (var k in DIFFS) {
        if (!Object.prototype.hasOwnProperty.call(o, k)) continue;
        var r = o[k];
        if (r && typeof r === 'object' && (+r.score || 0) > 0) {
          bests[k] = {
            score: Math.max(0, Math.round(+r.score || 0)),
            maxCombo: Math.max(0, r.maxCombo | 0),
            stars: Math.max(1, Math.min(3, r.stars | 0))
          };
        }
      }
    }
  }
  function saveBests() { try { lsSet(LS_BEST, JSON.stringify(bests)); } catch (e) {} }
  function nextDiff(d) {
    var i = DIFF_ORDER.indexOf(d);
    return i >= 0 && i < DIFF_ORDER.length - 1 ? DIFF_ORDER[i + 1] : '';
  }

  /* ---------------- init ---------------- */
  function init() {
    els.screen = document.getElementById('whackScreen');
    if (!els.screen) return;
    els.openBtn = document.getElementById('whackOpenBtn');
    els.backBtn = document.getElementById('whackBackBtn');
    els.bgmBtn = document.getElementById('whackBgmBtn');
    els.bgmIcon = document.getElementById('whackBgmIcon');
    els.muteBtn = document.getElementById('whackMuteBtn');
    els.muteIcon = document.getElementById('whackMuteIcon');
    els.diffs = document.getElementById('whackDiffs');
    els.time = document.getElementById('whackTime');
    els.score = document.getElementById('whackScore');
    els.comboWrap = document.getElementById('whackComboWrap');
    els.combo = document.getElementById('whackCombo');
    els.miss = document.getElementById('whackMiss');
    els.boardWrap = document.getElementById('whackBoardWrap');
    els.board = document.getElementById('whackBoard');
    els.fx = document.getElementById('whackFx');
    els.hammer = document.getElementById('whackHammer');
    els.banner = document.getElementById('whackBanner');
    els.feverBadge = document.getElementById('whackFever');
    els.flash = document.getElementById('whackFlash');
    els.hint = document.getElementById('whackHint');
    els.result = document.getElementById('whackResult');
    els.resultStars = document.getElementById('whackResultStars');
    els.resultSub = document.getElementById('whackResultSub');
    els.resScore = document.getElementById('whackResScore');
    els.resBest = document.getElementById('whackResBest');
    els.resCombo = document.getElementById('whackResCombo');
    els.resMiss = document.getElementById('whackResMiss');
    els.resBestText = document.getElementById('whackResBestText');
    els.confetti = document.getElementById('whackConfetti');
    els.againBtn = document.getElementById('whackAgainBtn');
    els.nextBtn = document.getElementById('whackNextBtn');
    els.mainBtn = document.getElementById('whackMainBtn');

    loadBests();
    var saved = lsGet(LS_DIFF, 'normal');
    diff = DIFFS[saved] ? saved : 'normal';

    buildBoard();

    if (els.openBtn) els.openBtn.addEventListener('click', function () { open(); });
    if (els.backBtn) els.backBtn.addEventListener('click', function () { close(); });
    if (els.bgmBtn) els.bgmBtn.addEventListener('click', function () {
      var b = document.getElementById('bgmBtn'); if (b) b.click(); syncIcons();
    });
    if (els.muteBtn) els.muteBtn.addEventListener('click', function () {
      var b = document.getElementById('muteBtn'); if (b) b.click(); syncIcons();
    });
    if (els.diffs) els.diffs.addEventListener('click', function (e) {
      var b = e.target && e.target.closest ? e.target.closest('[data-wdiff]') : null;
      if (!b) return;
      var k = b.getAttribute('data-wdiff');
      if (!DIFFS[k]) return;
      if (k === diff && phase === 'playing') return;
      startRound(k);
    });
    if (els.board) els.board.addEventListener('click', function (e) {
      var el = e.target && e.target.closest ? e.target.closest('.whole') : null;
      if (!el) return;
      strike(parseInt(el.getAttribute('data-i'), 10));
    });
    if (els.againBtn) els.againBtn.addEventListener('click', function () { startRound(diff); });
    if (els.nextBtn) els.nextBtn.addEventListener('click', function () {
      var nd = nextDiff(diff);
      if (nd) startRound(nd);
    });
    if (els.mainBtn) els.mainBtn.addEventListener('click', function () { close(); });
    window.addEventListener('keydown', function (e) {
      if (!opened) return;
      var rv = document.getElementById('reviewModal');
      if (rv && rv.classList.contains('show')) { if (e.key === 'Escape') e.preventDefault(); return; }   // ⭐ 리뷰 팝업이 위에 떠 있으면 Esc는 팝업이 먹는다
      if (e.key === 'Escape') { e.preventDefault(); close(); }
    });
    window.addEventListener('resize', function () {
      if (opened && phase === 'playing') resetHammer();
    });

    renderDiffs();
    refreshLang();
  }

  function buildBoard() {
    if (!els.board) return;
    var h = '';
    for (var i = 0; i < HOLES; i++) {
      h += '<button type="button" class="whole" data-i="' + i + '" aria-label="">' +
             '<span class="whole-back" aria-hidden="true"></span>' +
             '<span class="whole-glow" aria-hidden="true"></span>' +
             '<span class="whole-cat" aria-hidden="true">' +
               '<img class="whole-img" alt="" draggable="false">' +
             '</span>' +
             '<span class="whole-badge" aria-hidden="true"></span>' +
             '<span class="whole-front" aria-hidden="true"></span>' +
           '</button>';
    }
    els.board.innerHTML = h;
    holes = [];
    var btns = els.board.querySelectorAll('.whole');
    for (var k = 0; k < btns.length; k++) {
      var el = btns[k];
      holes.push({
        el: el, img: el.querySelector('.whole-img'), badge: el.querySelector('.whole-badge'),
        up: false, type: null, until: 0, lockUntil: 0, token: 0, hit: false
      });
    }
  }

  function preload() {
    if (preloaded) return;
    preloaded = true;
    var list = NORMAL_CATS.concat([GOLD_SRC, BOMB_SRC]);
    for (var i = 0; i < list.length; i++) { var im = new Image(); im.src = list[i]; }
  }

  /* ---------------- open / close ---------------- */
  function open(d) {
    if (!els.screen) return false;
    if (opened) { if (d && DIFFS[d]) startRound(d); return true; }
    if (window.MochiMatch && window.MochiMatch.isOpen && window.MochiMatch.isOpen()) window.MochiMatch.close();
    opened = true;
    loadBests();
    if (d && DIFFS[d]) diff = d;
    preload();
    els.screen.classList.add('show');
    els.screen.setAttribute('aria-hidden', 'false');
    syncIcons();
    renderDiffs();
    refreshLang();
    try { window.dispatchEvent(new CustomEvent('mochi:whack', { detail: { open: true } })); } catch (e) {}
    startRound(diff);
    return true;
  }
  function close() {
    if (!opened) return false;
    stopLoop();
    bgm('whackBgmStop');            // 🎵 뿅망치 BGM 정지 → 본게임 테마 BGM 복귀
    hideResult();
    resetHoles();
    phase = 'idle';
    opened = false;
    fever = false;
    updateFeverUI();
    els.screen.classList.remove('show', 'shake');
    els.screen.setAttribute('aria-hidden', 'true');
    try { window.dispatchEvent(new CustomEvent('mochi:whack', { detail: { open: false } })); } catch (e) {}
    return true;
  }

  /* ---------------- board helpers ---------------- */
  function resetHoles() {
    for (var i = 0; i < HOLES; i++) {
      var h = holes[i];
      h.up = false; h.type = null; h.until = 0; h.lockUntil = 0; h.hit = false; h.token += 1;
      h.el.classList.remove('up', 'hit', 'escaping', 'is-gold', 'is-bomb');
      h.el.setAttribute('aria-label', fmt('whackAriaHole', { i: i + 1 }));
      h.badge.textContent = '';
    }
    if (els.fx) els.fx.innerHTML = '';
  }
  function countUp() {
    var n = 0;
    for (var i = 0; i < HOLES; i++) if (holes[i].up) n += 1;
    return n;
  }
  function hasUpType(type) {
    for (var i = 0; i < HOLES; i++) if (holes[i].up && holes[i].type === type) return true;
    return false;
  }
  function progress() {
    var cfg = DIFFS[diff];
    return Math.max(0, Math.min(1, 1 - timeLeft / cfg.dur));
  }
  function curUp(type) {
    var cfg = DIFFS[diff];
    var p = progress();
    var base = cfg.up + (cfg.upMin - cfg.up) * p;
    if (fever) base *= FEVER_SPEED;
    if (type === 'bomb') base *= 1.15;
    return Math.max(360, base);
  }
  function curSpawnInterval() {
    var cfg = DIFFS[diff];
    var p = progress();
    var base = cfg.spawn + (cfg.spawnMin - cfg.spawn) * p;
    if (fever) base *= FEVER_SPEED;
    return base;
  }

  /* ---------------- round ---------------- */
  function startRound(k) {
    if (DIFFS[k]) diff = k;
    lsSet(LS_DIFF, diff);
    bgm('whackBgmStart', diff);     // 🎵 난이도별 전용 BGM (쉬움=베이커리 카페 · 보통=피치카토 팝 · 하드=아케이드 추격)
    stopLoop();
    hideResult();
    resetHoles();
    score = 0; combo = 0; maxCombo = 0; mistakes = 0;
    hitsNormal = 0; hitsGold = 0; hitsBomb = 0; escapes = 0;
    fever = false; feverCount = 0; lastResult = null;
    spawnPaused = false;
    timeLeft = DIFFS[diff].dur;
    phase = 'playing';
    roundStartAt = now(); lastTs = roundStartAt;
    nextSpawnAt = roundStartAt + 320;
    updateFeverUI();
    renderDiffs();
    hudCache = {};
    updateHud(false);
    resetHammer();
    sfx('whackPop', 'normal');
    rafId = requestAnimationFrame(frame);
  }

  function stopLoop() {
    if (rafId) { cancelAnimationFrame(rafId); rafId = 0; }
    if (hammerTimer) { clearTimeout(hammerTimer); hammerTimer = 0; }
    if (bannerTimer) { clearTimeout(bannerTimer); bannerTimer = 0; }
    if (shakeTimer) { clearTimeout(shakeTimer); shakeTimer = 0; }
    if (flashTimer) { clearTimeout(flashTimer); flashTimer = 0; }
    if (els.screen) els.screen.classList.remove('shake');
  }

  function frame() {
    rafId = 0;
    if (!opened || phase !== 'playing') return;
    var t = now();
    var dt = Math.max(0, Math.min(120, t - lastTs));
    lastTs = t;
    timeLeft = Math.max(0, timeLeft - dt);
    for (var i = 0; i < HOLES; i++) {
      var h = holes[i];
      if (h.up && t >= h.until) retreat(i);
    }
    if (timeLeft <= 0) { updateHud(false); finishRound(); return; }
    if (!spawnPaused && t >= nextSpawnAt) {
      if (countUp() < DIFFS[diff].maxUp) spawnRandom();
      nextSpawnAt = t + curSpawnInterval() * (0.82 + Math.random() * 0.36);
    }
    updateHud(false);
    rafId = requestAnimationFrame(frame);
  }

  function pickType() {
    var cfg = DIFFS[diff];
    var r = Math.random();
    var bomb = cfg.bomb;
    var gold = cfg.gold + (fever ? 0.05 : 0);
    // 첫 1.2초는 폭탄 금지 · 폭탄은 동시에 하나만
    if (now() - roundStartAt < 1200) bomb = 0;
    if (hasUpType('bomb')) bomb = 0;
    if (r < bomb) return 'bomb';
    if (r < bomb + gold) return 'gold';
    return 'normal';
  }

  function spawnRandom() {
    var empty = [];
    var t = now();
    for (var i = 0; i < HOLES; i++) if (!holes[i].up && t >= holes[i].lockUntil) empty.push(i);
    if (!empty.length) return -1;
    var idx = empty[(Math.random() * empty.length) | 0];
    popAt(idx, pickType(), false);
    return idx;
  }

  function popAt(i, type, forced) {
    var h = holes[i];
    if (!h || h.up) return false;
    var t = now();
    if (!forced && t < h.lockUntil) return false;
    var src = type === 'gold' ? GOLD_SRC : (type === 'bomb' ? BOMB_SRC : NORMAL_CATS[(Math.random() * NORMAL_CATS.length) | 0]);
    h.up = true; h.type = type; h.hit = false;
    h.until = t + curUp(type);
    h.token += 1;
    var el = h.el;
    el.classList.remove('hit', 'escaping');
    el.classList.toggle('is-gold', type === 'gold');
    el.classList.toggle('is-bomb', type === 'bomb');
    h.img.src = src;
    h.badge.textContent = type === 'gold' ? '✨' : (type === 'bomb' ? '💣' : '');
    el.setAttribute('aria-label', fmt('whackAriaMochi', { name: tr(type === 'gold' ? 'whackGoldName' : type === 'bomb' ? 'whackBombName' : 'whackNormalName') }));
    el.classList.remove('up');
    void el.offsetWidth;
    el.classList.add('up');
    sfx('whackPop', type);
    return true;
  }

  function retreat(i) {
    var h = holes[i];
    if (!h.up) return;
    var wasType = h.type;
    h.up = false; h.type = null; h.hit = false;
    h.token += 1;
    var el = h.el, token = h.token;
    el.classList.remove('up');
    el.classList.add('escaping');
    setTimeout(function () { if (h.token === token && !h.up) el.classList.remove('escaping'); }, 300);
    el.setAttribute('aria-label', fmt('whackAriaHole', { i: i + 1 }));
    if (wasType !== 'bomb') {
      escapes += 1;
      if (combo > 0 || fever) { endCombo(); updateHud(false); }
    }
  }

  /* ---------------- strike ---------------- */
  function strike(i) {
    if (!opened || phase !== 'playing') return null;
    if (isNaN(i) || i < 0 || i >= HOLES) return null;
    var h = holes[i];
    var el = h.el;
    swingHammer(i);
    var res = { i: i, type: h.up ? h.type : null, points: 0, combo: combo, fever: fever, score: score };
    if (!h.up) {
      addRing(i, 'miss');
      sfx('hammerSwing');
      setTimeout(function () { sfx('whackMiss'); }, 70);
      return res;
    }
    var type = h.type;
    h.up = false; h.hit = true; h.type = null;
    h.lockUntil = now() + HIT_LOCK_MS;
    h.token += 1;
    var token = h.token;
    el.classList.remove('up', 'escaping');
    el.classList.add('hit');
    setTimeout(function () { if (h.token === token) el.classList.remove('hit'); }, 300);
    el.setAttribute('aria-label', fmt('whackAriaHole', { i: i + 1 }));

    if (type === 'bomb') {
      mistakes += 1; hitsBomb += 1;
      score = Math.max(0, score - BOMB_PENALTY);
      endCombo();
      res.points = -BOMB_PENALTY;
      res.combo = combo; res.fever = fever; res.score = score;
      addRing(i, 'bomb');
      burst(i, 'bomb');
      floatPop(i, fmt('whackBombPop', { n: BOMB_PENALTY }), 'bomb');
      showBanner(fmt('whackBannerBomb', { n: BOMB_PENALTY }), 3);
      sfx('whackBomb');
      haptic([45, 30, 70]);
      screenShake();
      flashScreen('bomb');
    } else {
      var base = type === 'gold' ? BASE_POINT * GOLD_MULT : BASE_POINT;
      combo += 1;
      if (combo > maxCombo) maxCombo = combo;
      var wasFever = fever;
      if (!fever && combo >= COMBO_FEVER) { fever = true; feverCount += 1; }
      var pts = base * (fever ? FEVER_MULT : 1);
      score += pts;
      res.points = pts; res.combo = combo; res.fever = fever; res.score = score;
      if (type === 'gold') {
        hitsGold += 1;
        addRing(i, 'gold');
        burst(i, 'gold');
        floatPop(i, fmt('whackGoldPop', { b: pts }) + (fever ? ' ×2' : ''), 'gold');
        showBanner(fmt('whackBannerGold', { b: pts }), 2);
        sfx('whackGold');
        haptic([12, 22, 26]);
      } else {
        hitsNormal += 1;
        addRing(i, 'normal');
        burst(i, 'normal');
        floatPop(i, '+' + pts + (fever ? ' ×2' : ''), fever ? 'gold' : 'normal');
        if (combo >= 2) showBanner(fmt('whackComboPop', { n: combo, b: pts }), combo >= 8 ? 3 : 2);
        sfx('whackBonk', combo);
        haptic(12);
      }
      if (!wasFever && fever) onFeverStart();
      updateFeverUI();
    }
    updateHud(true);
    return res;
  }

  function endCombo() {
    combo = 0;
    if (fever) {
      fever = false;
      bgm('whackBgmFever', false);   // 🎵 피버 종료 → 원래 템포·레이어로
      updateFeverUI();
      updateHud(false);
    }
  }

  function onFeverStart() {
    updateFeverUI();
    showBanner(tr('whackBannerFever'), 3);
    bgm('whackBgmFever', true);       // 🎵 피버 타임 — 곡이 끊기지 않고 템포 업 + 반짝이는 아르페지오
    sfx('fever');
    haptic([16, 30, 16, 30, 60]);
    // 보드 중앙 황금 파티클 폭발
    if (els.boardWrap) {
      var cx = els.boardWrap.clientWidth / 2, cy = els.boardWrap.clientHeight / 2;
      spawnParticlesAt(cx, cy, 'gold', 16);
    }
  }

  function updateFeverUI() {
    if (els.screen) els.screen.classList.toggle('fever', fever);
    if (els.boardWrap) els.boardWrap.classList.toggle('fever', fever);
    if (els.feverBadge) els.feverBadge.classList.toggle('show', fever);
    if (els.hint) els.hint.textContent = fever ? tr('whackHintFever') : tr('whackHint');
  }

  function finishRound() {
    if (phase !== 'playing') return;
    phase = 'over';
    stopLoop();
    if (els.banner) { els.banner.classList.remove('show'); els.banner.textContent = ''; }
    for (var i = 0; i < HOLES; i++) {
      var h = holes[i];
      if (h.up) {
        h.up = false; h.type = null; h.token += 1;
        h.el.classList.remove('up', 'escaping');
        h.el.setAttribute('aria-label', fmt('whackAriaHole', { i: i + 1 }));
      }
    }
    fever = false;
    bgm('whackBgmFever', false);
    bgm('whackBgmDuck', true);        // 🎵 결과 카드 위에서는 살짝 낮춰서
    updateFeverUI();
    var cfg = DIFFS[diff];
    var stars = score >= cfg.star3 ? 3 : (score >= cfg.star2 ? 2 : 1);
    var res = {
      diff: diff, score: score, maxCombo: maxCombo, mistakes: mistakes, stars: stars,
      hits: hitsNormal + hitsGold, gold: hitsGold, bomb: hitsBomb, escapes: escapes,
      feverCount: feverCount, durationMs: cfg.dur, isNew: false
    };
    var old = bests[diff] || null;
    if (score > 0 && (!old || score > old.score || (score === old.score && maxCombo > old.maxCombo))) {
      res.isNew = true;
      bests[diff] = { score: score, maxCombo: maxCombo, stars: stars };
      saveBests();
    }
    lastResult = res;
    renderDiffs();
    renderResult(res, res.isNew);
    els.result.classList.add('show');
    els.result.setAttribute('aria-hidden', 'false');
    sfx('whackEnd');
    haptic([20, 40, 20, 40, 80]);
    updateHud(false);
    // ⭐ 첫 클리어 후 별점·리뷰 팝업 후보 (game.js 가 점수·10초 이상일 때만 1회 노출)
    try { window.dispatchEvent(new CustomEvent('mochi:round', { detail: { game: 'whack', score: res.score, durationMs: res.durationMs, stars: res.stars, diff: res.diff } })); } catch (e) {}
  }

  function renderResult(res, isNew) {
    var sp = els.resultStars ? els.resultStars.children : [];
    for (var i = 0; i < sp.length; i++) sp[i].classList.remove('on');
    if (els.resultStars) void els.resultStars.offsetWidth;
    for (i = 0; i < sp.length; i++) if (i < res.stars) sp[i].classList.add('on');
    if (els.resultStars) els.resultStars.setAttribute('aria-label', fmt('matchStarAria', { s: res.stars }));
    if (els.resultSub) els.resultSub.textContent = res.stars >= 3 ? tr('whackStars3') : (res.stars === 2 ? tr('whackStars2') : tr('whackStars1'));
    if (els.resScore) els.resScore.textContent = String(res.score);
    var best = bests[res.diff] || null;
    if (els.resBest) els.resBest.textContent = String(best ? best.score : res.score);
    if (els.resCombo) els.resCombo.textContent = String(res.maxCombo);
    if (els.resMiss) els.resMiss.textContent = String(res.mistakes);
    if (els.resBestText) {
      if (isNew) els.resBestText.textContent = tr('matchNewRecord');
      else if (best) els.resBestText.textContent = fmt('whackBestKeep', { s: best.stars, score: fmtNum(best.score) });
      else els.resBestText.textContent = tr('matchNoBest');
      els.resBestText.classList.toggle('new', !!isNew);
    }
    if (els.nextBtn) {
      var nd = nextDiff(res.diff);
      els.nextBtn.hidden = !nd;
      els.nextBtn.style.display = nd ? '' : 'none';
    }
    if (els.confetti) {
      var cols = ['#ffd24a', '#ffb02e', '#ff7aa8', '#fff1a8', '#ff9f6b', '#ffe58f', '#ffffff'];
      var h = '';
      for (var c = 0; c < 26; c++) {
        var ang = -Math.PI / 2 + (Math.random() - 0.5) * 3.0;
        var dist = 96 + Math.random() * 150;
        var dx = Math.cos(ang) * dist, dy = Math.sin(ang) * dist + 34;
        var rot = Math.round(Math.random() * 720 - 360);
        var dur = (0.95 + Math.random() * 0.5).toFixed(2);
        var dl = (Math.random() * 0.14).toFixed(2);
        var w = 5 + ((Math.random() * 4) | 0), hh = 4 + ((Math.random() * 3) | 0);
        h += '<i style="left:' + (47 + Math.random() * 6).toFixed(1) + '%;top:' + (40 + Math.random() * 10).toFixed(1) + '%;width:' + w + 'px;height:' + hh + 'px;background:' + cols[c % cols.length] + ';--dx:' + dx.toFixed(0) + 'px;--dy:' + dy.toFixed(0) + 'px;--rot:' + rot + 'deg;--dur:' + dur + 's;--dl:' + dl + 's"></i>';
      }
      els.confetti.innerHTML = h;
    }
  }

  function hideResult() {
    if (!els.result) return;
    els.result.classList.remove('show');
    els.result.setAttribute('aria-hidden', 'true');
    if (els.confetti) els.confetti.innerHTML = '';
  }

  /* ---------------- HUD ---------------- */
  function setText(el, key, s) {
    if (!el) return;
    if (hudCache[key] === s) return;
    hudCache[key] = s;
    el.textContent = s;
  }
  function updateHud(pop) {
    setText(els.time, 'time', fmtLeft(timeLeft));
    setText(els.score, 'score', String(score));
    setText(els.combo, 'combo', fmt('matchComboTag', { n: combo }));
    setText(els.miss, 'miss', String(mistakes));
    if (els.comboWrap) {
      var hot = fever || combo >= COMBO_FEVER;
      if (els.comboWrap.classList.contains('hot') !== hot) els.comboWrap.classList.toggle('hot', hot);
      if (pop && combo >= 2 && els.combo) {
        els.combo.style.animation = 'none';
        void els.combo.offsetWidth;
        els.combo.style.animation = '';
      }
    }
  }

  function renderDiffs() {
    if (!els.diffs) return;
    var btns = els.diffs.querySelectorAll('[data-wdiff]');
    for (var i = 0; i < btns.length; i++) {
      var b = btns[i], k = b.getAttribute('data-wdiff'), d = DIFFS[k];
      if (!d) continue;
      var active = k === diff;
      b.classList.toggle('active', active);
      b.setAttribute('aria-pressed', active ? 'true' : 'false');
      b.setAttribute('aria-label', fmt('whackDiffAria', { name: tr(d.nameKey), meta: tr(d.metaKey) }));
      var meta = b.querySelector('[data-wmeta]');
      if (meta) meta.textContent = tr(d.metaKey);
      var best = b.querySelector('[data-wbest]');
      if (best) {
        var r = bests[k];
        best.textContent = r ? fmt('whackBestFmt', { s: r.stars, score: fmtNum(r.score) }) : tr('matchNoBest');
        best.classList.toggle('has', !!r);
      }
    }
    if (els.board) els.board.setAttribute('aria-label', tr('whackAriaBoard'));
  }

  /* ---------------- fx: hammer · ring · particles · banner ---------------- */
  function pointOf(i) {
    var r = holes[i].el.getBoundingClientRect();
    var wr = els.boardWrap.getBoundingClientRect();
    return { x: r.left - wr.left + r.width / 2, y: r.top - wr.top + r.height / 2, w: r.width, h: r.height };
  }
  function resetHammer() {
    if (!els.hammer || !els.boardWrap) return;
    var wr = els.boardWrap.getBoundingClientRect();
    var w = wr.width || 340, hh = wr.height || 340;
    var x = w - 76, y = hh - 92;
    if (els.board) {
      var br = els.board.getBoundingClientRect();
      x = Math.min(x, br.right - wr.left - 76);
      y = Math.min(hh - 92, br.bottom - wr.top + 6);
    }
    els.hammer.style.left = Math.round(Math.max(60, x)) + 'px';
    els.hammer.style.top = Math.round(Math.max(60, y)) + 'px';
    els.hammer.classList.remove('swing');
    els.hammer.classList.add('rest');
  }
  function swingHammer(i) {
    if (!els.hammer) return;
    var p = pointOf(i);
    els.hammer.style.left = Math.round(p.x) + 'px';
    els.hammer.style.top = Math.round(p.y + p.h * 0.05) + 'px';
    els.hammer.classList.remove('swing', 'rest');
    void els.hammer.offsetWidth;
    els.hammer.classList.add('swing');
    if (hammerTimer) clearTimeout(hammerTimer);
    hammerTimer = setTimeout(function () {
      hammerTimer = 0;
      if (els.hammer) { els.hammer.classList.remove('swing'); els.hammer.classList.add('rest'); }
    }, 330);
  }
  function addRing(i, kind) {
    if (!els.fx) return;
    var p = pointOf(i);
    var d = document.createElement('span');
    d.className = 'wh-ring ' + kind;
    d.style.left = Math.round(p.x) + 'px';
    d.style.top = Math.round(p.y + p.h * 0.04) + 'px';
    els.fx.appendChild(d);
    setTimeout(function () { if (d.parentNode) d.parentNode.removeChild(d); }, 520);
  }
  function spawnParticlesAt(x, y, kind, n) {
    if (!els.fx) return;
    var gold = kind === 'gold', bomb = kind === 'bomb';
    var count = n || (gold ? 14 : bomb ? 10 : 7);
    var colors = gold ? ['#ffd24a', '#fff1a8', '#ffb02e', '#ffffff'] : bomb ? ['#ff6b5e', '#ffb199', '#7a4a8a', '#3a2440'] : ['#fff6d8', '#ffe0a8', '#ffc9d8', '#ffffff'];
    var chars = gold ? ['✦', '✧', '★', '✦'] : bomb ? ['💥', '✸', '•', '✸'] : ['✦', '✧', '•', '✦'];
    for (var k = 0; k < count; k++) {
      var ang = (Math.PI * 2 * k / count) + (Math.random() - 0.5) * 0.5;
      var dist = (gold ? 44 : bomb ? 34 : 30) + Math.random() * (gold ? 44 : 30);
      var dx = Math.cos(ang) * dist;
      var dy = Math.sin(ang) * dist - (gold ? 8 : 2);
      var d = document.createElement('i');
      d.className = 'wh-pt ' + kind;
      d.style.left = Math.round(x) + 'px';
      d.style.top = Math.round(y) + 'px';
      d.style.color = colors[k % colors.length];
      d.style.fontSize = (gold ? 12 + Math.random() * 8 : bomb ? 11 + Math.random() * 7 : 9 + Math.random() * 6).toFixed(1) + 'px';
      d.style.setProperty('--dx', dx.toFixed(1) + 'px');
      d.style.setProperty('--dy', dy.toFixed(1) + 'px');
      d.style.setProperty('--rot', Math.round(Math.random() * 300 - 150) + 'deg');
      d.style.setProperty('--dur', (0.5 + Math.random() * 0.28).toFixed(2) + 's');
      d.textContent = chars[k % chars.length];
      els.fx.appendChild(d);
      (function (node) { setTimeout(function () { if (node.parentNode) node.parentNode.removeChild(node); }, 820); })(d);
    }
  }
  function burst(i, kind) {
    var p = pointOf(i);
    spawnParticlesAt(p.x, p.y, kind);
  }
  function floatPop(i, text, kind) {
    if (!els.fx) return;
    var p = pointOf(i);
    var d = document.createElement('span');
    d.className = 'wh-pop ' + (kind || 'normal');
    d.style.left = Math.round(p.x) + 'px';
    d.style.top = Math.round(p.y - p.h * 0.08) + 'px';
    d.textContent = text;
    els.fx.appendChild(d);
    setTimeout(function () { if (d.parentNode) d.parentNode.removeChild(d); }, 760);
  }
  function showBanner(text, tier) {
    if (!els.banner) return;
    if (bannerTimer) { clearTimeout(bannerTimer); bannerTimer = 0; }
    els.banner.classList.remove('show');
    els.banner.textContent = text;
    els.banner.setAttribute('data-tier', tier >= 3 ? '3' : (tier >= 2 ? '2' : '1'));
    void els.banner.offsetWidth;
    els.banner.classList.add('show');
    bannerTimer = setTimeout(function () { bannerTimer = 0; if (els.banner) els.banner.classList.remove('show'); }, 1000);
  }
  function screenShake() {
    if (!els.screen) return;
    els.screen.classList.remove('shake');
    void els.screen.offsetWidth;
    els.screen.classList.add('shake');
    if (shakeTimer) clearTimeout(shakeTimer);
    shakeTimer = setTimeout(function () { shakeTimer = 0; if (els.screen) els.screen.classList.remove('shake'); }, 430);
  }
  function flashScreen(kind) {
    if (!els.flash) return;
    els.flash.classList.remove('on');
    void els.flash.offsetWidth;
    els.flash.classList.add('on');
    if (flashTimer) clearTimeout(flashTimer);
    flashTimer = setTimeout(function () { flashTimer = 0; if (els.flash) els.flash.classList.remove('on'); }, 280);
  }

  /* ---------------- icons / language ---------------- */
  function mutedNow() { var i = document.getElementById('muteIcon'); return !!(i && i.textContent === '🔇'); }
  function bgmOnNow() { var b = document.getElementById('bgmBtn'); return !b || b.getAttribute('aria-pressed') !== 'false'; }
  function updateIconLabels() {
    if (els.muteBtn) {
      var ml = mutedNow() ? tr('soundOn') : tr('soundOff');
      els.muteBtn.setAttribute('aria-label', ml); els.muteBtn.setAttribute('title', ml);
      els.muteBtn.setAttribute('aria-pressed', mutedNow() ? 'true' : 'false');
    }
    if (els.bgmBtn) {
      var bl = bgmOnNow() ? tr('bgmOff') : tr('bgmOn');
      els.bgmBtn.setAttribute('aria-label', bl); els.bgmBtn.setAttribute('title', bl);
      els.bgmBtn.setAttribute('aria-pressed', bgmOnNow() ? 'true' : 'false');
    }
  }
  function syncIcons() {
    var mi = document.getElementById('muteIcon');
    if (els.muteIcon && mi) els.muteIcon.textContent = mi.textContent;
    if (els.muteBtn) els.muteBtn.classList.toggle('off', mutedNow());
    if (els.bgmBtn) els.bgmBtn.classList.toggle('off', !bgmOnNow());
    updateIconLabels();
  }
  function refreshLang() {
    if (!els.screen) return;
    if (els.openBtn) { els.openBtn.setAttribute('aria-label', tr('whackTitle')); els.openBtn.setAttribute('title', tr('whackTitle')); }
    renderDiffs();
    if (els.hint) els.hint.textContent = fever ? tr('whackHintFever') : tr('whackHint');
    if (els.banner && !els.banner.classList.contains('show')) els.banner.textContent = '';
    for (var i = 0; i < HOLES; i++) {
      var h = holes[i];
      h.el.setAttribute('aria-label', h.up && h.type
        ? fmt('whackAriaMochi', { name: tr(h.type === 'gold' ? 'whackGoldName' : h.type === 'bomb' ? 'whackBombName' : 'whackNormalName') })
        : fmt('whackAriaHole', { i: i + 1 }));
    }
    if (lastResult && els.result && els.result.classList.contains('show')) renderResult(lastResult, !!lastResult.isNew);
    hudCache = {};
    updateHud(false);
    updateIconLabels();
  }

  /* ---------------- state (tests) ---------------- */
  function state() {
    var hs = [];
    for (var i = 0; i < HOLES; i++) {
      var h = holes[i];
      hs.push({ i: i, up: h.up, type: h.type, hit: h.hit });
    }
    return {
      open: opened, diff: diff, phase: phase,
      timeLeftMs: Math.round(timeLeft), durationMs: DIFFS[diff].dur,
      score: score, combo: combo, maxCombo: maxCombo, mistakes: mistakes,
      fever: fever, feverCount: feverCount, spawnPaused: spawnPaused,
      holes: hs, upCount: countUp(),
      hitsNormal: hitsNormal, hitsGold: hitsGold, hitsBomb: hitsBomb, escapes: escapes,
      bests: JSON.parse(JSON.stringify(bests)),
      resultShown: !!(els.result && els.result.classList.contains('show')),
      resultHidden: els.result ? els.result.getAttribute('aria-hidden') : null,
      lastResult: lastResult, isNew: lastResult ? !!lastResult.isNew : false,
      nextDiff: nextDiff(diff),
      texts: {
        time: els.time ? els.time.textContent : '',
        score: els.score ? els.score.textContent : '',
        combo: els.combo ? els.combo.textContent : '',
        miss: els.miss ? els.miss.textContent : '',
        banner: els.banner ? els.banner.textContent : '',
        bannerShown: !!(els.banner && els.banner.classList.contains('show')),
        hint: els.hint ? els.hint.textContent : '',
        sub: els.resultSub ? els.resultSub.textContent : '',
        resScore: els.resScore ? els.resScore.textContent : '',
        resBest: els.resBest ? els.resBest.textContent : '',
        resCombo: els.resCombo ? els.resCombo.textContent : '',
        resMiss: els.resMiss ? els.resMiss.textContent : '',
        bestText: els.resBestText ? els.resBestText.textContent : '',
        bestNew: !!(els.resBestText && els.resBestText.classList.contains('new')),
        starsOn: els.resultStars ? els.resultStars.querySelectorAll('.on').length : 0,
        nextHidden: els.nextBtn ? !!els.nextBtn.hidden : null,
        confetti: els.confetti ? els.confetti.children.length : 0,
        feverShown: !!(els.feverBadge && els.feverBadge.classList.contains('show')),
        comboHot: !!(els.comboWrap && els.comboWrap.classList.contains('hot')),
        screenFever: !!(els.screen && els.screen.classList.contains('fever')),
        screenShake: !!(els.screen && els.screen.classList.contains('shake')),
        boardFever: !!(els.boardWrap && els.boardWrap.classList.contains('fever'))
      },
      hammer: els.hammer ? {
        left: els.hammer.style.left, top: els.hammer.style.top,
        swinging: els.hammer.classList.contains('swing'),
        resting: els.hammer.classList.contains('rest')
      } : null
    };
  }

  window.MochiWhack = {
    open: open,
    close: close,
    isOpen: function () { return opened; },
    start: function (d) { if (!opened) return open(d); startRound(d); return diff; },
    strike: strike,
    state: state,
    refreshLang: refreshLang,
    syncIcons: syncIcons,
    /* 테스트용 제어 */
    debugPop: function (type, idx) {
      if (!opened || phase !== 'playing') return -1;
      type = type || 'normal';
      if (idx != null && idx >= 0 && idx < HOLES) return popAt(idx, type, true) ? idx : -1;
      for (var i = 0; i < HOLES; i++) if (!holes[i].up) { return popAt(i, type, true) ? i : -1; }
      return -1;
    },
    debugClear: function () {
      for (var i = 0; i < HOLES; i++) {
        var h = holes[i];
        if (h.up) { h.up = false; h.type = null; h.token += 1; h.el.classList.remove('up', 'escaping', 'is-gold', 'is-bomb'); }
      }
      return true;
    },
    debugPauseSpawn: function (on) { spawnPaused = !!on; return spawnPaused; },
    debugSetTimeLeft: function (ms) { timeLeft = Math.max(0, +ms || 0); hudCache = {}; updateHud(false); return timeLeft; }
  };

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})();

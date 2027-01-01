/* ============================================================
   MOCHI CAT MERGE — 🃏 모찌 짝맞추기 (card matching mini-game)
   Reuses the 7 STAGE CLEAR animal illustrations as card faces.
   © DAONSOFT
   ============================================================ */
(function () {
  'use strict';

  var I18N = (window.MOCHI_I18N && window.MOCHI_I18N.dict) || {};
  var LS_BEST = 'mochi.matchBest';
  var LS_DIFF = 'mochi.matchDiff';
  var PREVIEW_MS = 800;          // 시작 시 전체 카드 맛보기 공개 시간
  var WRONG_MS = 700;            // 틀린 카드 다시 덮는 시간 (그 사이 터치 잠금)
  var STAGGER_MS = 640;          // 덮을 때 카드별 시차(transition-delay) 해제 시점

  /* 클리어 동물 일러스트 7종 — 클리어 앨범의 256px 썸네일 재사용 (약 10KB/장) */
  var CARDS = [
    { id: 'cat',  src: 'assets/clear/thumb_01_cat.webp',    titleKey: 'clearTitleCat' },
    { id: 'dog',  src: 'assets/clear/thumb_02_dog.webp',    titleKey: 'clearTitleDog' },
    { id: 'bunny', src: 'assets/clear/thumb_03_bunny.webp', titleKey: 'clearTitleBunny' },
    { id: 'bear', src: 'assets/clear/thumb_04_bear.webp',   titleKey: 'clearTitleBear' },
    { id: 'fox',  src: 'assets/clear/thumb_05_fox.webp',    titleKey: 'clearTitleFox' },
    { id: 'dino', src: 'assets/clear/thumb_06_dino.webp',   titleKey: 'clearTitleDino' },
    { id: 'sweet', src: 'assets/clear/thumb_07_sweets.webp', titleKey: 'clearTitleSweet' }
  ];
  var DIFFS = {
    easy:   { pairs: 4, nameKey: 'matchDiffEasy' },
    normal: { pairs: 6, nameKey: 'matchDiffNormal' },
    hard:   { pairs: 7, nameKey: 'matchDiffHard' }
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
  function fmtTime(ms) {
    var s = Math.max(0, Math.floor((ms || 0) / 1000));
    return pad2(Math.floor(s / 60)) + ':' + pad2(s % 60);
  }
  function escAttr(s) {
    return String(s).replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  }
  function shuffle(arr) {
    for (var i = arr.length - 1; i > 0; i--) {
      var j = Math.floor(Math.random() * (i + 1));
      var t = arr[i]; arr[i] = arr[j]; arr[j] = t;
    }
    return arr;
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
  var diff = 'easy';
  var phase = 'idle';            // idle | preview | playing | resolving | matched-all | clear
  var deck = [];                 // [{ id, src, titleKey }] — DOM 순서
  var cardEls = [];
  var firstIdx = -1;
  var attempts = 0, matchedPairs = 0, combo = 0, maxCombo = 0, score = 0;
  var startAt = 0, endAt = 0;
  var bests = {};
  var lastResult = null;
  var timers = {};

  function clearTimer(name) { if (timers[name]) { clearTimeout(timers[name]); timers[name] = 0; } }
  function setTimer(name, fn, ms) {
    clearTimer(name);
    timers[name] = setTimeout(function () { timers[name] = 0; fn(); }, ms);
  }
  function stopTick() { if (timers.tick) { clearInterval(timers.tick); timers.tick = 0; } }
  function stopAllTimers() {
    clearTimer('preview'); clearTimer('resolve'); clearTimer('clear'); clearTimer('stagger'); clearTimer('banner');
    stopTick();
  }

  /* ---------------- records ---------------- */
  function loadBests() {
    var o = null;
    try { o = JSON.parse(lsGet(LS_BEST, 'null')); } catch (e) { o = null; }
    bests = {};
    if (o && typeof o === 'object') {
      for (var k in DIFFS) {
        if (!Object.prototype.hasOwnProperty.call(o, k)) continue;
        var r = o[k];
        if (r && typeof r === 'object' && r.stars >= 1) {
          bests[k] = {
            stars: Math.max(1, Math.min(3, r.stars | 0)),
            timeMs: Math.max(0, +r.timeMs || 0),
            attempts: Math.max(1, r.attempts | 0),
            score: Math.max(0, +r.score || 0)
          };
        }
      }
    }
  }
  function saveBests() { try { lsSet(LS_BEST, JSON.stringify(bests)); } catch (e) {} }
  function starsFor(pairs, tries) {
    var misses = Math.max(0, tries - pairs);
    if (misses <= Math.max(1, Math.floor(pairs / 3))) return 3;
    if (misses <= Math.max(3, Math.floor(pairs * 0.8))) return 2;
    return 1;
  }
  function isBetter(res, old) {
    if (!old) return true;
    if (res.stars !== old.stars) return res.stars > old.stars;
    if (res.attempts !== old.attempts) return res.attempts < old.attempts;
    return res.timeMs < old.timeMs;
  }
  function nextDiff(d) {
    var i = DIFF_ORDER.indexOf(d);
    return i >= 0 && i < DIFF_ORDER.length - 1 ? DIFF_ORDER[i + 1] : '';
  }

  /* ---------------- init ---------------- */
  function init() {
    els.screen = document.getElementById('matchScreen');
    if (!els.screen) return;
    els.openBtn = document.getElementById('matchOpenBtn');
    els.backBtn = document.getElementById('matchBackBtn');
    els.bgmBtn = document.getElementById('matchBgmBtn');
    els.bgmIcon = document.getElementById('matchBgmIcon');
    els.muteBtn = document.getElementById('matchMuteBtn');
    els.muteIcon = document.getElementById('matchMuteIcon');
    els.diffs = document.getElementById('matchDiffs');
    els.comboWrap = document.getElementById('matchComboWrap');
    els.time = document.getElementById('matchTime');
    els.tries = document.getElementById('matchTries');
    els.stars = document.getElementById('matchStars');
    els.combo = document.getElementById('matchCombo');
    els.score = document.getElementById('matchScore');
    els.boardWrap = document.getElementById('matchBoardWrap');
    els.board = document.getElementById('matchBoard');
    els.banner = document.getElementById('matchBanner');
    els.clear = document.getElementById('matchClear');
    els.clearStars = document.getElementById('matchClearStars');
    els.clearSub = document.getElementById('matchClearSub');
    els.clearTime = document.getElementById('matchClearTime');
    els.clearTries = document.getElementById('matchClearTries');
    els.clearScore = document.getElementById('matchClearScore');
    els.clearBest = document.getElementById('matchClearBest');
    els.clearConfetti = document.getElementById('matchConfetti');
    els.againBtn = document.getElementById('matchAgainBtn');
    els.nextBtn = document.getElementById('matchNextBtn');
    els.mainBtn = document.getElementById('matchMainBtn');

    loadBests();
    var saved = lsGet(LS_DIFF, 'easy');
    diff = DIFFS[saved] ? saved : 'easy';

    if (els.openBtn) els.openBtn.addEventListener('click', function () { open(); });
    if (els.backBtn) els.backBtn.addEventListener('click', function () { close(); });
    if (els.bgmBtn) els.bgmBtn.addEventListener('click', function () {
      var b = document.getElementById('bgmBtn'); if (b) b.click(); syncIcons();
    });
    if (els.muteBtn) els.muteBtn.addEventListener('click', function () {
      var b = document.getElementById('muteBtn'); if (b) b.click(); syncIcons();
    });
    if (els.diffs) els.diffs.addEventListener('click', function (e) {
      var b = e.target && e.target.closest ? e.target.closest('[data-diff]') : null;
      if (!b) return;
      var k = b.getAttribute('data-diff');
      if (!DIFFS[k]) return;
      if (k === diff && (phase === 'preview' || phase === 'playing' || phase === 'resolving' || phase === 'matched-all')) return;
      startRound(k);
    });
    if (els.board) els.board.addEventListener('click', function (e) {
      var el = e.target && e.target.closest ? e.target.closest('.mcard') : null;
      if (!el) return;
      flipCard(parseInt(el.getAttribute('data-i'), 10));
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

    renderDiffs();
    refreshLang();
  }

  /* ---------------- open / close ---------------- */
  function open(d) {
    if (!els.screen) return false;
    if (opened) { if (d && DIFFS[d]) startRound(d); return true; }
    if (window.MochiWhack && window.MochiWhack.isOpen && window.MochiWhack.isOpen()) window.MochiWhack.close();
    opened = true;
    loadBests();
    if (d && DIFFS[d]) diff = d;
    els.screen.classList.add('show');
    els.screen.setAttribute('aria-hidden', 'false');
    syncIcons();
    renderDiffs();
    refreshLang();
    try { window.dispatchEvent(new CustomEvent('mochi:match', { detail: { open: true } })); } catch (e) {}
    startRound(diff);
    return true;
  }
  function close() {
    if (!opened) return false;
    stopAllTimers();
    bgm('matchBgmStop');            // 🎵 짝맞추기 BGM 정지 → 본게임 테마 BGM 복귀
    hideClear();
    opened = false;
    phase = 'idle';
    els.screen.classList.remove('show');
    els.screen.setAttribute('aria-hidden', 'true');
    try { window.dispatchEvent(new CustomEvent('mochi:match', { detail: { open: false } })); } catch (e) {}
    return true;
  }

  /* ---------------- round ---------------- */
  function startRound(k) {
    if (DIFFS[k]) diff = k;
    lsSet(LS_DIFF, diff);
    bgm('matchBgmStart', diff);     // 🎵 난이도별 전용 퍼즐 BGM (쉬움=새벽 창가 · 보통=창가의 오후 · 하드=집중 모드)
    stopAllTimers();
    hideClear();
    if (els.banner) { els.banner.classList.remove('show'); els.banner.textContent = ''; }
    if (els.boardWrap) els.boardWrap.classList.remove('preview');

    var pairs = DIFFS[diff].pairs;
    var pool = shuffle(CARDS.slice()).slice(0, pairs);
    var cards = [];
    for (var i = 0; i < pool.length; i++) { cards.push(pool[i]); cards.push(pool[i]); }
    shuffle(cards);
    deck = cards;
    firstIdx = -1; attempts = 0; matchedPairs = 0; combo = 0; maxCombo = 0; score = 0;
    startAt = 0; endAt = 0; lastResult = null;
    phase = 'preview';

    renderBoard();
    if (els.boardWrap) els.boardWrap.classList.add('preview');
    for (var f = 0; f < cardEls.length; f++) {
      cardEls[f].style.transitionDelay = '';
      cardEls[f].classList.add('flipped');
    }
    renderDiffs();
    updateHud(false);
    sfx('pop');

    setTimer('preview', function () {
      if (!opened || phase !== 'preview') return;
      if (els.boardWrap) els.boardWrap.classList.remove('preview');
      for (var c = 0; c < cardEls.length; c++) {
        cardEls[c].style.transitionDelay = (c * 16) + 'ms';
        cardEls[c].classList.remove('flipped');
        setCardAria(c, false);
      }
      setTimer('stagger', function () {
        for (var c2 = 0; c2 < cardEls.length; c2++) cardEls[c2].style.transitionDelay = '';
      }, STAGGER_MS);
      phase = 'playing';
      startAt = now();
      startTick();
      updateHud(false);
    }, PREVIEW_MS);
  }

  function startTick() {
    stopTick();
    timers.tick = setInterval(function () {
      if (phase === 'playing' || phase === 'resolving' || phase === 'matched-all') updateTime();
    }, 200);
  }

  function renderBoard() {
    if (!els.board) return;
    var pairs = deck.length / 2;
    els.board.setAttribute('data-diff', diff);
    els.board.setAttribute('aria-label', fmt('matchDiffAria', { name: tr(DIFFS[diff].nameKey), n: pairs, c: deck.length }));
    var backLabel = escAttr(tr('matchCardBackAria'));
    var h = '';
    for (var i = 0; i < deck.length; i++) {
      var c = deck[i];
      h += '<button type="button" class="mcard" data-i="' + i + '" data-card="' + c.id + '" style="--i:' + i + '" aria-label="' + backLabel + '">' +
             '<span class="mcard-inner">' +
               '<span class="mcard-face mcard-back" aria-hidden="true"><span class="mcard-paw"></span></span>' +
               '<span class="mcard-face mcard-front"><img src="' + c.src + '" alt="" draggable="false"></span>' +
             '</span>' +
             '<span class="mcard-spark s1" aria-hidden="true">✦</span>' +
             '<span class="mcard-spark s2" aria-hidden="true">✧</span>' +
             '<span class="mcard-spark s3" aria-hidden="true">✦</span>' +
           '</button>';
    }
    els.board.innerHTML = h;
    cardEls = Array.prototype.slice.call(els.board.querySelectorAll('.mcard'));
  }

  function setCardAria(i, faceUp) {
    var el = cardEls[i];
    if (!el || !deck[i]) return;
    el.setAttribute('aria-label', faceUp ? fmt('matchCardAria', { name: tr(deck[i].titleKey) }) : tr('matchCardBackAria'));
  }

  /* ---------------- flip / match ---------------- */
  function flipCard(i) {
    if (!opened || phase !== 'playing') return false;
    if (isNaN(i) || i < 0 || i >= deck.length) return false;
    var el = cardEls[i];
    if (!el || el.classList.contains('flipped') || el.classList.contains('matched')) return false;
    el.style.transitionDelay = '';
    el.classList.add('flipped');
    setCardAria(i, true);

    if (firstIdx < 0) {
      firstIdx = i;
      sfx('matchFlip');
      return true;
    }

    var fi = firstIdx;
    var a = deck[fi], b = deck[i];
    attempts += 1;

    if (a.id === b.id) {
      matchedPairs += 1;
      combo += 1;
      if (combo > maxCombo) maxCombo = combo;
      var pts = 100 + (combo >= 2 ? (combo - 1) * 40 : 0);
      score += pts;
      el.classList.add('matched');
      cardEls[fi].classList.add('matched');
      sfx('matchPair', combo);
      showBanner(combo >= 2 ? fmt('matchComboPoint', { n: combo, b: pts }) : fmt('matchPairPoint', { b: pts }), combo);
      haptic(combo >= 2 ? [12, 24, 18] : 14);
      firstIdx = -1;
      updateHud(true);
      if (matchedPairs >= deck.length / 2) {
        phase = 'matched-all';
        setTimer('clear', function () { if (opened) finishRound(); }, 420);
      }
      return true;
    }

    /* 틀림 — 살짝 흔들린 뒤 0.7초 후 다시 덮는다. 그동안 phase='resolving'으로 추가 터치 차단 */
    combo = 0;
    phase = 'resolving';
    el.classList.add('wrong');
    cardEls[fi].classList.add('wrong');
    sfx('matchWrong');
    updateHud(true);
    setTimer('resolve', function () {
      if (!opened) return;
      cardEls[fi].classList.remove('flipped', 'wrong');
      cardEls[i].classList.remove('flipped', 'wrong');
      setCardAria(fi, false);
      setCardAria(i, false);
      firstIdx = -1;
      if (phase === 'resolving') phase = 'playing';
    }, WRONG_MS);
    return true;
  }

  function showBanner(text, tier) {
    if (!els.banner) return;
    clearTimer('banner');
    els.banner.classList.remove('show');
    els.banner.textContent = text;
    els.banner.setAttribute('data-tier', tier >= 3 ? '3' : (tier >= 2 ? '2' : '1'));
    void els.banner.offsetWidth;
    els.banner.classList.add('show');
    timers.banner = setTimeout(function () { timers.banner = 0; els.banner.classList.remove('show'); }, 1000);
  }

  /* ---------------- clear ---------------- */
  function finishRound() {
    if (phase === 'clear') return;
    phase = 'clear';
    endAt = now();
    stopTick();
    var pairs = deck.length / 2;
    var timeMs = Math.max(0, endAt - startAt);
    var stars = starsFor(pairs, attempts);
    var res = { diff: diff, pairs: pairs, stars: stars, timeMs: timeMs, attempts: attempts, score: score, maxCombo: maxCombo };
    var old = bests[diff] || null;
    var isNew = isBetter(res, old);
    res.isNew = isNew;
    if (isNew) {
      bests[diff] = { stars: stars, timeMs: Math.round(timeMs), attempts: attempts, score: score, maxCombo: maxCombo };
      saveBests();
    }
    lastResult = res;
    renderDiffs();
    renderClear(res, isNew);
    bgm('matchBgmDuck', true);      // 🎵 클리어 카드 위에서는 살짝 낮춰서
    sfx('matchWin');
    haptic([24, 40, 24, 40, 70]);
    els.clear.classList.add('show');
    els.clear.setAttribute('aria-hidden', 'false');
    updateHud(false);
    // ⭐ 첫 클리어 후 별점·리뷰 팝업 후보 (game.js 가 점수·10초 이상일 때만 1회 노출)
    try { window.dispatchEvent(new CustomEvent('mochi:round', { detail: { game: 'match', score: score, durationMs: Math.round(timeMs), stars: stars, diff: diff } })); } catch (e) {}
  }

  function renderClear(res, isNew) {
    var sp = els.clearStars ? els.clearStars.children : [];
    for (var i = 0; i < sp.length; i++) sp[i].classList.remove('on');
    if (els.clearStars) void els.clearStars.offsetWidth;
    for (i = 0; i < sp.length; i++) if (i < res.stars) sp[i].classList.add('on');
    if (els.clearStars) els.clearStars.setAttribute('aria-label', fmt('matchStarAria', { s: res.stars }));
    if (els.clearSub) els.clearSub.textContent = res.stars >= 3 ? tr('matchClearStars3') : (res.stars === 2 ? tr('matchClearStars2') : tr('matchClearStars1'));
    if (els.clearTime) els.clearTime.textContent = fmtTime(res.timeMs);
    if (els.clearTries) els.clearTries.textContent = String(res.attempts);
    if (els.clearScore) els.clearScore.textContent = String(res.score);
    if (els.clearBest) {
      var r = bests[diff] || res;
      els.clearBest.textContent = isNew ? tr('matchNewRecord') : fmt('matchBestKeep', { s: r.stars, time: fmtTime(r.timeMs), tries: r.attempts });
      els.clearBest.classList.toggle('new', !!isNew);
    }
    if (els.nextBtn) {
      var nd = nextDiff(diff);
      els.nextBtn.hidden = !nd;
      els.nextBtn.style.display = nd ? '' : 'none';
    }
    if (els.clearConfetti) {
      var cols = ['#ff7aa8', '#ffd24a', '#8fe2b0', '#8fd3ff', '#c9a2ff', '#ff9f6b', '#ffffff'];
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
      els.clearConfetti.innerHTML = h;
    }
  }

  function hideClear() {
    if (!els.clear) return;
    els.clear.classList.remove('show');
    els.clear.setAttribute('aria-hidden', 'true');
    if (els.clearConfetti) els.clearConfetti.innerHTML = '';
  }

  /* ---------------- hud ---------------- */
  function currentElapsed() {
    if (startAt && endAt) return endAt - startAt;
    if (startAt) return Math.max(0, now() - startAt);
    return 0;
  }
  function updateTime() { if (els.time) els.time.textContent = fmtTime(currentElapsed()); }
  function liveStars() {
    if (!deck.length) return 3;
    var pairs = deck.length / 2;
    var misses = Math.max(0, attempts - matchedPairs);
    return starsFor(pairs, pairs + misses);
  }
  function updateHud(popCombo) {
    updateTime();
    if (els.tries) els.tries.textContent = String(attempts);
    if (els.stars) {
      var ls = liveStars();
      var dots = els.stars.children;
      for (var d = 0; d < dots.length; d++) dots[d].classList.toggle('on', d < ls);
      els.stars.parentNode && els.stars.parentNode.setAttribute('data-stars', String(ls));
    }
    if (els.combo) els.combo.textContent = fmt('matchComboTag', { n: combo });
    if (els.score) els.score.textContent = String(score);
    if (els.comboWrap) {
      els.comboWrap.classList.toggle('hot', combo >= 2);
      if (popCombo && combo >= 2 && els.combo) {
        els.combo.style.animation = 'none';
        void els.combo.offsetWidth;
        els.combo.style.animation = '';
      }
    }
  }

  function renderDiffs() {
    if (!els.diffs) return;
    var btns = els.diffs.querySelectorAll('[data-diff]');
    for (var i = 0; i < btns.length; i++) {
      var b = btns[i];
      var k = b.getAttribute('data-diff');
      var d = DIFFS[k];
      if (!d) continue;
      var active = k === diff;
      b.classList.toggle('active', active);
      b.setAttribute('aria-pressed', active ? 'true' : 'false');
      b.setAttribute('aria-label', fmt('matchDiffAria', { name: tr(d.nameKey), n: d.pairs, c: d.pairs * 2 }));
      var meta = b.querySelector('[data-diff-meta]');
      if (meta) meta.textContent = fmt('matchPairsFmt', { n: d.pairs, c: d.pairs * 2 });
      var best = b.querySelector('[data-diff-best]');
      if (best) {
        var r = bests[k];
        best.textContent = r ? fmt('matchBestFmt', { s: r.stars, time: fmtTime(r.timeMs), tries: r.attempts }) : tr('matchNoBest');
        best.classList.toggle('has', !!r);
      }
    }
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
    if (els.openBtn) { els.openBtn.setAttribute('aria-label', tr('matchTitle')); els.openBtn.setAttribute('title', tr('matchTitle')); }
    renderDiffs();
    updateHud(false);
    if (lastResult && els.clear && els.clear.classList.contains('show')) renderClear(lastResult, !!lastResult.isNew);
    updateIconLabels();
  }

  /* ---------------- state (tests) ---------------- */
  function state() {
    var flipped = [], matched = [];
    for (var i = 0; i < cardEls.length; i++) {
      if (cardEls[i].classList.contains('flipped')) flipped.push(i);
      if (cardEls[i].classList.contains('matched')) matched.push(i);
    }
    return {
      open: opened, diff: diff, phase: phase, pairs: deck.length / 2, cards: deck.length,
      deck: deck.map(function (c) { return c.id; }),
      flipped: flipped, matched: matched, matchedPairs: matchedPairs, first: firstIdx,
      attempts: attempts, combo: combo, maxCombo: maxCombo, score: score,
      elapsedMs: Math.round(currentElapsed()),
      preview: !!(els.boardWrap && els.boardWrap.classList.contains('preview')),
      clearShown: !!(els.clear && els.clear.classList.contains('show')),
      clearHidden: els.clear ? els.clear.getAttribute('aria-hidden') : null,
      stars: lastResult ? lastResult.stars : 0, lastResult: lastResult, isNew: lastResult ? !!lastResult.isNew : false,
      bests: JSON.parse(JSON.stringify(bests)),
      nextDiff: nextDiff(diff),
      texts: {
        time: els.time ? els.time.textContent : '',
        tries: els.tries ? els.tries.textContent : '',
        combo: els.combo ? els.combo.textContent : '',
        score: els.score ? els.score.textContent : '',
        banner: els.banner ? els.banner.textContent : '',
        bannerShown: !!(els.banner && els.banner.classList.contains('show')),
        clearSub: els.clearSub ? els.clearSub.textContent : '',
        clearBest: els.clearBest ? els.clearBest.textContent : '',
        clearTime: els.clearTime ? els.clearTime.textContent : '',
        clearTries: els.clearTries ? els.clearTries.textContent : '',
        clearScore: els.clearScore ? els.clearScore.textContent : '',
        starsOn: els.clearStars ? els.clearStars.querySelectorAll('.on').length : 0,
        starsLive: els.stars ? els.stars.querySelectorAll('i.on').length : 0,
        nextHidden: els.nextBtn ? !!els.nextBtn.hidden : null,
        confetti: els.clearConfetti ? els.clearConfetti.children.length : 0
      }
    };
  }

  window.MochiMatch = {
    open: open,
    close: close,
    isOpen: function () { return opened; },
    start: function (d) { if (!opened) return open(d); startRound(d); return diff; },
    flip: flipCard,
    state: state,
    refreshLang: refreshLang,
    syncIcons: syncIcons
  };

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})();

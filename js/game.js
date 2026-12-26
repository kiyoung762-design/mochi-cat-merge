/* ============================================================
   MOCHI CAT MERGE — game engine & canvas renderer
   Matter.js physics · hand-drawn glass jar · synthesized juice
   © DAONSOFT
   ============================================================ */
(function () {
  'use strict';

  var M = window.Matter;
  var I18N = (window.MOCHI_I18N && window.MOCHI_I18N.dict) || {};
  var Snd = window.MochiAudio || null;

  /* ---------------- constants ---------------- */
  var LEVELS = 11;
  // design radius (px) per level, tuned for a 330px-wide jar interior
  var LEVEL_R = [15, 18.5, 23, 27.5, 32.5, 38, 44, 50.5, 57.5, 65.5, 74];
  var SPAWN_TABLE = [[1, 29], [2, 24], [3, 19], [4, 16], [5, 12]];
  var MERGE_BASE = [0, 0, 30, 60, 100, 150, 210, 280, 360, 450, 550, 660];
  var GRAND_BONUS = 5000;
  var DANGER_LIMIT = 2.5;
  var DROP_COOLDOWN = 0.45;
  var COMBO_WINDOW = 1.25;
  var LS_BEST = 'mochi.best';
  var LS_MUTED = 'mochi.muted';
  var LS_BGM = 'mochi.bgm';
  var LS_LANG = 'mochi.lang';
  var FONT = '"Jua", "Hiragino Maru Gothic ProN", "Yu Gothic", "Noto Sans KR", "Malgun Gothic", sans-serif';
  var TAU = Math.PI * 2;

  /* ---------------- helpers ---------------- */
  function clamp(v, a, b) { return v < a ? a : (v > b ? b : v); }
  function lerp(a, b, t) { return a + (b - a) * t; }
  function rand(a, b) { return a + Math.random() * (b - a); }
  function pick(arr) { return arr[(Math.random() * arr.length) | 0]; }
  function easeOutCubic(t) { return 1 - Math.pow(1 - t, 3); }
  function easeOutBack(t) { var c1 = 1.70158, c3 = c1 + 1; return 1 + c3 * Math.pow(t - 1, 3) + c1 * Math.pow(t - 1, 2); }
  function fmt(n) { return Math.round(n).toLocaleString('en-US'); }
  function pad2(n) { return n < 10 ? '0' + n : '' + n; }
  function spriteSrc(level) { return 'assets/cat-' + pad2(level) + '.png'; }
  function lsGet(k, d) { try { var v = localStorage.getItem(k); return v == null ? d : v; } catch (e) { return d; } }
  function lsSet(k, v) { try { localStorage.setItem(k, String(v)); } catch (e) {} }
  function seeded(seed) {
    return function () {
      seed |= 0; seed = seed + 0x6D2B79F5 | 0;
      var t = Math.imul(seed ^ seed >>> 15, 1 | seed);
      t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t;
      return ((t ^ t >>> 14) >>> 0) / 4294967296;
    };
  }
  function vibrate(pattern) {
    if (navigator.vibrate) { try { navigator.vibrate(pattern); } catch (e) {} }
  }

  /* ---------------- DOM refs ---------------- */
  var els = {};
  var canvas, ctx;

  /* ---------------- state ---------------- */
  var dpr = 1, cw = 0, ch = 0;
  var geo = null;
  var engine = null, world = null, walls = [];
  var cats = [];
  var catByBody = new Map();
  var particles = [];
  var floaters = [];
  var SPRITES = [];
  var spritesReady = false;

  var state = 'title';          // title | playing | gameover
  var time = 0;
  var physAcc = 0;

  var lang = 'ko';
  var muted = false;
  var bgmOn = true;
  var best = 0;

  var score = 0, maxLevel = 0, combo = 0, comboTimer = 0, lastMergeAt = -99;
  var mergesCount = 0, dropsCount = 0;
  var discovered = new Set();
  var currentLevel = 1, nextLevel = 2;
  var heldAppearT = 0;
  var cooldown = 0;
  var dragging = false, pointerId = null;
  var aimX = 0;

  var dangerTimer = 0, dangerActive = false;
  var shakeTime = 0, shakeDur = 0.3, shakeAmp = 0;
  var hintVisible = false, hintUntil = 0, hintDismissed = false;
  var grandBannerUntil = 0;
  var pendingDrops = [];
  var last = 0;

  /* ============================================================
     I18N
     ============================================================ */
  function tr(key) {
    var d = I18N[lang] || I18N.ko || {};
    return d[key] != null ? d[key] : (I18N.ko && I18N.ko[key] != null ? I18N.ko[key] : key);
  }
  function catName(level) {
    var d = I18N[lang] || I18N.ko || {};
    var arr = d.cats || (I18N.ko && I18N.ko.cats) || [];
    return arr[level - 1] || '';
  }

  function applyLang(l) {
    if (!I18N[l]) l = 'ko';
    lang = l;
    lsSet(LS_LANG, l);
    document.documentElement.lang = l;
    document.title = tr('pageTitle');
    var nodes = document.querySelectorAll('[data-i18n]');
    for (var i = 0; i < nodes.length; i++) {
      var el = nodes[i];
      var k = el.getAttribute('data-i18n');
      if (el === els.startBtn) { el.textContent = spritesReady ? tr('start') : tr('loading'); continue; }
      el.textContent = tr(k);
    }
    var lbs = document.querySelectorAll('.lang-btn');
    for (var j = 0; j < lbs.length; j++) {
      var on = lbs[j].getAttribute('data-lang') === l;
      lbs[j].classList.toggle('active', on);
      lbs[j].setAttribute('aria-pressed', on ? 'true' : 'false');
    }
    refreshDexTitles();
    refreshMuteBtn();
    refreshBgmBtn();
    if (els.goMaxName && maxLevel > 0) els.goMaxName.textContent = catName(maxLevel);
    updateHud();
  }

  function refreshMuteBtn() {
    if (!els.muteBtn) return;
    els.muteIcon.textContent = muted ? '🔇' : '🔊';
    var label = muted ? tr('soundOn') : tr('soundOff');
    els.muteBtn.setAttribute('aria-label', label);
    els.muteBtn.setAttribute('title', label);
    els.muteBtn.setAttribute('aria-pressed', muted ? 'true' : 'false');
  }

  function refreshBgmBtn() {
    if (!els.bgmBtn) return;
    if (els.bgmIcon) els.bgmIcon.textContent = '🎵';
    var label = bgmOn ? tr('bgmOff') : tr('bgmOn');
    els.bgmBtn.setAttribute('aria-label', label);
    els.bgmBtn.setAttribute('title', label);
    els.bgmBtn.setAttribute('aria-pressed', bgmOn ? 'true' : 'false');
  }

  function refreshDexTitles() {
    if (!els.dexStrip) return;
    var chips = els.dexStrip.children;
    for (var i = 0; i < chips.length; i++) {
      var lvl = i + 1;
      var name = catName(lvl);
      chips[i].setAttribute('title', name);
      chips[i].setAttribute('aria-label', lvl + '. ' + name);
    }
    if (els.nextImg) els.nextImg.alt = catName(nextLevel);
  }

  /* ============================================================
     GEOMETRY
     ============================================================ */
  function computeGeo() {
    var w = cw, h = ch;
    var base = clamp(w / 390, 0.85, 1.45);
    var topArea = 86 * base;
    var bottomMargin = 12 * base;
    var jarH = h - topArea - bottomMargin;
    var jarW = Math.min(w - 24 * base, jarH * 0.76, 520);
    var frame = Math.max(12.5, jarW * 0.048);
    var ox = (w - jarW) / 2, oy = topArea;
    var x0 = ox + frame, x1 = ox + jarW - frame;
    var y0 = oy + frame, y1 = oy + jarH - frame;
    var innerW = x1 - x0, innerH = y1 - y0;
    var scale = innerW / 330;
    geo = {
      w: w, h: h, base: base, topArea: topArea, bottomMargin: bottomMargin,
      jarH: jarH, jarW: jarW, frame: frame, ox: ox, oy: oy,
      x0: x0, x1: x1, y0: y0, y1: y1, innerW: innerW, innerH: innerH, scale: scale,
      dangerY: y0 + innerH * 0.15,
      cornerInner: Math.max(8, 13 * scale)
    };
  }

  function visualRadius(level) { return LEVEL_R[level - 1] * geo.scale; }
  function physRadius(level) { return LEVEL_R[level - 1] * 0.92 * geo.scale; }
  function heldY(level) {
    var vr = visualRadius(level);
    var c = geo.oy - 7 * geo.base - vr;
    return Math.max(vr * 0.94 + 2, c);
  }
  function clampAim(x, level) {
    var vr = visualRadius(level);
    return clamp(x, geo.x0 + vr * 0.98 + 1, geo.x1 - vr * 0.98 - 1);
  }

  /* ============================================================
     PHYSICS WORLD
     ============================================================ */
  function initPhysics() {
    engine = M.Engine.create();
    engine.gravity.x = 0;
    engine.gravity.y = 1.05;
    engine.gravity.scale = 0.0011;
    engine.positionIterations = 8;
    engine.velocityIterations = 8;
    engine.constraintIterations = 3;
    world = engine.world;

    M.Events.on(engine, 'collisionStart', onCollisionStart);
  }

  function rebuildWalls() {
    for (var i = 0; i < walls.length; i++) M.Composite.remove(world, walls[i]);
    walls = [];
    var t = 90;
    var opts = { isStatic: true, friction: 0.4, frictionStatic: 0.6, restitution: 0.02, label: 'wall' };
    var midY = (geo.y0 + geo.y1) / 2;
    var tall = geo.innerH + 500;
    walls.push(M.Bodies.rectangle(geo.x0 - t / 2, midY, t, tall, opts));
    walls.push(M.Bodies.rectangle(geo.x1 + t / 2, midY, t, tall, opts));
    walls.push(M.Bodies.rectangle((geo.x0 + geo.x1) / 2, geo.y1 + t / 2, geo.innerW + 400, t, opts));
    for (var j = 0; j < walls.length; j++) M.Composite.add(world, walls[j]);
  }

  function onCollisionStart(evt) {
    var pairs = evt.pairs || [];
    for (var i = 0; i < pairs.length; i++) {
      var p = pairs[i];
      var ba = p.bodyA, bb = p.bodyB;
      var ca = catByBody.get(ba.id), cb = catByBody.get(bb.id);
      if (!ca && !cb) continue;
      var va = ba.velocity, vb = bb.velocity;
      var rel = Math.sqrt((va.x - vb.x) * (va.x - vb.x) + (va.y - vb.y) * (va.y - vb.y));
      if (rel < 0.5) continue;
      var imp = Math.min(rel, 13);
      if (ca && !ca.consumed) ca.sq.v += imp * 0.42;
      if (cb && !cb.consumed) cb.sq.v += imp * 0.42;
      if (rel > 2.6) {
        if (Snd) Snd.land(rel / 10);
        var x = p.collision ? p.collision.supports[0] ? p.collision.supports[0].x : ba.position.x : ba.position.x;
        var y = p.collision ? p.collision.supports[0] ? p.collision.supports[0].y : ba.position.y : ba.position.y;
        if (ca || cb) {
          var cat = ca || cb;
          fxDust(x, y, 3 + Math.min(4, (rel | 0)), cat.vr);
        }
      }
    }
  }

  /* ============================================================
     CATS
     ============================================================ */
  function addCat(level, x, y, opts) {
    opts = opts || {};
    var pr = physRadius(level), vr = visualRadius(level);
    var body = M.Bodies.circle(x, y, pr, {
      restitution: 0.12,
      friction: 0.42,
      frictionStatic: 0.7,
      frictionAir: 0.003,
      density: 0.001,
      slop: 0.02,
      label: 'cat'
    });
    if (opts.vy != null || opts.vx != null) {
      M.Body.setVelocity(body, { x: opts.vx || 0, y: opts.vy || 0 });
    }
    M.Composite.add(world, body);
    var cat = {
      body: body, level: level, pr: pr, vr: vr,
      img: SPRITES[level - 1] || null,
      born: time,
      popStart: opts.pop ? time : -10,
      consumed: false,
      phase: Math.random() * TAU,
      sq: { s: opts.pop ? -0.26 : 0, v: 0 }
    };
    cats.push(cat);
    catByBody.set(body.id, cat);
    return cat;
  }

  function removeAllCats() {
    for (var i = 0; i < cats.length; i++) {
      M.Composite.remove(world, cats[i].body);
    }
    cats = [];
    catByBody.clear();
  }

  function randomSpawnLevel() {
    var total = 0, i;
    for (i = 0; i < SPAWN_TABLE.length; i++) total += SPAWN_TABLE[i][1];
    var r = Math.random() * total;
    for (i = 0; i < SPAWN_TABLE.length; i++) {
      r -= SPAWN_TABLE[i][1];
      if (r <= 0) return SPAWN_TABLE[i][0];
    }
    return 1;
  }

  function discover(level) {
    if (discovered.has(level)) return;
    discovered.add(level);
    if (level > maxLevel) maxLevel = level;
    var chip = els.dexStrip.children[level - 1];
    if (chip) chip.classList.add('on');
    if (level >= 2 && Snd) Snd.unlockCat();
    updateHud();
  }

  function resetDex() {
    var chips = els.dexStrip.children;
    for (var i = 0; i < chips.length; i++) chips[i].classList.remove('on');
  }

  /* ============================================================
     GAME FLOW
     ============================================================ */
  function startGame() {
    if (!spritesReady) return;
    if (Snd) Snd.unlock();
    if (Snd) Snd.bgmGameStart();
    pendingDrops = [];
    removeAllCats();
    particles = [];
    floaters = [];
    score = 0; combo = 0; comboTimer = 0; lastMergeAt = -99;
    mergesCount = 0; dropsCount = 0; maxLevel = 0;
    discovered.clear();
    resetDex();
    dangerTimer = 0; dangerActive = false;
    shakeTime = 0;
    cooldown = 0.12;
    dragging = false; pointerId = null;
    currentLevel = randomSpawnLevel();
    nextLevel = randomSpawnLevel();
    heldAppearT = time;
    aimX = clampAim((geo.x0 + geo.x1) / 2, currentLevel);
    state = 'playing';
    els.app.classList.remove('title-mode');
    els.titleOverlay.classList.add('hide');
    els.titleOverlay.setAttribute('aria-hidden', 'true');
    els.overModal.classList.remove('show');
    els.overModal.setAttribute('aria-hidden', 'true');
    els.grandBanner.classList.remove('show');
    grandBannerUntil = 0;
    hintDismissed = false;
    hideHint();
    showHint(time + 5.5);
    updateHud(true);
    if (Snd) Snd.pop();
  }

  function hideHint() {
    hintVisible = false;
    els.hint.classList.remove('show');
  }

  function showHint(until) {
    hintVisible = true;
    hintUntil = until;
    els.hint.textContent = tr('hint');
    els.hint.classList.add('show');
  }

  function dropCurrent() {
    if (state !== 'playing' || cooldown > 0 || !spritesReady) return false;
    var lvl = currentLevel;
    var x = clampAim(aimX, lvl);
    var y = heldY(lvl);
    var c = addCat(lvl, x, y, {});
    M.Body.setVelocity(c.body, { x: 0, y: 1.4 });
    M.Body.setAngularVelocity(c.body, rand(-0.04, 0.04));
    discover(lvl);
    dropsCount++;
    currentLevel = nextLevel;
    nextLevel = randomSpawnLevel();
    heldAppearT = time;
    aimX = clampAim(aimX, currentLevel);
    cooldown = DROP_COOLDOWN;
    if (Snd) Snd.pop();
    if (hintVisible) hideHint();
    hintDismissed = true;
    updateHud();
    return true;
  }

  function addScore(pts) {
    score += pts;
    updateHud();
  }

  function updateHud(bump) {
    if (!els.score) return;
    els.score.textContent = fmt(score);
    els.best.textContent = fmt(Math.max(best, score));
    if (els.coverBest) els.coverBest.textContent = fmt(Math.max(best, score));
    els.nextImg.src = spriteSrc(nextLevel);
    els.nextImg.alt = catName(nextLevel);
    els.dexCount.textContent = state === 'title' ? String(LEVELS) : String(discovered.size);
    if (bump) {
      els.score.classList.remove('bump');
      void els.score.offsetWidth;
      els.score.classList.add('bump');
    }
  }

  function onScorePulse() {
    els.score.classList.remove('bump');
    void els.score.offsetWidth;
    els.score.classList.add('bump');
  }

  function updateDanger(dt) {
    var over = false;
    for (var i = 0; i < cats.length; i++) {
      var c = cats[i];
      if (c.consumed) continue;
      if (time - c.born < 1.15) continue;
      if (c.body.position.y - c.vr < geo.dangerY) { over = true; break; }
    }
    if (over) {
      dangerTimer += dt;
      dangerActive = true;
      if (dangerTimer >= DANGER_LIMIT) {
        triggerGameOver();
      }
    } else {
      dangerTimer = Math.max(0, dangerTimer - dt * 1.6);
      if (dangerTimer <= 0) dangerActive = false;
    }
  }

  function triggerGameOver() {
    if (state !== 'playing') return;
    state = 'gameover';
    dangerTimer = 0; dangerActive = false;
    dragging = false; pointerId = null;
    combo = 0; comboTimer = 0;
    hideHint();
    var isRecord = score > best && score > 0;
    if (score > best) {
      best = score;
      lsSet(LS_BEST, best);
    }
    els.goScore.textContent = fmt(score);
    els.goBest.textContent = fmt(Math.max(best, score));
    els.newRecord.style.display = isRecord ? '' : 'none';
    var ml = Math.max(1, maxLevel);
    els.goMaxImg.src = spriteSrc(ml);
    els.goMaxImg.alt = catName(ml);
    els.goMaxName.textContent = catName(ml);
    els.overModal.classList.add('show');
    els.overModal.setAttribute('aria-hidden', 'false');
    if (Snd) Snd.gameover();
    if (Snd) Snd.bgmGameOver();
    vibrate([40, 60, 40]);
    updateHud();
  }

  /* ============================================================
     MERGING
     ============================================================ */
  function processMerges() {
    var n = cats.length;
    var any = false;
    for (var i = 0; i < n; i++) {
      var a = cats[i];
      if (a.consumed) continue;
      for (var j = i + 1; j < n; j++) {
        var b = cats[j];
        if (b.consumed || a.level !== b.level) continue;
        var dx = b.body.position.x - a.body.position.x;
        var dy = b.body.position.y - a.body.position.y;
        var rr = a.pr + b.pr + 1.2 * geo.scale;
        if (dx * dx + dy * dy <= rr * rr) {
          doMerge(a, b);
          any = true;
          if (a.consumed) break;
        }
      }
    }
    if (any) {
      var out = [];
      for (var k = 0; k < cats.length; k++) if (!cats[k].consumed) out.push(cats[k]);
      cats = out;
    }
  }

  function doMerge(a, b) {
    a.consumed = true; b.consumed = true;
    var mid = {
      x: (a.body.position.x + b.body.position.x) / 2,
      y: (a.body.position.y + b.body.position.y) / 2
    };
    M.Composite.remove(world, a.body);
    M.Composite.remove(world, b.body);
    catByBody.delete(a.body.id);
    catByBody.delete(b.body.id);

    var newLevel = a.level + 1;
    mergesCount++;
    var now = time;
    if (now - lastMergeAt <= COMBO_WINDOW) combo++; else combo = 1;
    lastMergeAt = now;
    comboTimer = COMBO_WINDOW + 0.4;
    var mult = 1 + 0.25 * (combo - 1);

    if (newLevel > LEVELS) {
      // 두 그랜드 왕모찌가 만났다 — 초대형 축하!
      var gpts = Math.round(GRAND_BONUS * mult / 10) * 10;
      addScore(gpts);
      onScorePulse();
      fxGrand(mid.x, mid.y);
      addFloater(mid.x, mid.y - 18 * geo.base, '+' + fmt(gpts), 'gold', 34, 1.7);
      shake(16, 0.7);
      if (Snd) Snd.grand();
      vibrate([30, 40, 30, 40, 90]);
      showGrandBanner();
      return;
    }

    var pr = physRadius(newLevel);
    var x = clamp(mid.x, geo.x0 + pr * 1.01, geo.x1 - pr * 1.01);
    var y = clamp(mid.y, geo.y0 + pr * 1.01, geo.y1 - pr * 1.01);
    addCat(newLevel, x, y, { pop: true, vy: -0.8 });
    discover(newLevel);

    var base = MERGE_BASE[newLevel] || 0;
    var pts = Math.round(base * mult / 10) * 10;
    addScore(pts);
    onScorePulse();

    var vr = visualRadius(newLevel);
    fxMerge(newLevel, x, y);
    addFloater(x, y - vr * 0.95, '+' + fmt(pts), 'score', newLevel >= 8 ? 28 : 22, 1.15);
    if (combo >= 2) {
      addFloater(x + 8, y - vr * 0.95 - 30 * geo.base, tr('comboWord') + ' x' + combo + '!', 'combo', 19, 1.15);
    }
    if (Snd) Snd.merge(combo, newLevel);
    vibrate(newLevel >= 8 ? [16, 20, 16] : [15]);
    if (newLevel >= 6) shake(1.4 + newLevel * 0.42, 0.28);
    if (newLevel === 11) {
      // 그랜드 왕모찌 탄생 순간 — 특별한 팡파르
      fxConfetti(x, y, 46);
      fxSparkleBurst(x, y, 28, 260);
      if (Snd) Snd.unlockCat();
      shake(6, 0.4);
    }
  }

  function showGrandBanner() {
    els.grandBanner.querySelector('span').textContent = tr('grand');
    els.grandBanner.classList.remove('show');
    void els.grandBanner.offsetWidth;
    els.grandBanner.classList.add('show');
    grandBannerUntil = time + 2.6;
  }

  /* ============================================================
     FX — particles & floating text
     ============================================================ */
  function shake(amp, dur) {
    shakeAmp = Math.max(shakeAmp, amp);
    shakeDur = dur;
    shakeTime = dur;
  }

  function addFloater(x, y, text, style, size, maxLife) {
    var styles = {
      score: { fill: '#ffe14d', stroke: '#7b431b' },
      combo: { fill: '#ff5f96', stroke: '#ffffff' },
      gold: { fill: '#ffd23e', stroke: '#7b431b' },
      grand: { fill: '#fff2ae', stroke: '#8a4a1d' },
      info: { fill: '#ffffff', stroke: 'rgba(90,50,20,0.85)' }
    };
    var st = styles[style] || styles.score;
    floaters.push({
      x: x, y: y, text: text, size: size || 22,
      fill: st.fill, stroke: st.stroke,
      life: 0, max: maxLife || 1.1, pop: 0, vy: -46
    });
  }

  function fxMerge(level, x, y) {
    var vr = visualRadius(level);
    var c = Math.min(1, level / 11);
    particles.push({
      type: 'ring', x: x, y: y, r0: vr * 0.72, r1: vr * (1.9 + 1.3 * c),
      life: 0, max: 0.42 + 0.22 * c, color: level >= 10 ? '255,214,88' : '255,240,170', width: 3 + 3.2 * c
    });
    if (level >= 8) {
      particles.push({
        type: 'ring', x: x, y: y, r0: vr * 0.5, r1: vr * (2.8 + c),
        life: 0, max: 0.75, color: '255,255,255', width: 2.2
      });
    }
    particles.push({ type: 'flash', x: x, y: y, life: 0, max: 0.26, size: vr * 2.1, color: '255,236,170' });
    var nSpark = 8 + level * 2;
    for (var i = 0; i < nSpark; i++) {
      var a = Math.random() * TAU, sp = rand(60, 150 + level * 24);
      particles.push({
        type: Math.random() < 0.42 ? 'star' : 'spark',
        x: x + rand(-vr * 0.3, vr * 0.3), y: y + rand(-vr * 0.3, vr * 0.3),
        vx: Math.cos(a) * sp, vy: Math.sin(a) * sp - rand(20, 80),
        life: 0, max: rand(0.45, 0.95),
        size: rand(3.5, 7 + level * 0.55),
        color: pick(['#ffe27a', '#fff6c9', '#ffd0e0', '#ffb3cc', '#ffffff']),
        rot: rand(0, TAU), vr: rand(-6, 6), grav: 250
      });
    }
    var nHeart = 2 + Math.floor(level / 3);
    for (var j = 0; j < nHeart; j++) {
      particles.push({
        type: 'heart',
        x: x + rand(-vr * 0.55, vr * 0.55), y: y + rand(-vr * 0.35, vr * 0.2),
        vx: rand(-32, 32), vy: rand(-105, -48),
        life: 0, max: rand(0.75, 1.2),
        size: rand(7, 10 + level * 0.45),
        color: pick(['#ff8fb0', '#ff6f9c', '#ffa8c4', '#ff9dbb']),
        rot: rand(-0.4, 0.4), vr: rand(-1.2, 1.2), grav: -24
      });
    }
  }

  function fxSparkleBurst(x, y, n, speed) {
    for (var i = 0; i < n; i++) {
      var a = Math.random() * TAU, sp = rand(0.4, 1) * speed;
      particles.push({
        type: Math.random() < 0.5 ? 'star' : 'spark',
        x: x, y: y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp - 40,
        life: 0, max: rand(0.7, 1.4), size: rand(5, 10),
        color: pick(['#ffe27a', '#fff6c9', '#ffd0e0', '#ffc46b', '#ffffff']),
        rot: rand(0, TAU), vr: rand(-7, 7), grav: 190
      });
    }
  }

  function fxConfetti(x, y, n) {
    var cols = ['#ffd447', '#ff8fb0', '#7fe0a8', '#8fd3ff', '#c7a6ff', '#ffb26b', '#fff4d0', '#ff6f9c'];
    for (var i = 0; i < n; i++) {
      var a = rand(-Math.PI, 0), sp = rand(120, 420);
      particles.push({
        type: 'confetti',
        x: x + rand(-20, 20), y: y + rand(-20, 20),
        vx: Math.cos(a) * sp, vy: Math.sin(a) * sp - rand(40, 160),
        life: 0, max: rand(1.4, 2.3),
        w: rand(6, 11), h: rand(4, 7),
        color: pick(cols),
        rot: rand(0, TAU), vr: rand(-10, 10), grav: 320,
        seed: rand(0, 10)
      });
    }
  }

  function fxGrand(x, y) {
    var s = geo.scale;
    for (var i = 0; i < 4; i++) {
      particles.push({
        type: 'ring', x: x, y: y, r0: 20 * s, r1: (140 + i * 62) * s,
        life: -i * 0.07, max: 0.72 + i * 0.14,
        color: i % 2 ? '255,240,180' : '255,214,88', width: 6 - i * 0.8
      });
    }
    particles.push({ type: 'flash', x: x, y: y, life: 0, max: 0.6, size: 190 * s, color: '255,240,190' });
    fxSparkleBurst(x, y, 46, 320);
    fxConfetti(x, y, 110);
    for (var j = 0; j < 18; j++) {
      particles.push({
        type: 'heart', x: x + rand(-60, 60) * s, y: y + rand(-30, 20) * s,
        vx: rand(-70, 70), vy: rand(-180, -70),
        life: 0, max: rand(1.1, 1.8), size: rand(10, 17),
        color: pick(['#ff8fb0', '#ff6f9c', '#ffa8c4', '#ffe27a']),
        rot: rand(-0.5, 0.5), vr: rand(-1.6, 1.6), grav: -30
      });
    }
    // golden rain from the top of the jar
    var cols = ['#ffd447', '#ff8fb0', '#7fe0a8', '#8fd3ff', '#c7a6ff', '#fff4d0'];
    for (var k = 0; k < 46; k++) {
      particles.push({
        type: 'confetti',
        x: rand(geo.x0 + 10, geo.x1 - 10), y: geo.y0 + rand(0, 40),
        vx: rand(-60, 60), vy: rand(40, 180),
        life: 0, max: rand(1.3, 2.2), w: rand(5, 10), h: rand(4, 7),
        color: pick(cols), rot: rand(0, TAU), vr: rand(-9, 9), grav: 260, seed: rand(0, 10)
      });
    }
  }

  function fxDust(x, y, n, vr) {
    for (var i = 0; i < n; i++) {
      particles.push({
        type: 'puff',
        x: x + rand(-vr * 0.5, vr * 0.5), y: y + rand(-4, 4),
        vx: rand(-30, 30), vy: rand(-26, -6),
        life: 0, max: rand(0.28, 0.5),
        size: rand(5, 8 + vr * 0.08),
        color: '#fff3dd', grav: -10
      });
    }
  }

  function updateFx(dt) {
    var i, p, alive;
    // particles
    alive = [];
    for (i = 0; i < particles.length; i++) {
      p = particles[i];
      p.life += dt;
      if (p.life < 0) { alive.push(p); continue; }
      if (p.life >= p.max) continue;
      if (p.type !== 'ring' && p.type !== 'flash') {
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        p.vy += (p.grav || 0) * dt;
        p.vx *= (1 - 0.55 * dt);
        if (p.rot != null) p.rot += (p.vr || 0) * dt;
      }
      alive.push(p);
    }
    particles = alive;
    // floaters
    alive = [];
    for (i = 0; i < floaters.length; i++) {
      p = floaters[i];
      p.life += dt;
      if (p.life >= p.max) continue;
      p.y += p.vy * dt;
      p.vy *= (1 - 1.6 * dt);
      p.pop = Math.min(1, p.pop + dt / 0.22);
      alive.push(p);
    }
    floaters = alive;
  }

  /* ============================================================
     UPDATE
     ============================================================ */
  function stepPhysics(dt) {
    M.Engine.update(engine, dt * 1000);
    if (state === 'playing') {
      processMerges();
      updateDanger(dt);
    }
  }

  function update(dt) {
    time += dt;

    if (state === 'playing') {
      if (cooldown > 0) cooldown = Math.max(0, cooldown - dt);
      if (combo > 0) {
        comboTimer -= dt;
        if (comboTimer <= 0) combo = 0;
      }
      if (hintVisible && time > hintUntil) hideHint();
    }
    if (grandBannerUntil && time > grandBannerUntil) {
      grandBannerUntil = 0;
      els.grandBanner.classList.remove('show');
    }

    // attract-mode staggered drops
    if (state === 'title' && pendingDrops.length) {
      for (var i = pendingDrops.length - 1; i >= 0; i--) {
        if (time >= pendingDrops[i].at) {
          var pd = pendingDrops.splice(i, 1)[0];
          if (!pd.sent) {
            var vr = visualRadius(pd.level);
            var x = clamp(geo.x0 + geo.innerW * pd.fx, geo.x0 + vr + 2, geo.x1 - vr - 2);
            addCat(pd.level, x, geo.y0 + vr + 6, {});
          }
        }
      }
    }

    // squash springs
    for (var c = 0; c < cats.length; c++) {
      var cat = cats[c];
      if (cat.consumed) continue;
      cat.sq.v += (-200 * cat.sq.s - 14 * cat.sq.v) * dt;
      cat.sq.s += cat.sq.v * dt;
      cat.sq.s = clamp(cat.sq.s, -0.42, 0.42);
    }

    updateFx(dt);

    if (shakeTime > 0) shakeTime = Math.max(0, shakeTime - dt);

    // fixed timestep physics
    physAcc += dt;
    var step = 1 / 60, guard = 0;
    while (physAcc >= step && guard < 5) {
      if (state !== 'paused') stepPhysics(step);
      physAcc -= step;
      guard++;
    }
    if (physAcc > step) physAcc = 0;
  }

  /* ============================================================
     RENDER HELPERS
     ============================================================ */
  function rrPath(c, x, y, w, h, r) {
    r = Math.min(r, w / 2, h / 2);
    c.moveTo(x + r, y);
    c.arcTo(x + w, y, x + w, y + h, r);
    c.arcTo(x + w, y + h, x, y + h, r);
    c.arcTo(x, y + h, x, y, r);
    c.arcTo(x, y, x + w, y, r);
    c.closePath();
  }

  function starPath(c, r) {
    c.beginPath();
    for (var i = 0; i < 8; i++) {
      var a = i * Math.PI / 4 - Math.PI / 2;
      var rr = i % 2 === 0 ? r : r * 0.34;
      var x = Math.cos(a) * rr, y = Math.sin(a) * rr;
      if (i === 0) c.moveTo(x, y); else c.lineTo(x, y);
    }
    c.closePath();
  }

  function heartPath(c, s) {
    c.beginPath();
    c.moveTo(0, s * 0.36);
    c.bezierCurveTo(s * 0.95, -s * 0.22, s * 0.56, -s * 0.98, 0, -s * 0.44);
    c.bezierCurveTo(-s * 0.56, -s * 0.98, -s * 0.95, -s * 0.22, 0, s * 0.36);
    c.closePath();
  }

  function goldGrad(c, x0, y0, x1, y1) {
    var g = c.createLinearGradient(x0, y0, x1, y1);
    g.addColorStop(0, '#8a6220');
    g.addColorStop(0.22, '#f4da7c');
    g.addColorStop(0.45, '#fff3c2');
    g.addColorStop(0.68, '#d3a63f');
    g.addColorStop(0.86, '#f8e08e');
    g.addColorStop(1, '#9c7427');
    return g;
  }

  function rivet(c, x, y, r) {
    var g = c.createRadialGradient(x - r * 0.35, y - r * 0.35, r * 0.1, x, y, r);
    g.addColorStop(0, '#fff8d8');
    g.addColorStop(0.55, '#e8c260');
    g.addColorStop(1, '#8a6420');
    c.fillStyle = g;
    c.beginPath(); c.arc(x, y, r, 0, TAU); c.fill();
  }

  function drawCornerBracket(tx, ty, sx, sy) {
    var B = geo.base, f = geo.frame;
    var arm = 46 * B, th = f + 9 * B;
    ctx.save();
    ctx.translate(tx, ty);
    ctx.scale(sx, sy);
    ctx.shadowColor = 'rgba(48, 26, 6, 0.4)';
    ctx.shadowBlur = 5 * B; ctx.shadowOffsetY = 2 * B;
    ctx.beginPath(); rrPath(ctx, 0, 0, arm, th, 7 * B);
    ctx.fillStyle = goldGrad(ctx, 0, 0, arm, th); ctx.fill();
    ctx.beginPath(); rrPath(ctx, 0, 0, th, arm, 7 * B);
    ctx.fillStyle = goldGrad(ctx, 0, 0, th, arm); ctx.fill();
    ctx.shadowColor = 'transparent'; ctx.shadowBlur = 0; ctx.shadowOffsetY = 0;
    ctx.lineWidth = 1.3 * B; ctx.strokeStyle = 'rgba(88, 58, 14, 0.65)';
    ctx.beginPath(); rrPath(ctx, 0, 0, arm, th, 7 * B); ctx.stroke();
    ctx.beginPath(); rrPath(ctx, 0, 0, th, arm, 7 * B); ctx.stroke();
    // decorative inner lines
    ctx.strokeStyle = 'rgba(255, 246, 205, 0.55)'; ctx.lineWidth = 1.1 * B;
    ctx.beginPath(); ctx.moveTo(th + 5 * B, th * 0.5); ctx.lineTo(arm - 12 * B, th * 0.5); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(th * 0.5, th + 5 * B); ctx.lineTo(th * 0.5, arm - 12 * B); ctx.stroke();
    rivet(ctx, arm - 9 * B, th * 0.5, 2.7 * B);
    rivet(ctx, th * 0.5, arm - 9 * B, 2.7 * B);
    rivet(ctx, th * 0.52, th * 0.52, 2.2 * B);
    ctx.restore();
  }

  function drawMidClasp(cx, cy, horizontal) {
    var B = geo.base, f = geo.frame;
    var len = 42 * B, th = f + 7 * B;
    ctx.save();
    ctx.translate(cx, cy);
    if (!horizontal) ctx.rotate(Math.PI / 2);
    ctx.shadowColor = 'rgba(48, 26, 6, 0.35)';
    ctx.shadowBlur = 4 * B; ctx.shadowOffsetY = 1.5 * B;
    ctx.beginPath(); rrPath(ctx, -len / 2, -th / 2, len, th, 6 * B);
    ctx.fillStyle = goldGrad(ctx, 0, -th / 2, 0, th / 2); ctx.fill();
    ctx.shadowColor = 'transparent'; ctx.shadowBlur = 0; ctx.shadowOffsetY = 0;
    ctx.lineWidth = 1.2 * B; ctx.strokeStyle = 'rgba(88, 58, 14, 0.65)';
    ctx.beginPath(); rrPath(ctx, -len / 2, -th / 2, len, th, 6 * B); ctx.stroke();
    ctx.strokeStyle = 'rgba(255, 246, 205, 0.5)'; ctx.lineWidth = 1 * B;
    ctx.beginPath(); ctx.moveTo(-len / 2 + 12 * B, 0); ctx.lineTo(len / 2 - 12 * B, 0); ctx.stroke();
    rivet(ctx, -len / 2 + 8 * B, 0, 2.5 * B);
    rivet(ctx, len / 2 - 8 * B, 0, 2.5 * B);
    ctx.restore();
  }

  function drawGroundShadow() {
    var g = geo;
    ctx.save();
    var cx = g.w / 2, cy = g.oy + g.jarH + 5 * g.base;
    ctx.translate(cx, cy);
    ctx.scale(1, 0.24);
    var gr = ctx.createRadialGradient(0, 0, g.jarW * 0.1, 0, 0, g.jarW * 0.62);
    gr.addColorStop(0, 'rgba(58, 28, 8, 0.42)');
    gr.addColorStop(0.6, 'rgba(58, 28, 8, 0.18)');
    gr.addColorStop(1, 'rgba(58, 28, 8, 0)');
    ctx.fillStyle = gr;
    ctx.beginPath(); ctx.arc(0, 0, g.jarW * 0.62, 0, TAU); ctx.fill();
    ctx.restore();
  }

  function drawGlassBack() {
    var g = geo;
    ctx.save();
    ctx.beginPath(); rrPath(ctx, g.x0, g.y0, g.innerW, g.innerH, g.cornerInner); ctx.clip();
    // glass tint
    var gt = ctx.createLinearGradient(0, g.y0, 0, g.y1);
    gt.addColorStop(0, 'rgba(255, 252, 244, 0.22)');
    gt.addColorStop(0.45, 'rgba(255, 240, 218, 0.09)');
    gt.addColorStop(1, 'rgba(255, 246, 232, 0.05)');
    ctx.fillStyle = gt; ctx.fillRect(g.x0, g.y0, g.innerW, g.innerH);
    // warm light pool
    var lx = g.x0 + g.innerW / 2, ly = g.y0 + g.innerH * 0.04;
    var lp = ctx.createRadialGradient(lx, ly, 10, lx, ly, g.innerH * 0.56);
    lp.addColorStop(0, 'rgba(255, 238, 196, 0.22)');
    lp.addColorStop(1, 'rgba(255, 238, 196, 0)');
    ctx.fillStyle = lp; ctx.fillRect(g.x0, g.y0, g.innerW, g.innerH);
    // inner shadows for glass depth
    var e = 26 * g.scale;
    var gl = ctx.createLinearGradient(g.x0, 0, g.x0 + e, 0);
    gl.addColorStop(0, 'rgba(84, 44, 16, 0.24)'); gl.addColorStop(1, 'rgba(84, 44, 16, 0)');
    ctx.fillStyle = gl; ctx.fillRect(g.x0, g.y0, e, g.innerH);
    var gr = ctx.createLinearGradient(g.x1, 0, g.x1 - e, 0);
    gr.addColorStop(0, 'rgba(84, 44, 16, 0.20)'); gr.addColorStop(1, 'rgba(84, 44, 16, 0)');
    ctx.fillStyle = gr; ctx.fillRect(g.x1 - e, g.y0, e, g.innerH);
    var gt2 = ctx.createLinearGradient(0, g.y0, 0, g.y0 + e * 0.9);
    gt2.addColorStop(0, 'rgba(70, 35, 10, 0.26)'); gt2.addColorStop(1, 'rgba(70, 35, 10, 0)');
    ctx.fillStyle = gt2; ctx.fillRect(g.x0, g.y0, g.innerW, e * 0.9);
    var gb = ctx.createLinearGradient(0, g.y1, 0, g.y1 - e * 0.8);
    gb.addColorStop(0, 'rgba(70, 35, 10, 0.18)'); gb.addColorStop(1, 'rgba(70, 35, 10, 0)');
    ctx.fillStyle = gb; ctx.fillRect(g.x0, g.y1 - e * 0.8, g.innerW, e * 0.8);
    ctx.restore();
  }

  function drawWoodGrain() {
    var g = geo, rnd = seeded(20261221);
    var ox = g.ox, oy = g.oy, R = ox + g.jarW, B = oy + g.jarH, f = g.frame;
    var i, x, y;
    // horizontal grain
    for (i = 0; i < 30; i++) {
      y = oy + rnd() * g.jarH;
      var amp = (0.6 + rnd() * 1.8) * g.base, freq = 0.012 + rnd() * 0.02, ph = rnd() * TAU;
      ctx.beginPath();
      for (x = ox - 2; x <= R + 2; x += 7) {
        var yy = y + Math.sin(x * freq + ph) * amp;
        if (x === ox - 2) ctx.moveTo(x, yy); else ctx.lineTo(x, yy);
      }
      ctx.strokeStyle = rnd() < 0.35 ? 'rgba(255, 226, 180, ' + (0.12 + rnd() * 0.12).toFixed(3) + ')' : 'rgba(74, 40, 14, ' + (0.10 + rnd() * 0.12).toFixed(3) + ')';
      ctx.lineWidth = (0.7 + rnd() * 1.6) * g.base;
      ctx.stroke();
    }
    // vertical grain
    for (i = 0; i < 26; i++) {
      x = ox + rnd() * g.jarW;
      var amp2 = (0.6 + rnd() * 1.6) * g.base, freq2 = 0.012 + rnd() * 0.02, ph2 = rnd() * TAU;
      ctx.beginPath();
      for (y = oy - 2; y <= B + 2; y += 7) {
        var xx = x + Math.sin(y * freq2 + ph2) * amp2;
        if (y === oy - 2) ctx.moveTo(xx, y); else ctx.lineTo(xx, y);
      }
      ctx.strokeStyle = rnd() < 0.35 ? 'rgba(255, 226, 180, ' + (0.12 + rnd() * 0.12).toFixed(3) + ')' : 'rgba(74, 40, 14, ' + (0.10 + rnd() * 0.12).toFixed(3) + ')';
      ctx.lineWidth = (0.7 + rnd() * 1.5) * g.base;
      ctx.stroke();
    }
    // band lighting
    var sh = ctx.createLinearGradient(0, oy, 0, oy + f + 6);
    sh.addColorStop(0, 'rgba(255, 240, 210, 0.42)');
    sh.addColorStop(0.5, 'rgba(255, 240, 210, 0.06)');
    sh.addColorStop(1, 'rgba(60, 30, 8, 0.10)');
    ctx.fillStyle = sh; ctx.fillRect(ox, oy, g.jarW, f + 6);
    var sb = ctx.createLinearGradient(0, B - f - 4, 0, B);
    sb.addColorStop(0, 'rgba(60, 30, 8, 0.14)');
    sb.addColorStop(0.5, 'rgba(255, 235, 200, 0.04)');
    sb.addColorStop(1, 'rgba(40, 20, 5, 0.18)');
    ctx.fillStyle = sb; ctx.fillRect(ox, B - f - 4, g.jarW, f + 4);
    var sl = ctx.createLinearGradient(ox, 0, ox + f + 4, 0);
    sl.addColorStop(0, 'rgba(255, 240, 210, 0.22)'); sl.addColorStop(1, 'rgba(60, 30, 8, 0.10)');
    ctx.fillStyle = sl; ctx.fillRect(ox, oy, f + 4, g.jarH);
    var sr = ctx.createLinearGradient(R - f - 4, 0, R, 0);
    sr.addColorStop(0, 'rgba(60, 30, 8, 0.12)'); sr.addColorStop(0.6, 'rgba(255, 235, 200, 0.05)'); sr.addColorStop(1, 'rgba(255, 240, 210, 0.18)');
    ctx.fillStyle = sr; ctx.fillRect(R - f - 4, oy, f + 4, g.jarH);
  }

  function drawFrame() {
    var g = geo;
    var ox = g.ox, oy = g.oy, W = g.jarW, H = g.jarH, f = g.frame;
    var rOut = Math.min(28 * g.base, f * 2.0);
    ctx.save();
    // ambient shadow silhouette
    ctx.save();
    ctx.shadowColor = 'rgba(70, 36, 10, 0.42)';
    ctx.shadowBlur = 22 * g.base; ctx.shadowOffsetY = 9 * g.base;
    ctx.fillStyle = '#7a4c26';
    ctx.beginPath();
    rrPath(ctx, ox, oy, W, H, rOut);
    rrPath(ctx, g.x0, g.y0, g.innerW, g.innerH, g.cornerInner);
    ctx.fill('evenodd');
    ctx.restore();
    // wooden ring (even-odd)
    ctx.beginPath();
    rrPath(ctx, ox, oy, W, H, rOut);
    rrPath(ctx, g.x0, g.y0, g.innerW, g.innerH, g.cornerInner);
    var wg = ctx.createLinearGradient(ox, oy, ox + W * 0.35, oy + H);
    wg.addColorStop(0, '#c9925a');
    wg.addColorStop(0.16, '#a36c3a');
    wg.addColorStop(0.32, '#d8a66b');
    wg.addColorStop(0.5, '#ad7745');
    wg.addColorStop(0.68, '#d1a064');
    wg.addColorStop(0.86, '#95602f');
    wg.addColorStop(1, '#bd874f');
    ctx.fillStyle = wg; ctx.fill('evenodd');
    ctx.save(); ctx.clip('evenodd'); drawWoodGrain(); ctx.restore();
    // outlines
    ctx.lineJoin = 'round';
    ctx.beginPath(); rrPath(ctx, ox, oy, W, H, rOut);
    ctx.strokeStyle = 'rgba(70, 38, 14, 0.6)'; ctx.lineWidth = 2 * g.base; ctx.stroke();
    ctx.beginPath(); rrPath(ctx, ox + 1.2 * g.base, oy + 1.2 * g.base, W - 2.4 * g.base, H - 2.4 * g.base, Math.max(4, rOut - 1.2 * g.base));
    ctx.strokeStyle = 'rgba(255, 236, 200, 0.38)'; ctx.lineWidth = 1.2 * g.base; ctx.stroke();
    ctx.beginPath(); rrPath(ctx, g.x0 - 2.6 * g.base, g.y0 - 2.6 * g.base, g.innerW + 5.2 * g.base, g.innerH + 5.2 * g.base, g.cornerInner + 2.2 * g.base);
    ctx.strokeStyle = 'rgba(255, 240, 210, 0.55)'; ctx.lineWidth = 1.5 * g.base; ctx.stroke();
    ctx.beginPath(); rrPath(ctx, g.x0 - 0.6, g.y0 - 0.6, g.innerW + 1.2, g.innerH + 1.2, g.cornerInner + 0.6);
    ctx.strokeStyle = 'rgba(52, 26, 8, 0.5)'; ctx.lineWidth = 1.8 * g.base; ctx.stroke();
    // golden brackets & clasps
    var ext = 2.2 * g.base;
    drawCornerBracket(ox - ext, oy - ext, 1, 1);
    drawCornerBracket(ox + W + ext, oy - ext, -1, 1);
    drawCornerBracket(ox - ext, oy + H + ext, 1, -1);
    drawCornerBracket(ox + W + ext, oy + H + ext, -1, -1);
    drawMidClasp(ox + W / 2, oy + f / 2, true);
    drawMidClasp(ox + W / 2, oy + H - f / 2, true);
    drawMidClasp(ox + f / 2, oy + H / 2, false);
    drawMidClasp(ox + W - f / 2, oy + H / 2, false);
    ctx.restore();
  }

  function drawGlassFront() {
    var g = geo, s = g.scale;
    ctx.save();
    ctx.beginPath(); rrPath(ctx, g.x0, g.y0, g.innerW, g.innerH, g.cornerInner); ctx.clip();
    // diagonal sheen
    var dg = ctx.createLinearGradient(g.x0, g.y0, g.x1, g.y1);
    dg.addColorStop(0, 'rgba(255,255,255,0.28)');
    dg.addColorStop(0.18, 'rgba(255,255,255,0.07)');
    dg.addColorStop(0.42, 'rgba(255,255,255,0)');
    dg.addColorStop(0.8, 'rgba(255,255,255,0.02)');
    dg.addColorStop(1, 'rgba(255,250,236,0.14)');
    ctx.fillStyle = dg; ctx.fillRect(g.x0, g.y0, g.innerW, g.innerH);
    // left highlight bar
    var bx = g.x0 + 15 * s, bw = 12 * s, by = g.y0 + 18 * s, bh = g.innerH * 0.52;
    var bg = ctx.createLinearGradient(0, by, 0, by + bh);
    bg.addColorStop(0, 'rgba(255,255,255,0)');
    bg.addColorStop(0.12, 'rgba(255,255,255,0.30)');
    bg.addColorStop(0.7, 'rgba(255,255,255,0.10)');
    bg.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = bg; ctx.beginPath(); rrPath(ctx, bx, by, bw, bh, bw / 2); ctx.fill();
    // second thin highlight
    var bg2 = ctx.createLinearGradient(0, by + bh * 0.12, 0, by + bh * 0.62);
    bg2.addColorStop(0, 'rgba(255,255,255,0)');
    bg2.addColorStop(0.15, 'rgba(255,255,255,0.16)');
    bg2.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = bg2; ctx.beginPath(); rrPath(ctx, g.x0 + 32 * s, by + bh * 0.12, 4 * s, bh * 0.5, 2 * s); ctx.fill();
    // top inner highlight
    ctx.strokeStyle = 'rgba(255,255,255,0.6)'; ctx.lineWidth = 2.2 * s; ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(g.x0 + g.cornerInner, g.y0 + 2.6 * s);
    ctx.lineTo(g.x0 + g.innerW * 0.46, g.y0 + 2.6 * s);
    ctx.stroke();
    // right soft glint
    var rg = ctx.createLinearGradient(0, g.y0 + g.innerH * 0.2, 0, g.y0 + g.innerH * 0.62);
    rg.addColorStop(0, 'rgba(255,255,255,0)');
    rg.addColorStop(0.5, 'rgba(255,255,255,0.10)');
    rg.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = rg; ctx.beginPath(); rrPath(ctx, g.x1 - 20 * s, g.y0 + g.innerH * 0.2, 5 * s, g.innerH * 0.42, 2.5 * s); ctx.fill();
    // glass inner border
    ctx.strokeStyle = 'rgba(255,255,255,0.45)'; ctx.lineWidth = 1.8 * s; ctx.lineCap = 'butt';
    ctx.beginPath(); rrPath(ctx, g.x0 + 0.9 * s, g.y0 + 0.9 * s, g.innerW - 1.8 * s, g.innerH - 1.8 * s, g.cornerInner); ctx.stroke();
    ctx.restore();
  }

  /* ---------------- cats ---------------- */
  function drawCat(c, held) {
    var img = c.img;
    if (!img || !img.naturalWidth) return;
    var vr = c.vr;
    var px = held ? c.hx : c.body.position.x;
    var py = held ? c.hy : c.body.position.y;

    var sc = 1;
    if (held) {
      var ht = clamp((time - heldAppearT) / 0.22, 0, 1);
      sc *= 0.55 + 0.45 * easeOutBack(ht);
    } else {
      var popT = (time - c.popStart) / 0.45;
      if (popT >= 0 && popT < 1) sc *= 0.35 + 0.65 * easeOutBack(popT);
    }

    var isTitle = state === 'title';
    var breathe = Math.sin(time * (isTitle ? 1.7 : 2.3) + c.phase);
    var breatheAmp = isTitle ? 0.024 : 0.011;
    var sq = held ? Math.sin(time * 3 + c.phase) * 0.025 : c.sq.s;
    var sx = sc * (1 + sq * 0.75 + breathe * breatheAmp);
    var sy = sc * (1 - sq * 0.85 - breathe * breatheAmp * 0.7);

    var rot;
    if (held) {
      rot = Math.sin(time * 2.6 + c.phase) * 0.055;
    } else if (c.level >= 10) {
      rot = clamp(c.body.angularVelocity * 0.008, -0.08, 0.08) + breathe * 0.01;
    } else {
      rot = clamp(c.body.angularVelocity * 0.016, -0.22, 0.22) + breathe * 0.012;
    }

    // soft contact shadow
    if (!held) {
      var shR = vr * 0.92, shy = py + vr * 0.78;
      ctx.save();
      ctx.translate(px, shy); ctx.scale(1, 0.36); ctx.translate(-px, -shy);
      var sg = ctx.createRadialGradient(px, shy, vr * 0.08, px, shy, shR);
      sg.addColorStop(0, 'rgba(66, 32, 8, 0.20)');
      sg.addColorStop(0.65, 'rgba(66, 32, 8, 0.08)');
      sg.addColorStop(1, 'rgba(66, 32, 8, 0)');
      ctx.fillStyle = sg;
      ctx.beginPath(); ctx.arc(px, shy, shR, 0, TAU); ctx.fill();
      ctx.restore();
    }

    // grand king aura
    if (c.level === 11) {
      var ag = ctx.createRadialGradient(px, py, vr * 0.2, px, py, vr * 1.5);
      ag.addColorStop(0, 'rgba(255, 220, 120, ' + (0.30 + 0.10 * Math.sin(time * 2.4)).toFixed(3) + ')');
      ag.addColorStop(1, 'rgba(255, 220, 120, 0)');
      ctx.fillStyle = ag;
      ctx.beginPath(); ctx.arc(px, py, vr * 1.5, 0, TAU); ctx.fill();
    }

    ctx.save();
    ctx.translate(px, py);
    ctx.rotate(rot);
    ctx.scale(sx, sy);
    var size = vr * 2 * 1.06;
    var dw = size * (img.aw || 1), dh = size * (img.ah || 1);
    if (held && cooldown > 0) ctx.globalAlpha = 0.86;
    ctx.drawImage(img, -dw / 2, -dh / 2 + vr * 0.015, dw, dh);
    ctx.restore();

    // pop ring & glow for freshly merged cats
    if (!held) {
      var pt = (time - c.popStart) / 0.55;
      if (pt >= 0 && pt < 1) {
        ctx.save();
        ctx.globalAlpha = (1 - pt) * 0.8;
        ctx.strokeStyle = c.level >= 9 ? '#ffe27a' : '#fff4c4';
        ctx.lineWidth = 3.6 * (1 - pt * 0.5);
        ctx.beginPath(); ctx.arc(px, py, vr * (1.08 + 0.95 * easeOutCubic(pt)), 0, TAU); ctx.stroke();
        ctx.restore();
      }
    }
  }

  function drawCats() {
    var g = geo;
    ctx.save();
    // clip to the jar sides & bottom only, so a falling cat stays visible
    // while it drops through the open mouth above the glass
    ctx.beginPath();
    ctx.moveTo(g.x0, -60);
    ctx.lineTo(g.x1, -60);
    ctx.lineTo(g.x1, g.y1 - g.cornerInner);
    ctx.arcTo(g.x1, g.y1, g.x0, g.y1, g.cornerInner);
    ctx.arcTo(g.x0, g.y1, g.x0, g.y0, g.cornerInner);
    ctx.lineTo(g.x0, -60);
    ctx.closePath();
    ctx.clip();
    for (var i = 0; i < cats.length; i++) {
      var c = cats[i];
      if (!c.consumed) drawCat(c, false);
    }
    ctx.restore();
  }

  function drawDangerZone() {
    if (state !== 'playing') return;
    var g = geo, s = g.scale, dy = g.dangerY;
    var active = dangerActive;
    var warn = dangerTimer > 0.22;
    ctx.save();
    ctx.beginPath(); rrPath(ctx, g.x0, g.y0, g.innerW, g.innerH, g.cornerInner); ctx.clip();
    if (warn) {
      var pulse = 0.5 + 0.5 * Math.sin(time * (active ? 16 : 9));
      var rg = ctx.createLinearGradient(0, g.y0, 0, dy);
      rg.addColorStop(0, 'rgba(255, 60, 60, ' + (0.10 + 0.17 * pulse).toFixed(3) + ')');
      rg.addColorStop(1, 'rgba(255, 70, 70, 0.02)');
      ctx.fillStyle = rg; ctx.fillRect(g.x0, g.y0, g.innerW, dy - g.y0);
    }
    var lx0 = g.x0 + 12 * s, lx1 = g.x1 - 12 * s;
    ctx.setLineDash([9 * s, 8 * s]);
    ctx.lineWidth = active ? 3.4 : 2;
    if (active) {
      ctx.strokeStyle = 'rgba(255, 66, 66, ' + (0.65 + 0.35 * Math.sin(time * 16)).toFixed(3) + ')';
      ctx.shadowColor = 'rgba(255, 50, 50, 0.9)'; ctx.shadowBlur = 12;
    } else {
      ctx.strokeStyle = warn ? 'rgba(255, 190, 120, 0.85)' : 'rgba(255, 255, 255, 0.5)';
    }
    ctx.beginPath(); ctx.moveTo(lx0, dy); ctx.lineTo(lx1, dy); ctx.stroke();
    ctx.setLineDash([]); ctx.shadowBlur = 0;
    ctx.fillStyle = active ? 'rgba(255, 90, 90, 0.95)' : 'rgba(255, 255, 255, 0.68)';
    ctx.beginPath(); ctx.arc(lx0, dy, 3.2 * s, 0, TAU); ctx.fill();
    ctx.beginPath(); ctx.arc(lx1, dy, 3.2 * s, 0, TAU); ctx.fill();

    if (warn) {
      var remain = Math.max(0, DANGER_LIMIT - dangerTimer);
      var txt = tr('danger') + ' ' + remain.toFixed(1) + 's';
      ctx.font = (15 * clamp(g.base, 0.9, 1.2)) + 'px ' + FONT;
      ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      var tw = ctx.measureText(txt).width + 28;
      var ph = 25, px = (g.x0 + g.x1) / 2 - tw / 2, py = Math.max(g.y0 + 4, dy - ph - 8 * s);
      ctx.fillStyle = active ? 'rgba(224, 44, 44, 0.95)' : 'rgba(226, 104, 38, 0.92)';
      ctx.beginPath(); rrPath(ctx, px, py, tw, ph, 12.5); ctx.fill();
      ctx.fillStyle = '#ffffff';
      ctx.fillText(txt, px + tw / 2, py + ph / 2 + 1);
    }
    ctx.restore();
  }

  function drawHeldAndGuide() {
    if (state !== 'playing') return;
    var lvl = currentLevel;
    var vr = visualRadius(lvl);
    var img = SPRITES[lvl - 1];
    var x = clampAim(aimX, lvl);
    var hy = heldY(lvl) + Math.sin(time * 3) * 2.0;
    var topY = hy + vr * 0.88, botY = geo.y1 - 3;

    // guide rays
    ctx.save();
    var scale = geo.scale;
    ctx.setLineDash([8 * scale, 9 * scale]);
    ctx.lineDashOffset = -time * 52;
    ctx.lineWidth = 2.6;
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.92)';
    ctx.shadowColor = 'rgba(255, 200, 110, 0.95)';
    ctx.shadowBlur = 7;
    ctx.beginPath(); ctx.moveTo(x, topY); ctx.lineTo(x, botY); ctx.stroke();
    ctx.setLineDash([]); ctx.shadowBlur = 0;
    // landing marker
    var mk = 0.85 + 0.15 * Math.sin(time * 5);
    ctx.fillStyle = 'rgba(255, 240, 205, 0.36)';
    ctx.beginPath(); ctx.ellipse(x, geo.y1 - 4.5 * scale, vr * 0.88 * mk, 4.6 * scale, 0, 0, TAU); ctx.fill();
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.6)'; ctx.lineWidth = 1.3; ctx.stroke();
    ctx.restore();

    if (!img) return;
    drawCat({ level: lvl, vr: vr, img: img, phase: 1.3, hx: x, hy: hy }, true);
  }

  /* ---------------- particles & floaters ---------------- */
  function drawParticles() {
    for (var i = 0; i < particles.length; i++) {
      var p = particles[i];
      if (p.life < 0) continue;
      var t = clamp(p.life / p.max, 0, 1);
      var e = easeOutCubic(t);
      switch (p.type) {
        case 'ring': {
          var rad = lerp(p.r0, p.r1, e);
          ctx.save();
          ctx.globalAlpha = (1 - t) * 0.9;
          ctx.strokeStyle = 'rgba(' + p.color + ',1)';
          ctx.lineWidth = Math.max(0.5, p.width * (1 - t * 0.65));
          ctx.beginPath(); ctx.arc(p.x, p.y, rad, 0, TAU); ctx.stroke();
          ctx.restore();
          break;
        }
        case 'flash': {
          var fr = p.size * (0.55 + 0.55 * e);
          var fg = ctx.createRadialGradient(p.x, p.y, 0, p.x, p.y, fr);
          fg.addColorStop(0, 'rgba(' + p.color + ',' + (0.82 * (1 - t)).toFixed(3) + ')');
          fg.addColorStop(1, 'rgba(' + p.color + ',0)');
          ctx.fillStyle = fg;
          ctx.beginPath(); ctx.arc(p.x, p.y, fr, 0, TAU); ctx.fill();
          break;
        }
        case 'star': {
          ctx.save();
          ctx.globalAlpha = Math.max(0, 1 - t * t);
          ctx.translate(p.x, p.y); ctx.rotate(p.rot);
          ctx.fillStyle = p.color;
          starPath(ctx, p.size * (1 - t * 0.4) * (0.6 + 0.4 * e));
          ctx.fill();
          ctx.restore();
          break;
        }
        case 'spark': {
          ctx.save();
          ctx.globalAlpha = Math.max(0, 1 - t);
          ctx.translate(p.x, p.y); ctx.rotate(p.rot);
          ctx.fillStyle = p.color;
          ctx.beginPath();
          ctx.ellipse(0, 0, p.size * (1 - t * 0.45), p.size * 0.42 * (1 - t * 0.45), 0, 0, TAU);
          ctx.fill();
          ctx.restore();
          break;
        }
        case 'heart': {
          ctx.save();
          ctx.globalAlpha = Math.min(1, (1 - t) * 1.7);
          ctx.translate(p.x, p.y); ctx.rotate(p.rot);
          ctx.fillStyle = p.color;
          heartPath(ctx, p.size * (0.55 + 0.45 * easeOutBack(Math.min(1, t * 4))));
          ctx.fill();
          ctx.restore();
          break;
        }
        case 'confetti': {
          ctx.save();
          ctx.globalAlpha = Math.min(1, (1 - t) * 2.2);
          ctx.translate(p.x, p.y); ctx.rotate(p.rot);
          ctx.fillStyle = p.color;
          ctx.fillRect(-p.w / 2, -p.h / 2, p.w, p.h * (0.45 + 0.55 * Math.abs(Math.sin(p.rot * 1.7 + p.seed))));
          ctx.restore();
          break;
        }
        case 'puff': {
          ctx.save();
          ctx.globalAlpha = (1 - t) * 0.55;
          ctx.fillStyle = p.color;
          ctx.beginPath(); ctx.arc(p.x, p.y, p.size * (0.6 + 0.8 * e), 0, TAU); ctx.fill();
          ctx.restore();
          break;
        }
      }
    }
  }

  function drawFloater(f) {
    var p = f.life / f.max;
    var alpha = p < 0.1 ? p / 0.1 : (p > 0.68 ? Math.max(0, 1 - (p - 0.68) / 0.32) : 1);
    var sc = 0.4 + 0.6 * easeOutBack(Math.min(1, f.pop));
    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.translate(f.x, f.y);
    ctx.scale(sc, sc);
    ctx.font = f.size + 'px ' + FONT;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.lineJoin = 'round';
    ctx.shadowColor = 'rgba(60, 30, 8, 0.35)';
    ctx.shadowBlur = 4;
    ctx.shadowOffsetY = 2;
    ctx.lineWidth = Math.max(4.5, f.size * (f.stroke === '#ffffff' ? 0.36 : 0.27));
    ctx.strokeStyle = f.stroke;
    ctx.strokeText(f.text, 0, 0);
    ctx.shadowColor = 'transparent'; ctx.shadowBlur = 0; ctx.shadowOffsetY = 0;
    ctx.fillStyle = f.fill;
    ctx.fillText(f.text, 0, 0);
    ctx.restore();
  }

  /* ---------------- main render ---------------- */
  function render() {
    if (!ctx || !geo) return;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, cw, ch);
    if (!spritesReady && state === 'title') {
      // still draw the empty jar while sprites load
    }
    ctx.save();
    if (shakeTime > 0 && shakeDur > 0) {
      var a = shakeAmp * (shakeTime / shakeDur);
      ctx.translate(rand(-1, 1) * a, rand(-1, 1) * a);
    }
    drawGroundShadow();
    drawGlassBack();
    drawCats();
    drawDangerZone();
    drawFrame();
    drawGlassFront();
    drawHeldAndGuide();
    drawParticles();
    for (var i = 0; i < floaters.length; i++) drawFloater(floaters[i]);
    ctx.restore();
  }

  /* ============================================================
     LOOP
     ============================================================ */
  function frame(now) {
    requestAnimationFrame(frame);
    if (!last) last = now;
    var dt = (now - last) / 1000;
    last = now;
    if (dt > 0.05) dt = 0.05;
    if (dt < 0) dt = 0;
    update(dt);
    render();
  }

  /* ============================================================
     RESIZE
     ============================================================ */
  function resize() {
    if (!els.stage) return;
    // title cover: on frames wider than the 9:16 artwork, show it whole over a soft blurred fill
    if (els.titleOverlay && els.app) {
      var fr = els.app.getBoundingClientRect();
      els.titleOverlay.classList.toggle('wide', fr.height > 0 && (fr.width / fr.height) > 0.575);
    }
    var rect = els.stage.getBoundingClientRect();
    var w = Math.max(200, Math.round(rect.width));
    var h = Math.max(200, Math.round(rect.height));
    if (w === cw && h === ch && geo) return;
    var old = engine ? geo : null;
    dpr = Math.min(window.devicePixelRatio || 1, 2);
    cw = w; ch = h;
    canvas.width = Math.round(w * dpr);
    canvas.height = Math.round(h * dpr);
    computeGeo();
    if (old && old.scale > 0 && cats.length) {
      var f = geo.scale / old.scale;
      for (var i = 0; i < cats.length; i++) {
        var c = cats[i];
        c.pr *= f; c.vr *= f;
        M.Body.scale(c.body, f, f);
        var px = geo.x0 + (c.body.position.x - old.x0) / old.innerW * geo.innerW;
        var py = geo.y0 + (c.body.position.y - old.y0) / old.innerH * geo.innerH;
        M.Body.setPosition(c.body, {
          x: clamp(px, geo.x0 + c.pr, geo.x1 - c.pr),
          y: clamp(py, geo.y0 + c.pr, geo.y1 - c.pr)
        });
      }
    }
    if (engine) rebuildWalls();
    if (state === 'playing') aimX = clampAim(aimX, currentLevel);
  }

  /* ============================================================
     ATTRACT (title scene)
     ============================================================ */
  function buildAttract() {
    pendingDrops = [];
    var seq = [
      [11, 0.55], [9, 0.23], [8, 0.81], [7, 0.33], [6, 0.71],
      [5, 0.50], [4, 0.17], [3, 0.85], [2, 0.43], [1, 0.64],
      [4, 0.60], [3, 0.52], [2, 0.27], [1, 0.77], [5, 0.39], [2, 0.62]
    ];
    for (var i = 0; i < seq.length; i++) {
      pendingDrops.push({ at: time + 0.12 + i * 0.1, level: seq[i][0], fx: seq[i][1] });
    }
  }

  /* ============================================================
     INPUT
     ============================================================ */
  function pointerX(e) {
    var r = canvas.getBoundingClientRect();
    return e.clientX - r.left;
  }

  function onPointerDown(e) {
    if (state !== 'playing') return;
    if (e.button != null && e.button !== 0 && e.pointerType === 'mouse') return;
    dragging = true;
    pointerId = e.pointerId;
    aimX = clampAim(pointerX(e), currentLevel);
    try { canvas.setPointerCapture(e.pointerId); } catch (err) {}
    if (Snd) Snd.unlock();
    e.preventDefault();
  }

  function onPointerMove(e) {
    if (state !== 'playing') return;
    if (dragging) {
      if (pointerId != null && e.pointerId !== pointerId) return;
      aimX = clampAim(pointerX(e), currentLevel);
      e.preventDefault();
    } else if (e.pointerType === 'mouse') {
      aimX = clampAim(pointerX(e), currentLevel);
    }
  }

  function onPointerUp(e) {
    if (!dragging) return;
    if (pointerId != null && e.pointerId !== pointerId) return;
    dragging = false;
    pointerId = null;
    if (state === 'playing') {
      aimX = clampAim(pointerX(e), currentLevel);
      dropCurrent();
    }
    e.preventDefault();
  }

  function onPointerCancel() {
    dragging = false;
    pointerId = null;
  }

  function onKeyDown(e) {
    if (state !== 'playing') return;
    var step = 14 * geo.base;
    if (e.key === 'ArrowLeft' || e.key === 'a' || e.key === 'A') {
      aimX = clampAim(aimX - step, currentLevel); e.preventDefault();
    } else if (e.key === 'ArrowRight' || e.key === 'd' || e.key === 'D') {
      aimX = clampAim(aimX + step, currentLevel); e.preventDefault();
    } else if (e.key === ' ' || e.key === 'Enter' || e.key === 'ArrowDown' || e.key === 's' || e.key === 'S') {
      dropCurrent(); e.preventDefault();
    }
  }

  /* ============================================================
     INIT
     ============================================================ */
  function cacheEls() {
    els.app = document.getElementById('app');
    els.stage = document.getElementById('stage');
    els.canvas = document.getElementById('game');
    els.score = document.getElementById('score');
    els.best = document.getElementById('best');
    els.nextImg = document.getElementById('nextImg');
    els.dexStrip = document.getElementById('dexStrip');
    els.dexCount = document.getElementById('dexCount');
    els.hint = document.getElementById('hint');
    els.grandBanner = document.getElementById('grandBanner');
    els.titleOverlay = document.getElementById('titleOverlay');
    els.startBtn = document.getElementById('startBtn');
    els.coverBest = document.getElementById('coverBest');
    els.overModal = document.getElementById('overModal');
    els.goScore = document.getElementById('goScore');
    els.goBest = document.getElementById('goBest');
    els.goMaxImg = document.getElementById('goMaxImg');
    els.goMaxName = document.getElementById('goMaxName');
    els.newRecord = document.getElementById('newRecord');
    els.againBtn = document.getElementById('againBtn');
    els.muteBtn = document.getElementById('muteBtn');
    els.muteIcon = document.getElementById('muteIcon');
    els.bgmBtn = document.getElementById('bgmBtn');
    els.bgmIcon = document.getElementById('bgmIcon');
  }

  function buildDex() {
    var html = '';
    for (var i = 1; i <= LEVELS; i++) {
      html += '<button type="button" class="dex-chip" data-level="' + i + '" tabindex="-1">' +
        '<img src="' + spriteSrc(i) + '" alt="" draggable="false"><span>' + (i === 11 ? '★' : i) + '</span></button>';
    }
    els.dexStrip.innerHTML = html;
  }

  function loadSprites() {
    var left = LEVELS;
    function done() {
      if (--left === 0) {
        spritesReady = true;
        els.startBtn.disabled = false;
        els.startBtn.textContent = tr('start');
        els.startBtn.classList.add('ready');
        updateHud();
        if (state === 'title' && pendingDrops.length === 0 && cats.length === 0) setTimeout(buildAttract, 260);
      }
    }
    for (var i = 0; i < LEVELS; i++) {
      (function (idx) {
        var im = new Image();
        im.onload = function () {
          var mx = Math.max(im.naturalWidth, im.naturalHeight) || 1;
          im.aw = im.naturalWidth / mx;
          im.ah = im.naturalHeight / mx;
          SPRITES[idx] = im;
          // update dex chip & next orb if already pointing there
          if ((idx + 1) === nextLevel) els.nextImg.src = im.src;
          done();
        };
        im.onerror = function () { SPRITES[idx] = im; done(); };
        im.src = spriteSrc(idx + 1);
      })(i);
    }
    // warm the background image cache
    var bg = new Image(); bg.src = 'assets/bg-bakery.jpg';
  }

  function bindEvents() {
    canvas.addEventListener('pointerdown', onPointerDown, { passive: false });
    canvas.addEventListener('pointermove', onPointerMove, { passive: false });
    canvas.addEventListener('pointerup', onPointerUp, { passive: false });
    canvas.addEventListener('pointercancel', onPointerCancel);
    canvas.addEventListener('contextmenu', function (e) { e.preventDefault(); });
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('blur', onPointerCancel);

    els.startBtn.addEventListener('click', function () { startGame(); });
    els.againBtn.addEventListener('click', function () { startGame(); });

    els.muteBtn.addEventListener('click', function () {
      muted = !muted;
      lsSet(LS_MUTED, muted ? '1' : '0');
      if (Snd) { Snd.unlock(); Snd.setMuted(muted); }
      refreshMuteBtn();
    });

    if (els.bgmBtn) {
      els.bgmBtn.addEventListener('click', function () {
        bgmOn = !bgmOn;
        lsSet(LS_BGM, bgmOn ? '1' : '0');
        if (Snd) { Snd.unlock(); Snd.setBgmOn(bgmOn); }
        refreshBgmBtn();
      });
    }

    // pause the BGM while the tab is hidden, resume when we come back
    document.addEventListener('visibilitychange', function () {
      if (!Snd) return;
      if (document.hidden) { if (Snd.bgmPause) Snd.bgmPause(); }
      else { if (Snd.bgmResume) Snd.bgmResume(); }
    });

    var lbs = document.querySelectorAll('.lang-btn');
    for (var i = 0; i < lbs.length; i++) {
      lbs[i].addEventListener('click', function () {
        applyLang(this.getAttribute('data-lang'));
      });
    }

    if (window.ResizeObserver) {
      var ro = new ResizeObserver(function () { resize(); });
      ro.observe(els.stage);
    }
    window.addEventListener('resize', resize);
    window.addEventListener('orientationchange', function () { setTimeout(resize, 120); });
  }

  function init() {
    cacheEls();
    canvas = els.canvas;
    ctx = canvas.getContext('2d');

    // restore stored prefs
    lang = lsGet(LS_LANG, 'ko');
    if (!I18N[lang]) lang = 'ko';
    muted = lsGet(LS_MUTED, '0') === '1';
    var b = parseInt(lsGet(LS_BEST, '0'), 10);
    best = isFinite(b) && b > 0 ? b : 0;
    bgmOn = lsGet(LS_BGM, '1') !== '0';
    if (Snd) Snd.setMuted(muted);
    if (Snd && Snd.initBgm) Snd.initBgm(document.getElementById('bgm'), bgmOn);

    buildDex();
    resize();

    if (!M) {
      els.startBtn.textContent = 'Engine load error';
      return;
    }
    initPhysics();
    rebuildWalls();

    if (document.fonts && document.fonts.load) {
      try { document.fonts.load('20px "Jua"').catch(function () {}); } catch (e) {}
    }

    bindEvents();
    applyLang(lang);
    updateHud();

    loadSprites();

    // test / debug hook
    window.__mochi = {
      snapshot: function () {
        var g = geo || {};
        return {
          state: state, score: score, best: best, combo: combo, maxLevel: maxLevel,
          merges: mergesCount, drops: dropsCount,
          dangerTimer: +dangerTimer.toFixed(2), dangerActive: dangerActive,
          currentLevel: currentLevel, nextLevel: nextLevel,
          discovered: Array.from(discovered),
          spritesReady: spritesReady, lang: lang, muted: muted, bgmOn: bgmOn,
          bgm: (Snd && Snd.bgmState) ? Snd.bgmState() : null,
          cats: cats.filter(function (c) { return !c.consumed; }).map(function (c) {
            return { level: c.level, x: Math.round(c.body.position.x), y: Math.round(c.body.position.y), r: Math.round(c.pr) };
          }),
          geo: {
            x0: Math.round(g.x0 || 0), x1: Math.round(g.x1 || 0), y0: Math.round(g.y0 || 0), y1: Math.round(g.y1 || 0),
            dangerY: Math.round(g.dangerY || 0), spawnY: Math.round(heldY(currentLevel)), scale: +(g.scale || 0).toFixed(3)
          },
          floaters: floaters.length, particles: particles.length
        };
      },
      start: function () { startGame(); },
      dropAt: function (x) {
        if (state !== 'playing') return false;
        aimX = clampAim(x, currentLevel);
        cooldown = 0;
        return dropCurrent();
      },
      dropLevel: function (level, x) {
        if (state !== 'playing') return false;
        currentLevel = clamp(level | 0, 1, LEVELS);
        aimX = clampAim(x == null ? (geo.x0 + geo.x1) / 2 : x, currentLevel);
        cooldown = 0;
        return dropCurrent();
      },
      setCurrent: function (level) {
        currentLevel = clamp(level | 0, 1, LEVELS);
        heldAppearT = time;
        updateHud();
      },
      setNext: function (level) {
        nextLevel = clamp(level | 0, 1, LEVELS);
        updateHud();
      },
      spawn: function (level, x, y) {
        var c = addCat(clamp(level | 0, 1, LEVELS), x, y == null ? geo.y0 + 60 : y, { drop: true });
        if (state === 'playing') discover(c.level);
        return c.level;
      },
      pin: function (level, x, y) {
        var c = addCat(clamp(level | 0, 1, LEVELS), x, y == null ? geo.dangerY - 18 : y, { drop: true });
        M.Body.setStatic(c.body, true);
        c.born = time - 10;
        if (state === 'playing') discover(c.level);
        return true;
      },
      forceGameOver: function () { triggerGameOver(); },
      geo: function () { return geo; }
    };

    requestAnimationFrame(frame);
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})();

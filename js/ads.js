/* ============================================================
   MOCHI CAT MERGE — rewarded ad bridge © DAONSOFT
   ------------------------------------------------------------
   • 웹(GitHub Pages)에서는 자체 안내 프리뷰 모달(3초, 스킵 불가)로
     보상형 광고 흐름을 그대로 검증한다. (타사 브랜드 가짜 광고 없음)
   • Android 앱(2.2.0+, AdMob 보상형 rewarded_shake_extra):
       1) WebView 래퍼가 window.MochiNativeAd = { showRewardedShake() } 를 주입
       2) 웹은 showRewardedShake() 호출 → 네이티브가 보상형 광고 표시
       3) 광고 종료 시 네이티브가 window.__onMochiRewardedShake(true | false) 호출
          (true = 끝까지 시청해 보상 획득, false = 닫기·취소·실패·미로드)
   • (레거시) window.MochiAdMob.showRewardedAd(unitId) 경로도 유지.
   • 게임 쪽 인터페이스는 단 하나:  MochiAds.showRewardedAd(onReward, onClose)
   ============================================================ */
window.MochiAds = (function () {
  'use strict';

  var CONFIG = {
    REWARDED_AD_MODE: 'preview',   // 'preview' (웹 체험용 미리보기) | 'admob' (레거시 Google Play 래퍼)
    REWARDED_AD_UNIT_ID: '',       // 레거시 AdMob 보상형 광고 단위 ID (실제 연동은 네이티브 MochiNativeAd 가 담당)
    BANNER_AD_MODE: 'preview',     // 'preview' (다온소프트 자체 한 줄 안내 슬롯) | 'admob' (네이티브 배너) | 'off' (완전 숨김)
    BANNER_AD_UNIT_ID: '',         // AdMob 배너 광고 단위 ID (네이티브 출시 시 여기만 교체)
    PREVIEW_SECONDS: 3,            // 웹 미리보기 재생 시간 (스킵 불가)
    NATIVE_TIMEOUT_MS: 120000      // 네이티브 AdMob 보상형 응답 안전 타임아웃 (광고 시청 + 로드 지연 여유)
  };

  var busy = false;
  var nativeMode = '';             // '' | 'shake' (MochiNativeAd) | 'legacy' (MochiAdMob)
  var els = {};
  var rafId = 0;
  var startedAt = 0;
  var previewMs = CONFIG.PREVIEW_SECONDS * 1000;
  var rewardCb = null;
  var closeCb = null;
  var nativeTimer = 0;
  var pendingReason = 'closed';   // 네이티브 false 콜백의 이유 — 'closed'(닫기·중단) | 'not_ready'(광고 미로드)

  /* ---- 전면 영상광고 (interstitial_game_over · 2.3.0) 상태 ----
     • 게임 오버 결과 화면에서 [다시 하기] / [홈으로] 를 누를 때 1회 노출
     • 연속 과다 노출 방지를 위해 최소 60초 쿨타임을 둔다 (AdMob 정책 준수) */
  var INTERSTITIAL_COOLDOWN_MS = 60000;
  var INTERSTITIAL_TIMEOUT_MS = 120000;
  var lastInterstitialAt = 0;
  var interstitialBusy = false;
  var interstitialDone = null;
  var interstitialTimer = 0;

  function dict() {
    var all = (window.MOCHI_I18N && window.MOCHI_I18N.dict) || {};
    var lang = document.documentElement.lang || 'ko';
    return all[lang] || all.ko || {};
  }
  function t(key, vars) {
    var d = dict();
    var s = d[key] != null ? d[key] : ((window.MOCHI_I18N && window.MOCHI_I18N.dict && window.MOCHI_I18N.dict.ko && window.MOCHI_I18N.dict.ko[key]) || key);
    if (vars) {
      for (var k in vars) if (Object.prototype.hasOwnProperty.call(vars, k)) s = s.split('{' + k + '}').join(String(vars[k]));
    }
    return s;
  }

  function cache() {
    if (els.overlay) return;
    els.overlay = document.getElementById('adOverlay');
    els.title = document.getElementById('adTitle');
    els.bar = document.getElementById('adBar');
    els.count = document.getElementById('adCount');
    els.card = document.getElementById('adCard');
  }

  /* reason: 'rewarded' | 'closed' | 'not_ready' | 'timeout' | 'error' | 'app-outdated' */
  function finish(rewarded, reason) {
    cancelAnimationFrame(rafId);
    rafId = 0;
    if (nativeTimer) { clearTimeout(nativeTimer); nativeTimer = 0; }
    nativeMode = '';
    cache();
    if (els.overlay) {
      els.overlay.classList.remove('show');
      els.overlay.setAttribute('aria-hidden', 'true');
    }
    busy = false;
    var why = reason || (rewarded ? 'rewarded' : 'closed');
    var rc = rewardCb, cc = closeCb;
    rewardCb = null; closeCb = null; pendingReason = 'closed';
    if (rewarded && rc) { try { rc(); } catch (e) {} }
    if (cc) { try { cc(!!rewarded, why); } catch (e) {} }
  }

  function paintPreview(now) {
    var left = Math.max(0, previewMs - (now - startedAt));
    var secs = Math.max(0, Math.ceil(left / 1000));
    if (els.title) els.title.textContent = t('adPlaying', { s: secs });
    if (els.bar) els.bar.style.width = ((1 - left / previewMs) * 100).toFixed(1) + '%';
    if (els.count) els.count.textContent = String(secs);
  }

  function tick() {
    var now = performance.now();
    paintPreview(now);
    if (now - startedAt >= previewMs) { finish(true, 'rewarded'); return; }
    rafId = requestAnimationFrame(tick);
  }

  function openPreview() {
    cache();
    if (!els.overlay) return false;
    busy = true;
    nativeMode = '';
    startedAt = performance.now();
    paintPreview(startedAt);
    els.overlay.classList.add('show');
    els.overlay.setAttribute('aria-hidden', 'false');
    cancelAnimationFrame(rafId);
    rafId = requestAnimationFrame(tick);
    return true;
  }

  /* ============================================================
     하단 한 줄 배너 슬롯 — #ad-banner-slot
     • preview: 다온소프트 자체 안내 플레이스홀더(타사 브랜드·가짜 광고 0, 닫기 × 없음)
     • admob  : window.MochiAdMob.showBanner(BANNER_AD_UNIT_ID) 브릿지 호출 (없으면 정직한 preview 폴백)
     • off    : 슬롯 완전 숨김
     ============================================================ */
  /* Android 앱 래퍼(WebView)인지 — UA 의 MochiAndroid/ 버전 접미사 또는 앱 플래그로 판별 */
  function isNativeApp() {
    try {
      return window.__MOCHI_APP__ === true || /MochiAndroid\//.test(navigator.userAgent || '');
    } catch (e) { return false; }
  }
  /* Android 앱(2.2.0+) 보상형 광고 브리지 — window.MochiNativeAd.showRewardedShake() */
  function nativeShakeBridge() {
    try {
      var b = window.MochiNativeAd;
      if (b && typeof b.showRewardedShake === 'function') return b;
    } catch (e) {}
    return null;
  }
  /* Android 앱(2.3.0+) 전면 광고 브리지 — window.MochiNativeAd.showInterstitialGameOver() */
  function nativeInterstitialBridge() {
    try {
      var b = window.MochiNativeAd;
      if (b && typeof b.showInterstitialGameOver === 'function') return b;
    } catch (e) {}
    return null;
  }
  /* 보상형 광고 기능 상태 —
       'native'       : Android 앱 2.2.0+ (MochiNativeAd 브리지 있음 → 실제 AdMob 보상형)
       'app-outdated' : Android 앱 2.1.0 이하 (브리지 없음 → 광고 재생 불가, 업데이트 안내 필요)
       'preview'      : 일반 웹 브라우저 (다온소프트 자체 미리보기 3초) */
  function capability() {
    if (nativeShakeBridge()) return 'native';
    if (isNativeApp()) return 'app-outdated';
    return 'preview';
  }
  /* 현재 설치된 앱 버전 문자열 (없으면 '') — 앱이 주입한 __MOCHI_APP_VERSION__ → UA → MochiAndroid.getVersion() 순 */
  function appVersion() {
    try { if (window.__MOCHI_APP_VERSION__) return String(window.__MOCHI_APP_VERSION__); } catch (e) {}
    var m = /MochiAndroid\/([\d.]+)/.exec((navigator && navigator.userAgent) || '');
    if (m && m[1]) return m[1];
    try { if (window.MochiAndroid && typeof window.MochiAndroid.getVersion === 'function') return String(window.MochiAndroid.getVersion()); } catch (e) {}
    return '';
  }
  /* ============================================================
     ⬆️ 앱 진입 시 자동 업데이트 안내 (version.json 기반 · 2027-01-02)
     • navigator.userAgent 의 MochiAndroid/x.y.z 로 앱 버전을 파싱 — 앱 환경에서만 조회
     • 앱 버전 < version.json.latestVersion → { updateAvailable:true, ... } 콜백
     • 일반 웹 브라우저는 조회·노출 0 (done(null))
     • Play 에 새 버전을 출시하면 version.json 의 latestVersion 숫자만 올리면 된다
     ============================================================ */
  function parseVersion(v) {
    var m = /^v?(\d+)\.(\d+)\.(\d+)/.exec(String(v == null ? '' : v).trim());
    return m ? [parseInt(m[1], 10), parseInt(m[2], 10), parseInt(m[3], 10)] : null;
  }
  function compareVersions(a, b) {
    var pa = parseVersion(a), pb = parseVersion(b);
    if (!pa || !pb) return 0;
    for (var i = 0; i < 3; i++) {
      if (pa[i] !== pb[i]) return pa[i] < pb[i] ? -1 : 1;
    }
    return 0;
  }
  function checkAppUpdate(cb) {
    var done = typeof cb === 'function' ? cb : function () {};
    var installed = appVersion();
    if (!isNativeApp() || !parseVersion(installed)) { done(null); return; }
    var url = './version.json?t=' + Date.now();
    function finish(data) {
      if (!data || !parseVersion(data.latestVersion)) { done(null); return; }
      done({
        updateAvailable: compareVersions(installed, data.latestVersion) < 0,
        installedVersion: installed,
        latestVersion: String(data.latestVersion),
        minRecommendedVersion: data.minRecommendedVersion ? String(data.minRecommendedVersion) : String(data.latestVersion),
        storeUrl: data.storeUrl || 'https://play.google.com/store/apps/details?id=com.daonsoft.mochicatmerge',
        releaseNotes: data.releaseNotes || {}
      });
    }
    try {
      if (typeof fetch === 'function') {
        fetch(url, { cache: 'no-store' })
          .then(function (r) { return r && r.ok ? r.json() : null; })
          .then(finish)
          .catch(function () { done(null); });
      } else if (window.XMLHttpRequest) {
        var xhr = new XMLHttpRequest();
        xhr.open('GET', url, true);
        xhr.onload = function () { try { finish(JSON.parse(xhr.responseText)); } catch (e) { done(null); } };
        xhr.onerror = function () { done(null); };
        xhr.send();
      } else { done(null); }
    } catch (e) { done(null); }
  }
  function initBanner() {
    var slot = document.getElementById('ad-banner-slot');
    if (!slot) return false;
    var mode = CONFIG.BANNER_AD_MODE || 'preview';
    /* 앱에서는 하단 배너가 네이티브 AdMob AdView 로 WebView 아래에 따로 붙으므로
       웹 미리보기 슬롯(46px)을 숨겨 이중 여백을 막는다. */
    if (isNativeApp()) mode = 'off';
    slot.setAttribute('data-mode', mode);
    slot.classList.toggle('native', false);
    if (mode === 'off') {
      slot.setAttribute('aria-hidden', 'true');
      return false;
    }
    slot.setAttribute('aria-hidden', 'false');
    var note = slot.querySelector('.ad-banner-note');
    if (note) note.textContent = t('adBannerSlot');
    if (mode === 'admob') {
      var bridge = window.MochiAdMob || window.AndroidBannerAd || null;
      if (bridge && typeof bridge.showBanner === 'function') {
        try {
          bridge.showBanner(CONFIG.BANNER_AD_UNIT_ID);
          slot.classList.add('native');
          if (note) note.style.display = 'none';
          return true;
        } catch (e) { slot.classList.remove('native'); if (note) note.style.display = ''; }
      }
      // 네이티브 브리지가 없는 일반 웹 브라우저 → 정직한 미리보기 플레이스홀더로 폴백
    }
    return true;
  }
  function bootBanner() {
    try { initBanner(); } catch (e) {}
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', bootBanner);
  else bootBanner();

  /* 보상형 광고를 재생한다. 시청 완료 시 onReward() → 이어서 onClose(true).
     실패/중단 시 onClose(false)만 호출된다. 이미 재생 중이면 false 반환. */
  function showRewardedAd(onReward, onClose) {
    if (busy) return false;
    rewardCb = typeof onReward === 'function' ? onReward : null;
    closeCb = typeof onClose === 'function' ? onClose : null;

    /* ① Android 앱(2.2.0+) — 네이티브 AdMob 보상형(rewarded_shake_extra)
          MochiNativeAd.showRewardedShake() → 광고 종료 시 window.__onMochiRewardedShake(true | false) */
    var shakeBridge = nativeShakeBridge();
    if (shakeBridge) {
      busy = true;
      nativeMode = 'shake';
      /* isRewardedReady() → 미리 로드된 광고가 없으면 네이티브가 곧바로 false 를 콜백한다(그리고 백그라운드 재로드).
         그 경우 'not_ready' 로 구분해 "광고를 준비 중이에요" 안내를 띄운다. */
      var ready = true;
      try { if (typeof shakeBridge.isRewardedReady === 'function') ready = !!shakeBridge.isRewardedReady(); } catch (e) { ready = true; }
      pendingReason = ready ? 'closed' : 'not_ready';
      try {
        shakeBridge.showRewardedShake();
      } catch (e) {
        finish(false, 'error');     // 브리지 호출 실패 → 취소/실패와 동일하게 처리(흔들기 실행 안 함)
        return true;
      }
      nativeTimer = setTimeout(function () {
        if (busy && nativeMode === 'shake') {
          try { if (typeof shakeBridge.cancel === 'function') shakeBridge.cancel(); } catch (e) {}
          finish(false, 'timeout');
        }
      }, CONFIG.NATIVE_TIMEOUT_MS);
      return true;
    }

    /* ② (레거시) window.MochiAdMob.showRewardedAd(unitId) */
    if (CONFIG.REWARDED_AD_MODE === 'admob') {
      var bridge = window.MochiAdMob || window.AndroidRewardedAd || null;
      if (bridge && typeof bridge.showRewardedAd === 'function') {
        busy = true;
        nativeMode = 'legacy';
        try {
          bridge.showRewardedAd(CONFIG.REWARDED_AD_UNIT_ID);
          nativeTimer = setTimeout(function () { if (busy && nativeMode === 'legacy') { try { if (bridge.cancel) bridge.cancel(); } catch (e) {} finish(false, 'timeout'); } }, CONFIG.NATIVE_TIMEOUT_MS);
          return true;
        } catch (e) {
          busy = false;
          nativeMode = '';
        }
      }
    }

    /* ③ 앱 WebView 인데 보상형 브리지가 없는 경우(구버전 앱 등) — 가짜 미리보기 광고를 띄우지 않고 실패로 종료 */
    if (isNativeApp()) {
      finish(false, 'app-outdated');
      return true;
    }

    /* ④ 웹 브라우저 — 다온소프트 자체 안내 미리보기(3초) */
    return openPreview();
  }

  /* 네이티브(AdMob WebView 래퍼)가 광고 종료 후 호출하는 창구 — window.__onMochiRewardedShake(true|false) */
  function onNativeResult(rewarded) {
    if (!busy || !nativeMode) return;   // 대기 중인 네이티브 광고가 없으면 무시(중복/지연 콜백 방어)
    finish(!!rewarded, rewarded ? 'rewarded' : pendingReason);
  }
  function onRewardedShakeResult(rewarded) { onNativeResult(rewarded); }
  window.__onMochiRewardedShake = onRewardedShakeResult;
  window.onRewardedShakeResult = onRewardedShakeResult;   // 네이티브가 다른 이름으로 부르는 경우 대비

  /* ============================================================
     전면 영상광고 (interstitial_game_over · 2.3.0)
     • 호출 시점: 한 판이 끝나 게임 오버 결과 화면이 뜬 뒤, 유저가 [다시 하기] / [홈으로] 를 누를 때
       (앱 시작 즉시·게임 플레이 도중에는 절대 호출하지 않는다)
     • Android 앱 2.3.0+ (MochiNativeAd.showInterstitialGameOver 존재):
         1) showInterstitialGameOver() 호출 → 네이티브가 AdMob 전면 광고 표시
         2) 닫힘·실패 시 네이티브가 window.__onMochiInterstitialClosed() 호출 → onDone()
     • 웹 브라우저 · 2.2.0 이하 구버전 앱 · 광고 미준비 · 60초 쿨타임: 광고 없이 곧바로 onDone()
     • 어떤 경우에도 onDone() 이 정확히 1회 호출되어 게임 진행이 막히지 않는다.
     ============================================================ */
  function showInterstitialGameOver(onDone) {
    var cb = typeof onDone === 'function' ? onDone : function () {};
    var called = false;
    function doneOnce() {
      if (called) return;
      called = true;
      if (interstitialTimer) { clearTimeout(interstitialTimer); interstitialTimer = 0; }
      interstitialBusy = false;
      interstitialDone = null;
      try { cb(); } catch (e) {}
    }
    if (interstitialBusy || busy) { doneOnce(); return; }   // 다른 광고가 표시 중이면 겹치지 않게 건너뜀
    var bridge = nativeInterstitialBridge();
    if (!bridge) { doneOnce(); return; }                    // 웹 · 2.2.0 이하 구버전 앱은 안전하게 스킵
    var now = (window.performance && performance.now) ? performance.now() : Date.now();
    if (lastInterstitialAt && (now - lastInterstitialAt) < INTERSTITIAL_COOLDOWN_MS) { doneOnce(); return; }
    var ready = true;
    try { if (typeof bridge.isInterstitialReady === 'function') ready = !!bridge.isInterstitialReady(); } catch (e) { ready = false; }
    if (!ready) { doneOnce(); return; }                     // 광고 미로드 → 게임 진행을 막지 않고 바로 통과
    interstitialBusy = true;
    interstitialDone = doneOnce;
    lastInterstitialAt = now;
    try {
      bridge.showInterstitialGameOver();
    } catch (e) {
      doneOnce(); return;
    }
    interstitialTimer = setTimeout(function () {
      if (interstitialBusy) doneOnce();
    }, INTERSTITIAL_TIMEOUT_MS);
  }
  /* 네이티브가 전면 광고 닫힘/실패 후 호출하는 창구 — window.__onMochiInterstitialClosed() */
  function onInterstitialClosed() {
    if (!interstitialBusy) return;                          // 대기 중인 전면 광고가 없으면 무시(중복/지연 콜백 방어)
    if (interstitialDone) interstitialDone();
  }
  window.__onMochiInterstitialClosed = onInterstitialClosed;
  window.onMochiInterstitialClosed = onInterstitialClosed; // 네이티브가 다른 이름으로 부르는 경우 대비

  return {
    CONFIG: CONFIG,
    showRewardedAd: showRewardedAd,
    showInterstitialGameOver: showInterstitialGameOver,
    capability: capability,
    appVersion: appVersion,
    checkAppUpdate: checkAppUpdate,
    compareVersions: compareVersions,
    isNativeApp: isNativeApp,
    initBanner: initBanner,
    isBusy: function () { return busy; },
    isNativeRewardedPending: function () { return !!(busy && nativeMode === 'shake'); },
    isInterstitialPending: function () { return interstitialBusy; },
    interstitialCooldownMs: function () { return INTERSTITIAL_COOLDOWN_MS; },
    _onNativeResult: onNativeResult,
    _previewSeconds: function () { return CONFIG.PREVIEW_SECONDS; }
  };
})();

/* ============================================================
   MOCHI CAT MERGE — rewarded ad bridge © DAONSOFT
   ------------------------------------------------------------
   • 웹(GitHub Pages)에서는 자체 안내 프리뷰 모달(3초, 스킵 불가)로
     보상형 광고 흐름을 그대로 검증한다. (타사 브랜드 가짜 광고 없음)
   • Google Play(AdMob) 출시 시:
       1) CONFIG.REWARDED_AD_MODE = 'admob'
       2) CONFIG.REWARDED_AD_UNIT_ID = 'ca-app-pub-.../...'
       3) WebView 래퍼가 window.MochiAdMob = { showRewardedAd(unitId) } 를 주입하고,
          광고 종료 시 window.MochiAds._onNativeResult(true | false) 를 호출한다.
   • 게임 쪽 인터페이스는 단 하나:  MochiAds.showRewardedAd(onReward, onClose)
   ============================================================ */
window.MochiAds = (function () {
  'use strict';

  var CONFIG = {
    REWARDED_AD_MODE: 'preview',   // 'preview' (웹 체험용 미리보기) | 'admob' (Google Play 래퍼)
    REWARDED_AD_UNIT_ID: '',       // AdMob 보상형 광고 단위 ID (예: 'ca-app-pub-xxxx/yyyy')
    BANNER_AD_MODE: 'preview',     // 'preview' (다온소프트 자체 한 줄 안내 슬롯) | 'admob' (네이티브 배너) | 'off' (완전 숨김)
    BANNER_AD_UNIT_ID: '',         // AdMob 배너 광고 단위 ID (네이티브 출시 시 여기만 교체)
    PREVIEW_SECONDS: 3,            // 웹 미리보기 재생 시간 (스킵 불가)
    NATIVE_TIMEOUT_MS: 45000       // AdMob 응답 안전 타임아웃
  };

  var busy = false;
  var els = {};
  var rafId = 0;
  var startedAt = 0;
  var previewMs = CONFIG.PREVIEW_SECONDS * 1000;
  var rewardCb = null;
  var closeCb = null;
  var nativeTimer = 0;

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

  function finish(rewarded) {
    cancelAnimationFrame(rafId);
    rafId = 0;
    if (nativeTimer) { clearTimeout(nativeTimer); nativeTimer = 0; }
    cache();
    if (els.overlay) {
      els.overlay.classList.remove('show');
      els.overlay.setAttribute('aria-hidden', 'true');
    }
    busy = false;
    var rc = rewardCb, cc = closeCb;
    rewardCb = null; closeCb = null;
    if (rewarded && rc) { try { rc(); } catch (e) {} }
    if (cc) { try { cc(!!rewarded); } catch (e) {} }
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
    if (now - startedAt >= previewMs) { finish(true); return; }
    rafId = requestAnimationFrame(tick);
  }

  function openPreview() {
    cache();
    if (!els.overlay) return false;
    busy = true;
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

    if (CONFIG.REWARDED_AD_MODE === 'admob') {
      var bridge = window.MochiAdMob || window.AndroidRewardedAd || null;
      if (bridge && typeof bridge.showRewardedAd === 'function') {
        busy = true;
        try {
          bridge.showRewardedAd(CONFIG.REWARDED_AD_UNIT_ID);
          nativeTimer = setTimeout(function () { if (busy) { try { if (bridge.cancel) bridge.cancel(); } catch (e) {} finish(false); } }, CONFIG.NATIVE_TIMEOUT_MS);
          return true;
        } catch (e) {
          busy = false;
        }
      }
      // 네이티브 브리지가 없는 일반 웹 브라우저 → 정직한 미리보기로 폴백
    }

    return openPreview();
  }

  /* 네이티브(AdMob WebView 래퍼)가 광고 종료 후 호출하는 창구 */
  function onNativeResult(rewarded) {
    if (!busy) return;
    finish(!!rewarded);
  }

  return {
    CONFIG: CONFIG,
    showRewardedAd: showRewardedAd,
    initBanner: initBanner,
    isBusy: function () { return busy; },
    _onNativeResult: onNativeResult,
    _previewSeconds: function () { return CONFIG.PREVIEW_SECONDS; }
  };
})();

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
    isBusy: function () { return busy; },
    _onNativeResult: onNativeResult,
    _previewSeconds: function () { return CONFIG.PREVIEW_SECONDS; }
  };
})();

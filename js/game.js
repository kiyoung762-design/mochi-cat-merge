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
  // 1만 점 ≈ 10분 페이스에 맞춘 합체 점수 (STAGE 2~20 목표: +15,000 / +20,000 / +25,000 ...)
  var MERGE_BASE = [0, 0, 3, 7, 12, 17, 24, 32, 41, 52, 63, 76];
  var GRAND_BONUS = 600;
  var DANGER_LIMIT = 2.5;
  var DROP_COOLDOWN = 0.45;
  var COMBO_WINDOW = 1.25;
  var LS_BEST = 'mochi.best';
  var LS_MUTED = 'mochi.muted';
  var LS_BGM = 'mochi.bgm';
  var LS_LANG = 'mochi.lang';
  var LS_MAXSTAGE = 'mochi.maxStage';
  // 2단계 도파민 저장 키
  var LS_MODE = 'mochi.mode';
  var LS_BEST_TA = 'mochi.bestTa';
  var LS_COLL = 'mochi.collection';
  var LS_UNLOCKED_THEMES = 'mochi.themesUnlocked';
  var LS_THEME_PREF = 'mochi.themePref';
  var LS_CLEAR_ALBUM = 'mochi.clearAlbum';   // 🖼️ 클리어 앨범 — 클리어한 테마 영구 해금
  var CLEAR_CARD_AUTO_MS = 2200;             // 🎨 STAGE CLEAR 일러스트 카드 자동 닫힘
  var LS_TITLES = 'mochi.titles';
  var LS_TITLE_EQ = 'mochi.titleEquip';
  var LS_TOP5 = 'mochi.top5';
  var LS_DAILY = 'mochi.daily';
  var LS_UPD_SKIP = 'mochi.updSkip';         // ⬆️ 자동 업데이트 안내 '나중에' — 같은 버전 하루 1회만 다시 노출
  var LS_REVIEW = 'mochi.reviewDone';        // ⭐ 리뷰 팝업 — 'done'(영구 완료) | 'later|<untilMs>|<playsBase>'
  var REVIEW_STORE_URL = 'https://play.google.com/store/apps/details?id=com.daonsoft.mochicatmerge';
  var REVIEW_MIN_PLAY_SEC = 10;              // 플레이 10초 미만의 어이없는 종료 제외
  var REVIEW_MIN_SCORE = 30;                 // 아무것도 못 합친 점수 미달 판 제외
  var REVIEW_LATER_MS = 3 * 86400000;        // [나중에] → 3일 뒤 다시 가능
  var REVIEW_LATER_PLAYS = 5;                // 또는 5판 뒤 다시 가능
  var LS_TOTALS = 'mochi.totals';
  var STAGE_COUNT = 20;                    // STAGE 1 ~ STAGE 20
  var STAGE_BASE_TARGET = 10000;
  var STAGE_TARGET_STEP = 5000;            // STAGE n 목표 = 10,000 + (n-1)×5,000
  var STAGE_TARGETS = [];                  // 단계별 목표 점수
  var STAGE_CUM = [0];                     // STAGE n 클리어 누적 점수
  (function () {
    for (var n = 1; n <= STAGE_COUNT; n++) {
      var tg = STAGE_BASE_TARGET + (n - 1) * STAGE_TARGET_STEP;
      STAGE_TARGETS.push(tg);
      STAGE_CUM.push(STAGE_CUM[n - 1] + tg);
    }
  })();
  var BG_SRC = [
    'assets/bg-bakery.jpg',    // base 0 — 햇살 베이커리 (아침)
    'assets/bg-stage2.jpg',    // base 1 — 노을 (저녁)
    'assets/bg-stage3.jpg',    // base 2 — 별빛 (밤)
    'assets/bg-stage4.jpg',    // base 3 — 벚꽃 (봄)
    'assets/bg-stage5.jpg'     // base 4 — 황금 왕궁
  ];
  // 20 스테이지 = 5장 기본 배경 + 단계별 색감 오버레이(tint) + 분위기 파티클(amb) — 새 이미지 0장
  var STAGE_DEFS = [
    { base: 0, a: '#f2c062', b: '#d98f2a', amb: 'dust', ambCols: ['#ffe9b0', '#fff6d8', '#ffd98a'], ambN: 22,
      tint: 'linear-gradient(180deg, rgba(255,240,210,0) 0%, rgba(255,240,210,0) 100%)' },
    { base: 1, a: '#ffb26b', b: '#e8623a', amb: 'ember', ambCols: ['#ffb86b', '#ff8f4d', '#ffe0a3'], ambN: 20,
      tint: 'radial-gradient(ellipse at 18% 26%, rgba(255,150,70,.22) 0%, rgba(255,120,50,0) 58%)' },
    { base: 2, a: '#7b8ae0', b: '#2c3a86', amb: 'star', ambCols: ['#ffffff', '#cfd8ff', '#ffe27a'], ambN: 26,
      tint: 'linear-gradient(180deg, rgba(24,32,96,.30) 0%, rgba(24,32,96,0) 60%)' },
    { base: 3, a: '#ffa6c6', b: '#f06a9c', amb: 'petal', ambCols: ['#ffc2d9', '#ffa6c6', '#ffe3ee', '#ffd0e0'], ambN: 24,
      tint: 'radial-gradient(ellipse at 72% 18%, rgba(255,170,205,.20) 0%, rgba(255,170,205,0) 60%)' },
    { base: 4, a: '#ffe27a', b: '#c9921f', amb: 'gold', ambCols: ['#ffe27a', '#fff3c4', '#ffd04a'], ambN: 24,
      tint: 'radial-gradient(ellipse at 50% 22%, rgba(255,222,120,.24) 0%, rgba(255,222,120,0) 62%)' },
    // 6~10 : 민트 / 호박 앰버 / 오로라 / 라벤더 / 로즈골드
    { base: 0, a: '#9fe7c8', b: '#3fb894', amb: 'bubble', ambCols: ['#bff5e0', '#e9fff6', '#9fe8cf'], ambN: 18,
      tint: 'linear-gradient(180deg, rgba(140,235,205,.26) 0%, rgba(200,255,235,.08) 62%)' },
    { base: 1, a: '#ffb347', b: '#d96a14', amb: 'ember', ambCols: ['#ffb347', '#ff8a2b', '#ffe08a', '#ffc46b'], ambN: 24,
      tint: 'radial-gradient(ellipse at 68% 24%, rgba(255,150,40,.30) 0%, rgba(255,110,20,0) 64%), linear-gradient(180deg, rgba(120,50,10,.14) 0%, rgba(120,50,10,0) 60%)' },
    { base: 2, a: '#5fe3c0', b: '#4e5fd8', amb: 'star', ambCols: ['#9fffd9', '#b9c8ff', '#ffb6f0', '#ffffff'], ambN: 30,
      tint: 'linear-gradient(155deg, rgba(64,255,190,.22) 0%, rgba(70,130,255,.20) 38%, rgba(170,90,255,.18) 70%, rgba(0,0,0,0) 100%)' },
    { base: 3, a: '#c3a2f5', b: '#7c54c9', amb: 'petal', ambCols: ['#c9a6ff', '#e3d0ff', '#b48cff'], ambN: 22,
      tint: 'linear-gradient(180deg, rgba(160,120,235,.30) 0%, rgba(215,185,255,.10) 62%)' },
    { base: 4, a: '#ffb3a6', b: '#cf6b72', amb: 'gold', ambCols: ['#ffc9b8', '#ffe0d1', '#ff9d92', '#fff0e6'], ambN: 24,
      tint: 'radial-gradient(ellipse at 50% 20%, rgba(255,160,150,.30) 0%, rgba(230,120,130,.06) 70%)' },
    // 11~15 : 레몬 / 홍차 / 보름달 / 수국 / 에메랄드
    { base: 3, a: '#ffe066', b: '#d9a518', amb: 'bubble', ambCols: ['#fff3a0', '#fffbd0', '#ffe66b'], ambN: 20,
      tint: 'linear-gradient(180deg, rgba(255,240,120,.32) 0%, rgba(255,250,190,.10) 62%)' },
    { base: 1, a: '#c98a4a', b: '#8a4f20', amb: 'leaf', ambCols: ['#c07a3a', '#a35a22', '#e0a25c'], ambN: 18,
      tint: 'linear-gradient(180deg, rgba(150,70,25,.28) 0%, rgba(200,120,50,.08) 62%)' },
    { base: 2, a: '#c9d4ff', b: '#5566b8', amb: 'firefly', ambCols: ['#fff7c2', '#d9e6ff', '#ffffff'], ambN: 16,
      tint: 'radial-gradient(ellipse at 50% 8%, rgba(225,238,255,.30) 0%, rgba(185,205,255,0) 62%)' },
    { base: 3, a: '#8fb4ff', b: '#6657d6', amb: 'petal', ambCols: ['#8fb4ff', '#b9a0ff', '#a6d4ff', '#d9c6ff'], ambN: 24,
      tint: 'linear-gradient(180deg, rgba(105,155,255,.28) 0%, rgba(160,140,255,.10) 66%)' },
    { base: 4, a: '#4fd6a4', b: '#158a63', amb: 'firefly', ambCols: ['#8dffd6', '#d6ffef', '#5fe8b4'], ambN: 20,
      tint: 'linear-gradient(180deg, rgba(16,165,115,.28) 0%, rgba(40,205,155,.08) 62%)' },
    // 16~20 : 구름 / 루비 / 은하수 / 눈꽃 / 다이아
    { base: 0, a: '#dfe9ff', b: '#8fa6d8', amb: 'cloud', ambCols: ['#ffffff', '#f2f8ff'], ambN: 10,
      tint: 'linear-gradient(180deg, rgba(255,255,255,.46) 0%, rgba(235,245,255,.16) 64%)' },
    { base: 1, a: '#ff6b83', b: '#b31f48', amb: 'ember', ambCols: ['#ff6b7d', '#ff9aa1', '#ffd0c9'], ambN: 22,
      tint: 'linear-gradient(180deg, rgba(205,30,75,.30) 0%, rgba(255,80,95,.10) 64%)' },
    { base: 2, a: '#9d8bff', b: '#3d2a8c', amb: 'star', ambCols: ['#ffffff', '#c9b8ff', '#9fd0ff', '#ffe27a'], ambN: 32,
      tint: 'linear-gradient(160deg, rgba(60,40,160,.38) 0%, rgba(120,80,220,.22) 45%, rgba(30,20,80,.10) 100%)' },
    { base: 0, a: '#cfe6ff', b: '#6b96c9', amb: 'snow', ambCols: ['#ffffff', '#e6f3ff', '#cfe6ff'], ambN: 28,
      tint: 'linear-gradient(180deg, rgba(200,230,255,.44) 0%, rgba(230,245,255,.12) 64%)' },
    { base: 4, a: '#bfe9ff', b: '#7f8fe8', amb: 'diamond', ambCols: ['#ffffff', '#bfe9ff', '#ffe9a8', '#d9c8ff'], ambN: 30,
      tint: 'linear-gradient(150deg, rgba(200,240,255,.28) 0%, rgba(255,255,255,.10) 35%, rgba(180,220,255,.24) 65%, rgba(255,240,200,.14) 100%)' }
  ];
  // 단계 돌파 보너스: 모찌 레벨별 팡! 점수 + 다음 단계 목표의 20% 상한
  var CLEAR_BONUS = [20, 40, 70, 110, 160, 220, 300, 400, 520, 660, 850];
  var CLEAR_BONUS_CAP_RATIO = 0.20;
  // 📱 흔들기 스킬 — 스마트폰 흔들기(DeviceMotion)가 기본! 버튼은 보조/수동 폴백
  var SHAKE_FREE_PER_RUN = 3;          // 무료 3회 (3→2→1→0), 4회째부터 📺 보상형 광고 1편 → 흔들기 +1회 (2.2.0 · 기영님 지시 "3회만해도 될듯")
  var SHAKE_STAGE_BONUS = 1;           // STAGE UP 마다 +1회
  var SHAKE_COOLDOWN = 1.5;
  var SHAKE_DUR = 1.05;
  var SHAKE_PULSE_TIMES = [0.05, 0.23, 0.41, 0.59, 0.77];
  var SHAKE_PAW_IN = 0.14;             // 🐾 고양이 앞발 2개 등장(0→0.14s) — 유리통 양쪽 벽을 촥! 잡는 순간
  var SHAKE_PAW_OUT = 0.85;            // 🐾 앞발 퇴장 시작(0.85→1.05s) — 젤리 발이 좌·우로 쏙~ 빠지며 반짝임 페이드아웃
  var DEVICE_SHAKE_THRESHOLD = 12;     // accelerationIncludingGravity 변화량 임계값 (m/s²)
  var DEVICE_SHAKE_GAP_MS = 60;        // 샘플 최소 간격 (ms)
  var DEVICE_SHAKE_COOLDOWN = 1.6;     // 초 — 오작동 방지 쿨타임
  // 🐾 흔들기 = 옆으로(좌우) 스웨이!
  //  · 펄스 5번(0.18초 간격)마다 좌↔우 교대 — 버튼은 좌→우→좌→우→좌, 폰 흔들기는 실제 좌우 가속도 부호가 첫 방향
  //  · 물리: 수평 X축 임펄스가 주력, 수직 들썩임은 살짝(위험선 헤드룸 유지)
  //  · 시각: 유리통 스웨이 = 캔버스 dx(±7·base) + CSS translateX(±5px) → 최대 12px (390 화면에서 유리통이 잘리지 않음)
  var SHAKE_SWAY_AMP = 7;              // 캔버스 좌우 스웨이 진폭 (design px × geo.base)
  var SHAKE_SWAY_LIFT = 1.2;           // 캔버스 세로 들썩임 (design px × geo.base) — 최소
  var SHAKE_CSS_AMP = 5;               // CSS @keyframes jarShakeX translateX 진폭 (px)
  var SHAKE_HVX = [6.2, 9.4];          // 1차 좌우 임펄스 (px/step)
  var SHAKE_HVX2 = [4.4, 6.8];         // 2차 마무리 좌우 스웨이 (px/step)
  var SHAKE_HVY = [0.6, 1.6];          // 1차 살짝 들썩임 (px/step)
  var SHAKE_HVY2 = [0.4, 1.2];         // 2차 살짝 들썩임 (px/step)

  /* ---------------- SPECIAL MOCHI — 6종: 🌈 조커 · 💣 폭탄 · 🧲 자석 · ✨ 피버 별 · 🔨 뿅망치 · ❄️ 쿨 젤리 ---------------- */
  var SPECIAL_NONE = 0, SPECIAL_RAINBOW = 1, SPECIAL_BOMB = 2, SPECIAL_MAGNET = 3, SPECIAL_STAR = 4, SPECIAL_HAMMER = 5, SPECIAL_ICE = 6;
  var SPECIAL_COUNT = 6;
  var SPECIAL_KINDS = { 1: 'rainbow', 2: 'bomb', 3: 'magnet', 4: 'star', 5: 'hammer', 6: 'ice' };
  var SPECIAL_KIND_TO_ID = { rainbow: 1, joker: 1, bomb: 2, jelly: 2, magnet: 3, star: 4, fever: 4, hammer: 5, bonk: 5, ice: 6, cool: 6 };
  var SPECIAL_SPRITE_SRC = {
    1: 'assets/mochi-rainbow.png', 2: 'assets/mochi-bomb.png', 3: 'assets/mochi-magnet.png',
    4: 'assets/mochi-star.png', 5: 'assets/mochi-hammer.png', 6: 'assets/mochi-ice.png'
  };
  // 스페셜 몸통 크기 (LEVEL_R 인덱스) — 조커 Lv5, 폭탄 Lv4, 자석 Lv5, 별 Lv4, 뿅망치 Lv5, 쿨 젤리 Lv5 크기
  var SPECIAL_SIZE = { 1: 5, 2: 4, 3: 5, 4: 4, 5: 5, 6: 5 };
  // 등장 해금 단계: 🌈 S2 · 💣 S3 · 🧲 S4 · ✨ S5 · 🔨 S6 · ❄️ S7
  var SPECIAL_UNLOCK_STAGE = { 1: 2, 2: 3, 3: 4, 4: 5, 5: 6, 6: 7 };
  // STAGE 구간(5·10·15·20)마다 등장 확률 / 효과 반경 / 보너스 배율이 조금씩 성장
  // 스페셜 총합 확률: S3 8% → S4 11% → S5 11.9% → S6 14.8% → S7 17.8% → S10+ 18%
  var SPECIAL_TIERS = [5, 10, 15, 20];
  var SPECIAL_CFG = {
    rainbowChance: [0.040, 0.032, 0.030, 0.030, 0.030],   // STAGE 2부터
    bombChance:    [0.040, 0.031, 0.030, 0.030, 0.030],   // STAGE 3부터
    magnetChance:  [0.030, 0.028, 0.030, 0.030, 0.030],   // STAGE 4부터
    starChance:    [0.026, 0.028, 0.030, 0.030, 0.030],   // STAGE 5부터
    hammerChance:  [0.028, 0.029, 0.030, 0.030, 0.030],   // STAGE 6부터
    iceChance:     [0.028, 0.030, 0.030, 0.030, 0.030],   // STAGE 7부터
    bombRadius:    [52, 60, 68, 76, 84],              // design px × geo.scale
    bombMaxRemove: [4, 4, 5, 5, 6],
    magnetRadius:  [116, 130, 144, 158, 172],         // design px × geo.scale
    magnetMaxPairs:[2, 3, 3, 4, 4],
    hammerJump: 2,                                    // 🔨 뿅망치 +2단계 점프 진화
    feverDuration: 15,                                // ✨ 피버 별 — 15초 합체 점수 ×2
    chillDuration: 8,                                 // ❄️ 쿨 젤리 — 8초 탄성 0 정돈
    chillScale: 0.92,                                 // 8% 압축
    bonusMult:     [1, 1.25, 1.5, 1.75, 2]
  };
  var BOMB_FUSE_TIME = 0.8;         // 0.8초 통통 흔들 → 펑!!
  var BOMB_CHAIN_DELAY = 0.12;      // 연쇄 폭발 간격
  var SP_BONUS = {
    jokerDuo: 300,                  // 조커 + 조커
    kingTouch: 450,                 // 조커가 Lv10(대왕 모찌)을 만나 Lv11로 진화
    grandTouch: 150,                // 조커가 Lv11(그랜드)에 닿으면
    jokerEvolve: 25,                // Lv1~9 진화 합체 추가 보너스
    magnetPair: 35,                 // 🧲 짝꿍 한 쌍 끌어당김 보너스
    hammerEvolve: 45,               // 🔨 뿅망치 +2 점프 진화 보너스
    hammerBig: 420,                 // 🔨 Lv10/Lv11 대왕 보너스
    feverStar: 60,                  // ✨ 피버 발동 보너스
    iceCool: 40                     // ❄️ 쿨 젤리 발동 보너스
  };
  var FEVER_MULT = 2;               // ✨ 피버 중 합체 점수 배율
  var BOMB_PROTECT_BONUS = [260, 400]; // 폭발 반경 안 Lv10 / Lv11 대왕 모찌 — 보호 + 큰 점수
  var SHAKE_DANGER_PAUSE = 2.2;     // 🐾 흔들기 직후 위험 타이머 정지 시간(초)

  /* 🍡 "톡 튕겨 기우뚱" — 떨어지면 한 번 살짝 튕겨 15~45° 기울어 눕고 1.5초 안에 정지 (제자리 헛돎·팽이 회전 0) */
  var SPIN_REL_MIN = 2.2;           // 이보다 약한 접촉(밀림·jitter)에는 회전 토크 0
  var SPIN_MAX = 0.10;              // rad/step — 회전 각속도 상한 (≈6 rad/s)
  var SPIN_COOLDOWN = 0.18;         // 초 — 한 모찌가 잇달아 회전 토크를 받지 않게
  var SPIN_TAU = 0.12;              // 초 — 각속도 지수 감쇠 시상수 (1.5초 안에 완전 정지)
  var SPIN_ANGLE_CAP = 0.85;        // rad (≈49°) — 한 마리가 기우뚱 넘어지는 최대 누적 각도
  var CAT_FRICTION_MIN = 0.35, CAT_FRICTION_MAX = 0.45;
  var CAT_REST_MIN = 0.14, CAT_REST_MAX = 0.22;
  var CAT_AIR_DRAG = 0.008;
  var WALL_FRICTION = 0.4, WALL_RESTITUTION = 0.1;

  /* 🔨 거대 황금 뿅망치 — 휘익! 쿵!! 가로 두 줄 폭발 */
  var HAMMER_SWING = 0.16;          // 초 — 망치가 내려찍기까지 (휘익!)
  var HAMMER_FX_DUR = 0.85;         // 초 — 망치 연출 전체 길이
  var HAMMER_BAND_K = 1.1;          // 착탄 y 기준 ±1.1 × 평균 모찌 지름 = 두 줄 높이
  var HAMMER_KILL_BASE = 60;        // 일반 모찌(Lv1~9) 1마리당 보너스 = 60 × Lv (+60, +120 …)
  var HAMMER_KING_BONUS = [300, 500]; // Lv10 / Lv11 대왕 모찌 — 안전 보호 + 큰 보너스

  /* ---------------- 🎨 7 THEMES — 스테이지마다 자동 로테이션 ---------------- */
  // STAGE 1 고양이 → 2 강아지 → 3 토끼·햄스터 → 4 곰·판다 → 5 여우·펭귄 → 6 아기 공룡·용 → 7 스위츠 디저트 → 8~20 순환!
  // cat/dog = 기존 PNG 스프라이트 · bunny/bear/fox/dino/sweet = js/themes.js 프로시저럴 Canvas 일러스트(11단계)
  var STAGES_PER_THEME = 1;
  var THEME_CYCLE = ['cat', 'dog', 'bunny', 'bear', 'fox', 'dino', 'sweet'];
  var ANIMAL_THEMES = {
    cat: { id: 'cat', emoji: '🐱', nameKey: 'animalCat', catsKey: 'cats',
           src: function (l) { return 'assets/cat-' + pad2(l) + '.png'; } },
    dog: { id: 'dog', emoji: '🐶', nameKey: 'animalDog', catsKey: 'dogCats',
           src: function (l) { return 'assets/animals/dog/dog-' + pad2(l) + '.png'; } },
    bunny: { id: 'bunny', emoji: '🐰', nameKey: 'animalBunny', catsKey: 'bunnyCats', procedural: true },
    bear: { id: 'bear', emoji: '🐻', nameKey: 'animalBear', catsKey: 'bearCats', procedural: true },
    fox: { id: 'fox', emoji: '🦊', nameKey: 'animalFox', catsKey: 'foxCats', procedural: true },
    dino: { id: 'dino', emoji: '🦕', nameKey: 'animalDino', catsKey: 'dinoCats', procedural: true },
    sweet: { id: 'sweet', emoji: '🍰', nameKey: 'animalSweet', catsKey: 'sweetCats', procedural: true }
  };

  /* ---------------- 🖼️ 클리어 앨범 — STAGE CLEAR 보상 동물 일러스트 7종 ---------------- */
  // 클리어한 스테이지의 테마 일러스트를 축하 카드로 띄우고, 도감 모달 「🖼️ 클리어 앨범」에 영구 해금한다
  var CLEAR_ART = {
    cat:   { src: 'assets/clear/clear_01_cat.webp',    thumb: 'assets/clear/thumb_01_cat.webp',    sil: 'assets/clear/sil_01_cat.webp',    titleKey: 'clearTitleCat' },
    dog:   { src: 'assets/clear/clear_02_dog.webp',    thumb: 'assets/clear/thumb_02_dog.webp',    sil: 'assets/clear/sil_02_dog.webp',    titleKey: 'clearTitleDog' },
    bunny: { src: 'assets/clear/clear_03_bunny.webp',  thumb: 'assets/clear/thumb_03_bunny.webp',  sil: 'assets/clear/sil_03_bunny.webp',  titleKey: 'clearTitleBunny' },
    bear:  { src: 'assets/clear/clear_04_bear.webp',   thumb: 'assets/clear/thumb_04_bear.webp',   sil: 'assets/clear/sil_04_bear.webp',   titleKey: 'clearTitleBear' },
    fox:   { src: 'assets/clear/clear_05_fox.webp',    thumb: 'assets/clear/thumb_05_fox.webp',    sil: 'assets/clear/sil_05_fox.webp',    titleKey: 'clearTitleFox' },
    dino:  { src: 'assets/clear/clear_06_dino.webp',   thumb: 'assets/clear/thumb_06_dino.webp',   sil: 'assets/clear/sil_06_dino.webp',   titleKey: 'clearTitleDino' },
    sweet: { src: 'assets/clear/clear_07_sweets.webp', thumb: 'assets/clear/thumb_07_sweets.webp', sil: 'assets/clear/sil_07_sweets.webp', titleKey: 'clearTitleSweet' }
  };
  var clearAlbum = [];                       // 클리어한 테마 id (localStorage 영구 저장)

  /* ---------------- ① ⏱️ 2분 타임어택 & 피버 폭발 ---------------- */
  var TA_DURATION = 120;            // 120초 카운트다운
  var TA_FEVER_COMBO = 5;           // 콤보 5연속 달성 시
  var TA_FEVER_TIME = 5;            // 「피버 폭발」 5초 (점수 2배)
  var TA_FEVER_BONUS = 300;         // 🍡 황금 모찌 보너스

  /* ---------------- ② 🎁 스테이지 미션 & 보상 (스테이지별 결정론 20종) ---------------- */
  var STAGE_MISSIONS = [
    { type: 'level', level: 4, count: 2, reward: 'hammer' },
    { type: 'combo', combo: 3, times: 2, reward: 'rainbow' },
    { type: 'score', pts: 1500, reward: 'hammer' },
    { type: 'level', level: 5, count: 2, reward: 'rainbow' },
    { type: 'combo', combo: 4, times: 2, reward: 'hammer' },
    { type: 'score', pts: 2500, reward: 'rainbow' },
    { type: 'level', level: 6, count: 2, reward: 'hammer' },
    { type: 'combo', combo: 5, times: 1, reward: 'rainbow' },
    { type: 'score', pts: 3500, reward: 'hammer' },
    { type: 'level', level: 7, count: 1, reward: 'rainbow' },
    { type: 'combo', combo: 5, times: 2, reward: 'hammer' },
    { type: 'score', pts: 4500, reward: 'rainbow' },
    { type: 'level', level: 8, count: 1, reward: 'hammer' },
    { type: 'combo', combo: 6, times: 1, reward: 'rainbow' },
    { type: 'score', pts: 5500, reward: 'hammer' },
    { type: 'level', level: 9, count: 1, reward: 'rainbow' },
    { type: 'combo', combo: 6, times: 2, reward: 'hammer' },
    { type: 'score', pts: 6500, reward: 'rainbow' },
    { type: 'level', level: 10, count: 1, reward: 'hammer' },
    { type: 'combo', combo: 7, times: 1, reward: 'rainbow' }
  ];

  /* ---------------- ③ 🐱 컬렉션 성장 & 칭호 (10종) ---------------- */
  var TITLES = [
    { id: 'starter', ico: '🍞', key: 'titleStarter', descKey: 'titleStarterDesc', cond: function () { return (totals.merges || 0) >= 1; } },
    { id: 'novice', ico: '🌱', key: 'titleNovice', descKey: 'titleNoviceDesc', cond: function () { return (totals.merges || 0) >= 30; } },
    { id: 'artisan', ico: '👩‍🍳', key: 'titleArtisan', descKey: 'titleArtisanDesc', cond: function () { return (totals.maxLevel || 0) >= 7; } },
    { id: 'combo', ico: '🪄', key: 'titleCombo', descKey: 'titleComboDesc', cond: function () { return (totals.maxCombo || 0) >= 5; } },
    { id: 'comboGrand', ico: '⚡', key: 'titleComboGrand', descKey: 'titleComboGrandDesc', cond: function () { return (totals.maxCombo || 0) >= 8; } },
    { id: 'collector', ico: '📚', key: 'titleCollector', descKey: 'titleCollectorDesc', cond: function () { return collectionMaxTheme() >= 11; } },
    { id: 'themeTraveler', ico: '🗺️', key: 'titleThemeTraveler', descKey: 'titleThemeTravelerDesc', cond: function () { return unlockedThemes.length >= 4; } },
    { id: 'stage5', ico: '🌟', key: 'titleStage5', descKey: 'titleStage5Desc', cond: function () { return maxStageEver >= 5; } },
    { id: 'stage10', ico: '🏰', key: 'titleStage10', descKey: 'titleStage10Desc', cond: function () { return maxStageEver >= 10; } },
    { id: 'grand', ico: '👑', key: 'titleGrand', descKey: 'titleGrandDesc', cond: function () { return (totals.grand || 0) >= 1 || maxStageEver >= 20; } }
  ];

  /* ---------------- ④ 🏆 오늘의 도전 (날짜 기반 결정론 3개) ---------------- */
  var QUEST_POOL = [
    { id: 'combo5', ico: '💥', target: 1, key: 'questCombo5' },
    { id: 'themeDogRabbit', ico: '🐶', target: 1, key: 'questThemeDogRabbit' },
    { id: 'merges', ico: '🍡', target: 20, key: 'questMerges20' },
    { id: 'specials', ico: '🌈', target: 3, key: 'questSpecial3' },
    { id: 'classicScore', ico: '🎮', target: 5000, key: 'questClassic5000' },
    { id: 'lv7', ico: '👑', target: 7, key: 'questLv7' },
    { id: 'plays', ico: '🎯', target: 2, key: 'questPlay2' },
    { id: 'fever', ico: '✨', target: 1, key: 'questFever1' }
  ];
  var DAILY_OFFSETS = [5, 3, 7];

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
  /* ✨ 화려한 퍼포먼스 — 히트스톱(짧은 물리 정지) */
  function hitstop(ms) {
    var u = time + ms / 1000;
    if (u > hitstopUntil) hitstopUntil = u;
  }
  var MAX_PARTICLES = 400;            // 파티클 풀 상한 — 화려해도 프레임이 느려지지 않게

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
  var SPRITE_SETS = {};          // themeId → [Image × 11]
  var themeQueues = {}, themeReady = {};
  var SPECIAL_SPRITES = {};      // SPECIAL_RAINBOW … SPECIAL_ICE → Image
  var currentTheme = 'cat';
  var spritesReady = false;

  var state = 'title';          // title | playing | gameover
  var time = 0;
  var physAcc = 0;

  var lang = 'ko';
  var muted = false;
  var bgmOn = true;
  var best = 0;
  var stage = 1, forcedStage = 0, maxStageEver = 1;
  var bgLayers = [], bgActive = 0, bgShownStage = 0;
  var stageBannerUntil = 0;
  var stageClearLock = false, stageClearTimer = 0, clearQueue = [], clearBonusTotal = 0, grandMaster = false;
  var ambient = [];
  var shakesLeft = SHAKE_FREE_PER_RUN, shakesTotal = 0, shakeCooldown = 0, shakeAnimT = 0, shakeDurCur = SHAKE_DUR, shakeSide = 1, shakePulses = 0;
  var shakeDir = -1;                    // 이번 흔들기의 첫 스웨이 방향 (+1 오른쪽, -1 왼쪽 · 버튼은 항상 왼쪽 먼저 = 좌→우→좌)
  var shakeDiag = { dir: -1, pulses: [], maxVX: 0, maxVY: 0, maxVYUp: 0, maxVYDown: 0, maxSpeed: 0, escapes: 0, maxPen: 0, maxPenX: 0, maxPenY: 0 };   // 검증용 진단
  var adBusy = false, adsPaused = false;
  var updateOpen = false, adSlowTimer = 0;   // ⬆️ 구버전 앱 업데이트 안내 모달 · 보상형 광고 무응답 안내 타이머
  var updateMode = '', updateInfo = null;   // 'legacy' (광고 브리지 없음) | 'auto' (version.json 새 버전 안내)
  var bootAtMs = 0;                         // 앱 진입 시각 — 자동 업데이트 안내 0.6초 타이밍 기준
  var shakeStats = { motion: 0, button: 0, ads: 0, adShakes: 0 };
  var motionAsked = false, motionPermission = 'none', motionEvents = 0, motionLastDelta = 0, motionReadyAt = 0;
  var lastMotionX = null, lastMotionY = 0, lastMotionZ = 0, lastMotionT = 0;
  var motionLastDx = 0, motionDir = 0, lastMotionDir = 0;

  var score = 0, maxLevel = 0, combo = 0, comboTimer = 0, lastMergeAt = -99;
  var mergesCount = 0, dropsCount = 0;
  var discovered = new Set();
  var currentPick = { level: 1, special: SPECIAL_NONE };
  var nextPick = { level: 2, special: SPECIAL_NONE };
  var forcedSpawn = 0;           // ?spawn=rainbow|bomb|magnet|star|hammer|ice (디버그 전용 · UI 미노출)
  var specialStats = {
    spawned: 0, rainbowMerges: 0, jokerDuo: 0, kingEvolve: 0, bombExplosions: 0, bombKills: 0, bombProtected: 0, specialBonus: 0,
    magnetPulls: 0, magnetPairs: 0, feverTriggers: 0, feverMerges: 0, hammerBonks: 0, hammerBigs: 0, hammerJumpTotal: 0, hammerKills: 0, hammerProtected: 0, chillTriggers: 0
  };
  var hammerFx = [];             // 🔨 거대 뿅망치 연출 { t0, tx, ty, band, dur, hit, done }
  var hammerPending = [];        // 착탄 예약 (휘익! 낙하가 끝나면 쿵!! 폭발)
  var lastHammer = null;         // 마지막 망치 착탄 결과 (스냅샷/검증용)
  var feverUntil = 0, feverCount = 0, feverBadgeShown = false, feverBadgeSec = -1;
  var mainBgmFeverOn = false;        // 🎵 본게임 테마 BGM 피버 가속 상태
  var chillUntil = 0, chillCount = 0, feverDustAcc = 0;
  var shakeDangerFreeUntil = 0;
  var magnetLocks = [];          // 🧲 끌어당기는 짝꿍 쌍 — 0.7초 동안 서로 계속 잡아당겨 연쇄 합체까지 이어준다
  var heldAppearT = 0;
  var hitstopUntil = 0;              // ✨ 히트스톱이 끝나는 게임 시간
  var comboGlow = 0;                 // 🌈 3콤보+ 네온 글로우 세기 (0~1)
  var comboBannerInfo = { n: 0, text: '', tier: -1 };
  var auraInfo = { kind: '', at: 0 }; // 피버(골드)/쿨(아이스) 화면 오라 발동 기록
  var cooldown = 0;
  var dragging = false, pointerId = null;
  var aimX = 0;

  var dangerTimer = 0, dangerActive = false;
  var shakeTime = 0, shakeDur = 0.3, shakeAmp = 0;
  var hintVisible = false, hintUntil = 0, hintDismissed = false;
  var grandBannerUntil = 0;
  var pendingDrops = [];
  var last = 0;

  /* ---------------- 2단계 도파민 state ---------------- */
  var mode = 'classic';              // 🎮 클래식 단독 고정 (타임어택 토글 제거 · ?v=20270101h)
  var taLeft = TA_DURATION, taEnding = false;
  var bestTa = 0;
  var mission = null, missionStartScore = 0, lastMissionResult = null;
  var feverExplosionsTotal = 0, runFeverExplosions = 0;
  var collection = {};               // themeId → [levels]
  var unlockedThemes = ['cat', 'dog'];
  var themePref = 'auto';
  var unlockedTitles = [];
  var equippedTitle = '';
  var top5 = { classic: [], ta: [] };
  var daily = null;
  var totals = { merges: 0, plays: 0, maxCombo: 0, maxLevel: 0, specials: 0, grand: 0 };
  var runMaxCombo = 0;
  var lastResult = null;
  var resultTitleKey = 'gameover';
  var resultActionBusy = false;   // 🎬 전면 광고(() 다시 하기/홈으로) 진행 중 중복 탭 방지
  var modalOpenId = null;            // 'dex' | 'daily' | null
  var matchOpen = false;             // 🃏 모찌 짝맞추기 미니게임 열림 — 열려 있는 동안 본판 일시정지
  var miniOpen = false;              // 🎮 미니게임 선택 팝업 모달 열림 — 열려 있는 동안 본판 일시정지 (2027-01-02b)
  var toastTimerId = 0, shareFlashTimer = 0;
  var clearCardShown = false, clearCardTimer = 0, clearCardHideTimer = 0, clearCardTheme = '', clearCardInfo = null;
  var albumOpen = false, albumViewTheme = '';
  /* ⭐ 첫 게임 완료 후 별점·리뷰 남기기 팝업 상태 (2027-01-02c) */
  var reviewOpen = false;
  var reviewShownOnce = false;       // 이번 세션에서 이미 노출 — 중복 0
  var reviewTimer = 0;               // 결과 화면 위 노출 예약 (setTimeout)
  var reviewAtTime = 0;              // 스테이지 클리어 뒤 게임 시간 기준 예약
  var reviewSource = '';
  var runStartTime = 0;              // 이번 판 시작 게임 시각 — 플레이 시간 계산

  /* ============================================================
     I18N
     ============================================================ */
  function tr(key) {
    var d = I18N[lang] || I18N.ko || {};
    return d[key] != null ? d[key] : (I18N.ko && I18N.ko[key] != null ? I18N.ko[key] : key);
  }
  function fmtT(key, vars) {
    var s = tr(key);
    if (vars) for (var k in vars) if (Object.prototype.hasOwnProperty.call(vars, k)) s = s.split('{' + k + '}').join(String(vars[k]));
    return s;
  }
  function catName(level) {
    var d = I18N[lang] || I18N.ko || {};
    var key = themeObj(currentTheme).catsKey;
    var arr = d[key] || (I18N.ko && I18N.ko[key]) || d.cats || [];
    return arr[level - 1] || '';
  }
  function guideEnabled() { return activeStage() <= 2; }

  function specialName(kind) {
    return tr((SPECIAL_KINDS[kind] || 'rainbow') + 'Name');
  }
  function specialIdFromKind(kind) {
    if (typeof kind === 'number' && SPECIAL_KINDS[kind]) return kind;
    var k = String(kind == null ? '' : kind).toLowerCase();
    return SPECIAL_KIND_TO_ID[k] || SPECIAL_NONE;
  }
  function feverActive() { return feverUntil > time; }
  function feverMult() { return feverActive() ? FEVER_MULT : 1; }
  function chillActive() { return chillUntil > time; }
  function stageName(n) {
    var d = I18N[lang] || I18N.ko || {};
    var arr = d.stageNames || (I18N.ko && I18N.ko.stageNames) || [];
    return arr[n - 1] || '';
  }
  function stageFromScore(s) {
    var n = 1;
    while (n < STAGE_COUNT && s >= STAGE_CUM[n]) n++;
    return n;
  }
  function activeStage() { return forcedStage || stage; }
  function stageTargetOf(s) { return STAGE_TARGETS[clamp(s, 1, STAGE_COUNT) - 1]; }
  function stageDef(s) { return STAGE_DEFS[clamp(s, 1, STAGE_COUNT) - 1]; }
  function parseForcedStage() {
    try {
      var m = /[?&]stage=(\d+)/.exec(window.location.search || '');
      if (m) {
        var n = parseInt(m[1], 10);
        if (isFinite(n)) return clamp(n, 1, STAGE_COUNT);
      }
    } catch (e) {}
    return 0;
  }
  function parseForcedSpawn() {
    try {
      var m = /[?&]spawn=([a-z]+)/i.exec(window.location.search || '');
      if (m) {
        var v = m[1].toLowerCase();
        return SPECIAL_KIND_TO_ID[v] || SPECIAL_NONE;
      }
    } catch (e) {}
    return 0;
  }

  /* ---------------- animal themes & sprites ---------------- */
  // 자동 순환: STAGE n → n번째 테마 (7개 순환)
  function autoThemeForStage(s) {
    var idx = Math.floor((clamp(s, 1, STAGE_COUNT) - 1) / STAGES_PER_THEME) % THEME_CYCLE.length;
    return THEME_CYCLE[idx] || 'cat';
  }
  // 테마 고정 선택(themePref)을 우선 적용, 기본은 자동 순환
  function animalThemeForStage(s) {
    if (themePref && themePref !== 'auto' && ANIMAL_THEMES[themePref]) return themePref;
    return autoThemeForStage(s);
  }
  function firstStageForTheme(id) { var i = THEME_CYCLE.indexOf(id); return i >= 0 ? i + 1 : 1; }
  function themeObj(id) { return ANIMAL_THEMES[id] || ANIMAL_THEMES.cat; }
  function themeSrcFor(themeId, level) {
    var t = themeObj(themeId);
    if (t.procedural) return (window.MochiThemes && window.MochiThemes.dataUrl) ? window.MochiThemes.dataUrl(themeId, level) : '';
    return t.src(level);
  }
  function themeSprite(themeId, level) {
    var set = SPRITE_SETS[themeId];
    var im = set && set[level - 1];
    if (im && im.naturalWidth) return im;
    if (themeObj(themeId).procedural && window.MochiThemes && window.MochiThemes.render) {
      return window.MochiThemes.render(themeId, level);
    }
    var cat = SPRITE_SETS.cat && SPRITE_SETS.cat[level - 1];
    return cat || null;
  }
  function currentSprite(level) { return themeSprite(currentTheme, level); }
  function spriteSrcFor(themeId, level) {
    var im = themeSprite(themeId, level);
    if (im && im.src) return im.src;
    return themeSrcFor(themeId, level);
  }
  function spriteSrc(level) { return spriteSrcFor(currentTheme, level); }
  function pickSprite(pick) {
    if (pick.special) return SPECIAL_SPRITES[pick.special] || null;
    return currentSprite(pick.level);
  }
  function pickSrc(pick) {
    if (pick.special) {
      var sp = SPECIAL_SPRITES[pick.special];
      return sp && sp.src ? sp.src : (SPECIAL_SPRITE_SRC[pick.special] || SPECIAL_SPRITE_SRC[1]);
    }
    return spriteSrcFor(currentTheme, pick.level);
  }
  function pickName(pick) {
    return pick.special ? specialName(pick.special) : catName(pick.level);
  }
  function pickSizeLevel(pick) { return pick.special ? SPECIAL_SIZE[pick.special] : pick.level; }
  function pickRadius(pick) { return visualRadius(pickSizeLevel(pick)); }

  /* ---------------- special mochi config per stage ---------------- */
  function specialTier(s) {
    s = clamp(s, 1, STAGE_COUNT);
    var t = 0;
    for (var i = 0; i < SPECIAL_TIERS.length; i++) if (s >= SPECIAL_TIERS[i]) t = i + 1;
    return t;   // s<5 → 0, 5~9 → 1, 10~14 → 2, 15~19 → 3, 20 → 4
  }
  function specialConfig(s) {
    s = clamp(s, 1, STAGE_COUNT);
    var t = specialTier(s);
    var c = {
      tier: t,
      rainbowChance: s >= SPECIAL_UNLOCK_STAGE[1] ? SPECIAL_CFG.rainbowChance[t] : 0,
      bombChance: s >= SPECIAL_UNLOCK_STAGE[2] ? SPECIAL_CFG.bombChance[t] : 0,
      magnetChance: s >= SPECIAL_UNLOCK_STAGE[3] ? SPECIAL_CFG.magnetChance[t] : 0,
      starChance: s >= SPECIAL_UNLOCK_STAGE[4] ? SPECIAL_CFG.starChance[t] : 0,
      hammerChance: s >= SPECIAL_UNLOCK_STAGE[5] ? SPECIAL_CFG.hammerChance[t] : 0,
      iceChance: s >= SPECIAL_UNLOCK_STAGE[6] ? SPECIAL_CFG.iceChance[t] : 0,
      bombRadius: SPECIAL_CFG.bombRadius[t],
      bombMaxRemove: SPECIAL_CFG.bombMaxRemove[t],
      magnetRadius: SPECIAL_CFG.magnetRadius[t],
      magnetMaxPairs: SPECIAL_CFG.magnetMaxPairs[t],
      hammerJump: SPECIAL_CFG.hammerJump,
      feverDuration: SPECIAL_CFG.feverDuration,
      chillDuration: SPECIAL_CFG.chillDuration,
      chillScale: SPECIAL_CFG.chillScale,
      bonusMult: SPECIAL_CFG.bonusMult[t]
    };
    c.totalChance = c.rainbowChance + c.bombChance + c.magnetChance + c.starChance + c.hammerChance + c.iceChance;
    return c;
  }

  /* ============================================================
     2단계 도파민 — 모드 · 미션 · 피버 폭발 · 컬렉션/칭호 · 오늘의 도전
     ============================================================ */
  function showToast(msg) {
    if (!els.dopaToast) return;
    els.dopaToast.textContent = msg;
    els.dopaToast.classList.remove('show');
    void els.dopaToast.offsetWidth;
    els.dopaToast.classList.add('show');
    if (toastTimerId) clearTimeout(toastTimerId);
    // 글자 수에 따라 표시 시간을 늘려 긴 안내문도 끝까지 읽을 수 있게 (2.6초~4.6초)
    var ms = Math.max(2600, Math.min(4600, 1600 + String(msg || '').length * 45));
    toastTimerId = setTimeout(function () { if (els.dopaToast) els.dopaToast.classList.remove('show'); }, ms);
  }
  function hideToast() {
    if (toastTimerId) { clearTimeout(toastTimerId); toastTimerId = 0; }
    if (els.dopaToast) els.dopaToast.classList.remove('show');
  }

  /* ---------------- ① 모드: 클래식 ↔ ⏱ 2분 타임어택 ---------------- */
  function bestForMode() { return mode === 'ta' ? bestTa : best; }
  function fmtTaTime(sec) {
    sec = Math.max(0, Math.ceil(sec));
    return Math.floor(sec / 60) + ':' + pad2(sec % 60);
  }
  function setMode(newMode, opts) {
    opts = opts || {};
    // 🎮 클래식 단독 고정 — 어떤 경로(토글·테스트 훅)로 'ta' 요청이 들어와도 항상 'classic'으로 만 동작한다
    newMode = 'classic';
    lsSet(LS_MODE, 'classic');
    if (newMode === mode) { refreshDopaUI(); return mode; }
    mode = newMode;
    refreshDopaUI();
    if (state === 'playing' && !opts.silent) {
      startGame();
      showToast(tr('modeToastClassic'));
      return mode;
    }
    updateHud();
    return mode;
  }
  function updateTaHud() {
    if (mode !== 'ta') return;
    if (els.stageCount) els.stageCount.textContent = fmtTaTime(taLeft);
    if (els.stageFill) els.stageFill.style.width = (clamp(taLeft / TA_DURATION, 0, 1) * 100).toFixed(1) + '%';
    var low = taLeft <= 10 && state === 'playing';
    if (els.app) els.app.classList.toggle('ta-low', low);
  }
  function refreshDopaUI() {
    if (els.app) els.app.setAttribute('data-mode', 'classic');
    if (els.modeClassicBtn) { els.modeClassicBtn.classList.add('active'); els.modeClassicBtn.setAttribute('aria-pressed', 'true'); }
    if (els.dailyBtn) { var dl = tr('dailyTitle'); els.dailyBtn.setAttribute('title', dl); els.dailyBtn.setAttribute('aria-label', dl); }
    if (els.dailyDot) els.dailyDot.classList.toggle('on', dailyQuestLeft() > 0);
  }

  /* ---------------- ① 💥 피버 폭발 (타임어택 · 콤보 5연속 → 5초 ×2 + 황금 모찌 보너스) ---------------- */
  function fxGoldenShower() {
    if (!geo) return;
    var cols = ['#ffe27a', '#fff3b0', '#ffd04a', '#ffb93a', '#ffffff', '#ffcf5a'];
    for (var i = 0; i < 46; i++) {
      var x = rand(geo.x0 + 10, geo.x1 - 10), y = rand(geo.y0, geo.y0 + geo.innerH * 0.3);
      particles.push({
        type: Math.random() < 0.5 ? 'star' : 'confetti',
        x: x, y: y, vx: rand(-60, 60), vy: rand(40, 180),
        life: -rand(0, 0.18), max: rand(0.9, 1.6),
        size: rand(5, 10), w: rand(5, 9), h: rand(4, 7), color: pick(cols),
        rot: rand(0, TAU), vr: rand(-8, 8), grav: 190, seed: rand(0, 10)
      });
    }
  }
  function showFeverBurstBanner() {
    if (!els.feverBurst) return;
    if (els.feverBurstTitle) els.feverBurstTitle.textContent = tr('taFever');
    if (els.feverBurstSub) els.feverBurstSub.textContent = tr('taFeverSub');
    els.feverBurst.classList.remove('show');
    void els.feverBurst.offsetWidth;
    els.feverBurst.classList.add('show');
  }
  function triggerFeverExplosion() {
    if (state !== 'playing') return;
    feverUntil = Math.max(feverUntil, time) + TA_FEVER_TIME;
    feverCount++;
    feverExplosionsTotal++;
    runFeverExplosions++;
    var cfg = specialConfig(activeStage());
    var bonus = Math.round(TA_FEVER_BONUS * cfg.bonusMult);
    specialStats.specialBonus += bonus;
    specialStats.feverTriggers++;
    dailyEvent('fever', 1);
    dailyEvent('specials', 1);
    totals.specials = (totals.specials || 0) + 1;
    addScore(bonus);
    onScorePulse();
    if (geo) {
      var cx = (geo.x0 + geo.x1) / 2, cy = geo.y0 + geo.innerH * 0.42;
      fxGoldenShower();
      fxFeverBurst(cx, cy, 40 * geo.scale);
      fxConfetti(cx, geo.y0 + 30, 26);
      for (var i = 0; i < cats.length; i++) if (!cats[i].consumed) cats[i].sq.v += 1.6;
      addFloater(cx, cy - 22 * geo.base, tr('feverExplodeWord'), 'fever', 32, 1.7);
      addFloater(cx, cy + 12 * geo.base, fmtT('goldenBonus', { n: fmt(bonus) }), 'gold', 21, 1.5, 0.12);
      shake(6, 0.45);
    }
    pulseAura('gold');
    showFeverBurstBanner();
    if (Snd) { if (Snd.fever) Snd.fever(); if (Snd.grand) Snd.grand(); }
    vibrate([30, 40, 30, 40, 90]);
  }

  /* ---------------- ② 🎁 스테이지 미션 & 보상 ---------------- */
  function missionDefForStage(s) { return STAGE_MISSIONS[(clamp(s | 0, 1, STAGE_COUNT) - 1) % STAGE_MISSIONS.length]; }
  function missionText(def) {
    if (!def) return '';
    if (def.type === 'level') return fmtT('missionLevel', { l: def.level, n: def.count });
    if (def.type === 'combo') return fmtT('missionCombo', { c: def.combo, n: def.times });
    if (def.type === 'score') return fmtT('missionScore', { p: fmt(def.pts) });
    return '';
  }
  function missionTargetOf(def) { return def.type === 'level' ? def.count : (def.type === 'combo' ? def.times : def.pts); }
  function initMission(stageNo) {
    stageNo = stageNo || activeStage();
    var def = missionDefForStage(stageNo);
    mission = { stage: stageNo, def: def, progress: 0, target: missionTargetOf(def), done: false };
    missionStartScore = score;
    refreshMissionUI();
  }
  function missionProgressValue() {
    if (!mission) return 0;
    if (mission.def.type === 'score') return clamp(score - missionStartScore, 0, mission.target);
    return clamp(mission.progress, 0, mission.target);
  }
  function refreshMissionUI() {
    if (!els.missionChip || !els.missionText) return;
    if (!mission) {
      els.missionText.textContent = '-'; els.missionProg.textContent = '';
      els.missionChip.classList.remove('done', 'pop');
      return;
    }
    var def = mission.def;
    var val = mission.done ? mission.target : missionProgressValue();
    els.missionChip.classList.toggle('done', !!mission.done);
    els.missionText.textContent = missionText(def);
    els.missionProg.textContent = mission.done ? ('+' + (def.reward === 'hammer' ? '🔨' : '🌈')) : (fmt(val) + '/' + fmt(mission.target));
    var full = '🎯 ' + tr('missionWord') + ' · ' + missionText(def) + ' ' + fmt(val) + '/' + fmt(mission.target) + ' → ' + (def.reward === 'hammer' ? '🔨' : '🌈');
    els.missionChip.title = full;
    els.missionChip.setAttribute('aria-label', full);
  }
  function bumpMission(v) {
    if (!mission || mission.done || state !== 'playing') return;
    if (mission.def.type === 'score') mission.progress = clamp(score - missionStartScore, 0, mission.target);
    else mission.progress = clamp(mission.progress + v, 0, mission.target);
    if (mission.progress >= mission.target) completeMission();
    else refreshMissionUI();
  }
  function missionOnLevel(level) {
    if (!mission || mission.done) return;
    if (mission.def.type === 'level' && level === mission.def.level) bumpMission(1);
  }
  function missionOnCombo(c) {
    if (!mission || mission.done) return;
    if (mission.def.type === 'combo' && c === mission.def.combo) bumpMission(1);
  }
  function missionOnScore() {
    if (!mission || mission.done || mission.def.type !== 'score') return;
    if (stageClearLock || clearQueue.length) return;
    if (score - missionStartScore >= mission.target) { mission.progress = mission.target; completeMission(); }
    else refreshMissionUI();
  }
  function completeMission() {
    if (!mission || mission.done) return;
    mission.done = true;
    mission.progress = mission.target;
    refreshMissionUI();
    if (els.missionChip) { els.missionChip.classList.remove('pop'); void els.missionChip.offsetWidth; els.missionChip.classList.add('pop'); }
    if (els.missionPop) {
      if (els.missionPopKicker) els.missionPopKicker.textContent = tr('missionDone');
      if (els.missionPopReward) els.missionPopReward.textContent = mission.def.reward === 'hammer' ? tr('missionGiveHammer') : tr('missionGiveRainbow');
      els.missionPop.classList.remove('show'); void els.missionPop.offsetWidth; els.missionPop.classList.add('show');
    }
    lastMissionResult = { stage: mission.stage, reward: mission.def.reward, at: +time.toFixed(2) };
    grantMissionReward(mission.def.reward);
    if (geo) {
      var cx = (geo.x0 + geo.x1) / 2, cy = geo.y0 + geo.innerH * 0.3;
      fxConfetti(cx, cy, 18);
      fxSparklesAt(cx, cy, 16, 260, 0.02);
    }
    if (Snd) { if (Snd.fever) Snd.fever(); if (Snd.ding) Snd.ding(); }
    vibrate([20, 30, 20, 30, 60]);
  }
  function grantMissionReward(reward) {
    if (!geo) return null;
    var sp = reward === 'rainbow' ? SPECIAL_RAINBOW : SPECIAL_HAMMER;
    var vr = visualRadius(SPECIAL_SIZE[sp]);
    var cx = clamp((geo.x0 + geo.x1) / 2 + rand(-geo.innerW * 0.12, geo.innerW * 0.12), geo.x0 + vr, geo.x1 - vr);
    var cy = Math.max(geo.y0 + vr + 6, heldY({ level: 0, special: sp }));
    var c = addCat(0, cx, cy, { special: sp, pop: true });
    c._dropped = true; c._landed = false; c._trailAt = 0;
    M.Body.setVelocity(c.body, { x: 0, y: 2.4 });
    M.Body.setAngularVelocity(c.body, 0);
    c.sq.s = -0.3; c.sq.v = 3.2;
    specialStats.spawned++;
    return c;
  }

  /* ---------------- ③ 컬렉션 & 칭호 ---------------- */
  function collectionMaxTheme() {
    var mx = 0;
    for (var k in collection) if (collection.hasOwnProperty(k)) mx = Math.max(mx, (collection[k] || []).length);
    return mx;
  }
  function collectionTotal() {
    var n = 0;
    for (var k in collection) if (collection.hasOwnProperty(k)) n += (collection[k] || []).length;
    return n;
  }
  function saveCollection() { try { lsSet(LS_COLL, JSON.stringify(collection)); } catch (e) {} }
  function saveTitles() { try { lsSet(LS_TITLES, JSON.stringify(unlockedTitles)); lsSet(LS_TITLE_EQ, equippedTitle || ''); } catch (e) {} }
  function saveTotals() { try { lsSet(LS_TOTALS, JSON.stringify(totals)); } catch (e) {} }
  function collectAdd(themeId, level) {
    if (!themeId || !level || level < 1 || level > LEVELS) return false;
    var arr = collection[themeId] || (collection[themeId] = []);
    if (arr.indexOf(level) >= 0) return false;
    arr.push(level); arr.sort(function (a, b) { return a - b; });
    saveCollection();
    return true;
  }
  function titleObjById(id) { for (var i = 0; i < TITLES.length; i++) if (TITLES[i].id === id) return TITLES[i]; return null; }
  function titleNameById(id) { var t = titleObjById(id); return t ? tr(t.key) : ''; }
  function checkTitles() {
    var added = [];
    for (var i = 0; i < TITLES.length; i++) {
      var t = TITLES[i];
      if (unlockedTitles.indexOf(t.id) >= 0) continue;
      var ok = false;
      try { ok = !!t.cond(); } catch (e) { ok = false; }
      if (ok) { unlockedTitles.push(t.id); added.push(t); }
    }
    if (added.length) {
      if (!equippedTitle || unlockedTitles.indexOf(equippedTitle) < 0) equippedTitle = added[added.length - 1].id;
      saveTitles();
      if (state === 'playing' || state === 'gameover') {
        showToast(fmtT('titleToastUnlock', { name: tr(added[added.length - 1].key) }));
      }
      refreshEquipBadge();
    }
  }
  function equipTitle(id) {
    if (unlockedTitles.indexOf(id) < 0) return false;
    equippedTitle = id;
    saveTitles();
    showToast(fmtT('titleToastEquip', { name: titleNameById(id) }));
    refreshEquipBadge();
    refreshResultTitleBadge();
    if (modalOpenId === 'dex') renderDexModal();
    return true;
  }
  function refreshEquipBadge() {
    if (!els.equipBadge) return;
    var t = equippedTitle ? titleObjById(equippedTitle) : null;
    els.equipBadge.innerHTML = '<small>' + tr('equippedBadge') + '</small> ' + (t ? (t.ico + ' <b>' + tr(t.key) + '</b>') : tr('equippedNone'));
  }
  function unlockTheme(id, silent) {
    if (!ANIMAL_THEMES[id]) return false;
    if (unlockedThemes.indexOf(id) >= 0) return false;
    unlockedThemes.push(id);
    try { lsSet(LS_UNLOCKED_THEMES, JSON.stringify(unlockedThemes)); } catch (e) {}
    if (!silent && (state === 'playing' || state === 'gameover')) showToast(fmtT('themeToastUnlock', { name: tr(themeObj(id).nameKey) }));
    checkTitles();
    return true;
  }
  function setThemePref(pref) {
    if (pref !== 'auto' && !ANIMAL_THEMES[pref]) pref = 'auto';
    if (pref !== 'auto' && unlockedThemes.indexOf(pref) < 0) return false;
    themePref = pref;
    lsSet(LS_THEME_PREF, themePref);
    var th = animalThemeForStage(activeStage());
    if (state === 'playing') {
      setAnimalTheme(th, {});
    } else {
      setAnimalTheme(th, { silent: true, keepDiscovered: true });
    }
    if (themePref === 'auto') showToast(tr('themeToastAuto'));
    else showToast(fmtT('themeToastSet', { emoji: themeObj(th).emoji, name: tr(themeObj(th).nameKey) }));
    if (modalOpenId === 'dex') renderDexModal();
    return true;
  }

  /* ---------------- ④ 오늘의 도전 & 로컬 Top 5 ---------------- */
  function todayKey(d) {
    d = d || new Date();
    return d.getFullYear() + '-' + pad2(d.getMonth() + 1) + '-' + pad2(d.getDate());
  }
  function hashStr(s) {
    var h = 2166136261;
    for (var i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); }
    return h >>> 0;
  }
  function dailyQuestsFor(dateKey) {
    var h = hashStr(String(dateKey || ''));
    var n = QUEST_POOL.length;
    var raw = [(h + DAILY_OFFSETS[0]) % n, ((h >>> 8) + DAILY_OFFSETS[1]) % n, ((h >>> 16) + DAILY_OFFSETS[2]) % n];
    var used = {}, out = [];
    for (var k = 0; k < 3; k++) {
      var idx = raw[k], guard = 0;
      while (used[idx] && guard < n) { idx = (idx + 1) % n; guard++; }
      used[idx] = true;
      out.push(QUEST_POOL[idx]);
    }
    return out;
  }
  function initDaily() {
    var tk = todayKey();
    if (daily && daily.date === tk) return;
    daily = { date: tk, progress: {}, done: {} };
    try { lsSet(LS_DAILY, JSON.stringify(daily)); } catch (e) {}
  }
  function dailyQuestLeft() {
    initDaily();
    var qs = dailyQuestsFor(daily.date), left = 0;
    for (var i = 0; i < qs.length; i++) if (!daily.done[qs[i].id]) left++;
    return left;
  }
  function dailyAllDone() {
    initDaily();
    var qs = dailyQuestsFor(daily.date);
    for (var i = 0; i < qs.length; i++) if (!daily.done[qs[i].id]) return false;
    return true;
  }
  function dailyEvent(id, value, isMax) {
    initDaily();
    var qs = dailyQuestsFor(daily.date), q = null;
    for (var i = 0; i < qs.length; i++) if (qs[i].id === id) { q = qs[i]; break; }
    if (!q) return;
    if (daily.done && daily.done[id]) return;
    var cur = daily.progress[id] || 0;
    var next = isMax ? Math.max(cur, value) : cur + value;
    if (next === cur) return;
    daily.progress[id] = next;
    if (next >= q.target) {
      daily.done[id] = true;
      if (state === 'playing' || state === 'gameover') showToast(fmtT('questDoneToast', { name: tr(q.key) }));
      if (modalOpenId === 'daily') renderDailyModal();
    }
    try { lsSet(LS_DAILY, JSON.stringify(daily)); } catch (e) {}
    refreshDopaUI();
  }
  function top5Save() { try { lsSet(LS_TOP5, JSON.stringify(top5)); } catch (e) {} }
  function top5Add(modeKey, entry) {
    var list = top5[modeKey] || (top5[modeKey] = []);
    list.push(entry);
    list.sort(function (a, b) { return b.score - a.score; });
    if (list.length > 5) list.length = 5;
    top5Save();
  }
  function top5Html(list, modeKey) {
    if (!list || !list.length) return '<li class="top5-empty">' + tr('dailyEmpty') + '</li>';
    var h = '';
    for (var i = 0; i < list.length; i++) {
      var e = list[i];
      h += '<li><span class="rk">' + (i + 1) + '</span><span class="sc">' + fmt(e.score) + '</span><span class="st">' +
        (modeKey === 'ta' ? ('Lv.' + (e.level || 1)) : ('S' + (e.stage || 1))) + '</span></li>';
    }
    return h;
  }
  function finishRun() {
    var modeKey = mode === 'ta' ? 'ta' : 'classic';
    var prevBest = modeKey === 'ta' ? bestTa : best;
    var isRecord = score > prevBest && score > 0;
    if (score > prevBest) {
      if (modeKey === 'ta') { bestTa = score; lsSet(LS_BEST_TA, bestTa); }
      else { best = score; lsSet(LS_BEST, best); }
    }
    if (score > 0) top5Add(modeKey, { score: Math.round(score), stage: activeStage(), combo: runMaxCombo, level: maxLevel, date: todayKey() });
    dailyEvent(modeKey === 'ta' ? 'taScore' : 'classicScore', Math.round(score), true);
    dailyEvent('lv7', maxLevel, true);
    if (totals.maxLevel < maxLevel) totals.maxLevel = maxLevel;
    checkTitles();
    saveTotals();
    lastResult = {
      mode: modeKey, score: Math.round(score), stage: activeStage(), combo: runMaxCombo,
      level: maxLevel, mochi: maxLevel ? catName(maxLevel) : '-', title: equippedTitle || '',
      date: todayKey(), isRecord: isRecord, at: Date.now()
    };
    return isRecord;
  }
  function refreshResultTitleBadge() {
    if (!els.goTitleBadge) return;
    var t = equippedTitle ? titleObjById(equippedTitle) : null;
    if (t) {
      els.goTitleBadge.style.display = '';
      if (els.goTitleText) els.goTitleText.textContent = t.ico + ' ' + tr(t.key);
    } else {
      els.goTitleBadge.style.display = 'none';
    }
  }
  function showResultModal(isRecord) {
    els.goTitle.textContent = tr(resultTitleKey || 'gameover');
    els.goScore.textContent = fmt(score);
    els.goBest.textContent = fmt(bestForMode());
    if (els.goCombo) els.goCombo.textContent = String(runMaxCombo);
    if (els.goMaxLv) els.goMaxLv.textContent = maxLevel ? ('Lv.' + maxLevel) : '-';
    els.newRecord.style.display = isRecord ? '' : 'none';
    var ml = Math.max(1, maxLevel);
    els.goMaxImg.src = spriteSrc(ml);
    els.goMaxImg.alt = catName(ml);
    els.goMaxName.textContent = catName(ml);
    if (els.goStage) els.goStage.textContent = mode === 'ta'
      ? ('⏱ ' + tr('taHudName') + ' · ' + tr('modeTA'))
      : (tr('stageWord') + ' ' + activeStage() + ' · ' + stageName(activeStage()));
    refreshResultTitleBadge();
    if (els.shareBtn) { els.shareBtn.textContent = tr('goShare'); els.shareBtn.classList.remove('copied'); }
    els.overModal.classList.add('show');
    els.overModal.setAttribute('aria-hidden', 'false');
  }
  function buildShareText(res) {
    res = res || lastResult;
    if (!res) {
      var mk = mode === 'ta' ? 'ta' : 'classic';
      var sc = Math.round(score || bestForMode());
      res = { mode: mk, score: sc, stage: activeStage(), combo: runMaxCombo, level: maxLevel, mochi: maxLevel ? catName(maxLevel) : '-', title: equippedTitle || '', date: todayKey() };
    }
    return fmtT('shareTpl', {
      mode: res.mode === 'ta' ? ('⏱ ' + tr('modeTA')) : ('🎮 ' + tr('modeClassic')),
      score: fmt(res.score),
      stage: res.mode === 'ta' ? tr('taHudName') : (tr('stageWord') + ' ' + res.stage),
      combo: res.combo + ' ' + tr('comboWord'),
      mochi: res.mochi || '-',
      title: res.title ? titleNameById(res.title) : tr('equippedNone'),
      date: res.date || todayKey()
    });
  }
  function copyText(text, cb) {
    function fallback() {
      try {
        var ta = document.createElement('textarea');
        ta.value = text; ta.style.position = 'fixed'; ta.style.left = '-999px'; ta.style.opacity = '0';
        document.body.appendChild(ta); ta.select();
        var ok = false;
        try { ok = document.execCommand('copy'); } catch (e) { ok = false; }
        document.body.removeChild(ta);
        if (cb) cb(ok);
      } catch (e2) { if (cb) cb(false); }
    }
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(text).then(function () { if (cb) cb(true); }, fallback);
    } else fallback();
  }
  function copyShareCard() {
    var text = buildShareText(lastResult);
    copyText(text, function () { showToast(tr('dailyCopied')); });
    return text;
  }
  function flashShareButton(btn, baseKey, copiedKey) {
    if (!btn) return;
    btn.textContent = tr(copiedKey);
    if (shareFlashTimer) clearTimeout(shareFlashTimer);
    shareFlashTimer = setTimeout(function () {
      if (btn === els.shareBtn) btn.textContent = tr('goShare');
      else btn.textContent = tr(baseKey);
    }, 1700);
  }

  /* ============================================================
     🖼️ 클리어 앨범 — STAGE CLEAR 동물 일러스트 7종 (localStorage 영구 해금)
     ============================================================ */
  function escAttr(s) {
    return String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  }
  function clearAlbumHas(themeId) { return clearAlbum.indexOf(themeId) >= 0; }
  function addClearAlbum(themeId) {
    if (!CLEAR_ART[themeId] || clearAlbum.indexOf(themeId) >= 0) return false;
    clearAlbum.push(themeId);
    try { lsSet(LS_CLEAR_ALBUM, JSON.stringify(clearAlbum)); } catch (e) {}
    updateAlbumCount();
    return true;
  }
  function updateAlbumCount() {
    if (els.albumCount) els.albumCount.textContent = albumUnlockedCount() + ' / ' + THEME_CYCLE.length;
  }
  function loadClearAlbum() {
    clearAlbum = [];
    try {
      var a = JSON.parse(lsGet(LS_CLEAR_ALBUM, '[]'));
      if (Array.isArray(a)) for (var i = 0; i < a.length; i++) if (CLEAR_ART[a[i]] && clearAlbum.indexOf(a[i]) < 0) clearAlbum.push(a[i]);
    } catch (e) {}
    // 업데이트 전에 자동 순환으로 이미 돌파한 스테이지가 있으면 그 테마들도 앨범에 복원
    if (themePref === 'auto') {
      var cleared = Math.min(STAGE_COUNT - 1, Math.max(0, maxStageEver - 1));
      for (var n = 1; n <= cleared; n++) addClearAlbum(autoThemeForStage(n));
    }
    updateAlbumCount();
  }
  function albumUnlockedCount() {
    var c = 0;
    for (var i = 0; i < THEME_CYCLE.length; i++) if (clearAlbumHas(THEME_CYCLE[i])) c++;
    return c;
  }
  function clearTitleFor(themeId) { var a = CLEAR_ART[themeId]; return a ? tr(a.titleKey) : ''; }
  function clearStageLine(stageN) { return fmtT('clearStageSub', { n: clamp(stageN | 0, 1, STAGE_COUNT), name: stageName(stageN) }); }

  function renderAlbumGrid() {
    if (!els.albumGrid) return;
    var h = '';
    for (var i = 0; i < THEME_CYCLE.length; i++) {
      var id = THEME_CYCLE[i];
      var art = CLEAR_ART[id];
      if (!art) continue;
      var t = themeObj(id);
      var st = firstStageForTheme(id);
      if (clearAlbumHas(id)) {
        h += '<button type="button" class="album-cell on" data-album="' + id + '" aria-label="' + escAttr(clearTitleFor(id)) + '">' +
          '<span class="album-thumb"><img src="' + art.thumb + '" alt="" draggable="false"><span class="album-star" aria-hidden="true">✨</span></span>' +
          '<span class="album-name">' + t.emoji + ' ' + escAttr(tr(t.nameKey)) + '</span></button>';
      } else {
        h += '<button type="button" class="album-cell locked" data-album="' + id + '" data-locked="1" aria-label="' + escAttr(fmtT('albumLockedAria', { n: st })) + '">' +
          '<span class="album-thumb"><img src="' + art.sil + '" alt="" draggable="false"><span class="album-lock" aria-hidden="true">🔒</span></span>' +
          '<span class="album-name">' + escAttr(fmtT('themeLocked', { n: st })) + '</span></button>';
      }
    }
    els.albumGrid.innerHTML = h;
    updateAlbumCount();
  }

  function paintClearCard() {
    var info = clearCardInfo;
    if (!info || !CLEAR_ART[info.theme]) return;
    if (els.clearCardImg) {
      var src = CLEAR_ART[info.theme].src;
      if (els.clearCardImg.getAttribute('src') !== src) els.clearCardImg.src = src;
      els.clearCardImg.alt = clearTitleFor(info.theme);
    }
    if (els.clearCardKicker) els.clearCardKicker.textContent = info.isFinal ? tr('clearGrandKicker') : tr('clearKicker');
    if (els.clearCardTitle) els.clearCardTitle.textContent = clearTitleFor(info.theme);
    if (els.clearCardSub) els.clearCardSub.textContent = clearStageLine(info.stage);
    if (els.clearCardNext) els.clearCardNext.textContent = info.isFinal ? tr('clearContinue') : tr('clearNext');
    if (els.clearCardBadge) {
      els.clearCardBadge.textContent = tr('clearAlbumSaved');
      els.clearCardBadge.classList.toggle('on', !!info.isNew);
    }
  }

  function clearCardConfettiBurst() {
    var box = els.clearCardConfetti;
    if (!box) return;
    var cols = ['#ff7aa8', '#ffd24a', '#8fe2b0', '#8fd3ff', '#c9a2ff', '#ff9f6b', '#ffffff'];
    var h = '';
    for (var i = 0; i < 18; i++) {
      var ang = -Math.PI / 2 + (Math.random() - 0.5) * 2.7;        // 위쪽 반원으로 팡!
      var dist = 74 + Math.random() * 112;
      var dx = Math.cos(ang) * dist, dy = Math.sin(ang) * dist + 26;
      var rot = Math.round(Math.random() * 720 - 360);
      var dur = (0.85 + Math.random() * 0.5).toFixed(2);
      var dl = (Math.random() * 0.12).toFixed(2);
      var w = 5 + ((Math.random() * 4) | 0), hh = 4 + ((Math.random() * 3) | 0);
      h += '<i style="left:' + (45 + Math.random() * 10).toFixed(1) + '%;top:' + (42 + Math.random() * 12).toFixed(1) + '%;width:' + w + 'px;height:' + hh + 'px;background:' + cols[i % cols.length] + ';--dx:' + dx.toFixed(0) + 'px;--dy:' + dy.toFixed(0) + 'px;--rot:' + rot + 'deg;--dur:' + dur + 's;--dl:' + dl + 's"></i>';
    }
    box.innerHTML = h;
  }

  function showClearCard(themeId, clearedStage, isFinal, isNewAlbum) {
    if (!els.clearCard || !CLEAR_ART[themeId] || state !== 'playing') return false;
    if (clearCardTimer) { clearTimeout(clearCardTimer); clearCardTimer = 0; }
    if (clearCardHideTimer) { clearTimeout(clearCardHideTimer); clearCardHideTimer = 0; }
    clearCardTheme = themeId;
    clearCardInfo = { theme: themeId, stage: clearedStage, isFinal: !!isFinal, isNew: !!isNewAlbum };
    paintClearCard();
    els.clearCard.classList.remove('out', 'show');
    void els.clearCard.offsetWidth;
    els.clearCard.classList.add('show');
    els.clearCard.setAttribute('aria-hidden', 'false');
    clearCardShown = true;
    clearCardConfettiBurst();
    clearCardTimer = setTimeout(function () { clearCardTimer = 0; hideClearCard(true); }, CLEAR_CARD_AUTO_MS);   // 2.2초 자동 닫힘
    return true;
  }

  function hideClearCard(animated) {
    if (clearCardTimer) { clearTimeout(clearCardTimer); clearCardTimer = 0; }
    if (!els.clearCard) { clearCardShown = false; return; }
    if (!els.clearCard.classList.contains('show') && !els.clearCard.classList.contains('out')) { clearCardShown = false; return; }
    if (els.clearCard.classList.contains('out')) return;
    if (animated) {
      els.clearCard.classList.add('out');
      if (clearCardHideTimer) clearTimeout(clearCardHideTimer);
      clearCardHideTimer = setTimeout(function () {
        clearCardHideTimer = 0;
        els.clearCard.classList.remove('show', 'out');
        els.clearCard.setAttribute('aria-hidden', 'true');
        if (els.clearCardConfetti) els.clearCardConfetti.innerHTML = '';
        clearCardShown = false;
      }, 210);
    } else {
      if (clearCardHideTimer) { clearTimeout(clearCardHideTimer); clearCardHideTimer = 0; }
      els.clearCard.classList.remove('show', 'out');
      els.clearCard.setAttribute('aria-hidden', 'true');
      if (els.clearCardConfetti) els.clearCardConfetti.innerHTML = '';
      clearCardShown = false;
    }
  }

  function paintAlbumView() {
    var id = albumViewTheme;
    if (!CLEAR_ART[id] || !els.albumViewer) return;
    if (els.albumViewImg) { els.albumViewImg.src = CLEAR_ART[id].src; els.albumViewImg.alt = clearTitleFor(id); }
    if (els.albumViewKicker) els.albumViewKicker.textContent = tr('clearKicker');
    if (els.albumViewTitle) els.albumViewTitle.textContent = clearTitleFor(id);
    if (els.albumViewSub) els.albumViewSub.textContent = clearStageLine(firstStageForTheme(id));
  }
  function openAlbumView(themeId) {
    if (!CLEAR_ART[themeId] || !clearAlbumHas(themeId) || !els.albumViewer) return false;
    albumViewTheme = themeId;
    paintAlbumView();
    els.albumViewer.classList.add('show');
    els.albumViewer.setAttribute('aria-hidden', 'false');
    albumOpen = true;
    return true;
  }
  function closeAlbumView() {
    if (els.albumViewer) {
      els.albumViewer.classList.remove('show');
      els.albumViewer.setAttribute('aria-hidden', 'true');
    }
    albumOpen = false;
  }

  /* ---------------- 모달: 도감·칭호 / 오늘의 도전 ---------------- */
  function themeChipsHtml(themeId) {
    var arr = collection[themeId] || [];
    var h = '<span class="theme-chips">';
    for (var l = 1; l <= LEVELS; l++) {
      var on = arr.indexOf(l) >= 0;
      h += '<span class="theme-chip' + (on ? ' on' : '') + '"><img src="' + themeSrcFor(themeId, l) + '" alt="" draggable="false"></span>';
    }
    return h + '</span>';
  }
  function renderDexModal() {
    if (!els.dexModal || !els.themeList) return;
    refreshEquipBadge();
    var html = '';
    var autoSel = themePref === 'auto';
    html += '<div class="theme-row' + (autoSel ? ' selected' : '') + '">' +
      '<span class="theme-emoji" aria-hidden="true">🔄</span>' +
      '<div class="theme-info"><span class="theme-name">' + tr('autoCycle') + '</span>' +
      '<span class="theme-sub">' + tr('autoCycleSub') + '</span></div>' +
      '<button type="button" class="theme-btn auto' + (autoSel ? ' on' : '') + '" data-theme="auto"' + (autoSel ? ' disabled' : '') + '>' + (autoSel ? tr('themeSelected') : tr('themePlay')) + '</button></div>';
    for (var i = 0; i < THEME_CYCLE.length; i++) {
      var id = THEME_CYCLE[i];
      var t = themeObj(id);
      var unlocked = unlockedThemes.indexOf(id) >= 0;
      var sel = themePref === id;
      var cnt = (collection[id] || []).length;
      html += '<div class="theme-row' + (sel ? ' selected' : '') + (unlocked ? '' : ' locked') + '">' +
        '<span class="theme-emoji" aria-hidden="true">' + t.emoji + '</span>' +
        '<div class="theme-info"><span class="theme-name"><span>' + tr(t.nameKey) + '</span><b>' + cnt + '/' + LEVELS + '</b></span>' +
        themeChipsHtml(id) + '</div>' +
        (unlocked
          ? '<button type="button" class="theme-btn' + (sel ? ' on' : '') + '" data-theme="' + id + '"' + (sel ? ' disabled' : '') + '>' + (sel ? tr('themeSelected') : tr('themePlay')) + '</button>'
          : '<button type="button" class="theme-btn locked" disabled>' + fmtT('themeLocked', { n: firstStageForTheme(id) }) + '</button>') +
        '</div>';
    }
    els.themeList.innerHTML = html;
    var th = '';
    for (var k = 0; k < TITLES.length; k++) {
      var ti = TITLES[k];
      var un = unlockedTitles.indexOf(ti.id) >= 0;
      var eq = equippedTitle === ti.id;
      th += '<div class="title-row' + (un ? '' : ' locked') + (eq ? ' equipped' : '') + '">' +
        '<span class="title-ico" aria-hidden="true">' + (un ? ti.ico : '🔒') + '</span>' +
        '<div class="title-info"><span class="title-name">' + tr(ti.key) + '</span><span class="title-desc">' + tr(ti.descKey) + '</span></div>' +
        (un
          ? '<button type="button" class="title-btn' + (eq ? ' on' : '') + '" data-title="' + ti.id + '"' + (eq ? ' disabled' : '') + '>' + (eq ? tr('equipped') : tr('equip')) + '</button>'
          : '<button type="button" class="title-btn lock" disabled>' + tr('titleLocked') + '</button>') +
        '</div>';
    }
    if (els.titleList) els.titleList.innerHTML = th;
    renderAlbumGrid();
  }
  function renderDailyModal() {
    if (!els.dailyModal || !els.questList) return;
    initDaily();
    var qs = dailyQuestsFor(daily.date);
    if (els.dailyDate) els.dailyDate.textContent = daily.date;
    var html = '';
    for (var i = 0; i < qs.length; i++) {
      var q = qs[i];
      var prog = Math.min(q.target, daily.progress[q.id] || 0);
      var done = !!(daily.done && daily.done[q.id]);
      var pct = Math.round(prog / q.target * 100);
      html += '<div class="quest-row' + (done ? ' done' : '') + '" data-quest="' + q.id + '">' +
        '<span class="quest-ico" aria-hidden="true">' + q.ico + '</span>' +
        '<div class="quest-info"><span class="quest-text">' + tr(q.key) + '</span>' +
        '<span class="quest-bar"><i style="width:' + pct + '%"></i></span></div>' +
        '<span class="quest-prog">' + fmt(prog) + '/' + fmt(q.target) + '</span>' +
        '<span class="quest-stamp">' + tr('dailyDone') + '</span></div>';
    }
    els.questList.innerHTML = html;
    if (els.dailyAll) els.dailyAll.hidden = !dailyAllDone();
    if (els.top5Classic) els.top5Classic.innerHTML = top5Html(top5.classic, 'classic');
    if (els.dailyShareBtn) els.dailyShareBtn.textContent = tr('dailyShareBtn');
  }
  function openModal(id) {
    var el = id === 'dex' ? els.dexModal : (id === 'daily' ? els.dailyModal : null);
    if (!el) return;
    if (clearCardShown || (els.clearCard && els.clearCard.classList.contains('show'))) hideClearCard(false);
    modalOpenId = id;
    if (id === 'dex') renderDexModal(); else renderDailyModal();
    el.classList.add('show');
    el.setAttribute('aria-hidden', 'false');
    refreshShakeUI();
  }
  function closeModal() {
    if (albumOpen) closeAlbumView();
    if (!modalOpenId) return;
    if (els.dexModal) { els.dexModal.classList.remove('show'); els.dexModal.setAttribute('aria-hidden', 'true'); }
    if (els.dailyModal) { els.dailyModal.classList.remove('show'); els.dailyModal.setAttribute('aria-hidden', 'true'); }
    modalOpenId = null;
    refreshShakeUI();
  }
  function uiPaused() { return modalOpenId != null || matchOpen || updateOpen || miniOpen || reviewOpen; }

  /* ============================================================
     🎮 미니게임 선택 팝업 모달 (2027-01-02b)
     유리통 오른쪽 옆 🎮 미니게임 플로팅 버튼 → 큰 카드 2장(🃏 짝맞추기 · 🔨 뿅망치)
     열려 있는 동안 본판 일시정지(uiPaused) · 바깥 탭/✕/Esc로 닫으면 그 자리에서 재개
     ============================================================ */
  function readBestJson(key) {
    try { var o = JSON.parse(lsGet(key, 'null')); return (o && typeof o === 'object') ? o : {}; } catch (e) { return {}; }
  }
  function mmss(ms) {
    var s = Math.max(0, Math.floor((+ms || 0) / 1000));
    return pad2(Math.floor(s / 60)) + ':' + pad2(s % 60);
  }
  function refreshMiniModal() {
    // 🃏 짝맞추기 최고 기록 (별점 → 시도 → 시간 순 · 저장 키 mochi.matchBest)
    if (els.miniMatchBest) {
      var mb = readBestJson('mochi.matchBest'), best = null, bestKey = '';
      var mDiffKeys = { easy: 'matchDiffEasy', normal: 'matchDiffNormal', hard: 'matchDiffHard' };
      for (var k in mDiffKeys) {
        if (!Object.prototype.hasOwnProperty.call(mDiffKeys, k)) continue;
        var r = mb[k];
        if (!r || !(r.stars >= 1)) continue;
        if (!best || r.stars > best.stars || (r.stars === best.stars && ((r.attempts | 0) < (best.attempts | 0) || ((r.attempts | 0) === (best.attempts | 0) && (+r.timeMs || 0) < (+best.timeMs || 0))))) {
          best = r; bestKey = k;
        }
      }
      els.miniMatchBest.textContent = best
        ? fmtT('miniBestMatchFmt', { s: Math.max(1, Math.min(3, best.stars | 0)), diff: tr(mDiffKeys[bestKey]), time: mmss(best.timeMs) })
        : tr('miniNoBest');
    }
    // 🔨 뿅망치 최고 기록 (최고 점수 · 저장 키 mochi.whackBest)
    if (els.miniWhackBest) {
      var wb = readBestJson('mochi.whackBest'), wBest = null, wKey = '';
      var wDiffKeys = { easy: 'whackDiffEasy', normal: 'whackDiffNormal', hard: 'whackDiffHard' };
      for (var wk in wDiffKeys) {
        if (!Object.prototype.hasOwnProperty.call(wDiffKeys, wk)) continue;
        var w = wb[wk];
        if (!w || !((+w.score || 0) > 0)) continue;
        if (!wBest || (+w.score || 0) > (+wBest.score || 0)) { wBest = w; wKey = wk; }
      }
      els.miniWhackBest.textContent = wBest
        ? fmtT('miniBestWhackFmt', { score: fmt(+wBest.score || 0), diff: tr(wDiffKeys[wKey]) })
        : tr('miniNoBest');
    }
  }
  function refreshMiniBtn() {
    if (els.miniBtn) {
      var label = tr('miniAria');
      els.miniBtn.setAttribute('aria-label', label);
      els.miniBtn.setAttribute('title', label);
    }
    if (els.miniCloseBtn) els.miniCloseBtn.setAttribute('aria-label', tr('close'));
  }
  function openMiniModal() {
    if (!els.miniModal) return false;
    if (matchOpen) return false;                 // 미니게임 진행 중에는 열지 않는다
    if (modalOpenId) closeModal();
    if (clearCardShown || (els.clearCard && els.clearCard.classList.contains('show'))) hideClearCard(false);
    miniOpen = true;
    dragging = false;
    pointerId = null;
    refreshMiniModal();
    els.miniModal.classList.add('show');
    els.miniModal.setAttribute('aria-hidden', 'false');
    if (Snd && Snd.unlock) Snd.unlock();
    return true;
  }
  function closeMiniModal() {
    if (!miniOpen) return false;
    miniOpen = false;
    if (els.miniModal) { els.miniModal.classList.remove('show'); els.miniModal.setAttribute('aria-hidden', 'true'); }
    return true;
  }
  function onMiniPick(which) {
    if (which !== 'match' && which !== 'whack') return;
    closeMiniModal();
    if (which === 'whack') { if (window.MochiWhack) window.MochiWhack.open(); }
    else { if (window.MochiMatch) window.MochiMatch.open(); }
  }

  // 🃏 모찌 짝맞추기 · 🔨 모찌 뿅망치 — 열고 닫을 때 본판 게임 일시정지/재개 (js/match.js·js/whack.js 가 mochi:match·mochi:whack 이벤트를 보낸다)
  function onMatchEvent(e) {
    matchOpen = !!(e && e.detail && e.detail.open);
    if (matchOpen) {
      dragging = false;
      pointerId = null;
      if (modalOpenId) closeModal();
      if (miniOpen) closeMiniModal();
      if (clearCardShown || (els.clearCard && els.clearCard.classList.contains('show'))) hideClearCard(false);
      if (Snd && Snd.unlock) Snd.unlock();
    }
    refreshShakeUI();
  }
  function noteSpecial() {
    totals.specials = (totals.specials || 0) + 1;
    dailyEvent('specials', 1);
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
    refreshShakeUI();
    refreshMiniModal();
    refreshMiniBtn();
    refreshReviewTexts();
    if (updateOpen) refreshUpdateGuideTexts();
    refreshMuteBtn();
    refreshBgmBtn();
    if (els.goMaxName && maxLevel > 0) els.goMaxName.textContent = catName(maxLevel);
    if (els.goStage) els.goStage.textContent = mode === 'ta' ? ('⏱ ' + tr('taHudName') + ' · ' + tr('modeTA')) : (tr('stageWord') + ' ' + activeStage() + ' · ' + stageName(activeStage()));
    if (els.goTitle) els.goTitle.textContent = tr(resultTitleKey || 'gameover');
    if (els.shareBtn) els.shareBtn.textContent = tr('goShare');
    refreshDopaUI();
    refreshMissionUI();
    refreshEquipBadge();
    if (modalOpenId === 'dex') renderDexModal();
    if (modalOpenId === 'daily') renderDailyModal();
    if (clearCardInfo) paintClearCard();
    if (albumOpen) paintAlbumView();
    if (window.MochiMatch && window.MochiMatch.refreshLang) window.MochiMatch.refreshLang();
    if (window.MochiWhack && window.MochiWhack.refreshLang) window.MochiWhack.refreshLang();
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
    if (els.nextImg) els.nextImg.alt = pickName(nextPick);
  }

  function refreshDexTheme() {
    if (!els.dexStrip) return;
    var chips = els.dexStrip.children;
    for (var i = 0; i < chips.length; i++) {
      var lvl = i + 1;
      var img = chips[i].querySelector('img');
      if (img) img.src = pickSrc({ level: lvl, special: SPECIAL_NONE });
      chips[i].classList.toggle('on', discovered.has(lvl));
    }
    refreshDexTitles();
  }

  // 동물 테마 전환: 도감·다음 미리보기·현재 모찌를 새 세트로 바꾼다 (스테이지마다 7테마 자동 순환)
  function setAnimalTheme(themeId, opts) {
    opts = opts || {};
    if (!ANIMAL_THEMES[themeId]) themeId = 'cat';
    var changed = themeId !== currentTheme;
    currentTheme = themeId;
    if (Snd && Snd.mainBgmTheme) Snd.mainBgmTheme(currentTheme);   // 🎵 테마가 바뀌면 그 테마 전용 BGM 으로 즉시 전환
    unlockTheme(themeId, true);
    if (changed && !opts.keepDiscovered) {
      discovered.clear();
      resetDex();
    }
    if (els.app) els.app.setAttribute('data-animal', currentTheme);
    refreshDexTheme();
    if (changed && !opts.silent) {
      currentPick = randomSpawnPick();
      nextPick = randomSpawnPick();
      heldAppearT = time;
      if (geo) aimX = clampAim(aimX, currentPick);
    }
    updateHud();
    if (modalOpenId === 'dex') renderDexModal();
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
  function heldY(pick) {
    var vr = pickRadius(pick);
    var c = geo.oy - 7 * geo.base - vr;
    return Math.max(vr * 0.94 + 2, c);
  }
  function clampAim(x, pick) {
    var vr = pickRadius(pick);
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
    var opts = { isStatic: true, friction: WALL_FRICTION, frictionStatic: 0.5, restitution: WALL_RESTITUTION, label: 'wall' };
    var midY = (geo.y0 + geo.y1) / 2;
    var tall = geo.innerH + 500;
    walls.push(M.Bodies.rectangle(geo.x0 - t / 2, midY, t, tall, opts));
    walls.push(M.Bodies.rectangle(geo.x1 + t / 2, midY, t, tall, opts));
    walls.push(M.Bodies.rectangle((geo.x0 + geo.x1) / 2, geo.y1 + t / 2, geo.innerW + 400, t, opts));
    for (var j = 0; j < walls.length; j++) M.Composite.add(world, walls[j]);
  }

  /* 🍡 "한 번 톡 튕겨 기우뚱" — 진짜 낙하·충돌(상대 속도 rel ≥ 2.2)일 때만 아주 약한 회전 토크를 1회.
     모찌가 제자리에서 헛돌거나 400° 팽이처럼 도는 현상은 0 — 최대 각속도 SPIN_MAX(0.10 rad/step),
     누적 각도 SPIN_ANGLE_CAP(≈49°)을 넘지 않고, 매 스텝 지수 감쇠로 1.5초 안에 완전히 멈춘다.
     (약한 접촉·밀림·jitter에는 토크가 아예 걸리지 않는다. 쿨 젤리 중엔 8%만.) */
  function spinBody(cat, body, w) {
    if (!cat || !body || !w) return;
    if (time - (cat._lastSpinAt == null ? -99 : cat._lastSpinAt) < SPIN_COOLDOWN) return;   // 쿨타임 — 충돌 1회당 한 번만
    if (cat.level >= LEVELS - 1) w *= 0.45;                                                 // Lv10·Lv11 대왕은 더 묵직하게
    var budget = cat._spinBudget == null ? SPIN_ANGLE_CAP : cat._spinBudget;
    var cap = SPIN_MAX * clamp(budget / 0.22, 0.12, 1);                                     // 남은 기우뚱 예산만큼만
    var nv = clamp((body.angularVelocity || 0) + w, -cap, cap);
    cat._lastSpinAt = time;
    M.Body.setAngularVelocity(body, nv);
  }

  function applyCollisionSpin(ca, cb, ba, bb, rel) {
    if (!geo || rel < SPIN_REL_MIN) return;                    // 진짜 낙하·충돌 충격만 (약한 접촉·jitter 0)
    var strength = clamp((rel - SPIN_REL_MIN) / 5, 0.12, 1);   // rel 2.2 → 0.12 · 7.2 이상 → 1 (떨어질수록 많이 기우뚱)
    var dx = bb.position.x - ba.position.x;
    var dy = bb.position.y - ba.position.y;
    var dist = Math.max(1, Math.sqrt(dx * dx + dy * dy));
    var nx = dx / dist, ny = dy / dist;                       // A → B 충돌 법선
    var va = ba.velocity, vb = bb.velocity;
    var rvx = vb.x - va.x, rvy = vb.y - va.y;
    var tanV = rvx * (-ny) + rvy * nx;                        // 접선 방향 상대 속도
    if (ca && !ca.consumed && cb && !cb.consumed) {
      var rSum = Math.max(8, (ba.circleRadius || 12) + (bb.circleRadius || 12));
      var offset = clamp(dx / rSum, -1, 1);                   // 상대 가로 위치 — 어깨에 비스듬히 맞은 정도
      var wA = clamp((-offset) * 1.0 + clamp(tanV / 6, -1, 1) * 0.35, -1, 1) * strength * SPIN_MAX;
      var wB = -wA;                                           // 맞물린 두 모찌는 반대로 살짝 기운다
      if (ca._chilled) wA *= 0.08;
      if (cb._chilled) wB *= 0.08;
      spinBody(ca, ba, wA);
      spinBody(cb, bb, wB);
    } else if (ca || cb) {
      var cat = ca || cb, body = ca ? ba : bb, other = ca ? bb : ba;
      if (cat._chilled) return;
      var wi = walls.indexOf(other);
      var r = Math.max(8, body.circleRadius || 12);
      var v = body.velocity;
      var spin = 0;
      if (wi === 2) spin = clamp((v.x / r) * 0.8, -1, 1);       // 바닥 — 떨어져 온 가로 방향으로 살짝 기우뚱
      else if (wi === 0) spin = clamp((v.y / r) * 0.8, -1, 1);  // 왼쪽 벽
      else if (wi === 1) spin = clamp(-(v.y / r) * 0.8, -1, 1); // 오른쪽 벽
      if (spin) spinBody(cat, body, spin * strength * SPIN_MAX);
    }
  }

  /* 매 물리 스텝: 각속도 지수 감쇠(시상수 SPIN_TAU) + 누적 각도 예산 소진 시 브레이크 + 거의 멈춘 모찌 정지 스냅 */
  function dampCatRotation(dt) {
    var decay = Math.exp(-dt / SPIN_TAU);
    for (var i = 0; i < cats.length; i++) {
      var c = cats[i];
      if (c.consumed) continue;
      var b = c.body;
      if (!b || b.isStatic) continue;
      if (c._spinBudget == null) c._spinBudget = SPIN_ANGLE_CAP;
      var da = b.angle - b.anglePrev;                         // 이번 스텝 실제로 돈 각도(rad)
      if (da) c._spinBudget = Math.max(0, c._spinBudget - Math.abs(da));
      var av = b.angularVelocity || 0;
      if (!av) continue;
      var brake = clamp(c._spinBudget / 0.12, 0, 1);          // 예산이 바닥나면 부드럽게 멈춤
      av *= brake * decay;
      if (Math.abs(av) > SPIN_MAX) av = av > 0 ? SPIN_MAX : -SPIN_MAX;
      if (Math.abs(av) < 0.0022 && b.speed < 0.45) av = 0;    // 거의 멈춘 모찌는 깔끔하게 정지 스냅
      if (Math.abs(av) < 0.0004) av = 0;
      if (av !== b.angularVelocity) M.Body.setAngularVelocity(b, av);
    }
  }

  function onCollisionStart(evt) {
    var pairs = evt.pairs || [];
    for (var i = 0; i < pairs.length; i++) {
      var p = pairs[i];
      var ba = p.bodyA, bb = p.bodyB;
      var ca = catByBody.get(ba.id), cb = catByBody.get(bb.id);
      // 💣 젤리 폭탄 — 바닥·다른 모찌에 닿으면 도화선 점화 (0.8초 뒤 펑!!)
      if (ca && !ca.consumed && ca.special === SPECIAL_BOMB) armBomb(ca);
      if (cb && !cb.consumed && cb.special === SPECIAL_BOMB) armBomb(cb);
      // 🧲 자석 모찌 — 무언가에 닿는 순간 자기장 파동으로 짝꿍 모찌를 끌어당긴다
      if (ca && !ca.consumed && ca.special === SPECIAL_MAGNET) fireMagnet(ca);
      if (cb && !cb.consumed && cb.special === SPECIAL_MAGNET) fireMagnet(cb);
      // ✨ 피버 별 모찌 — 닿으면 15초간 합체 점수 ×2 FEVER!
      if (ca && !ca.consumed && ca.special === SPECIAL_STAR) triggerFever(ca);
      if (cb && !cb.consumed && cb.special === SPECIAL_STAR) triggerFever(cb);
      // 🔨 거대 황금 뿅망치 — 바닥·벽·다른 모찌에 닿으면 휘익! 쿵!! (두 줄 폭발)
      if (ca && !ca.consumed && ca.special === SPECIAL_HAMMER) triggerBigHammer(ca, cb && !cb.consumed ? cb : null, p);
      if (cb && !cb.consumed && cb.special === SPECIAL_HAMMER) triggerBigHammer(cb, ca && !ca.consumed ? ca : null, p);
      if (ca && ca.consumed) ca = null;
      if (cb && cb.consumed) cb = null;
      if (!ca && !cb) continue;
      var va = ba.velocity, vb = bb.velocity;
      var rel = Math.sqrt((va.x - vb.x) * (va.x - vb.x) + (va.y - vb.y) * (va.y - vb.y));
      if (rel < 0.5) continue;
      var imp = Math.min(rel, 13);
      // 착지 찌그러짐(squash & stretch) — 쿨 젤리 중에는 차분하게 최소화
      if (ca && !ca.consumed) ca.sq.v += imp * (ca._chilled ? 0.1 : 0.5);
      if (cb && !cb.consumed) cb.sq.v += imp * (cb._chilled ? 0.1 : 0.5);
      // ✨ 드롭된 모찌의 첫 착지 — 미세한 스쿼시 바운스 + 착지 먼지
      if (ca && !ca.consumed && ca._dropped && !ca._landed && rel > 0.9) {
        ca._landed = true;
        ca.sq.v += Math.min(2.6, imp * 0.34);
        fxDust(ca.body.position.x, ca.body.position.y + ca.vr * 0.55, 4, ca.vr);
      }
      if (cb && !cb.consumed && cb._dropped && !cb._landed && rel > 0.9) {
        cb._landed = true;
        cb.sq.v += Math.min(2.6, imp * 0.34);
        fxDust(cb.body.position.x, cb.body.position.y + cb.vr * 0.55, 4, cb.vr);
      }
      // 🍡 부딪힌 순간 진짜 구름 회전 (법선·상대 가로 위치 비례)
      if (ca && ca.consumed) ca = null;
      if (cb && cb.consumed) cb = null;
      if (ca || cb) applyCollisionSpin(ca, cb, ba, bb, rel);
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
    var special = opts.special || SPECIAL_NONE;
    var sizeLevel = special ? SPECIAL_SIZE[special] : level;
    var pr = physRadius(sizeLevel), vr = visualRadius(sizeLevel);
    // 🍡 데구르르 뒹구는 떡고양이 — 낮은 마찰(0.06~0.14)로 어깨·벽에 닿으면 톡 굴러 떨어지고, 쫀득한 젤리 반발(0.18~0.28)
    // 🍡 "한 번 튕겨 기우뚱" — 적당한 마찰(0.35~0.45)·부드러운 반발(0.14~0.22)로 미끄러지지 않고 뎅그르 눕는다
    var body = M.Bodies.circle(x, y, pr, {
      restitution: rand(CAT_REST_MIN, CAT_REST_MAX),
      friction: rand(CAT_FRICTION_MIN, CAT_FRICTION_MAX),
      frictionStatic: 0.5,
      frictionAir: CAT_AIR_DRAG,
      density: 0.001,
      slop: 0.02,
      label: 'cat'
    });
    if (opts.vy != null || opts.vx != null) {
      M.Body.setVelocity(body, { x: opts.vx || 0, y: opts.vy || 0 });
    }
    M.Composite.add(world, body);
    var cat = {
      body: body, level: special ? 0 : level, special: special, pr: pr, vr: vr,
      img: special ? (SPECIAL_SPRITES[special] || null) : currentSprite(level),
      born: time,
      popStart: opts.pop ? time : -10,
      consumed: false,
      phase: Math.random() * TAU,
      sq: { s: opts.pop ? -0.26 : 0, v: 0 },
      fuseStarted: false, fuseAt: 0, fuseEnd: 0, fuseDur: BOMB_FUSE_TIME,
      _chilled: false, _chillOrig: null, _lastSpinAt: -99, _spinBudget: SPIN_ANGLE_CAP
    };
    cats.push(cat);
    catByBody.set(body.id, cat);
    if (chillActive()) applyChillToCat(cat);   // ❄️ 쿨 젤리 효과 중 떨어진 모찌도 함께 차분히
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

  // 스폰 뽑기: 단계에 따라 6종 스페셜(🌈💣🧲✨🔨❄️)이 섞이고, 나머지는 Lv1~5
  function randomSpawnPick() {
    if (forcedSpawn) return { level: 0, special: forcedSpawn };
    var cfg = specialConfig(activeStage());
    var r = Math.random();
    if (cfg.rainbowChance > 0 && r < cfg.rainbowChance) return { level: 0, special: SPECIAL_RAINBOW };
    r -= cfg.rainbowChance;
    if (cfg.bombChance > 0 && r < cfg.bombChance) return { level: 0, special: SPECIAL_BOMB };
    r -= cfg.bombChance;
    if (cfg.magnetChance > 0 && r < cfg.magnetChance) return { level: 0, special: SPECIAL_MAGNET };
    r -= cfg.magnetChance;
    if (cfg.starChance > 0 && r < cfg.starChance) return { level: 0, special: SPECIAL_STAR };
    r -= cfg.starChance;
    if (cfg.hammerChance > 0 && r < cfg.hammerChance) return { level: 0, special: SPECIAL_HAMMER };
    r -= cfg.hammerChance;
    if (cfg.iceChance > 0 && r < cfg.iceChance) return { level: 0, special: SPECIAL_ICE };
    return { level: randomSpawnLevel(), special: SPECIAL_NONE };
  }

  function discover(level) {
    if (!level || level < 1 || level > LEVELS) return;
    var fresh = !discovered.has(level);
    if (fresh) {
      discovered.add(level);
      var chip = els.dexStrip && els.dexStrip.children[level - 1];
      if (chip) chip.classList.add('on');
      if (level >= 2 && Snd) Snd.unlockCat();
    }
    if (level > maxLevel) maxLevel = level;
    // ③ 영구 컬렉션(테마별 도감) — 한 번 모은 모찌는 테마가 바뀌어도 남는다
    collectAdd(currentTheme, level);
    if (level > (totals.maxLevel || 0)) totals.maxLevel = level;
    if (level >= LEVELS) totals.grand = (totals.grand || 0) + 1;
    if (level >= 7) dailyEvent('lv7', level, true);
    checkTitles();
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
    if (miniOpen) closeMiniModal();
    pendingDrops = [];
    removeAllCats();
    particles = [];
    floaters = [];
    score = 0; combo = 0; comboTimer = 0; lastMergeAt = -99;
    mergesCount = 0; dropsCount = 0; maxLevel = 0;
    specialStats = {
      spawned: 0, rainbowMerges: 0, jokerDuo: 0, kingEvolve: 0, bombExplosions: 0, bombKills: 0, bombProtected: 0, specialBonus: 0,
      magnetPulls: 0, magnetPairs: 0, feverTriggers: 0, feverMerges: 0, hammerBonks: 0, hammerBigs: 0, hammerJumpTotal: 0, hammerKills: 0, hammerProtected: 0, chillTriggers: 0
    };
    feverUntil = 0; feverCount = 0; chillUntil = 0; chillCount = 0; feverDustAcc = 0;
    taLeft = TA_DURATION; taEnding = false; runFeverExplosions = 0; runMaxCombo = 0;
    resultTitleKey = 'gameover';
    if (els.feverBurst) els.feverBurst.classList.remove('show');
    if (els.missionPop) els.missionPop.classList.remove('show');
    if (els.app) els.app.classList.remove('ta-low');
    hammerFx = []; hammerPending = []; lastHammer = null;
    shakeDangerFreeUntil = 0;
    magnetLocks = [];
    hitstopUntil = 0; comboGlow = 0; comboBannerInfo = { n: 0, text: '', tier: -1 }; auraInfo = { kind: '', at: 0 };
    if (els.comboBanner) els.comboBanner.classList.remove('show');
    if (els.stageAura) els.stageAura.classList.remove('show', 'gold', 'ice');
    if (els.stageRibbon) els.stageRibbon.classList.remove('show');
    hideClearCard(false);
    stage = forcedStage || 1;
    initMission(stage);
    stageClearLock = false; stageClearTimer = 0; clearQueue = []; clearBonusTotal = 0;
    grandMaster = (stage >= STAGE_COUNT) && false;
    shakesLeft = SHAKE_FREE_PER_RUN; shakesTotal = 0; shakeCooldown = 0; shakeAnimT = 0; shakePulses = 0; shakeSide = 1; shakeDir = -1;
    shakeDiag = { dir: -1, pulses: [], maxVX: 0, maxVY: 0, maxVYUp: 0, maxVYDown: 0, maxSpeed: 0, escapes: 0, maxPen: 0, maxPenX: 0, maxPenY: 0 };
    stopBoardShakeX();
    shakeStats = { motion: 0, button: 0, ads: 0, adShakes: 0 };
    motionReadyAt = 0; lastMotionT = 0; lastMotionX = null; motionLastDelta = 0; motionLastDx = 0; motionDir = 0; lastMotionDir = 0;
    requestMotionPermission();                 // iOS 13+ : 시작하기 탭(사용자 제스처)에서 조용히 권한 요청
    stageBannerUntil = 0;
    if (els.stageBanner) els.stageBanner.classList.remove('show');
    setStageBg(activeStage(), true);
    buildAmbient();
    refreshShakeUI();
    discovered.clear();
    resetDex();
    dangerTimer = 0; dangerActive = false;
    shakeTime = 0;
    runStartTime = time; reviewAtTime = 0;      // ⭐ 리뷰 팝업: 이번 판 플레이 시간 기준 + 이전 예약 정리
    cooldown = 0.12;
    dragging = false; pointerId = null;
    setAnimalTheme(animalThemeForStage(activeStage()), { silent: true, keepDiscovered: true });
    mainBgmFeverOn = false;
    if (Snd && Snd.mainBgmFever) Snd.mainBgmFever(false);
    if (Snd) Snd.bgmGameStart();            // 🎵 현재 테마 전용 BGM 시작 (게임오버 딕 해제)
    currentPick = randomSpawnPick();
    nextPick = randomSpawnPick();
    heldAppearT = time;
    aimX = clampAim((geo.x0 + geo.x1) / 2, currentPick);
    state = 'playing';
    refreshShakeUI();
    // ④ 오늘의 도전 — 플레이 수 · 테마 도전
    totals.plays = (totals.plays || 0) + 1;
    saveTotals();
    dailyEvent('plays', 1);
    if (currentTheme === 'dog' || currentTheme === 'bunny') dailyEvent('themeDogRabbit', 1);
    refreshDopaUI();
    refreshMissionUI();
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
    var pick = currentPick;
    var x = clampAim(aimX, pick);
    var y = heldY(pick);
    var c = addCat(pick.level, x, y, { special: pick.special });
    c._dropped = true; c._landed = false; c._trailAt = 0;     // ✨ 낙하 트레일 + 착지 스쿼시 바운스
    M.Body.setVelocity(c.body, { x: 0, y: 1.4 });
    // 기본 낙하는 똑바로 — 회전은 부딪히는 순간(onCollisionStart) 진짜 물리로 시작된다
    M.Body.setAngularVelocity(c.body, 0);
    if (pick.special) specialStats.spawned++;
    else discover(pick.level);
    dropsCount++;
    currentPick = nextPick;
    nextPick = randomSpawnPick();
    heldAppearT = time;
    aimX = clampAim(aimX, currentPick);
    cooldown = DROP_COOLDOWN;
    if (Snd) Snd.pop();
    vibrate(12);                                               // 가벼운 드롭 햅틱
    if (hintVisible) hideHint();
    hintDismissed = true;
    updateHud();
    return true;
  }

  function addScore(pts) {
    score += pts;
    if (state === 'playing' && !stageClearLock) {
      dailyEvent(mode === 'ta' ? 'taScore' : 'classicScore', Math.round(score), true);
      missionOnScore();
    }
    syncStage();
    updateHud();
  }

  function updateHud(bump) {
    if (!els.score) return;
    els.score.textContent = fmt(score);
    els.best.textContent = fmt(Math.max(bestForMode(), score));
    if (els.coverBest) els.coverBest.textContent = fmt(Math.max(best, score));
    els.nextImg.src = pickSrc(nextPick);
    els.nextImg.alt = pickName(nextPick);
    if (els.nextOrb) {
      var sp = nextPick.special;
      els.nextOrb.classList.toggle('special', !!sp);
      for (var sk in SPECIAL_KINDS) if (SPECIAL_KINDS.hasOwnProperty(sk)) els.nextOrb.classList.remove('special-' + SPECIAL_KINDS[sk]);
      if (sp) els.nextOrb.classList.add('special-' + (SPECIAL_KINDS[sp] || 'rainbow'));
      els.nextOrb.setAttribute('data-special', sp ? SPECIAL_KINDS[sp] : '');
    }
    els.dexCount.textContent = state === 'title' ? String(LEVELS) : String(discovered.size);
    refreshStageUI();
    if (bump) {
      els.score.classList.remove('bump');
      void els.score.offsetWidth;
      els.score.classList.add('bump');
    }
  }

  /* ============================================================
     STAGES — 20 tiers · 10,000 + (n-1)×5,000 targets
     5 base views + per-stage tint overlay & ambient particles
     stage clear = mochi pop explosion + bonus + banner + crossfade
     ============================================================ */
  function refreshStageUI() {
    if (!els.stageRow) return;
    // ⏱ 2분 타임어택: 상단 스테이지 바가 120초 카운트다운·게이지로 바뀐다
    if (mode === 'ta') {
      var sec = Math.max(0, taLeft);
      els.stageRow.setAttribute('data-stage', 'ta');
      els.stageRow.style.setProperty('--stage-a', '#ff9d8a');
      els.stageRow.style.setProperty('--stage-b', '#ef5f5f');
      if (els.scoreCard) els.scoreCard.setAttribute('data-stage', 'ta');
      if (els.app) els.app.setAttribute('data-stage', 'ta');
      if (els.stageBadge) {
        els.stageBadge.textContent = '⏱ ' + tr('modeTA');
        els.stageBadge.setAttribute('data-stage', 'ta');
        els.stageBadge.setAttribute('aria-label', tr('taHudName'));
      }
      if (els.stageName) els.stageName.textContent = tr('taHudName');
      if (els.stageFill) els.stageFill.style.width = (clamp(sec / TA_DURATION, 0, 1) * 100).toFixed(1) + '%';
      if (els.stageCount) els.stageCount.textContent = fmtTaTime(sec);
      return;
    }
    var s = activeStage();
    var def = stageDef(s);
    var target = stageTargetOf(s);
    var base = forcedStage ? 0 : (STAGE_CUM[s - 1] || 0);
    var clearedAll = (s >= STAGE_COUNT) && score >= STAGE_CUM[STAGE_COUNT] && !forcedStage;
    var ratio, countTxt;
    if (clearedAll) {
      ratio = 1;
      countTxt = tr('stageMax');
    } else {
      var prog = clamp(score - base, 0, target);
      ratio = prog / target;
      countTxt = fmt(prog) + ' / ' + fmt(target);
    }
    els.stageRow.setAttribute('data-stage', String(s));
    els.stageRow.style.setProperty('--stage-a', def.a);
    els.stageRow.style.setProperty('--stage-b', def.b);
    if (els.scoreCard) els.scoreCard.setAttribute('data-stage', String(s));
    if (els.app) els.app.setAttribute('data-stage', String(s));
    if (els.stageBadge) {
      els.stageBadge.textContent = tr('stageWord') + ' ' + s;
      els.stageBadge.setAttribute('data-stage', String(s));
      els.stageBadge.setAttribute('aria-label', tr('stageWord') + ' ' + s + ' · ' + stageName(s));
    }
    if (els.stageName) els.stageName.textContent = stageName(s);
    if (els.stageFill) els.stageFill.style.width = (ratio * 100).toFixed(1) + '%';
    if (els.stageCount) els.stageCount.textContent = countTxt;
  }

  /* ✨ 스테이지 구간별 파스텔 무드 그라데이션 — 아침 베이커리 → 딸기 노을 → 라벤더 별밤 → 골드 파티 → 무지개 축제 */
  function stageMoodGradient(s) {
    var grp = Math.floor((clamp(s, 1, STAGE_COUNT) - 1) / 4);
    switch (grp) {
      case 0: return 'radial-gradient(ellipse at 50% 0%, rgba(255,236,190,.30) 0%, rgba(255,236,190,0) 64%)';
      case 1: return 'linear-gradient(160deg, rgba(255,150,170,.24) 0%, rgba(255,186,125,.15) 46%, rgba(255,120,160,0) 84%)';
      case 2: return 'linear-gradient(180deg, rgba(176,146,255,.28) 0%, rgba(124,156,255,.14) 52%, rgba(64,44,150,.10) 100%)';
      case 3: return 'radial-gradient(ellipse at 22% 10%, rgba(255,230,130,.32) 0%, rgba(255,210,120,0) 56%), radial-gradient(ellipse at 82% 18%, rgba(255,190,120,.24) 0%, rgba(255,190,120,0) 56%)';
      default: return 'linear-gradient(135deg, rgba(255,150,190,.22) 0%, rgba(255,222,130,.18) 25%, rgba(150,230,180,.18) 50%, rgba(150,200,255,.20) 74%, rgba(200,160,255,.22) 100%)';
    }
  }
  function stageBgImage(s) {
    var def = stageDef(s);
    return stageMoodGradient(s) + ', ' + def.tint + ', url("' + BG_SRC[def.base] + '")';
  }

  function setStageBg(s, instant) {
    if (bgLayers.length < 2 || !s) return;
    if (s === bgShownStage) return;
    var nextIdx = 1 - bgActive;
    var next = bgLayers[nextIdx], cur = bgLayers[bgActive];
    next.style.backgroundImage = stageBgImage(s);
    if (instant) next.style.transition = 'none';
    void next.offsetWidth;
    next.classList.add('on');
    cur.classList.remove('on');
    if (instant) {
      requestAnimationFrame(function () { next.style.transition = ''; });
    }
    bgActive = nextIdx;
    bgShownStage = s;
  }

  /* ---------------- ambient atmosphere particles (canvas, non-gameplay) ---------------- */
  function buildAmbient() {
    ambient = [];
    var def = stageDef(activeStage());
    var n = def.ambN || 20;
    for (var i = 0; i < n; i++) {
      ambient.push({
        x: Math.random(), y: Math.random(),
        ph: Math.random() * TAU, sp: rand(0.55, 1.35), size: rand(0.7, 1.35),
        rot: rand(0, TAU), rotV: rand(-0.8, 0.8), depth: rand(0.45, 1),
        c: def.ambCols[i % def.ambCols.length]
      });
    }
  }

  function drawAmbient() {
    if (!ambient.length || !cw || !ch) return;
    var kind = stageDef(activeStage()).amb;
    var W = cw, H = ch;
    ctx.save();
    for (var i = 0; i < ambient.length; i++) {
      var p = ambient[i];
      var x, y, s = p.size;
      switch (kind) {
        case 'dust': {
          y = ((p.y - time * 0.018 * p.sp * p.depth) % 1 + 1) % 1;
          x = p.x + Math.sin(time * 0.35 + p.ph) * 0.02;
          ctx.globalAlpha = 0.30 + 0.28 * Math.sin(time * 0.9 + p.ph);
          ctx.fillStyle = p.c;
          ctx.beginPath(); ctx.arc(x * W, y * H, 1.6 * s, 0, TAU); ctx.fill();
          break;
        }
        case 'ember': {
          y = ((p.y - time * 0.03 * p.sp * p.depth) % 1 + 1) % 1;
          x = p.x + Math.sin(time * 0.6 + p.ph) * 0.018;
          ctx.globalAlpha = 0.28 + 0.32 * Math.abs(Math.sin(time * 1.4 + p.ph));
          var eg = ctx.createRadialGradient(x * W, y * H, 0, x * W, y * H, 5 * s);
          eg.addColorStop(0, p.c); eg.addColorStop(1, 'rgba(255,170,80,0)');
          ctx.fillStyle = eg;
          ctx.beginPath(); ctx.arc(x * W, y * H, 5 * s, 0, TAU); ctx.fill();
          break;
        }
        case 'star': {
          y = p.y + Math.sin(time * 0.12 + p.ph) * 0.008;
          x = p.x + Math.cos(time * 0.1 + p.ph) * 0.006;
          ctx.globalAlpha = 0.25 + 0.6 * Math.pow(Math.abs(Math.sin(time * (0.8 + p.depth) + p.ph)), 2);
          ctx.fillStyle = p.c;
          ctx.save(); ctx.translate(x * W, y * H); ctx.rotate(p.rot + time * 0.15);
          starPath(ctx, (2.2 + 2.4 * p.depth) * s); ctx.fill();
          ctx.restore();
          break;
        }
        case 'petal': {
          y = (p.y + time * 0.032 * p.sp * p.depth) % 1;
          x = p.x + Math.sin(time * 0.5 + p.ph) * 0.035;
          ctx.globalAlpha = 0.62;
          ctx.fillStyle = p.c;
          ctx.save(); ctx.translate(x * W, y * H); ctx.rotate(p.rot + time * p.rotV);
          ctx.beginPath(); ctx.ellipse(0, 0, 5.5 * s, 2.6 * s, 0, 0, TAU); ctx.fill();
          ctx.restore();
          break;
        }
        case 'gold': {
          y = (p.y + time * 0.022 * p.sp * p.depth) % 1;
          x = p.x + Math.sin(time * 0.4 + p.ph) * 0.02;
          ctx.globalAlpha = 0.25 + 0.6 * Math.pow(Math.abs(Math.sin(time * 1.3 + p.ph)), 3);
          ctx.fillStyle = p.c;
          ctx.save(); ctx.translate(x * W, y * H); ctx.rotate(time * 0.3 + p.rot);
          starPath(ctx, (1.8 + 2.2 * p.depth) * s); ctx.fill();
          ctx.restore();
          break;
        }
        case 'bubble': {
          y = ((p.y - time * 0.04 * p.sp * p.depth) % 1 + 1) % 1;
          x = p.x + Math.sin(time * 0.7 + p.ph) * 0.02;
          var br = (3 + 5 * p.depth) * s;
          ctx.globalAlpha = 0.5;
          ctx.strokeStyle = p.c; ctx.lineWidth = 1.2;
          ctx.beginPath(); ctx.arc(x * W, y * H, br, 0, TAU); ctx.stroke();
          ctx.globalAlpha = 0.22; ctx.fillStyle = p.c;
          ctx.beginPath(); ctx.arc(x * W, y * H, br, 0, TAU); ctx.fill();
          break;
        }
        case 'leaf': {
          y = (p.y + time * 0.036 * p.sp * p.depth) % 1;
          x = p.x + Math.sin(time * 0.45 + p.ph) * 0.04;
          ctx.globalAlpha = 0.65;
          ctx.fillStyle = p.c;
          ctx.save(); ctx.translate(x * W, y * H); ctx.rotate(p.rot + time * p.rotV * 1.3);
          ctx.beginPath(); ctx.ellipse(0, 0, 6 * s, 2.8 * s, 0, 0, TAU); ctx.fill();
          ctx.restore();
          break;
        }
        case 'firefly': {
          x = p.x + Math.sin(time * 0.28 * p.sp + p.ph) * 0.05;
          y = p.y + Math.cos(time * 0.22 * p.sp + p.ph * 1.7) * 0.04;
          ctx.globalAlpha = 0.12 + 0.65 * Math.pow(Math.abs(Math.sin(time * 1.1 + p.ph)), 2);
          var fg = ctx.createRadialGradient(x * W, y * H, 0, x * W, y * H, 7 * s);
          fg.addColorStop(0, p.c); fg.addColorStop(0.35, p.c); fg.addColorStop(1, 'rgba(255,255,200,0)');
          ctx.fillStyle = fg;
          ctx.beginPath(); ctx.arc(x * W, y * H, 7 * s, 0, TAU); ctx.fill();
          break;
        }
        case 'snow': {
          y = (p.y + time * 0.045 * p.sp * p.depth) % 1;
          x = p.x + Math.sin(time * 0.6 + p.ph) * 0.03;
          ctx.globalAlpha = 0.55 + 0.3 * Math.sin(time + p.ph);
          ctx.fillStyle = p.c;
          ctx.beginPath(); ctx.arc(x * W, y * H, (1.8 + 2.4 * p.depth) * s, 0, TAU); ctx.fill();
          break;
        }
        case 'cloud': {
          x = ((p.x + time * 0.012 * p.sp) % 1.3) - 0.15;
          y = p.y + Math.sin(time * 0.1 + p.ph) * 0.01;
          ctx.globalAlpha = 0.22;
          var cg = ctx.createRadialGradient(x * W, y * H, 0, x * W, y * H, 70 * s * p.depth);
          cg.addColorStop(0, p.c); cg.addColorStop(1, 'rgba(255,255,255,0)');
          ctx.fillStyle = cg;
          ctx.beginPath(); ctx.ellipse(x * W, y * H, 90 * s * p.depth, 42 * s * p.depth, 0, 0, TAU); ctx.fill();
          break;
        }
        case 'diamond':
        default: {
          y = (p.y + time * 0.016 * p.sp * p.depth) % 1;
          x = p.x + Math.sin(time * 0.4 + p.ph) * 0.015;
          ctx.globalAlpha = 0.2 + 0.75 * Math.pow(Math.abs(Math.sin(time * 1.7 + p.ph)), 4);
          ctx.fillStyle = p.c;
          ctx.save(); ctx.translate(x * W, y * H); ctx.rotate(time * 0.5 + p.rot);
          starPath(ctx, (2.4 + 3.2 * p.depth) * s); ctx.fill();
          ctx.restore();
          break;
        }
      }
    }
    ctx.restore();
  }

  /* ---------------- stage-up celebration ---------------- */
  function unlockNoticeFor(ns) {
    if (ns === 2) return tr('unlock2');
    if (ns === 3) return tr('unlock3');
    if (ns === 4) return tr('unlock4');
    if (ns === 5) return tr('unlock5');
    if (ns === 6) return tr('unlock6');
    if (ns === 7) return tr('unlock7');
    if (ns === 10) return tr('up10');
    if (ns === 15) return tr('up15');
    if (ns === 20) return tr('up20');
    return '';
  }
  function themeNoticeFor(themeId) {
    var k = 'themeNotice_' + themeId;
    var s = tr(k);
    return s !== k ? s : (themeObj(themeId).emoji + ' ' + tr(themeObj(themeId).nameKey));
  }
  function showStageBanner(ns, isFinal, themeChanged) {
    if (!els.stageBanner) return;
    els.stageBannerKicker.textContent = isFinal ? 'GRAND MASTER!' : (tr('stageWord') + ' ' + ns + '!');
    els.stageBannerName.textContent = isFinal ? tr('grandMasterName') : stageName(ns);
    // STAGE 3부터 낙하 가이드라인 OFF — 전환 배너에 한 줄 힌트
    if (els.stageBannerGuide) {
      var gt = (ns === 3) ? tr('guideOff') : '';
      els.stageBannerGuide.classList.remove('show');
      els.stageBannerGuide.textContent = gt;
      if (gt) { void els.stageBannerGuide.offsetWidth; els.stageBannerGuide.classList.add('show'); }
    }
    // 동물 테마 전환 알림 (예: 🐶 강아지 11종 등장!)
    if (els.stageBannerTheme) {
      var tn = themeChanged ? themeNoticeFor(currentTheme) : '';
      els.stageBannerTheme.classList.remove('show');
      els.stageBannerTheme.textContent = tn;
      els.stageBannerTheme.setAttribute('data-animal', currentTheme);
      if (tn) { void els.stageBannerTheme.offsetWidth; els.stageBannerTheme.classList.add('show'); }
    }
    // 스페셜 해금/강화 알림 한 줄 (NEW! 🌈 무지개 모찌 등장! / UP! 💣 폭발 반경 강화!)
    if (els.stageBannerUnlock) {
      var notice = isFinal ? tr('up20') : unlockNoticeFor(ns);
      els.stageBannerUnlock.classList.remove('show');
      els.stageBannerUnlock.textContent = notice;
      els.stageBannerUnlock.setAttribute('data-kind', (ns >= 2 && ns <= 7) ? 'new' : 'up');
      if (notice) { void els.stageBannerUnlock.offsetWidth; els.stageBannerUnlock.classList.add('show'); }
    }
    els.stageBanner.setAttribute('data-stage', String(ns));
    els.stageBanner.classList.remove('show');
    void els.stageBanner.offsetWidth;
    els.stageBanner.classList.add('show');
    // 🎀 STAGE UP 리본 — 화면을 가로질러 휘리릭 지나가는 축하 띠 + 파티클 팡파레
    if (els.stageRibbon) {
      if (els.stageRibbonText) {
        els.stageRibbonText.textContent = isFinal ? '👑 GRAND MASTER! 👑' : ('🎉 ' + tr('stageWord') + ' ' + ns + ' UP! 🎉');
      }
      els.stageRibbon.classList.remove('show');
      void els.stageRibbon.offsetWidth;
      els.stageRibbon.classList.add('show');
    }
    stageBannerUntil = time + 2.7;
  }

  function fxStageBurst(stageN) {
    var g = geo;
    if (!g) return;
    var def = stageDef(stageN);
    var cols = [def.a, def.b, def.ambCols[0], def.ambCols[1 % def.ambCols.length], '#ffffff', '#fff4d0', '#ff8fb0', '#8fd3ff', '#ffe27a'];
    var cx = (g.x0 + g.x1) / 2;
    var topY = Math.max(30, g.y0 - 4 * g.base);
    // sparkling fountain + soft confetti rain from the top of the jar — purely visual
    fxSparkleBurst(cx, topY + 14, 30, 260);
    fxSparkleBurst(g.x0 + g.innerW * 0.22, topY + 34, 10, 170);
    fxSparkleBurst(g.x1 - g.innerW * 0.22, topY + 34, 10, 170);
    // 🎆 가운데 팡파레 불꽃 + 양쪽 스파클 폭죽
    fxSparklesAt(cx, g.y0 + g.innerH * 0.34, 26, 330, 0.02);
    fxSparklesAt(g.x0 + g.innerW * 0.25, g.y0 + g.innerH * 0.5, 12, 240, 0.1);
    fxSparklesAt(g.x1 - g.innerW * 0.25, g.y0 + g.innerH * 0.5, 12, 240, 0.16);
    var nConf = 40;
    for (var i = 0; i < nConf; i++) {
      particles.push({
        type: 'confetti',
        x: rand(g.x0 + 12, g.x1 - 12), y: topY + rand(-6, 46),
        vx: rand(-75, 75), vy: rand(30, 150),
        life: -rand(0, 0.36), max: rand(1.3, 2.2),
        w: rand(5, 9.5), h: rand(4, 6.5),
        color: pick(cols), rot: rand(0, TAU), vr: rand(-8, 8), grav: 185, seed: rand(0, 10)
      });
    }
  }

  function fxCrumbBurst(x, y, n, vr) {
    var cols = ['#fff3d6', '#ffe1b0', '#ffd0e0', '#ffc2d4', '#ffe27a', '#ffb3cc', '#f6e2c0'];
    for (var i = 0; i < n; i++) {
      var a = rand(-Math.PI, 0) + (Math.random() - 0.5) * 1.6;
      var sp = rand(90, 270 + vr * 2);
      particles.push({
        type: 'confetti',
        x: x + rand(-vr * 0.35, vr * 0.35), y: y + rand(-vr * 0.35, vr * 0.35),
        vx: Math.cos(a) * sp, vy: Math.sin(a) * sp - rand(20, 110),
        life: -rand(0, 0.05), max: rand(0.55, 1.0),
        w: rand(3.5, 7.5), h: rand(3, 6), color: pick(cols),
        rot: rand(0, TAU), vr: rand(-10, 10), grav: 420, seed: rand(0, 10)
      });
    }
  }

  function popClearCat(q) {
    var c = q.cat;
    if (!c || c.consumed) return;
    c.consumed = true;
    var x = c.body.position.x, y = c.body.position.y;
    M.Composite.remove(world, c.body);
    catByBody.delete(c.body.id);
    var idx = cats.indexOf(c);
    if (idx >= 0) cats.splice(idx, 1);
    // white light pop + crumbs + sparkles (crispy mochi "팡!")
    particles.push({ type: 'flash', x: x, y: y, life: 0, max: 0.34, size: c.vr * 2.9, color: '255,250,240' });
    particles.push({ type: 'ring', x: x, y: y, r0: c.vr * 0.5, r1: c.vr * 2.6, life: 0, max: 0.42, color: '255,246,210', width: 4 });
    fxSparkleBurst(x, y, 10, 190);
    fxCrumbBurst(x, y, 12, c.vr);
    fxDust(x, y, 4, c.vr);
    if (q.bonus > 0) {
      score += q.bonus;
      clearBonusTotal += q.bonus;
      addFloater(x, y - c.vr * 0.75, '+' + fmt(q.bonus), 'gold', 24, 1.35);
    }
    if (Snd && Snd.clearPop) Snd.clearPop(q.i);
    updateHud();
    onScorePulse();
  }

  function startStageClear(isFinal) {
    stageClearLock = true;
    var clearedStage = stage;
    var clearedTheme = currentTheme;      // 방금 클리어한 스테이지에서 플레이한 테마 (일러스트·앨범용)
    var nextStage = isFinal ? STAGE_COUNT : stage + 1;
    // cap: the pop bonus must not chain-clear the next stage (≤ 20% of the next target)
    var nextTarget = STAGE_TARGETS[nextStage - 1];
    var cap = Math.floor(nextTarget * CLEAR_BONUS_CAP_RATIO);
    var overflow = isFinal ? cap : Math.max(0, score - STAGE_CUM[stage]);
    var budget = isFinal ? 0 : Math.max(0, cap - overflow);
    var list = [];
    for (var i = 0; i < cats.length; i++) if (!cats[i].consumed) list.push(cats[i]);
    // pop from the bottom up so the wave rises through the jar
    list.sort(function (a, b) { return b.body.position.y - a.body.position.y; });
    var bases = [], sum = 0;
    for (var j = 0; j < list.length; j++) {
      var bb = CLEAR_BONUS[list[j].level - 1] || 20;
      bases.push(bb); sum += bb;
    }
    var scale = (sum > 0 && sum > budget) ? (budget / sum) : 1;
    clearQueue = [];
    for (var k = 0; k < list.length; k++) {
      clearQueue.push({
        cat: list[k], i: k,
        at: time + 0.14 + k * 0.06,
        bonus: Math.round(bases[k] * scale)
      });
    }
    clearBonusTotal = 0;
    // advance stage immediately: crossfade + banner + sparkles (pops follow over ~1s)
    stage = nextStage;
    if (isFinal) grandMaster = true;
    if (stage > maxStageEver) { maxStageEver = stage; lsSet(LS_MAXSTAGE, maxStageEver); }
    checkTitles();                        // 🏅 STAGE 도달 칭호
    shakesLeft += SHAKE_STAGE_BONUS;      // STAGE UP → 🐾 흔들기 +1 무료 충전
    // 🎨 스테이지마다 테마 자동 전환 (STAGE 2 🐶 → 3 🐰 → 4 🐻 → 5 🦊 → 6 🦕 → 7 🍰 → 8~ 순환)
    var newTheme = animalThemeForStage(stage);
    var themeChanged = newTheme !== currentTheme;
    if (themeChanged) setAnimalTheme(newTheme, {});
    initMission(stage);            // 🎁 새 스테이지 미션 시작
    setStageBg(stage, false);
    buildAmbient();
    showStageBanner(stage, isFinal, themeChanged);
    fxStageBurst(stage);
    // 🖼️ 클리어 앨범 해금 + 클리어한 테마의 귀여운 동물 일러스트 축하 카드 (🎉 STAGE CLEAR!)
    var clearNew = addClearAlbum(clearedTheme);
    showClearCard(clearedTheme, clearedStage, isFinal, clearNew);
    if (els.stageBadge) {
      els.stageBadge.classList.remove('pop');
      void els.stageBadge.offsetWidth;
      els.stageBadge.classList.add('pop');
    }
    if (Snd && Snd.stageUp) Snd.stageUp();
    if (isFinal && Snd && Snd.grand) Snd.grand();
    vibrate([18, 30, 18]);
    refreshStageUI();
    refreshShakeUI();
    var lastAt = clearQueue.length ? (0.14 + (clearQueue.length - 1) * 0.06) : 0.2;
    stageClearTimer = time + Math.max(1.15, lastAt + 0.9);
    scheduleReviewAfterStageClear(score, time - runStartTime);   // ⭐ 첫 스테이지 목표 클리어 → 클리어 카드 뒤 리뷰 팝업 (1회만)
  }

  function syncStage() {
    if (stageClearLock) { refreshStageUI(); return; }
    if (forcedStage) {
      // ?stage=N 미리보기: 0점부터 그 단계 목표만큼 쌓이면 실제 누적 점수 체계로 전환해 이어서 진행
      var ft = stageTargetOf(stage);
      if (score < ft) { refreshStageUI(); return; }
      var over = score - ft;
      var wasFinal = stage >= STAGE_COUNT;
      forcedStage = 0;
      score = (wasFinal ? STAGE_CUM[STAGE_COUNT] : STAGE_CUM[stage]) + over;
      if (wasFinal) startStageClear(true); else startStageClear(false);
      return;
    }
    if (stage >= STAGE_COUNT) {
      if (!grandMaster && score >= STAGE_CUM[STAGE_COUNT]) { startStageClear(true); return; }
    } else if (score >= STAGE_CUM[stage]) {
      startStageClear(false);
      return;
    }
    refreshStageUI();
  }

  /* ============================================================
     🐾 SHAKE SKILL — cat paw shakes the jar (Matter.js applyForce)
     ============================================================ */
  function adCapability() {
    try { return (window.MochiAds && typeof window.MochiAds.capability === 'function') ? window.MochiAds.capability() : 'preview'; } catch (e) { return 'preview'; }
  }
  /* 현재 설치된 앱 버전 (앱 주입 플래그 → UA → MochiAndroid.getVersion) — 모르면 '' */
  function appVersionLabel() {
    try { if (window.__MOCHI_APP_VERSION__) return String(window.__MOCHI_APP_VERSION__); } catch (e) {}
    var m = /MochiAndroid\/([\d.]+)/.exec((navigator && navigator.userAgent) || '');
    if (m && m[1]) return m[1];
    try { if (window.MochiAndroid && typeof window.MochiAndroid.getVersion === 'function') return String(window.MochiAndroid.getVersion()); } catch (e) {}
    return '';
  }
  function refreshShakeUI() {
    if (!els.shakeBtn) return;
    var adMode = shakesLeft <= 0;
    els.shakeBtn.classList.toggle('ad', adMode);
    if (els.shakeIco) els.shakeIco.textContent = adMode ? '📺' : '📱';
    // 무료 남음: 흔들기 + 배지 3→2→1 / 소진: 📺 + '광고\n흔들기' 2줄 라벨 + AD 배지 (46px 플로팅 탭 폭 안에 들어오게)
    if (els.shakeLabel) els.shakeLabel.textContent = adMode ? tr('shakeAdBtn') : tr('shake');
    if (els.shakeCount) els.shakeCount.textContent = adMode ? tr('shakeAdBadge') : String(Math.max(0, shakesLeft));
    var disabled = state !== 'playing' || shakeCooldown > 0 || adBusy || updateOpen;
    els.shakeBtn.disabled = disabled;
    els.shakeBtn.classList.toggle('waiting', !!adBusy);   // 광고 응답 대기 중 — 멈춘 것처럼 보이지 않게 펄스
    // 구버전 앱(브리지 없음): 광고가 재생될 수 없으므로 라벨에 ‘앱 업데이트 필요’를 표시
    var outdated = adMode && adCapability() === 'app-outdated';
    var label = adMode ? tr(outdated ? 'shakeUpdateAria' : 'shakeAd') : (tr('shake') + ' (' + Math.max(0, shakesLeft) + ')');
    els.shakeBtn.setAttribute('aria-label', label);
    els.shakeBtn.setAttribute('title', label);
  }

  /* ⬆️ 앱 업데이트 안내 모달 (#updateModal 단일 모달을 두 용도로 재사용)
       · 'legacy' : 구버전 앱(2.1.0 이하 · 보상형 광고 브리지 없음)에서 광고 흔들기 탭 → 업데이트 안내
       · 'auto'   : 앱 진입 시 version.json.latestVersion 보다 설치 버전이 낮으면 자동 안내 (0.6초 뒤) */
  var UPDATE_STORE_URL = 'https://play.google.com/store/apps/details?id=com.daonsoft.mochicatmerge';
  function updateNotesFor(info) {
    var notes = info && info.releaseNotes ? info.releaseNotes : {};
    return notes[lang] || notes.ko || notes.en || '';
  }
  function updateSkipValue(info) {
    return (info && info.latestVersion ? info.latestVersion : '') + '|' + todayKey();
  }
  function refreshUpdateGuideTexts() {
    if (!els.updateModal) return;
    var ico = els.updateModal.querySelector('.update-ico span');
    if (updateMode === 'auto' && updateInfo) {
      if (ico) ico.textContent = '🎁';
      if (els.updateTitle) els.updateTitle.textContent = tr('updTitle');
      if (els.updateGoBtn) {
        els.updateGoBtn.textContent = tr('updGo');
        els.updateGoBtn.setAttribute('href', updateInfo.storeUrl || UPDATE_STORE_URL);
      }
      if (els.updateCloseBtn) els.updateCloseBtn.textContent = tr('updLater');
      if (els.updateBody) {
        els.updateBody.textContent = fmtT('updBody', {
          v: appVersionLabel() || updateInfo.installedVersion || '',
          latest: updateInfo.latestVersion || '',
          notes: updateNotesFor(updateInfo)
        });
      }
      return;
    }
    if (ico) ico.textContent = '📺';
    if (els.updateTitle) els.updateTitle.textContent = tr('updateTitle');
    if (els.updateGoBtn) { els.updateGoBtn.textContent = tr('updateGo'); els.updateGoBtn.setAttribute('href', UPDATE_STORE_URL); }
    if (els.updateCloseBtn) els.updateCloseBtn.textContent = tr('updateClose');
    if (els.updateBody) {
      var v = appVersionLabel();
      els.updateBody.textContent = v ? fmtT('updateBodyVer', { v: v }) : tr('updateBody');
    }
  }
  function showUpdateModal() {
    updateOpen = true;
    refreshUpdateGuideTexts();
    if (els.updateModal) {
      els.updateModal.classList.add('show');
      els.updateModal.setAttribute('aria-hidden', 'false');
    }
    refreshShakeUI();
  }
  function openUpdateGuide() {
    if (!els.updateModal) { showToast(tr('shakeLegacyToast')); return; }
    if (clearCardShown || (els.clearCard && els.clearCard.classList.contains('show'))) hideClearCard(false);
    hideToast();                            // 뒤에 남은 안내 토스트 정리 — 모달에 집중
    updateMode = 'legacy';
    updateInfo = null;
    els.updateModal.setAttribute('data-mode', 'legacy');
    showUpdateModal();
  }
  function openUpdatePrompt(info) {
    if (!els.updateModal || !info) return false;
    if (clearCardShown || (els.clearCard && els.clearCard.classList.contains('show'))) hideClearCard(false);
    hideToast();
    updateMode = 'auto';
    updateInfo = info;
    els.updateModal.setAttribute('data-mode', 'auto');
    showUpdateModal();
    return true;
  }
  function closeUpdateGuide() {
    if (!updateOpen) return;
    if (updateMode === 'auto' && updateInfo) {
      // 같은 버전은 하루 1회만 안내 — '나중에'를 누른 날은 다시 띄우지 않는다
      lsSet(LS_UPD_SKIP, updateSkipValue(updateInfo));
    }
    updateOpen = false;
    updateMode = '';
    updateInfo = null;
    if (els.updateModal) {
      els.updateModal.classList.remove('show');
      els.updateModal.setAttribute('aria-hidden', 'true');
    }
    refreshShakeUI();
  }
  /* 📲 앱 진입 시 자동 업데이트 안내 — Android 앱(UA MochiAndroid/x.y.z)에서만 version.json 조회 */
  function checkAutoUpdatePrompt() {
    var ads = window.MochiAds;
    if (!ads || typeof ads.checkAppUpdate !== 'function') return;
    ads.checkAppUpdate(function (info) {
      if (!info || !info.updateAvailable) return;
      if (lsGet(LS_UPD_SKIP, '') === updateSkipValue(info)) return;   // 오늘 이미 '나중에'로 닫음
      var now = (window.performance && performance.now) ? performance.now() : Date.now();
      var delay = Math.max(0, 600 - (now - bootAtMs));                 // 진입 직후 0.6초 뒤
      setTimeout(function () {
        if (updateOpen || matchOpen || miniOpen || reviewOpen) return;
        if (modalOpenId) closeModal();
        openUpdatePrompt(info);
      }, delay);
    });
  }

  /* ============================================================
     ⭐ 첫 게임 완료 후 별점·리뷰 남기기 팝업 (2027-01-02c · "첫게임 마스터하고 리뷰 달아주기")
     · 트리거: 첫 판 게임오버 / 첫 스테이지 목표 클리어 / 미니게임(짝맞추기·뿅망치) 첫 클리어
       — 플레이 10초 미만·점수 미달의 어이없는 종료는 제외, 평생 1회만
     · localStorage.mochi.reviewDone
         'done'                        → [⭐ 별점·리뷰 남기러 가기] 탭 → 영구 완료(다시 안 띄움)
         'later|<untilMs>|<playsBase>' → [나중에] → 3일 뒤 또는 5판 뒤에만 다시 안내
     · [⭐ 별점·리뷰 남기러 가기] → Play 스토어 리뷰 페이지 새 창(target=_blank rel=noopener)
     · 웹·앱(MochiAndroid/) 공통 동작
     ============================================================ */
  function reviewStateRaw() { return lsGet(LS_REVIEW, ''); }
  function reviewIsDone() { return reviewStateRaw() === 'done'; }
  function parseReviewLater() {
    var v = reviewStateRaw();
    if (v.indexOf('later|') !== 0) return null;
    var p = v.split('|');
    var until = parseInt(p[1], 10) || 0, base = parseInt(p[2], 10) || 0;
    if (!until) return null;
    return { until: until, playsBase: base };
  }
  function reviewLaterActive() {
    var l = parseReviewLater();
    if (!l) return false;
    if (Date.now() >= l.until) return false;                                   // 3일 지나면 다시 가능
    if ((totals.plays || 0) - l.playsBase >= REVIEW_LATER_PLAYS) return false;  // 5판 뒤 다시 가능
    return true;
  }
  function reviewEligible() { return !reviewIsDone() && !reviewLaterActive(); }
  function reviewQualifies(scoreVal, seconds) {
    return (+scoreVal || 0) >= REVIEW_MIN_SCORE && (+seconds || 0) >= REVIEW_MIN_PLAY_SEC;
  }
  function refreshReviewTexts() {
    if (!els.reviewModal) return;
    if (els.reviewGoBtn) {
      els.reviewGoBtn.setAttribute('href', REVIEW_STORE_URL);
      els.reviewGoBtn.setAttribute('target', '_blank');
      els.reviewGoBtn.setAttribute('rel', 'noopener');
    }
    if (els.reviewCloseBtn) els.reviewCloseBtn.setAttribute('aria-label', tr('close'));
    if (els.reviewCard) els.reviewCard.setAttribute('data-source', reviewSource || '');
  }
  function openReviewPrompt(source, force) {
    if (!els.reviewModal) return false;
    if (reviewOpen) return false;
    if (!force) {
      if (reviewShownOnce) return false;
      if (!reviewEligible()) return false;
    }
    if (updateOpen) closeUpdateGuide();
    if (modalOpenId) closeModal();
    if (miniOpen) closeMiniModal();
    if (clearCardShown || (els.clearCard && els.clearCard.classList.contains('show'))) hideClearCard(false);
    reviewSource = source || 'gameover';
    reviewShownOnce = true;
    reviewOpen = true;
    refreshReviewTexts();
    els.reviewModal.classList.add('show');
    els.reviewModal.setAttribute('aria-hidden', 'false');
    refreshShakeUI();
    return true;
  }
  function closeReviewPrompt() {
    if (!reviewOpen) return false;
    reviewOpen = false;
    if (els.reviewModal) {
      els.reviewModal.classList.remove('show');
      els.reviewModal.setAttribute('aria-hidden', 'true');
    }
    refreshShakeUI();
    return true;
  }
  function onReviewGo() { lsSet(LS_REVIEW, 'done'); closeReviewPrompt(); }           // 영구 완료
  function onReviewLater() { lsSet(LS_REVIEW, 'later|' + (Date.now() + REVIEW_LATER_MS) + '|' + (totals.plays || 0)); closeReviewPrompt(); }
  /* 본게임 첫 판 게임오버 — 결과 모달이 뜬 뒤 0.9초 후 그 위에 리뷰 팝업 */
  function maybeReviewAfterGame(scoreVal, seconds) {
    if (!reviewQualifies(scoreVal, seconds)) return false;
    if (reviewShownOnce || !reviewEligible()) return false;
    if (reviewTimer) clearTimeout(reviewTimer);
    reviewTimer = setTimeout(function () {
      reviewTimer = 0;
      if (state !== 'gameover') return;          // 그 사이 [다시 하기]·[홈으로]로 떠났으면 스킵
      if (updateOpen || reviewOpen) return;
      openReviewPrompt('gameover');
    }, 900);
    return true;
  }
  /* 첫 스테이지 목표 클리어 — 클리어 일러스트 카드(2.2초)가 닫힌 뒤 게임 시간 기준으로 예약 */
  function scheduleReviewAfterStageClear(scoreVal, seconds) {
    if (!reviewQualifies(scoreVal, seconds)) return false;
    if (reviewShownOnce || !reviewEligible()) return false;
    if (reviewAtTime > time) return false;
    reviewAtTime = time + (CLEAR_CARD_AUTO_MS / 1000) + 0.55;
    return true;
  }
  /* 미니게임 클리어(짝맞추기·뿅망치) — mochi:round 이벤트 → 결과 카드 위에 0.9초 후 리뷰 팝업 */
  function maybeReviewAfterMini(detail) {
    if (!detail || !detail.game) return false;
    if (!reviewQualifies(detail.score, (+detail.durationMs || 0) / 1000)) return false;
    if (reviewShownOnce || !reviewEligible()) return false;
    if (reviewTimer) clearTimeout(reviewTimer);
    reviewTimer = setTimeout(function () {
      reviewTimer = 0;
      if (!matchOpen) return;                    // 그 사이 미니게임을 닫았으면 스킵
      if (updateOpen || reviewOpen) return;
      openReviewPrompt('mini-' + detail.game);
    }, 900);
    return true;
  }
  function onMiniRound(e) { maybeReviewAfterMini(e && e.detail); }
  /* ?review=1 디버그 옵션 — 저장 상태와 무관하게 리뷰 팝업 미리보기 (검증용) */
  function checkReviewDebugOption() {
    try {
      if (/[?&]review=1(&|$)/.test(location.search || '')) {
        setTimeout(function () { openReviewPrompt('debug', true); }, 350);
      }
    } catch (e) {}
  }

  function performShake(dir) {
    if (state !== 'playing') return false;
    if (shakeCooldown > 0) return false;
    shakesTotal++;
    shakeCooldown = SHAKE_COOLDOWN;
    shakeDurCur = SHAKE_DUR;
    shakeAnimT = SHAKE_DUR;
    shakeDangerFreeUntil = time + SHAKE_DANGER_PAUSE;   // 흔드는 동안 + 직후 2.2초 위험 타이머 정지!
    // 🎯 옆으로 흔들기 — 폰 흔들기는 실제 좌우 가속도 부호(dir), 버튼은 좌→우→좌 왕복(왼쪽 먼저)
    shakeDir = (dir === 1 || dir === -1) ? dir : -1;
    shakeSide = -shakeDir;              // 앞발은 미는 방향의 반대쪽 가장자리에서 들어와 민다
    shakePulses = 0;
    shakeDiag = { dir: shakeDir, pulses: [], maxVX: 0, maxVY: 0, maxVYUp: 0, maxVYDown: 0, maxSpeed: 0, escapes: 0, maxPen: 0, maxPenX: 0, maxPenY: 0 };
    startBoardShakeX(shakeDir);         // CSS @keyframes jarShakeX — 보드 좌우 왕복
    if (Snd && Snd.shake) Snd.shake();
    vibrate(40);
    refreshShakeUI();
    return true;
  }

  /* ---------------- 🐾 좌우 스웨이 시각 연출 (CSS @keyframes jarShakeX) ---------------- */
  function startBoardShakeX(dir) {
    if (!els.stage) return;
    els.stage.style.setProperty('--shake-x', (dir * SHAKE_CSS_AMP) + 'px');
    els.stage.style.setProperty('--shake-dur', SHAKE_DUR + 's');
    els.stage.classList.remove('shake-x');
    void els.stage.offsetWidth;         // 리플로우 — 연속 흔들기에서도 처음부터 다시 재생
    els.stage.classList.add('shake-x');
  }
  function stopBoardShakeX() {
    if (els.stage) els.stage.classList.remove('shake-x');
  }

  /* ---------------- 📱 DeviceMotion — 폰 흔들기 감지 ---------------- */
  function requestMotionPermission() {
    if (motionAsked) return;
    try {
      if (typeof window.DeviceMotionEvent !== 'undefined' && typeof window.DeviceMotionEvent.requestPermission === 'function') {
        motionAsked = true;
        var pr = window.DeviceMotionEvent.requestPermission();
        if (pr && pr.then) {
          pr.then(function (res) { motionPermission = res || 'denied'; }).catch(function () { motionPermission = 'denied'; });
        }
      }
    } catch (e) { motionPermission = 'unavailable'; }
  }

  function onDeviceMotion(e) {
    var a = e && (e.accelerationIncludingGravity || e.acceleration);
    if (!a || a.x == null || a.y == null || a.z == null) return;
    motionEvents++;
    var now = performance.now();
    if (lastMotionT === 0) { lastMotionX = a.x; lastMotionY = a.y; lastMotionZ = a.z; lastMotionT = now; return; }
    var dt = now - lastMotionT;
    if (dt < DEVICE_SHAKE_GAP_MS) return;
    var dx = a.x - lastMotionX, dy = a.y - lastMotionY, dz = a.z - lastMotionZ;
    lastMotionX = a.x; lastMotionY = a.y; lastMotionZ = a.z; lastMotionT = now;
    // 좌우로 흔드는 움직임(x)에 가중치 — 합성 가속도 변화량
    var delta = Math.abs(dx) * 1.15 + Math.abs(dy) * 0.55 + Math.abs(dz) * 0.55;
    motionLastDelta = Math.round(delta * 10) / 10;
    motionLastDx = Math.round(dx * 10) / 10;
    if (delta < DEVICE_SHAKE_THRESHOLD) return;
    if (state !== 'playing' || adBusy || adsPaused) return;
    if (time < motionReadyAt) return;            // 1.6초 쿨타임 — 오작동 방지
    motionReadyAt = time + DEVICE_SHAKE_COOLDOWN;
    // 🎯 실제 좌우 방향(부호): 오른쪽으로 흔들면 +1, 왼쪽으로 흔들면 -1
    //    x 변화가 거의 없으면(세로 흔들기) linear acceleration.x 부호 → 그것도 없으면 직전 방향 반대
    var dirX = dx;
    if (Math.abs(dirX) < 1.5 && e.acceleration && typeof e.acceleration.x === 'number') dirX = e.acceleration.x;
    if (Math.abs(dirX) < 1.5) dirX = (lastMotionDir === 0 ? 1 : -lastMotionDir);
    motionDir = dirX >= 0 ? 1 : -1;
    lastMotionDir = motionDir;
    requestShake('motion', motionDir);
  }

  // 무료 3회 → 4회째부터 흔들기 버튼 탭 1회당 보상형 광고 1편 → 시청 완료(true) 시에만 흔들기 +1회 즉시 실행
  //  · Android 앱(2.2.0+): window.MochiNativeAd.showRewardedShake() → AdMob rewarded_shake_extra → window.__onMochiRewardedShake(true|false)
  //  · 웹 브라우저: MochiAds 미리보기 모달(3초) → 완료 시 +1회 (기존 데모 흐름)
  //  · 취소·실패·미로드(false): 안내 토스트만 띄우고 흔들기 실행 안 함. 광고 중 중복 탭은 adBusy 로 차단
  function requestShake(source, dir) {
    if (state !== 'playing' || adBusy || adsPaused || updateOpen) return false;
    if (shakeCooldown > 0) return false;
    if (shakesLeft > 0) {
      shakesLeft--;
      if (source === 'motion') shakeStats.motion++; else shakeStats.button++;
      performShake(dir);
      refreshShakeUI();
      // 무료 3회를 다 쓴 순간, 구버전 앱이면 곧바로 상황을 알려 준다
      if (shakesLeft <= 0 && adCapability() === 'app-outdated') showToast(tr('shakeLegacyToast'));
      return true;
    }
    // 무료 소진 후: 폰을 그냥 흔드는 동작(DeviceMotion)은 광고를 띄우지 않는다 — 광고는 사용자가 버튼을 눌렀을 때만
    if (source === 'motion') {
      showToast(tr(adCapability() === 'app-outdated' ? 'shakeLegacyToast' : 'shakeAdHint'));
      return false;
    }
    // ⬆️ 구버전 앱(2.1.0 이하 · 보상형 광고 브리지 없음): 광고가 재생될 수 없으므로 업데이트 안내 모달을 띄운다
    //    (예전엔 맞지 않는 토스트만 2.2초 띄우고 끝나 사용자 눈에는 "반응없음"으로 보였다)
    if (adCapability() === 'app-outdated') { openUpdateGuide(); return false; }
    var ads = window.MochiAds;
    if (!ads || typeof ads.showRewardedAd !== 'function') { showToast(tr('shakeAdFail')); return false; }
    adBusy = true;
    adsPaused = true;                      // 광고 중에는 게임 시간·물리 정지
    shakeStats.ads++;
    refreshShakeUI();
    showToast(tr('shakeAdLoading'));       // 네이티브 광고가 화면을 덮기 전까지 ‘불러오는 중’ 표시 (무응답이어도 상태가 보이게)
    if (adSlowTimer) clearTimeout(adSlowTimer);
    adSlowTimer = setTimeout(function () {
      adSlowTimer = 0;
      if (adBusy) showToast(tr('shakeAdSlow'));   // 6초째 응답이 없으면 한 번 더 안내
    }, 6000);
    ads.showRewardedAd(function onReward() {
      if (adSlowTimer) { clearTimeout(adSlowTimer); adSlowTimer = 0; }
      hideToast();                          // '불러오는 중' 안내를 곧바로 거둔다 (보상 성공 — 실패 토스트 없음)
      adBusy = false;
      adsPaused = false;
      shakeCooldown = 0;
      shakeStats.adShakes++;
      performShake(dir);
      refreshShakeUI();
    }, function onClose(ok, reason) {
      if (adSlowTimer) { clearTimeout(adSlowTimer); adSlowTimer = 0; }
      hideToast();
      adBusy = false;
      adsPaused = false;
      if (!ok) {                           // 취소·실패·미로드 — 흔들기 실행 안 함, 이유에 맞는 안내
        if (reason === 'app-outdated') openUpdateGuide();
        else if (reason === 'not_ready') showToast(tr('shakeAdNotReady'));
        else if (reason === 'timeout' || reason === 'error') showToast(tr('shakeAdTimeout'));
        else showToast(tr('shakeAdFail'));
      }
      refreshShakeUI();
    });
    return true;
  }

  /* 🐾 흔들기 2단계 믹스 — 이제 '옆으로'!
     · 물리: 좌우(수평 X축) 왕복 임펄스가 주력 — 유리통이 좌→우→좌로 쏠릴 때마다 떡고양이들이 벽 쪽으로 좌르륵 밀려 부딪히고 합쳐진다
     · 세로는 살짝 들썩임뿐(위험선 위로는 절대 못 넘침 — upFactor 헤드룸 유지)
     · 1차(펄스 0·1·2) 강하게 좌↔우, 2차(펄스 3·4)는 ±12% 흩뿌림을 섞어 마무리
     · 안전: 속도 상한 + 위치 클램프 + 벽 반대로 부드러운 복원(containCatsDuringShake) · 흔드는 동안 + 2.2초 위험 타이머 정지 */
  function applyShakePulse(i) {
    // Matter 0.19: Δv = force / mass × deltaTime²  (deltaTime = 16.67ms → 277.8)
    var IMP = 277.8;
    var phase = i < 3 ? 1 : 2;
    var sign = (i % 2 === 0 ? 1 : -1) * shakeDir;     // shakeDir → 좌↔우 교대 (좌→우→좌→우→좌)
    for (var k = 0; k < cats.length; k++) {
      var c = cats[k];
      if (c.consumed) continue;
      var b = c.body;
      if (b.isStatic) continue;
      var small = c.level >= 1 && c.level <= 4;       // 작은 모찌 — 가볍게 더 경쾌하게
      var big = c.level >= 9;                         // 대왕 모찌 — 묵직하게
      var heavy = big ? 0.55 : (small ? 1.12 : 1);
      // vertical headroom: never let an impulse lift a cat past the danger line
      var ceilTop = geo.dangerY + 12 * geo.base;
      var room = (b.position.y - c.vr) - ceilTop;
      var upFactor = room > 0 ? clamp(room / (c.vr * 1.6 + 26 * geo.base), 0, 1) : 0;
      var dvx, dvy;
      if (phase === 1) {
        // 1차 — 옆으로 쫙! 좌우 X축 임펄스가 주력 (6.2~9.4 px/step · 세로 들썩임은 0.6~1.6)
        dvx = sign * rand(SHAKE_HVX[0], SHAKE_HVX[1]) * heavy;
        dvy = -upFactor * rand(SHAKE_HVY[0], SHAKE_HVY[1]) * (big ? 0.4 : (small ? 1.3 : 1));
      } else {
        // 2차 — 마무리 스웨이: 같은 좌우 박자에 ±12% 흩뿌림을 섞어 벽에 뭉친 모찌 사이로 작은 모찌가 파고들게
        dvx = sign * rand(SHAKE_HVX2[0], SHAKE_HVX2[1]) * heavy * rand(0.88, 1.12);
        dvy = -upFactor * rand(SHAKE_HVY2[0], SHAKE_HVY2[1]) * (big ? 0.3 : (small ? 1.25 : 0.9));
      }
      M.Body.applyForce(b, b.position, { x: dvx * b.mass / IMP, y: dvy * b.mass / IMP });
      // 더 큰 랜덤 각속도 — 모찌가 데굴데굴 굴러서 자리를 확 바꾼다
      var spin = rand(-0.25, 0.25) * (big ? 0.45 : (small ? 1.35 : 1));
      M.Body.setAngularVelocity(b, clamp(b.angularVelocity + spin, -0.5, 0.5));
      c.sq.v += 1.6;
      // 안전 클램프 — 속도 상한 + 유리통 밖으로 파고든 모찌는 벽 안쪽으로 복원(containShakeCat)
      var v = b.velocity;
      var sp = Math.sqrt(v.x * v.x + v.y * v.y);
      var maxSp = 14;
      if (sp > maxSp) {
        M.Body.setVelocity(b, { x: v.x * maxSp / sp, y: v.y * maxSp / sp });
      }
      containShakeCat(c);
    }
    shakeDiag.pulses.push(sign > 0 ? 'R' : 'L');
  }

  /* 🐾 흔들기 중 안전망 — 모찌가 유리통 밖으로 못 나가게 복원(위치 클램프 + 벽 반대 방향으로 부드러운 반사).
     1.5px 안쪽의 미세한 접촉 겹침(정상)은 건드리지 않고, 그보다 깊이 파고들 때만 되돌린다.
     좌우 임펄스가 세게 들어와도 상자 이탈 0 · 위험선 위로 튀어오름 0. */
  var SHAKE_PEN_TOL = 1.5;
  function containShakeCat(c) {
    var b = c.body;
    if (c.consumed || b.isStatic) return;
    var px = b.position.x, py = b.position.y;
    var vx = b.velocity.x, vy = b.velocity.y;
    var changed = false;
    // 벽 바로 앞까지 밀려서 벽을 향해 너무 빨리(4px/step 이상) 달려들면 속도를 제한 — 깊은 겹침·터널링 방지
    if (px <= geo.x0 + c.pr + 2 && vx < -4) { vx = -4; changed = true; }
    if (px >= geo.x1 - c.pr - 2 && vx > 4) { vx = 4; changed = true; }
    var nx = clamp(px, geo.x0 + c.pr - SHAKE_PEN_TOL, geo.x1 - c.pr + SHAKE_PEN_TOL);
    var ny = clamp(py, geo.y0 + c.pr - SHAKE_PEN_TOL, geo.y1 - c.pr + SHAKE_PEN_TOL);
    if (nx !== px || ny !== py) {
      // 벽면에 딱 닿는 자리로 되돌리고, 진짜 침범량을 기록
      var tgtX = clamp(px, geo.x0 + c.pr, geo.x1 - c.pr);
      var tgtY = clamp(py, geo.y0 + c.pr, geo.y1 - c.pr);
      var penX = Math.abs(tgtX - px), penY = Math.abs(tgtY - py);
      var pen = Math.max(penX, penY);
      shakeDiag.escapes++;
      if (pen > shakeDiag.maxPen) shakeDiag.maxPen = +pen.toFixed(1);
      if (penX > shakeDiag.maxPenX) shakeDiag.maxPenX = +penX.toFixed(1);
      if (penY > shakeDiag.maxPenY) shakeDiag.maxPenY = +penY.toFixed(1);
      M.Body.setPosition(b, { x: tgtX, y: tgtY });
      if (tgtX !== px) vx = (tgtX > px ? 1 : -1) * Math.abs(vx) * 0.35;    // 벽 반대로 부드럽게 되튕김
      if (tgtY !== py) vy = (tgtY > py ? 1 : -1) * Math.abs(vy) * 0.35;
      changed = true;
    }
    if (changed) M.Body.setVelocity(b, { x: vx, y: vy });
  }

  function containCatsDuringShake() {
    if (!geo || shakeAnimT <= 0) return;
    for (var k = 0; k < cats.length; k++) {
      var c = cats[k];
      if (c.consumed) continue;
      containShakeCat(c);
      // 진단 — 물리 스텝 직후의 실제 속도 (이번 흔들기에서 가장 센 좌우/세로 속도)
      var b = c.body;
      var axv = Math.abs(b.velocity.x), ayv = Math.abs(b.velocity.y);
      if (axv > shakeDiag.maxVX) shakeDiag.maxVX = axv;
      if (ayv > shakeDiag.maxVY) shakeDiag.maxVY = ayv;
      if (-b.velocity.y > shakeDiag.maxVYUp) shakeDiag.maxVYUp = -b.velocity.y;      // 위로 튀는 속도
      if (b.velocity.y > shakeDiag.maxVYDown) shakeDiag.maxVYDown = b.velocity.y;   // 아래로 떨어지는 속도
      var spd = Math.sqrt(b.velocity.x * b.velocity.x + b.velocity.y * b.velocity.y);
      if (spd > shakeDiag.maxSpeed) shakeDiag.maxSpeed = spd;
    }
  }

  function shakeOffset() {
    if (shakeAnimT <= 0 || !geo) return { dx: 0, dy: 0, e: 1, env: 0 };
    var e = clamp(1 - shakeAnimT / shakeDurCur, 0, 1);
    var env = Math.pow(Math.sin(Math.min(1, e) * Math.PI), 0.8);
    // 펄스 박자(0.05·0.23·0.41·0.59·0.77초)와 같은 박자 — 펄스가 떨어지는 순간 유리통이 그 방향 극점에 온다 (좌↔우)
    var t = e * shakeDurCur;
    var ph = Math.sin(Math.PI / 2 + (t - SHAKE_PULSE_TIMES[0]) * (Math.PI / (SHAKE_PULSE_TIMES[1] - SHAKE_PULSE_TIMES[0])));
    return { dx: shakeDir * ph * SHAKE_SWAY_AMP * geo.base * env, dy: -Math.abs(ph) * SHAKE_SWAY_LIFT * geo.base * env, e: e, env: env, ph: ph };
  }

  /* ============================================================
     🐾 흔들기 — 고양이 앞발 2개 그랩 & 흔들기 애니메이션 (1.05s)
       · 등장 0~0.14s : 화면 좌·우 바깥에서 통통한 앞발 2개가 슬라이드 인 → 유리통 양쪽 벽을 촥! 잡고
                        접촉 "톡!" 스파크(팡 버스트 + 하트·별·먼지)
       · 흔들기 0.14~0.85s : 유리통 스웨이(so.ph·shakeDir)와 정확히 같은 박자로 양쪽 앞발이 함께
                        짤랑짤랑 + 살짝 기울기(회전) + 벽을 꾹 누르는 스쿼시 + 유리 눌림 하이라이트
       · 퇴장 0.85~1.05s : 젤리 발이 좌·우로 쏙~ 빠지며 반짝임 페이드아웃
       · themes.js 테마 색상에 맞춘 털색 + 분홍 젤리 육구 · 캔버스 안에서만 그려 가로 오버플로 0
     ============================================================ */
  var PAW_PALETTES = {
    cat:   { hi: '#fffdf6', base: '#fff0d2', lo: '#f3cc93', deep: '#bb844a' },
    dog:   { hi: '#fffaf0', base: '#f7ddba', lo: '#dcae78', deep: '#9c6938' },
    bunny: { hi: '#ffffff', base: '#ffe6ef', lo: '#f4aecb', deep: '#c9739b' },
    bear:  { hi: '#ffeacf', base: '#e9b47a', lo: '#c7864e', deep: '#8f5728' },
    fox:   { hi: '#ffedd2', base: '#ffb168', lo: '#ef873b', deep: '#ad5015' },
    dino:  { hi: '#ecfff4', base: '#a4eac0', lo: '#62c595', deep: '#237b56' },
    sweet: { hi: '#ffffff', base: '#fff0f4', lo: '#ffc4d7', deep: '#d97899' }
  };

  /* 통통한 앞발 실루엣 (로컬 +x = 유리통 안쪽) — 발가락 3개 + 손목 잔털, grow 로 외곽선 두께 확장 */
  function pawShapesPath(c, r, grow) {
    var g = grow || 0;
    c.beginPath();
    c.ellipse(-r * 0.04, 0, r * 0.94 + g, r * 1.00 + g, 0, 0, TAU);
    c.moveTo(r * 0.88 + g, -r * 0.58); c.arc(r * 0.46, -r * 0.58, r * 0.42 + g, 0, TAU);
    c.moveTo(r * 1.10 + g, 0); c.arc(r * 0.68, 0, r * 0.42 + g, 0, TAU);
    c.moveTo(r * 0.86 + g, r * 0.60); c.arc(r * 0.44, r * 0.60, r * 0.42 + g, 0, TAU);
    c.moveTo(-r * 0.50, -r * 0.78); c.arc(-r * 0.70, -r * 0.78, r * 0.20 + g, 0, TAU);
    c.moveTo(-r * 0.68 - g, 0); c.arc(-r * 0.88, 0, r * 0.20 + g, 0, TAU);
    c.moveTo(-r * 0.50, r * 0.78); c.arc(-r * 0.70, r * 0.78, r * 0.20 + g, 0, TAU);
  }
  /* 메인 젤리 패드 — 둥근 타원 + 위 두 방울의 3잎 패드 */
  function pawMainPadPath(c, r, grow) {
    var g = grow || 0;
    c.beginPath();
    c.ellipse(-r * 0.05, r * 0.10, r * 0.38 + g, r * 0.30 + g, 0, 0, TAU);
    c.moveTo(-r * 0.06 + g, -r * 0.12); c.arc(-r * 0.26, -r * 0.12, r * 0.20 + g, 0, TAU);
    c.moveTo(r * 0.36 + g, -r * 0.12); c.arc(r * 0.16, -r * 0.12, r * 0.20 + g, 0, TAU);
  }
  function drawPawClaw(x, y, s, alpha) {
    ctx.save();
    ctx.globalAlpha *= alpha;
    ctx.fillStyle = '#fffdf5'; ctx.strokeStyle = 'rgba(150,105,70,0.55)'; ctx.lineWidth = Math.max(1, s * 0.09);
    ctx.beginPath();
    ctx.moveTo(x - 0.10 * s, y - 0.30 * s);
    ctx.quadraticCurveTo(x + 0.44 * s, y - 0.06 * s, x + 0.02 * s, y + 0.32 * s);
    ctx.quadraticCurveTo(x - 0.10 * s, y + 0.04 * s, x - 0.10 * s, y - 0.30 * s);
    ctx.closePath(); ctx.fill(); ctx.stroke();
    ctx.restore();
  }
  function drawPawHeart(x, y, s, rot, col, alpha) {
    ctx.save(); ctx.globalAlpha *= alpha; ctx.translate(x, y); ctx.rotate(rot || 0); ctx.scale(s, s);
    ctx.fillStyle = col;
    ctx.beginPath();
    ctx.moveTo(0, 0.44);
    ctx.bezierCurveTo(-0.68, -0.02, -0.56, -0.66, -0.04, -0.36);
    ctx.bezierCurveTo(0.10, -0.60, 0.60, -0.64, 0.56, -0.16);
    ctx.bezierCurveTo(0.52, 0.10, 0.22, 0.32, 0, 0.44);
    ctx.closePath(); ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,0.7)';
    ctx.beginPath(); ctx.ellipse(-0.22, -0.26, 0.11, 0.07, -0.5, 0, TAU); ctx.fill();
    ctx.restore();
  }
  function drawPawStar4(x, y, R, rot, col, alpha) {
    if (alpha <= 0.01) return;
    ctx.save(); ctx.globalAlpha *= alpha; ctx.translate(x, y); ctx.rotate(rot || 0);
    ctx.fillStyle = col;
    ctx.beginPath();
    for (var i = 0; i < 8; i++) {
      var a = i * Math.PI / 4, rr = i % 2 === 0 ? R : R * 0.34;
      var xx = Math.cos(a) * rr, yy = Math.sin(a) * rr;
      if (i === 0) ctx.moveTo(xx, yy); else ctx.lineTo(xx, yy);
    }
    ctx.closePath(); ctx.fill(); ctx.restore();
  }
  function drawPawDust(x, y, R, alpha) {
    if (alpha <= 0.01) return;
    ctx.save(); ctx.globalAlpha *= alpha;
    var dg = ctx.createRadialGradient(x, y, 0, x, y, R);
    dg.addColorStop(0, 'rgba(255,251,240,0.95)'); dg.addColorStop(0.6, 'rgba(255,246,228,0.55)'); dg.addColorStop(1, 'rgba(255,240,215,0)');
    ctx.fillStyle = dg; ctx.beginPath(); ctx.arc(x, y, R, 0, TAU); ctx.fill();
    ctx.restore();
  }
  function drawPawPopStar(x, y, R, rot, alpha) {
    if (alpha <= 0.01) return;
    ctx.save(); ctx.globalAlpha *= alpha; ctx.translate(x, y); ctx.rotate(rot || 0);
    ctx.fillStyle = '#fff8d6'; ctx.strokeStyle = 'rgba(255,214,110,0.9)'; ctx.lineWidth = Math.max(1.2, R * 0.09);
    ctx.beginPath();
    var n = 9;
    for (var i = 0; i < n * 2; i++) {
      var a = i * Math.PI / n, rr = i % 2 === 0 ? R : R * 0.46;
      var xx = Math.cos(a) * rr, yy = Math.sin(a) * rr;
      if (i === 0) ctx.moveTo(xx, yy); else ctx.lineTo(xx, yy);
    }
    ctx.closePath(); ctx.fill(); ctx.stroke(); ctx.restore();
  }
  /* 접촉 "톡!" — 유리 벽을 잡는 순간 팡 버스트 + 하트·별·먼지 스파크 (0.14s~0.60s) */
  function drawPawContactFx(gc, s, t, r, B) {
    var tc = t - SHAKE_PAW_IN;
    if (tc < 0 || tc > 0.46) return;
    var p = tc / 0.46;
    var e = easeOutCubic(p);
    var a = Math.pow(1 - p, 1.25);
    var cx = gc.x - s * r * 0.98;                  // 발끝이 유리통 벽에 닿는 접촉점(안쪽)
    var cy = gc.y;
    ctx.save();
    if (tc < 0.18) {
      var bp = tc / 0.18;
      drawPawPopStar(cx, cy, r * (0.34 + 0.62 * easeOutCubic(bp)), s * -0.3, (1 - bp) * 0.95);
    }
    var inAng = s < 0 ? 0 : Math.PI;               // 안쪽 = 유리통 중심 방향
    var seeds = [
      { k: 'heart', ang: -0.52, d0: 0.45, d1: 1.85, sz: 8.2, rot: -0.30, col: '#ff7fa6' },
      { k: 'star',  ang:  0.46, d0: 0.45, d1: 1.80, sz: 7.4, rot:  0.45, col: '#ffe27a' },
      { k: 'dust',  ang: -1.10, d0: 0.30, d1: 1.35, sz: 11,  rot:  0,    col: '' },
      { k: 'dust',  ang:  1.05, d0: 0.30, d1: 1.45, sz: 10,  rot:  0,    col: '' },
      { k: 'heart', ang:  1.65, d0: 0.35, d1: 1.30, sz: 5.8, rot:  0.35, col: '#ffa7c2' },
      { k: 'star',  ang: -1.60, d0: 0.35, d1: 1.35, sz: 5.4, rot: -0.20, col: '#ffffff' }
    ];
    for (var i = 0; i < seeds.length; i++) {
      var q = seeds[i];
      var ang = inAng + (s > 0 ? q.ang : -q.ang);
      var dist = (q.d0 + (q.d1 - q.d0) * e) * r;
      var x = clamp(cx + Math.cos(ang) * dist, 10 * B, cw - 10 * B);
      var y = cy + Math.sin(ang) * dist * 0.92;
      if (q.k === 'heart') drawPawHeart(x, y, q.sz * B * (1 - 0.18 * p), q.rot + q.ang * 0.25, q.col, a);
      else if (q.k === 'star') drawPawStar4(x, y, q.sz * B * (1 - 0.2 * p), q.rot + e * 1.6 * s, q.col, a);
      else drawPawDust(x, y, q.sz * B * (0.65 + 0.5 * e), a * 0.85);
    }
    ctx.restore();
  }
  /* 화면 가장자리에서 유리통 벽까지 뻗은 통통한 앞다리 */
  function drawShakePawArm(px, py, edgeX, edgeY, r, B, pal, ph, tilt) {
    var cx = (edgeX + px) / 2;
    var cy = (edgeY + py) / 2 + tilt * 26 * B + Math.abs(ph) * 2.5 * B;
    ctx.save();
    ctx.lineCap = 'round';
    ctx.strokeStyle = pal.deep;
    ctx.lineWidth = r * 1.30 + 4.4 * B;
    ctx.beginPath(); ctx.moveTo(edgeX, edgeY); ctx.quadraticCurveTo(cx, cy, px, py); ctx.stroke();
    var ag = ctx.createLinearGradient(edgeX, edgeY, px, py);
    ag.addColorStop(0, pal.lo); ag.addColorStop(0.55, pal.base); ag.addColorStop(1, pal.hi);
    ctx.strokeStyle = ag;
    ctx.lineWidth = r * 1.30;
    ctx.beginPath(); ctx.moveTo(edgeX, edgeY); ctx.quadraticCurveTo(cx, cy, px, py); ctx.stroke();
    ctx.strokeStyle = 'rgba(255,255,255,0.55)';
    ctx.lineWidth = r * 0.24;
    ctx.beginPath(); ctx.moveTo(edgeX, edgeY - r * 0.22); ctx.quadraticCurveTo(cx, cy - r * 0.26, px, py - r * 0.30); ctx.stroke();
    ctx.restore();
  }
  function drawOneShakePaw(s, px, py, r, B, pal, tilt, squeeze, hit, grip, inP, outP) {
    var grow = (0.86 + 0.14 * easeOutCubic(inP)) * (1 - 0.07 * outP);
    var sqx = (1 - squeeze * 0.055 - hit * 0.085) * grow;
    var sqy = (1 + squeeze * 0.030 + hit * 0.050) * grow;
    ctx.save();
    ctx.translate(px, py);
    ctx.rotate(tilt);
    ctx.scale(-s, 1);                    // 왼쪽 앞발은 +x가 유리통 안쪽, 오른쪽 앞발은 좌우 반전
    ctx.scale(sqx, sqy);

    // 소프트 그림자 + 털 외곽선(짙은 테마색)
    ctx.save();
    ctx.shadowColor = 'rgba(70,40,15,0.30)'; ctx.shadowBlur = 11 * B; ctx.shadowOffsetY = 4 * B;
    ctx.fillStyle = pal.deep;
    pawShapesPath(ctx, r, 2.4 * B); ctx.fill();
    ctx.restore();
    ctx.fillStyle = pal.deep;
    pawShapesPath(ctx, r, 2.4 * B); ctx.fill();
    // 털 채움 — 테마 파스텔 그라데이션
    var fg = ctx.createRadialGradient(-r * 0.30, -r * 0.42, r * 0.05, -r * 0.05, 0, r * 1.85);
    fg.addColorStop(0, pal.hi); fg.addColorStop(0.52, pal.base); fg.addColorStop(1, pal.lo);
    ctx.fillStyle = fg;
    pawShapesPath(ctx, r, 0); ctx.fill();

    // 입체 셰이딩 + 상단 광택 (실루엣 안쪽만)
    ctx.save();
    pawShapesPath(ctx, r, 0); ctx.clip();
    var sh = ctx.createLinearGradient(0, -r * 0.3, 0, r * 1.15);
    sh.addColorStop(0, 'rgba(70,30,20,0)'); sh.addColorStop(0.62, 'rgba(70,30,20,0.05)'); sh.addColorStop(1, 'rgba(70,30,20,0.20)');
    ctx.fillStyle = sh; ctx.fillRect(-r * 1.6, -r * 1.4, r * 3.2, r * 2.9);
    var gl = ctx.createRadialGradient(-r * 0.45, -r * 0.48, r * 0.03, -r * 0.45, -r * 0.48, r * 0.95);
    gl.addColorStop(0, 'rgba(255,255,255,0.62)'); gl.addColorStop(0.5, 'rgba(255,255,255,0.16)'); gl.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = gl; ctx.fillRect(-r * 1.6, -r * 1.4, r * 3.2, r * 2.9);
    ctx.restore();

    // 분홍 젤리 육구 — 발가락 콩 3개 + 메인 패드
    var beanGrad = ctx.createRadialGradient(-r * 0.08, -r * 0.20, r * 0.02, -r * 0.02, 0, r * 0.80);
    beanGrad.addColorStop(0, '#fff0f5'); beanGrad.addColorStop(0.42, '#ffa6c4'); beanGrad.addColorStop(1, '#ff6f9b');
    var beanRim = '#e0588a';
    var beans = [
      { x: r * 0.46, y: -r * 0.56, rx: r * 0.185, ry: r * 0.235, rot: -0.32 },
      { x: r * 0.66, y: r * 0.01, rx: r * 0.195, ry: r * 0.250, rot: 0.00 },
      { x: r * 0.44, y: r * 0.59, rx: r * 0.180, ry: r * 0.225, rot: 0.32 }
    ];
    for (var i = 0; i < beans.length; i++) {
      var b = beans[i];
      ctx.save();
      ctx.translate(b.x, b.y); ctx.rotate(b.rot);
      ctx.fillStyle = beanRim;
      ctx.beginPath(); ctx.ellipse(0, 0, b.rx + 1.5 * B, b.ry + 1.5 * B, 0, 0, TAU); ctx.fill();
      ctx.fillStyle = beanGrad;
      ctx.beginPath(); ctx.ellipse(0, 0, b.rx * (1 - 0.10 * squeeze), b.ry, 0, 0, TAU); ctx.fill();
      ctx.fillStyle = 'rgba(255,255,255,0.72)';
      ctx.beginPath(); ctx.ellipse(-b.rx * 0.30, -b.ry * 0.42, b.rx * 0.34, b.ry * 0.22, -0.5, 0, TAU); ctx.fill();
      ctx.restore();
    }
    ctx.fillStyle = beanRim; pawMainPadPath(ctx, r, 1.5 * B); ctx.fill();
    ctx.fillStyle = beanGrad; pawMainPadPath(ctx, r, 0); ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,0.66)';
    ctx.beginPath(); ctx.ellipse(-r * 0.22, -r * 0.16, r * 0.15, r * 0.08, -0.5, 0, TAU); ctx.fill();

    // 발끝 발톱 — 유리통 벽을 꾹 쥐는 작은 발톱 3개
    var clawA = clamp(grip * 1.15, 0, 1);
    if (clawA > 0.05) {
      drawPawClaw(r * 1.00, -r * 0.58, r * 0.40, clawA);
      drawPawClaw(r * 1.06, r * 0.01, r * 0.42, clawA);
      drawPawClaw(r * 0.99, r * 0.60, r * 0.40, clawA);
    }

    // 유리 눌림 하이라이트 + 압력선 (꾹 누를수록 진해짐)
    var ga = clamp(grip * (0.34 + 0.42 * squeeze) + hit * 0.45, 0, 0.95);
    if (ga > 0.02) {
      ctx.save();
      ctx.globalAlpha *= ga;
      ctx.strokeStyle = '#ffffff'; ctx.lineCap = 'round';
      ctx.lineWidth = 2.4 * B; ctx.shadowColor = 'rgba(255,255,255,0.9)'; ctx.shadowBlur = 6 * B;
      ctx.beginPath(); ctx.ellipse(r * 1.08, 0, r * 0.10, r * 0.72, 0, -Math.PI * 0.42, Math.PI * 0.42); ctx.stroke();
      ctx.shadowBlur = 0; ctx.lineWidth = 1.6 * B;
      ctx.globalAlpha *= 0.55 + 0.45 * squeeze;
      ctx.beginPath(); ctx.moveTo(r * 1.06, -r * 0.50); ctx.lineTo(r * 1.26, -r * 0.64); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(r * 1.06, r * 0.50); ctx.lineTo(r * 1.26, r * 0.64); ctx.stroke();
      ctx.restore();
    }
    ctx.restore();
  }

  function drawShakePaws(so) {
    var g = geo, B = g.base;
    if (!g || shakeAnimT <= 0) return;
    var t = so.e * shakeDurCur;                   // 0 → 1.05s
    var T_IN = SHAKE_PAW_IN, T_OUT = SHAKE_PAW_OUT, T_END = shakeDurCur;
    if (t >= T_END) return;
    var pal = PAW_PALETTES[currentTheme] || PAW_PALETTES.cat;

    var r = 30 * B;                                // 통통한 앞발 반지름
    var gripY = g.oy + g.jarH * 0.44;
    // 등장(0→1 · 앞쪽에서 보이는 슬라이드 인 → 촥!) · 퇴장(가속하며 1→0 · 쏙~)
    var inP = clamp(t / T_IN, 0, 1);
    var outP = clamp((t - T_OUT) / Math.max(0.001, T_END - T_OUT), 0, 1);
    var slide = (1 - Math.pow(1 - inP, 2.4)) * (1 - Math.pow(outP, 1.5));
    // 잡은 상태(등장 끝 ~ 퇴장 시작)
    var grip = clamp((t - T_IN * 0.72) / (T_IN * 0.28), 0, 1) * (1 - outP);
    // 스웨이와 정확히 같은 박자 (so.ph ∈ 약 -1..1 · shakeDir)
    var ph = clamp(so.ph, -1.2, 1.2) * so.env;
    var tilt = shakeDir * ph * 0.105 * grip;       // 유리통과 함께 기우는 회전(감쇠는 so.env)
    var squeeze = Math.abs(ph) * grip;             // 벽을 꾹 누르는 정도
    var hit = clamp(1 - Math.abs(t - T_IN) / 0.10, 0, 1);   // 접촉 순간 "톡" 스쿼시 펄스
    var fade = clamp((T_END - t) / 0.05, 0, 1);

    // 좌·우 그립 중심 (캔버스 안쪽으로 clamp — 390·360 어떤 폭에서도 화면 밖으로 안 나감)
    var gripL = { x: clamp(g.ox + g.frame * 0.55, r + 6, g.w), y: gripY };
    var gripR = { x: clamp(g.ox + g.jarW - g.frame * 0.55, 0, cw - r - 6), y: gripY };

    ctx.save();
    ctx.globalAlpha *= fade;

    for (var s = -1; s <= 1; s += 2) {
      var gc = s < 0 ? gripL : gripR;
      var offX = s < 0 ? -(r + 9 * B) : (cw + r + 9 * B);
      var px = lerp(offX, gc.x, slide);
      var py = gripY + Math.sin(t * 26) * 1.1 * B * grip;
      var edgeX = s < 0 ? -(r * 1.25) : (cw + r * 1.25);
      var edgeY = gripY + r * 0.42;
      drawShakePawArm(px, py, edgeX, edgeY, r, B, pal, ph, tilt);
      drawOneShakePaw(s, px, py, r, B, pal, tilt, squeeze, hit, grip, inP, outP);
      // 접촉 "톡!" 스파크 — 앞발·유리 위에 선명하게 보이도록 앞발 다음에 그린다
      drawPawContactFx(gc, s, t, r, B);
      // 퇴장 반짝임 — 젤리 발이 빠지는 자리에서 작은 별가루 페이드아웃
      if (outP > 0.02 && outP < 0.98) {
        var ea = (1 - outP) * 0.9;
        drawPawStar4(gc.x - s * r * 0.85, gripY - r * 0.55, 5.5 * B * (1 - outP * 0.5), outP * 2.2, '#fff3b0', ea);
        drawPawStar4(gc.x - s * r * 1.15, gripY + r * 0.42, 4.2 * B * (1 - outP * 0.5), -outP * 1.8, '#ffffff', ea);
      }
    }
    ctx.restore();
  }

  function nudgeShakeBtn() {
    if (!els.shakeBtn) return;
    els.shakeBtn.classList.remove('tap-pop');
    void els.shakeBtn.offsetWidth;          // 리플로우 — 연속 탭에도 매번 처음부터 재생
    els.shakeBtn.classList.add('tap-pop');
  }
  function onShakeClick() { nudgeShakeBtn(); requestShake('button'); }

  function onScorePulse() {
    els.score.classList.remove('bump');
    void els.score.offsetWidth;
    els.score.classList.add('bump');
  }

  function updateDanger(dt) {
    // 🐾 흔들기 / 스테이지 클리어 팡! 연출 중에는 위험 타이머가 쌓이지 않는다 (흔들기 후 2.2초까지)
    if (shakeAnimT > 0 || clearQueue.length || time < shakeDangerFreeUntil) {
      dangerTimer = Math.max(0, dangerTimer - dt * 2);
      if (dangerTimer <= 0) dangerActive = false;
      return;
    }
    var over = false;
    for (var i = 0; i < cats.length; i++) {
      var c = cats[i];
      if (c.consumed) continue;
      if (c.special) continue;          // 🌈 조커 · 💣 폭탄은 위험선 타이머에서 제외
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

  // 공용 런 종료 — 게임 오버(위험) / ⏱ 타임 업 둘 다 여기로
  function endRun(titleKey) {
    if (state !== 'playing') return;
    state = 'gameover';
    dangerTimer = 0; dangerActive = false;
    clearQueue = []; stageClearLock = false; shakeAnimT = 0; stopBoardShakeX();
    dragging = false; pointerId = null;
    combo = 0; comboTimer = 0;
    hitstopUntil = 0; comboGlow = 0;
    if (els.comboBanner) els.comboBanner.classList.remove('show');
    if (els.stageAura) els.stageAura.classList.remove('show', 'gold', 'ice');
    if (els.stageRibbon) els.stageRibbon.classList.remove('show');
    hideClearCard(false);
    if (els.feverBurst) els.feverBurst.classList.remove('show');
    if (els.feverBadge) els.feverBadge.classList.remove('show');
    feverUntil = 0; feverBadgeShown = false; feverBadgeSec = -1;
    if (chillActive()) endChill();
    if (els.app) els.app.classList.remove('ta-low');
    hideHint();
    var isRecord = finishRun();
    resultTitleKey = titleKey || 'gameover';
    showResultModal(isRecord);
    reviewAtTime = 0;
    maybeReviewAfterGame(score, time - runStartTime);      // ⭐ 첫 판 게임오버 → 별점·리뷰 팝업 (1회만)
    if (Snd) Snd.gameover();
    if (Snd) Snd.bgmGameOver();
    mainBgmFeverOn = false;
    if (Snd && Snd.mainBgmFever) Snd.mainBgmFever(false);
    vibrate([40, 60, 40]);
    refreshShakeUI();
    refreshDopaUI();
    updateHud();
  }
  function triggerGameOver() { endRun('gameover'); }
  function triggerTimeAttackEnd() {
    if (taEnding) return;
    taEnding = true;
    endRun('taTimeUp');
  }

  /* ============================================================
     🎬 게임 오버 결과 화면 액션 — [다시 하기] / [홈으로] (2.3.0 전면 영상광고)
     · 한 판이 끝나 결과 화면이 뜬 뒤 이 버튼을 누를 때만 전면 영상광고를 1회 시도한다.
     · 앱 시작 즉시·게임 플레이 도중에는 절대 노출하지 않는다 (AdMob 정책).
     · 전면 광고가 없거나(웹 · 2.2.0 이하 구버전 앱) 60초 쿨타임이면 광고 없이 곧바로 진행한다.
     ============================================================ */
  function runResultAction(fn) {
    if (resultActionBusy) return;
    resultActionBusy = true;
    var started = false;
    function proceed() {
      if (started) return;
      started = true;
      resultActionBusy = false;
      fn();
    }
    try {
      if (window.MochiAds && typeof window.MochiAds.showInterstitialGameOver === 'function') {
        window.MochiAds.showInterstitialGameOver(proceed);
        return;
      }
    } catch (e) {}
    proceed();
  }
  function onAgainClick() {
    runResultAction(function () { startGame(); });
  }
  function onHomeClick() {
    runResultAction(function () { goHomeFromResult(); });
  }
  /* 결과 화면 → 타이틀(홈)으로 — 보드 비우고 어트랙트 장면으로 되돌린다 */
  function goHomeFromResult() {
    if (state !== 'gameover') return;
    state = 'title';
    pendingDrops = [];
    removeAllCats();
    particles = []; floaters = [];
    combo = 0; comboTimer = 0; hitstopUntil = 0; comboGlow = 0;
    dangerTimer = 0; dangerActive = false;
    clearQueue = []; stageClearLock = false; shakeAnimT = 0; stopBoardShakeX();
    dragging = false; pointerId = null;
    if (els.comboBanner) els.comboBanner.classList.remove('show');
    if (els.stageAura) els.stageAura.classList.remove('show', 'gold', 'ice');
    if (els.stageRibbon) els.stageRibbon.classList.remove('show');
    if (els.feverBurst) els.feverBurst.classList.remove('show');
    if (els.feverBadge) els.feverBadge.classList.remove('show');
    if (chillActive()) endChill();
    hideHint();
    els.overModal.classList.remove('show');
    els.overModal.setAttribute('aria-hidden', 'true');
    els.app.classList.add('title-mode');
    els.titleOverlay.classList.remove('hide');
    els.titleOverlay.setAttribute('aria-hidden', 'false');
    buildAttract();
    refreshShakeUI();
    refreshDopaUI();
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
      if (!a || a.consumed) continue;
      for (var j = i + 1; j < n; j++) {
        var b = cats[j];
        if (!b || b.consumed) continue;
        var dx = b.body.position.x - a.body.position.x;
        var dy = b.body.position.y - a.body.position.y;
        var rr = a.pr + b.pr + 1.2 * geo.scale;
        if (dx * dx + dy * dy > rr * rr) continue;
        if (a.special || b.special) {
          // 🌈 조커 합체 / 💣 폭탄은 접촉 자체가 도화선 점화(onCollisionStart)
          if (doSpecialContact(a, b)) { any = true; if (a.consumed) break; }
          continue;
        }
        if (a.level !== b.level) continue;
        doMerge(a, b);
        any = true;
        if (a.consumed) break;
      }
    }
    if (any) compactCats();
  }

  function consumeCat(c) {
    if (!c || c.consumed) return;
    c.consumed = true;
    M.Composite.remove(world, c.body);
    catByBody.delete(c.body.id);
  }

  function compactCats() {
    var out = [];
    for (var k = 0; k < cats.length; k++) if (!cats[k].consumed) out.push(cats[k]);
    cats = out;
  }

  function showComboBanner(n) {
    if (n < 3) return;
    var txt, tier;
    if (n >= 10) { txt = '🔥 ' + n + ' LEGEND!!!!'; tier = 3; }
    else if (n >= 7) { txt = '⚡ ' + n + ' FEVER!!!'; tier = 2; }
    else if (n >= 5) { txt = '💥 ' + n + ' COMBO!!'; tier = 1; }
    else { txt = '✨ ' + n + ' COMBO!'; tier = 0; }
    comboBannerInfo = { n: n, text: txt, tier: tier };
    if (!els.comboBanner) return;
    if (els.comboBannerText) els.comboBannerText.textContent = txt;
    els.comboBanner.setAttribute('data-tier', String(tier));
    els.comboBanner.classList.remove('show');
    void els.comboBanner.offsetWidth;
    els.comboBanner.classList.add('show');
  }

  function bumpCombo() {
    var now = time;
    if (now - lastMergeAt <= COMBO_WINDOW) combo++; else combo = 1;
    lastMergeAt = now;
    comboTimer = COMBO_WINDOW + 0.4;
    showComboBanner(combo);
    if (combo > runMaxCombo) runMaxCombo = combo;
    if (combo > (totals.maxCombo || 0)) { totals.maxCombo = combo; checkTitles(); }
    if (combo === 5) dailyEvent('combo5', 1);
    missionOnCombo(combo);
    // ⏱ 타임어택: 콤보 5연속 달성 → 「피버 폭발」 5초 (점수 ×2 + 황금 모찌 보너스)
    if (mode === 'ta' && combo === TA_FEVER_COMBO) triggerFeverExplosion();
    return 1 + 0.25 * (combo - 1);
  }

  /* ✨ 피버(골드) / 쿨 젤리(아이스블루) 화면 테두리 오라 펄스 */
  function pulseAura(kind) {
    auraInfo = { kind: kind, at: time };
    if (!els.stageAura) return;
    els.stageAura.classList.remove('show', 'gold', 'ice');
    els.stageAura.classList.add(kind === 'ice' ? 'ice' : 'gold');
    void els.stageAura.offsetWidth;
    els.stageAura.classList.add('show');
  }

  /* ---------------- 🌈 무지개 조커 & 💣 젤리 폭탄 ---------------- */
  function doSpecialContact(a, b) {
    var sa = a.special, sb = b.special;
    if (a.consumed || b.consumed) return false;
    // 폭탄은 닿는 순간 도화선 점화(0.8초 뒤 폭발) — 여기서는 다른 스페셜만 처리
    if (sa === SPECIAL_BOMB || sb === SPECIAL_BOMB) return false;
    // ✨ 피버 별 모찌 — 닿으면 15초간 모든 합체 점수 ×2 FEVER!
    if (sa === SPECIAL_STAR || sb === SPECIAL_STAR) { triggerFever(sa === SPECIAL_STAR ? a : b); return true; }
    // ❄️ 쿨 젤리 모찌 — 떨어지면 8초간 탄성 0 + 8% 압축 정돈
    if (sa === SPECIAL_ICE || sb === SPECIAL_ICE) { triggerChill(sa === SPECIAL_ICE ? a : b); return true; }
    // 🧲 자석 모찌 — 반경 안 같은 레벨 짝꿍 쌍을 쫙! 끌어당김
    if (sa === SPECIAL_MAGNET || sb === SPECIAL_MAGNET) { fireMagnet(sa === SPECIAL_MAGNET ? a : b); return true; }
    // 🔨 뿅망치 모찌 — 닿는 첫 모찌를 콩! +2단계 점프 진화
    // 🔨 거대 뿅망치 — 휘익! 쿵!! 두 줄 폭발 (바닥·벽·다른 모찌에 닿는 순간, onCollisionStart)
    if (sa === SPECIAL_HAMMER || sb === SPECIAL_HAMMER) return false;
    var cfg = specialConfig(activeStage());
    // 🌈 조커 + 🌈 조커 → 보너스 점수 + 무지개 폭발
    if (sa === SPECIAL_RAINBOW && sb === SPECIAL_RAINBOW) {
      var mx = (a.body.position.x + b.body.position.x) / 2;
      var my = (a.body.position.y + b.body.position.y) / 2;
      var jvr = Math.max(a.vr, b.vr);
      consumeCat(a); consumeCat(b);
      var mult = bumpCombo();
      var pts = Math.round(SP_BONUS.jokerDuo * mult * cfg.bonusMult);
      specialStats.jokerDuo++; specialStats.specialBonus += pts;
      noteSpecial();
      addScore(pts);
      onScorePulse();
      fxRainbowBurst(mx, my, jvr, true);
      addFloater(mx, my - jvr * 0.95, tr('wildWord'), 'wild', 30, 1.5);
      addFloater(mx, my - jvr * 0.95 + 26 * geo.base, '+' + fmt(pts), 'gold', 24, 1.35);
      if (combo >= 2) addFloater(mx + 8, my - jvr * 0.95 - 30 * geo.base, tr('comboWord') + ' x' + combo + '!', 'combo', 19, 1.15);
      if (Snd) { if (Snd.rainbow) Snd.rainbow(); if (Snd.grand) Snd.grand(); }
      vibrate([25, 35, 25, 35, 70]);
      shake(5, 0.4);
      return true;
    }
    // 🌈 조커 + 일반 모찌 → 즉시 그 모찌를 다음 단계(Lv+1)로 진화 합체!
    if (sa === SPECIAL_RAINBOW || sb === SPECIAL_RAINBOW) {
      var joker = sa === SPECIAL_RAINBOW ? a : b;
      var other = sa === SPECIAL_RAINBOW ? b : a;
      if (other.level >= LEVELS) {
        // Lv11 그랜드 왕모찌 — 더 진화할 수 없으니 조커만 사라지고 보너스
        var ox = other.body.position.x, oy = other.body.position.y;
        consumeCat(joker);
        var bp = Math.round(SP_BONUS.grandTouch * cfg.bonusMult);
        specialStats.specialBonus += bp;
        addScore(bp); onScorePulse();
        fxRainbowBurst(ox, oy, other.vr, false);
        addFloater(ox, oy - other.vr * 0.95, tr('wildWord'), 'wild', 26, 1.25);
        addFloater(ox, oy - other.vr * 0.95 + 26 * geo.base, '+' + fmt(bp), 'gold', 22, 1.2);
        if (Snd && Snd.rainbow) Snd.rainbow();
        vibrate([16, 20, 16]);
        return true;
      }
      return jokerEvolve(joker, other, cfg);
    }
    return false;
  }

  function jokerEvolve(joker, other, cfg) {
    var mid = {
      x: (joker.body.position.x + other.body.position.x) / 2,
      y: (joker.body.position.y + other.body.position.y) / 2
    };
    consumeCat(joker); consumeCat(other);
    var newLevel = other.level + 1;
    mergesCount++;
    totals.merges = (totals.merges || 0) + 1;
    dailyEvent('merges', 1);
    specialStats.rainbowMerges++;
    noteSpecial();
    var isKingEvolve = newLevel >= LEVELS;
    if (isKingEvolve) specialStats.kingEvolve++;
    var mult = bumpCombo();
    var pr = physRadius(newLevel);
    var x = clamp(mid.x, geo.x0 + pr * 1.01, geo.x1 - pr * 1.01);
    var y = clamp(mid.y, geo.y0 + pr * 1.01, geo.y1 - pr * 1.01);
    var born = addCat(newLevel, x, y, { pop: true, vy: -0.8 });
    born.sq.s = -0.36;
    born.sq.v = 3.4 + newLevel * 0.22;
    discover(newLevel);
    missionOnLevel(newLevel);
    var pts = isKingEvolve
      ? Math.round(SP_BONUS.kingTouch * cfg.bonusMult * mult * feverMult())          // Lv10 대왕 모찌 → Lv11 + 보너스 점수 폭발!
      : Math.round((MERGE_BASE[newLevel] + SP_BONUS.jokerEvolve) * cfg.bonusMult * mult * feverMult());
    if (feverActive()) specialStats.feverMerges++;
    specialStats.specialBonus += pts;
    addScore(pts);
    onScorePulse();
    var vr = visualRadius(newLevel);
    fxRainbowBurst(x, y, vr, isKingEvolve);
    fxMerge(newLevel, x, y);
    addFloater(x, y - vr * 0.95, tr('wildWord'), 'wild', isKingEvolve ? 36 : 30, 1.4);
    addFloater(x, y - vr * 0.95 + 26 * geo.base, '+' + fmt(pts), 'gold', isKingEvolve ? 30 : 26, 1.25);
    if (combo >= 2) {
      addFloater(x + 8, y - vr * 0.95 - 32 * geo.base, tr('comboWord') + ' x' + combo + '!', 'combo', 21, 1.2);
    }
    if (isKingEvolve) {
      fxHighLevel(LEVELS, x, y);            // 무지개 콘페티 샤워 + 황금 후광 + 팡파르 + 축하 배너
      if (Snd && Snd.rainbow) Snd.rainbow();
      if (Snd && Snd.merge) Snd.merge(combo, newLevel);
      return true;
    }
    shake(newLevel >= 8 ? 3 : 1.6, 0.3);
    vibrate(newLevel >= 8 ? [16, 20, 16] : [15]);
    if (newLevel >= 7) fxHighLevel(newLevel, x, y);
    if (Snd && Snd.rainbow) Snd.rainbow();
    if (Snd && Snd.merge) Snd.merge(combo, newLevel);
    return true;
  }

  /* ---------------- 🧲 자석 모찌 — 반경 안 같은 레벨 짝꿍 쌍을 쫙! 끌어당겨 연쇄 합체 유도 ---------------- */
  function fxMagnetWave(x, y, R) {
    particles.push({ type: 'ring', x: x, y: y, r0: R * 0.14, r1: R, life: 0, max: 0.5, color: '255,120,150', width: 5.5 });
    particles.push({ type: 'ring', x: x, y: y, r0: R * 0.08, r1: R * 0.82, life: -0.06, max: 0.52, color: '110,170,255', width: 4.5 });
    particles.push({ type: 'flash', x: x, y: y, life: 0, max: 0.3, size: R * 0.75, color: '255,230,240' });
    var cols = ['#ff7aa8', '#ff9bb8', '#7fb4ff', '#a8d4ff', '#ffffff', '#ffd0dc'];
    for (var i = 0; i < 22; i++) {
      var a = rand(0, TAU), sp = rand(80, 280);
      particles.push({
        type: Math.random() < 0.6 ? 'heart' : 'spark',
        x: x + rand(-10, 10), y: y + rand(-10, 10),
        vx: Math.cos(a) * sp, vy: Math.sin(a) * sp - rand(20, 90),
        life: 0, max: rand(0.5, 0.95), size: rand(5, 10), color: pick(cols),
        rot: rand(0, TAU), vr: rand(-6, 6), grav: 160
      });
    }
  }

  function fireMagnet(magnet) {
    if (!magnet || magnet.consumed || magnet.special !== SPECIAL_MAGNET) return false;
    var cfg = specialConfig(activeStage());
    var R = cfg.magnetRadius * geo.scale;
    var mx = magnet.body.position.x, my = magnet.body.position.y;
    consumeCat(magnet);
    specialStats.magnetPulls++;
    noteSpecial();
    var IMP = 277.8, i, c;
    // 반경 안 일반 모찌를 레벨별로 모아 가까운 순으로 짝꿍(pair) 만들기
    var groups = {};
    for (i = 0; i < cats.length; i++) {
      c = cats[i];
      if (c.consumed || c.special) continue;
      var dx = c.body.position.x - mx, dy = c.body.position.y - my;
      var d = Math.sqrt(dx * dx + dy * dy);
      if (d > R + c.pr * 0.6) continue;
      (groups[c.level] || (groups[c.level] = [])).push({ c: c, d: d });
    }
    var pairList = [];
    for (var key in groups) {
      if (!groups.hasOwnProperty(key)) continue;
      var arr = groups[key];
      arr.sort(function (p, q) { return p.d - q.d; });
      for (var j = 0; j + 1 < arr.length; j += 2) pairList.push({ a: arr[j].c, b: arr[j + 1].c, d: arr[j].d + arr[j + 1].d });
    }
    pairList.sort(function (p, q) { return p.d - q.d; });
    var pairs = 0, pts = 0;
    for (var pi = 0; pi < pairList.length && pairs < cfg.magnetMaxPairs; pi++) {
      var pa = pairList[pi].a, pb = pairList[pi].b;
      if (pa.consumed || pb.consumed) continue;
      var ax = pa.body.position.x, ay = pa.body.position.y;
      var bx = pb.body.position.x, by = pb.body.position.y;
      var ddx = bx - ax, ddy = by - ay;
      var dist = Math.max(1, Math.sqrt(ddx * ddx + ddy * ddy));
      var ux = ddx / dist, uy = ddy / dist;
      var pull = 5.6;                         // 강한 자기장 끌림 (한 프레임 Δv)
      var lift = 1.6;
      M.Body.applyForce(pa.body, pa.body.position, { x: ux * pull * pa.body.mass / IMP, y: (uy * pull - lift) * pa.body.mass / IMP });
      M.Body.applyForce(pb.body, pb.body.position, { x: -ux * pull * pb.body.mass / IMP, y: (-uy * pull - lift) * pb.body.mass / IMP });
      magnetLocks.push({ a: pa, b: pb, until: time + 0.7 });   // 0.7초 자기장 잠금 — 서로 바짝 끌려와 합체
      // ⚡ 자기장 전격 아크 + 스파크 궤적
      particles.push({ type: 'bolt', a: pa, b: pb, x1: ax, y1: ay, x2: bx, y2: by, color: pairs % 2 ? '255,150,200' : '150,200,255', life: 0, max: 0.18, vx: 0, vy: 0, grav: 0, seed: rand(0, 100) });
      fxSparklesAt((ax + bx) / 2, (ay + by) / 2, 4, 150, 0.01, ['#ff9bb8', '#a8d4ff', '#ffffff']);
      M.Body.setAngularVelocity(pa.body, clamp(pa.body.angularVelocity + rand(-0.8, 0.8), -1.4, 1.4));
      M.Body.setAngularVelocity(pb.body, clamp(pb.body.angularVelocity + rand(-0.8, 0.8), -1.4, 1.4));
      pa.sq.v += 1.5; pb.sq.v += 1.5;
      pairs++;
      pts += Math.round(SP_BONUS.magnetPair * cfg.bonusMult);
    }
    // 반경 안 모든 모찌를 자석 쪽으로 살짝 당김 (자기장 파동)
    for (i = 0; i < cats.length; i++) {
      c = cats[i];
      if (c.consumed) continue;
      var gx = mx - c.body.position.x, gy = my - c.body.position.y;
      var gd = Math.sqrt(gx * gx + gy * gy) || 1;
      if (gd > R) continue;
      var tug = clamp(1 - gd / R, 0, 1) * 2.0;
      M.Body.applyForce(c.body, c.body.position, { x: (gx / gd) * tug * c.body.mass / IMP, y: (gy / gd) * tug * c.body.mass / IMP });
      c.sq.v += 0.6;
    }
    specialStats.magnetPairs += pairs;
    if (pts > 0) { specialStats.specialBonus += pts; addScore(pts); onScorePulse(); }
    fxMagnetWave(mx, my, R);
    addFloater(mx, my - magnet.vr * 0.85, tr('magnetWord'), 'magnet', 28, 1.35);
    if (pairs > 0) addFloater(mx, my - magnet.vr * 0.85 + 24 * geo.base, '+' + fmt(pts), 'gold', 22, 1.2);
    if (Snd && Snd.magnet) Snd.magnet();
    vibrate([16, 22, 16]);
    shake(2.4, 0.28);
    compactCats();
    return true;
  }

  /* ---------------- ✨ 피버 별 모찌 — 15초간 모든 합체 점수 ×2! ---------------- */
  function fxFeverBurst(x, y, vr) {
    particles.push({ type: 'ring', x: x, y: y, r0: vr * 0.4, r1: vr * 4.2, life: 0, max: 0.6, color: '255,220,90', width: 6 });
    particles.push({ type: 'ring', x: x, y: y, r0: vr * 0.2, r1: vr * 3.2, life: -0.06, max: 0.55, color: '255,248,200', width: 4 });
    particles.push({ type: 'flash', x: x, y: y, life: 0, max: 0.34, size: vr * 3.2, color: '255,246,190' });
    var cols = ['#ffe27a', '#fff3b0', '#ffd04a', '#ffbf3a', '#ffffff'];
    for (var i = 0; i < 36; i++) {
      var a = rand(0, TAU), sp = rand(100, 340);
      particles.push({
        type: 'star', x: x + rand(-vr * 0.3, vr * 0.3), y: y + rand(-vr * 0.3, vr * 0.3),
        vx: Math.cos(a) * sp, vy: Math.sin(a) * sp - rand(30, 130),
        life: -rand(0, 0.05), max: rand(0.6, 1.25), size: rand(5, 11), color: pick(cols),
        rot: rand(0, TAU), vr: rand(-7, 7), grav: 150
      });
    }
  }

  function triggerFever(star) {
    if (!star || star.consumed || star.special !== SPECIAL_STAR) return false;
    var cfg = specialConfig(activeStage());
    var sx = star.body.position.x, sy = star.body.position.y, svr = star.vr;
    consumeCat(star);
    feverUntil = time + cfg.feverDuration;
    feverCount++;
    specialStats.feverTriggers++;
    noteSpecial();
    dailyEvent('fever', 1);
    var pts = Math.round(SP_BONUS.feverStar * cfg.bonusMult * feverMult());
    specialStats.specialBonus += pts;
    addScore(pts); onScorePulse();
    fxFeverBurst(sx, sy, svr);
    pulseAura('gold');
    addFloater(sx, sy - svr * 0.8, tr('feverWord'), 'fever', 30, 1.55);
    addFloater(sx, sy - svr * 0.8 + 26 * geo.base, '+' + fmt(pts), 'gold', 22, 1.2);
    if (Snd && Snd.fever) Snd.fever();
    vibrate([22, 30, 22, 30, 60]);
    shake(4.2, 0.36);
    compactCats();
    return true;
  }

  /* ---------------- 🔨 거대 황금 뿅망치 — 휘익! 쿵!! 가로 두 줄 폭발! ----------------
     망치 모찌가 바닥·벽·다른 모찌에 닿으면 화면 위에서 거대 황금 뿅망치가 내려찍는다.
     착탄 지점 y 기준 위아래 ±1.1×평균 모찌 지름(두 줄 높이) · 유리통 가로 전폭의 일반 모찌(Lv1~9)를
     한꺼번에 펑! 펑! 폭발 제거(+60×Lv). Lv10/Lv11 대왕 모찌는 안전 보호 + 큰 보너스(+300/+500) + 맑은 딩! */
  function avgMochiDiameter() {
    var s = 0;
    for (var i = 0; i < 5; i++) s += LEVEL_R[i];          // Lv1~5 평균 (실전에서 가장 흔한 크기)
    return (s / 5) * 2 * geo.scale;
  }

  function triggerBigHammer(hammer, other, pair) {
    if (!hammer || hammer.consumed || hammer.special !== SPECIAL_HAMMER) return false;
    if (hammer._smashAt != null) return false;
    var hb = hammer.body;
    var hx = hb.position.x, hy = hb.position.y;
    var ix = hx, iy = hy;
    if (other && !other.consumed) {
      ix = (hx + other.body.position.x) / 2;
      iy = other.body.position.y;
    } else if (pair && pair.collision) {
      var sp = pair.collision.supports && pair.collision.supports[0];
      if (sp) { ix = sp.x; iy = sp.y; }
      else iy = hy + hammer.pr;
    }
    ix = clamp(ix, geo.x0 + 10, geo.x1 - 10);
    var band = avgMochiDiameter() * HAMMER_BAND_K;         // 착탄 y 기준 위아래 ±band = 두 줄 높이
    // 바닥에 닿은 경우에는 밴드가 통 안쪽 ‘두 줄’을 덮도록 안쪽으로 살짝 보정
    iy = clamp(iy, geo.y0 + band * 0.6, geo.y1 - band * 0.55);
    var fx = { t0: time, tx: ix, ty: iy, band: band, vr: hammer.vr, dur: HAMMER_FX_DUR, hit: time + HAMMER_SWING, done: false };
    hammer._smashAt = time;
    consumeCat(hammer);
    hammerFx.push(fx);
    hammerPending.push(fx);
    if (Snd && Snd.hammerSwing) Snd.hammerSwing();
    compactCats();
    return true;
  }

  function applyBigHammerBlast(fx) {
    if (!fx || fx.done) return;
    fx.done = true;
    var bx = fx.tx, by = fx.ty, band = fx.band;
    var yTop = by - band, yBot = by + band;
    var killed = 0, total = 0, protectedN = 0;
    for (var i = 0; i < cats.length; i++) {
      var c = cats[i];
      if (c.consumed || c.special) continue;               // 다른 스페셜은 휩쓸지 않는다
      var cx = c.body.position.x, cy = c.body.position.y;
      if (cy < yTop || cy > yBot) continue;                // 두 줄 밴드 밖은 안전
      if (c.level >= LEVELS - 1) {
        // Lv10 · Lv11 대왕 모찌 — 안전 보호 + 큰 보너스 + 맑은 딩!
        var kingPts = HAMMER_KING_BONUS[c.level >= LEVELS ? 1 : 0];
        total += kingPts; protectedN++;
        specialStats.hammerBigs++; specialStats.hammerProtected++;
        c.sq.v += 1.5;
        fxSparkleBurst(cx, cy, 18, 250);
        addFloater(cx, cy - c.vr * 0.95, tr('dingWord') + ' +' + fmt(kingPts), 'gold', 24, 1.4);
        if (Snd && Snd.ding) Snd.ding();
        continue;
      }
      // 일반 모찌 Lv1~9 — 펑! 펑! 폭발 제거 + 보너스 점수(+60, +120, +180 …)
      var pts = HAMMER_KILL_BASE * c.level;
      var vr = c.vr;
      consumeCat(c);
      killed++; total += pts;
      particles.push({ type: 'flash', x: cx, y: cy, life: 0, max: 0.3, size: vr * 2.5, color: '255,236,170' });
      fxJellyBurst(cx, cy, vr, 9 + Math.min(10, c.level * 2));
      fxCrumbBurst(cx, cy, 4, vr);
      fxSparklesAt(cx, cy, 4 + Math.min(4, c.level), 230, 0.01, ['#ffe27a', '#fff6c9', '#ffffff', '#ffb3cc']);
      addFloater(cx, cy - vr * 0.7, '+' + fmt(pts), 'gold', 21, 1.2, Math.min(0.32, killed * 0.035));   // 후루룩 순차 팝업
    }
    // 황금 충격파 — 두 줄 밴드 전체 번쩍 + 링 + 별 파편 + 찍힘 스파크 + 양쪽 황금 웨이브
    particles.push({ type: 'band', x0: geo.x0, x1: geo.x1, y0: yTop, y1: yBot, life: 0, max: 0.5, color: '255,215,90' });
    particles.push({ type: 'ring', x: bx, y: by, r0: 14, r1: band * 1.45, life: 0, max: 0.42, color: '255,215,90', width: 8 });
    particles.push({ type: 'ring', x: bx, y: by, r0: 8, r1: band * 1.1, life: -0.05, max: 0.46, color: '255,248,200', width: 4 });
    particles.push({ type: 'flash', x: bx, y: by, life: 0, max: 0.34, size: band * 2.4, color: '255,238,170' });
    particles.push({ type: 'strike', x: bx, y: by, size: band * 1.25, color: '255,248,210', life: 0, max: 0.28, vx: 0, vy: 0, grav: 0, rot: rand(0, TAU) });
    particles.push({ type: 'wave', x: bx, y: by, r0: band * 0.55, r1: geo.innerW * 0.9, life: 0, max: 0.46, color: '255,215,90', width: 8, vx: 0, vy: 0, grav: 0 });
    particles.push({ type: 'wave', x: bx, y: by, r0: band * 0.38, r1: geo.innerW * 0.68, life: -0.06, max: 0.42, color: '255,246,200', width: 5, vx: 0, vy: 0, grav: 0 });
    fxSparkleBurst(bx, by, 20, 300);
    addFloater(bx, Math.max(geo.y0 + 30, by - band * 0.45), tr('smashWord'), 'boom', 38, 1.05);
    if (killed) specialStats.hammerKills += killed;
    specialStats.hammerBonks++;
    noteSpecial();
    if (total > 0) { specialStats.specialBonus += total; addScore(total); onScorePulse(); }
    shake(8.5, 0.5);
    vibrate([40, 50, 40, 50, 90]);
    if (Snd) { if (Snd.hammerSmash) Snd.hammerSmash(); if (killed && Snd.clearPop) Snd.clearPop(Math.min(6, killed + 1)); }
    lastHammer = {
      at: +time.toFixed(2), x: Math.round(bx), y: Math.round(by), band: Math.round(band),
      yTop: Math.round(yTop), yBot: Math.round(yBot), killed: killed, protectedBig: protectedN, bonus: total
    };
    compactCats();
  }

  /* ---------------- ❄️ 쿨 젤리 모찌 — 8초간 탄성 0 + 8% 압축 정돈 ---------------- */
  function applyChillToCat(c) {
    if (!c || c.consumed || c._chilled) return;
    var b = c.body;
    c._chilled = true;
    c._chillOrig = { rest: b.restitution, fr: b.friction, fs: b.frictionStatic, fa: b.frictionAir };
    b.restitution = 0;
    b.friction = 0.78;
    b.frictionStatic = 1.05;
    b.frictionAir = 0.012;
    var k = SPECIAL_CFG.chillScale;
    M.Body.scale(b, k, k);
    c.pr *= k; c.vr *= k;
    // 차분히 가라앉게 — 튕김·미끄럼 속도 감쇠
    var v = b.velocity;
    M.Body.setVelocity(b, { x: v.x * 0.4, y: v.y * 0.4 });
    M.Body.setAngularVelocity(b, b.angularVelocity * 0.3);
  }

  function restoreChillCat(c) {
    if (!c || !c._chilled) return;
    c._chilled = false;
    var o = c._chillOrig; c._chillOrig = null;
    if (c.consumed || !o) return;
    var b = c.body;
    b.restitution = o.rest; b.friction = o.fr; b.frictionStatic = o.fs; b.frictionAir = o.fa;
    var inv = 1 / SPECIAL_CFG.chillScale;
    M.Body.scale(b, inv, inv);
    c.pr /= SPECIAL_CFG.chillScale; c.vr /= SPECIAL_CFG.chillScale;
    var px = clamp(b.position.x, geo.x0 + c.pr + 1, geo.x1 - c.pr - 1);
    var py = clamp(b.position.y, geo.y0 + c.pr + 1, geo.y1 - c.pr - 1);
    M.Body.setPosition(b, { x: px, y: py });
    var v = b.velocity;
    M.Body.setVelocity(b, { x: v.x * 0.3, y: v.y * 0.3 });
  }

  function fxChillBurst(x, y, vr) {
    particles.push({ type: 'ring', x: x, y: y, r0: vr * 0.4, r1: Math.max(geo.innerW * 0.9, vr * 4), life: 0, max: 0.7, color: '150,225,255', width: 6 });
    particles.push({ type: 'ring', x: x, y: y, r0: vr * 0.2, r1: vr * 3.2, life: -0.06, max: 0.55, color: '225,250,255', width: 4 });
    particles.push({ type: 'flash', x: x, y: y, life: 0, max: 0.34, size: vr * 3.0, color: '210,245,255' });
    var cols = ['#bfe9ff', '#e6faff', '#8fd8ff', '#ffffff', '#a8f0e0'];
    for (var i = 0; i < 30; i++) {
      var a = rand(0, TAU), sp = rand(80, 300);
      particles.push({
        type: Math.random() < 0.55 ? 'star' : 'spark',
        x: x + rand(-vr * 0.3, vr * 0.3), y: y + rand(-vr * 0.3, vr * 0.3),
        vx: Math.cos(a) * sp, vy: Math.sin(a) * sp - rand(20, 110),
        life: 0, max: rand(0.7, 1.35), size: rand(4, 9), color: pick(cols),
        rot: rand(0, TAU), vr: rand(-5, 5), grav: 70
      });
    }
  }

  function triggerChill(ice) {
    if (!ice || ice.consumed || ice.special !== SPECIAL_ICE) return false;
    var cfg = specialConfig(activeStage());
    var ix = ice.body.position.x, iy = ice.body.position.y, ivr = ice.vr;
    consumeCat(ice);
    chillUntil = time + cfg.chillDuration;
    chillCount++;
    specialStats.chillTriggers++;
    noteSpecial();
    for (var i = 0; i < cats.length; i++) applyChillToCat(cats[i]);
    var pts = Math.round(SP_BONUS.iceCool * cfg.bonusMult);
    specialStats.specialBonus += pts;
    addScore(pts); onScorePulse();
    fxChillBurst(ix, iy, ivr);
    pulseAura('ice');
    addFloater(ix, iy - ivr * 0.85, tr('chillWord'), 'chill', 28, 1.4);
    addFloater(ix, iy - ivr * 0.85 + 24 * geo.base, '+' + fmt(pts), 'gold', 21, 1.2);
    if (Snd && Snd.chill) Snd.chill();
    vibrate([14, 20, 14]);
    shake(2, 0.25);
    compactCats();
    return true;
  }

  function endChill() {
    chillUntil = 0;
    for (var i = 0; i < cats.length; i++) {
      var c = cats[i];
      if (c.consumed || !c._chilled) continue;
      restoreChillCat(c);
    }
  }

  /* ---------------- 💣 젤리 폭탄 — 0.8초 도화선 → 펑!! ---------------- */
  function armBomb(cat, delay) {
    if (!cat || cat.consumed || cat.special !== SPECIAL_BOMB || cat.fuseStarted) return;
    cat.fuseStarted = true;
    cat.fuseAt = time;
    cat.fuseDur = delay == null ? BOMB_FUSE_TIME : delay;
    cat.fuseEnd = time + cat.fuseDur;
    if (Snd && Snd.bombFuse) Snd.bombFuse();
    var x = cat.body.position.x, y = cat.body.position.y;
    addFloater(x, y - cat.vr * 1.45, tr('fuseWord'), 'fuse', 20, Math.min(0.9, cat.fuseDur + 0.08));
    cat.sq.v += 1.6;
  }

  function explodeBomb(bomb) {
    if (!bomb || bomb.consumed || bomb.special !== SPECIAL_BOMB) return;
    var bx = bomb.body.position.x, by = bomb.body.position.y;
    var cfg = specialConfig(activeStage());
    var R = cfg.bombRadius * geo.scale;
    consumeCat(bomb);
    var mult = Math.max(1, 1 + 0.25 * (combo - 1));
    var victims = [], protectedBig = [], chain = [], starTriggers = [];
    for (var i = 0; i < cats.length; i++) {
      var c = cats[i];
      if (c.consumed || c === bomb) continue;
      var dx = c.body.position.x - bx, dy = c.body.position.y - by;
      var d = Math.sqrt(dx * dx + dy * dy);
      if (d > R + c.pr * 0.6) continue;
      if (c.special === SPECIAL_BOMB) chain.push(c);
      else if (c.special === SPECIAL_STAR) starTriggers.push(c);        // ✨ 피버 별 — 폭발에 닿으면 터지며 FEVER!
      else if (c.special) victims.push({ cat: c, d: d });               // 🌈🧲🔨❄️ 스페셜도 반경 안이면 휩쓸림
      else if (c.level >= LEVELS - 1) protectedBig.push(c);   // Lv10 · Lv11 대왕은 보호 + 큰 점수!
      else if (c.level >= 1) victims.push({ cat: c, d: d });
    }
    victims.sort(function (p, q) { return p.d - q.d; });
    var removed = 0, total = 0;
    for (var v = 0; v < victims.length && removed < cfg.bombMaxRemove; v++) {
      var vc = victims[v].cat;
      if (vc.consumed) continue;
      var vx = vc.body.position.x, vy = vc.body.position.y;
      var base = vc.special ? 60 : (CLEAR_BONUS[vc.level - 1] || 20);
      var pts = Math.round(base * 1.2 * cfg.bonusMult * mult);
      consumeCat(vc);
      removed++;
      total += pts;
      // 터지는 순간: 하얀 팝 + 젤리 파편 + 점수 팝업
      particles.push({ type: 'flash', x: vx, y: vy, life: 0, max: 0.3, size: vc.vr * 2.6, color: '255,220,235' });
      fxJellyBurst(vx, vy, vc.vr, 8 + Math.min(10, vc.level * 2));
      addFloater(vx, vy - vc.vr * 0.7, '+' + fmt(pts), 'gold', 21, 1.15);
    }
    for (var p = 0; p < protectedBig.length; p++) {
      var pc = protectedBig[p];
      if (pc.consumed) continue;
      var ppts = Math.round(BOMB_PROTECT_BONUS[pc.level >= LEVELS ? 1 : 0] * cfg.bonusMult * mult);
      total += ppts;
      specialStats.bombProtected++;
      pc.sq.v += 1.2;
      addFloater(pc.body.position.x, pc.body.position.y - pc.vr * 0.85, tr('protectWord') + ' +' + fmt(ppts), 'gold', 20, 1.3);
    }
    for (var ch = 0; ch < chain.length; ch++) armBomb(chain[ch], BOMB_CHAIN_DELAY);
    for (var st = 0; st < starTriggers.length; st++) if (!starTriggers[st].consumed) triggerFever(starTriggers[st]);
    // 폭풍이 반경 안팎의 남은 모찌를 살짝 밀쳐낸다
    var IMP = 277.8;
    for (var w = 0; w < cats.length; w++) {
      var wc = cats[w];
      if (wc.consumed || wc.special === SPECIAL_BOMB) continue;
      var wx = wc.body.position.x - bx, wy = wc.body.position.y - by;
      var wd = Math.sqrt(wx * wx + wy * wy) || 1;
      if (wd > R * 1.5) continue;
      var pow = clamp(1 - wd / (R * 1.5), 0, 1) * (wc.level >= LEVELS - 1 ? 4 : 8);
      M.Body.applyForce(wc.body, wc.body.position, { x: (wx / wd) * pow * wc.body.mass / IMP, y: (wy / wd) * pow * wc.body.mass / IMP - 2 * wc.body.mass / IMP });
      wc.sq.v += 1.2;
    }
    // 펑!! 연출 — 섬광·링·만화풍 버블 링·젤리 파편·미세 화면 흔들림
    particles.push({ type: 'flash', x: bx, y: by, life: 0, max: 0.4, size: R * 1.5, color: '255,236,180' });
    particles.push({ type: 'ring', x: bx, y: by, r0: R * 0.25, r1: R * 1.25, life: 0, max: 0.42, color: '255,150,190', width: 7 });
    particles.push({ type: 'ring', x: bx, y: by, r0: R * 0.15, r1: R * 1.05, life: -0.05, max: 0.5, color: '255,240,170', width: 4 });
    particles.push({ type: 'bubble', x: bx, y: by, r0: R * 0.2, r1: R * 1.18, life: 0, max: 0.5, color: '#ff8fb0', width: 10, vx: 0, vy: 0, grav: 0 });
    particles.push({ type: 'bubble', x: bx, y: by, r0: R * 0.12, r1: R * 0.82, life: -0.06, max: 0.46, color: '#8fd3ff', width: 7, vx: 0, vy: 0, grav: 0 });
    fxJellyBurst(bx, by, Math.max(24, R * 0.55), 28);
    fxSparkleBurst(bx, by, 14, 230);
    fxSparklesAt(bx, by, 12, 280, 0.05, ['#ffe27a', '#fff3b0', '#ffd0e0']);
    addFloater(bx, by - bomb.vr * 0.55, tr('boomWord'), 'boom', 34, 1.05);
    if (total > 0) {
      specialStats.specialBonus += total;
      addScore(total);
      onScorePulse();
    }
    specialStats.bombExplosions++;
    specialStats.bombKills += removed;
    noteSpecial();
    shake(5 + Math.min(7, R * 0.025), 0.4);
    vibrate([35, 45, 35, 45, 80]);
    if (Snd) { if (Snd.boom) Snd.boom(); if (Snd.pop) Snd.pop(); }
    compactCats();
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
    totals.merges = (totals.merges || 0) + 1;
    dailyEvent('merges', 1);
    var mult = bumpCombo();

    if (newLevel > LEVELS) {
      // 두 그랜드 왕모찌가 만났다 — 초대형 축하!
      var gpts = Math.round(GRAND_BONUS * mult * feverMult());
      if (feverActive()) specialStats.feverMerges++;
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
    var born = addCat(newLevel, x, y, { pop: true, vy: -0.8 });
    // ✨ 쫀득한 젤리 바운스 — 새로 태어난 모찌가 쭉 늘며 통통 튀고 자리 잡는다
    born.sq.s = -0.36;
    born.sq.v = 3.4 + newLevel * 0.22;
    discover(newLevel);
    missionOnLevel(newLevel);

    var base = MERGE_BASE[newLevel] || 0;
    var feverNow = feverActive();
    var pts = Math.round(base * mult * (feverNow ? FEVER_MULT : 1));
    if (feverNow) specialStats.feverMerges++;
    addScore(pts);
    onScorePulse();

    var vr = visualRadius(newLevel);
    fxMerge(newLevel, x, y);
    addFloater(x, y - vr * 0.95, '+' + fmt(pts) + (feverNow ? ' ×2' : ''), feverNow ? 'fever' : 'score', newLevel >= 8 ? 38 : 30, 1.25);
    if (combo >= 2) {
      addFloater(x + 8, y - vr * 0.95 - 32 * geo.base, tr('comboWord') + ' x' + combo + '!', 'combo', 21, 1.2);
    }
    if (Snd) Snd.merge(combo, newLevel);
    vibrate(newLevel >= 8 ? [16, 20, 16] : [15]);
    if (newLevel >= 6) shake(1.4 + newLevel * 0.42, 0.28);
    // ✨ Lv.7~10 히트스톱 + 고드레이 + 스파클 폭죽 · Lv.11 무지개 샤워 + 황금 후광 + 팡파르 + 축하 배너
    if (newLevel >= 7) fxHighLevel(newLevel, x, y);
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

  function addFloater(x, y, text, style, size, maxLife, delay) {
    var styles = {
      score: { fill: '#ffe14d', stroke: '#7b431b' },
      combo: { fill: '#ff5f96', stroke: '#ffffff' },
      gold: { fill: '#ffd23e', stroke: '#7b431b' },
      grand: { fill: '#fff2ae', stroke: '#8a4a1d' },
      info: { fill: '#ffffff', stroke: 'rgba(90,50,20,0.85)' },
      wild: { fill: '#ffe9ff', stroke: '#a13a8f' },
      fuse: { fill: '#fff3a8', stroke: '#8a2a1e' },
      boom: { fill: '#ffe14d', stroke: '#b01e4a' },
      fever: { fill: '#fff3a0', stroke: '#b06a10' },
      magnet: { fill: '#e9f3ff', stroke: '#3a4fa8' },
      bonk: { fill: '#fff6d8', stroke: '#9a5316' },
      chill: { fill: '#e8fbff', stroke: '#247a9a' }
    };
    var st = styles[style] || styles.score;
    floaters.push({
      x: x, y: y, text: text, size: size || 22,
      fill: st.fill, stroke: st.stroke,
      life: -(delay || 0), max: maxLife || 1.1, pop: 0, vy: -46
    });
  }

  function fxMerge(level, x, y) {
    var vr = visualRadius(level);
    var c = Math.min(1, level / 11);
    // ① 이중 쇼크웨이브 링 — 레벨이 클수록 크게 퍼지고 바깥 링은 살짝 늦게 따라온다
    particles.push({
      type: 'ring', x: x, y: y, r0: vr * 0.62, r1: vr * (1.9 + 1.5 * c),
      life: 0, max: 0.42 + 0.22 * c, color: level >= 10 ? '255,214,88' : '255,240,170', width: 3 + 3.4 * c
    });
    particles.push({
      type: 'ring', x: x, y: y, r0: vr * 0.42, r1: vr * (2.7 + 1.9 * c),
      life: -0.055, max: 0.5 + 0.26 * c, color: level >= 9 ? '255,226,130' : '255,255,255', width: 2 + 1.8 * c
    });
    particles.push({ type: 'flash', x: x, y: y, life: 0, max: 0.26, size: vr * 2.1, color: '255,236,170' });
    // ② 별가루 · 반짝 스파크
    var nSpark = 10 + level * 2;
    for (var i = 0; i < nSpark; i++) {
      var a = Math.random() * TAU, sp = rand(60, 150 + level * 24);
      particles.push({
        type: Math.random() < 0.45 ? 'star' : 'spark',
        x: x + rand(-vr * 0.3, vr * 0.3), y: y + rand(-vr * 0.3, vr * 0.3),
        vx: Math.cos(a) * sp, vy: Math.sin(a) * sp - rand(20, 80),
        life: 0, max: rand(0.45, 0.95),
        size: rand(3.5, 7 + level * 0.55),
        color: pick(['#ffe27a', '#fff6c9', '#ffd0e0', '#ffb3cc', '#ffffff']),
        rot: rand(0, TAU), vr: rand(-6, 6), grav: 250
      });
    }
    // ③ 하트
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
    // ④ 젤리 방울 — 탱글탱글 튀어 오르는 파스텔 젤리
    var nJelly = 4 + Math.floor(level * 0.8);
    for (var k = 0; k < nJelly; k++) {
      var ja = rand(0, TAU), jsp = rand(80, 190 + level * 12);
      particles.push({
        type: 'jelly', x: x + rand(-vr * 0.3, vr * 0.3), y: y + rand(-vr * 0.3, vr * 0.3),
        vx: Math.cos(ja) * jsp, vy: Math.sin(ja) * jsp - rand(50, 150),
        life: -rand(0, 0.03), max: rand(0.5, 0.95), size: rand(3.2, 6.2 + level * 0.12),
        color: pick(['#ff9dbb', '#ffd0e0', '#ffe9a8', '#a8e6c8', '#a8d8ff', '#d9c2ff']),
        rot: rand(0, TAU), vr: rand(-8, 8), grav: 430
      });
    }
    // ⑤ 파스텔 콘페티 팡!
    var nConf = 5 + level;
    var pcols = ['#ffd447', '#ff8fb0', '#7fe0a8', '#8fd3ff', '#c7a6ff', '#ffb26b', '#fff4d0', '#ff6f9c'];
    for (var m = 0; m < nConf; m++) {
      var ca = rand(-Math.PI, 0), csp = rand(110, 290);
      particles.push({
        type: 'confetti', x: x + rand(-vr * 0.3, vr * 0.3), y: y + rand(-vr * 0.2, vr * 0.2),
        vx: Math.cos(ca) * csp, vy: Math.sin(ca) * csp - rand(30, 110),
        life: -rand(0, 0.04), max: rand(0.8, 1.5), w: rand(4.5, 8.5), h: rand(3.5, 5.5),
        color: pick(pcols), rot: rand(0, TAU), vr: rand(-10, 10), grav: 330, seed: rand(0, 10)
      });
    }
  }

  /* ============================================================
     ✨ 시네마틱 — Lv.7~10 (히트스톱 · 고드레이 · 스파클 폭죽)
                    Lv.11 (무지개 콘페티 샤워 · 황금 후광 · 팡파르 · 축하 배너)
     ============================================================ */
  function fxGodRays(x, y, vr, level, grand) {
    var n = grand ? 16 : (8 + (level - 7) * 2);
    var far = Math.max(geo.innerW * (grand ? 0.92 : 0.6), vr * (grand ? 5.0 : 3.6));
    var cols = grand ? ['255,226,130', '255,246,200', '255,205,90', '255,236,170'] : ['255,226,130', '255,246,200', '255,205,90'];
    for (var i = 0; i < n; i++) {
      particles.push({
        type: 'ray', x: x, y: y, ang: i * TAU / n + rand(-0.12, 0.12),
        color: cols[i % cols.length], len: far * rand(0.78, 1.06), w: rand(7, 16) * (grand ? 1.25 : 1),
        life: -rand(0, 0.03), max: rand(0.42, 0.62), vx: 0, vy: 0, grav: 0
      });
    }
  }
  function fxSparklesAt(x, y, n, speed, delay, cols) {
    var cl = cols || ['#ffe27a', '#fff6c9', '#ffd0e0', '#ffc46b', '#ffffff', '#c7a6ff', '#8fd3ff'];
    for (var i = 0; i < n; i++) {
      var a = Math.random() * TAU, sp = rand(0.35, 1) * speed;
      particles.push({
        type: Math.random() < 0.5 ? 'star' : 'spark',
        x: x, y: y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp - 35,
        life: -(delay || 0) - rand(0, 0.02), max: rand(0.55, 1.05), size: rand(4.5, 9.5),
        color: pick(cl), rot: rand(0, TAU), vr: rand(-7, 7), grav: 180
      });
    }
  }
  function fxFirework(x, y, vr, level) {
    var n = 2 + (level >= 9 ? 1 : 0);
    for (var k = 0; k < n; k++) {
      var a = rand(0, TAU), d = vr * rand(0.7, 1.7);
      var px = clamp(x + Math.cos(a) * d, geo.x0 + 12, geo.x1 - 12);
      var py = clamp(y + Math.sin(a) * d * 0.8, geo.y0 + 12, geo.y1 - 12);
      fxSparklesAt(px, py, 9 + level + k * 2, 190 + level * 12, 0.06 + k * 0.1);
    }
  }
  function fxRainbowShower() {
    var cols = ['#ff6f9c', '#ffb26b', '#ffe27a', '#7fe0a8', '#6fd0ff', '#8f8fff', '#d59bff', '#fff4d0'];
    for (var i = 0; i < 84; i++) {
      particles.push({
        type: 'confetti', x: rand(0, cw), y: rand(-46, ch * 0.22),
        vx: rand(-70, 70), vy: rand(80, 250),
        life: -rand(0, 1.0), max: rand(1.6, 2.7),
        w: rand(6, 11), h: rand(4, 7), color: pick(cols),
        rot: rand(0, TAU), vr: rand(-9, 9), grav: 130, seed: rand(0, 10)
      });
    }
    for (var k = 0; k < 26; k++) {
      particles.push({
        type: Math.random() < 0.5 ? 'star' : 'spark', x: rand(0, cw), y: rand(-30, ch * 0.15),
        vx: rand(-40, 40), vy: rand(60, 170), life: -rand(0, 0.9), max: rand(1.2, 2.2),
        size: rand(4.5, 8.5), color: pick(cols), rot: rand(0, TAU), vr: rand(-5, 5), grav: 90
      });
    }
  }
  function fxKingHalo(x, y, vr) {
    particles.push({ type: 'ring', x: x, y: y, r0: vr * 1.08, r1: vr * 1.72, life: 0, max: 0.95, color: '255,215,90', width: 11, glow: true });
    particles.push({ type: 'ring', x: x, y: y, r0: vr * 1.3, r1: vr * 2.35, life: -0.1, max: 0.9, color: '255,246,200', width: 5, glow: true });
    particles.push({ type: 'ring', x: x, y: y, r0: vr * 0.82, r1: vr * 1.2, life: 0.12, max: 1.25, color: '255,200,80', width: 4, glow: true });
  }
  function fxHighLevel(level, x, y) {
    var vr = visualRadius(level);
    if (level >= 11) {
      hitstop(45);
      shake(7.5, 0.52);
      fxGodRays(x, y, vr, 11, true);
      fxKingHalo(x, y, vr);
      fxRainbowShower();
      fxConfetti(x, y, 56);
      fxSparklesAt(x, y, 22, 320, 0.02);
      showGrandBanner();
      if (Snd) { if (Snd.grand) Snd.grand(); if (Snd.unlockCat) Snd.unlockCat(); }
      vibrate([30, 40, 30, 40, 90]);
    } else if (level >= 7) {
      hitstop(25 + (level - 7) * 5);            // Lv7 25ms · Lv8 30ms · Lv9 35ms · Lv10 40ms
      shake(1.5 + (level - 7) * 0.45, 0.34);
      fxGodRays(x, y, vr, level, false);
      fxFirework(x, y, vr, level);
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

  /* 🌈 무지개 조커 — 합체 순간 7색 프리즘 광선 버스트 */
  function fxPrismBurst(x, y, vr, big) {
    var cols = ['255,90,140', '255,150,60', '255,225,80', '100,225,150', '90,180,255', '150,120,255', '255,120,230'];
    var far = vr * (big ? 9.0 : 7.0);
    for (var i = 0; i < 7; i++) {
      particles.push({
        type: 'ray', x: x, y: y, ang: i * TAU / 7 + rand(-0.08, 0.08), color: cols[i],
        len: far * rand(0.85, 1.05), w: rand(11, 20) * (big ? 1.15 : 1),
        life: -i * 0.012, max: 0.55, vx: 0, vy: 0, grav: 0
      });
    }
  }

  /* 🌈 두 배 반짝 무지개 파티클 — 조커 합체 전용 */
  function fxRainbowBurst(x, y, vr, big) {
    var cols = ['#ff8fb0', '#ffb26b', '#ffe27a', '#7fe0a8', '#8fd3ff', '#c7a6ff', '#ffffff', '#fff6c9'];
    fxPrismBurst(x, y, vr, big);
    var rings = big ? 3 : 2;
    for (var r = 0; r < rings; r++) {
      particles.push({
        type: 'ring', x: x, y: y, r0: vr * 0.5, r1: vr * (big ? 4.2 : 3.2) * (1 - r * 0.14),
        life: -r * 0.05, max: 0.62 + r * 0.12, color: r % 2 ? '255,240,170' : '255,170,220', width: 5 - r
      });
    }
    particles.push({ type: 'flash', x: x, y: y, life: 0, max: 0.34, size: vr * 3.1, color: '255,244,214' });
    var nS = big ? 44 : 28;
    for (var i = 0; i < nS; i++) {
      var a = Math.random() * TAU, sp = rand(90, 300 + vr * 2.2);
      particles.push({
        type: Math.random() < 0.5 ? 'star' : 'spark',
        x: x + rand(-vr * 0.35, vr * 0.35), y: y + rand(-vr * 0.35, vr * 0.35),
        vx: Math.cos(a) * sp, vy: Math.sin(a) * sp - rand(30, 120),
        life: -rand(0, 0.06), max: rand(0.6, 1.15), size: rand(4, 9 + vr * 0.08),
        color: pick(cols), rot: rand(0, TAU), vr: rand(-7, 7), grav: 230
      });
    }
    for (var k = 0; k < (big ? 26 : 16); k++) {
      var a2 = rand(-Math.PI, 0), sp2 = rand(120, 360);
      particles.push({
        type: 'confetti', x: x + rand(-vr * 0.3, vr * 0.3), y: y + rand(-vr * 0.3, vr * 0.3),
        vx: Math.cos(a2) * sp2, vy: Math.sin(a2) * sp2 - rand(40, 140),
        life: -rand(0, 0.05), max: rand(1.0, 1.8), w: rand(5, 9), h: rand(3.5, 6),
        color: pick(cols), rot: rand(0, TAU), vr: rand(-9, 9), grav: 280, seed: rand(0, 10)
      });
    }
  }

  /* 💣 시원한 젤리 파편 */
  function fxJellyBurst(x, y, vr, n) {
    var cols = ['#ff5f8f', '#ff8fb0', '#ffb46b', '#ffe27a', '#ffd0e0', '#c7508a', '#ff9a6b', '#8a3a7a', '#7fe0a8', '#8fd3ff'];
    for (var i = 0; i < n; i++) {
      var a = rand(0, TAU), sp = rand(110, 380);
      particles.push({
        type: 'jelly', x: x + rand(-vr * 0.3, vr * 0.3), y: y + rand(-vr * 0.3, vr * 0.3),
        vx: Math.cos(a) * sp, vy: Math.sin(a) * sp - rand(60, 190),
        life: -rand(0, 0.04), max: rand(0.6, 1.1), size: rand(4, 9),
        color: pick(cols), rot: rand(0, TAU), vr: rand(-8, 8), grav: 460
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
    if (particles.length > MAX_PARTICLES) particles.splice(0, particles.length - MAX_PARTICLES);
    // floaters
    alive = [];
    for (i = 0; i < floaters.length; i++) {
      p = floaters[i];
      p.life += dt;
      if (p.life < 0) { alive.push(p); continue; }       // 순차 팝업 딜레이 (후루룩)
      if (p.life >= p.max) continue;
      p.y += p.vy * dt;
      p.vy *= (1 - 1.6 * dt);
      p.pop = Math.min(1, p.pop + dt / 0.26);
      alive.push(p);
    }
    floaters = alive;
    // 🔨 거대 망치 연출 만료 정리
    if (hammerFx.length) {
      for (i = hammerFx.length - 1; i >= 0; i--) if (time - hammerFx[i].t0 > hammerFx[i].dur) hammerFx.splice(i, 1);
    }
  }

  /* ============================================================
     UPDATE
     ============================================================ */
  function updateMagnetLocks(dt) {
    if (!magnetLocks.length) return;
    var IMP = 277.8;
    for (var i = magnetLocks.length - 1; i >= 0; i--) {
      var L = magnetLocks[i];
      if (time > L.until || L.a.consumed || L.b.consumed) { magnetLocks.splice(i, 1); continue; }
      var ax = L.a.body.position.x, ay = L.a.body.position.y;
      var bx = L.b.body.position.x, by = L.b.body.position.y;
      var dx = bx - ax, dy = by - ay;
      var d = Math.sqrt(dx * dx + dy * dy) || 1;
      if (d < 2) continue;
      var ux = dx / d, uy = dy / d;
      var pull = 0.42;    // 프레임당 자기장 끌림
      M.Body.applyForce(L.a.body, L.a.body.position, { x: ux * pull * L.a.body.mass / IMP, y: (uy * pull - 0.2) * L.a.body.mass / IMP });
      M.Body.applyForce(L.b.body, L.b.body.position, { x: -ux * pull * L.b.body.mass / IMP, y: (-uy * pull - 0.2) * L.b.body.mass / IMP });
      L.a.sq.v += 0.15; L.b.sq.v += 0.15;
      // 🧲 끌어당기는 동안 전기·하트 스파크 궤적 + 번쩍 전격 아크
      if (time >= (L.nextSpark || 0)) {
        L.nextSpark = time + 0.05;
        particles.push({
          type: Math.random() < 0.34 ? 'heart' : 'spark', x: rand(ax, bx), y: rand(ay, by),
          vx: rand(-36, 36), vy: rand(-56, 8), life: 0, max: rand(0.22, 0.46),
          size: rand(3.4, 6.4), color: Math.random() < 0.5 ? '#ff9bb8' : '#a8d4ff',
          rot: rand(0, TAU), vr: rand(-6, 6), grav: 0
        });
      }
      if (time >= (L.nextBolt || 0)) {
        L.nextBolt = time + 0.11;
        particles.push({
          type: 'bolt', a: L.a, b: L.b, x1: ax, y1: ay, x2: bx, y2: by,
          color: Math.random() < 0.5 ? '255,150,200' : '150,200,255', life: 0, max: 0.14, vx: 0, vy: 0, grav: 0, seed: rand(0, 100)
        });
      }
    }
  }

  function updateFever(dt) {
    var active = feverUntil > time;
    if (!active && feverUntil) { feverUntil = 0; }
    // 🎵 피버 타임 — 현재 테마 BGM 이 끊기지 않고 템포 업 + 반짝이는 아르페지오 레이어로 변신
    if (active !== mainBgmFeverOn) { mainBgmFeverOn = active; if (Snd && Snd.mainBgmFever) Snd.mainBgmFever(active); }
    if (active && state === 'playing') {
      // 황금 별가루가 유리통 안에 사르르
      feverDustAcc += dt;
      while (feverDustAcc > 0.07) {
        feverDustAcc -= 0.07;
        particles.push({
          type: 'star', x: rand(geo.x0 + 8, geo.x1 - 8), y: rand(geo.y0, geo.y0 + geo.innerH * 0.35),
          vx: rand(-24, 24), vy: rand(40, 110), life: 0, max: rand(0.8, 1.5), size: rand(4, 8),
          color: pick(['#ffe27a', '#fff3b0', '#ffd04a']), rot: rand(0, TAU), vr: rand(-4, 4), grav: 70
        });
      }
    } else feverDustAcc = 0;
    if (els.feverBadge) {
      var show = active && state === 'playing';
      if (show !== feverBadgeShown) {
        feverBadgeShown = show;
        els.feverBadge.classList.toggle('show', show);
        els.feverBadge.setAttribute('aria-hidden', show ? 'false' : 'true');
      }
      if (show) {
        var sec = Math.max(0, Math.ceil(feverUntil - time));
        if (sec !== feverBadgeSec) {
          feverBadgeSec = sec;
          if (els.feverTime) els.feverTime.textContent = String(sec);
        }
      } else feverBadgeSec = -1;
    }
  }

  function stepPhysics(dt) {
    M.Engine.update(engine, dt * 1000);
    containCatsDuringShake();            // 🐾 흔들기 중에는 매 스텝 유리통 밖으로 못 나가게 복원
    dampCatRotation(dt);
    if (state === 'playing') {
      // 스테이지 클리어 팡! 연출 중에는 합체를 잠깐 멈춰 통을 깔끔하게 비운다
      if (!stageClearLock && !clearQueue.length) processMerges();
      updateDanger(dt);
    }
  }

  function update(dt) {
    if (adsPaused) return;               // 보상형 광고 시청 중에는 게임 시간·물리 정지
    if (uiPaused()) return;              // 도감/오늘의 도전 모달을 열면 게임 일시정지
    time += dt;
    if (reviewAtTime && time >= reviewAtTime) {        // ⭐ 스테이지 클리어 뒤 예약된 리뷰 팝업
      reviewAtTime = 0;
      if (state === 'playing' && !updateOpen && !reviewOpen) openReviewPrompt('stage');
    }

    if (state === 'playing') {
      // ⏱ 2분 타임어택 — 120초 카운트다운, 0이 되면 타임 업 결과 카드
      if (mode === 'ta' && !taEnding) {
        taLeft = Math.max(0, taLeft - dt);
        updateTaHud();
        if (taLeft <= 0) { triggerTimeAttackEnd(); return; }
      }
      if (cooldown > 0) cooldown = Math.max(0, cooldown - dt);
      if (combo > 0) {
        comboTimer -= dt;
        if (comboTimer <= 0) {
          combo = 0;
          if (els.comboBanner) els.comboBanner.classList.remove('show');
        }
      }
      // 🌈 3콤보+ 네온 글로우 세기 — 콤보가 올라갈수록 밝고 굵게, 끊기면 스르륵 꺼짐
      var neonTarget = combo >= 3 ? clamp(0.52 + (combo - 3) * 0.085, 0.52, 1) : 0;
      comboGlow += (neonTarget - comboGlow) * Math.min(1, dt * 9);
      if (hintVisible && time > hintUntil) hideHint();

      // ❄️ 쿨 젤리 — 8초 정돈 종료 → 원래 탄성·크기 복원
      if (chillUntil && time >= chillUntil) endChill();
      // ✨ 피버 — 15초 종료·FEVER ×2! 배지·황금 별가루
      updateFever(dt);
      // 🧲 자석 짝꿍 끌림 잠금
      updateMagnetLocks(dt);

      // 🔨 거대 뿅망치 — 휘익!(0.16초) 낙하 뒤 쿵!! 두 줄 폭발
      if (hammerPending.length) {
        for (var hp = hammerPending.length - 1; hp >= 0; hp--) {
          if (time >= hammerPending[hp].hit) applyBigHammerBlast(hammerPending.splice(hp, 1)[0]);
        }
      }

      // 🐾 흔들기 쿨타임 & 임펄스 펄스
      if (shakeCooldown > 0) {
        shakeCooldown = Math.max(0, shakeCooldown - dt);
        if (shakeCooldown === 0) refreshShakeUI();
      }
      if (shakeAnimT > 0) {
        shakeAnimT = Math.max(0, shakeAnimT - dt);
        var shEl = shakeDurCur - shakeAnimT;
        while (shakePulses < SHAKE_PULSE_TIMES.length && shEl >= SHAKE_PULSE_TIMES[shakePulses]) {
          applyShakePulse(shakePulses);
          shakePulses++;
        }
        if (shakeAnimT === 0) stopBoardShakeX();     // CSS 보드 좌우 스웨이 클래스 정리
      }

      // 스테이지 돌파 팡! 연쇄 팝
      if (clearQueue.length) {
        while (clearQueue.length && time >= clearQueue[0].at) popClearCat(clearQueue.shift());
      }
      if (stageClearLock && time >= stageClearTimer) {
        stageClearLock = false;
        syncStage();
      }
      // 💣 젤리 폭탄 도화선 — 0.8초 뒤 펑!! (클리어 팡! 연출 중에는 멈춤)
      if (cats.length && !stageClearLock && !clearQueue.length) {
        var boomList = [];
        for (var bi = 0; bi < cats.length; bi++) {
          var bc = cats[bi];
          if (!bc.consumed && bc.special === SPECIAL_BOMB && bc.fuseStarted && time >= bc.fuseEnd) boomList.push(bc);
        }
        for (var bk = 0; bk < boomList.length; bk++) explodeBomb(boomList[bk]);
      }
    }
    if (grandBannerUntil && time > grandBannerUntil) {
      grandBannerUntil = 0;
      els.grandBanner.classList.remove('show');
    }
    if (stageBannerUntil && time > stageBannerUntil) {
      stageBannerUntil = 0;
      if (els.stageBanner) els.stageBanner.classList.remove('show');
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
      // ✨ 낙하 트레일 — 막 떨어진 모찌가 빠르게 떨어지는 동안 잔상 먼지·스파클
      if (state === 'playing' && cat._dropped && !cat._landed && time - cat.born < 1.2 && cat.body.speed > 2.6 && time >= (cat._trailAt || 0)) {
        cat._trailAt = time + 0.03;
        var tpx = cat.body.position.x, tpy = cat.body.position.y;
        particles.push({
          type: 'puff', x: tpx + rand(-cat.vr * 0.28, cat.vr * 0.28), y: tpy - cat.vr * 0.55,
          vx: rand(-12, 12), vy: rand(-30, -6), life: 0, max: rand(0.22, 0.4),
          size: rand(4, 6 + cat.vr * 0.06), color: '#fff7e6', grav: -12
        });
        if (Math.random() < 0.55) {
          particles.push({
            type: 'spark', x: tpx + rand(-2, 2), y: tpy - cat.vr * 0.32,
            vx: rand(-20, 20), vy: rand(-42, -4), life: 0, max: 0.3,
            size: rand(2.2, 3.8), color: '#fff2c0', rot: rand(0, TAU), vr: rand(-3, 3), grav: 0
          });
        }
      }
    }

    updateFx(dt);

    if (shakeTime > 0) shakeTime = Math.max(0, shakeTime - dt);

    if (state !== 'playing' && comboGlow > 0) comboGlow = Math.max(0, comboGlow - dt * 4);

    // fixed timestep physics (✨ 히트스톱 중에는 물리를 잠시 멈춰 "쿵!" 하는 무게감)
    if (time >= hitstopUntil) {
      physAcc += dt;
      var step = 1 / 60, guard = 0;
      while (physAcc >= step && guard < 5 && time >= hitstopUntil) {
        if (state !== 'paused') stepPhysics(step);
        physAcc -= step;
        guard++;
      }
      if (physAcc > step) physAcc = 0;
    } else {
      physAcc = 0;
    }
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

    // 💣 점화된 젤리 폭탄 — 통통 흔들흔들
    var armed = !held && c.special === SPECIAL_BOMB && c.fuseStarted;
    var armRamp = armed ? clamp((time - c.fuseAt) / 0.1, 0, 1) : 0;

    var rot;
    if (held) {
      rot = Math.sin(time * 2.6 + c.phase) * 0.055;
    } else if (c.level >= 10) {
      rot = clamp(c.body.angularVelocity * 0.25, -0.1, 0.1) + breathe * 0.01;
    } else if (c.special) {
      rot = clamp(c.body.angularVelocity * 0.9, -0.6, 0.6) + breathe * 0.012;
    } else {
      // 🍡 한 번 튕겨 기우뚱 — 물리 각도(body.angle)를 그대로 따라 15~45° 기울어 눕는다.
      //    억지 자세 복귀(똑바로 스르륵 스냅) 없음 — 물리와 싸우지 않아 떨림·헛돎 0.
      rot = c.body.angle + breathe * 0.012;
    }
    if (armed) {
      rot += Math.sin(time * 44 + c.phase) * armRamp * 0.14;
      sx *= 1 + 0.06 * armRamp * Math.sin(time * 36 + c.phase);
      sy *= 1 - 0.05 * armRamp * Math.sin(time * 36 + c.phase);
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

    // 🌈 무지개 조커 오라
    if (c.special === SPECIAL_RAINBOW) {
      var hue = (time * 140 + c.phase * 40) % 360;
      var ra = ctx.createRadialGradient(px, py, vr * 0.3, px, py, vr * 1.6);
      ra.addColorStop(0, 'hsla(' + hue.toFixed(0) + ',100%,80%,0.6)');
      ra.addColorStop(0.55, 'hsla(' + ((hue + 80) % 360).toFixed(0) + ',100%,74%,0.3)');
      ra.addColorStop(1, 'hsla(' + ((hue + 160) % 360).toFixed(0) + ',100%,74%,0)');
      ctx.fillStyle = ra;
      ctx.beginPath(); ctx.arc(px, py, vr * 1.6, 0, TAU); ctx.fill();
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

    // 💣 점화된 젤리 폭탄 — 도화선 반짝 불꽃 + 찌직! 점멸 + 남은 시간 카운트다운 링
    if (armed) {
      var remain = Math.max(0, c.fuseEnd - time);
      var blink = Math.sin(time * 42 + c.phase) > 0;
      var ftx = px + Math.sin(time * 50 + c.phase) * 2.5;
      var fty = py - vr * 1.12;
      ctx.save();
      ctx.translate(ftx, fty);
      ctx.rotate(time * 12);
      ctx.fillStyle = blink ? '#fff3a8' : '#ffb83a';
      ctx.shadowColor = 'rgba(255,180,60,0.95)';
      ctx.shadowBlur = blink ? 16 : 8;
      starPath(ctx, (blink ? 9 : 6) * geo.base + vr * 0.08);
      ctx.fill();
      ctx.restore();
      var blinkTxt = Math.floor((time - c.fuseAt) * 10) % 2 === 0;
      if (blinkTxt) {
        ctx.save();
        ctx.font = Math.round(15 * clamp(geo.base, 0.9, 1.25)) + 'px ' + FONT;
        ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
        var ftw = ctx.measureText(tr('fuseWord')).width;
        var txx = clamp(px, geo.x0 + ftw / 2 + 8, geo.x1 - ftw / 2 - 8);
        var tyy = py - vr * 1.42 - 6 * geo.base;
        ctx.lineWidth = 4.5; ctx.lineJoin = 'round'; ctx.strokeStyle = '#7a2030';
        ctx.strokeText(tr('fuseWord'), txx, tyy);
        ctx.fillStyle = blink ? '#fff3a8' : '#ffd04a';
        ctx.fillText(tr('fuseWord'), txx, tyy);
        ctx.restore();
      }
      ctx.save();
      ctx.globalAlpha = 0.9;
      ctx.strokeStyle = blink ? '#ff5f8f' : '#ffe27a';
      ctx.lineWidth = 3.2 * geo.base;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.arc(px, py, vr * 1.18, -Math.PI / 2, -Math.PI / 2 + TAU * clamp(remain / c.fuseDur, 0, 1));
      ctx.stroke();
      ctx.restore();
    }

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
    var pick = currentPick;
    var vr = pickRadius(pick);
    var img = pickSprite(pick);
    var x = clampAim(aimX, pick);
    var hy = heldY(pick) + Math.sin(time * 3) * 2.0;
    var topY = hy + vr * 0.88, botY = geo.y1 - 3;
    var showGuide = guideEnabled();

    // guide rays + landing marker — STAGE 1~2만 표시, STAGE 3부터는 감으로 떨어뜨리는 실전 모드!
    if (showGuide) {
      ctx.save();
      var scale = geo.scale;
      ctx.setLineDash([8 * scale, 9 * scale]);
      ctx.lineDashOffset = -time * 52;
      ctx.lineWidth = 2.6;
      ctx.strokeStyle = pick.special ? 'rgba(255, 244, 255, 0.96)' : 'rgba(255, 255, 255, 0.92)';
      ctx.shadowColor = pick.special === SPECIAL_BOMB ? 'rgba(255, 90, 150, 0.95)' : (pick.special === SPECIAL_RAINBOW ? 'rgba(255, 150, 235, 0.95)' : 'rgba(255, 200, 110, 0.95)');
      ctx.shadowBlur = pick.special ? 10 : 7;
      ctx.beginPath(); ctx.moveTo(x, topY); ctx.lineTo(x, botY); ctx.stroke();
      ctx.setLineDash([]); ctx.shadowBlur = 0;
      // landing marker
      var mk = 0.85 + 0.15 * Math.sin(time * 5);
      ctx.fillStyle = pick.special ? 'rgba(255, 220, 245, 0.42)' : 'rgba(255, 240, 205, 0.36)';
      ctx.beginPath(); ctx.ellipse(x, geo.y1 - 4.5 * scale, vr * 0.88 * mk, 4.6 * scale, 0, 0, TAU); ctx.fill();
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.6)'; ctx.lineWidth = 1.3; ctx.stroke();
      ctx.restore();
    }

    if (!img) return;
    drawCat({ level: pick.level, special: pick.special, vr: vr, img: img, phase: 1.3, hx: x, hy: hy }, true);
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
          if (p.glow) { ctx.shadowColor = 'rgba(' + p.color + ',0.95)'; ctx.shadowBlur = 16; }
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
        case 'band': {
          // 🔨 거대 뿅망치 황금 충격파 — 가로 전폭 두 줄 밴드가 번쩍
          ctx.save();
          ctx.globalAlpha = (1 - t) * 0.6;
          var bgd = ctx.createLinearGradient(0, p.y0, 0, p.y1);
          bgd.addColorStop(0, 'rgba(' + p.color + ',0.1)');
          bgd.addColorStop(0.5, 'rgba(' + p.color + ',0.95)');
          bgd.addColorStop(1, 'rgba(' + p.color + ',0.1)');
          ctx.fillStyle = bgd;
          ctx.fillRect(p.x0, p.y0, p.x1 - p.x0, p.y1 - p.y0);
          ctx.strokeStyle = 'rgba(' + p.color + ',1)';
          ctx.lineWidth = 4 * (1 - t * 0.6);
          ctx.beginPath();
          ctx.moveTo(p.x0, p.y0); ctx.lineTo(p.x1, p.y0);
          ctx.moveTo(p.x0, p.y1); ctx.lineTo(p.x1, p.y1);
          ctx.stroke();
          ctx.restore();
          break;
        }
        case 'jelly': {
          ctx.save();
          ctx.globalAlpha = Math.min(1, (1 - t) * 1.6);
          ctx.translate(p.x, p.y); ctx.rotate(p.rot);
          var js = p.size * (1 - t * 0.35);
          ctx.fillStyle = p.color;
          ctx.beginPath(); ctx.ellipse(0, 0, js, js * 0.82, 0, 0, TAU); ctx.fill();
          ctx.fillStyle = 'rgba(255,255,255,0.55)';
          ctx.beginPath(); ctx.ellipse(-js * 0.28, -js * 0.3, js * 0.28, js * 0.17, -0.5, 0, TAU); ctx.fill();
          ctx.restore();
          break;
        }
        case 'ray': {
          // ✨ 방사형 빛줄기(고드레이) · 🌈 프리즘 광선 — 부채꼴 빔이 바깥으로 쭉 뻗으며 옅어진다
          var rlen = p.len * (0.32 + 0.68 * e);
          var rw = p.w * (1 - t * 0.55);
          var ring0 = rlen * 0.16;
          ctx.save();
          ctx.translate(p.x, p.y);
          ctx.rotate(p.ang);
          var rgd = ctx.createLinearGradient(0, 0, rlen, 0);
          rgd.addColorStop(0, 'rgba(' + p.color + ',' + (0.35 * (1 - t)).toFixed(3) + ')');
          rgd.addColorStop(0.3, 'rgba(' + p.color + ',' + (1.0 * (1 - t)).toFixed(3) + ')');
          rgd.addColorStop(1, 'rgba(' + p.color + ',0)');
          ctx.fillStyle = rgd;
          ctx.beginPath();
          ctx.moveTo(ring0, -rw * 0.14); ctx.lineTo(rlen, -rw); ctx.lineTo(rlen, rw); ctx.lineTo(ring0, rw * 0.14);
          ctx.closePath(); ctx.fill();
          ctx.restore();
          break;
        }
        case 'wave': {
          // 🔨 양쪽으로 퍼지는 황금 충격파 웨이브
          var wr = lerp(p.r0, p.r1, e);
          ctx.save();
          ctx.globalAlpha = (1 - t) * 0.95;
          ctx.strokeStyle = 'rgba(' + p.color + ',1)';
          ctx.lineWidth = Math.max(1, p.width * (1 - t * 0.7));
          ctx.lineCap = 'round';
          ctx.shadowColor = 'rgba(' + p.color + ',0.9)'; ctx.shadowBlur = 12;
          ctx.beginPath(); ctx.arc(p.x, p.y, wr, -0.52, 0.52); ctx.stroke();
          ctx.beginPath(); ctx.arc(p.x, p.y, wr, Math.PI - 0.52, Math.PI + 0.52); ctx.stroke();
          ctx.restore();
          break;
        }
        case 'strike': {
          // 🔨 찍힘 스파크 — 12갈래 별 파열 + 하얀 별핵
          ctx.save();
          ctx.translate(p.x, p.y);
          ctx.rotate(p.rot || 0);
          ctx.globalAlpha = Math.max(0, 1 - t * 1.35);
          ctx.strokeStyle = 'rgba(' + p.color + ',1)';
          ctx.lineCap = 'round';
          var grow = 0.45 + e * 0.85, nn = 12;
          for (var kk = 0; kk < nn; kk++) {
            var ra2 = kk * TAU / nn;
            var ir1 = p.size * grow * (kk % 2 ? 0.42 : 0.3), ir2 = p.size * grow * (kk % 2 ? 0.95 : 1.22);
            ctx.lineWidth = Math.max(1.5, p.size * 0.055 * (1 - t));
            ctx.beginPath(); ctx.moveTo(Math.cos(ra2) * ir1, Math.sin(ra2) * ir1); ctx.lineTo(Math.cos(ra2) * ir2, Math.sin(ra2) * ir2); ctx.stroke();
          }
          ctx.fillStyle = 'rgba(255,255,255,' + (1 - t).toFixed(3) + ')';
          starPath(ctx, p.size * 0.3 * (1 - t * 0.5)); ctx.fill();
          ctx.restore();
          break;
        }
        case 'bubble': {
          // 💣 만화풍 버블 링 — 도톰한 흰 테두리 + 색 테두리 + 반짝 하이라이트
          var br2 = lerp(p.r0, p.r1, e);
          ctx.save();
          ctx.globalAlpha = (1 - t) * 0.88;
          ctx.lineWidth = Math.max(1.5, p.width * (1 - t * 0.35));
          ctx.strokeStyle = 'rgba(255,255,255,0.96)';
          ctx.beginPath(); ctx.arc(p.x, p.y, br2, 0, TAU); ctx.stroke();
          ctx.strokeStyle = p.color; ctx.lineWidth *= 0.55;
          ctx.beginPath(); ctx.arc(p.x, p.y, br2 * 0.86, 0, TAU); ctx.stroke();
          ctx.strokeStyle = 'rgba(255,255,255,0.9)'; ctx.lineWidth = Math.max(1.5, p.width * 0.35);
          ctx.beginPath(); ctx.arc(p.x, p.y, br2 * 0.72, -2.3, -1.35); ctx.stroke();
          ctx.restore();
          break;
        }
        case 'bolt': {
          // 🧲 전기 아크 — 두 모찌 사이를 지그재그로 번쩍
          var qx1 = p.a && !p.a.consumed ? p.a.body.position.x : p.x1;
          var qy1 = p.a && !p.a.consumed ? p.a.body.position.y : p.y1;
          var qx2 = p.b && !p.b.consumed ? p.b.body.position.x : p.x2;
          var qy2 = p.b && !p.b.consumed ? p.b.body.position.y : p.y2;
          var qdx = qx2 - qx1, qdy = qy2 - qy1, qd = Math.sqrt(qdx * qdx + qdy * qdy) || 1;
          var qnx = -qdy / qd, qny = qdx / qd;
          ctx.save();
          ctx.globalAlpha = (1 - t) * 0.92;
          ctx.strokeStyle = 'rgba(' + p.color + ',1)';
          ctx.lineWidth = 2.2; ctx.lineJoin = 'round'; ctx.lineCap = 'round';
          ctx.shadowColor = 'rgba(' + p.color + ',0.95)'; ctx.shadowBlur = 9;
          ctx.beginPath(); ctx.moveTo(qx1, qy1);
          for (var qs = 1; qs < 5; qs++) {
            var qf = qs / 5;
            var qj = Math.sin(time * 78 + qs * 1.7 + (p.seed || 0)) * 6.5;
            ctx.lineTo(qx1 + qdx * qf + qnx * qj, qy1 + qdy * qf + qny * qj);
          }
          ctx.lineTo(qx2, qy2); ctx.stroke();
          ctx.restore();
          break;
        }
      }
    }
  }

  /* 🔨 거대 황금 뿅망치 형상 — 둥근 황금 머리 + 길쭉한 손잡이 + 리벳 + 반짝 별 */
  function drawGoldenHammer(cx, cy, s, rot, alpha, squash) {
    var hw = s * 1.08, hh = s * 0.52;           // 머리 반폭 / 반높이
    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.translate(cx, cy);
    ctx.rotate(rot);
    ctx.scale(1, squash);
    ctx.shadowColor = 'rgba(60, 30, 4, 0.45)';
    ctx.shadowBlur = s * 0.22; ctx.shadowOffsetY = s * 0.1;
    // 손잡이 (머리 위로 길게)
    var hlen = s * 1.55, hwd = s * 0.3;
    var hg = ctx.createLinearGradient(-hwd / 2, 0, hwd / 2, 0);
    hg.addColorStop(0, '#7a4a16'); hg.addColorStop(0.35, '#d99a3e'); hg.addColorStop(0.62, '#ffe08a'); hg.addColorStop(1, '#8a5a1c');
    ctx.fillStyle = hg;
    ctx.beginPath(); rrPath(ctx, -hwd / 2, -hh - hlen, hwd, hlen + hh * 0.7, hwd * 0.42); ctx.fill();
    ctx.shadowColor = 'transparent'; ctx.shadowBlur = 0; ctx.shadowOffsetY = 0;
    ctx.strokeStyle = 'rgba(90, 52, 12, 0.8)'; ctx.lineWidth = Math.max(1.2, s * 0.035); ctx.stroke();
    // 그립 밴드
    ctx.strokeStyle = 'rgba(120, 70, 16, 0.55)'; ctx.lineWidth = Math.max(1.2, s * 0.05);
    for (var gi = 0; gi < 3; gi++) {
      var gy = -hh - hlen * (0.3 + gi * 0.2);
      ctx.beginPath(); ctx.moveTo(-hwd * 0.42, gy); ctx.lineTo(hwd * 0.42, gy); ctx.stroke();
    }
    // 꼭지 (pommel)
    ctx.fillStyle = '#f4da7c';
    ctx.beginPath(); ctx.arc(0, -hh - hlen, hwd * 0.62, 0, TAU); ctx.fill();
    ctx.strokeStyle = '#8a6220'; ctx.lineWidth = Math.max(1.2, s * 0.035); ctx.stroke();
    // 머리 — 둥근 황금 망치
    ctx.beginPath(); rrPath(ctx, -hw, -hh, hw * 2, hh * 2, hh * 0.45);
    ctx.fillStyle = goldGrad(ctx, -hw, -hh, hw, hh);
    ctx.fill();
    ctx.lineWidth = Math.max(1.6, s * 0.06); ctx.strokeStyle = '#6b4512'; ctx.stroke();
    // 안쪽 베벨 하이라이트
    ctx.beginPath(); rrPath(ctx, -hw + s * 0.1, -hh + s * 0.09, hw * 2 - s * 0.2, hh * 2 - s * 0.18, hh * 0.36);
    ctx.strokeStyle = 'rgba(255, 249, 220, 0.72)'; ctx.lineWidth = Math.max(1.2, s * 0.045); ctx.stroke();
    // 리벳 3개
    rivet(ctx, -hw * 0.64, 0, hh * 0.26);
    rivet(ctx, hw * 0.64, 0, hh * 0.26);
    rivet(ctx, 0, 0, hh * 0.22);
    // 반짝 스타
    ctx.save();
    ctx.translate(hw * 0.8, -hh * 0.95);
    ctx.fillStyle = 'rgba(255,255,255,0.94)';
    starPath(ctx, s * 0.2); ctx.fill();
    ctx.restore();
    ctx.restore();
  }

  function drawHammerFx() {
    for (var i = 0; i < hammerFx.length; i++) {
      var h = hammerFx[i];
      var t = time - h.t0;
      if (t < 0 || t > h.dur) continue;
      var hit = t >= HAMMER_SWING;
      var p = clamp(t / HAMMER_SWING, 0, 1);
      var after = clamp((t - HAMMER_SWING) / Math.max(0.01, h.dur - HAMMER_SWING), 0, 1);
      var s = Math.max(36, h.band * 0.95);
      // 휘익!: 위-오른쪽에서 점점 빠르게 회전하며 내려찍는다
      var drop = hit ? 0 : 1 - p * p;
      var hx = h.tx + drop * 120;
      var hy = h.ty - drop * 330;
      var rot = hit ? 0 : -0.9 * drop;
      var squash = hit ? 1 - 0.24 * Math.max(0, 1 - after * 6) : 1;
      var alpha = hit ? (after < 0.55 ? 1 : clamp(1 - (after - 0.55) / 0.45, 0, 1)) : 1;
      if (!hit) {
        // 휘익! 속도선 3줄
        ctx.save();
        ctx.strokeStyle = 'rgba(255, 240, 180, ' + (0.55 * p + 0.2).toFixed(2) + ')';
        ctx.lineWidth = Math.max(2, s * 0.05); ctx.lineCap = 'round';
        for (var k = 0; k < 3; k++) {
          var ox = hx - s * (0.9 + k * 0.28), oy = hy - s * (0.9 + k * 0.33);
          ctx.beginPath(); ctx.moveTo(ox, oy); ctx.lineTo(ox - s * 0.22, oy - s * 0.52); ctx.stroke();
        }
        ctx.restore();
      }
      drawGoldenHammer(hx, hy, s, rot, alpha, squash);
    }
  }

  function drawFloater(f) {
    var p = f.life / f.max;
    var alpha = p < 0.1 ? p / 0.1 : (p > 0.68 ? Math.max(0, 1 - (p - 0.68) / 0.32) : 1);
    var sc = 0.32 + 0.68 * easeOutBack(Math.min(1, f.pop));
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
    ctx.lineWidth = Math.max(5, f.size * (f.stroke === '#ffffff' ? 0.38 : 0.3));
    ctx.strokeStyle = f.stroke;
    ctx.strokeText(f.text, 0, 0);
    ctx.shadowColor = 'transparent'; ctx.shadowBlur = 0; ctx.shadowOffsetY = 0;
    ctx.fillStyle = f.fill;
    ctx.fillText(f.text, 0, 0);
    ctx.restore();
  }

  /* ❄️ 쿨 젤리 · ✨ 피버 상태 오버레이 (유리통 안쪽 색조) */
  function drawStatusOverlays() {
    if (!geo || state !== 'playing') return;
    var g = geo;
    ctx.save();
    ctx.beginPath(); rrPath(ctx, g.x0, g.y0, g.innerW, g.innerH, g.cornerInner); ctx.clip();
    if (chillActive()) {
      var left = clamp((chillUntil - time) / SPECIAL_CFG.chillDuration, 0, 1);
      var cg = ctx.createLinearGradient(0, g.y0, 0, g.y1);
      cg.addColorStop(0, 'rgba(170,235,255,' + (0.13 + 0.10 * left).toFixed(3) + ')');
      cg.addColorStop(1, 'rgba(120,200,255,0.05)');
      ctx.fillStyle = cg; ctx.fillRect(g.x0, g.y0, g.innerW, g.innerH);
      ctx.strokeStyle = 'rgba(200,245,255,' + (0.5 + 0.3 * Math.sin(time * 5)).toFixed(3) + ')';
      ctx.lineWidth = 3 * g.scale;
      ctx.strokeRect(g.x0 + 2, g.y0 + 2, g.innerW - 4, g.innerH - 4);
      ctx.font = (15 * clamp(g.base, 0.9, 1.2)) + 'px ' + FONT;
      ctx.textAlign = 'left'; ctx.textBaseline = 'top';
      ctx.lineWidth = 4; ctx.lineJoin = 'round'; ctx.strokeStyle = 'rgba(255,255,255,0.9)';
      var ctxt = tr('chillBadge') + ' ' + Math.ceil(Math.max(0, chillUntil - time)) + 's';
      ctx.strokeText(ctxt, g.x0 + 12 * g.scale, g.y0 + 10 * g.scale);
      ctx.fillStyle = 'rgba(20,90,120,0.95)';
      ctx.fillText(ctxt, g.x0 + 12 * g.scale, g.y0 + 10 * g.scale);
    }
    if (feverActive()) {
      var fg = ctx.createRadialGradient((g.x0 + g.x1) / 2, g.y0 + g.innerH * 0.4, g.innerW * 0.2, (g.x0 + g.x1) / 2, g.y0 + g.innerH * 0.45, g.innerW * 0.85);
      fg.addColorStop(0, 'rgba(255,235,140,0)');
      fg.addColorStop(1, 'rgba(255,215,80,' + (0.16 + 0.06 * Math.sin(time * 8)).toFixed(3) + ')');
      ctx.fillStyle = fg; ctx.fillRect(g.x0, g.y0, g.innerW, g.innerH);
    }
    ctx.restore();
  }

  /* 🌈 3콤보+ 네온 글로우 — 유리통 테두리를 무지개·골드 네온이 은은하게 감싼다 */
  function drawComboNeon(strength) {
    if (!geo) return;
    var g = geo;
    var pad = g.frame * 0.55 + 4 * g.scale;
    var nx = g.x0 - pad, ny = g.y0 - pad, nw = g.innerW + pad * 2, nh = g.innerH + pad * 2;
    var nr = g.cornerInner + pad;
    var hue = (time * 90) % 360;
    ctx.save();
    ctx.globalAlpha = strength * (0.62 + 0.28 * Math.sin(time * 6.2));
    ctx.lineWidth = (4 + 3 * strength) * g.scale;
    ctx.lineJoin = 'round';
    var grd = ctx.createLinearGradient(nx, ny, nx + nw, ny + nh);
    grd.addColorStop(0, 'hsla(' + hue.toFixed(0) + ',100%,66%,1)');
    grd.addColorStop(0.25, 'hsla(' + ((hue + 60) % 360).toFixed(0) + ',100%,70%,1)');
    grd.addColorStop(0.5, '#ffe27a');
    grd.addColorStop(0.75, 'hsla(' + ((hue + 220) % 360).toFixed(0) + ',100%,70%,1)');
    grd.addColorStop(1, 'hsla(' + ((hue + 300) % 360).toFixed(0) + ',100%,66%,1)');
    ctx.strokeStyle = grd;
    ctx.shadowColor = 'hsla(' + ((hue + 40) % 360).toFixed(0) + ',100%,68%,0.95)';
    ctx.shadowBlur = (10 + 12 * strength) * g.scale;
    ctx.beginPath(); rrPath(ctx, nx, ny, nw, nh, nr); ctx.stroke();
    ctx.shadowBlur = 0;
    ctx.globalAlpha *= 0.55;
    ctx.strokeStyle = 'rgba(255,250,220,0.95)';
    ctx.lineWidth = 1.6 * g.scale;
    ctx.beginPath(); rrPath(ctx, nx, ny, nw, nh, nr); ctx.stroke();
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
    // stage atmosphere particles (behind the jar)
    drawAmbient();
    ctx.save();
    if (shakeTime > 0 && shakeDur > 0) {
      var a = shakeAmp * (shakeTime / shakeDur);
      ctx.translate(rand(-1, 1) * a, rand(-1, 1) * a);
    }
    // 🐾 흔들기: 유리통·모찌 전체가 좌우로 흔들린다
    var so = shakeOffset();
    if (so.dx || so.dy) ctx.translate(so.dx, so.dy);
    drawGroundShadow();
    drawGlassBack();
    drawCats();
    drawDangerZone();
    drawStatusOverlays();
    drawFrame();
    drawGlassFront();
    if (state === 'playing' && comboGlow > 0.02) drawComboNeon(comboGlow);
    if (shakeAnimT > 0) drawShakePaws(so);
    drawHeldAndGuide();
    drawParticles();
    drawHammerFx();
    for (var i = 0; i < floaters.length; i++) {
      if (floaters[i].life >= 0) drawFloater(floaters[i]);
    }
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
    if (state === 'playing') aimX = clampAim(aimX, currentPick);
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
    aimX = clampAim(pointerX(e), currentPick);
    try { canvas.setPointerCapture(e.pointerId); } catch (err) {}
    if (Snd) Snd.unlock();
    requestMotionPermission();
    e.preventDefault();
  }

  function onPointerMove(e) {
    if (state !== 'playing') return;
    if (dragging) {
      if (pointerId != null && e.pointerId !== pointerId) return;
      aimX = clampAim(pointerX(e), currentPick);
      e.preventDefault();
    } else if (e.pointerType === 'mouse') {
      aimX = clampAim(pointerX(e), currentPick);
    }
  }

  function onPointerUp(e) {
    if (!dragging) return;
    if (pointerId != null && e.pointerId !== pointerId) return;
    dragging = false;
    pointerId = null;
    if (state === 'playing') {
      aimX = clampAim(pointerX(e), currentPick);
      dropCurrent();
    }
    e.preventDefault();
  }

  function onPointerCancel() {
    dragging = false;
    pointerId = null;
  }

  function onKeyDown(e) {
    if (reviewOpen) {                  // ⭐ 리뷰 팝업이 맨 위 — Esc로만 닫기 (나중에 처리)
      if (e.key === 'Escape') { onReviewLater(); e.preventDefault(); }
      return;
    }
    if (matchOpen) return;             // 🃏 짝맞추기 화면에서는 본판 키 조작 차단 (Esc 닫기는 match.js가 처리)
    if (miniOpen) {                    // 🎮 미니게임 선택 팝업 모달 — Esc로 닫으면 그 자리에서 재개
      if (e.key === 'Escape') { closeMiniModal(); e.preventDefault(); }
      return;
    }
    if (updateOpen) {
      if (e.key === 'Escape') { closeUpdateGuide(); e.preventDefault(); }
      return;
    }
    if (albumOpen) {
      if (e.key === 'Escape' || e.key === 'Enter' || e.key === ' ') { closeAlbumView(); e.preventDefault(); }
      return;
    }
    if (modalOpenId) {
      if (e.key === 'Escape') { closeModal(); e.preventDefault(); }
      return;
    }
    if (els.clearCard && (els.clearCard.classList.contains('show') || els.clearCard.classList.contains('out'))) {
      if (e.key === 'Escape' || e.key === 'Enter' || e.key === ' ') { hideClearCard(true); e.preventDefault(); }
      return;
    }
    if (state !== 'playing') return;
    var step = 14 * geo.base;
    if (e.key === 'ArrowLeft' || e.key === 'a' || e.key === 'A') {
      aimX = clampAim(aimX - step, currentPick); e.preventDefault();
    } else if (e.key === 'ArrowRight' || e.key === 'd' || e.key === 'D') {
      aimX = clampAim(aimX + step, currentPick); e.preventDefault();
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
    els.nextOrb = document.getElementById('nextOrb');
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
    els.scoreCard = document.getElementById('scoreCard');
    els.stageRow = document.getElementById('stageRow');
    els.stageBadge = document.getElementById('stageBadge');
    els.stageName = document.getElementById('stageName');
    els.stageFill = document.getElementById('stageFill');
    els.stageCount = document.getElementById('stageCount');
    els.stageBanner = document.getElementById('stageBanner');
    els.stageBannerKicker = document.getElementById('stageBannerKicker');
    els.stageBannerName = document.getElementById('stageBannerName');
    els.stageBannerUnlock = document.getElementById('stageBannerUnlock');
    els.stageBannerGuide = document.getElementById('stageBannerGuide');
    els.stageBannerTheme = document.getElementById('stageBannerTheme');
    els.goStage = document.getElementById('goStage');
    els.shakeBtn = document.getElementById('shakeBtn');
    els.shakeIco = document.getElementById('shakeIco');
    els.shakeLabel = document.getElementById('shakeLabel');
    els.shakeCount = document.getElementById('shakeCount');
    // 🎮 미니게임 플로팅 버튼 + 큰 선택 팝업 모달 (2027-01-02b)
    els.miniBtn = document.getElementById('miniBtn');
    els.miniLabel = document.getElementById('miniLabel');
    els.miniModal = document.getElementById('miniModal');
    els.miniCloseBtn = document.getElementById('miniCloseBtn');
    els.miniMatchBtn = document.getElementById('miniMatchBtn');
    els.miniWhackBtn = document.getElementById('miniWhackBtn');
    els.miniMatchBest = document.getElementById('miniMatchBest');
    els.miniWhackBest = document.getElementById('miniWhackBest');
    els.feverBadge = document.getElementById('feverBadge');
    els.feverTime = document.getElementById('feverTime');
    els.comboBanner = document.getElementById('comboBanner');
    els.comboBannerText = document.getElementById('comboBannerText');
    els.stageAura = document.getElementById('stageAura');
    els.stageRibbon = document.getElementById('stageRibbon');
    els.stageRibbonText = document.getElementById('stageRibbonText');
    // 2단계 도파민 refs
    els.dopaBar = document.getElementById('dopaBar');
    els.modeClassicBtn = document.getElementById('modeClassicBtn');
    els.missionChip = document.getElementById('missionChip');
    els.missionText = document.getElementById('missionText');
    els.missionProg = document.getElementById('missionProg');
    els.dailyBtn = document.getElementById('dailyBtn');
    els.dailyDot = document.getElementById('dailyDot');
    els.feverBurst = document.getElementById('feverBurst');
    els.feverBurstTitle = document.getElementById('feverBurstTitle');
    els.feverBurstSub = document.getElementById('feverBurstSub');
    els.missionPop = document.getElementById('missionPop');
    els.missionPopKicker = document.getElementById('missionPopKicker');
    els.missionPopReward = document.getElementById('missionPopReward');
    els.dexOpenBtn = document.getElementById('dexOpenBtn');
    els.dexModal = document.getElementById('dexModal');
    els.dexCloseBtn = document.getElementById('dexCloseBtn');
    els.equipBadge = document.getElementById('equipBadge');
    els.themeList = document.getElementById('themeList');
    els.titleList = document.getElementById('titleList');
    els.dailyModal = document.getElementById('dailyModal');
    els.dailyCloseBtn = document.getElementById('dailyCloseBtn');
    els.dailyDate = document.getElementById('dailyDate');
    els.questList = document.getElementById('questList');
    els.dailyAll = document.getElementById('dailyAll');
    els.top5Classic = document.getElementById('top5Classic');
    els.dailyShareBtn = document.getElementById('dailyShareBtn');
    els.dopaToast = document.getElementById('dopaToast');
    els.updateModal = document.getElementById('updateModal');
    els.updateTitle = document.getElementById('updateTitle');
    els.updateBody = document.getElementById('updateBody');
    els.updateGoBtn = document.getElementById('updateGoBtn');
    els.updateCloseBtn = document.getElementById('updateCloseBtn');
    // ⭐ 첫 게임 완료 후 별점·리뷰 남기기 팝업 (2027-01-02c)
    els.reviewModal = document.getElementById('reviewModal');
    els.reviewCard = document.getElementById('reviewCard');
    els.reviewTitle = document.getElementById('reviewTitle');
    els.reviewBody = document.getElementById('reviewBody');
    els.reviewGoBtn = document.getElementById('reviewGoBtn');
    els.reviewLaterBtn = document.getElementById('reviewLaterBtn');
    els.reviewCloseBtn = document.getElementById('reviewCloseBtn');
    els.reviewImg = document.getElementById('reviewImg');
    els.goTitle = document.getElementById('goTitle');
    els.goCombo = document.getElementById('goCombo');
    els.goMaxLv = document.getElementById('goMaxLv');
    els.goTitleBadge = document.getElementById('goTitleBadge');
    els.goTitleText = document.getElementById('goTitleText');
    els.shareBtn = document.getElementById('shareBtn');
    els.homeBtn = document.getElementById('homeBtn');
    // 🎨 클리어 일러스트 카드 · 🖼️ 클리어 앨범
    els.clearCard = document.getElementById('clearCard');
    els.clearCardImg = document.getElementById('clearCardImg');
    els.clearCardKicker = document.getElementById('clearCardKicker');
    els.clearCardTitle = document.getElementById('clearCardTitle');
    els.clearCardSub = document.getElementById('clearCardSub');
    els.clearCardNext = document.getElementById('clearCardNext');
    els.clearCardBadge = document.getElementById('clearCardBadge');
    els.clearCardConfetti = document.getElementById('clearCardConfetti');
    els.albumGrid = document.getElementById('albumGrid');
    els.albumCount = document.getElementById('albumCount');
    els.albumViewer = document.getElementById('albumViewer');
    els.albumViewCard = document.getElementById('albumViewCard');
    els.albumViewImg = document.getElementById('albumViewImg');
    els.albumViewKicker = document.getElementById('albumViewKicker');
    els.albumViewTitle = document.getElementById('albumViewerTitle');
    els.albumViewSub = document.getElementById('albumViewSub');
    els.albumViewClose = document.getElementById('albumViewClose');
  }

  function buildDex() {
    var html = '';
    for (var i = 1; i <= LEVELS; i++) {
      html += '<button type="button" class="dex-chip" data-level="' + i + '" tabindex="-1">' +
        '<img src="' + spriteSrc(i) + '" alt="" draggable="false"><span>' + (i === 11 ? '★' : i) + '</span></button>';
    }
    els.dexStrip.innerHTML = html;
  }

  function loadThemeSet(themeId, cb) {
    if (themeReady[themeId]) { if (cb) cb(); return; }
    var theme = themeObj(themeId);
    // 🎨 프로시저럴 테마(bunny/bear/fox/dino/sweet) — Canvas 일러스트를 동기 생성 (즉시 전환·60fps)
    if (theme.procedural) {
      var setP = SPRITE_SETS[themeId] || (SPRITE_SETS[themeId] = new Array(LEVELS));
      if (window.MochiThemes && window.MochiThemes.render) {
        for (var p = 1; p <= LEVELS; p++) {
          try { setP[p - 1] = window.MochiThemes.render(themeId, p); } catch (e) { setP[p - 1] = null; }
        }
      }
      themeReady[themeId] = true;
      if (cb) cb();
      return;
    }
    var q = themeQueues[themeId] || (themeQueues[themeId] = []);
    if (cb) q.push(cb);
    if (q.started) return;
    q.started = true;
    var set = SPRITE_SETS[themeId] || (SPRITE_SETS[themeId] = new Array(LEVELS));
    var left = LEVELS;
    function finish() {
      if (--left > 0) return;
      themeReady[themeId] = true;
      var list = q.slice(); q.length = 0;
      for (var k = 0; k < list.length; k++) { try { list[k](); } catch (e) {} }
    }
    for (var i = 0; i < LEVELS; i++) {
      (function (idx) {
        var im = new Image();
        im.onload = function () {
          var mx = Math.max(im.naturalWidth, im.naturalHeight) || 1;
          im.aw = im.naturalWidth / mx;
          im.ah = im.naturalHeight / mx;
          set[idx] = im;
          finish();
        };
        im.onerror = function () { set[idx] = null; finish(); };
        im.src = theme.src(idx + 1);
      })(i);
    }
  }

  function loadSpecialSprite(kind, cb) {
    var im = new Image();
    im.onload = function () {
      var mx = Math.max(im.naturalWidth, im.naturalHeight) || 1;
      im.aw = im.naturalWidth / mx;
      im.ah = im.naturalHeight / mx;
      SPECIAL_SPRITES[kind] = im;
      if (cb) cb();
    };
    im.onerror = function () { SPECIAL_SPRITES[kind] = null; if (cb) cb(); };
    im.src = SPECIAL_SPRITE_SRC[kind] || SPECIAL_SPRITE_SRC[1];
  }

  function loadSprites() {
    var gateTheme = animalThemeForStage(activeStage());
    var gateLeft = 1 + SPECIAL_COUNT;     // 시작 테마 세트 1콜백 + 6종 스페셜 콜백
    function gateDone() {
      if (--gateLeft === 0) {
        spritesReady = true;
        els.startBtn.disabled = false;
        els.startBtn.textContent = tr('start');
        els.startBtn.classList.add('ready');
        refreshDexTheme();
        updateHud();
        if (state === 'title' && pendingDrops.length === 0 && cats.length === 0) setTimeout(buildAttract, 260);
        // 미리보기 중에 바뀐 경우를 위해 한 번 더 갱신
        refreshDexTheme();
      }
    }
    loadThemeSet(gateTheme, gateDone);
    // 나머지 6테마도 미리 준비 (스테이지마다 바로 전환)
    for (var t = 0; t < THEME_CYCLE.length; t++) {
      (function (tid) {
        if (tid === gateTheme) return;
        loadThemeSet(tid, function () {
          if (currentTheme === tid) { refreshDexTheme(); updateHud(); }
        });
      })(THEME_CYCLE[t]);
    }
    for (var spk = 1; spk <= SPECIAL_COUNT; spk++) loadSpecialSprite(spk, gateDone);
    // warm the background image cache for every stage
    for (var b = 0; b < BG_SRC.length; b++) {
      (function (src) { var bg = new Image(); bg.src = src; })(BG_SRC[b]);
    }
  }

  function bindEvents() {
    canvas.addEventListener('pointerdown', onPointerDown, { passive: false });
    canvas.addEventListener('pointermove', onPointerMove, { passive: false });
    canvas.addEventListener('pointerup', onPointerUp, { passive: false });
    canvas.addEventListener('pointercancel', onPointerCancel);
    canvas.addEventListener('contextmenu', function (e) { e.preventDefault(); });
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('blur', onPointerCancel);
    window.addEventListener('mochi:match', onMatchEvent);          // 🃏 짝맞추기 열림/닫힘 → 본판 일시정지
    window.addEventListener('mochi:whack', onMatchEvent);          // 🔨 뿅망치 열림/닫힘 → 본판 일시정지
    window.addEventListener('devicemotion', onDeviceMotion);      // 📱 폰을 흔들면 모찌 믹스!

    els.startBtn.addEventListener('click', function () { startGame(); });
    els.againBtn.addEventListener('click', onAgainClick);
    if (els.homeBtn) els.homeBtn.addEventListener('click', onHomeClick);
    if (els.shakeBtn) els.shakeBtn.addEventListener('click', onShakeClick);
    if (els.shakeBtn) els.shakeBtn.addEventListener('animationend', function (e) { if (e.animationName === 'shakeTapPop') this.classList.remove('tap-pop'); });
    // 🎮 미니게임 플로팅 버튼 → 큰 선택 팝업 모달 (바깥 탭·✕·Esc로 닫기 · 카드 탭 → 해당 미니게임 바로 시작)
    if (els.miniBtn) els.miniBtn.addEventListener('click', function () {
      els.miniBtn.classList.remove('tap-pop');
      void els.miniBtn.offsetWidth;
      els.miniBtn.classList.add('tap-pop');
      openMiniModal();
    });
    if (els.miniBtn) els.miniBtn.addEventListener('animationend', function (e) { if (e.animationName === 'shakeTapPop') this.classList.remove('tap-pop'); });
    if (els.miniModal) els.miniModal.addEventListener('click', function (e) {
      if (e.target === els.miniModal) { closeMiniModal(); return; }
      var opt = e.target && e.target.closest ? e.target.closest('.mini-option') : null;
      if (opt) onMiniPick(opt === els.miniWhackBtn || opt.id === 'miniWhackBtn' ? 'whack' : 'match');
    });
    if (els.miniCloseBtn) els.miniCloseBtn.addEventListener('click', function (e) { e.stopPropagation(); closeMiniModal(); });
    // ⬆️ 구버전 앱 업데이트 안내 모달 (배경 탭 · 닫기 · 업데이트 링크)
    if (els.updateModal) els.updateModal.addEventListener('click', function (e) { if (e.target === els.updateModal) closeUpdateGuide(); });
    if (els.updateCloseBtn) els.updateCloseBtn.addEventListener('click', function (e) { e.stopPropagation(); closeUpdateGuide(); });
    if (els.updateGoBtn) els.updateGoBtn.addEventListener('click', function () { closeUpdateGuide(); });
    // ⭐ 첫 게임 완료 후 별점·리뷰 남기기 팝업 (2027-01-02c)
    window.addEventListener('mochi:round', onMiniRound);          // 미니게임 클리어(짝맞추기·뿅망치) → 리뷰 팝업 후보
    if (els.reviewModal) els.reviewModal.addEventListener('click', function (e) { if (e.target === els.reviewModal) onReviewLater(); });
    if (els.reviewCloseBtn) els.reviewCloseBtn.addEventListener('click', function (e) { e.stopPropagation(); onReviewLater(); });
    if (els.reviewLaterBtn) els.reviewLaterBtn.addEventListener('click', function (e) { e.stopPropagation(); onReviewLater(); });
    if (els.reviewGoBtn) els.reviewGoBtn.addEventListener('click', function () { onReviewGo(); });
    if (els.stageAura) els.stageAura.addEventListener('animationend', function () { this.classList.remove('show'); });
    if (els.stageRibbon) els.stageRibbon.addEventListener('animationend', function () { this.classList.remove('show'); });
    // 🎨 STAGE CLEAR 일러스트 카드 — 탭하면 다음 스테이지로 슝~ / 🖼️ 클리어 앨범 크게 보기
    if (els.clearCard) els.clearCard.addEventListener('click', function () { hideClearCard(true); });
    if (els.clearCardNext) els.clearCardNext.addEventListener('click', function (e) { e.stopPropagation(); hideClearCard(true); });
    if (els.albumGrid) els.albumGrid.addEventListener('click', function (e) {
      var b = e.target && e.target.closest ? e.target.closest('[data-album]') : null;
      if (!b) return;
      var id = b.getAttribute('data-album');
      if (b.getAttribute('data-locked')) { showToast(fmtT('albumLockedHint', { n: firstStageForTheme(id) })); return; }
      openAlbumView(id);
    });
    if (els.albumViewClose) els.albumViewClose.addEventListener('click', function (e) { e.stopPropagation(); closeAlbumView(); });
    if (els.albumViewer) els.albumViewer.addEventListener('click', function (e) { if (e.target === els.albumViewer) closeAlbumView(); });
    if (els.feverBurst) els.feverBurst.addEventListener('animationend', function () { this.classList.remove('show'); });
    if (els.missionPop) els.missionPop.addEventListener('animationend', function () { this.classList.remove('show'); });

    // ① 모드(🎮 클래식 단독 고정) · ② 미션 · ④ 오늘의 도전
    var mbtns = [els.modeClassicBtn];
    for (var mb = 0; mb < mbtns.length; mb++) {
      if (!mbtns[mb]) continue;
      (function (btn) {
        btn.addEventListener('click', function () {
          if (Snd) Snd.unlock();
          setMode(btn.getAttribute('data-mode'));
        });
      })(mbtns[mb]);
    }
    if (els.dailyBtn) els.dailyBtn.addEventListener('click', function () { openModal('daily'); });
    if (els.dexOpenBtn) els.dexOpenBtn.addEventListener('click', function () { openModal('dex'); });
    if (els.dexStrip) els.dexStrip.addEventListener('click', function () { openModal('dex'); });
    if (els.dexCloseBtn) els.dexCloseBtn.addEventListener('click', closeModal);
    if (els.dailyCloseBtn) els.dailyCloseBtn.addEventListener('click', closeModal);
    if (els.dexModal) els.dexModal.addEventListener('click', function (e) { if (e.target === els.dexModal) closeModal(); });
    if (els.dailyModal) els.dailyModal.addEventListener('click', function (e) { if (e.target === els.dailyModal) closeModal(); });
    if (els.themeList) els.themeList.addEventListener('click', function (e) {
      var b = e.target && e.target.closest ? e.target.closest('[data-theme]') : null;
      if (!b || b.disabled) return;
      setThemePref(b.getAttribute('data-theme'));
    });
    if (els.titleList) els.titleList.addEventListener('click', function (e) {
      var b = e.target && e.target.closest ? e.target.closest('[data-title]') : null;
      if (!b || b.disabled) return;
      equipTitle(b.getAttribute('data-title'));
    });
    if (els.shareBtn) els.shareBtn.addEventListener('click', function () {
      copyShareCard();
      flashShareButton(els.shareBtn, 'goShare', 'goCopied');
    });
    if (els.dailyShareBtn) els.dailyShareBtn.addEventListener('click', function () {
      copyShareCard();
      flashShareButton(els.dailyShareBtn, 'dailyShareBtn', 'dailyCopied');
    });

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
    bootAtMs = (window.performance && performance.now) ? performance.now() : Date.now();
    cacheEls();
    canvas = els.canvas;
    ctx = canvas.getContext('2d');

    // restore stored prefs
    lang = lsGet(LS_LANG, 'ko');
    if (!I18N[lang]) lang = 'ko';
    muted = lsGet(LS_MUTED, '0') === '1';
    var b = parseInt(lsGet(LS_BEST, '0'), 10);
    best = isFinite(b) && b > 0 ? b : 0;
    var mst = parseInt(lsGet(LS_MAXSTAGE, '1'), 10);
    maxStageEver = Math.max(isFinite(mst) ? clamp(mst, 1, STAGE_COUNT) : 1, stageFromScore(best));
    bgmOn = lsGet(LS_BGM, '1') !== '0';

    // ── 2단계 도파민 저장값 복원 ──
    // 🎮 클래식 단독 고정 — 예전에 저장된 mode === 'ta' 가 남아 있어도 로드 시 클래식으로 강제 전환
    mode = 'classic';
    lsSet(LS_MODE, 'classic');
    var bta = parseInt(lsGet(LS_BEST_TA, '0'), 10);
    bestTa = isFinite(bta) && bta > 0 ? bta : 0;
    try { collection = JSON.parse(lsGet(LS_COLL, '{}')) || {}; } catch (e) { collection = {}; }
    try {
      var ut = JSON.parse(lsGet(LS_UNLOCKED_THEMES, '["cat","dog"]'));
      unlockedThemes = Array.isArray(ut) && ut.length ? ut : ['cat', 'dog'];
    } catch (e2) { unlockedThemes = ['cat', 'dog']; }
    if (unlockedThemes.indexOf('cat') < 0) unlockedThemes.unshift('cat');
    themePref = lsGet(LS_THEME_PREF, 'auto');
    if (themePref !== 'auto' && (!ANIMAL_THEMES[themePref] || unlockedThemes.indexOf(themePref) < 0)) themePref = 'auto';
    loadClearAlbum();                 // 🖼️ 클리어 앨범 복원 + 이전 클리어 기록 반영
    try { unlockedTitles = JSON.parse(lsGet(LS_TITLES, '[]')) || []; } catch (e3) { unlockedTitles = []; }
    equippedTitle = lsGet(LS_TITLE_EQ, '') || '';
    if (equippedTitle && unlockedTitles.indexOf(equippedTitle) < 0) equippedTitle = '';
    try {
      var t5 = JSON.parse(lsGet(LS_TOP5, '{"classic":[],"ta":[]}')) || {};
      top5 = { classic: Array.isArray(t5.classic) ? t5.classic : [], ta: Array.isArray(t5.ta) ? t5.ta : [] };
    } catch (e4) { top5 = { classic: [], ta: [] }; }
    try { daily = JSON.parse(lsGet(LS_DAILY, 'null')); } catch (e5) { daily = null; }
    try {
      var tt = JSON.parse(lsGet(LS_TOTALS, '{}')) || {};
      totals = { merges: tt.merges | 0, plays: tt.plays | 0, maxCombo: tt.maxCombo | 0, maxLevel: tt.maxLevel | 0, specials: tt.specials | 0, grand: tt.grand | 0 };
    } catch (e6) { totals = { merges: 0, plays: 0, maxCombo: 0, maxLevel: 0, specials: 0, grand: 0 }; }
    initDaily();

    // stage background layers + optional ?stage=N preview + ?spawn=rainbow|bomb debug
    forcedStage = parseForcedStage();
    forcedSpawn = parseForcedSpawn();
    stage = forcedStage || 1;
    currentTheme = animalThemeForStage(activeStage());
    unlockTheme(currentTheme, true);
    if (els.app) els.app.setAttribute('data-animal', currentTheme);
    currentPick = randomSpawnPick();
    nextPick = randomSpawnPick();
    bgLayers = Array.prototype.slice.call(document.querySelectorAll('.bg-layer'));
    if (bgLayers.length >= 2) {
      var firstBg = bgLayers[0];
      firstBg.style.transition = 'none';
      firstBg.style.backgroundImage = stageBgImage(1);
      firstBg.classList.add('on');
      void firstBg.offsetWidth;
      firstBg.style.transition = '';
      bgActive = 0;
      bgShownStage = 1;
      if (forcedStage > 1) setStageBg(forcedStage, true);
    }
    buildAmbient();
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
    refreshDopaUI();
    refreshEquipBadge();
    refreshMissionUI();
    updateHud();

    loadSprites();

    // test / debug hook
    window.__mochi = {
      snapshot: function () {
        var g = geo || {};
        return {
          state: state, score: score, best: best, combo: combo, maxLevel: maxLevel,
          merges: mergesCount, drops: dropsCount,
          mode: mode, taLeft: +Math.max(0, taLeft).toFixed(2), bestTa: bestTa, modeBest: bestForMode(),
          taHud: els.stageCount ? els.stageCount.textContent : '', taLow: !!(els.app && els.app.classList.contains('ta-low')),
          feverBurstShown: !!(els.feverBurst && els.feverBurst.classList.contains('show')),
          feverBurstText: els.feverBurstTitle ? els.feverBurstTitle.textContent : '',
          feverBurstSub: els.feverBurstSub ? els.feverBurstSub.textContent : '',
          feverExplosions: feverExplosionsTotal, runFeverExplosions: runFeverExplosions,
          mission: mission ? { stage: mission.stage, type: mission.def.type, level: mission.def.level || 0, reward: mission.def.reward, progress: mission.done ? mission.target : missionProgressValue(), target: mission.target, done: !!mission.done, text: els.missionText ? els.missionText.textContent : '', prog: els.missionProg ? els.missionProg.textContent : '', popShown: !!(els.missionPop && els.missionPop.classList.contains('show')), popKicker: els.missionPopKicker ? els.missionPopKicker.textContent : '', popReward: els.missionPopReward ? els.missionPopReward.textContent : '' } : null,
          lastMission: lastMissionResult,
          themePref: themePref, unlockedThemes: unlockedThemes.slice(),
          collectionCounts: (function () { var o = {}; for (var ci = 0; ci < THEME_CYCLE.length; ci++) { var tid = THEME_CYCLE[ci]; o[tid] = (collection[tid] || []).length; } return o; })(),
          collectionTotal: collectionTotal(),
          unlockedTitles: unlockedTitles.slice(), equippedTitle: equippedTitle, equippedTitleName: equippedTitle ? titleNameById(equippedTitle) : '',
          top5: { classic: top5.classic.slice(), ta: top5.ta.slice() },
          daily: { date: daily ? daily.date : '', quests: dailyQuestsFor(daily ? daily.date : todayKey()).map(function (q) { return { id: q.id, ico: q.ico, target: q.target, progress: Math.min(q.target, (daily.progress || {})[q.id] || 0), done: !!((daily.done || {})[q.id]), text: tr(q.key) }; }), allDone: dailyAllDone() },
          modalOpen: modalOpenId,
          modalShown: { dex: !!(els.dexModal && els.dexModal.classList.contains('show')), daily: !!(els.dailyModal && els.dailyModal.classList.contains('show')), mini: !!(els.miniModal && els.miniModal.classList.contains('show')) },
          matchOpen: matchOpen,
          miniOpen: miniOpen,
          miniBestText: { match: els.miniMatchBest ? els.miniMatchBest.textContent : '', whack: els.miniWhackBest ? els.miniWhackBest.textContent : '' },
          match: (window.MochiMatch && window.MochiMatch.state) ? window.MochiMatch.state() : null,
          whack: (window.MochiWhack && window.MochiWhack.state) ? window.MochiWhack.state() : null,
          toast: els.dopaToast ? els.dopaToast.textContent : '', toastShown: !!(els.dopaToast && els.dopaToast.classList.contains('show')),
          totals: { merges: totals.merges, plays: totals.plays, maxCombo: totals.maxCombo, maxLevel: totals.maxLevel, specials: totals.specials, grand: totals.grand },
          runMaxCombo: runMaxCombo, lastResult: lastResult, resultTitle: els.goTitle ? els.goTitle.textContent : '',
          shareText: lastResult ? buildShareText(lastResult) : '',
          themeReadyAll: (function () { var o = {}; for (var ti = 0; ti < THEME_CYCLE.length; ti++) { var id = THEME_CYCLE[ti]; o[id] = !!themeReady[id] && !!(SPRITE_SETS[id] && SPRITE_SETS[id][0] && SPRITE_SETS[id][0].naturalWidth); } return o; })(),
          dangerTimer: +dangerTimer.toFixed(2), dangerActive: dangerActive,
          currentLevel: currentPick.level, nextLevel: nextPick.level,
          currentSpecial: currentPick.special, nextSpecial: nextPick.special,
          currentPick: { level: currentPick.level, special: currentPick.special },
          nextPick: { level: nextPick.level, special: nextPick.special },
          theme: currentTheme, themeObjId: themeObj(currentTheme).id, themeSpriteKind: themeObj(currentTheme).procedural ? 'proc' : 'png',
          themeReady: { cat: !!themeReady.cat, dog: !!themeReady.dog, bunny: !!themeReady.bunny, bear: !!themeReady.bear, fox: !!themeReady.fox, dino: !!themeReady.dino, sweet: !!themeReady.sweet },
          forcedSpawn: forcedSpawn, specialCfg: specialConfig(activeStage()),
          specialStats: {
            spawned: specialStats.spawned, rainbowMerges: specialStats.rainbowMerges, jokerDuo: specialStats.jokerDuo,
            kingEvolve: specialStats.kingEvolve, bombExplosions: specialStats.bombExplosions, bombKills: specialStats.bombKills,
            bombProtected: specialStats.bombProtected, specialBonus: specialStats.specialBonus,
            magnetPulls: specialStats.magnetPulls, magnetPairs: specialStats.magnetPairs,
            feverTriggers: specialStats.feverTriggers, feverMerges: specialStats.feverMerges,
            hammerBonks: specialStats.hammerBonks, hammerBigs: specialStats.hammerBigs, hammerJumpTotal: specialStats.hammerJumpTotal,
            hammerKills: specialStats.hammerKills, hammerProtected: specialStats.hammerProtected,
            chillTriggers: specialStats.chillTriggers
          },
          hammer: {
            active: hammerFx.length, pending: hammerPending.length,
            fx: hammerFx.map(function (h) {
              return { x: Math.round(h.tx), y: Math.round(h.ty), band: Math.round(h.band), t: +(time - h.t0).toFixed(3), hit: time >= h.hit, done: !!h.done };
            }),
            last: lastHammer
          },
          fever: { active: feverActive(), left: +Math.max(0, feverUntil - time).toFixed(2), mult: feverMult(), count: feverCount, badgeShown: feverBadgeShown, badgeText: els.feverBadge ? els.feverBadge.textContent : '' },
          chill: { active: chillActive(), left: +Math.max(0, chillUntil - time).toFixed(2), count: chillCount, scale: SPECIAL_CFG.chillScale },
          specials: cats.filter(function (c) { return !c.consumed && c.special; }).map(function (c) {
            return { special: c.special, kind: SPECIAL_KINDS[c.special], x: Math.round(c.body.position.x), y: Math.round(c.body.position.y), r: Math.round(c.pr), fuse: !!c.fuseStarted, fuseLeft: c.fuseStarted ? +(c.fuseEnd - time).toFixed(2) : null };
          }),
          unlockLine: els.stageBannerUnlock ? els.stageBannerUnlock.textContent : '',
          unlockShown: !!(els.stageBannerUnlock && els.stageBannerUnlock.classList.contains('show')),
          guideLine: els.stageBannerGuide ? els.stageBannerGuide.textContent : '',
          guideLineShown: !!(els.stageBannerGuide && els.stageBannerGuide.classList.contains('show')),
          guideOn: guideEnabled(),
          themeLine: els.stageBannerTheme ? els.stageBannerTheme.textContent : '',
          themeLineShown: !!(els.stageBannerTheme && els.stageBannerTheme.classList.contains('show')),
          nextOrbClass: els.nextOrb ? els.nextOrb.className : '',
          nextOrbSpecial: els.nextOrb ? els.nextOrb.getAttribute('data-special') : '',
          nextImgSrc: (function () { var s = els.nextImg ? (els.nextImg.getAttribute('src') || '') : ''; return s.indexOf('data:') === 0 ? ('data-url(' + s.length + ')') : s; })(),
          discovered: Array.from(discovered),
          spritesReady: spritesReady, lang: lang, muted: muted, bgmOn: bgmOn,
          bgm: (Snd && Snd.bgmState) ? Snd.bgmState() : null,
          stage: activeStage(), stageScore: stage, stageTarget: stageTargetOf(activeStage()), stageCum: STAGE_CUM[activeStage()] || 0,
          maxStageEver: maxStageEver, forcedStage: forcedStage, bgStage: bgShownStage,
          stageClearLock: stageClearLock, clearPending: clearQueue.length, clearBonus: clearBonusTotal, grandMaster: grandMaster,
          shakesLeft: shakesLeft, shakesTotal: shakesTotal, shakeCooldown: +shakeCooldown.toFixed(2), shakeAnimT: +shakeAnimT.toFixed(2), adBusy: adBusy, adsPaused: adsPaused,
          shakeFreeMax: SHAKE_FREE_PER_RUN, shakeAdMode: shakesLeft <= 0, shakeAdWaiting: adBusy && adsPaused,
          shakeBtnClass: els.shakeBtn ? els.shakeBtn.className : '', shakeBtnDisabled: !!(els.shakeBtn && els.shakeBtn.disabled),
          shakeIcoText: els.shakeIco ? els.shakeIco.textContent : '', shakeLabelText: els.shakeLabel ? els.shakeLabel.textContent : '',
          shakeCountText: els.shakeCount ? els.shakeCount.textContent : '', shakeAria: els.shakeBtn ? (els.shakeBtn.getAttribute('aria-label') || '') : '',
          toastText: els.dopaToast ? els.dopaToast.textContent : '', toastShown: !!(els.dopaToast && els.dopaToast.classList.contains('show')),
          shakeDangerFree: +Math.max(0, shakeDangerFreeUntil - time).toFixed(2),
          shakeStats: { motion: shakeStats.motion, button: shakeStats.button, ads: shakeStats.ads, adShakes: shakeStats.adShakes },
          adCapability: adCapability(), appVersionLabel: appVersionLabel(), updateOpen: updateOpen,
          updateMode: updateMode, updateLatest: updateInfo ? updateInfo.latestVersion : '', updateInstalled: updateInfo ? updateInfo.installedVersion : '',
          updateSkip: lsGet(LS_UPD_SKIP, ''), updateDataMode: els.updateModal ? (els.updateModal.getAttribute('data-mode') || '') : '',
          updateShown: !!(els.updateModal && els.updateModal.classList.contains('show')),
          updateTitleText: els.updateTitle ? els.updateTitle.textContent : '', updateBodyText: els.updateBody ? els.updateBody.textContent : '',
          updateGoText: els.updateGoBtn ? els.updateGoBtn.textContent : '', updateGoHref: els.updateGoBtn ? (els.updateGoBtn.getAttribute('href') || '') : '', updateCloseText: els.updateCloseBtn ? els.updateCloseBtn.textContent : '',
          reviewOpen: reviewOpen, reviewShown: !!(els.reviewModal && els.reviewModal.classList.contains('show')),
          reviewAriaHidden: els.reviewModal ? els.reviewModal.getAttribute('aria-hidden') : '',
          reviewState: reviewStateRaw(), reviewDone: reviewIsDone(), reviewLaterActive: reviewLaterActive(), reviewEligible: reviewEligible(),
          reviewSource: reviewSource, reviewShownOnce: reviewShownOnce, reviewTimerPending: !!reviewTimer, reviewAtTime: +reviewAtTime.toFixed(2),
          runSeconds: +Math.max(0, time - runStartTime).toFixed(2),
          reviewTitleText: els.reviewTitle ? els.reviewTitle.textContent : '', reviewBodyText: els.reviewBody ? els.reviewBody.textContent : '',
          reviewGoText: els.reviewGoBtn ? els.reviewGoBtn.textContent : '', reviewGoHref: els.reviewGoBtn ? (els.reviewGoBtn.getAttribute('href') || '') : '',
          reviewGoTarget: els.reviewGoBtn ? (els.reviewGoBtn.getAttribute('target') || '') : '', reviewGoRel: els.reviewGoBtn ? (els.reviewGoBtn.getAttribute('rel') || '') : '',
          reviewLaterText: els.reviewLaterBtn ? els.reviewLaterBtn.textContent : '',
          reviewCloseAria: els.reviewCloseBtn ? (els.reviewCloseBtn.getAttribute('aria-label') || '') : '',
          toastClass: els.dopaToast ? els.dopaToast.className : '', toastOpacity: els.dopaToast ? getComputedStyle(els.dopaToast).opacity : '',
          toastRect: els.dopaToast ? (function () { var r = els.dopaToast.getBoundingClientRect(); return { x: Math.round(r.x), y: Math.round(r.y), w: Math.round(r.width), h: Math.round(r.height) }; })() : null,
          shakeDir: shakeDir, shakeDirName: shakeDir > 0 ? 'right' : 'left', shakeSide: shakeSide,
          shakeDiag: { dir: shakeDiag.dir, pulses: shakeDiag.pulses.slice(), maxVX: +shakeDiag.maxVX.toFixed(2), maxVY: +shakeDiag.maxVY.toFixed(2), maxVYUp: +shakeDiag.maxVYUp.toFixed(2), maxVYDown: +shakeDiag.maxVYDown.toFixed(2), maxSpeed: +shakeDiag.maxSpeed.toFixed(2), escapes: shakeDiag.escapes, maxPen: shakeDiag.maxPen, maxPenX: shakeDiag.maxPenX, maxPenY: shakeDiag.maxPenY },
          boardShakeCls: !!(els.stage && els.stage.classList.contains('shake-x')),
          motion: {
            supported: typeof window.DeviceMotionEvent !== 'undefined', permission: motionPermission, asked: motionAsked,
            events: motionEvents, lastDelta: motionLastDelta, lastDx: +motionLastDx.toFixed(1), dir: motionDir, locked: time < motionReadyAt, readyIn: Math.max(0, +(motionReadyAt - time).toFixed(2)),
            threshold: DEVICE_SHAKE_THRESHOLD, cooldown: DEVICE_SHAKE_COOLDOWN
          },
          stageName: stageName(activeStage()),
          stageBase: stageDef(activeStage()).base, stageTint: stageDef(activeStage()).tint, stageAmb: stageDef(activeStage()).amb,
          stageCount: els.stageCount ? els.stageCount.textContent : '',
          stageFill: els.stageFill ? els.stageFill.style.width : '',
          stageBannerShown: !!(els.stageBanner && els.stageBanner.classList.contains('show')),
          cats: cats.filter(function (c) { return !c.consumed; }).map(function (c) {
            return { level: c.level, special: c.special, x: Math.round(c.body.position.x), y: Math.round(c.body.position.y), r: Math.round(c.pr), pr: Math.round(c.pr), vr: Math.round(c.vr),
              angle: +(c.body.angle % TAU).toFixed(3), angleRaw: +c.body.angle.toFixed(3), angVel: +c.body.angularVelocity.toFixed(3), speed: +c.body.speed.toFixed(2), chilled: !!c._chilled,
              rest: +c.body.restitution.toFixed(3), fr: +c.body.friction.toFixed(3),
              fuse: !!c.fuseStarted, img: (c.img && c.img._srcTag) ? c.img._srcTag : ((c.img && c.img.src) ? String(c.img.src).split('/').pop() : '') };
          }),
          geo: {
            x0: Math.round(g.x0 || 0), x1: Math.round(g.x1 || 0), y0: Math.round(g.y0 || 0), y1: Math.round(g.y1 || 0),
            dangerY: Math.round(g.dangerY || 0), spawnY: Math.round(heldY(currentPick)), scale: +(g.scale || 0).toFixed(3)
          },
          floaters: floaters.length, particles: particles.length,
          floaterTexts: floaters.map(function (f) { return f.text; }),
          particleTypes: (function () { var o = {}; for (var pi = 0; pi < particles.length; pi++) { var pt = particles[pi].type; o[pt] = (o[pt] || 0) + 1; } return o; })(),
          hitstop: +Math.max(0, hitstopUntil - time).toFixed(3),
          comboGlow: +comboGlow.toFixed(2),
          comboBanner: {
            n: comboBannerInfo.n, text: comboBannerInfo.text, tier: comboBannerInfo.tier,
            shown: !!(els.comboBanner && els.comboBanner.classList.contains('show')),
            domText: els.comboBannerText ? els.comboBannerText.textContent : ''
          },
          aura: { kind: auraInfo.kind, shown: !!(els.stageAura && els.stageAura.classList.contains('show')), cls: els.stageAura ? els.stageAura.className : '' },
          ribbonShown: !!(els.stageRibbon && els.stageRibbon.classList.contains('show')),
          ribbonText: els.stageRibbonText ? els.stageRibbonText.textContent : '',
          clearAlbum: clearAlbum.slice(), clearAlbumCount: albumUnlockedCount(), clearAlbumLs: lsGet(LS_CLEAR_ALBUM, '[]'),
          clearCardShown: !!(els.clearCard && els.clearCard.classList.contains('show')),
          clearCardOut: !!(els.clearCard && els.clearCard.classList.contains('out')),
          clearCardTheme: clearCardTheme,
          clearCardKicker: els.clearCardKicker ? els.clearCardKicker.textContent : '',
          clearCardTitle: els.clearCardTitle ? els.clearCardTitle.textContent : '',
          clearCardSub: els.clearCardSub ? els.clearCardSub.textContent : '',
          clearCardNextText: els.clearCardNext ? els.clearCardNext.textContent : '',
          clearCardBadgeOn: !!(els.clearCardBadge && els.clearCardBadge.classList.contains('on')),
          clearCardConfetti: els.clearCardConfetti ? els.clearCardConfetti.children.length : 0,
          clearCardImg: els.clearCardImg ? (els.clearCardImg.getAttribute('src') || '') : '',
          clearCardImgLoaded: !!(els.clearCardImg && els.clearCardImg.complete && els.clearCardImg.naturalWidth > 0),
          albumOpen: albumOpen, albumViewTheme: albumOpen ? albumViewTheme : '',
          albumViewImg: (albumOpen && els.albumViewImg) ? (els.albumViewImg.getAttribute('src') || '') : '',
          albumViewImgLoaded: !!(albumOpen && els.albumViewImg && els.albumViewImg.complete && els.albumViewImg.naturalWidth > 0),
          albumCountText: els.albumCount ? els.albumCount.textContent : '',
          albumCells: (function () { var o = []; if (!els.albumGrid) return o; var ch = els.albumGrid.children; for (var ci = 0; ci < ch.length; ci++) o.push({ id: ch[ci].getAttribute('data-album'), locked: !!ch[ci].getAttribute('data-locked') }); return o; })(),
          bgImage: bgLayers.length ? String(bgLayers[bgActive].style.backgroundImage || '').slice(0, 300) : '',
          shakeTime: +shakeTime.toFixed(2)
        };
      },
      start: function () { startGame(); },
      dropAt: function (x) {
        if (state !== 'playing') return false;
        aimX = clampAim(x, currentPick);
        cooldown = 0;
        return dropCurrent();
      },
      dropLevel: function (level, x) {
        if (state !== 'playing') return false;
        currentPick = { level: clamp(level | 0, 1, LEVELS), special: SPECIAL_NONE };
        aimX = clampAim(x == null ? (geo.x0 + geo.x1) / 2 : x, currentPick);
        cooldown = 0;
        return dropCurrent();
      },
      dropSpecial: function (kind, x) {
        if (state !== 'playing') return false;
        var sp = specialIdFromKind(kind) || SPECIAL_RAINBOW;
        currentPick = { level: 0, special: sp };
        aimX = clampAim(x == null ? (geo.x0 + geo.x1) / 2 : x, currentPick);
        cooldown = 0;
        return dropCurrent();
      },
      spawnSpecial: function (kind, x, y) {
        var sp = specialIdFromKind(kind) || SPECIAL_RAINBOW;
        var c = addCat(0, x == null ? (geo.x0 + geo.x1) / 2 : x, y == null ? geo.y0 + 60 : y, { special: sp });
        return { special: c.special, kind: SPECIAL_KINDS[c.special], r: Math.round(c.pr) };
      },
      pinSpecial: function (kind, x, y) {
        var sp = specialIdFromKind(kind) || SPECIAL_RAINBOW;
        var c = addCat(0, x == null ? (geo.x0 + geo.x1) / 2 : x, y == null ? geo.dangerY - 18 : y, { special: sp });
        M.Body.setStatic(c.body, true);
        c.born = time - 10;
        return true;
      },
      setCurrent: function (level) {
        currentPick = { level: clamp(level | 0, 1, LEVELS), special: SPECIAL_NONE };
        heldAppearT = time;
        updateHud();
      },
      setNext: function (level) {
        nextPick = { level: clamp(level | 0, 1, LEVELS), special: SPECIAL_NONE };
        updateHud();
      },
      setNextSpecial: function (kind) {
        nextPick = { level: 0, special: specialIdFromKind(kind) || SPECIAL_RAINBOW };
        updateHud();
      },
      showBanner: function (n) { showStageBanner(clamp(n | 0, 1, STAGE_COUNT), false, false); return els.stageBannerUnlock ? els.stageBannerUnlock.textContent : ''; },
      specialConfig: function (s) { return specialConfig(s == null ? activeStage() : s); },
      setTheme: function (id) { setAnimalTheme(id, {}); return currentTheme; },
      setFever: function (sec) { feverUntil = (+sec > 0) ? time + (+sec) : 0; return +Math.max(0, feverUntil - time).toFixed(2); },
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
      addScore: function (pts) { addScore(Math.round(+pts || 0)); return score; },
      step: function (dt) { update(dt || 1 / 60); },
      setStagePreview: function (n) {
        n = clamp(n | 0, 1, STAGE_COUNT);
        if (state === 'playing') {
          score = STAGE_CUM[n - 1]; stage = n; grandMaster = false;
          if (n > maxStageEver) { maxStageEver = n; lsSet(LS_MAXSTAGE, maxStageEver); }
          var th = animalThemeForStage(n);
          if (th !== currentTheme) setAnimalTheme(th, { keepDiscovered: true });
          checkTitles();
          setStageBg(n, true); buildAmbient(); initMission(stage); updateHud(); refreshShakeUI(); refreshDopaUI();
        }
        return activeStage();
      },
      // ── 2단계 도파민 테스트 훅 ──
      setMode: function (m) { return setMode(m, { force: true }); },
      setTaLeft: function (s) { taLeft = clamp(+s || 0, 0, TA_DURATION); refreshStageUI(); updateTaHud(); return taLeft; },
      setThemePref: function (id) { return setThemePref(id || 'auto'); },
      unlockTheme: function (id) { unlockTheme(id, true); return unlockedThemes.slice(); },
      equipTitle: function (id) { return equipTitle(id); },
      openDex: function () { openModal('dex'); return modalOpenId; },
      openDaily: function () { openModal('daily'); return modalOpenId; },
      openMini: function () { openMiniModal(); return miniOpen; },
      closeMini: function () { closeMiniModal(); return miniOpen; },
      openMatch: function (d) { if (window.MochiMatch) window.MochiMatch.open(d); return matchOpen; },
      closeMatch: function () { if (window.MochiMatch) window.MochiMatch.close(); return matchOpen; },
      openWhack: function (d) { if (window.MochiWhack) window.MochiWhack.open(d); return matchOpen; },
      closeWhack: function () { if (window.MochiWhack) window.MochiWhack.close(); return matchOpen; },
      closeModal: function () { closeModal(); return modalOpenId; },
      completeMission: function () { if (mission && !mission.done) { mission.progress = mission.target; completeMission(); } return mission ? { done: mission.done, reward: mission.def.reward } : null; },
      triggerFeverExplosion: function () { triggerFeverExplosion(); return feverExplosionsTotal; },
      share: function () { return copyShareCard(); },
      getShareText: function () { return buildShareText(lastResult); },
      setDailyDate: function (d) { daily = { date: String(d), progress: {}, done: {} }; try { lsSet(LS_DAILY, JSON.stringify(daily)); } catch (e) {} refreshDopaUI(); if (modalOpenId === 'daily') renderDailyModal(); return daily.date; },
      dailyQuestsFor: function (d) { return dailyQuestsFor(d).map(function (q) { return q.id; }); },
      shakeNow: function () { onShakeClick(); },
      showClear: function (themeId, stageN, isFinal) {
        if (!CLEAR_ART[themeId]) return false;
        var nw = addClearAlbum(themeId);
        if (modalOpenId === 'dex') renderDexModal();
        return showClearCard(themeId, clamp(stageN | 0 || firstStageForTheme(themeId), 1, STAGE_COUNT), !!isFinal, nw);
      },
      hideClear: function () { hideClearCard(false); return true; },
      clearAlbum: function () { return clearAlbum.slice(); },
      openAlbum: function (themeId) { return openAlbumView(themeId || clearAlbum[0] || 'cat'); },
      closeAlbum: function () { closeAlbumView(); return albumOpen; },
      // ⭐ 리뷰 팝업 검증 훅 (2027-01-02c)
      reviewPrompt: function (source) { return openReviewPrompt(typeof source === 'string' ? source : 'debug', true); },
      reviewClose: function () { return closeReviewPrompt(); },
      reviewReset: function () { lsSet(LS_REVIEW, ''); reviewShownOnce = false; if (reviewTimer) { clearTimeout(reviewTimer); reviewTimer = 0; } reviewAtTime = 0; return true; },
      geo: function () { return geo; }
    };

    requestAnimationFrame(frame);
    checkAutoUpdatePrompt();               // 📲 앱 진입 시 version.json 기반 자동 업데이트 안내 (앱 환경에서만)
    checkReviewDebugOption();              // ⭐ ?review=1 디버그 미리보기 (검증용)
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})();

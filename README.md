# 🐱 모찌 캣 머지 (Mochi Cat Merge)

> 떡고양이를 합쳐 그랜드 왕모찌를 만들어요!

다온소프트(DAONSOFT)의 첫 공식 게임입니다. 11단계 떡고양이를 같은 단계끼리 합쳐 점점 더 큰 모찌로 키우는 쫀득한 물리 머지 퍼즐입니다.

- **라이브**: <https://kiyoung762-design.github.io/mochi-cat-merge/>
- **저장소**: `kiyoung762-design/mochi-cat-merge` (public · GitHub Pages `main` / root)
- **가격**: 100% 무료 · 가입 0 · 계정 0 · 광고는 선택(🐾 흔들기 충전용 보상형 광고)

## 특징

- **11단계 3D 떡고양이 스프라이트** — 벚꽃 아기 모찌 → … → 그랜드 왕모찌 (흰 배경을 자동 누끼 처리한 투명 PNG)
- **Matter.js 물리 엔진** (로컬 번들, CDN 의존 0) — 쌓이고 굴러가는 쫀득한 물리
- **직접 그린 유리병·원목 프레임** — 나무결, 골드 브래킷·리벳, 유리 반사광, 내부 그림자
- **손맛(Juice)** — 스쿼시 & 스트레치, 스파클·하트·별 파티클, 충격파 링, `+점수` · `COMBO xN!`, 화면 흔들림, 진동
- **그랜드 합체** — 그랜드 왕모찌 두 개가 만나면 대량 보너스 + 컨페티 팡파르
- **20단계 스테이지 & 배경 변화** — 5장 기본 배경(햇살 베이커리 · 노을 디저트 카페 · 별빛 파티시에 · 벚꽃 가든 · 황금 로열 왕궁)에 단계별 색감 오버레이 + 분위기 파티클(꽃잎·별빛·눈송이·금가루·반딧불·구름·다이아 등)을 조합한 **STAGE 1 ~ STAGE 20**(다이아 로열 그랜드까지). 새 이미지 추가 0장 — CSS 그라데이션 + 캔버스 파티클
- **단계 목표 점수** — `STAGE n` 목표 = `10,000 + (n-1) × 5,000` (10,000 → 25,000 → 45,000 → 70,000 → … → 1,150,000). 상단 게이지는 현재 단계 진행률(`4,200 / 15,000`)
- **STAGE UP! 연출** — 목표 점수 돌파 순간 유리통 안의 모찌가 **팡! 팡! 연쇄 폭발**(하얀 섬광·부스러기·스파클 + 레벨 비례 보너스 `+120` 팝업, 다음 단계 목표의 20% 상한 + `stageClearLock`으로 연쇄 폭주 방지) → 통이 비워지고 배경 1.25초 크로스페이드 + `STAGE 2! 노을 디저트 카페` 축하 배너. STAGE 20 돌파 시 `GRAND MASTER!` 특별 배너 후 무한 도전
- **🐾 흔들기 스킬** — 고양이 앞발이 화면 옆에서 들어와 유리통을 좌우로 흔들면 모찌들이 Matter.js `applyForce`로 튕겨 오르며 굴러 합체. 판당 무료 1회 + STAGE UP마다 +1회 충전, 소진 시 `📺 광고 보고 흔들기`(보상형 광고 3초 → 즉시 발동). 쿨타임 1.5초 · 위험선 안전 클램프
- **보상형 광고 연동 구조** — `js/ads.js`의 `REWARDED_AD_MODE` 스위치(`preview` / `admob`)와 `showRewardedAd(onReward)`. 웹에서는 다온소프트 자체 안내 프리뷰(3초, 스킵 불가)로 동작하고, AdMob 출시 시 광고 단위 ID만 교체
- **위험선** — 상단 15% 위험선에 2.5초 이상 머물면 붉게 점멸 + 카운트다운 → 게임 오버
- **Web Audio 합성 사운드** — 외부 음원 파일 0. 콤보마다 도-레-미-파-솔-라-시-도 음정 상승
- **KO / EN / JA** 3개 언어, 음소거·최고 점수 `localStorage` 저장
- 모바일 한 손 터치 + 데스크톱 마우스/키보드(←→ 이동, Space 낙하)

## 구성

| 경로 | 설명 |
| --- | --- |
| `index.html` | 화면 골격 (HUD · 무대 · 진화 도감 · 타이틀 · 게임오버 모달) |
| `styles.css` | 따뜻한 베이커리 파스텔 UI, 반응형(390×844 ~ 데스크톱 1440×900) |
| `js/game.js` | Matter.js 물리, 합체 로직, 20단계 스테이지 · 클리어 폭발 · 🐾 흔들기, 캔버스 렌더러 |
| `js/audio.js` | Web Audio API 사운드 합성 (합체 · 흔들기 · 클리어 팡! · 스테이지 업) |
| `js/ads.js` | 보상형 광고 브리지 (`REWARDED_AD_MODE`: `preview` / `admob`, `showRewardedAd(onReward)`) |
| `js/i18n.js` | KO / EN / JA 문자열 (20개 스테이지명 · 스킬 · 광고 포함) |
| `vendor/matter.min.js` | Matter.js 0.19.0 (MIT) 로컬 번들 |
| `assets/cat-01.png` ~ `cat-11.png` | 11단계 투명 스프라이트 (440px) |
| `assets/bg-bakery.jpg` | STAGE 1 햇살 베이커리 배경 (아침) |
| `assets/bg-stage2.jpg` ~ `bg-stage5.jpg` | STAGE 2~5 배경 (노을 카페 · 별빛 파티시에 · 벚꽃 가든 · 황금 왕궁, 900×1600 JPEG) |
| `assets/icon-512.png`, `icon-192.png`, `favicon.png`, `apple-touch-icon.png` | 앱 아이콘 |
| `assets/og-mochi.png` | OG / Twitter 대표 이미지 (1200×630) |
| `assets/fonts/jua-subset.woff2` | 제목·UI용 둥근 한글 폰트 서브셋 (Jua, OFL) |
| `manifest.json` | PWA 매니페스트 |
| `.nojekyll` | GitHub Pages Jekyll 처리 비활성화 |

## 로컬에서 보기

```bash
python3 -m http.server 8765
# http://localhost:8765/
```

### 스테이지 배경 미리보기 (디버그)

`?stage=1` ~ `?stage=20` 쿼리로 원하는 스테이지의 배경·배지·분위기를 바로 띄워 볼 수 있습니다(예: `http://localhost:8765/?stage=12` → 홍차 석양 배경, 점수는 0부터 · 그 단계 목표만큼 쌓으면 실제 진행으로 이어짐). 평소 플레이에는 아무 영향이 없습니다.

## 라이선스

- 게임 코드·아트: © DAONSOFT. All rights reserved.
- Matter.js: MIT License (© Liam Brummitt)
- Jua 폰트: SIL Open Font License 1.1 (© Woowahan Brothers / 배민)

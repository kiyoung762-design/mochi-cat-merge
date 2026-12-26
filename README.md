# 🐱 모찌 캣 머지 (Mochi Cat Merge)

> 떡고양이를 합쳐 그랜드 왕모찌를 만들어요!

다온소프트(DAONSOFT)의 첫 공식 게임입니다. 11단계 떡고양이를 같은 단계끼리 합쳐 점점 더 큰 모찌로 키우는 쫀득한 물리 머지 퍼즐입니다.

- **라이브**: <https://kiyoung762-design.github.io/mochi-cat-merge/>
- **저장소**: `kiyoung762-design/mochi-cat-merge` (public · GitHub Pages `main` / root)
- **가격**: 100% 무료 · 가입 0 · 계정 0 · 광고는 선택(📱 흔들기 충전용 보상형 광고)

## 특징

- **11단계 3D 떡고양이 스프라이트** — 벚꽃 아기 모찌 → … → 그랜드 왕모찌 (흰 배경을 자동 누끼 처리한 투명 PNG)
- **2스테이지마다 동물 세트 전환** — `ANIMAL_THEMES` 구조: STAGE 1~2 🐱 모찌 고양이 11종 → STAGE 3~4 🐶 모찌 강아지 11종(`assets/animals/dog/dog-01.png`~`dog-11.png`) → 이후 cat/dog 교대. STAGE 2→3 돌파 순간 `🐶 강아지 11종 등장!` 알림과 함께 떨어지는 모찌·`다음` 미리보기·진화 도감이 전부 강아지로 바뀝니다. 토끼·곰 등은 `assets/animals/<id>/<id>-01~11.png`를 넣고 `THEME_CYCLE`·`ANIMAL_THEMES`·i18n만 추가하면 바로 활성화(로드 실패 시 고양이로 안전 폴백)
- **🌈 무지개 조커 모찌 (STAGE 2부터 · ~4%)** — 어떤 Lv1~9 모찌와 닿아도 즉시 다음 단계(Lv+1)로 진화 합체! 두 배 반짝 무지개 파티클 + `🌈 WILD!` 팝업 + 맑은 하프/차임 효과음. Lv10 대왕 모찌에 닿으면 보너스 점수 폭발 + Lv11 진화, 두 조커가 만나면 보너스 + 무지개 폭발
- **💣 젤리 폭탄 모찌 (STAGE 3부터 · ~3.5%)** — 바닥·모찌에 닿으면 0.8초 통통 흔들리며 도화선 `찌직!` 점멸 → `펑!!` 폭발. 반경 안 작은/중간 모찌를 최대 4~6마리 날려 버리고 보너스 점수 + 젤리 파편 + 미세 화면 흔들림 + boom/pop 사운드. Lv10/Lv11 대왕 모찌는 보호되며 대신 큰 보너스
- **스페셜 성장** — STAGE 5·10·15·20 구간마다 조커·폭탄 등장 확률, 폭발 반경, 제거 수, 보너스 배율이 조금씩 UP. `STAGE UP!` 배너 하단에 `NEW! 🌈 …` / `UP! 💣 …` 한 줄 알림, 상단 `다음` 박스는 조커/폭탄이 나올 때 반짝이는 테두리로 예고
- **Matter.js 물리 엔진** (로컬 번들, CDN 의존 0) — 쌓이고 굴러가는 쫀득한 물리
- **직접 그린 유리병·원목 프레임** — 나무결, 골드 브래킷·리벳, 유리 반사광, 내부 그림자
- **손맛(Juice)** — 스쿼시 & 스트레치, 스파클·하트·별 파티클, 충격파 링, `+점수` · `COMBO xN!`, 화면 흔들림, 진동
- **그랜드 합체** — 그랜드 왕모찌 두 개가 만나면 대량 보너스 + 컨페티 팡파르
- **20단계 스테이지 & 배경 변화** — 5장 기본 배경(햇살 베이커리 · 노을 디저트 카페 · 별빛 파티시에 · 벚꽃 가든 · 황금 로열 왕궁)에 단계별 색감 오버레이 + 분위기 파티클(꽃잎·별빛·눈송이·금가루·반딧불·구름·다이아 등)을 조합한 **STAGE 1 ~ STAGE 20**(다이아 로열 그랜드까지). 새 이미지 추가 0장 — CSS 그라데이션 + 캔버스 파티클
- **단계 목표 점수** — `STAGE n` 목표 = `10,000 + (n-1) × 5,000` (10,000 → 25,000 → 45,000 → 70,000 → … → 1,150,000). 상단 게이지는 현재 단계 진행률(`4,200 / 15,000`)
- **STAGE UP! 연출** — 목표 점수 돌파 순간 유리통 안의 모찌가 **팡! 팡! 연쇄 폭발**(하얀 섬광·부스러기·스파클 + 레벨 비례 보너스 `+120` 팝업, 다음 단계 목표의 20% 상한 + `stageClearLock`으로 연쇄 폭주 방지) → 통이 비워지고 배경 1.25초 크로스페이드 + `STAGE 2! 노을 디저트 카페` 축하 배너. STAGE 20 돌파 시 `GRAND MASTER!` 특별 배너 후 무한 도전
- **📱 흔들기 스킬** — 스마트폰을 좌우로 흔들면(`DeviceMotionEvent` 합성 가속도 임계값 + 1.6초 쿨타임) 고양이 앞발이 유리통을 흔들어 모찌가 Matter.js `applyForce`로 튕겨 오르며 굴러 합체! 무료 **7회**(7→6→5→4→3→2→1→0), 8번째부터 `📺 광고 보고 흔들기`(보상형 광고 3초 → 즉시 발동). 버튼은 보조/수동 폴백, iOS 13+는 `시작하기` 탭에서 권한을 조용히 요청. STAGE UP마다 +1회 충전 · 쿨타임 1.5초 · 위험선 안전 클램프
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
| `js/game.js` | Matter.js 물리, 합체 로직, 20단계 스테이지 · 클리어 폭발 · 🌈💣 스페셜 · 동물 테마 · 📱 흔들기(DeviceMotion), 캔버스 렌더러 |
| `js/audio.js` | Web Audio API 사운드 합성 (합체 · 흔들기 · 클리어 팡! · 스테이지 업 · 무지개/폭탄) |
| `js/ads.js` | 보상형 광고 브리지 (`REWARDED_AD_MODE`: `preview` / `admob`, `showRewardedAd(onReward)`) |
| `js/i18n.js` | KO / EN / JA 문자열 (20개 스테이지명 · 스킬 · 광고 포함) |
| `vendor/matter.min.js` | Matter.js 0.19.0 (MIT) 로컬 번들 |
| `assets/cat-01.png` ~ `cat-11.png` | 🐱 모찌 고양이 11단계 투명 스프라이트 (440px) |
| `assets/animals/dog/dog-01.png` ~ `dog-11.png` | 🐶 모찌 강아지 11단계 투명 스프라이트 (STAGE 3~4) |
| `assets/mochi-rainbow.png` | 🌈 무지개 조커 모찌 스페셜 스프라이트 |
| `assets/mochi-bomb.png` | 💣 젤리 폭탄 모찌 스페셜 스프라이트 |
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

`?stage=1` ~ `?stage=20` 쿼리로 원하는 스테이지의 배경·배지·분위기·동물 세트를 바로 띄워 볼 수 있습니다(예: `http://localhost:8765/?stage=3` → 별빛 파티시에 + 🐶 강아지 11종, `?stage=12` → 홍차 석양 배경).

### 스페셜 테스트용 디버그 쿼리 (UI 미노출)

`?spawn=rainbow` / `?spawn=bomb` 을 붙이면 그 스페셜 모찌가 매번 나와 🌈 조커 합체 · 💣 폭탄 폭발을 바로 확인할 수 있습니다(예: `?stage=2&spawn=rainbow`, `?stage=3&spawn=bomb`). 평소 플레이에는 아무 영향이 없습니다.

## 라이선스

- 게임 코드·아트: © DAONSOFT. All rights reserved.
- Matter.js: MIT License (© Liam Brummitt)
- Jua 폰트: SIL Open Font License 1.1 (© Woowahan Brothers / 배민)

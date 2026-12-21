# 🐱 모찌 캣 머지 (Mochi Cat Merge)

> 떡고양이를 합쳐 그랜드 왕모찌를 만들어요!

다온소프트(DAONSOFT)의 첫 공식 게임입니다. 11단계 떡고양이를 같은 단계끼리 합쳐 점점 더 큰 모찌로 키우는 쫀득한 물리 머지 퍼즐입니다.

- **라이브**: <https://kiyoung762-design.github.io/mochi-cat-merge/>
- **저장소**: `kiyoung762-design/mochi-cat-merge` (public · GitHub Pages `main` / root)
- **가격**: 100% 무료 · 광고 0 · 가입 0 · 계정 0

## 특징

- **11단계 3D 떡고양이 스프라이트** — 벚꽃 아기 모찌 → … → 그랜드 왕모찌 (흰 배경을 자동 누끼 처리한 투명 PNG)
- **Matter.js 물리 엔진** (로컬 번들, CDN 의존 0) — 쌓이고 굴러가는 쫀득한 물리
- **직접 그린 유리병·원목 프레임** — 나무결, 골드 브래킷·리벳, 유리 반사광, 내부 그림자
- **손맛(Juice)** — 스쿼시 & 스트레치, 스파클·하트·별 파티클, 충격파 링, `+점수` · `COMBO xN!`, 화면 흔들림, 진동
- **그랜드 합체** — 그랜드 왕모찌 두 개가 만나면 대량 보너스 + 컨페티 팡파르
- **위험선** — 상단 15% 위험선에 2.5초 이상 머물면 붉게 점멸 + 카운트다운 → 게임 오버
- **Web Audio 합성 사운드** — 외부 음원 파일 0. 콤보마다 도-레-미-파-솔-라-시-도 음정 상승
- **KO / EN / JA** 3개 언어, 음소거·최고 점수 `localStorage` 저장
- 모바일 한 손 터치 + 데스크톱 마우스/키보드(←→ 이동, Space 낙하)

## 구성

| 경로 | 설명 |
| --- | --- |
| `index.html` | 화면 골격 (HUD · 무대 · 진화 도감 · 타이틀 · 게임오버 모달) |
| `styles.css` | 따뜻한 베이커리 파스텔 UI, 반응형(390×844 ~ 데스크톱 1440×900) |
| `js/game.js` | Matter.js 물리, 합체 로직, 캔버스 렌더러(유리병·프레임·이펙트) |
| `js/audio.js` | Web Audio API 사운드 합성 |
| `js/i18n.js` | KO / EN / JA 문자열 |
| `vendor/matter.min.js` | Matter.js 0.19.0 (MIT) 로컬 번들 |
| `assets/cat-01.png` ~ `cat-11.png` | 11단계 투명 스프라이트 (440px) |
| `assets/bg-bakery.jpg` | 햇살 드는 베이커리 배경 |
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

## 라이선스

- 게임 코드·아트: © DAONSOFT. All rights reserved.
- Matter.js: MIT License (© Liam Brummitt)
- Jua 폰트: SIL Open Font License 1.1 (© Woowahan Brothers / 배민)

# 「기름장」(옛 이름 「한 점」) — 나만의 제철 맛집 지도

네이버 지도에 저장한 맛집(직접 가 본 곳, 약 530곳)을 지도 하나에 모아 "이번 달 제철을 어디서 먹나"를 고르게 하는 웹앱. 안 가 본 곳은 '가볼 만한 노포'가 맡음. 아이폰 웹앱 기준, 인스타 팔로워·친구가 링크로 봄.
배포: https://gireumjang.github.io/ — `app/`이 바뀐 push마다 자동 배포(약 1분). **저장소는 공개**, `data/`는 비공개 저장소 hanjeom-data.

## 자세한 기록 (통째로 읽지 말고 Grep으로 필요한 줄만)

- `docs/structure.md` — 파일·스크립트·SQL마다 상세 설명, 데이터 흐름. **그 파일을 고치기 전에** 파일 이름으로 찾아 읽기
- `docs/history.md` — 기능별 동작·디자인 결정·버린 시안·끝난 할 일. **기능이나 화면을 바꾸기 전에** 기능 이름으로 찾아 읽기(이미 해 보고 버린 것을 다시 제안하지 않게)
- `docs/prd-notes.md` — 기획 결정. 새 기능을 만들기 전에 읽기. 그 밖의 설계는 `docs/prd-*.md`, `docs/superpowers/`
- 새로 생긴 상세 기록은 이 파일이 아니라 위 문서에 적는다. 여기에는 늘 지켜야 할 규칙만 짧게.

## 토큰 아끼기

- 통째로 읽지 말 것: `app/index.html`(34만 자), `app/places.js`(73만), `app/geo.js`(41만), `app/since.js`, `app/{geo,dong,water,rail,road,old}/`, `data/`. Grep으로 줄을 찾아 그 부분만 읽는다.

## 실행·시험

```bash
python3 scripts/dev_server.py              # http://localhost:5173 (대중교통·동기화는 이 서버에서만). 겹치면 PORT=5180
node scripts/shot.mjs <url> <png> <폭> <높이> [JS]   # 헤드리스 화면 확인 (WAIT=ms, PRE=JS, KEEP=1)
node scripts/test_settle.js; node scripts/test_drink.js; python -I -X utf8 scripts/test_stamp.py
```

- Python 3 + curl, 외부 패키지 없음. 작업 PC는 Windows 두 대(회사·집). 집 PC 준비는 `data/notes/집PC_이어하기.md`, 설정 맞추기는 `csync`.
- 시험할 때 실제 계정에 쓰지 않게 주의(로그인 화면은 Supabase 요청을 가로채 가짜로).

## 구조 한눈에

- `app/index.html` 앱 전체(HTML·CSS·JS, 지도는 SVG) · `season.js` 제철표 · `settle.js` 정산 · `drink.js` 술 거르기 · `config.js` 공개 키 · `sw.js` 서비스 워커
- `app/since.js` 개업 연도(손으로 관리, 자동인 `since_auto.js`보다 우선) · `app/food/` 음식 그림(넣으면 `FOOD_IMG`에 이름 추가)
- **직접 수정 금지(스크립트가 만듦)**: `places.js`·`types.js`(`build_data.py`), `geo.js`·`geo/`·`dong/`(`build_geo.py`), `water/`·`rail/`·`road/`(`build_water/rail/roads.py`), `old/`(`build_oldshops.py` + `verify_oldshops.py`), `since_auto.js`(`since_auto.py`)
- 동기화: `sync.py`(목록 → 새 가게만 수집 → 빌드 → 배포), 폰 요청은 GitHub 서버의 `cloud_sync.py`
- `supabase/*.sql`(SQL Editor에서 실행, 다시 실행해도 안전) · `supabase/functions/`(대시보드에 붙여 넣어 배포)
- 로고·아이콘·`og.png`는 `node scripts/build_logo.mjs`

## 꼭 지킬 것

**비밀·개인 정보**
- `data/`의 `shares.json`(네이버 공유 폴더 ID)·`supabase.json`(비밀 키)은 공개 저장소·채팅에 올리지 않는다. 저장 폴더 이름·닉네임도 앱에 안 보이게.
- `sb_secret_` 키는 `apikey` 헤더로만(Authorization이면 401). GH_PAT는 **2027-12-18 무렵 만료** → hanjeom-data Actions secret과 Supabase 함수 secret 둘 다 교체.
- 로그인 안 한 화면에는 네이버 별점·'후기에 많이 나온 음식'을 보이지 않는다.

**네이버 요청**
- urllib은 429로 막힘 → 모든 요청은 `curl` subprocess, 간격 2.5~4초(노포 확인은 4~7초). 수집은 한 곳에서만.
- 후기·메뉴는 처음 저장했을 때 1번만 받음. 실패해도 기존 데이터를 덮어쓰지 않는다.
- `/api/sync` POST는 `X-Hanjeom: sync` 헤더 필요.

**파일·캐시**
- 파일 읽기·쓰기는 `encoding="utf-8"`, 쓰기는 `newline="\n"`. 하위 스크립트는 `python -I -X utf8`.
- 지도 자료(`geo.js`·`geo/`·`dong/`·`water/`·`rail/`·`road/`)를 다시 만들면 `?v=`(`GEO_V` 등)를 꼭 올린다. 안 올리면 폰에 옛 파일이 남음. `old/`는 자동. 로고·og 그림을 바꿔도 `index.html`의 `?v=` 올리기.
- 출처 표시(`.attr`: OpenStreetMap·SGIS·admdongkor)는 라이선스라 지우지 않는다.

**제철·노포**
- 제철표는 그 달에 가장 맛있는 특정 재료나 그 철에 일부러 찾는 메뉴만. 정규식은 오탐 주의(하모→하모니, 도미→도미노) → 고치면 실제로 걸리는 가게를 확인. 수동 태그 기능은 안 만듦.
- 노포는 '확실하지 않은 곳은 제외'. 네이버 확인이 끝난 시·도만 앱에 열림(`checked`).

**노포 네이버 확인(진행 중, 12-22~)**
- `sh scripts/verify_all_oldshops.sh`(회사: 작은 시·도부터) / `… home`(집: 큰 시·도부터, 끝에 서울 2차). 이어 하기 됨. 이미 도는지 python 프로세스를 먼저 보고, 없을 때만 백그라운드로 실행.
- 진행은 `data/old_naver/{시도}.log`. '막힘·실패 — 30분 쉼'은 정상. 단, 같은 '(N곳 했음)'이 3번 넘게 이어지면 정상이 아니니 원인을 본다(2027-01-02 부산: 연령 확인 화면을 차단으로 착각해 28시간 멈춤, 고침). 도는 중에는 `data/`에서 pull·커밋하지 않는다(파일이 잠김).

**지도 성능**
- 무거운 건 계산이 아니라 칠하기(번짐·블러). 지도 위 새 효과는 `body.mapmoving`일 때 꺼지게, 애니메이션은 `body.idle`에서 멈추게.
- 숨겨진 창에서는 requestAnimationFrame이 멈춰 버그처럼 보일 수 있다.

## 디자인 규칙

- **색은 기름 노랑(#ffc83c)·흰·검정·회색만.** 새 색 대신 토큰 사용: `--pin`·`--on-pin`·`--brand`·`--season`·`--me`·`--label`. 등급 배지는 모노톤(S 유광 블랙 → C 테두리, 비추는 회색 ⊘).
- **불투명 차콜(#2c2c2e 등) 금지.** 칸은 `--cell`/`--fill`(반투명) + 빛 테두리.
- iOS 기본 스타일과 스프링 느낌. 지도가 앱의 얼굴이라 줄이지 않는다. 이모지·설명 문구는 아낀다. 레트로·핑크/하늘 네온·카카오 로드뷰·안주 뽑기·게임은 버린 안.
- 네이버로 보내는 링크는 넣지 않는다. 예외: 길찾기(네이버지도·카카오맵 길안내 화면), 저장 안 한 노포의 '네이버에서 상세보기'.
- 가로로 넘기는 줄을 새로 만들면 `HSEL`에 넣는다(PC 휠·끌기).

## 작업 방식

- 한국어로 짧게 답한다. 확인용 링크는 아티팩트가 아니라 localhost 주소로.
- 화면을 바꾸면 아이폰(375×812)과 넓은 화면을 모두 확인하고, 가로 줄은 실제 휠·끌기로 끝까지 넘겨 본다.

## 남은 일

- [ ] **원본 숨기기(인스타 링크 걸기 전)**: `/lock` 을 치면 안 끝난 단계부터 이어서 함(회사·집 둘 다). 순서와 주의할 점은 그 명령어 안에 있음. 저장소를 바꾸기 전에 두 PC의 노포 수집을 꼭 멈출 것
- [ ] 노포 네이버 확인 전국 끝내기 + 서울 2차(못 찾은 1,669곳)
- [ ] 목록 맨 아래 인스타 버튼 — 2027-01-05에 본계 아이디를 `gireumjang`으로 바꾼 뒤(설계: `docs/superpowers/specs/2026-12-22-public-launch-design.md`)
- [ ] '인스타에 올렸어요' 버튼 실제 로그인으로 저장 확인(`insta.sql`은 12-23 실행함)
- [ ] 내 폰·친구 카톡 계정으로 '카톡 캘린더에 추가' 확인

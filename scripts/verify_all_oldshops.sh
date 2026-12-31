#!/bin/sh
# 노포 네이버 확인을 시·도 차례로 (2026-12-18): 확인 → app/old/{시도}.json 반영 → 그 파일만 커밋·push (자동 배포)
# 2026-12-22: GitHub 서버는 네이버가 2분 만에 막아서 접고 다시 PC에서 전부. 작은 시·도부터(먼저 열리게).
# 서울은 12-22에 예전 검색어로 끝나 반영됨 → 맨 끝에 못 찾은 곳만 새 검색어로 다시(반영 전 전체 목록을 잠깐 되살려서).
# 실행: sh scripts/verify_all_oldshops.sh   (끊겨도 다시 실행하면 이어서. 진행은 data/old_naver/{시도}.log)
cd "$(dirname "$0")/.." || exit 1
if [ -f "/c/Users/박성민/AppData/Local/Programs/Python/Python312/python.exe" ]; then PY="/c/Users/박성민/AppData/Local/Programs/Python/Python312/python.exe"; else PY="python"; fi
# 집·회사 두 PC가 반대쪽 끝부터 (12-22, 주소가 달라 네이버가 따로 셈 → 약 2배): 회사(기본) = 작은 시·도부터, 집(home) = 큰 시·도부터 + 끝에 서울.
# 시·도마다 시작 전에 pull → 다른 PC가 이미 반영한 시·도는 --left 0 이라 건너뜀. 시·도가 끝나면 결과 jsonl 을 hanjeom-data(data/)에 push.
if [ "$1" = home ]; then ORDER="gyeonggi gyeongnam gyeongbuk busan gangwon chungnam jeonnam chungbuk jeonbuk daegu incheon daejeon ulsan jeju gwangju sejong seoul"
else ORDER="sejong gwangju jeju ulsan daejeon incheon daegu jeonbuk chungbuk jeonnam chungnam gangwon busan gyeongbuk gyeongnam gyeonggi"; fi
# 시·도 이름을 넘기면 회사 순서에서 그곳부터 (예: sh scripts/verify_all_oldshops.sh daejeon). 끝난 곳은 건너뛰므로 두 번 들어가도 됨
case " $ORDER " in *" $1 "*) ORDER="$1 $ORDER";; esac
# 올리기. 두 PC가 각자 시·도를 끝내면 index.json 만 충돌함(12-30 경기) → 받은 것을 바탕으로 다시 만들어 이어 감. 다른 파일이 충돌하면 되돌리고 멈춤
put_up() {
  git push -q origin main && return 0
  if ! git pull -q --rebase --autostash origin main; then
    if [ "$(git diff --name-only --diff-filter=U)" = app/old/index.json ] && git checkout --ours -- app/old/index.json \
      && "$PY" -I -X utf8 scripts/verify_oldshops.py "$1" --apply && git add app/old/index.json "app/old/$1.json" \
      && GIT_EDITOR=true git rebase --continue; then :; else git rebase --abort; return 1; fi
  fi
  git push -q origin main
}
for s in $ORDER; do
  git pull -q --rebase --autostash origin main; (cd data && git pull -q --rebase --autostash) 2>/dev/null
  if [ "$s" = seoul ] && [ ! -e data/old_naver/seoul.retried ]; then
    git show 23fd964:app/old/seoul.json > app/old/seoul.json || exit 1   # 확인 전 전체 5,740곳
  elif [ "$("$PY" -I -X utf8 scripts/verify_oldshops.py "$s" --left)" = "0" ]; then
    continue   # 이미 끝나 반영된 시·도
  fi
  "$PY" -I -X utf8 scripts/verify_oldshops.py "$s" >> "data/old_naver/$s.log" 2>&1 || { echo "$s 실패"; exit 1; }
  "$PY" -I -X utf8 scripts/verify_oldshops.py "$s" --apply || { echo "$s 반영 실패"; exit 1; }
  [ "$s" = seoul ] && touch data/old_naver/seoul.retried
  (cd data && git add "old_naver/$s.jsonl" && git commit -q -m "노포 확인 결과: $s" && { git push -q || { git pull -q --rebase --autostash && git push -q; }; }) 2>/dev/null
  git commit -q -m "노포 네이버 확인 반영: $s (상호 바뀐 곳·네이버에 없는 곳 빼고 가게 번호)" -m "Co-Authored-By: Claude Opus 5.6 <noreply@anthropic.com>" -- "app/old/$s.json" app/old/index.json
  # 그사이 폰 동기화가 올린 커밋이 있으면 그 위에 얹음
  put_up "$s" || { echo "$s push 실패"; exit 1; }
done
touch data/old_naver/ALLDONE; echo "전국 끝"

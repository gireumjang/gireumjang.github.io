#!/bin/sh
# 노포 네이버 확인을 시·도 차례로 (2026-12-18): 확인 → app/old/{시도}.json 반영 → 그 파일만 커밋·push (자동 배포)
# 2026-12-22: GitHub 서버는 네이버가 2분 만에 막아서 접고 다시 PC에서 전부. 작은 시·도부터(먼저 열리게).
# 서울은 12-22에 예전 검색어로 끝나 반영됨 → 맨 끝에 못 찾은 곳만 새 검색어로 다시(반영 전 전체 목록을 잠깐 되살려서).
# 실행: sh scripts/verify_all_oldshops.sh   (끊겨도 다시 실행하면 이어서. 진행은 data/old_naver/{시도}.log)
cd "$(dirname "$0")/.." || exit 1
for s in sejong gwangju jeju ulsan daejeon incheon daegu jeonbuk chungbuk jeonnam chungnam gangwon busan gyeongbuk gyeongnam gyeonggi seoul; do
  if [ "$s" = seoul ] && [ ! -e data/old_naver/seoul.retried ]; then
    git show 23fd964:app/old/seoul.json > app/old/seoul.json || exit 1   # 확인 전 전체 5,740곳
  elif [ "$(python -I -X utf8 scripts/verify_oldshops.py "$s" --left)" = "0" ]; then
    continue   # 이미 끝나 반영된 시·도
  fi
  python -I -X utf8 scripts/verify_oldshops.py "$s" >> "data/old_naver/$s.log" 2>&1 || { echo "$s 실패"; exit 1; }
  python -I -X utf8 scripts/verify_oldshops.py "$s" --apply || { echo "$s 반영 실패"; exit 1; }
  [ "$s" = seoul ] && touch data/old_naver/seoul.retried
  git commit -q -m "노포 네이버 확인 반영: $s (상호 바뀐 곳·네이버에 없는 곳 빼고 가게 번호)" -m "Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>" -- "app/old/$s.json" app/old/index.json
  # 그사이 폰 동기화가 올린 커밋이 있으면 그 위에 얹음
  git push -q origin main || { git pull -q --rebase --autostash && git push -q origin main; } || { echo "$s push 실패"; exit 1; }
done
echo "전국 끝"

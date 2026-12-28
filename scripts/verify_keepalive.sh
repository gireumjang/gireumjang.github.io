#!/bin/sh
# 노포 확인 실행기 지킴이 (2026-12-22): 작업 스케줄러가 30분마다 부름 → 실행기가 없을 때만 띄움.
# Claude 대화를 닫거나 재부팅해도 PC만 켜져 있으면 이어 함. 다 끝나면(data/old_naver/ALLDONE) 아무것도 안 함.
cd "$(dirname "$0")/.." || exit 1
[ -e data/old_naver/ALLDONE ] && exit 0
n=$(powershell -NoProfile -Command "@(Get-CimInstance Win32_Process | ? { \$_.CommandLine -match 'verify_all_oldshops|verify_oldshops\.py' -and \$_.CommandLine -notmatch 'CimInstance' }).Count" | tr -d '\r')
[ "${n:-0}" -gt 0 ] && exit 0
echo "$(date '+%m-%d %H:%M') 실행기 다시 띄움" >> data/old_naver/keepalive.log
exec sh scripts/verify_all_oldshops.sh home >> data/old_naver/keepalive.log 2>&1

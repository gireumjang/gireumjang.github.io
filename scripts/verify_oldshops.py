"""노포(인허가 2000년 전) 네이버 확인 (2026-12-18).

app/old/{시도}.json 의 가게마다 네이버 통합검색 '이름 동' 1번(못 찾으면 '이름 시 구' 한 번 더, wide_q) → 결과 속 가게(이름·도로명·번호)를 모아
  data/old_naver/{시도}.jsonl 에 한 줄씩 (이어 하기 됨, 저장소에 안 올림).
판정 (build_oldshops.py 가 씀)
  ok      도로명(길+건물번호)이 같은 네이버 가게가 있고 이름도 같음(띄어쓰기·'본점'·지점 꼬리 무시, 한쪽이 다른 쪽을 품으면 같음)
          → 네이버 가게 번호를 저장 → 앱에서 그 가게를 바로 엶
  renamed 같은 자리인데 이름이 다름 (개업 상호에서 바뀜 → 넘겨받았을 수 있어서 뺌, 사용자 결정 2026-12-18)
  none    같은 자리 가게를 못 찾음 (폐업·검색 안 됨 → 확실하지 않아서 뺌)

요청 간격 4~7초. 2.5~4초로 하니 약 400번째부터 '조용한 차단'(제목 ' :: 네이버 검색', 24KB, 가게 자료 없음)이 와서
'못 찾음'이 잘못 쌓였음 → 막힘을 알아채면 30분 쉬고 같은 가게부터 다시. 지도 API(allSearch)·플레이스 목록은 자동 요청에 보안문자를 걸어서 안 씀.

실행: python3 scripts/verify_oldshops.py seoul [--limit 20]   (확인만)
      python3 scripts/verify_oldshops.py seoul --apply          (app/old/seoul.json 에 반영 — build_oldshops.py 도 끝에 같이 함)
GitHub 서버용 (2026-12-22, .github/workflows/oldverify.yml — 시·도마다 동시에, 막히면 끝내고 한 시간 뒤 새 서버로):
      OLD_NAVER_DIR=폴더   결과 jsonl 을 그 폴더에 (기본 data/old_naver)
      --exit-on-block      막히면 30분 쉬지 않고 바로 끝냄 (종료 코드 3)
      --max-min N          N분 지나면 끝냄 (Actions 한 번 실행 시간을 짧게)
      --left               남은 곳 수만 출력
이 PC: data/old_naver/CLOUD 파일이 있으면 서울 밖 시·도는 GitHub 서버가 맡으므로 여기선 안 함(종료 코드 1 → verify_all_oldshops.sh 가 멈춤).
반영: 확인한 가게 중 ok 만 남기고 줄 끝에 네이버 가게 번호(nid)를 붙임. 아직 확인 안 한 가게는 그대로(nid 빈칸).
"""
import hashlib
import os
import json
import pathlib
import random
import re
import subprocess
import sys
import time
import urllib.parse

ROOT = pathlib.Path(__file__).resolve().parent.parent
OLD = ROOT / "app" / "old"
OUT = pathlib.Path(os.environ["OLD_NAVER_DIR"]) if os.environ.get("OLD_NAVER_DIR") else ROOT / "data" / "old_naver"
UA = ("Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 "
      "(KHTML, like Gecko) Version/17.0 Mobile/15E148 Safari/604.1")
MARK = "__APOLLO_STATE__ = "
ADULT = "청소년에게 노출하기 부적합한 검색결과"   # 부산 '길촌식당'에서 하루 넘게 멈춰 있었음 (2027-01-02)


def fetch(q):
    url = "https://m.search.naver.com/search.naver?" + urllib.parse.urlencode({"query": q})
    r = subprocess.run(["curl", "-s", "-L", "--compressed", "--max-time", "25", "-A", UA, "-H", "Accept-Language: ko-KR,ko;q=0.9", url],
                       capture_output=True, stdin=subprocess.DEVNULL)
    return r.stdout.decode("utf-8", "replace") if r.returncode == 0 else None


def blocked(html):
    """조용한 차단·보안문자 페이지: 제목이 ' :: 네이버 검색'이거나, 가게 자료 없이 작은 페이지
    (정상 페이지에도 'captcha' 글자는 설정값으로 들어 있어서 그걸로는 못 가림. 정상 결과 없음 페이지는 약 500KB)"""
    if ADULT in html:
        return False   # 연령 확인 화면: 차단이 아니라 그 검색어만 가려진 것 → 가게 자료 없음(none)으로 넘어감
    return " :: 네이버 검색" in html[:20000] or (MARK not in html and len(html) < 100_000)


def only_this():
    """막힌 것처럼 보일 때: 평범한 검색은 되는지 한 번 확인. 되면 차단이 아니라 그 가게 검색만 이상한 것"""
    time.sleep(random.uniform(4, 7))
    h = fetch("자양동 맛집")
    return h is not None and not blocked(h) and MARK in h


def places(html):
    """검색 결과 속 가게들: [{id, name, road, addr, cat}]"""
    i = html.find(MARK)
    if i < 0:
        return []
    try:
        st, _ = json.JSONDecoder().raw_decode(html, i + len(MARK))
    except ValueError:
        return []
    out, seen = [], set()
    for k, v in st.items():
        if not isinstance(v, dict) or not v.get("roadAddress") or not v.get("name"):
            continue
        pid = str(v.get("id") or k.split(":")[-1])
        if not pid.isdigit() or pid in seen:
            continue
        seen.add(pid)
        out.append({"id": pid, "name": re.sub(r"</?mark>", "", v["name"]), "road": v.get("roadAddress") or "", "addr": v.get("address") or "",
                    "cat": v.get("category") or ""})
    return out


def roadkey(a):
    """'강서구 강서로5나길 16, 1층' → '강서로5나길16' (길 이름 + 건물번호)"""
    m = re.search(r"([가-힣\d]+(?:로|길))\s*(\d+(?:-\d+)?)", a or "")
    return (m.group(1) + m.group(2)) if m else ""


def norm(n):
    n = re.sub(r"\(.*?\)|\s|[·.,'&-]", "", n or "")
    return re.sub(r"(본점|본관|직영점|[가-힣\d]{1,8}점)$", "", n) or n


def bigrams(n):
    return {n[i:i + 2] for i in range(len(n) - 1)} or {n}


def same_name(a, b):
    """한쪽이 다른 쪽을 품거나('굽자' ⊂ '화덕생선구이굽자'), 글자가 거의 같으면 같은 이름
    (낱말 순서만 바뀜 '감자탕 순대국'↔'순대국 감자탕', 오타 '숫불'↔'숯불')"""
    a, b = norm(a), norm(b)
    if not (a and b):
        return False
    if a in b or b in a:
        return True
    A, B = bigrams(a), bigrams(b)
    sa, sb = set(a), set(b)
    return 2 * len(A & B) / (len(A) + len(B)) >= 0.6 or len(sa & sb) / min(len(sa), len(sb)) >= 0.85 and min(len(a), len(b)) >= 3


def judge(row, found):
    rk = roadkey(row["addr"])
    here = [p for p in found if rk and roadkey(p["road"]) == rk]
    hit = next((p for p in here if same_name(row["name"], p["name"])), None)
    if hit:
        return "ok", hit
    if here:
        return "renamed", here[0]
    near = next((p for p in found if same_name(row["name"], p["name"]) and row["gu"] in p["road"]), None)
    return ("near", near) if near else ("none", None)   # near: 이름은 같은데 도로명이 다름 (이전·주소 표기 차이) → 판정은 build 에서


METRO = {"seoul": "서울", "busan": "부산", "daegu": "대구", "incheon": "인천", "gwangju": "광주",
         "daejeon": "대전", "ulsan": "울산", "sejong": "세종"}


def wide_q(sido, row):
    """두 번째 검색어 '이름 시 구' (2026-12-22): '이름 동'으로는 네이버가 가게를 못 잇는 일이 많았음
    (대전·경북 시험 none 10곳 중 6곳이 '대전 대덕구'·'경산'으로 찾아짐). 처음부터 동이 없었으면 None"""
    if not row["dong"]:
        return None
    area = f"{METRO[sido]} {row['gu']}".strip() if sido in METRO else row["gu"]
    return f"{row['name']} {area}"


def verdicts(sido):
    f = OUT / f"{sido}.jsonl"
    out = {}
    if f.exists():
        for line in f.read_text(encoding="utf-8").splitlines():
            o = json.loads(line); out[o["key"]] = o
    return out


def apply(sido, rows):
    """rows = [name, year, kind, gu, dong, lat, lng, tel, addr(, nid)] → 확인해서 ok 가 아닌 곳은 빼고 nid 붙임"""
    vd, out, drop = verdicts(sido), [], {}
    for r in rows:
        r = list(r[:9])
        o = vd.get(f"{r[0]}|{r[8]}")
        if o and o["v"] != "ok":
            drop[o["v"]] = drop.get(o["v"], 0) + 1; continue
        out.append(r + [o["p"]["id"] if o else ""])
    return out, drop


def stamp():
    """old/index.json 에 시·도 파일마다 내용 버전(v)과 가게 수를 적음 → 앱이 ?v= 로 써서, 바뀐 시·도만 새로 받음 (sw.js 는 ?v= 가 같으면 옛 파일을 계속 씀)"""
    f = OLD / "index.json"; o = json.loads(f.read_text(encoding="utf-8"))
    for name, e in o["files"].items():
        raw = (OLD / f"{name}.json").read_bytes().replace(b"\r\n", b"\n")
        rows = json.loads(raw)["rows"]
        e["v"] = hashlib.md5(raw).hexdigest()[:8]; e["n"] = len(rows)
        e["checked"] = bool(rows) and all(len(r) > 9 and r[9] for r in rows)   # 네이버 확인이 끝난 시·도만 앱에서 엶 (2026-12-22)
    f.write_text(json.dumps(o, ensure_ascii=False, separators=(",", ":")), encoding="utf-8", newline="\n")


def main():
    if len(sys.argv) < 2:
        sys.exit(__doc__)
    sido = sys.argv[1]
    if sido != "seoul" and not os.environ.get("GITHUB_ACTIONS") and (ROOT / "data" / "old_naver" / "CLOUD").exists():
        print(f"{sido}: GitHub 서버가 맡음 (data/old_naver/CLOUD) — 여기선 안 함"); return 1
    if "--apply" in sys.argv:
        f = OLD / f"{sido}.json"; o = json.loads(f.read_text(encoding="utf-8"))
        o["rows"], drop = apply(sido, o["rows"])
        o["meta"]["cols"] = o["meta"]["cols"][:9] + ["nid"]
        f.write_text(json.dumps(o, ensure_ascii=False, separators=(",", ":")), encoding="utf-8", newline="\n")
        stamp()
        return print(f"{sido}: {len(o['rows']):,}곳 남김 (네이버 확인 {sum(1 for r in o['rows'] if r[9]):,}) · 뺀 것 {drop}")
    limit = int(sys.argv[sys.argv.index("--limit") + 1]) if "--limit" in sys.argv else 0
    max_min = float(sys.argv[sys.argv.index("--max-min") + 1]) if "--max-min" in sys.argv else 0
    quit_on_block, t_start = "--exit-on-block" in sys.argv, time.time()
    o = json.loads((OLD / f"{sido}.json").read_text(encoding="utf-8"))
    rows = [dict(zip(o["meta"]["cols"], r)) for r in o["rows"]]
    OUT.mkdir(parents=True, exist_ok=True)
    f = OUT / f"{sido}.jsonl"
    done = set()
    if f.exists():
        for line in f.read_text(encoding="utf-8").splitlines():
            o2 = json.loads(line)
            # none·near 인데 두 번째 검색어(wide_q)를 안 써 본 줄은 다시 함 (2026-12-22 이전 결과)
            if o2["v"] in ("ok", "renamed") or o2.get("q") == 2:
                done.add(o2["key"])
            else:
                done.discard(o2["key"])
    todo = [r for r in rows if f"{r['name']}|{r['addr']}" not in done]
    if "--left" in sys.argv:   # 남은 곳 수만 (GitHub 서버가 '다 했나' 볼 때)
        return print(len(todo))
    if limit:
        random.seed(7)
        todo = random.sample(todo, min(limit, len(todo)))
    print(f"{sido}: {len(rows):,}곳 중 남은 {len(todo):,}곳", flush=True)
    stat = {}
    with f.open("a", encoding="utf-8", newline="\n") as w:
        for n, r in enumerate(todo, 1):
            tries = 0
            while True:
                html = fetch(f"{r['name']} {r['dong'] or r['gu']}")
                if html is not None and not blocked(html):
                    break
                tries += 1
                if tries >= 2 and html is not None and only_this():   # 쉬고 와도 같은 가게만 안 되면 못 찾음으로 두고 다음으로
                    print(f"  {time.strftime('%H:%M')} 이 가게만 안 됨 — 넘어감: {r['name']} ({r['addr']})", flush=True)
                    html = ""; break
                if quit_on_block:
                    print(f"  {time.strftime('%H:%M')} 막힘 — 끝냄 ({n - 1}곳 했음) {stat}", flush=True); return 3
                print(f"  {time.strftime('%H:%M')} 막힘·실패 — 30분 쉼 ({n - 1}곳 했음)", flush=True)
                time.sleep(1800)
            found = places(html)
            v, p = judge(r, found)
            q2 = wide_q(sido, r) if v in ("none", "near") else None
            if q2:
                time.sleep(random.uniform(4, 7))
                h2 = fetch(q2)
                if h2 is None or blocked(h2):
                    if quit_on_block:
                        print(f"  {time.strftime('%H:%M')} 막힘 — 끝냄 ({n - 1}곳 했음) {stat}", flush=True); return 3
                else:
                    f2 = places(h2)
                    v2, p2 = judge(r, f2)
                    if v2 in ("ok", "renamed") or (v2 == "near" and v == "none"):
                        v, p, found = v2, p2, f2
            stat[v] = stat.get(v, 0) + 1
            rec = {"key": f"{r['name']}|{r['addr']}", "v": v, "p": p, "n": len(found)}
            if v in ("none", "near"):
                rec["q"] = 2   # 두 번째 검색어까지 써 봄 (또는 쓸 게 없음)
            w.write(json.dumps(rec, ensure_ascii=False) + "\n"); w.flush()
            if limit or n % 50 == 0:
                print(f"  {n} {r['name']} ({r['dong']}, {r['year']}) → {v} {p and p['name'] or ''} {stat if n % 50 == 0 else ''}", flush=True)
            if max_min and time.time() - t_start > max_min * 60:
                print(f"  시간 다 됨 — 끝냄 ({n}곳 했음) {stat}", flush=True); return 0
            time.sleep(random.uniform(4, 7))
    print(stat)


if __name__ == "__main__":
    sys.exit(main())

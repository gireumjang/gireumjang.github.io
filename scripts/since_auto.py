"""새로 저장한 가게에 개업 연도(since) 자동으로 붙이기 — sync.py 가 build_data.py 다음에 부름.

손으로 관리하는 app/since.js 에 없는 가게(체인 제외)만, 가게마다 한 번:
  1) 네이버 블로그 검색 1번: 가게 이름 근처의 '19xx년 개업·창업·문을 열…'을 글마다 1표
     → 3표 이상이거나, 2표인데 다른 연도가 없으면 그 연도 (blog)
  2) 아니면 행정안전부 일반음식점 인허가 자료(file.localdata.go.kr, 로그인 없음)의 그 시·도 파일에서
     도로명(길+번호)·시군구가 같고 상호가 맞거나, 전화번호가 같고 상호가 비슷한 '영업' 행의 인허가일자 (note '인허가 기준')
결과는 data/since_auto.json(시도 기록 포함) → app/since_auto.js. since.js 값이 항상 우선(since_auto.js 가 덮지 않음).
못 찾은 곳은 30일 뒤 다시, 3번까지.

  python3 scripts/since_auto.py            # 동기화 때
  python3 scripts/since_auto.py --only 123,456   # 시험: 이 가게만, 파일은 안 씀
"""
import csv, difflib, html, json, os, random, re, subprocess, sys, tempfile, time, urllib.parse
from datetime import date, timedelta
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
STATE = ROOT / "data" / "since_auto.json"
OUT = ROOT / "app" / "since_auto.js"
UA = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36"
LD = "https://file.localdata.go.kr/file/general_restaurants/info"
ORG = {"서울": "6110000", "부산": "6260000", "대구": "6270000", "인천": "6280000", "광주": "6130000", "전남": "6130000",
       "대전": "6300000", "울산": "6310000", "세종": "5690000", "경기": "6410000", "강원": "6530000", "충북": "6430000",
       "충남": "6440000", "전북": "6540000", "경북": "6470000", "경남": "6480000", "제주": "6500000"}
RETRY_DAYS, MAX_TRIES = 30, 3


def load_js(path):
    if not path.exists(): return {}
    t = path.read_text(encoding="utf-8")
    i = t.find("{", t.find("= "))
    return json.loads(t[i: t.rindex("}") + 1]) if i >= 0 else {}


def core(name):
    n = re.sub(r"\s+(본점|본관|별관|직영점|[^\s]+점)$", "", name.strip())
    return re.sub(r"\s+", "", n)


def norm(n):
    n = re.sub(r"\(.*?\)|주식회사|\(주\)|㈜|^주\)", "", n or "")
    n = re.sub(r"\s+\S+점$|(본점|본관|별관|직영점)$", "", n.strip())
    return re.sub(r"[\s\W_]+", "", n)


# ---------- 1) 블로그 ----------
KW = r"(개업|창업|문을열|오픈|영업을시작|장사를시작|시작해|시작한|시작된|시작하여|처음문|부터운영|부터영업|문열)"
PAT = re.compile(r"((?:19[2-9]\d|20[0-2]\d))년(?:도)?(?:에|부터|경|쯤|도)?.{0,14}?" + KW)
PAT2 = re.compile(r"(?:since|SINCE|Since|창업|개업)[^\d]{0,4}((?:19[2-9]\d|20[0-2]\d))")


def blog_year(p):
    q = f'{core(p["name"])} {p.get("area") or ""} 개업'
    url = "https://search.naver.com/search.naver?ssc=tab.blog.all&query=" + urllib.parse.quote(q)
    r = subprocess.run(["curl", "-s", "-m", "20", "-A", UA, url], capture_output=True)
    page = r.stdout.decode("utf-8", "replace")
    if len(page) < 20000: return None, False          # 막혔거나 실패 → 다음에 다시
    page = re.sub(r"<script.*?</script>|<style.*?</style>", "", page, flags=re.S)
    posts = {}
    for part in re.split(r'(?=<a[^>]+href="https://(?:m\.)?blog\.naver\.com/[\w-]+/\d+")', page):
        m = re.match(r'<a[^>]+href="(https://(?:m\.)?blog\.naver\.com/[\w-]+/\d+)"', part)
        if m: posts[m.group(1)] = posts.get(m.group(1), "") + re.sub(r"\s+", "", html.unescape(re.sub(r"<[^>]+>", " ", part)))
    c = core(p["name"]); keys = {c} | ({c[:4]} if len(c) > 4 else set()); votes = {}
    for u, t in posts.items():
        for k in keys:
            for m in re.finditer(re.escape(k), t):
                w = t[max(0, m.start() - 45): m.end() + 70]
                for pm in list(PAT.finditer(w)) + list(PAT2.finditer(w)):
                    votes.setdefault(pm.group(1), set()).add(u)
    top = sorted(((len(u), y, sorted(u)) for y, u in votes.items()), reverse=True)
    if top and (top[0][0] >= 3 or (top[0][0] == 2 and len(top) == 1)):
        return {"y": top[0][1], "src": top[0][2][0], "blog": top[0][0]}, True
    return None, True


# ---------- 2) 인허가 ----------
ROAD = re.compile(r"(\S+(?:로|길|대로)(?:\s?\d+(?:번)?(?:길|가))?)\s+(\d+)(?:-(\d+))?")


def roadkey(addr):
    m = ROAD.search(addr or "")
    return f"{re.sub(chr(32), '', m.group(1))} {m.group(2)}" + (f"-{m.group(3)}" if m.group(3) else "") if m else None


def area(addr):
    last = None
    for w in (addr or "").split()[1:4]:
        if re.search(r"(시|군|구)$", w) and not re.search(r"(특별시|광역시|자치시)$", w): last = w
    return last


def lic_years(targets):
    """targets: 가게 목록 → {id: {...}} (그 시·도 파일만 받음)"""
    by_org = {}
    for p in targets:
        if p.get("region") in ORG: by_org.setdefault(ORG[p["region"]], []).append(p)
    found = {}
    jar = Path(tempfile.gettempdir()) / "hanjeom_ld_cookie"
    subprocess.run(["curl", "-s", "-m", "60", "-c", str(jar), "-b", str(jar), "-A", UA, LD, "-o", os.devnull])
    for org, ps in by_org.items():
        tmp = Path(tempfile.gettempdir()) / f"hanjeom_ld_{org}.csv"
        r = subprocess.run(["curl", "-s", "-m", "600", "-c", str(jar), "-b", str(jar), "-A", UA, "-H", f"Referer: {LD}",
                            "-o", str(tmp), "-w", "%{http_code}", f"https://file.localdata.go.kr/file/download/general_restaurants/info?orgCode={org}_ALL"],
                           capture_output=True, text=True)
        if r.stdout.strip() != "200" or not tmp.exists() or tmp.stat().st_size < 100000:
            print(f"  인허가 {org} 받기 실패 ({r.stdout.strip()})", flush=True); tmp.unlink(missing_ok=True); continue
        idx, tel = {}, {}
        for p in ps:
            k = roadkey(p["addr"])
            if k: idx.setdefault(k, []).append(p)
            t = re.sub(r"\D", "", p.get("phone") or "")
            if len(t) >= 9 and not t.startswith("050"): tel[t] = p
        cand = {}
        with open(tmp, encoding="cp949", errors="replace", newline="") as f:
            rd = csv.reader(f); H = {k: i for i, k in enumerate(next(rd))}
            for row in rd:
                if not row[H["영업상태명"]].startswith("영업"): continue
                nm, d, ad = row[H["사업장명"]], row[H["인허가일자"]], row[H["도로명주소"]]
                for p in idx.get(roadkey(ad), []):
                    a1, a2 = area(p["addr"]), area(ad)
                    pn, xn = norm(p["name"]), norm(nm)
                    if (not a1 or not a2 or a1 == a2) and pn and xn and (pn in xn or xn in pn):
                        cand.setdefault(p["id"], []).append(d)
                p = tel.get(re.sub(r"\D", "", row[H["전화번호"]]))
                if p and difflib.SequenceMatcher(None, norm(p["name"]), norm(nm)).ratio() >= 0.67:
                    cand.setdefault(p["id"], []).append(d)
        tmp.unlink(missing_ok=True)
        for pid, ds in cand.items():
            d = min(x.split()[0] for x in ds if x)
            found[pid] = {"y": d[:4], "note": "인허가 기준", "lic": d}
        print(f"  인허가 {org}: {len(ps)}곳 중 {sum(1 for p in ps if p['id'] in found)}곳", flush=True)
    return found


def main():
    only = None
    if "--only" in sys.argv: only = set(sys.argv[sys.argv.index("--only") + 1].split(","))
    t = (ROOT / "app" / "places.js").read_text(encoding="utf-8")
    places = json.loads(t[t.index("["): t.rindex("]") + 1])
    manual = load_js(ROOT / "app" / "since.js")
    state = json.loads(STATE.read_text(encoding="utf-8")) if STATE.exists() else {}
    today = date.today().isoformat()
    soon = (date.today() - timedelta(days=RETRY_DAYS)).isoformat()

    def due(p):
        if only is not None: return p["id"] in only
        if p["chain"] or p["id"] in manual: return False
        s = state.get(p["id"])
        if not s: return True
        if s.get("y"): return False
        return s.get("tries", 0) < MAX_TRIES and s.get("tried", "") <= soon

    targets = [p for p in places if due(p)]
    print(f"since 자동: {len(targets)}곳 찾기", flush=True)
    res = {}
    if targets:
        lic = lic_years(targets)
        for i, p in enumerate(targets):
            got, ok = blog_year(p)
            if i < len(targets) - 1: time.sleep(random.uniform(3.0, 4.2))
            if not ok and p["id"] not in lic: continue            # 블로그가 막혔으면 다음 동기화 때 다시
            res[p["id"]] = got or lic.get(p["id"])
            print(f"  {p['name']}: {res[p['id']] or '못 찾음'}", flush=True)
    if only is not None: return
    for pid, v in res.items():
        state[pid] = v if v else {"tried": today, "tries": state.get(pid, {}).get("tries", 0) + 1}
    STATE.write_text(json.dumps(state, ensure_ascii=False, indent=0), encoding="utf-8", newline="\n")
    data = {k: v for k, v in state.items() if v.get("y") and k not in manual}
    OUT.write_text("// 자동 (scripts/since_auto.py, 동기화 때) — 직접 고치지 말고 since.js 에 넣으면 그게 우선\n"
                   "window.SINCE = Object.assign(" + json.dumps(data, ensure_ascii=False, indent=0) + ", window.SINCE || {});\n",
                   encoding="utf-8", newline="\n")
    print(f"since 자동: 이번에 {sum(1 for v in res.values() if v)}곳 붙임 · 자동 합계 {len(data)}곳", flush=True)


if __name__ == "__main__":
    main()

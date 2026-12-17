"""아직 안 가 본 노포 (2026-12-17, 서울만 시험)

행정안전부 일반음식점 인허가 자료(file.localdata.go.kr, 로그인 없음)의 서울 파일에서
'영업 중 + 인허가 2000년 전' 식당을 골라 app/old/seoul.json 으로 만든다.
앱에서 '자양동 노포'처럼 검색하면 내 저장 가게 아래에 '인허가 기준 오래된 식당'으로 나온다.

빼는 것: 카페·베이커리·패스트푸드·찻집·출장조리 / 체인 지점('○○점', 여러 곳에 같은 이름) / 내가 이미 저장한 가게
주의: 인허가일은 개업일이 아니다. 가게를 넘겨받으면 옛 날짜가 남아서 주인·업종이 바뀐 곳이 섞인다 (앱에 '인허가 기준'으로 표시).

python3 scripts/build_oldshops.py            # 파일이 30일보다 오래됐으면 다시 받음
python3 scripts/build_oldshops.py --csv 경로  # 받아 둔 파일로
"""
import csv, json, math, os, re, subprocess, sys, tempfile, time
from collections import Counter
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
OUT = ROOT / "app" / "old" / "seoul.json"
UA = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36"
LD = "https://file.localdata.go.kr/file/general_restaurants/info"
ORG = "6110000"   # 서울
BEFORE = 2000

DROP_KIND = {"까페", "패스트푸드", "전통찻집", "라이브카페", "출장조리", "이동조리", "키즈카페", "감성주점", "뷔페식"}
DROP_NAME = re.compile(r"카페|커피|cafe|coffee|베이커리|제과|빵|브레드|bread|bakery|도넛|도너츠|디저트|와플|케이크|케익|빙수|"
                       r"아이스크림|젤라또|티하우스|찻집|다방|버거|피자|pizza|편의점|마트|뷔페", re.I)
# 2000년 전엔 없던 메뉴·이름(영문 상호, 마라탕, 치킨 브랜드 등) = 옛 허가를 넘겨받은 가게일 가능성이 커서 뺌 (확실한 곳만 남김)
UNSURE_NAME = re.compile(r"[A-Za-z]|마라|훠궈|탕후루|포케|이자카야|라멘|쌀국수|타코|부리또|케밥|샐러드|브런치|파스타|스테이크|와인|"
                         r"비스트로|다이닝|키친|펍|오마카세|텐동|규동|돈부리|사케|하이볼|양꼬치|딤섬|마카롱|요거|스무디|밀크티|버블|"
                         r"수제|곱도리|샤브|치킨|닭강정|후라이드|포차|비어|bbq|바베큐|이탈리|멕시|인도|태국|베트남|타이|"
                         r"하우스|야키|요코초|우육면|도삭면|꼬치|7080|구내식당|호텔|테이블|달인|니즘|플레이버|스넥|클럽|빽|\D\s?\d{1,2}$")
UNSURE_KIND = {"외국음식전문점(인도,태국등)"}
NOT_BRANCH = ("주점", "반점", "분식점", "정육점", "상점", "매점", "음식점")
ROAD = re.compile(r"(\S+(?:로|길|대로)(?:\s?\d+(?:번)?(?:길|가))?)\s+(\d+)(?:-(\d+))?")


def roadkey(addr):
    m = ROAD.search(addr or "")
    return f"{m.group(1).replace(' ', '')} {m.group(2)}" + (f"-{m.group(3)}" if m.group(3) else "") if m else None


def norm(n):
    n = re.sub(r"\(.*?\)|주식회사|\(주\)|㈜", "", n or "")
    n = re.sub(r"\s+\S+점$|(본점|본관|별관|직영점)$", "", n.strip())
    return re.sub(r"[\s\W_]+", "", n).lower()


def is_branch(name):
    n = name.strip()
    last = n.split()[-1] if n.split() else n
    if " " in n and last.endswith("점") and not last.endswith(NOT_BRANCH): return True       # '메가커피 건대입구역점'
    return bool(re.search(r"(본점|직영점|역점|\d+호점|[가-힣]{2,}점)$", n)) and not n.endswith(NOT_BRANCH) and len(n) > 6 and not re.search(r"(식당|집)[가-힣]{0,3}점$", n)


# ---------- 좌표: 중부원점 TM(Bessel, EPSG:5174) → WGS84 ----------
A_B, F_B = 6377397.155, 1 / 299.1528128
A_W, F_W = 6378137.0, 1 / 298.257223563
LAT0, LON0, K0, FE, FN = math.radians(38), math.radians(127.0028902777778), 1.0, 200000.0, 500000.0
TOWGS = (-115.80, 474.99, 674.11, 1.16, -2.31, -1.63, 6.43)


def tm_inverse(x, y):
    a, f = A_B, F_B
    e2 = f * (2 - f); ep2 = e2 / (1 - e2)
    def M(p): return a * ((1 - e2 / 4 - 3 * e2**2 / 64 - 5 * e2**3 / 256) * p - (3 * e2 / 8 + 3 * e2**2 / 32 + 45 * e2**3 / 1024) * math.sin(2 * p)
                         + (15 * e2**2 / 256 + 45 * e2**3 / 1024) * math.sin(4 * p) - (35 * e2**3 / 3072) * math.sin(6 * p))
    m = M(LAT0) + (y - FN) / K0
    mu = m / (a * (1 - e2 / 4 - 3 * e2**2 / 64 - 5 * e2**3 / 256))
    e1 = (1 - math.sqrt(1 - e2)) / (1 + math.sqrt(1 - e2))
    p1 = mu + (3 * e1 / 2 - 27 * e1**3 / 32) * math.sin(2 * mu) + (21 * e1**2 / 16 - 55 * e1**4 / 32) * math.sin(4 * mu) \
        + (151 * e1**3 / 96) * math.sin(6 * mu) + (1097 * e1**4 / 512) * math.sin(8 * mu)
    c1 = ep2 * math.cos(p1)**2; t1 = math.tan(p1)**2
    n1 = a / math.sqrt(1 - e2 * math.sin(p1)**2); r1 = a * (1 - e2) / (1 - e2 * math.sin(p1)**2) ** 1.5
    d = (x - FE) / (n1 * K0)
    lat = p1 - (n1 * math.tan(p1) / r1) * (d**2 / 2 - (5 + 3 * t1 + 10 * c1 - 4 * c1**2 - 9 * ep2) * d**4 / 24
                                          + (61 + 90 * t1 + 298 * c1 + 45 * t1**2 - 252 * ep2 - 3 * c1**2) * d**6 / 720)
    lon = LON0 + (d - (1 + 2 * t1 + c1) * d**3 / 6 + (5 - 2 * c1 + 28 * t1 - 3 * c1**2 + 8 * ep2 + 24 * t1**2) * d**5 / 120) / math.cos(p1)
    return lat, lon


def bessel_to_wgs(lat, lon):
    def to_xyz(lat, lon, a, f):
        e2 = f * (2 - f); n = a / math.sqrt(1 - e2 * math.sin(lat)**2)
        return n * math.cos(lat) * math.cos(lon), n * math.cos(lat) * math.sin(lon), n * (1 - e2) * math.sin(lat)
    X, Y, Z = to_xyz(lat, lon, A_B, F_B)
    dx, dy, dz, rx, ry, rz, s = TOWGS
    rx, ry, rz = (math.radians(v / 3600) for v in (rx, ry, rz)); s = 1 + s * 1e-6
    X2 = dx + s * (X - rz * Y + ry * Z); Y2 = dy + s * (rz * X + Y - rx * Z); Z2 = dz + s * (-ry * X + rx * Y + Z)
    a, f = A_W, F_W; e2 = f * (2 - f); b = a * (1 - f); ep2 = (a * a - b * b) / (b * b)
    p = math.hypot(X2, Y2); th = math.atan2(Z2 * a, p * b)
    la = math.atan2(Z2 + ep2 * b * math.sin(th)**3, p - e2 * a * math.cos(th)**3)
    return math.degrees(la), math.degrees(math.atan2(Y2, X2))


def to_wgs(x, y):
    return bessel_to_wgs(*tm_inverse(x, y))


# ---------- 받기 ----------
def fetch():
    tmp = Path(tempfile.gettempdir()) / f"hanjeom_ld_{ORG}.csv"
    if tmp.exists() and tmp.stat().st_size > 100000 and time.time() - tmp.stat().st_mtime < 30 * 86400: return tmp
    jar = Path(tempfile.gettempdir()) / "hanjeom_ld_cookie"
    subprocess.run(["curl", "-s", "-m", "60", "-c", str(jar), "-b", str(jar), "-A", UA, LD, "-o", os.devnull])
    r = subprocess.run(["curl", "-s", "-m", "900", "-c", str(jar), "-b", str(jar), "-A", UA, "-H", f"Referer: {LD}", "-o", str(tmp),
                        "-w", "%{http_code}", f"https://file.localdata.go.kr/file/download/general_restaurants/info?orgCode={ORG}_ALL"],
                       capture_output=True, text=True)
    if r.stdout.strip() != "200" or tmp.stat().st_size < 100000: raise SystemExit(f"인허가 파일 받기 실패 ({r.stdout.strip()})")
    return tmp


def saved_places():
    t = (ROOT / "app" / "places.js").read_text(encoding="utf-8")
    ps = json.loads(t[t.index("["): t.rindex("]") + 1])
    return [p for p in ps if p.get("region") == "서울"]


def main():
    path = Path(sys.argv[sys.argv.index("--csv") + 1]) if "--csv" in sys.argv else fetch()
    rows = []
    with open(path, encoding="cp949", errors="replace", newline="") as f:
        rd = csv.reader(f); H = {k: i for i, k in enumerate(next(rd))}
        for r in rd:
            if r[H["영업상태명"]].startswith("영업"): rows.append(r)
    # 같은 이름(지점 빼고)이 서울에 8곳 넘게 영업 중이면 체인 (흔한 '전주식당'·'○○집' 같은 이름은 빼고)
    brand = Counter(norm(r[H["사업장명"]]) for r in rows)
    generic = re.compile(r"(식당|집|옥|관|회관|분식|반점|각|루|정|횟집|기사식당)$")

    saved = saved_places()
    s_road = {roadkey(p["addr"]): p for p in saved if roadkey(p["addr"])}
    s_tel = {re.sub(r"\D", "", p.get("phone") or ""): p for p in saved if len(re.sub(r"\D", "", p.get("phone") or "")) >= 9}
    s_name = {norm(p["name"]) for p in saved}

    out, why = [], Counter()
    for r in rows:
        d = r[H["인허가일자"]]
        if not d[:4].isdigit() or int(d[:4]) >= BEFORE: continue
        name, kind = r[H["사업장명"]].strip(), r[H["업태구분명"]].strip()
        if kind in DROP_KIND or DROP_NAME.search(name): why["카페·베이커리 등"] += 1; continue
        if kind in UNSURE_KIND or UNSURE_NAME.search(name): why["요즘 메뉴·영문 이름(넘겨받았을 수 있음)"] += 1; continue
        nn = norm(name)
        if is_branch(name) or (brand[nn] >= 8 and not generic.search(nn)): why["체인 지점"] += 1; continue
        road, jibun = r[H["도로명주소"]], r[H["지번주소"]]
        tel = re.sub(r"\D", "", r[H["전화번호"]])
        if (tel and tel in s_tel) or (roadkey(road) in s_road and (nn in norm(s_road[roadkey(road)]["name"]) or norm(s_road[roadkey(road)]["name"]) in nn)) \
                or (nn in s_name and roadkey(road) in s_road):
            why["이미 저장"] += 1; continue
        try: x, y = float(r[H["좌표정보(X)"]]), float(r[H["좌표정보(Y)"]])
        except ValueError: why["좌표 없음"] += 1; continue
        lat, lng = to_wgs(x, y)
        if not (37.4 < lat < 37.72 and 126.75 < lng < 127.2): why["좌표 이상"] += 1; continue
        m = re.match(r"서울특별시\s+(\S+구)\s+(\S+?(?:동|가)\d*(?:가)?)\b", jibun or "")
        gu = m.group(1) if m else (re.search(r"(\S+구)", road or "") or [None, ""])[1]
        dong = m.group(2) if m else (re.search(r"\((\S+?동)", road or "") or [None, ""])[1]
        short = re.sub(r"^서울특별시\s+", "", road or jibun or "")
        short = re.sub(r"\s*\(.*$", "", short)
        out.append([name, int(d[:4]), kind, gu, dong, round(lat, 5), round(lng, 5), r[H["전화번호"]].strip(), short])
    out.sort(key=lambda o: (o[3], o[4], o[1]))
    OUT.parent.mkdir(parents=True, exist_ok=True)
    meta = {"src": "행정안전부 일반음식점 인허가 (localdata.go.kr)", "built": time.strftime("%Y-%m-%d"), "before": BEFORE,
            "cols": ["name", "year", "kind", "gu", "dong", "lat", "lng", "tel", "addr"]}
    with open(OUT, "w", encoding="utf-8", newline="\n") as f:
        json.dump({"meta": meta, "rows": out}, f, ensure_ascii=False, separators=(",", ":"))
    print(f"서울 노포 후보 {len(out)}곳 → {OUT.relative_to(ROOT)} ({OUT.stat().st_size // 1024}KB) · 뺀 것 {dict(why)}")


if __name__ == "__main__":
    main()

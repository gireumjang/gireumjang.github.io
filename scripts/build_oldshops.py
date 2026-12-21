"""아직 안 가 본 노포 (2026-12-17 서울 → 같은 날 전국)

행정안전부 일반음식점 인허가 자료(file.localdata.go.kr, 로그인 없음)의 시·도 파일에서
'영업 중 + 인허가 2000년 전' 식당을 골라 app/old/{시도}.json(시·도별) + app/old/index.json(동네 이름 → 시·도)으로 만든다.
취지: 전통 있는 오래된 곳만. 애매하면 뺀다 (사용자 결정).
앱에서 '자양동 노포'처럼 검색하면 내 저장 가게 아래에 '인허가 기준 오래된 식당'으로 나온다.

빼는 것: 카페·베이커리·패스트푸드·찻집·출장조리 / 체인 지점('○○점', 여러 곳에 같은 이름) / 내가 이미 저장한 가게
주의: 인허가일은 개업일이 아니다. 가게를 넘겨받으면 옛 날짜가 남아서 주인·업종이 바뀐 곳이 섞인다 (앱에 '인허가 기준'으로 표시).

python3 scripts/build_oldshops.py            # 파일이 30일보다 오래됐으면 다시 받음
python3 scripts/build_oldshops.py --dir 폴더  # 받아 둔 {기관코드}.csv 폴더 (없는 건 거기로 받음)
"""
import csv, json, math, os, re, subprocess, sys, tempfile, time
from collections import Counter
from pathlib import Path
sys.path.insert(0, str(Path(__file__).resolve().parent))
import verify_oldshops  # noqa: E402 (같은 폴더)

ROOT = Path(__file__).resolve().parent.parent
OUTDIR = ROOT / "app" / "old"
UA = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36"
LD = "https://file.localdata.go.kr/file/general_restaurants/info"
# 시·도 기관 코드 (광주·전남은 2026 통합으로 한 파일) → 앱 파일 이름
ORGS = ["6110000", "6260000", "6270000", "6280000", "6130000", "6300000", "6310000", "5690000", "6410000",
        "6530000", "6430000", "6440000", "6540000", "6470000", "6480000", "6500000"]
FILE = {"서울": "seoul", "부산": "busan", "대구": "daegu", "인천": "incheon", "광주": "gwangju", "대전": "daejeon", "울산": "ulsan",
        "세종": "sejong", "경기": "gyeonggi", "강원": "gangwon", "충북": "chungbuk", "충남": "chungnam", "전북": "jeonbuk",
        "전남": "jeonnam", "경북": "gyeongbuk", "경남": "gyeongnam", "제주": "jeju"}
SIDO = {"서울특별시": "서울", "부산광역시": "부산", "대구광역시": "대구", "인천광역시": "인천", "광주광역시": "광주", "대전광역시": "대전",
        "울산광역시": "울산", "세종특별자치시": "세종", "경기도": "경기", "강원도": "강원", "강원특별자치도": "강원", "충청북도": "충북",
        "충청남도": "충남", "전라북도": "전북", "전북특별자치도": "전북", "전라남도": "전남", "경상북도": "경북", "경상남도": "경남",
        "제주특별자치도": "제주", "제주도": "제주", "전남광주통합특별시": "전남광주"}   # 2026 통합: 구(광산구 등)면 광주, 시·군이면 전남
CHAIN_MIN = 3     # 같은 이름(지점 빼고)이 전국에 3곳 넘게 = 체인으로 봄 ('식당·집' 같은 흔한 이름은 예외)
BEFORE = 2000

DROP_KIND = {"까페", "패스트푸드", "전통찻집", "라이브카페", "출장조리", "이동조리", "키즈카페", "감성주점", "뷔페식"}
DROP_NAME = re.compile(r"카페|커피|cafe|coffee|베이커리|제과|빵|브레드|bread|bakery|도넛|도너츠|디저트|와플|케이크|케익|빙수|"
                       r"아이스크림|젤라또|티하우스|찻집|다방|버거|피자|pizza|편의점|마트|뷔페", re.I)
# 2000년 전엔 없던 메뉴·이름(영문 상호, 마라탕, 치킨 브랜드 등) = 옛 허가를 넘겨받은 가게일 가능성이 커서 뺌 (확실한 곳만 남김)
UNSURE_NAME = re.compile(r"[A-Za-z]|마라|훠궈|탕후루|포케|이자카야|라멘|쌀국수|타코|부리또|케밥|샐러드|브런치|파스타|스테이크|와인|"
                         r"비스트로|다이닝|키친|펍|오마카세|텐동|규동|돈부리|사케|하이볼|양꼬치|딤섬|마카롱|요거|스무디|밀크티|버블|"
                         r"수제|곱도리|샤브|치킨|닭강정|후라이드|포차|비어|bbq|바베큐|이탈리|멕시|인도|태국|베트남|타이|"
                         r"하우스|야키|요코초|우육면|도삭면|꼬치|7080|구내식당|호텔|테이블|달인|니즘|플레이버|스넥|클럽|빽|^더\s?[가-힣]|차슈|\(주\)|㈜|주식회사|\d{2,}|분점|[&.!?~]|대패|찜닭|심야|도둑|피다|꽃밥|이야기|사랑|푸드|예찬|행복한|때깔|좋은|랑$|짬뽕|놀부|새마을식당|한신포차|투다리|원할머니|이바돔|명륜진사|김밥천국|김가네|본죽|고봉민|두끼|신전떡볶이|하남돼지|백채|홍콩반점|역전우동|호프|싸롱|쌀롱|센타|센터|컨벤션|켄벤션|그늘집|골프|무한|창고|아지트|사냥|소풍|부엌|급식|\d+번|\D\s?\d{1,2}$")
UNSURE_KIND = {"외국음식전문점(인도,태국등)"}
NOT_BRANCH = ("주점", "반점", "분식점", "정육점", "식육점", "상점", "매점", "음식점")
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
    return n.endswith("점") and not n.endswith(NOT_BRANCH) and len(n) >= 4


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
def fetch(org, d):
    tmp = d / f"{org}.csv"
    if tmp.exists() and tmp.stat().st_size > 100000: return tmp
    jar = d / "jar"
    subprocess.run(["curl", "-s", "-m", "60", "-c", str(jar), "-b", str(jar), "-A", UA, LD, "-o", os.devnull])
    r = subprocess.run(["curl", "-s", "-m", "1800", "-c", str(jar), "-b", str(jar), "-A", UA, "-H", f"Referer: {LD}", "-o", str(tmp),
                        "-w", "%{http_code}", f"https://file.localdata.go.kr/file/download/general_restaurants/info?orgCode={org}_ALL"],
                       capture_output=True, text=True)
    if r.stdout.strip() != "200" or tmp.stat().st_size < 100000: tmp.unlink(missing_ok=True); raise SystemExit(f"{org} 인허가 파일 받기 실패 ({r.stdout.strip()})")
    time.sleep(3)
    return tmp


def saved_places():
    t = (ROOT / "app" / "places.js").read_text(encoding="utf-8")
    return json.loads(t[t.index("["): t.rindex("]") + 1])


def parse_addr(jibun, road):
    """'경기도 성남시 분당구 정자동 1' → ('경기', '성남시 분당구', '정자동')"""
    for a in (jibun, road):
        t = (a or "").split()
        if not t or t[0] not in SIDO: continue
        sido, k, gu = SIDO[t[0]], 1, []
        while k < len(t) and len(gu) < 2 and re.fullmatch(r"[가-힣]+[시군구]", t[k]): gu.append(t[k]); k += 1
        dong = ""
        if a is jibun and k < len(t) and re.fullmatch(r"[가-힣\d]+(동|가|읍|면)", t[k]): dong = t[k]
        elif a is road: dong = (re.search(r"\(([가-힣\d]+(?:동|가|읍|면))", a) or [None, ""])[1]
        if sido == "전남광주": sido = "광주" if gu and gu[0].endswith("구") else "전남"
        return sido, " ".join(gu), dong
    return None, "", ""


def main():
    d = Path(sys.argv[sys.argv.index("--dir") + 1]) if "--dir" in sys.argv else Path(tempfile.gettempdir()) / "hanjeom_ld"
    d.mkdir(parents=True, exist_ok=True)
    rows, H = [], None
    for org in ORGS:
        path = fetch(org, d)
        with open(path, encoding="cp949", errors="replace", newline="") as f:
            rd = csv.reader(f); H = {k: i for i, k in enumerate(next(rd))}
            n = 0
            for r in rd:
                if r[H["영업상태명"]].startswith("영업"): rows.append(r); n += 1
        print(f"{org}: 영업 중 {n}줄", flush=True)
    # 체인: 같은 이름(지점 빼고)이 전국에 CHAIN_MIN곳 넘게 영업 중 (흔한 '전주식당'·'○○집' 같은 이름은 빼고)
    brand = Counter(norm(r[H["사업장명"]]) for r in rows)
    generic = re.compile(r"(식당|집|옥|관|회관|분식|반점|각|루|정|횟집|기사식당)$")

    saved = saved_places()
    s_road = {roadkey(p["addr"]): p for p in saved if roadkey(p["addr"])}
    s_tel = {re.sub(r"\D", "", p.get("phone") or ""): p for p in saved if len(re.sub(r"\D", "", p.get("phone") or "")) >= 9}
    s_name = {norm(p["name"]) for p in saved}

    # 같은 동 이름이 있는 시·군·구 전부 (노포가 없는 곳도: '대장동' → 성남 분당구·창원 진해구…) → old/dongs.json, 앱의 고르는 칩
    dongs = {}
    for r in rows:
        sido, gu, dong = parse_addr(r[H["지번주소"]], r[H["도로명주소"]])
        if not sido or not dong: continue
        base = re.sub(r"\d+가?\d*동$", "동", re.sub(r"동\d+가$", "동", dong))   # 자양3동·성수1가2동·성수동1가 → 자양동·성수동
        dongs.setdefault(base, set()).add(f"{sido}|{gu}")
    dongs = {k: sorted(v) for k, v in dongs.items() if len(v) >= 2}

    out, why, seen = {}, Counter(), set()
    for r in rows:
        d8 = r[H["인허가일자"]]
        if not d8[:4].isdigit() or int(d8[:4]) >= BEFORE: continue
        name, kind = r[H["사업장명"]].strip(), r[H["업태구분명"]].strip()
        if kind in DROP_KIND or DROP_NAME.search(name): why["카페·베이커리 등"] += 1; continue
        if kind in UNSURE_KIND or UNSURE_NAME.search(name): why["요즘 메뉴·영문 이름(넘겨받았을 수 있음)"] += 1; continue
        nn = norm(name)
        if len(nn) < 2: why["이름 이상"] += 1; continue
        if is_branch(name) or (brand[nn] > CHAIN_MIN and not generic.search(nn)): why["체인 지점"] += 1; continue
        road, jibun = r[H["도로명주소"]], r[H["지번주소"]]
        tel = re.sub(r"\D", "", r[H["전화번호"]])
        if (tel and tel in s_tel) or (roadkey(road) in s_road and (nn in norm(s_road[roadkey(road)]["name"]) or norm(s_road[roadkey(road)]["name"]) in nn)) \
                or (nn in s_name and roadkey(road) in s_road):
            why["이미 저장"] += 1; continue
        sido, gu, dong = parse_addr(jibun, road)
        if not sido: why["주소 이상"] += 1; continue
        try: x, y = float(r[H["좌표정보(X)"]]), float(r[H["좌표정보(Y)"]])
        except ValueError: why["좌표 없음"] += 1; continue
        lat, lng = to_wgs(x, y)
        if not (33.0 < lat < 38.7 and 124.5 < lng < 131.0): why["좌표 이상"] += 1; continue
        key = (nn, round(lat, 4), round(lng, 4))
        if key in seen: why["겹침"] += 1; continue
        seen.add(key)
        short = re.sub(r"^\S+\s+", "", road or jibun or "")          # 시·도 이름 뺀 주소
        short = re.sub(r"\s*\(.*$", "", short)
        out.setdefault(sido, []).append([name, int(d8[:4]), kind, gu, dong, round(lat, 5), round(lng, 5), r[H["전화번호"]].strip(), short])
    OUTDIR.mkdir(parents=True, exist_ok=True)
    meta = {"src": "행정안전부 일반음식점 인허가 (localdata.go.kr)", "built": time.strftime("%Y-%m-%d"), "before": BEFORE,
            "cols": ["name", "year", "kind", "gu", "dong", "lat", "lng", "tel", "addr", "nid"]}
    index = {}
    for sido, rs in out.items():
        rs.sort(key=lambda o: (o[3], o[4], o[1]))
        rs, drop = verify_oldshops.apply(FILE[sido], rs)   # 네이버로 확인한 곳: 상호가 바뀌었거나 못 찾은 곳은 빼고 가게 번호를 붙임 (2026-12-18)
        if drop: print(f"  {sido} 네이버 확인으로 뺌 {drop}")
        with open(OUTDIR / f"{FILE[sido]}.json", "w", encoding="utf-8", newline="\n") as f:
            json.dump({"meta": meta, "rows": rs}, f, ensure_ascii=False, separators=(",", ":"))
        names = set()
        for o in rs:
            for g in o[3].split(): names.add(g)
            if o[4]: names.add(o[4])
        lats, lngs = [o[5] for o in rs], [o[6] for o in rs]
        index[FILE[sido]] = {"sido": sido, "n": len(rs), "box": [min(lats), min(lngs), max(lats), max(lngs)], "names": sorted(names)}
        print(f"{sido}: {len(rs)}곳 ({(OUTDIR / f'{FILE[sido]}.json').stat().st_size // 1024}KB)")
    with open(OUTDIR / "dongs.json", "w", encoding="utf-8", newline="\n") as f:
        json.dump(dongs, f, ensure_ascii=False, separators=(",", ":"))
    print(f"겹치는 동 이름 {len(dongs)}개 → dongs.json {(OUTDIR / 'dongs.json').stat().st_size // 1024}KB")
    with open(OUTDIR / "index.json", "w", encoding="utf-8", newline="\n") as f:
        json.dump({"built": meta["built"], "files": index}, f, ensure_ascii=False, separators=(",", ":"))
    verify_oldshops.stamp()
    print(f"전국 {sum(map(len, out.values()))}곳 · index {(OUTDIR / 'index.json').stat().st_size // 1024}KB · 뺀 것 {dict(why)}")


if __name__ == "__main__":
    main()

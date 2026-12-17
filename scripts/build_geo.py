"""행정동 경계 원본 → 지도 경계 전부 (2026-12-17, build_dong.py 를 대신함).

원본: data/geo_raw/HangJeongDong_ver*.geojson (vuski/admdongkor, 통계청 SGIS 행정동 경계 가공, CC BY 4.0)
      → 가장 최신 파일. 공개 저장소엔 원본을 올리지 않고 줄인 결과만 app/ 에 둔다.

만드는 것
  app/geo.js            첫 화면용 시·도, 서울 구, 시·군·구 경계 (거친 단계까지만, 바로 읽힘)
  app/geo/{도 코드}.json  그 도의 시·도·시·군·구 경계 전체 해상도 (확대하면 받음)
  app/dong/{도 코드}.json 행정동 경계·이름 (시·군·구를 누르면 받음)

예전 지도는 이미 줄인 자료(southkorea-maps)를 또 한 칸씩 건너뛰어 그려서 확대하면 해안이 각졌다.
이제는 행정동을 합쳐서(맞닿은 변은 지우고 남은 변을 이음) 시·군·구·시·도를 만들기 때문에 세 단계 경계가 서로 딱 맞는다.

시·군·구 이름은 예전 자료 그대로 (앱의 지역 이름·주소 맞추기가 그 이름을 씀). 동이 어느 시·군·구에 속하는지는
동 중심점이 예전 시·군·구 안에 드는지로 정한다 (인천·화성 새 구처럼 이름이 안 맞는 곳이 있어서).

점마다 '중요도 단계' k를 붙여 둔다: Douglas-Peucker 로 그 점이 처음 필요해지는 허용 오차가 BASE·2^k 도.
앱은 화면 배율을 보고 그 배율에서 0.4px 넘게 차이 나는 점만 그린다 (멀리서는 적게, 확대하면 촘촘하게).

고리 하나 = 정수 배열 [x0, y0, k0, dx, dy, k, ...] (좌표는 1e5배, 둘째 점부터 앞 점과의 차이).

실행: python3 scripts/build_geo.py
"""
import collections
import json
import math
import pathlib
import sys

ROOT = pathlib.Path(__file__).resolve().parent.parent
RAW = ROOT / "data" / "geo_raw"
OLD = ROOT / "data" / "geo"
APP = ROOT / "app"

Q = 1e5            # 좌표 정수 배율 (약 1m)
BASE = 1e-5        # 중요도 0단계 허용 오차(도), 약 1m
KMAX = 15          # 꼭 남기는 점
# geo.js 에 넣는 최소 단계 (첫 화면은 k≈9, 도를 누르면 k≈6~7이 필요 — 그보다 자세한 건 geo/{도}.json 을 받아서)
COARSE_K = {"provinces": 7, "seoul": 5, "munis": 9}
COARSE_MIN = 0.006   # geo.js 에선 지름 약 600m 안 되는 섬은 뺌 (첫 화면에선 1px도 안 됨, 확대하면 geo/{도}.json 에 있음)
DONG_MIN_K = 1     # 동 경계는 2m 단계부터 (용량)


def ring_area(r):
    return sum(x1 * y2 - x2 * y1 for (x1, y1), (x2, y2) in zip(r, r[1:])) / 2


def inside(pt, ring):
    x, y = pt
    hit = False
    for (x1, y1), (x2, y2) in zip(ring, ring[1:] + ring[:1]):
        if (y1 > y) != (y2 > y) and x < (x2 - x1) * (y - y1) / (y2 - y1) + x1:
            hit = not hit
    return hit


def centroid(ring):
    a = cx = cy = 0.0
    for (x1, y1), (x2, y2) in zip(ring, ring[1:] + ring[:1]):
        c = x1 * y2 - x2 * y1
        a += c; cx += (x1 + x2) * c; cy += (y1 + y2) * c
    if abs(a) < 1e-14:
        xs, ys = zip(*ring)
        return [sum(xs) / len(xs), sum(ys) / len(ys)], 0.0
    return [cx / (3 * a), cy / (3 * a)], abs(a) / 2


def dissolve(rings_list):
    """여러 동의 바깥 고리 → 합친 모양의 바깥 고리들. 맞닿은 변(두 번 나오는 변)은 지우고 남은 변을 잇는다.
    원본은 이웃한 동끼리 꼭짓점이 정확히 같다 (확인: 한 번만 나오는 변 = 해안·나라 경계뿐)."""
    cnt = collections.Counter()
    first = {}
    for r in rings_list:
        for a, b in zip(r, r[1:]):
            k = (a, b) if a < b else (b, a)
            cnt[k] += 1
            first.setdefault(k, (a, b))
    nxt = collections.defaultdict(list)
    for k, c in cnt.items():
        if c % 2 == 1:
            a, b = first[k]
            nxt[a].append(b)
    out = []
    while nxt:
        s = next(iter(nxt))
        ring, cur = [s], s
        while cur in nxt:
            b = nxt[cur].pop()
            if not nxt[cur]:
                del nxt[cur]
            ring.append(b)
            cur = b
            if cur == s:
                break
        if ring[0] == ring[-1] and len(ring) >= 4 and ring_area(ring) < 0:   # 원본 바깥 고리는 시계 방향(넓이 음수), 양수는 구멍
            out.append(ring)
    return out


def importance(ring):
    """닫힌 고리의 점마다 Douglas-Peucker 중요도(그 점이 필요해지는 허용 오차). 부모보다 크지 않게."""
    pts = ring[:-1]
    n = len(pts)
    imp = [0.0] * n
    x0, y0 = pts[0]
    far = max(range(n), key=lambda i: (pts[i][0] - x0) ** 2 + (pts[i][1] - y0) ** 2)
    imp[0] = imp[far] = math.inf
    stack = [(0, far, math.inf), (far, n, math.inf)]
    while stack:
        a, b, cap = stack.pop()
        if b - a < 2:
            continue
        (x1, y1), (x2, y2) = pts[a], pts[b % n]
        dx, dy = x2 - x1, y2 - y1
        L = math.hypot(dx, dy)
        best, idx = -1.0, -1
        for i in range(a + 1, b):
            px, py = pts[i]
            d = abs(dy * px - dx * py + x2 * y1 - y2 * x1) / L if L > 1e-12 else math.hypot(px - x1, py - y1)
            if d > best:
                best, idx = d, i
        v = min(best, cap)
        imp[idx] = v
        stack += [(a, idx, v), (idx, b, v)]
    return pts, imp


def level(v):
    if v == math.inf:
        return KMAX
    if v < BASE:
        return -1
    return min(KMAX - 1, int(math.log2(v / BASE)))


def encode(ring, min_k):
    pts, imp = importance(ring)
    out, px, py = [], None, None
    for (x, y), v in zip(pts, imp):
        k = level(v)
        if k < min_k:
            continue
        X, Y = round(x * Q), round(y * Q)
        if px is None:
            out += [X, Y, k]
        else:
            out += [X - px, Y - py, k]
        px, py = X, Y
    return out if len(out) >= 9 else None


def enc_polys(rings, min_k, min_size=0.0):
    if min_size:
        rings = [r for r in rings if math.hypot(max(x for x, _ in r) - min(x for x, _ in r), max(y for _, y in r) - min(y for _, y in r)) >= min_size]
    return [e for e in (encode(r, min_k) for r in rings) if e]


def main():
    src = sorted(RAW.glob("HangJeongDong_ver*.geojson"))
    if not src:
        sys.exit("data/geo_raw/HangJeongDong_ver*.geojson 이 없어요")
    feats = json.loads(src[-1].read_text(encoding="utf-8"))["features"]
    old_p = json.loads((OLD / "skorea_provinces_geo_simple.json").read_text(encoding="utf-8"))["features"]
    old_m = json.loads((OLD / "skorea_municipalities_geo_simple.json").read_text(encoding="utf-8"))["features"]

    provs = [{"name": f["properties"]["name"], "code": f["properties"]["code"]} for f in old_p]
    munis = []
    for f in old_m:
        g = f["geometry"]
        polys = g["coordinates"] if g["type"] == "MultiPolygon" else [g["coordinates"]]
        rings = [p[0] for p in polys]
        xs = [x for r in rings for x, _ in r]; ys = [y for r in rings for _, y in r]
        munis.append({"name": f["properties"]["name"], "code": f["properties"]["code"][:2], "rings": rings,
                      "bbox": (min(xs), min(ys), max(xs), max(ys)), "c": centroid(max(rings, key=len))[0], "dongs": []})

    # 동 → 예전 시·군·구
    missed = 0
    for f in feats:
        g = f["geometry"]
        polys = g["coordinates"] if g["type"] == "MultiPolygon" else [g["coordinates"]]
        rings = [[tuple(p) for p in poly[0]] for poly in polys]
        main_ring = max(rings, key=lambda r: centroid(r)[1])
        c, _ = centroid(main_ring)
        if not inside(c, main_ring):
            c = main_ring[len(main_ring) // 2]
        home = next((m for m in munis
                     if m["bbox"][0] <= c[0] <= m["bbox"][2] and m["bbox"][1] <= c[1] <= m["bbox"][3]
                     and any(inside(c, r) for r in m["rings"])), None)
        if home is None:   # 예전 자료의 해안선이 거칠어 밖에 떨어진 곳은 가장 가까운 시·군·구로
            missed += 1
            home = min(munis, key=lambda m: math.hypot(m["c"][0] - c[0], m["c"][1] - c[1]))
        home["dongs"].append((f["properties"]["adm_nm"].split()[-1], [round(c[0], 5), round(c[1], 5)], rings))

    short = {"서울특별시": "서울", "부산광역시": "부산", "대구광역시": "대구", "인천광역시": "인천", "광주광역시": "광주",
             "대전광역시": "대전", "울산광역시": "울산", "세종특별자치시": "세종", "경기도": "경기", "강원도": "강원",
             "충청북도": "충북", "충청남도": "충남", "전라북도": "전북", "전라남도": "전남", "경상북도": "경북",
             "경상남도": "경남", "제주특별자치도": "제주"}
    code_short = {p["code"]: short.get(p["name"], p["name"]) for p in provs}

    geo = {"provinces": [], "seoul": [], "munis": []}
    fine = collections.defaultdict(lambda: {"provinces": {}, "munis": {}})
    dong_out = collections.defaultdict(dict)
    pts_coarse = pts_fine = 0
    for p in provs:
        ms = [m for m in munis if m["code"] == p["code"] and m["dongs"]]
        all_rings = [r for m in ms for _, _, rs in m["dongs"] for r in rs]
        rings = dissolve(all_rings)
        e = enc_polys(rings, COARSE_K["provinces"], COARSE_MIN)
        geo["provinces"].append({"name": p["name"], "code": p["code"], "polys": e})
        fine[p["code"]]["provinces"][p["name"]] = enc_polys(rings, 0)
        for m in ms:
            mr = dissolve([r for _, _, rs in m["dongs"] for r in rs])
            item = {"name": m["name"], "polys": enc_polys(mr, COARSE_K["seoul" if p["code"] == "11" else "munis"], COARSE_MIN)}
            if p["code"] == "11":
                geo["seoul"].append(item)
            else:
                geo["munis"].append({**item, "prov": code_short[p["code"]]})
            fine[p["code"]]["munis"][m["name"]] = enc_polys(mr, 0)
            dong_out[p["code"]][m["name"]] = [[name, c, enc_polys(rs, DONG_MIN_K)] for name, c, rs in m["dongs"]]

    def npts(polys):
        return sum(len(r) // 3 for r in polys)
    for k in ("provinces", "seoul", "munis"):
        pts_coarse += sum(npts(f["polys"]) for f in geo[k])

    dump = lambda o: json.dumps(o, ensure_ascii=False, separators=(",", ":"))
    (APP / "geo.js").write_text("window.GEO=" + dump(geo) + ";\n", encoding="utf-8", newline="\n")
    (APP / "geo").mkdir(exist_ok=True)
    (APP / "dong").mkdir(exist_ok=True)
    fsize = dsize = 0
    for code, o in fine.items():
        f = APP / "geo" / f"{code}.json"
        f.write_text(dump(o), encoding="utf-8", newline="\n"); fsize += f.stat().st_size
        pts_fine += sum(npts(v) for part in o.values() for v in part.values())
    for code, o in dong_out.items():
        f = APP / "dong" / f"{code}.json"
        f.write_text(dump(o), encoding="utf-8", newline="\n"); dsize += f.stat().st_size
    print(f"geo.js {(APP / 'geo.js').stat().st_size // 1024}KB (점 {pts_coarse:,}) · geo/ {fsize // 1024}KB (점 {pts_fine:,}) · "
          f"dong/ {dsize // 1024}KB · 동 {len(feats)}곳 (가까운 곳으로 붙인 동 {missed}곳)")


if __name__ == "__main__":
    sys.exit(main())

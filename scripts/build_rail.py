"""지하철·철도 선 + 역 → 지도 길잡이 층 (2026-12-18, 지도 고도화 B-2).

원본: OpenStreetMap (© OpenStreetMap 기여자, ODbL)
  색 있는 선: Overpass 로 받은 노선 관계(route=subway·light_rail·monorail·train + colour) → data/osm_raw/routes.json
              (질의는 ROUTES_Q, overpass-api.de 가 붐비면 kumi·private.coffee). 관계마다 공식 색(colour), 선로(way) 모양 포함.
              일본(규슈가 범위에 걸림)·ITX·무궁화 같은 간선 열차는 뺌.
  회색 선:    build_water.py 와 같은 Geofabrik GeoPackage 의 gis_osm_railways_free — subway·light_rail·monorail 전부 +
              rail 은 이름 있는 것만(차량기지·측선 빼려고). 색 있는 선로와 같은 번호(osm_id)는 빼서 겹치지 않게.
  역:         gis_osm_transport_free 의 railway_station. 같은 이름(끝 '역' 무시) 400m 안은 하나로,
              120m 안 노선 색이 하나면 그 색, 둘 이상이면 환승역.

만드는 것
  app/rail/{칸}.json   {"l": [선, ...], "c": [색 번호(-1 회색), ...]} — 선 = [x0,y0,k0, dx,dy,k, ...] (build_geo 고리 형식, 닫히지 않음)
  app/rail/index.json  {"t": [[칸, 서, 남, 동, 북], ...], "p": [색, ...], "s": [[이름, 경도, 위도, 색 번호(-1 환승·-2 없음)], ...]}
  같은 색(같은 이름) 안에서 끝점이 맞닿은 조각은 이어 붙여 선 개수를 줄임. 칸은 선 가운데 점 기준 0.5° 격자.

실행: python3 scripts/build_rail.py
"""
import collections
import json
import math
import pathlib
import re
import sqlite3
import struct
import sys

sys.path.insert(0, str(pathlib.Path(__file__).resolve().parent))
from build_geo import level, Q  # noqa: E402
from build_water import gpkg_wkb  # noqa: E402

ROOT = pathlib.Path(__file__).resolve().parent.parent
RAW = ROOT / "data" / "osm_raw"
OUT = ROOT / "app" / "rail"
MIN_K = 1
KINDS = ("subway", "light_rail", "monorail")
ROUTES_Q = '''[out:json][timeout:300];
relation["route"~"^(subway|light_rail|monorail|train)$"]["colour"](33.0,124.5,38.65,131.0);
out geom qt;'''
SKIP_ROUTE = re.compile(r"ITX|무궁화|KTX|SRT")


def colored_ways():
    """노선 관계 → {선로 번호: (색, 점들)}. 여러 노선이 지나는 선로는 지하철 쪽 색이 먼저."""
    f = RAW / "routes.json"
    if not f.exists():
        sys.exit("data/osm_raw/routes.json 이 없어요 — ROUTES_Q 를 Overpass 에 보내 받아 두세요")
    rank = {"subway": 0, "light_rail": 1, "monorail": 1, "train": 2}
    rels = sorted(json.loads(f.read_text(encoding="utf-8"))["elements"], key=lambda e: rank.get(e.get("tags", {}).get("route"), 3))
    out = {}
    for e in rels:
        t = e.get("tags", {})
        name, col = t.get("name") or "", t.get("colour") or ""
        if not re.search(r"[가-힣]", name) or SKIP_ROUTE.search(name) or not re.fullmatch(r"#[0-9A-Fa-f]{6}", col):
            continue
        for m in e.get("members", []):
            if m.get("type") == "way" and m.get("geometry") and m["ref"] not in out and not m.get("role"):
                pts = [(g["lon"], g["lat"]) for g in m["geometry"] if g]
                if len(pts) >= 2:
                    out[m["ref"]] = (col.upper(), pts)
    return out


def wkb_lines(b):
    """WKB Point/LineString/MultiLineString → [[(x, y), ...], ...]"""
    pos = 0

    def u32(e):
        nonlocal pos
        v = struct.unpack_from(e + "I", b, pos)[0]; pos += 4; return v

    def geom():
        nonlocal pos
        e = "<" if b[pos] == 1 else ">"; pos += 1
        t = u32(e)
        dim = 3 if (t // 1000 == 1 or t & 0x80000000) else 2
        t = (t & 0xFFFF) % 1000
        if t == 1:
            pts = struct.unpack_from(e + "d" * dim, b, pos); pos += 8 * dim
            return [[(pts[0], pts[1])]]
        if t == 2:
            n = u32(e)
            pts = struct.unpack_from(e + "d" * (n * dim), b, pos); pos += 8 * n * dim
            return [[(pts[i], pts[i + 1]) for i in range(0, n * dim, dim)]]
        if t == 5:
            out = []
            for _ in range(u32(e)):
                out += geom()
            return out
        return []
    return geom()


def importance_open(pts):
    """열린 선의 Douglas-Peucker 중요도 (양 끝 inf)."""
    n = len(pts)
    imp = [0.0] * n
    imp[0] = imp[-1] = math.inf
    stack = [(0, n - 1, math.inf)]
    while stack:
        a, b, cap = stack.pop()
        if b - a < 2:
            continue
        (x1, y1), (x2, y2) = pts[a], pts[b]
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
    return imp


def encode_line(pts):
    out, px, py = [], None, None
    for (x, y), v in zip(pts, importance_open(pts)):
        k = level(v)
        if k < MIN_K:
            continue
        X, Y = round(x * Q), round(y * Q)
        if px is not None and X == px and Y == py:
            continue
        out += [X, Y, k] if px is None else [X - px, Y - py, k]
        px, py = X, Y
    return out if len(out) >= 6 else None


def join(lines):
    """끝점이 맞닿은 조각 잇기 (같은 노선 안에서만 부름). 갈림길(한 점에 셋 이상)은 거기서 끊음."""
    key = lambda p: (round(p[0], 6), round(p[1], 6))
    ends = collections.defaultdict(list)
    for i, l in enumerate(lines):
        ends[key(l[0])].append(i); ends[key(l[-1])].append(i)
    used, out = set(), []
    for i in range(len(lines)):
        if i in used:
            continue
        used.add(i)
        cur = list(lines[i])
        for front in (False, True):
            while True:
                p = key(cur[0] if front else cur[-1])
                cand = [j for j in ends[p] if j not in used]
                if len(ends[p]) != 2 or not cand:
                    break
                j = cand[0]; used.add(j)
                l = lines[j]
                if key(l[0]) != p:
                    l = l[::-1]
                cur = (l[::-1][:-1] + cur) if front else (cur + l[1:])
        out.append(cur)
    return out


def main():
    src = sorted(RAW.glob("*.gpkg"))
    if not src:
        sys.exit("data/osm_raw/*.gpkg 가 없어요 — build_water.py 설명대로 받아 두세요")
    db = sqlite3.connect(src[-1])
    cw = colored_ways()
    groups = collections.defaultdict(list)   # (색|None, 이름) → 조각들
    for ref, (col, pts) in cw.items():
        groups[(col, "")].append(pts)
    for fclass, name, oid, blob in db.execute("select fclass, name, osm_id, geom from gis_osm_railways_free"):
        if blob is None or not (fclass in KINDS or (fclass == "rail" and name)):
            continue
        if oid and int(oid) in cw:
            continue
        for l in wkb_lines(gpkg_wkb(blob)):
            if len(l) >= 2:
                groups[(None, f"{fclass}|{name or ''}")].append(l)
    lines = [(l, col) for (col, _), ls in groups.items() for l in join(ls)]
    palette = sorted({c for _, c in lines if c})
    pal = {c: i for i, c in enumerate(palette)}
    out = collections.defaultdict(list)
    for l, c in lines:
        m = l[len(l) // 2]
        out[f"{math.floor(m[0] * 2)}_{math.floor(m[1] * 2)}"].append((l, pal[c] if c else -1))

    OUT.mkdir(exist_ok=True)
    for old in OUT.glob("*.json"):
        old.unlink()
    total, index = 0, []
    for cell, ls in sorted(out.items()):
        enc = [(e, c) for e, c in ((encode_line(l), c) for l, c in ls) if e]
        if not enc:
            continue
        f = OUT / f"{cell}.json"
        f.write_text(json.dumps({"l": [e for e, _ in enc], "c": [c for _, c in enc]}, separators=(",", ":")), encoding="utf-8", newline="\n")
        total += f.stat().st_size
        xs = [x for l, _ in ls for x, _ in l]; ys = [y for l, _ in ls for _, y in l]
        index.append([cell, round(min(xs), 3), round(min(ys), 3), round(max(xs), 3), round(max(ys), 3)])

    # 역: 같은 이름 400m 안은 하나로 (환승역은 노선마다 점이 따로 있음)
    sts = []
    for name, blob in db.execute("select name, geom from gis_osm_transport_free where fclass = 'railway_station' and name is not null"):
        (x, y), = wkb_lines(gpkg_wkb(blob))[0]
        nm = re.sub(r"\s*\(.*?\)|역$", "", name.strip())
        g = next((g for g in sts if g["n"] == nm and math.hypot((g["x"] - x) * 0.8, g["y"] - y) < 0.0036), None)
        if g:
            g["pts"].append((x, y)); g["x"] = sum(p[0] for p in g["pts"]) / len(g["pts"]); g["y"] = sum(p[1] for p in g["pts"]) / len(g["pts"])
        else:
            sts.append({"n": nm, "x": x, "y": y, "pts": [(x, y)]})
    # 역마다 120m 안 색 있는 선 (선을 20m 간격으로 촘촘히 찍어 칸에 넣음)
    grid = collections.defaultdict(set)
    for l, c in lines:
        if not c:
            continue
        for (x1, y1), (x2, y2) in zip(l, l[1:]):
            n = max(1, int(math.hypot(x2 - x1, y2 - y1) / 0.0002))
            for i in range(n + 1):
                grid[(int((x1 + (x2 - x1) * i / n) * 900), int((y1 + (y2 - y1) * i / n) * 900))].add(pal[c])
    st = []
    for g in sts:
        cx, cy = int(g["x"] * 900), int(g["y"] * 900)
        near = set()
        for dx in (-1, 0, 1):
            for dy in (-1, 0, 1):
                near |= grid.get((cx + dx, cy + dy), set())
        c = -2 if not near else (min(near) if len(near) == 1 else -1)
        st.append([g["n"], round(g["x"], 5), round(g["y"], 5), c])
    (OUT / "index.json").write_text(json.dumps({"t": index, "p": palette, "s": st}, ensure_ascii=False, separators=(",", ":")), encoding="utf-8", newline="\n")
    print(f"색 {len(palette)}가지 (색 있는 선로 {len(cw):,}) · 선 {len(lines):,} (색 {sum(1 for _, c in lines if c):,}) · 칸 {len(index)} · rail/ {total // 1024}KB · "
          f"역 {len(st):,} (환승 {sum(1 for s in st if s[3] == -1)}, 색 {sum(1 for s in st if s[3] >= 0)}) · index {(OUT / 'index.json').stat().st_size // 1024}KB")


if __name__ == "__main__":
    sys.exit(main())

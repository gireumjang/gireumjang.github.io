"""큰길 → 지도 길잡이 층 (2026-12-18, 지도 고도화 B-3).

원본: OpenStreetMap (© OpenStreetMap 기여자, ODbL) — build_water.py 와 같은 Geofabrik GeoPackage 의 gis_osm_roads_free.
      고속도로·간선(motorway·trunk·primary)만, 나들목·연결로(_link)는 뺌. 이름은 안 씀(지도에 글자 없음).

왕복 두 줄 도로: OSM 은 중앙분리대 있는 길을 방향마다 따로 그림(oneway) → 화면에 두 줄로 보임.
  같은 이름 길의 큰 방향(축)을 구해, 일방 선은 그 축과 같은 쪽으로 가는 구간만 남김 → 두 줄 중 한 줄.
  길이 굽어 방향이 바뀌는 곳에선 남는 쪽이 건너편으로 바뀔 수 있음(수십 m 어긋남, 동 화면에서도 거의 안 보임).
  구간마다 앞뒤 SMOOTH 도 안의 방향을 더해 판단(작은 굽이마다 왔다 갔다 하지 않게).

만드는 것 (build_rail.py 와 같은 형식, 색 없음)
  app/road/{칸}.json   {"l": [선, ...]} — 선 = [x0,y0,k0, dx,dy,k, ...] (닫히지 않음)
  app/road/index.json  {"t": [[칸, 서, 남, 동, 북], ...]}

실행: python3 scripts/build_roads.py
"""
import collections
import json
import math
import pathlib
import sqlite3
import sys

sys.path.insert(0, str(pathlib.Path(__file__).resolve().parent))
from build_rail import wkb_lines, encode_line, join  # noqa: E402
from build_water import gpkg_wkb  # noqa: E402

ROOT = pathlib.Path(__file__).resolve().parent.parent
RAW = ROOT / "data" / "osm_raw"
OUT = ROOT / "app" / "road"
KINDS = ("motorway", "trunk", "primary")
SMOOTH = 0.0006          # 약 60m
COS = math.cos(math.radians(36.5))


def axis_of(lines):
    """선들의 큰 방향 (부호 없음: 각도 두 배 평균) → 단위 벡터, x 가 양수 쪽 (세로면 y 양수)."""
    sx = sy = 0.0
    for l in lines:
        for (x1, y1), (x2, y2) in zip(l, l[1:]):
            dx, dy = (x2 - x1) * COS, y2 - y1
            L = math.hypot(dx, dy)
            if L > 0:
                sx += (dx * dx - dy * dy) / L; sy += 2 * dx * dy / L
    a = math.atan2(sy, sx) / 2
    return math.cos(a), math.sin(a)


def keep_runs(l, ax):
    """일방 선 l 에서 축 ax 쪽으로 가는 구간만 (앞뒤 SMOOTH 안 방향 합으로 판단)."""
    seg = [((x2 - x1) * COS * ax[0] + (y2 - y1) * ax[1], math.hypot((x2 - x1) * COS, y2 - y1)) for (x1, y1), (x2, y2) in zip(l, l[1:])]
    n = len(seg)
    mid, acc = [], 0.0
    for _, L in seg:
        mid.append(acc + L / 2); acc += L
    keep, lo, hi, s = [], 0, 0, 0.0
    for i in range(n):
        while hi < n and mid[hi] <= mid[i] + SMOOTH:
            s += seg[hi][0]; hi += 1
        while mid[lo] < mid[i] - SMOOTH:
            s -= seg[lo][0]; lo += 1
        keep.append(s > 0)
    runs, cur = [], None
    for i, k in enumerate(keep):
        if k:
            if cur is None:
                cur = [l[i]]
            cur.append(l[i + 1])
        elif cur:
            runs.append(cur); cur = None
    if cur:
        runs.append(cur)
    return runs


def main():
    src = sorted(RAW.glob("*.gpkg"))
    if not src:
        sys.exit("data/osm_raw/*.gpkg 가 없어요 — build_water.py 설명대로 받아 두세요")
    db = sqlite3.connect(src[-1])
    two = collections.defaultdict(list)    # 이름 → 양방향 선
    one = collections.defaultdict(list)    # 이름 → 일방 선 (방향대로)
    q = f"select fclass, name, ref, oneway, geom from gis_osm_roads_free where fclass in ({','.join('?' * len(KINDS))})"
    for fclass, name, ref, ow, blob in db.execute(q, KINDS):
        key = name or ref or ""
        for l in wkb_lines(gpkg_wkb(blob)):
            if len(l) < 2:
                continue
            if ow == "T":
                l = l[::-1]
            (one if ow in ("F", "T") else two)[key].append(l)
    pieces = collections.defaultdict(list)
    n_one = n_kept = 0
    for key, ls in one.items():
        if key:
            ax = axis_of(ls + two.get(key, []))
        for l in ls:
            a = ax if key else axis_of([l])
            n_one += 1
            r = keep_runs(l, a)
            n_kept += bool(r)
            pieces[key] += [x for x in r if len(x) >= 2]
    for key, ls in two.items():
        pieces[key] += ls
    lines = [l for ls in pieces.values() for l in join(ls)]

    out = collections.defaultdict(list)
    for l in lines:
        m = l[len(l) // 2]
        out[f"{math.floor(m[0] * 2)}_{math.floor(m[1] * 2)}"].append(l)
    OUT.mkdir(exist_ok=True)
    for old in OUT.glob("*.json"):
        old.unlink()
    total, pts, index, sizes = 0, 0, [], []
    for cell, ls in sorted(out.items()):
        enc = [e for e in (encode_line(l) for l in ls) if e]
        if not enc:
            continue
        f = OUT / f"{cell}.json"
        f.write_text(json.dumps({"l": enc}, separators=(",", ":")), encoding="utf-8", newline="\n")
        total += f.stat().st_size; pts += sum(len(e) // 3 for e in enc); sizes.append((f.stat().st_size, cell))
        xs = [x for l in ls for x, _ in l]; ys = [y for l in ls for _, y in l]
        index.append([cell, round(min(xs), 3), round(min(ys), 3), round(max(xs), 3), round(max(ys), 3)])
    (OUT / "index.json").write_text(json.dumps({"t": index}, separators=(",", ":")), encoding="utf-8", newline="\n")
    sizes.sort(reverse=True)
    print(f"일방 {n_one:,} 중 남김 {n_kept:,} · 선 {len(lines):,} · 점 {pts:,} · 칸 {len(index)} · road/ {total // 1024}KB · "
          f"큰 칸 {', '.join(f'{c} {s // 1024}KB' for s, c in sizes[:5])}")


if __name__ == "__main__":
    sys.exit(main())

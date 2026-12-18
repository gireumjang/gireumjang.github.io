"""강·호수 면 → 지도 길잡이 층 (2026-12-18, 지도 고도화 B-1).

원본: OpenStreetMap (© OpenStreetMap 기여자, ODbL) — Geofabrik 의 한국 묶음 GeoPackage
      https://download.geofabrik.de/asia/south-korea/south-korea-latest-free.gpkg.zip
      → data/osm_raw/ 에 풀어 둠 (수백 MB, 저장소에 안 올림). 표 gis_osm_water_a_free (fclass, name, geom).

만드는 것
  app/water/{칸}.json      {"r": [고리, ...]} — 고리 형식은 build_geo.py 와 같음 ([x0,y0,k0, dx,dy,k, ...], 좌표 1e5배)
                            칸 = 경위도 0.5° 격자 (조각 중심점이 든 칸), 이름 '253_74' = (경도·2, 위도·2)
  app/water/index.json     {"t": [[칸, 서, 남, 동, 북], ...]} — 칸마다 든 조각들의 실제 범위
                            (한강처럼 긴 조각은 범위가 넓음 — 도별로 나눴더니 여의도 한강이 경기 파일에 들어가 안 보였음)
  앱은 구·동으로 확대했을 때만, 화면에 크게 걸친 칸만 받아 바다 색으로 칠함.

고르는 기준
  강(river·riverbank)은 넓이 MIN_RIVER 넘는 조각, 호수·저수지(water·reservoir)는 MIN_LAKE 넘는 것만.
  습지·선착장 등은 뺌. 작은 웅덩이·논 저수지까지 넣으면 지도가 얼룩덜룩해짐.

실행: python3 scripts/build_water.py
"""
import json
import math
import pathlib
import sqlite3
import struct
import sys

sys.path.insert(0, str(pathlib.Path(__file__).resolve().parent))
from build_geo import enc_polys, centroid, ring_area  # noqa: E402

ROOT = pathlib.Path(__file__).resolve().parent.parent
RAW = ROOT / "data" / "osm_raw"
OUT = ROOT / "app" / "water"

KM2 = 1 / (111.0 * 111.0 * math.cos(math.radians(36.5)))   # 1 km² 를 '도²' 로 (대략)
MIN_RIVER = 0.004 * KM2     # 강 조각 4,000 m² 넘게 (도심 하천 조각도 대개 넘음)
MIN_LAKE = 0.08 * KM2       # 호수·저수지 8만 m² 넘게 (석촌호수 약 22만)
MIN_K = 1                   # 2m 단계부터 (용량)
KEEP = {"river": MIN_RIVER, "riverbank": MIN_RIVER, "water": MIN_LAKE, "reservoir": MIN_LAKE}


def gpkg_wkb(blob):
    """GeoPackage 도형 → WKB (머리말·범위 건너뛰기)."""
    flags = blob[3]
    env = {0: 0, 1: 32, 2: 48, 3: 48, 4: 64}[(flags >> 1) & 7]
    return blob[8 + env:]


def wkb_polys(b):
    """WKB Polygon/MultiPolygon → [[고리(바깥), 고리(구멍)...], ...] (고리 = [(x, y), ...] 닫힘)."""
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
        if t == 3:
            rings = []
            for _ in range(u32(e)):
                n = u32(e)
                pts = struct.unpack_from(e + "d" * (n * dim), b, pos); pos += 8 * n * dim
                rings.append([(pts[i], pts[i + 1]) for i in range(0, n * dim, dim)])
            return [rings]
        if t == 6:
            out = []
            for _ in range(u32(e)):
                out += geom()
            return out
        return []
    return geom()


def main():
    src = sorted(RAW.glob("*.gpkg"))
    if not src:
        sys.exit("data/osm_raw/*.gpkg 가 없어요 — 위 주소에서 받아 풀어 두세요")
    db = sqlite3.connect(src[-1])
    out = {}
    seen = kept = 0
    stat = {}
    for fclass, blob in db.execute("select fclass, geom from gis_osm_water_a_free"):
        seen += 1
        lim = KEEP.get(fclass)
        if lim is None or blob is None:
            continue
        for poly in wkb_polys(gpkg_wkb(blob)):
            outer = poly[0]
            if abs(ring_area(outer)) < lim:
                continue
            c, _ = centroid(outer)
            cell = f"{math.floor(c[0] * 2)}_{math.floor(c[1] * 2)}"
            # 바깥 고리는 반시계(넓이 양수), 구멍은 시계 — 한 경로에 몰아 그려도(nonzero) 섬이 뚫림
            for i, r in enumerate(poly):
                if (ring_area(r) > 0) != (i == 0):
                    r = r[::-1]
                if i and abs(ring_area(r)) < lim / 4:
                    continue   # 아주 작은 섬은 뺌
                out.setdefault(cell, []).append(r)
            kept += 1
            stat[fclass] = stat.get(fclass, 0) + 1

    OUT.mkdir(exist_ok=True)
    for old in OUT.glob("*.json"):
        old.unlink()
    total, index = 0, []
    for cell, rings in sorted(out.items()):
        f = OUT / f"{cell}.json"
        f.write_text(json.dumps({"r": enc_polys(rings, MIN_K)}, separators=(",", ":")), encoding="utf-8", newline="\n")
        total += f.stat().st_size
        xs = [x for r in rings for x, _ in r]; ys = [y for r in rings for _, y in r]
        index.append([cell, round(min(xs), 3), round(min(ys), 3), round(max(xs), 3), round(max(ys), 3)])
    (OUT / "index.json").write_text(json.dumps({"t": index}, separators=(",", ":")), encoding="utf-8", newline="\n")
    big = max(index, key=lambda t: (OUT / f"{t[0]}.json").stat().st_size)
    print(f"칸 {len(index)}개 · 가장 큰 칸 {big[0]} {(OUT / f'{big[0]}.json').stat().st_size // 1024}KB")
    print(f"물 면 {seen:,}개 중 {kept:,}개 ({stat}) · water/ {total // 1024}KB")


if __name__ == "__main__":
    sys.exit(main())

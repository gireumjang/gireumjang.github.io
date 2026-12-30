// (c) 2026 기름장. All rights reserved. LICENSE 참고
// 가게를 열었을 때 근처를 보여 주는 실제 지도 (2026-12-30). 전국·구 지도는 index.html 의 SVG 그대로, 가게를 열 때만 그 위에 서서히 나타남.
// 자료: 길·건물·물 = OpenFreeMap(OpenStreetMap), 땅 높이 = AWS Terrain Tiles. 엔진 = vendor/maplibre-gl (가게를 처음 열 때만 받음).
// 못 받거나 느리면 그냥 SVG 지도가 보임. 시험용 주소: ?real=3d (느려도 입체) · ?real=flat (평면) · ?real=off
(() => {
const V = "5.24.2", Q = (new URLSearchParams(location.search).get("real") || "");
const DARK = matchMedia("(prefers-color-scheme: dark)"), CALM = matchMedia("(prefers-reduced-motion: reduce)");
const FONT = ["Noto Sans Regular"], KO = ["coalesce", ["get", "name:ko"], ["get", "name"]];
const TERR = "https://s3.amazonaws.com/elevation-tiles-prod/terrarium/{z}/{x}/{y}.png";
const START = 12.2, FAR = 14.5, PITCH = 56, TURN = -18, LIFT = 1.4, FLATZ = 12.6;
// 넓게 볼수록 눕혀서 평평하게: 비스듬하면 먼 곳 조각까지 받아 버벅임
const tiltCap = (z) => Math.max(0, Math.min(65, (z - 11) / 2.4 * 65));
// 색은 검정·흰·회색 + 기름 노랑, 산(숲)과 물에만 색을 살짝 (2026-12-30 사용자). 건물·길은 회색
const PAL = {
  dark: { land: "#151517", wood: "#1b2a20", water: "#1b3247", shore: "#4f6f8a", alley: "#303034", road: "#47474c", rail: "#77777c", bld: "#4b4b50", bldLine: "#39393d", text: "#c7c7cc", weak: "#8e8e93", strong: "#ffffff", gS: "#ffc83c", gB: "#8e8e93", gC: "#55555a", edge: "#8a8a90", halo: "#0c0c0e", hi: "rgba(118,150,126,.42)", lo: "rgba(0,0,0,.85)", pin: "#f2f2f7", season: "#ffc83c", bad: "#5a5a5e", glow: .2 },
  light: { land: "#eeeef1", wood: "#cddcc8", water: "#bcd6ea", shore: "#8fb2cd", alley: "#fafafb", road: "#ffffff", rail: "#a5a5ab", bld: "#d6d6dc", bldLine: "#cacad0", text: "#48484c", weak: "#85858b", strong: "#1c1c1e", gS: "#b87e00", gB: "#8e8e93", gC: "#c4c4c9", edge: "#ffffff", halo: "#ffffff", hi: "rgba(255,255,250,.3)", lo: "rgba(62,92,70,.75)", pin: "#1c1c1e", season: "#ffc83c", bad: "#b5b5ba", glow: .34 },
};
const FC = (a) => ({ type: "FeatureCollection", features: a });
const pt = (lng, lat, properties) => ({ type: "Feature", geometry: { type: "Point", coordinates: [lng, lat] }, properties });

window.createRealMap = (o) => {   // o: { wrap, list(), grade(p), glyph, olds(), me(), pad(), pick(p), pickOld(o), moving(on), redraw(), v: 지도 자료 버전 }
  let map = null, lib = null, want = null, shown = false, cover = false, coverT = 0, turn = 0, marker = null, dead = Q === "off", rise = 0, watch = 0;
  let flat = Q === "flat" || (Q !== "3d" && localStorage.getItem("realFlat") === "1");
  const box = document.createElement("div"); box.id = "realMap"; box.setAttribute("aria-label", "가게 근처 지도");
  o.wrap.querySelector("svg").after(box);
  const home = document.createElement("button"); home.className = "zreset realhome"; home.textContent = "가게로"; o.wrap.append(home);
  home.onclick = () => { if (want) { home.classList.remove("on"); fly(want, 700); } };

  function load() {
    if (lib) return lib;
    lib = new Promise((ok, no) => {
      const c = document.createElement("link"); c.rel = "stylesheet"; c.href = `vendor/maplibre-gl.css?v=${V}`;
      c.onerror = no; c.onload = () => { const s = document.createElement("script"); s.src = `vendor/maplibre-gl.js?v=${V}`; s.onload = ok; s.onerror = no; document.head.append(s); };
      document.head.append(c);
    });
    lib.catch(() => { lib = null; });   // 다음에 가게를 열 때 다시
    return lib;
  }
  const zoomBy = (...a) => ["interpolate", ["exponential", 1.6], ["zoom"], ...a];
  function style() {
    const c = PAL[DARK.matches ? "dark" : "light"], cls = (...k) => ["in", ["get", "class"], ["literal", k]];
    const line = (id, filter, color, width, min = 0) => ({ id, type: "line", source: "o", "source-layer": "transportation", minzoom: min, filter, layout: { "line-cap": "round", "line-join": "round" }, paint: { "line-color": color, "line-width": width } });
    const text = (id, sl, filter, size, color, min, layout = {}) => ({ id, type: "symbol", source: "o", "source-layer": sl, minzoom: min, filter, layout: { "text-field": KO, "text-font": FONT, "text-size": size, ...layout }, paint: { "text-color": color, "text-halo-color": c.halo, "text-halo-width": 1.6 } });
    return {
      version: 8, glyphs: "https://tiles.openfreemap.org/fonts/{fontstack}/{range}.pbf",
      light: { anchor: "viewport", position: [1.3, 220, 35], intensity: DARK.matches ? .35 : .22, color: "#fff" },
      sources: {
        o: { type: "vector", url: "https://tiles.openfreemap.org/planet" },
// 산 음영은 두 벌: 가까이(hill)는 세밀하게, 넓게(hillfar)는 조각을 1/4 만 받아 가볍게 (한 벌로 하면 넓게 볼 때 100장 넘게 받아 5~7초)
        hill: { type: "raster-dem", tiles: [TERR], encoding: "terrarium", tileSize: 256, maxzoom: 14 },
        hillfar: { type: "raster-dem", tiles: [TERR], encoding: "terrarium", tileSize: 512, maxzoom: 12 },
        dem: { type: "raster-dem", tiles: [TERR], encoding: "terrarium", tileSize: 256, maxzoom: 13 },
        rl: { type: "geojson", data: FC(rail.lines) }, rs: { type: "geojson", data: FC(rail.st) }, pl: { type: "geojson", data: FC([]) }, old: { type: "geojson", data: FC([]) }, sel: { type: "geojson", data: FC([]) }, me: { type: "geojson", data: FC([]) },
      },
      layers: [
        { id: "bg", type: "background", paint: { "background-color": c.land } },
        { id: "wood", type: "fill", source: "o", "source-layer": "landcover", filter: cls("wood"), paint: { "fill-color": c.wood, "fill-antialias": false, "fill-opacity": ["interpolate", ["linear"], ["zoom"], 10, .2, 12, .5, 14, 1] } },
        { id: "park", type: "fill", source: "o", "source-layer": "park", paint: { "fill-color": c.wood, "fill-opacity": ["interpolate", ["linear"], ["zoom"], 10, .25, 13, .6] } },
        { id: "hillfar", type: "hillshade", source: "hillfar", maxzoom: 13.7, paint: { "hillshade-exaggeration": ["interpolate", ["linear"], ["zoom"], 10, .4, 13.1, .8, 13.7, 0], "hillshade-shadow-color": c.lo, "hillshade-highlight-color": c.hi, "hillshade-accent-color": c.lo, "hillshade-illumination-direction": 315 } },
        { id: "hill", type: "hillshade", source: "hill", minzoom: 13.1, paint: { "hillshade-exaggeration": ["interpolate", ["linear"], ["zoom"], 13.1, 0, 13.7, .95], "hillshade-shadow-color": c.lo, "hillshade-highlight-color": c.hi, "hillshade-accent-color": c.lo, "hillshade-illumination-direction": 315 } },
        { id: "water", type: "fill", source: "o", "source-layer": "water", paint: { "fill-color": c.water } },
        { id: "shore", type: "line", source: "o", "source-layer": "water", paint: { "line-color": c.shore, "line-width": 1 } },
        { id: "stream", type: "line", source: "o", "source-layer": "waterway", paint: { "line-color": c.water, "line-width": zoomBy(10, .6, 16, 4) } },
        line("alley", cls("minor", "service", "path", "track"), c.alley, zoomBy(13, .4, 17, 6), 13),
        line("road", cls("tertiary", "secondary", "primary", "trunk", "motorway"), c.road, zoomBy(8, .4, 13, 1.8, 17, 14)),
// 지하철·철도: 앱에 있던 노선 색 자료(rail/) 그대로. 밝은 테두리를 깔아 짙은 노선 색(1호선 남색 등)도 보이게
        { id: "railbase", type: "line", source: "rl", filter: ["==", ["get", "g"], 1], paint: { "line-color": c.rail, "line-width": 1.2, "line-dasharray": [3, 2] } },
        { id: "railedge", type: "line", source: "rl", filter: ["==", ["get", "g"], 0], layout: { "line-cap": "round", "line-join": "round" }, paint: { "line-color": c.edge, "line-opacity": ["interpolate", ["linear"], ["zoom"], 11, 0, 13, 1], "line-width": zoomBy(10, 1.8, 14.5, 5, 17, 9) } },
        { id: "rail", type: "line", source: "rl", filter: ["==", ["get", "g"], 0], layout: { "line-cap": "round", "line-join": "round" }, paint: { "line-color": ["get", "c"], "line-opacity": ["interpolate", ["linear"], ["zoom"], 10, .4, 13, 1], "line-width": zoomBy(10, 1, 14.5, 3, 17, 5.5) } },
        { id: "glow", type: "circle", source: "sel", paint: { "circle-color": "#ffc83c", "circle-opacity": c.glow, "circle-blur": 1, "circle-radius": zoomBy(12, 30, 15, 120), "circle-pitch-alignment": "map" } },
        flat ? { id: "bld", type: "fill", source: "o", "source-layer": "building", minzoom: 13.5, paint: { "fill-color": c.bld, "fill-opacity": .5, "fill-outline-color": c.bldLine } }
          : { id: "bld", type: "fill-extrusion", source: "o", "source-layer": "building", minzoom: 13.6, paint: { "fill-extrusion-color": c.bld, "fill-extrusion-opacity": .85,   // 거의 도착했을 때 솟아오름
            "fill-extrusion-height": ["interpolate", ["linear"], ["zoom"], 13.7, 0, 14.4, ["coalesce", ["get", "render_height"], 6]], "fill-extrusion-base": ["interpolate", ["linear"], ["zoom"], 13.7, 0, 14.4, ["coalesce", ["get", "render_min_height"], 0]] } },
        text("wname", "water_name", ["has", "name"], 12, c.weak, 9),
        text("place", "place", cls("city", "town", "suburb", "quarter", "neighbourhood", "village"), 12, c.weak, 8),
        text("peak", "mountain_peak", ["has", "name"], 11, c.weak, 10, { "text-field": ["concat", "▲ ", KO] }),
{ id: "stn", type: "circle", source: "rs", minzoom: 11.5, paint: { "circle-radius": zoomBy(11.5, 2.5, 14.5, 6, 17, 9), "circle-color": "#fff", "circle-stroke-color": ["get", "c"], "circle-stroke-width": zoomBy(11.5, 1.2, 14.5, 3, 17, 4) } },
        { id: "old", type: "circle", source: "old", paint: { "circle-radius": 4, "circle-color": c.land, "circle-stroke-color": c.season, "circle-stroke-width": 1.4 } },
// 점은 등급 색, 등급 글자는 이름 앞에 (구 지도와 같은 모양)
        { id: "pl", type: "circle", source: "pl", layout: { "circle-sort-key": ["match", ["get", "g"], "S", 4, "A", 3, "B", 2, "C", 1, 0] }, paint: {
          "circle-radius": ["interpolate", ["linear"], ["zoom"], 10, ["match", ["get", "g"], "", 1.5, 2.4], 13.5, ["match", ["get", "g"], "", 3, 4.6]],
          "circle-color": ["match", ["get", "g"], "S", c.season, "B", c.gB, "C", c.gC, ["case", ["==", ["get", "k"], "bad"], c.bad, c.pin]], "circle-stroke-color": c.halo, "circle-stroke-width": ["interpolate", ["linear"], ["zoom"], 10, .6, 13.5, 1.2] } },
        { id: "stname", type: "symbol", source: "rs", minzoom: 12.5, layout: { "text-field": ["get", "n"], "text-font": FONT, "text-size": 13, "text-variable-anchor": ["top", "bottom", "right", "left"], "text-radial-offset": .85 }, paint: { "text-color": c.strong, "text-halo-color": c.halo, "text-halo-width": 2 } },
        { id: "me", type: "circle", source: "me", paint: { "circle-radius": 6, "circle-color": c.pin, "circle-stroke-color": c.halo, "circle-stroke-width": 2, "circle-opacity": .9 } },
        { id: "plname", type: "symbol", source: "pl", minzoom: 13, layout: { "symbol-sort-key": ["match", ["get", "g"], "S", 0, "A", 1, "B", 2, "C", 4, 3], "text-field": ["case", ["==", ["get", "g"], ""], ["get", "n"], ["format", ["get", "g"], { "text-font": ["literal", ["Noto Sans Bold"]], "text-color": ["match", ["get", "g"], "S", c.gS, "A", c.strong, c.weak] }, " ", {}, ["get", "n"], {}]], "text-font": FONT, "text-size": 12, "text-anchor": "left", "text-offset": [.8, 0], "text-optional": true }, paint: { "text-color": c.text, "text-halo-color": c.halo, "text-halo-width": 1.6 } },
      ],
    };
  }
  // 노선·역: 색인(역 전부 + 칸 목록)은 한 번, 선은 지금 보는 곳 둘레 칸만. 좌표는 [x, y, k, dx, dy, k, …] (1e-5도)
  const rail = { idx: null, got: {}, lines: [], st: [] };
  async function rails(lng, lat) {
    const get = (n) => fetch(`rail/${n}.json?v=${o.v}`).then((x) => { if (!x.ok) throw 0; return x.json(); });
    try {
      if (!rail.idx) {
        rail.idx = await get("index");
        rail.st = rail.idx.s.map((x) => pt(x[1], x[2], { n: /역$/.test(x[0]) ? x[0] : x[0] + "역", c: x[3] >= 0 ? rail.idx.p[x[3]] : "#8e8e93" }));
        if (map && map.getSource("rs")) map.getSource("rs").setData(FC(rail.st));
      }
      const R = .08, need = rail.idx.t.filter(([id, a, b, c, d]) => !rail.got[id] && lng > a - R && lng < c + R && lat > b - R && lat < d + R);
      await Promise.all(need.map(async ([id]) => {
        rail.got[id] = 1;
        try {
          const f = await get(id);
          f.l.forEach((l, i) => {
            let x = l[0], y = l[1]; const co = [[x / 1e5, y / 1e5]];
            for (let k = 3; k + 1 < l.length; k += 3) { x += l[k]; y += l[k + 1]; co.push([x / 1e5, y / 1e5]); }
            if (co.length > 1) rail.lines.push({ type: "Feature", geometry: { type: "LineString", coordinates: co }, properties: { g: f.c[i] < 0 ? 1 : 0, c: f.c[i] < 0 ? "#888888" : rail.idx.p[f.c[i]] } });
          });
        } catch { delete rail.got[id]; }
      }));
      if (need.length && map && map.getSource("rl")) map.getSource("rl").setData(FC(rail.lines));
    } catch {}   // 못 받으면 노선 없이
  }
  function fill() {
    if (!map || !want || !map.getSource("pl")) return;
    name(want);
    map.getSource("rs").setData(FC(rail.st)); map.getSource("rl").setData(FC(rail.lines));   // 폰에 저장된 역 자료가 지도보다 먼저 오면 rails() 가 못 넣음 → 여기서 한 번 더 (역 이름이 안 나오던 원인)
    map.getSource("pl").setData(FC(o.list().filter((p) => p !== want).map((p) => pt(p.lng, p.lat, { id: p.id, n: p.name, k: p.kind, g: p.grade }))));
    map.getSource("old").setData(FC(o.olds().map((x, i) => pt(x.lng, x.lat, { i }))));
    map.getSource("sel").setData(FC([pt(want.lng, want.lat, {})]));
    const me = o.me(); map.getSource("me").setData(FC(me ? [pt(me.lng, me.lat, {})] : []));
  }
  function build(p) {
    map = new maplibregl.Map({ container: box, style: style(), center: [p.lng, p.lat], zoom: START, maxPitch: 65, minZoom: 9, transformCameraUpdate: (c) => (c.pitch > tiltCap(c.zoom) ? { pitch: tiltCap(c.zoom) } : {}), maxZoom: 17.5, attributionControl: false, trackResize: false,
      pixelRatio: Math.min(2, devicePixelRatio || 1), fadeDuration: 150, localIdeographFontFamily: '-apple-system, "Apple SD Gothic Neo", "Malgun Gothic", sans-serif' });
    const e = document.createElement("div"); e.className = "realpin"; e.innerHTML = "<i></i><b></b>";
    marker = new maplibregl.Marker({ element: e, opacityWhenCovered: "1" }).setLngLat([p.lng, p.lat]).addTo(map);
    let rz = 0; new ResizeObserver(() => { clearTimeout(rz); rz = setTimeout(() => map.resize(), 140); }).observe(box);   // 지도 칸이 늘고 줄 때 매 프레임 다시 맞추면 버벅임 → 멈춘 뒤 한 번
    map.on("click", (ev) => {
      const b = [[ev.point.x - 14, ev.point.y - 14], [ev.point.x + 14, ev.point.y + 14]];
      const near = map.queryRenderedFeatures(b, { layers: ["pl", "plname", "old"] })
        .map((f) => { const q = map.project(f.geometry.coordinates); return { f, d: f.layer.id === "plname" ? 13 : Math.hypot(q.x - ev.point.x, q.y - ev.point.y) }; }).sort((a, z) => a.d - z.d)[0];
      if (!near) return;
      if (near.f.layer.id === "old") o.pickOld(o.olds()[near.f.properties.i]); else o.pick(near.f.properties.id);
    });
    for (const ev of ["dragend", "zoomend", "rotateend"]) map.on(ev, (x) => { if (x.originalEvent && shown) home.classList.add("on"); });
    map.on("movestart", () => shown && o.moving(true)); map.on("moveend", () => { o.moving(false); if (!shown) return;
      const c = map.getCenter(); rails(c.lng, c.lat);
      if (map.getZoom() < FLATZ) { if (map.getTerrain()) { cancelAnimationFrame(rise); map.setTerrain(null); } } else if (!map.getTerrain()) lift();  });
    map.on("error", () => {});   // 조각 하나 못 받은 것은 넘어감 (아예 안 되면 ready 가 시간 초과)
    map.getCanvas().addEventListener("webglcontextlost", () => { dead = true; hide(); });
    DARK.addEventListener("change", () => { map.setStyle(style(), { diff: false }); map.once("style.load", () => { fill(); if (shown) lift(true); }); });
  }
  const drawn = () => map.isStyleLoaded() && map.isSourceLoaded("o") && map.queryRenderedFeatures({ layers: ["road", "water", "alley"] }).length > 0;
  function ready(t, ms) {   // 첫 화면 조각이 다 그려질 때까지. 시간 안에 안 되면 false
    return new Promise((ok) => { const t0 = performance.now(); (function look() {
      if (t !== turn) return ok(false);
      let y = false; try { y = drawn(); } catch {}
      if (y) return ok(true);
      if (performance.now() - t0 > ms) return ok(false);
      setTimeout(look, 80);
    })(); });
  }
  function fly(p, ms) {
    const to = { center: [p.lng, p.lat], zoom: FAR, pitch: flat ? 0 : PITCH, bearing: flat ? 0 : TURN, padding: o.pad() };
    if (CALM.matches) { map.jumpTo(to); return lift(true); }
    map.easeTo({ ...to, duration: ms, easing: (x) => 1 - Math.pow(1 - x, 3), essential: true });
    pace(ms); const t = turn;
    map.once("moveend", () => { if (t === turn && shown) lift(); });
  }
  // 도착하면 땅 높이를 0에서 서서히 올림 (움직이는 동안 켜면 덜 받은 조각이 튀어 보임)
  function lift(now) {
    cancelAnimationFrame(rise);
    map._elevationFreeze = false;   // 가까운 가게로 옮긴 뒤 엔진이 카메라 높이를 묶어 두면, 고지대(평창 등)에서 카메라가 땅속에 들어가 지도가 안 보였음
    if (map.getTerrain()) map.triggerRepaint();
    if (flat || !map.getSource("dem") || map.getTerrain()) return;
    const W = box.clientWidth, H = box.clientHeight;
    if (!map.queryRenderedFeatures([[W * .15, H * .15], [W * .85, H * .85]], { layers: ["wood"] }).length) return;   // 산이 없는 도심은 땅 높이를 안 켬 (켜는 순간 가장 크게 멈칫함)
    const t = turn; map.setTerrain({ source: "dem", exaggeration: now ? LIFT : .001 });
    if (now) return;
    let t0 = 0; const wait = performance.now();
    (function step(ts) {
      if (t !== turn || !shown || !map.terrain) return;
      if (!t0) { if (map.isSourceLoaded("dem") || performance.now() - wait > 4000) t0 = performance.now(); return void (rise = requestAnimationFrame(step)); }
      const k = Math.min(1, (performance.now() - t0) / 900), e = 1 - Math.pow(1 - k, 3);
      map.terrain.exaggeration = Math.max(.001, LIFT * e); map.triggerRepaint();   // setTerrain 을 매번 부르면 새로 만들어 무거움
      if (k < 1) rise = requestAnimationFrame(step);
    })();
  }
  // 버벅이는 기기는 평면으로 (다음부터도)
  function pace(ms) {
    if (flat || Q === "3d") return;
    const id = ++watch, iv = []; let last = 0, end = performance.now() + ms;
    requestAnimationFrame(function f(ts) {
      if (id !== watch || document.hidden) return;
      if (last) iv.push(ts - last); last = ts;
      if (performance.now() < end) return requestAnimationFrame(f);
      iv.sort((a, b) => a - b);
      if (iv.length < 12 || iv[iv.length >> 1] > 45) { flat = true; try { localStorage.setItem("realFlat", "1"); } catch {} if (!want) return;
        map.setTerrain(null); map.setStyle(style(), { diff: false }); map.once("style.load", fill); map.easeTo({ pitch: 0, bearing: 0, duration: 500 }); }
    });
  }
  function name(p) {   // 누른 가게 이름표: 등급 글자 + 이름
    const e = marker.getElement(), b = e.lastChild, g = o.grade(p); e.dataset.g = g; b.textContent = p.name;
    if (g) b.insertAdjacentHTML("afterbegin", `<svg viewBox="-5 -5 10 10" aria-label="${g} 등급"><path d="${o.glyph[g]}"/></svg>`);
  }
  async function show(p) {
    if (dead || !p.lat || !p.lng) return hide();
    const t = ++turn, was = want; want = p; home.classList.remove("on"); cancelAnimationFrame(rise);
    try {
      if (!map) { await load(); if (t !== turn) return; if (!map) build(p); }
    } catch { if (window.maplibregl) dead = true; return; }   // WebGL 이 없는 기기
    rails(p.lng, p.lat);
    marker.setLngLat([p.lng, p.lat]); name(p);
    if (shown && was) { fill(); const far = Math.hypot(was.lng - p.lng, was.lat - p.lat); if (far < .05) return fly(p, 950); box.classList.remove("on"); cover = false; clearTimeout(coverT); document.body.classList.remove("realcover"); }
    map.stop(); map.setTerrain && map.isStyleLoaded() && map.getTerrain() && map.setTerrain(null);
    map.resize(); map.jumpTo({ center: [p.lng, p.lat], zoom: START, pitch: 0, bearing: 0, padding: o.pad() });
    const first = !show.did, t0 = performance.now(), ok = await ready(t, 7000);
    if (t !== turn) return;
    if (!ok) return hide(true);
    fill();
    const rest = (first ? 600 : 350) - (performance.now() - t0); if (rest > 0) await new Promise((r) => setTimeout(r, rest));   // SVG 지도가 먼저 다가간 뒤에 이어받음
    if (t !== turn) return;
    show.did = true; shown = true; cover = true; map.resize(); map.jumpTo({ padding: o.pad() });   // cover: 이때부터 밑의 SVG 는 그리지 않음
    document.body.classList.add("realmap"); box.classList.add("on");
    clearTimeout(coverT); coverT = setTimeout(() => { if (shown) { document.body.classList.add("realcover"); } }, 800);   // 다 나타나면 밑의 SVG 지도는 숨기고 그리기도 쉼
    fly(p, first ? 2600 : 1700);
  }
  // 한가할 때 미리 준비: 엔진 받기 → 숨은 채로 지도를 만들고 가까이·입체로 한 번 그려 봄 (처음 가게를 누를 때 몰리던 일)
  async function warm(p) {
    if (map || dead || want || (navigator.connection && navigator.connection.saveData)) return;
    const t = turn, nap = (ms) => new Promise((r) => setTimeout(r, ms));
    try {
      await load(); if (t !== turn || map) return;
      build(p); rails(p.lng, p.lat);
      if (!(await ready(t, 8000))) return;
      map.jumpTo({ zoom: FAR, pitch: flat ? 0 : PITCH }); await nap(300);
      if (!(await ready(t, 8000))) return;
      if (!flat) { map.setTerrain({ source: "dem", exaggeration: .001 }); await nap(900); if (t !== turn) return; map.setTerrain(null); }
      map.jumpTo({ zoom: START, pitch: 0 });
    } catch { if (window.maplibregl && !map) dead = true; }
  }
  function hide(keep) {
    turn++; watch++; if (!keep) want = null; shown = false; cover = false; clearTimeout(coverT); document.body.classList.remove("realcover"); cancelAnimationFrame(rise);
    document.body.classList.remove("realmap"); box.classList.remove("on"); home.classList.remove("on");
    if (map) map.stop();
    o.redraw();
  }
  return { show, hide, warm, refresh: fill, get on() { return shown; }, get cover() { return cover; }, get map() { return map; }, get flat() { return flat; } };
};
})();

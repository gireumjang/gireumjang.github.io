// 지도·자료 파일 캐시 (2026-12-18)
// ① 지도 자료(지도 경계 geo.js·geo/·dong/, 강·철도·큰길 water/·rail/·road/, 노포 old/) 중 주소에 ?v= 가 붙은 것
//    = 한 번 받으면 기기에 두고 바로 씀. 파일을 다시 만들면 index.html 쪽 ?v= 를 올리므로 새 주소 → 새로 받고 옛 것은 지움.
//    (season.js?v= 처럼 손으로 고치는 파일은 ?v= 를 깜빡해도 안 굳게 ②로 둠)
// ② 그 밖의 같은 사이트 파일(index.html, places.js …) = 늘 네트워크 먼저, 안 되면(지하·비행기) 마지막으로 받은 것.
// ③ /api/*, 다른 사이트(Supabase·카카오·네이버) = 손대지 않음.
const MAPDATA = /^\/(geo\.js$|(geo|dong|water|rail|road|old|vendor)\/)/;
const KEEP = "hanjeom-v1", SHELL = "hanjeom-shell-v1";

self.addEventListener("install", () => self.skipWaiting());
self.addEventListener("activate", (e) => e.waitUntil((async () => {
  for (const k of await caches.keys()) if (k !== KEEP && k !== SHELL) await caches.delete(k);
  await self.clients.claim();
})()));

self.addEventListener("fetch", (e) => {
  const req = e.request;
  if (req.method !== "GET") return;
  const url = new URL(req.url);
  if (url.origin !== location.origin || url.pathname.startsWith("/api/")) return;
  if (url.searchParams.has("v") && MAPDATA.test(url.pathname)) e.respondWith(versioned(req, url));
  else e.respondWith(networkFirst(req));
});

async function versioned(req, url) {
  const c = await caches.open(KEEP);
  const hit = await c.match(req);
  if (hit) return hit;
  const res = await fetch(req);
  if (res.ok) {
    await c.put(req, res.clone());
    // 같은 파일의 옛 버전은 지움
    for (const k of await c.keys()) { const u = new URL(k.url); if (u.pathname === url.pathname && u.search !== url.search) c.delete(k); }
  }
  return res;
}

async function networkFirst(req) {
  const c = await caches.open(SHELL);
  try {
    const res = await fetch(req);
    if (res.ok && res.type === "basic") c.put(req, res.clone());
    return res;
  } catch (err) {
    const hit = await c.match(req, { ignoreSearch: req.mode === "navigate" });
    if (hit) return hit;
    throw err;
  }
}

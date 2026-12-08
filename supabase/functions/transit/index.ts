// 배포용 대중교통 중계 (Supabase Edge Function).
// 로컬의 scripts/dev_server.py /api/transit 과 같은 일을 한다:
// 네이버 지도 대중교통 경로를 받아 화면에 필요한 요약만 돌려준다.
//
// 배포:  supabase functions deploy transit --no-verify-jwt
// 그 다음 app/config.js 의 transitProxy 에 https://<프로젝트>.supabase.co/functions/v1/transit 를 넣는다.

const COORD = /^-?\d{1,3}\.\d+,-?\d{1,3}\.\d+$/;
const WHEN = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}$/;  // 출발 시각 (한국 시간, 약속용)
// 내 GitHub Pages 주소만 허용 (다른 사이트가 이 중계를 쓰지 못하게)
const ALLOW = (Deno.env.get("ALLOW_ORIGIN") ?? "").split(",").map((s) => s.trim()).filter(Boolean);

const cors = (origin: string | null) => ({
  "Access-Control-Allow-Origin": origin && ALLOW.includes(origin) ? origin : ALLOW[0] ?? "",
  "Access-Control-Allow-Methods": "GET, OPTIONS",
  "Vary": "Origin",
});

// 네이버 지도 공유 링크 → 가게. naver.me 짧은 주소는 따라가서 최종 주소의 /place/123 를 읽는다.
// 네이버 주소만 받음 (다른 곳으로 요청을 보내는 데 쓰이지 않게)
const NAVER_HOST = /^(naver\.me|(m\.)?map\.naver\.com|(m\.|pcmap\.)?place\.naver\.com)$/;
const PLACE_ID = /(?:\/(?:place|restaurant|cafe|bakery|bar|food|accommodation|hairshop|hospital)\/|[?&](?:id|placeId|pinId)=)(\d{5,})/;
const MOBILE_UA = "Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Mobile/15E148 Safari/604.1";
async function placeLink(text: string) {
  const m = text.match(/https?:\/\/[^\s"'<>]+/);
  if (!m) return { ok: false, error: "no-link" };
  let url: URL;
  try { url = new URL(m[0]); } catch { return { ok: false, error: "no-link" }; }
  if (!NAVER_HOST.test(url.hostname)) return { ok: false, error: "not-naver" };
  let id = url.href.match(PLACE_ID)?.[1];
  try {
    if (!id) {   // 짧은 주소: 한 번에 한 단계씩 따라감 (네이버 밖으로 나가면 멈춤)
      let cur = url.href;
      for (let i = 0; i < 5 && !id; i++) {
        const r = await fetch(cur, { redirect: "manual", headers: { "User-Agent": MOBILE_UA } });
        const loc = r.headers.get("location");
        if (!loc) { id = (await r.text()).match(PLACE_ID)?.[1]; break; }
        const next = new URL(loc, cur);
        id = next.href.match(PLACE_ID)?.[1];
        if (!NAVER_HOST.test(next.hostname)) break;
        cur = next.href;
      }
    }
    if (!id) return { ok: false, error: "no-place" };
    const html = await (await fetch(`https://m.place.naver.com/place/${id}/home`, { headers: { "User-Agent": MOBILE_UA, "Accept-Language": "ko-KR,ko;q=0.9" } })).text();
    const base = html.indexOf(`"PlaceDetailBase:${id}"`);
    const name = base >= 0 ? html.slice(base, base + 600).match(/"name":"((?:[^"\\]|\\.)*)"/)?.[1] : undefined;
    const addr = html.match(/"roadAddress":"((?:[^"\\]|\\.)*)"/)?.[1];
    return { ok: true, id, name: name ? JSON.parse(`"${name}"`) : "", addr: addr ? JSON.parse(`"${addr}"`) : "" };
  } catch (e) {
    return id ? { ok: true, id, name: "", addr: "" } : { ok: false, error: String(e) };
  }
}

Deno.serve(async (req) => {
  const origin = req.headers.get("Origin");
  if (req.method === "OPTIONS") return new Response(null, { headers: cors(origin) });
  // 내 사이트에서 온 요청만 (주소가 안 붙은 요청도 막음 — 브라우저는 다른 사이트로 보낼 때 항상 Origin을 붙임)
  if (ALLOW.length && (!origin || !ALLOW.includes(origin))) return new Response("forbidden", { status: 403 });

  const u = new URL(req.url);
  // ?link=네이버 지도 공유 링크 → 가게 번호·이름·주소 (사진을 먼저 올릴 때, 아직 앱에 없는 가게)
  if (u.searchParams.has("link")) return Response.json(await placeLink(u.searchParams.get("link") ?? ""), { headers: cors(origin) });
  const start =u.searchParams.get("start") ?? "", goal = u.searchParams.get("goal") ?? "";
  if (!COORD.test(start) || !COORD.test(goal)) {
    return Response.json({ ok: false, error: "start/goal = lng,lat" }, { status: 400, headers: cors(origin) });
  }
  const q = new URLSearchParams({ start, goal, crs: "EPSG:4326", mode: "TIME", lang: "ko" });
  const when = u.searchParams.get("time") ?? "";
  if (WHEN.test(when)) q.set("departureTime", when);
  try {
    const r = await fetch(`https://map.naver.com/p/api/directions/pubtrans?${q}`, {
      headers: {
        "User-Agent": "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Safari/605.1.15",
        "Referer": "https://map.naver.com/",
      },
    });
    const d = await r.json();
    const p = d.paths?.[0];
    if (!p) return Response.json({ ok: false, status: d.status }, { headers: cors(origin) });
    const steps = (p.legs ?? []).flatMap((leg: any) => (leg.steps ?? []).map((st: any) => ({
      type: st.type,
      min: st.duration,
      name: st.routes?.[0]?.name ?? null,
      from: st.stations?.[0]?.displayName ?? null,
      to: st.stations?.at(-1)?.displayName ?? null,
    })));
    return Response.json({
      ok: true, min: p.duration, walk: p.walkingDuration, fare: p.fare,
      transfers: p.transferCount, kind: d.status, steps,
    }, { headers: { ...cors(origin), "Cache-Control": "public, max-age=300" } });
  } catch (e) {
    return Response.json({ ok: false, error: String(e) }, { status: 502, headers: cors(origin) });
  }
});

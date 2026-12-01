// 카카오 톡캘린더에 약속 넣기 (Supabase Edge Function).
// 앱이 카카오 동의 화면에서 받은 code + 약속 내용을 보내면:
//   code → 토큰 교환(REST 키 + Client Secret) → 톡캘린더 일정 만들기 → 토큰은 버림(저장 안 함)
//
// Secrets: KAKAO_REST_KEY, KAKAO_CLIENT_SECRET, ALLOW_ORIGIN(https://gireumjang.github.io,http://localhost:5173)
// Verify JWT 끔.

const ALLOW = (Deno.env.get("ALLOW_ORIGIN") ?? "").split(",").map((s) => s.trim()).filter(Boolean);
const REST = Deno.env.get("KAKAO_REST_KEY") ?? "";
const SECRET = Deno.env.get("KAKAO_CLIENT_SECRET") ?? "";
const UTC = /^\d{4}-\d{2}-\d{2}T\d{2}:[0-5][05]:00Z$/;   // 톡캘린더는 5분 단위만 받음

const cors = (origin: string | null) => ({
  "Access-Control-Allow-Origin": origin && ALLOW.includes(origin) ? origin : ALLOW[0] ?? "",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Access-Control-Allow-Headers": "content-type, apikey, authorization, x-client-info",
  "Vary": "Origin",
});
const str = (v: unknown, n: number) => (typeof v === "string" ? v.slice(0, n) : "");

Deno.serve(async (req) => {
  const origin = req.headers.get("Origin");
  const h = cors(origin);
  if (req.method === "OPTIONS") return new Response(null, { headers: h });
  if (!origin || !ALLOW.includes(origin)) return new Response("forbidden", { status: 403 });
  if (req.method !== "POST") return new Response("POST only", { status: 405, headers: h });
  const out = (o: unknown, status = 200) => Response.json(o, { status, headers: h });

  let b: any;
  try { b = await req.json(); } catch { return out({ ok: false, error: "bad json" }, 400); }
  const code = str(b.code, 500), redirect = str(b.redirect, 300), ev = b.event ?? {};
  // 돌아올 주소는 내 사이트 것만
  if (!code || !ALLOW.some((o) => redirect === o + "/" || redirect.startsWith(o + "/"))) return out({ ok: false, error: "bad request" }, 400);
  if (!UTC.test(ev.start) || !UTC.test(ev.end)) return out({ ok: false, error: "bad time" }, 400);

  // 1) code → 토큰
  const tk = await fetch("https://kauth.kakao.com/oauth/token", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded;charset=utf-8" },
    body: new URLSearchParams({ grant_type: "authorization_code", client_id: REST, client_secret: SECRET, redirect_uri: redirect, code }),
  }).then((r) => r.json()).catch((e) => ({ error: String(e) }));
  if (!tk.access_token) return out({ ok: false, step: "token", error: tk.error_code || tk.error || "token", msg: tk.error_description }, 400);

  // 2) 톡캘린더 일정 만들기
  const event: any = {
    title: str(ev.title, 50) || "약속",
    time: { start_at: ev.start, end_at: ev.end, time_zone: "Asia/Seoul", all_day: false, lunar: false },
    description: str(ev.desc, 5000),
    reminders: [60],
  };   // color: "YELLOW"은 카카오가 못 받음(-2) → 색은 안 넣음 (캘린더 기본색)
  const lat = Number(ev.lat), lng = Number(ev.lng);
  if (ev.place) event.location = { name: str(ev.place, 100), address: str(ev.addr, 200), ...(isFinite(lat) && isFinite(lng) && lat && lng ? { latitude: lat, longitude: lng } : {}) };
  // 카카오 문서 예시와 같게: calendar_id=primary & event=<JSON 문자열> (form)
  const create = (e: any) => {
    const body = `calendar_id=primary&event=${encodeURIComponent(JSON.stringify(e))}`;
    console.log("kcal event", JSON.stringify(e));
    return fetch("https://kapi.kakao.com/v2/api/calendar/create/event", {
      method: "POST",
      headers: { Authorization: `Bearer ${tk.access_token}`, "Content-Type": "application/x-www-form-urlencoded" },
      body,
    }).then(async (x) => ({ status: x.status, d: await x.json().catch(() => ({})) })).catch((err) => ({ status: 0, d: { msg: String(err) } }));
  };

  // 값 형식 오류(-2)면 하나씩 빼고 다시: 색 → 위치 → 알림 → 설명 → 마지막엔 이모지 뺀 제목 + 시간만
  const tries: string[] = [];
  let r = await create(event);
  const steps: [string, () => void][] = [
    ["color", () => delete event.color],
    ["location", () => delete event.location],
    ["reminders", () => delete event.reminders],
    ["description", () => delete event.description],
    ["emoji·all_day·lunar", () => { event.title = event.title.replace(/[^\p{L}\p{N}\s·.,()&'-]/gu, "").trim() || "약속"; event.time = { start_at: ev.start, end_at: ev.end, time_zone: "Asia/Seoul" }; }],
  ];
  for (const [name, fn] of steps) {
    if (r.d.event_id || r.d.code !== -2) break;
    tries.push(`${name} 빼기 전: ${r.d.msg ?? ""}`);
    fn();
    r = await create(event);
  }
  if (!r.d.event_id) console.log("kcal fail", r.status, JSON.stringify(r.d), tries);

  // 토큰은 바로 끊음 (저장 안 함)
  fetch("https://kapi.kakao.com/v1/user/logout", { method: "POST", headers: { Authorization: `Bearer ${tk.access_token}` } }).catch(() => {});

  if (r.d.event_id) return out({ ok: true, event_id: r.d.event_id, dropped: tries });
  return out({ ok: false, step: "calendar", status: r.status, error: r.d.code, msg: r.d.msg, tries }, 400);
});

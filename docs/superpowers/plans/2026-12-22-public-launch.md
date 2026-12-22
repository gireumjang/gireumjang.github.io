# 기름장 공개 준비 Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 인스타에서 링크로 온 사람이 쓰기 좋게 — 네이버 별점 숨김, 확인된 노포만, 가게 링크 바로 열기, '인스타에 올린 가게' 줄, 안내 말풍선, 사용량 알림.

**Architecture:** 앱은 `app/index.html` 한 파일(HTML·CSS·JS)이 전부라 거기를 고친다. 서버 저장은 Supabase(새 표 `insta`, 등급 표와 같은 권한). 노포 '확인 끝' 여부는 `scripts/verify_oldshops.py`의 `stamp()`가 `app/old/index.json`에 적는다. 설계: `docs/superpowers/specs/2026-12-22-public-launch-design.md`.

**Tech Stack:** 바닐라 JS(빌드 없음), Supabase JS, Python 3(스크립트), Node 24 + 헤드리스 Chrome(CDP)로 화면 확인.

**공통 규칙 (CLAUDE.md):** 파일 쓰기는 UTF-8·LF. 새 색 금지(`--cell`·`--fill`·`--label*`·`--glass-edge`·`--brand` 토큰만). 화면 바꾸면 375×812·1280×900 둘 다 확인, 로그인 안 함 기준. 가로 줄을 새로 만들면 `HSEL`에 넣기. 커밋 메시지 끝에 `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`. push는 `git push -q origin main || { git pull -q --rebase --autostash && git push -q origin main; }`(노포 확인 스크립트가 같은 저장소에 자동 커밋함).

**인스타 버튼(설계 6번)은 이 계획에 없음** — 본계 아이디를 2027-01-05에 `gireumjang`으로 바꾼 뒤 따로.

---

### Task 0: 화면 확인 도구

**Files:**
- Create: `scripts/shot.mjs`

- [ ] **Step 1: 스크립트 만들기** — 헤드리스 Chrome을 띄워 주소를 열고, 6초 기다린 뒤 JS를 돌리고(선택) 화면을 찍는다.

```js
// 화면 확인용: node scripts/shot.mjs <url> <out.png> <폭> <높이> [JS]
// JS 결과는 JSON으로 출력. 시작 화면을 기다리려고 6초 쉼. Windows 크롬 경로 기준.
import { spawn } from "child_process"; import fs from "fs"; import os from "os";
const [url, out, w, h, js] = process.argv.slice(2);
const CH = process.env.CHROME || "C:/Program Files/Google/Chrome/Application/chrome.exe";
const ch = spawn(CH, ["--headless=new", "--remote-debugging-port=9333", `--user-data-dir=${os.tmpdir()}/hanjeom-shot`, `--window-size=${w},${h}`, "about:blank"]);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
await sleep(1500);
const t = (await (await fetch("http://127.0.0.1:9333/json")).json()).find((x) => x.type === "page");
const ws = new WebSocket(t.webSocketDebuggerUrl); await new Promise((r) => (ws.onopen = r));
let id = 0; const pend = {};
ws.onmessage = (e) => { const m = JSON.parse(e.data); if (pend[m.id]) { pend[m.id](m.result); delete pend[m.id]; } };
const send = (method, params = {}) => new Promise((r) => { pend[++id] = r; ws.send(JSON.stringify({ id, method, params })); });
await send("Emulation.setDeviceMetricsOverride", { width: +w, height: +h, deviceScaleFactor: 2, mobile: +w < 720 });
await send("Page.navigate", { url }); await sleep(6000);
if (js) { const r = await send("Runtime.evaluate", { expression: js, awaitPromise: true, returnByValue: true }); console.log(JSON.stringify(r.result.value ?? r.exceptionDetails ?? r.result)); await sleep(1200); }
const s = await send("Page.captureScreenshot", { format: "png" }); fs.writeFileSync(out, Buffer.from(s.data, "base64"));
ch.kill(); process.exit(0);
```

- [ ] **Step 2: 돌려 보기**

```bash
python -m http.server 5191 --directory app &   # 다 쓰면 그 프로세스만 끔
node scripts/shot.mjs http://localhost:5191/ "$TEMP/t0.png" 390 844 "document.title"
```
Expected: `"기름장"` 출력, png 생김(시작 화면이 걷힌 첫 화면).

- [ ] **Step 3: 커밋** — `git add scripts/shot.mjs` → `git commit -m "화면 확인 도구 scripts/shot.mjs (헤드리스 크롬)"` → push.

---

### Task 1: 공개 화면에서 네이버 별점·후기 음식 숨기기

로그인 안 한 사람(`!cloudUser`)에겐 안 보이게. 계산(정렬·검색)은 그대로.

**Files:**
- Modify: `app/index.html` — `rowHTML`의 별점(약 3449줄), 상세 제목 `.drate`(약 3786줄), 상세 '후기에 많이 나온 음식' 막대(약 3803줄)

- [ ] **Step 1: 다른 곳에 별점이 보이는지 먼저 찾기**

Run: `grep -n "rrate\|drate\|★" app/index.html`
Expected: CSS 줄 + 3449(목록) + 3786(상세) 정도. 다른 화면(지도 이름표·카드)에 `★`가 더 있으면 그곳도 아래와 같은 조건으로 감쌀 것.

- [ ] **Step 2: 목록 줄 별점** — 3449줄의 `rate ? \`<span class="rrate">★ …` 를 `rate && cloudUser ? …` 로.

```js
    ${t ? `<span class="rt"><b>${fmtMin(t.min)}</b>${t.km.toFixed(1)}km</span>` : rate && cloudUser ? `<span class="rrate">★ ${rate.toFixed(1)}</span>` : ""}
```

- [ ] **Step 3: 상세 제목 별점** — 3786줄 `${rating ? \`<span class="drate">…` 를 `${rating && cloudUser ? …`.

- [ ] **Step 4: 상세 후기 음식 막대** — 3802줄의 즉시 실행 함수 첫 줄을:

```js
    ${(() => { const rm = cloudUser ? (p.reviewMenus || []).filter((m) => !Drink.isDrink(m.name)) : []; return rm.length ? `
```
(공개 화면에선 빈 배열 → 막대 전체가 안 나옴. 관리자 '등급 몰아 매기기' 화면의 `.ratemenu`는 로그인해야만 열리니 그대로.)

- [ ] **Step 5: 확인** — 로그인 안 한 상태로 아무 가게나 연다(목록 첫 줄 클릭).

```bash
node scripts/shot.mjs http://localhost:5191/ "$TEMP/t1.png" 390 844 "(async()=>{document.querySelector('.row.pc[data-id]').click();await new Promise(r=>setTimeout(r,1500));return [document.querySelectorAll('.rrate').length,!!document.querySelector('.drate'),[...document.querySelectorAll('.ghead')].some(g=>/후기에 많이/.test(g.textContent))]})()"
```
Expected: `[0,false,false]`. 화면에서 상세에 별점·막대 없이 '가게 정보'가 바로 이어지는지 본다. 1280 폭도 같은 명령으로.

- [ ] **Step 6: CLAUDE.md** — '구현·확인됨' 문단의 가게 상세 설명 끝에 한 줄: `2026-12-22 공개 준비: 로그인 안 한 화면엔 네이버 별점·'후기에 많이 나온 음식' 안 보임(계산엔 씀).`
- [ ] **Step 7: 커밋·push** — `git commit -m "공개 화면에서 네이버 별점·후기 음식 숨김 (로그인한 나만 보임)" -- app/index.html CLAUDE.md`

---

### Task 2: 노포는 네이버 확인 끝난 시·도만

'확인 끝' = 그 시·도 파일의 모든 줄에 네이버 번호(nid, 열 10번째)가 있음 (`--apply`는 확인된 곳 중 ok만 남기고, 아직 확인 안 한 줄은 nid 없이 남겨 둠 → 전부 확인되면 nid 없는 줄이 0).

**Files:**
- Modify: `scripts/verify_oldshops.py:132-138` (`stamp`)
- Modify: `app/index.html` — `oldNeed`(약 2227줄) 아래, `renderList`의 노포 안내(약 3590줄)
- Test: `scripts/test_stamp.py`

- [ ] **Step 1: 실패하는 테스트**

```python
# scripts/test_stamp.py — stamp()가 시·도마다 checked 를 맞게 적는지 (python -I -X utf8 scripts/test_stamp.py)
import json, sys, tempfile, pathlib
sys.path.insert(0, str(pathlib.Path(__file__).parent))
import verify_oldshops as v
d = pathlib.Path(tempfile.mkdtemp())
(d / "a.json").write_text(json.dumps({"rows": [["x"] * 9 + ["123"], ["y"] * 9 + ["456"]]}), encoding="utf-8")
(d / "b.json").write_text(json.dumps({"rows": [["x"] * 9 + ["123"], ["y"] * 9]}), encoding="utf-8")
(d / "index.json").write_text(json.dumps({"files": {"a": {}, "b": {}}}), encoding="utf-8")
v.OLD = d; v.stamp()
o = json.loads((d / "index.json").read_text(encoding="utf-8"))["files"]
assert o["a"]["checked"] is True, o
assert o["b"]["checked"] is False, o
print("ok")
```

- [ ] **Step 2: 돌려서 실패 확인** — `python -I -X utf8 scripts/test_stamp.py` → `KeyError: 'checked'`.

- [ ] **Step 3: `stamp()` 고치기** — 반복 안에 한 줄 추가:

```python
    for name, e in o["files"].items():
        raw = (OLD / f"{name}.json").read_bytes().replace(b"\r\n", b"\n")
        rows = json.loads(raw)["rows"]
        e["v"] = hashlib.md5(raw).hexdigest()[:8]; e["n"] = len(rows)
        e["checked"] = bool(rows) and all(len(r) > 9 and r[9] for r in rows)   # 네이버 확인이 끝난 시·도만 앱에서 엶
```

- [ ] **Step 4: 테스트 통과** — `python -I -X utf8 scripts/test_stamp.py` → `ok`.

- [ ] **Step 5: 지금 index.json에 적기** — 파일은 안 바꾸고 표시만:

```bash
python -I -X utf8 -c "import sys; sys.path.insert(0,'scripts'); import verify_oldshops as v; v.stamp()"
python -c "import json;print({k:v['checked'] for k,v in json.load(open('app/old/index.json',encoding='utf-8'))['files'].items()})"
```
Expected: 2026-12-22엔 모두 `False`(서울 확인 중). 서울이 끝나 `verify_all_oldshops.sh`가 `--apply`하면 자동으로 `True`.

- [ ] **Step 6: 앱 — 확인 안 된 시·도는 안 받기** — `oldNeed()` 바로 아래에 추가하고, `loadOld()`의 `for (const f of oldNeed())` 와 `oldReady`를 확인된 것만 보게:

```js
const oldOpen = (f) => !!OLDIDX && OLDIDX.files[f] && OLDIDX.files[f].checked === true;   // 네이버 확인 끝난 시·도만 (2026-12-22 공개 준비)
const oldWait = () => oldNeed().filter((f) => !oldOpen(f)).map((f) => OLDIDX.files[f].sido);   // 찾는 동네가 든 시·도 중 아직 확인 중인 곳
```
`loadOld` 안: `for (const f of oldNeed().filter(oldOpen)) {`
`oldReady`: `const oldReady = () => !!OLDIDX && oldNeed().filter(oldOpen).every((f) => oldFiles[f] === "done");`

- [ ] **Step 7: 앱 — '준비 중' 안내** — `renderList`에서 `if (state.old && state.q && oldReady() && !oh.length …` 줄 **바로 앞**에:

```js
  const ow = state.old && state.q && OLDIDX ? [...new Set(oldWait())] : [];
  if (ow.length) h += `<div class="oldhint">${ow.map(esc).join("·")} 노포는 아직 확인 중이에요 · 곧 열려요</div>`;
```
그리고 그 다음 '가볼 만한 노포가 없어요' 줄의 조건에 `&& !ow.length`를 붙여 두 안내가 겹치지 않게.

- [ ] **Step 8: 확인** — `을지로 노포` 검색.

```bash
node scripts/shot.mjs http://localhost:5191/ "$TEMP/t2.png" 390 844 "(async()=>{const q=document.querySelector('#q');q.value='을지로 노포';q.dispatchEvent(new Event('input',{bubbles:true}));await new Promise(r=>setTimeout(r,3000));return [...document.querySelectorAll('.oldhint')].map(x=>x.textContent)})()"
```
Expected (서울 확인 전): `["서울 노포는 아직 확인 중이에요 · 곧 열려요"]`, 빈 동그라미·'가볼 만한 노포' 목록 없음. 확인 후 상태는 `index.json`의 서울 `checked`를 잠시 `true`로 바꿔 보고 목록이 나오는지 본 뒤 되돌림(커밋하지 말 것).

- [ ] **Step 9: CLAUDE.md** — `verify_oldshops.py` 줄 끝에: `2026-12-22: stamp()가 시·도마다 checked(모든 줄에 nid)를 적고, 앱은 checked인 시·도만 노포를 보여 줌(나머지는 '○○ 노포는 아직 확인 중이에요').`
- [ ] **Step 10: 커밋·push** — `git commit -m "노포는 네이버 확인 끝난 시·도만 (나머지는 '확인 중이에요')" -- scripts/verify_oldshops.py scripts/test_stamp.py app/old/index.json app/index.html CLAUDE.md`

---

### Task 3: 가게 링크로 오면 시작 화면 건너뛰기, 다시 오면 짧게

**Files:**
- Modify: `app/index.html` — `window.SPLASH`(약 1093줄)

- [ ] **Step 1: 맨 앞 판단 추가** — `const still = …` 줄 바로 아래:

```js
  const direct = /^#p=/.test(location.hash);   // 가게 링크(스토리 링크 스티커 등)면 시작 화면 없이 그 가게 (2026-12-22)
  let seen = false; try { seen = localStorage.getItem("seenSplash") === "1"; localStorage.setItem("seenSplash", "1"); } catch {}
  const quick = direct || seen;   // 이 기기에서 본 적 있으면 짧게
```

- [ ] **Step 2: 짧게 끝내기** — `S.ready()` 첫 줄을 바꿔, `quick`이면 그림 없이 바로 걷기(가게 링크는 0, 다시 온 사람은 0.3초 뒤 서서히):

```js
    async ready() {
      if (quick) return void setTimeout(() => S.hide(), direct ? 0 : 300);
      if (still) return void setTimeout(S.leave, Math.max(0, 500 - (performance.now() - t0)));
```
`hide()`는 `S.clean()`으로 `intro`를 지워 홈 버튼 종지가 채워진 채로 보인다(방울은 안 날아감).

- [ ] **Step 3: 빈 종지 먼저 띄우기도 건너뜀** — `if (!still) setTimeout(() => { if (S.t1 || gone) return; …`의 조건을 `if (!still && !quick)`로.

- [ ] **Step 4: 확인 세 가지** (각각 새 프로필이라 `seenSplash` 없음 — shot.mjs의 `--user-data-dir`을 지우고 돌림: `rm -rf "$TEMP/hanjeom-shot"`)
  1. 첫 방문: `node scripts/shot.mjs http://localhost:5191/ "$TEMP/t3a.png" 390 844 "!!document.getElementById('splash')"` → `false`(6초 안에 다 끝남), 예전과 같은 움직임인지는 실제 크롬에서 눈으로.
  2. 다시 방문(프로필 안 지우고 한 번 더): JS를 `performance.now()`로 바꾸고 shot.mjs의 6초 대기를 1초로 임시로 줄여 `#splash`가 1초 안에 없어지는지.
  3. 가게 링크: 목록에서 아무 가게 id를 얻어 `http://localhost:5191/#p=<id>` — 1초 안에 상세가 열리고 시작 화면이 없어야 함.
- [ ] **Step 5: CLAUDE.md** — 로고 문단에: `2026-12-22: 가게 링크(#p=)면 시작 화면 없이 바로, 이 기기에서 본 적 있으면(localStorage seenSplash) 0.3초 뒤 걷힘 — 전체 움직임은 처음 한 번만.`
- [ ] **Step 6: 커밋·push** — `git commit -m "시작 화면: 가게 링크면 건너뛰고, 다시 온 기기는 짧게" -- app/index.html CLAUDE.md`

---

### Task 4: '인스타에 올린 가게' 줄

**Files:**
- Create: `supabase/insta.sql`
- Modify: `app/index.html` — `loadSays` 옆(약 2605줄)에 `loadInsta`, 처음 불러오는 곳(약 4810줄 `loadGrades();` 옆), `renderList` 첫 화면(약 3570줄 '기름장 픽' 위), 상세 관리자 칸(약 3793줄 `.graderow` 아래), 클릭 처리

- [ ] **Step 1: 표 만들기 SQL** (grades.sql과 같은 권한)

```sql
-- 「기름장」 인스타에 올린 가게 (2026-12-22). Supabase › SQL Editor 에 붙여 넣고 Run. 다시 실행해도 안전.
-- 누구나 읽기(첫 화면 '인스타에 올린 가게' 줄), 로그인한 본인만 넣고 지움.
create table if not exists public.insta (
  place_id  text primary key check (char_length(place_id) between 1 and 40),
  posted_on date not null default (now() at time zone 'Asia/Seoul')::date,
  owner     uuid not null default auth.uid() references auth.users (id) on delete cascade
);
alter table public.insta enable row level security;
drop policy if exists "insta: 누구나 보기" on public.insta;
create policy "insta: 누구나 보기" on public.insta for select to anon, authenticated using (true);
drop policy if exists "insta: 본인만 넣기" on public.insta;
create policy "insta: 본인만 넣기" on public.insta for insert to authenticated with check (owner = auth.uid());
drop policy if exists "insta: 본인만 지우기" on public.insta;
create policy "insta: 본인만 지우기" on public.insta for delete to authenticated using (owner = auth.uid());
grant usage on schema public to anon, authenticated;
revoke all on public.insta from anon, authenticated;
grant select on public.insta to anon, authenticated;
grant insert, delete on public.insta to authenticated;
```

- [ ] **Step 2: 사용자에게 SQL 실행 부탁** — 사용자가 Supabase SQL Editor에서 실행(내가 실행 못 함). 실행 전에도 앱은 동작해야 함(표가 없으면 줄이 안 보일 뿐).

- [ ] **Step 3: 불러오기** — `loadSays` 함수 뒤에:

```js
// ---------- 인스타에 올린 가게 (2026-12-22): insta 표 — 누구나 읽고, 로그인한 나만 켜고 끔 ----------
let insta = store.get("insta") || {};   // place_id → 'YYYY-MM-DD'
async function loadInsta() {
  if (!sb) return;
  const { data, error } = await sb.from("insta").select("place_id,posted_on");
  if (error || !data) return;   // 표가 아직 없으면 조용히
  insta = Object.fromEntries(data.map((r) => [r.place_id, r.posted_on])); store.set("insta", insta);
  renderList(); if (state.selected) renderDetail(state.selected);
}
async function toggleInsta(p) {
  if (!cloudUser) return;
  const on = !insta[p.id], today = new Date(Date.now() + 9 * 3600e3).toISOString().slice(0, 10);
  const { error } = on ? await sb.from("insta").upsert({ place_id: p.id, posted_on: today }) : await sb.from("insta").delete().eq("place_id", p.id);
  if (error) return toast("저장 못 했어요 · supabase/insta.sql 실행했는지 확인");
  if (on) insta[p.id] = today; else delete insta[p.id];
  store.set("insta", insta); renderList(); renderDetail(p);
  toast(on ? "인스타에 올린 가게에 넣었어요" : "인스타에 올린 가게에서 뺐어요");
}
const instaList = () => places.filter((p) => insta[p.id] && !isNV(p)).sort((a, b) => (insta[b.id] > insta[a.id] ? 1 : insta[b.id] < insta[a.id] ? -1 : 0));
```
`store`·`isNV`·`toast`는 이미 있는 것. 4810줄 `loadGrades();` 아래에 `loadInsta();`.

- [ ] **Step 4: 첫 화면 줄** — `renderList`에서 '기름장 픽' 줄(`const pk = pickList(scope);`) 바로 위, 같은 `if (!state.q && !state.old && …)` 블록 안 맨 앞에. 카드는 `pickCard`를 쓰되 한마디가 없을 수 있어 아래 함수로:

```js
    const ig = homeView ? instaList() : [];
    if (ig.length) h += `<div class="ghead">인스타에 올린 가게</div><div class="pickstrip">${ig.slice(0, 12).map(instaCard).join("")}</div>`;
```
`pickCard` 아래에:
```js
const instaCard = (p) => {   // 인스타에 올린 가게: 픽 카드와 같은 모양, 한마디가 없으면 업종·동
  const ph = photoNames(p)[0], say = says[p.id] && says[p.id].say;
  return `<button class="row pick" data-id="${esc(p.id)}">
    <span class="pkph">${ph ? `<img src="${photoSrc(p, ph)}" alt="" loading="lazy" draggable="false">` : `<i>${esc(p.name.replace(/\s+/g, "").slice(0, 2))}</i>`}</span>
    <span class="pkname"><span>${esc(p.name)}</span>${gradeBadge(gradeOf(p))}</span>
    <span class="pksay">${esc(say || p.kind || "")}</span>
    <span class="pkarea">${esc(p.area || p.region || "")}</span></button>`;
};
```
(`homeView`는 `renderList` 안에 이미 있는 변수 — 첫 화면일 때만. 12곳 넘는 '모두 보기'는 YAGNI로 일단 뺌: 올린 가게가 12곳을 넘으면 그때 추가.)

- [ ] **Step 5: 관리자 켜고 끄기** — 상세 `.nvbtn` 버튼 다음 줄에:

```js
      <button class="nvbtn" data-insta>${insta[p.id] ? `인스타에 올린 가게에서 빼기 · ${insta[p.id]}` : "인스타에 올렸어요 · 첫 화면 맨 위에"}</button>
```
상세 클릭 처리(`data-grade` 처리하는 곳, `grep -n 'dataset.grade' app/index.html`로 찾음) 옆에:
```js
  if (e.target.closest("[data-insta]")) return toggleInsta(state.selected);
```

- [ ] **Step 6: 확인** — 실제 계정에 쓰지 않게, 브라우저 콘솔에서 가짜로 채워 줄을 본다:

```bash
node scripts/shot.mjs http://localhost:5191/ "$TEMP/t4.png" 390 1400 "(async()=>{insta={[places[0].id]:'2026-12-22',[places[5].id]:'2026-12-20',[places[9].id]:'2026-12-21'};renderList();await new Promise(r=>setTimeout(r,800));const g=[...document.querySelectorAll('.ghead')].find(x=>x.textContent==='인스타에 올린 가게');return g?[...g.nextElementSibling.querySelectorAll('.pkname span:first-child')].map(x=>x.textContent):null})()"
```
Expected: 세 가게 이름이 날짜 최근 순(0번 → 9번 → 5번). `insta`가 `let`이라 콘솔에서 바꿀 수 있어야 함. 화면에서 줄 위치(제철 음식 칸 아래·기름장 픽 위)와 카드 모양 확인, 1280 폭도. PC 휠로 줄이 넘어가는지(`.pickstrip`은 이미 `HSEL`에 있음).
- [ ] **Step 7: CLAUDE.md** — 구조 표에 `supabase/insta.sql` 줄 추가(누구나 읽기·나만 쓰기, 첫 화면 '인스타에 올린 가게' 줄, 상세 관리자 버튼), '현재 상태'에 한 줄.
- [ ] **Step 8: 커밋·push** — `git commit -m "첫 화면 '인스타에 올린 가게' 줄 + 관리자 켜고 끄기 (supabase/insta.sql)" -- supabase/insta.sql app/index.html CLAUDE.md`

---

### Task 5: 안내 말풍선 (등급 배지·노포 칩)

**Files:**
- Modify: `app/index.html` — CSS(`.drate` 근처, 약 681줄), JS(`gradeBadge` 아래 약 2485줄), 칩 토글(약 2141줄), 검색 시작(약 2211줄)

- [ ] **Step 1: CSS** — `.drate` 줄 아래:

```css
/* 안내 말풍선 (2026-12-22): 등급 배지·노포 칩. 유리 바탕, 새 색 없음 */
#tip { position: fixed; z-index: 90; max-width: min(300px, calc(100vw - 24px)); padding: 9px 12px; border-radius: 12px; font-size: 13px; line-height: 1.45; color: var(--label); background: var(--sheet); border: 1px solid var(--glass-edge); box-shadow: 0 6px 24px rgba(0,0,0,.25); -webkit-backdrop-filter: blur(18px); backdrop-filter: blur(18px); opacity: 0; transform: translateY(4px); transition: opacity .18s, transform .18s; pointer-events: none; }
#tip.on { opacity: 1; transform: none; }
#tip b { font-weight: 700; margin-right: 4px; }
@media (prefers-reduced-motion: reduce) { #tip { transition: none; } }
```
(`--sheet`·`--glass-edge`가 라이트 모드에도 정의돼 있는지 `grep -n "\-\-sheet:\|\-\-glass-edge:" app/index.html`로 확인. 없으면 라이트는 `--cell` 사용.)

- [ ] **Step 2: JS 말풍선 하나** — `gradeBadge` 정의 아래:

```js
// 안내 말풍선 하나를 같이 씀 (2026-12-22 공개 준비). 4초 뒤나 다른 곳을 누르면 사라짐
const GRADE_TIP = { S: "또 갈 집", A: "괜찮은 집", B: "무난한 집", C: "아쉬운 집", X: "비추" };
let tipT = 0;
function showTip(el, html) {
  let t = document.getElementById("tip");
  if (!t) { t = document.createElement("div"); t.id = "tip"; t.setAttribute("role", "status"); document.body.appendChild(t); }
  t.innerHTML = html; t.classList.remove("on");
  const r = el.getBoundingClientRect(), w = t.offsetWidth, hh = t.offsetHeight, pad = 12;
  const x = Math.min(Math.max(pad, r.left + r.width / 2 - w / 2), innerWidth - w - pad);
  const y = r.top - hh - 8 > pad ? r.top - hh - 8 : r.bottom + 8;   // 위에 자리 없으면 아래
  t.style.left = x + "px"; t.style.top = y + "px";
  requestAnimationFrame(() => t.classList.add("on"));
  clearTimeout(tipT); tipT = setTimeout(hideTip, 4000);
}
function hideTip() { const t = document.getElementById("tip"); if (t) t.classList.remove("on"); }
// 등급 배지를 누르면 뜻만 (가게는 안 열림): 목록 줄 버튼보다 먼저 받으려고 capture
document.addEventListener("click", (e) => {
  const g = e.target.closest(".grade");
  if (g && !e.target.closest(".gpick, .bulkwrap")) {   // 관리자 등급 고르기 버튼·몰아 매기기 화면은 제외
    const k = [...g.classList].map((c) => c.match(/^g([SABCX])$/)).find(Boolean);
    if (k) { e.preventDefault(); e.stopPropagation(); return showTip(g, `<b>${gradeMark(k[1])}</b>${GRADE_TIP[k[1]]}`); }
  }
  hideTip();
}, true);
```
등급 칩 줄(S 67 같은 칩)은 누르면 거르기가 돼야 하므로, 칩 안의 배지가 `.grade` 클래스를 쓰는지 `grep -n "gchip\|data-grade-chip" app/index.html`로 확인하고 쓰면 `.closest(".chip")`일 때 말풍선을 안 띄우게 조건에 `&& !e.target.closest(".chip")` 추가.

- [ ] **Step 3: 노포 칩** — 2141줄 토글 처리 끝(`if (k === "old" && state.old && !state.q) setTimeout(…focus…)`) 다음에:

```js
    if (k === "old" && state.old && !localStorage.getItem("oldTipDone")) setTimeout(() => { const c = document.querySelector(".oldchip"); if (c) showTip(c, "동네나 역 이름을 같이 찾아보세요 · 예) 을지로 노포<br>빈 동그라미는 기름장도 아직 안 가 본 노포예요"); }, 120);
```
노포 검색을 한 번 하면 더 안 띄우게, 2211줄 `if (nopo) { state.old = true; …}`와 `keepOld`로 노포가 유지되는 경우에 `localStorage.setItem("oldTipDone", "1")`. (칩 토글이 다시 그리기로 `.oldchip`을 새로 만들 수 있어 120ms 뒤에 찾음.)

- [ ] **Step 4: 확인**
  1. 등급: 목록에서 배지 있는 줄의 `.grade`를 클릭 → `#tip.on` 생기고 상세는 안 열림.
  ```bash
  node scripts/shot.mjs http://localhost:5191/ "$TEMP/t5a.png" 390 844 "(async()=>{const g=document.querySelector('.row.pc .grade');g.click();await new Promise(r=>setTimeout(r,400));return [document.querySelector('#tip.on')?.textContent, !!state.selected]})()"
  ```
  Expected: `["S또 갈 집", false]` 같은 값(가게가 안 열림).
  2. 노포 칩: `.oldchip` 클릭 → 말풍선 두 줄이 칩 아래/위, 375px에서 화면 밖으로 안 나감(스크린샷으로).
  3. 4초 뒤 사라짐, 다른 곳 누르면 사라짐.
  4. 관리자 상세 등급 고르기(`.gpick`)는 그대로 동작(로그인 없이는 안 보이니 코드 확인만).
- [ ] **Step 5: CLAUDE.md** — 등급 문단에: `2026-12-22: 등급 배지를 누르면 말풍선(S 또 갈 집·A 괜찮은 집·B 무난한 집·C 아쉬운 집·⊘ 비추, showTip). 노포 칩을 켜면 찾는 방법 말풍선(노포 검색 한 번 하면 안 뜸, oldTipDone).`
- [ ] **Step 6: 커밋·push** — `git commit -m "안내 말풍선: 등급 배지 누르면 뜻, 노포 칩 켜면 찾는 방법" -- app/index.html CLAUDE.md`

---

### Task 7: 사용량 확인 알림 (관리자)

Supabase 사용량은 무료 등급에서 브라우저로 읽을 공개 API가 없음(관리 API는 개인 토큰이 필요해 앱에 넣으면 안 됨) → 설계의 대안: 매달 첫 로그인 때 알림 + 대시보드 링크.

**Files:**
- Modify: `app/index.html` — '👀 오늘 n명' 통계 화면(`hit_stats` 쓰는 곳, 약 2574줄), 로그인 처리(`cloudUser`가 정해지는 곳)

- [ ] **Step 1: 통계 화면에 링크 한 줄** — `hit_stats` 결과를 그리는 HTML 끝에:

```js
  `<a class="nvbtn" href="https://supabase.com/dashboard/project/oenmrkgudxjdenegjibj/usage" target="_blank" rel="noopener">Supabase 사용량 보기 · 사진 내보내기 한 달 5GB·DB 500MB 무료</a>`
```

- [ ] **Step 2: 매달 한 번 알림** — 로그인이 확인돼 `cloudUser`가 들어가는 곳(`grep -n "cloudUser = " app/index.html`) 바로 뒤에:

```js
  { const ym = new Date().toISOString().slice(0, 7); if (store.get("usageAsked") !== ym) { store.set("usageAsked", ym); setTimeout(() => toast("이번 달 Supabase 사용량 한 번 봐 주세요 · 👀 화면 맨 아래"), 2500); } }
```
- [ ] **Step 3: 확인** — 로그인은 시험에서 안 쓰므로 코드 읽기 + 콘솔에서 `store.set("usageAsked","2000-01")` 후 그 블록을 직접 실행해 토스트가 뜨는지.
- [ ] **Step 4: CLAUDE.md** — 방문자 수 줄에: `2026-12-22: 통계 맨 아래 'Supabase 사용량 보기' 링크, 매달 첫 로그인 때 확인 알림(usageAsked) — 80% 넘으면 Pro($25) 갈지 결정.`
- [ ] **Step 5: 커밋·push** — `git commit -m "관리자: 매달 Supabase 사용량 확인 알림 + 통계 화면 링크" -- app/index.html CLAUDE.md`

---

### 마무리
- [ ] 375×812·1280×900 전체 훑기(로그인 안 함): 첫 화면 → 가게 → 노포 검색 → 등급 말풍선.
- [ ] 테스트 서버 끄기(내가 띄운 것만).
- [ ] 메모리 `project_public_launch.md`에 끝난 단계 적기, 남은 것 = 인스타 버튼(2027-01-05 뒤).

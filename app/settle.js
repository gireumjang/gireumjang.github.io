// ---------- 정산(더치페이): 총 인원 + 차수(장소·금액·그 차수 인원) → 한 사람당 금액 → 카톡에 붙여 넣을 글 ----------
// 2026-12-14 간소화: 이름 입력 없앰. 인원수만 넣고, 먼저 간 사람이 있으면 그 차수 인원만 줄임
// 서버 저장 없음. 입력은 localStorage 'settle' (아이폰 웹앱이 잠들었다 깨면 새로 고침되므로)
// index.html 메인 스크립트와는 window.Settle 로만 이어짐 (버튼·뒤로가기·Esc)
(() => {
// 차수 이름 = "1차 고깃집" (장소는 마음대로 적음)
const label = (r, i) => { const n = (r.name || "").trim(); return /^\d+차/.test(n) ? n : `${i + 1}차${n ? " " + n : ""}`; };
const cnt = (c) => Math.max(1, Math.min(99, Math.floor(+c || 0) || 4));
const rn = (r, c) => Math.max(1, Math.min(c, Math.floor(+r.n || 0) || c));   // 차수 인원 (없으면 전원)

// 차수 몫 = 금액 ÷ 그 차수 인원, 100원 단위 올림. 금액 0 차수는 뺌
// full = 끝까지 있던 사람이 낼 돈, collected = 올림 때문에 실제 모이는 돈
function settleCalc({ count, rounds }) {
  const c = cnt(count), used = []; let total = 0, full = 0, collected = 0;
  rounds.forEach((r, i) => {
    const amt = Math.max(0, Math.floor(+r.amt || 0)); if (!amt) return;
    const n = rn(r, c), share = Math.ceil(amt / (n * 100)) * 100;
    total += amt; full += share; collected += share * n;
    used.push({ round: label(r, i), amt, n, share });
  });
  return { total, rounds: used, count: c, full, collected, same: used.every((x) => x.n === c) };
}
if (typeof module !== "undefined" && module.exports) { module.exports = { settleCalc }; return; }

const KEY = "settle";
const $ = (s) => document.querySelector(s);
const esc = (s) => String(s ?? "").replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
const won = (n) => Number(n).toLocaleString("ko-KR");
const blank = () => ({ name: "", amt: 0 });
const fresh = (count = 4) => ({ count, rounds: [blank()] });   // 새로 하기 해도 인원수는 그대로
function load() {
  try {
    const s = JSON.parse(localStorage.getItem(KEY));
    if (s && Array.isArray(s.rounds) && s.rounds.length) {
      // 예전(이름 방식) 저장분: 사람 수를 인원으로, 빠진 사람 수만큼 차수 인원을 줄임
      const count = cnt(s.count || (s.people && s.people.length));
      const rounds = s.rounds.map((r) => {
        const x = { name: r.name || "", amt: +r.amt || 0 };
        const n = r.n || (s.people && r.out && r.out.length ? s.people.filter((p) => !r.out.includes(p)).length : 0);
        if (n && n < count) x.n = n;
        return x;
      });
      return { count, rounds };
    }
  } catch {}
  return fresh();
}
let S = load();
const save = () => { try { localStorage.setItem(KEY, JSON.stringify(S)); } catch {} };
const page = () => $("#settlePage");
const on = () => page().classList.contains("on");
let tt = 0;
function toast(msg) { const t = $("#toast"); if (!t) return; t.textContent = msg; t.classList.add("on"); clearTimeout(tt); tt = setTimeout(() => t.classList.remove("on"), 2400); }

const step = (attr, v, min, max, big) => `<div class="sstep${big ? " big" : ""}">
  <button ${attr} data-d="-1" aria-label="한 명 줄이기" ${v <= min ? "disabled" : ""}>−</button><b>${v}<small>명</small></b><button ${attr} data-d="1" aria-label="한 명 늘리기" ${v >= max ? "disabled" : ""}>+</button></div>`;

function roundHTML(r, i) {
  const c = cnt(S.count), n = rn(r, c);
  return `<div class="sround">
    <div class="srtop"><b>${i + 1}차</b>
      <input class="swhere" data-name="${i}" maxlength="20" placeholder="어디서? (선택)" value="${esc(r.name)}" aria-label="${i + 1}차 장소" autocomplete="off" enterkeyhint="done">
      ${S.rounds.length > 1 ? `<button class="srdel" data-rdel="${i}" aria-label="${i + 1}차 지우기">✕</button>` : ""}</div>
    <div class="ssug" id="ssug${i}"></div>
    <div class="srbot">
      <label class="samt"><input data-amt="${i}" inputmode="numeric" placeholder="0" value="${r.amt ? won(r.amt) : ""}" aria-label="${i + 1}차 금액" autocomplete="off"><span>원</span></label>
      ${step(`data-nstep="${i}"`, n, 1, c)}
    </div>
    ${n < c ? `<div class="snote">${c}명 중 ${n}명만</div>` : ""}
  </div>`;
}
function render() {
  const c = cnt(S.count);
  $("#sBody").innerHTML = `
    <div class="vbar dbar"><button class="back" id="sClose">‹ 지도로</button></div>
    <div class="vtitle">🧾 정산</div>
    <div class="shero"><span>총 인원</span>${step("data-cstep", c, 1, 99, true)}</div>
    ${S.rounds.map(roundHTML).join("")}
    <button class="sadd" id="sRound">+ ${S.rounds.length + 1}차</button>
    <div id="sRes"></div>
    <button class="vbtn quiet" id="sReset">새로 하기</button>`;
  renderRes();
}
function renderRes() {
  const r = settleCalc(S);
  // 합계 막대는 body 바로 밑 (정산 화면은 올라오는 애니메이션 transform 때문에 안에 두면 fixed가 스크롤을 따라감)
  let bar = $("#sBar");
  if (!bar) { bar = document.createElement("div"); bar.className = "sbar"; bar.id = "sBar"; document.body.appendChild(bar); bar.addEventListener("click", (e) => { if (e.target.closest("#sCopy")) copy(); }); }
  if (!r.total) { $("#sRes").innerHTML = ""; bar.classList.remove("on"); return; }
  const d = new Date();
  // 영수증 모양 결과 (흰 종이·검정 글자·노란 합계)
  $("#sRes").innerHTML = `
    <div class="receipt">
      <div class="rch">정산서<small>${d.getMonth() + 1}월 ${d.getDate()}일 · ${r.count}명</small></div>
      ${r.rounds.map((x) => `<div class="rcl"><span>${esc(x.round)}</span><span>${won(x.amt)}원${r.same ? "" : ` ÷ ${x.n}명 = ${won(x.share)}원`}</span></div>`).join("")}
      <div class="rccut"></div>
      <div class="rct"><span>${r.same ? "한 사람당" : "끝까지 있던 사람"}</span><mark>${won(r.full)}원</mark></div>
      ${r.collected > r.total ? `<div class="rcn">100원 단위로 올려서 ${won(r.collected - r.total)}원 더 모여요</div>` : ""}
    </div>`;
  bar.innerHTML = `<div><small>${r.same ? "한 사람당" : "끝까지 있던 사람"}</small><b>${won(r.full)}원</b></div><button id="sCopy">복사</button>`;
  bar.classList.add("on");
}
function copyText() {
  const r = settleCalc(S);
  return [`🧾 정산 (총 ${won(r.total)}원 · ${r.count}명)`,
    ...r.rounds.map((x) => `${x.round} ${won(x.amt)}원${r.same ? "" : ` ÷ ${x.n}명 = ${won(x.share)}원`}`), "─────",
    `${r.same ? "한 사람당" : "끝까지 있던 사람"} ${won(r.full)}원`].join("\n");
}
async function copy() {
  const t = copyText();
  try { await navigator.clipboard.writeText(t); toast("복사했어요. 카톡에 붙여 넣으세요"); } catch { window.prompt("이 내용을 복사해 주세요", t); }
}

// 장소 칸: 적는 대로 내 저장 가게 이름을 아래에 띄움 (눌러서 채우기, 안 눌러도 적은 그대로)
function suggest(i, v) {
  const box = $("#ssug" + i); if (!box) return;
  const q = v.trim().replace(/\s/g, "");
  if (!q) { box.innerHTML = ""; return; }
  const hit = (window.PLACES || []).filter((p) => p.name.replace(/\s/g, "").includes(q) && p.name !== v.trim()).slice(0, 5);
  box.innerHTML = hit.map((p) => `<button data-sug="${i}" data-v="${esc(p.name)}">${esc(p.name)}<small>${esc(p.area || "")}</small></button>`).join("");
}
function show() { render(); page().classList.add("on"); page().scrollTop = 0; }
function hide() { page().classList.remove("on"); const b = $("#sBar"); if (b) b.classList.remove("on"); }
function open() { if (!(history.state && history.state.settle)) history.pushState({ settle: 1 }, ""); show(); }
function close() { if (history.state && history.state.settle) history.back(); else hide(); }

page().addEventListener("click", (e) => {
  const t = e.target.closest("button"); if (!t) return;
  if (t.id === "sClose") return close();
  if (t.id === "sReset") { S = fresh(cnt(S.count)); save(); render(); return; }
  if (t.dataset.cstep != null) {   // data-cstep 은 값이 없어 "" → != null 로 봐야 함
    S.count = Math.max(1, Math.min(99, cnt(S.count) + +t.dataset.d)); S.rounds.forEach((r) => { if (r.n >= S.count) delete r.n; }); save(); render(); return; }
  if (t.dataset.nstep != null) {
    const r = S.rounds[+t.dataset.nstep], c = cnt(S.count);
    r.n = Math.max(1, Math.min(c, rn(r, c) + +t.dataset.d)); if (r.n === c) delete r.n; save(); render(); return;
  }
  if (t.dataset.sug != null) { const i = +t.dataset.sug; S.rounds[i].name = t.dataset.v; save(); page().querySelector(`[data-name="${i}"]`).value = t.dataset.v; $("#ssug" + i).innerHTML = ""; renderRes(); return; }
  if (t.id === "sRound") {
    S.rounds.push(blank()); save(); render();
    const inp = page().querySelector(`[data-amt="${S.rounds.length - 1}"]`); inp.focus(); inp.scrollIntoView({ block: "center", behavior: "smooth" });
    return;
  }
  if (t.dataset.rdel != null) { S.rounds.splice(+t.dataset.rdel, 1); save(); render(); return; }
});
page().addEventListener("input", (e) => {
  const t = e.target;
  if (t.dataset.amt != null) {
    const d = t.value.replace(/\D/g, "").replace(/^0+/, "").slice(0, 9);
    S.rounds[+t.dataset.amt].amt = +d || 0; t.value = d ? won(+d) : "";
  } else if (t.dataset.name != null) { S.rounds[+t.dataset.name].name = t.value; suggest(+t.dataset.name, t.value); }
  else return;
  save(); renderRes();
});
page().addEventListener("keydown", (e) => {
  if (e.key === "Enter" && e.target.dataset.name != null && !e.isComposing) { e.preventDefault(); e.target.blur(); $("#ssug" + e.target.dataset.name).innerHTML = ""; }
  if (e.key === "Enter" && e.target.dataset.amt != null) { e.preventDefault(); e.target.blur(); }
});

window.Settle = { open, show, hide, close, on };
// 정산 화면에서 새로 고침됐으면(아이폰 웹앱이 깨어날 때 등) 그대로 정산 화면
if (history.state && history.state.settle) show();
})();

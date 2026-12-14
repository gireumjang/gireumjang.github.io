// ---------- 정산(더치페이): 차수마다 있던 사람끼리 N빵, 사람별 금액 → 카톡에 붙여 넣을 글 ----------
// 서버 저장 없음. 입력은 localStorage 'settle' (아이폰 웹앱이 잠들었다 깨면 새로 고침되므로)
// index.html 메인 스크립트와는 window.Settle 로만 이어짐 (버튼·뒤로가기·Esc)
(() => {
// 차수 이름 = "1차 고깃집" (어디서 먹었는지는 마음대로 적음, 2026-12-14)
const label = (r, i) => { const n = (r.name || "").trim(); return /^\d+차/.test(n) ? n : `${i + 1}차${n ? " " + n : ""}`; };

// 차수 몫 = 금액 ÷ 참여 인원, 100원 단위 올림. 금액 0·참여자 0명 차수는 뺌
function settleCalc({ people, rounds }) {
  const per = people.map((name) => ({ name, amount: 0, parts: [] }));
  const used = []; let total = 0;
  rounds.forEach((r, i) => {
    const who = per.filter((x) => !(r.out || []).includes(x.name));
    const amt = Math.max(0, Math.floor(+r.amt || 0));
    if (!amt || !who.length) return;
    const share = Math.ceil(amt / (who.length * 100)) * 100, round = label(r, i);
    total += amt; used.push({ round, amt, n: who.length, share });
    who.forEach((x) => { x.amount += share; x.parts.push({ round, share }); });
  });
  return { total, rounds: used, perPerson: per };
}
if (typeof module !== "undefined" && module.exports) { module.exports = { settleCalc }; return; }

const KEY = "settle";
const $ = (s) => document.querySelector(s);
const esc = (s) => String(s ?? "").replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
const won = (n) => Number(n).toLocaleString("ko-KR");
// 2026-12-14 개편: '나'는 처음부터 넣어 둠, 지난번 멤버는 'settleRecent'에 기억(불러오기 버튼)
const fresh = () => ({ people: ["나"], rounds: [{ name: "", amt: 0, out: [] }] });
const RECENT = "settleRecent";
const recent = () => { try { return JSON.parse(localStorage.getItem(RECENT)) || []; } catch { return []; } };
const remember = () => { const ps = S.people.filter((x) => x !== "나"); if (ps.length) try { localStorage.setItem(RECENT, JSON.stringify(ps)); } catch {} };
let openR = 0;   // 펼쳐 둔 차수 (나머지는 '1차 84,000원 · 4명' 한 줄로 접힘)
function load() {
  try { const s = JSON.parse(localStorage.getItem(KEY)); if (s && Array.isArray(s.people) && Array.isArray(s.rounds) && s.rounds.length) return s; } catch {}
  return fresh();
}
let S = load();
const save = () => { try { localStorage.setItem(KEY, JSON.stringify(S)); } catch {} };
const page = () => $("#settlePage");
const on = () => page().classList.contains("on");
let tt = 0;
function toast(msg) { const t = $("#toast"); if (!t) return; t.textContent = msg; t.classList.add("on"); clearTimeout(tt); tt = setTimeout(() => t.classList.remove("on"), 2400); }

function roundHTML(r, i) {
  const n = S.people.filter((x) => !r.out.includes(x)).length;
  if (i !== openR) return `<button class="sline" data-open="${i}"><b>${esc(label(r, i))}</b><span>${r.amt ? won(r.amt) + "원" : "금액 없음"} · ${n}명</span><i>›</i></button>`;
  return `<div class="vform sround">
    <div class="srhead"><b>${i + 1}차</b>${S.rounds.length > 1 ? `<button class="srdel" data-rdel="${i}">삭제</button>` : ""}</div>
    <input class="swhere" data-name="${i}" maxlength="20" placeholder="어디서? (예: 봉산집, 포차)" value="${esc(r.name)}" aria-label="${i + 1}차 장소" autocomplete="off" enterkeyhint="done">
    <div class="ssug" id="ssug${i}"></div>
    <div class="samt"><input data-amt="${i}" inputmode="numeric" placeholder="0" value="${r.amt ? won(r.amt) : ""}" aria-label="${esc(label(r, i))} 금액" autocomplete="off"><span>원</span></div>
    <div class="squick">${[10000, 50000, 100000].map((v) => `<button data-plus="${i}" data-v="${v}">+${v / 10000}만</button>`).join("")}<button data-plus="${i}" data-v="0">지우기</button></div>
    ${S.people.length
      ? `<div class="chips">${S.people.map((x) => `<button class="chip ${r.out.includes(x) ? "" : "on"}" data-tog="${i}" data-who="${esc(x)}">${esc(x)}</button>`).join("")}</div>
         <div class="scount">${n ? `${n}명이 나눠요 · 빠진 사람은 눌러서 빼요` : "나눌 사람을 골라 주세요"}</div>`
      : `<div class="scount">위에 이름을 넣으면 여기서 고를 수 있어요</div>`}
  </div>`;
}
function render() {
  $("#sBody").innerHTML = `
    <div class="vbar dbar"><button class="back" id="sClose">‹ 지도로</button></div>
    <div class="vtitle">🧾 정산</div>
    <div class="vsub">차수마다 있던 사람끼리 똑같이 나눠요</div>
    <div class="vform"><h4>누구누구 <small>${S.people.length}명</small></h4>
      <div class="lrow" style="margin-top:0"><input id="sName" maxlength="10" placeholder="이름" enterkeyhint="done" autocomplete="off"><button id="sAdd">추가</button></div>
      ${S.people.length ? `<div class="chips">${S.people.map((x, i) => `<button class="chip" data-del="${i}" aria-label="${esc(x)} 빼기">${esc(x)}<i>×</i></button>`).join("")}</div>` : ""}
      ${(() => { const rc = recent().filter((x) => !S.people.includes(x)); return rc.length ? `<button class="srecent" id="sRecent">지난번 멤버 불러오기 · ${rc.map(esc).join(", ")}</button>` : ""; })()}
      <div class="vmsg" id="sMsg"></div>
    </div>
    <div class="shead">차수</div>
    ${S.rounds.map(roundHTML).join("")}
    <button class="vbtn plain" id="sRound">+ ${S.rounds.length + 1}차 추가</button>
    <div id="sRes"></div>
    <button class="vbtn quiet" id="sReset">새로 하기</button>`;
  renderRes();
}
function renderRes() {
  const r = settleCalc(S);
  // 합계 막대는 body 바로 밑 (정산 화면은 올라오는 애니메이션 transform 때문에 안에 두면 fixed가 스크롤을 따라감)
  let bar = $("#sBar");
  if (!bar) { bar = document.createElement("div"); bar.className = "sbar"; bar.id = "sBar"; document.body.appendChild(bar); bar.addEventListener("click", (e) => { if (e.target.closest("#sCopy")) copy(); }); }
  if (!r.total || !S.people.length) { $("#sRes").innerHTML = `<div class="vnote sempty">이름과 금액을 넣으면 여기에 각자 낼 돈이 나와요</div>`; bar.classList.remove("on"); return; }
  const sum = r.perPerson.reduce((a, x) => a + x.amount, 0), d = new Date();
  // 영수증 모양 결과 (흰 종이·검정 글자·노란 합계)
  $("#sRes").innerHTML = `
    <div class="receipt">
      <div class="rch">기름장 정산서<small>${d.getMonth() + 1}월 ${d.getDate()}일</small></div>
      ${r.rounds.map((x) => `<div class="rcl"><span>${esc(x.round)}</span><span>${won(x.amt)}원 ÷ ${x.n}명</span></div>`).join("")}
      <div class="rccut"></div>
      ${r.perPerson.map((x) => `<div class="rcp"><div><b>${esc(x.name)}</b><small>${x.parts.map((p) => `${esc(p.round)} ${won(p.share)}`).join(" + ") || "없음"}</small></div><em>${won(x.amount)}원</em></div>`).join("")}
      <div class="rccut"></div>
      <div class="rct"><span>합계</span><mark>${won(r.total)}원</mark></div>
      ${sum > r.total ? `<div class="rcn">100원 단위로 올려서 ${won(sum - r.total)}원 더 모여요</div>` : ""}
    </div>`;
  const most = Math.max(...r.perPerson.map((x) => x.amount));
  bar.innerHTML = `<div><b>총 ${won(r.total)}원</b><small>${r.perPerson.filter((x) => x.amount).length}명 · 많이 낸 사람 ${won(most)}원</small></div><button id="sCopy">결과 복사</button>`;
  bar.classList.add("on");
}
function copyText() {
  const r = settleCalc(S);
  return [`🧾 정산 (총 ${won(r.total)}원)`, ...r.rounds.map((x) => `${x.round} ${won(x.amt)}원 ÷ ${x.n}명`), "─────",
    ...r.perPerson.filter((x) => x.amount).map((x) => `${x.name} ${won(x.amount)}원`)].join("\n");
}
async function copy() {
  const t = copyText();
  try { await navigator.clipboard.writeText(t); toast("복사했어요. 카톡에 붙여 넣으세요"); } catch { window.prompt("이 내용을 복사해 주세요", t); }
}
function addName() {
  const el = $("#sName"), n = el.value.trim();
  if (!n) return el.focus();
  if (S.people.includes(n)) { $("#sMsg").textContent = "이미 있는 이름이에요"; return el.select(); }
  S.people.push(n); save(); remember(); render(); $("#sName").focus();
}

// 장소 칸: 적는 대로 내 저장 가게 이름을 아래에 띄움 (눌러서 채우기, 안 눌러도 적은 그대로)
function suggest(i, v) {
  const box = $("#ssug" + i); if (!box) return;
  const q = v.trim().replace(/\s/g, "");
  if (q.length < 1) { box.innerHTML = ""; return; }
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
  if (t.id === "sAdd") return addName();
  if (t.id === "sCopy") return copy();
  if (t.id === "sReset") { remember(); S = fresh(); openR = 0; save(); render(); return; }
  if (t.id === "sRecent") { recent().forEach((x) => { if (!S.people.includes(x)) S.people.push(x); }); save(); render(); return; }
  if (t.dataset.sug != null) { const i = +t.dataset.sug; S.rounds[i].name = t.dataset.v; save(); page().querySelector(`[data-name="${i}"]`).value = t.dataset.v; $("#ssug" + i).innerHTML = ""; renderRes(); return; }
  if (t.dataset.open != null) { openR = +t.dataset.open; render(); return; }
  if (t.dataset.plus != null) {
    const r = S.rounds[+t.dataset.plus], v = +t.dataset.v;
    r.amt = v ? Math.min(999999999, (r.amt || 0) + v) : 0; save();
    const inp = page().querySelector(`[data-amt="${t.dataset.plus}"]`); inp.value = r.amt ? won(r.amt) : ""; renderRes(); return;
  }
  if (t.id === "sRound") {
    S.rounds.push({ name: "", amt: 0, out: [] }); openR = S.rounds.length - 1; save(); render();
    const inp = page().querySelector(`[data-amt="${S.rounds.length - 1}"]`); inp.focus(); inp.scrollIntoView({ block: "center", behavior: "smooth" });
    return;
  }
  if (t.dataset.del != null) {
    const n = S.people[+t.dataset.del];
    S.people.splice(+t.dataset.del, 1); S.rounds.forEach((r) => (r.out = r.out.filter((x) => x !== n)));
    save(); render(); return;
  }
  if (t.dataset.rdel != null) { S.rounds.splice(+t.dataset.rdel, 1); openR = Math.max(0, Math.min(openR, S.rounds.length - 1)); save(); render(); return; }
  if (t.dataset.tog != null) {
    const r = S.rounds[+t.dataset.tog], n = t.dataset.who;
    r.out = r.out.includes(n) ? r.out.filter((x) => x !== n) : [...r.out, n];
    save(); render(); return;
  }
});
page().addEventListener("input", (e) => {
  const t = e.target;
  if (t.dataset.amt != null) {
    const d = t.value.replace(/\D/g, "").replace(/^0+/, "").slice(0, 9);
    S.rounds[+t.dataset.amt].amt = +d || 0; t.value = d ? won(+d) : "";
  } else if (t.dataset.name != null) { S.rounds[+t.dataset.name].name = t.value; suggest(+t.dataset.name, t.value); }
  else if (t.id === "sName") { $("#sMsg").textContent = ""; return; }
  else return;
  save(); renderRes();
});
page().addEventListener("keydown", (e) => {
  if (e.key === "Enter" && e.target.id === "sName" && !e.isComposing) { e.preventDefault(); addName(); }
  if (e.key === "Enter" && e.target.dataset.name != null && !e.isComposing) { e.preventDefault(); e.target.blur(); $("#ssug" + e.target.dataset.name).innerHTML = ""; }
});

window.Settle = { open, show, hide, close, on };
// 정산 화면에서 새로 고침됐으면(아이폰 웹앱이 깨어날 때 등) 그대로 정산 화면
if (history.state && history.state.settle) show();
})();

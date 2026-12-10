// ---------- 정산(더치페이): 차수마다 있던 사람끼리 N빵, 사람별 금액 → 카톡에 붙여 넣을 글 ----------
// 서버 저장 없음. 입력은 localStorage 'settle' (아이폰 웹앱이 잠들었다 깨면 새로 고침되므로)
// index.html 메인 스크립트와는 window.Settle 로만 이어짐 (버튼·뒤로가기·Esc)
(() => {
const label = (r, i) => (r.name || "").trim() || `${i + 1}차`;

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
const fresh = () => ({ people: [], rounds: [{ name: "", amt: 0, out: [] }] });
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
  return `<div class="vform sround">
    <div class="srhead"><input data-name="${i}" maxlength="12" placeholder="${i + 1}차" value="${esc(r.name)}" aria-label="차수 이름" autocomplete="off">${S.rounds.length > 1 ? `<button class="srdel" data-rdel="${i}">삭제</button>` : ""}</div>
    <div class="samt"><input data-amt="${i}" inputmode="numeric" placeholder="금액" value="${r.amt ? won(r.amt) : ""}" aria-label="${esc(label(r, i))} 금액" autocomplete="off"><span>원</span></div>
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
    <div class="vform"><h4>누구누구</h4>
      <div class="lrow" style="margin-top:0"><input id="sName" maxlength="10" placeholder="이름" enterkeyhint="done" autocomplete="off"><button id="sAdd">추가</button></div>
      ${S.people.length ? `<div class="chips">${S.people.map((x, i) => `<button class="chip" data-del="${i}" aria-label="${esc(x)} 빼기">${esc(x)}<i>×</i></button>`).join("")}</div>` : ""}
      <div class="vmsg" id="sMsg"></div>
    </div>
    ${S.rounds.map(roundHTML).join("")}
    <button class="vbtn plain" id="sRound">+ ${S.rounds.length + 1}차 추가</button>
    <div id="sRes"></div>
    <button class="vbtn quiet" id="sReset">새로 하기</button>`;
  renderRes();
}
function renderRes() {
  const r = settleCalc(S);
  if (!r.total || !S.people.length) { $("#sRes").innerHTML = `<div class="vnote sempty">이름과 금액을 넣으면 여기에 각자 낼 돈이 나와요</div>`; return; }
  const sum = r.perPerson.reduce((a, x) => a + x.amount, 0);
  $("#sRes").innerHTML = `
    <div class="shead">각자 낼 돈 <span>총 ${won(r.total)}원</span></div>
    <div class="mcard sres">${r.perPerson.map((x) => `<div class="srow"><div><b>${esc(x.name)}</b><small>${x.parts.map((p) => `${esc(p.round)} ${won(p.share)}`).join(" + ") || "없음"}</small></div><em>${won(x.amount)}원</em></div>`).join("")}</div>
    ${sum > r.total ? `<div class="vnote">100원 단위로 올려서 ${won(sum - r.total)}원 더 모여요</div>` : ""}
    <button class="vbtn" id="sCopy">결과 복사</button>`;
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
  S.people.push(n); save(); render(); $("#sName").focus();
}

function show() { render(); page().classList.add("on"); page().scrollTop = 0; }
function hide() { page().classList.remove("on"); }
function open() { if (!(history.state && history.state.settle)) history.pushState({ settle: 1 }, ""); show(); }
function close() { if (history.state && history.state.settle) history.back(); else hide(); }

page().addEventListener("click", (e) => {
  const t = e.target.closest("button"); if (!t) return;
  if (t.id === "sClose") return close();
  if (t.id === "sAdd") return addName();
  if (t.id === "sCopy") return copy();
  if (t.id === "sReset") { S = fresh(); save(); render(); return; }
  if (t.id === "sRound") {
    S.rounds.push({ name: "", amt: 0, out: [] }); save(); render();
    const inp = page().querySelector(`[data-amt="${S.rounds.length - 1}"]`); inp.focus(); inp.scrollIntoView({ block: "center", behavior: "smooth" });
    return;
  }
  if (t.dataset.del != null) {
    const n = S.people[+t.dataset.del];
    S.people.splice(+t.dataset.del, 1); S.rounds.forEach((r) => (r.out = r.out.filter((x) => x !== n)));
    save(); render(); return;
  }
  if (t.dataset.rdel != null) { S.rounds.splice(+t.dataset.rdel, 1); save(); render(); return; }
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
  } else if (t.dataset.name != null) S.rounds[+t.dataset.name].name = t.value;
  else if (t.id === "sName") { $("#sMsg").textContent = ""; return; }
  else return;
  save(); renderRes();
});
page().addEventListener("keydown", (e) => {
  if (e.key === "Enter" && e.target.id === "sName" && !e.isComposing) { e.preventDefault(); addName(); }
});

window.Settle = { open, show, hide, close, on };
// 정산 화면에서 새로 고침됐으면(아이폰 웹앱이 깨어날 때 등) 그대로 정산 화면
if (history.state && history.state.settle) show();
})();

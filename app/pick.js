// ---------- 가게 상세 '안주 뽑기': 그 가게 메뉴(술·음료 뺀 것) 중 하나를 슬롯처럼 돌려 뽑음 ----------
// 메뉴는 네이버 가게 첫 화면 최대 8개. index.html 메인 스크립트와는 window.Pick.html(p) 로만 이어짐
(() => {
// 술·음료 거르기
const DRINK = /(맥주|생맥|비루|소주|하이볼|사케|와인|막걸리|동동주|위스키|칵테일|카시스|모히또|샹그리아|아이스티|식혜|수정과|보드카|데킬라|진토닉|고량주|이과두|청하|백세주|복분자|매화수|사이다|콜라|음료|에이드|주스|쥬스|커피|아메리카노|라떼|스무디|소다|토닉|탄산|생수|우롱|사와|츄하이|좋은데이|처음처럼|참이슬|일품진로|한라산|화요|논알콜|무알콜|beer|wine|soju|highball|sake|draft|IPA|에일|라거|필스너|\d+ml|\d+(\.\d+)?L\b|병\)|잔\)|1잔|한잔)/i;
// 맥주·소주 상표는 그 단어만 따로 있을 때만 ('테라스'·'카스테라'·'진로식당' 같은 이름은 음식)
const BRAND = /(^|[\s,/(])(테라|카스|켈리|클라우드|진로|하이트|오비|크러시|필라이트)($|[\s,/)])/;
const isDrink = (name) => { const n = String(name).replace(/\s*[+＋]\s*음료.*/, ""); return DRINK.test(n) || BRAND.test(n); };
function foodMenus(p) {
  const seen = new Set(), out = [];
  (p.menus || []).forEach((m) => { const n = (m.name || "").trim(); if (n && !seen.has(n) && !isDrink(n)) { seen.add(n); out.push(m); } });
  return out;
}

if (typeof module !== "undefined" && module.exports) { module.exports = { isDrink, foodMenus }; return; }

const $ = (s) => document.querySelector(s);
const esc = (s) => String(s ?? "").replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
const calm = () => matchMedia("(prefers-reduced-motion: reduce)").matches;
function pickHTML(p) {
  if (foodMenus(p).length < 3) return "";
  return `<div class="mpick" data-mpick="${esc(p.id)}"><div class="mpres" aria-live="polite"></div><button class="vbtn plain mpbtn">🎲 안주 뽑기</button></div>`;
}
const lastPick = {};
document.addEventListener("click", (e) => {
  const btn = e.target.closest(".mpbtn"); if (!btn) return;
  const box = btn.closest("[data-mpick]"), p = (window.PLACES || []).find((x) => String(x.id) === box.dataset.mpick);
  if (!p || box.dataset.spin) return;
  const menus = foodMenus(p); if (menus.length < 2) return;
  let k; do { k = Math.floor(Math.random() * menus.length); } while (menus.length > 1 && menus[k].name === lastPick[p.id]);
  lastPick[p.id] = menus[k].name;
  const res = box.querySelector(".mpres");
  const show = (m, done) => { res.innerHTML = `<b>${esc(m.name)}</b>${m.price ? `<small>${esc(m.price)}</small>` : ""}`; res.classList.toggle("done", !!done); };
  const finish = () => { delete box.dataset.spin; show(menus[k], true); btn.textContent = "🎲 다시 뽑기"; };
  box.classList.add("on");
  if (calm()) return finish();
  box.dataset.spin = 1;
  let i = Math.floor(Math.random() * menus.length), d = 50, total = 0;
  const tick = () => {
    i = (i + 1) % menus.length; show(menus[i]); total += d; d *= 1.13;
    if (total < 1500) setTimeout(tick, d); else setTimeout(finish, d);
  };
  tick();
});


window.Pick = { html: pickHTML, isDrink };
})();

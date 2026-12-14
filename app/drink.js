// ---------- 술·음료 거르기: '후기에 많이 나온 음식' 막대에서 술·음료를 뺄 때 씀 ----------
// (2026-12-10 '안주 뽑기'에서 쓰던 것. 안주 뽑기는 2026-12-14 뺌 — 되살리려면 커밋 d3f8a1b 이후의 pick.js)
// index.html 메인 스크립트와는 window.Drink.isDrink(name) 로만 이어짐
(() => {
// 술·음료 거르기
const DRINK = /(맥주|생맥|비루|소주|하이볼|사케|와인|막걸리|동동주|위스키|칵테일|카시스|모히또|샹그리아|아이스티|식혜|수정과|보드카|데킬라|진토닉|고량주|이과두|청하|백세주|복분자|매화수|사이다|콜라|음료|에이드|주스|쥬스|커피|아메리카노|라떼|스무디|소다|토닉|탄산|생수|우롱|사와|츄하이|좋은데이|처음처럼|참이슬|일품진로|한라산|화요|논알콜|무알콜|beer|wine|soju|highball|sake|draft|IPA|에일|라거|필스너|\d+ml|\d+(\.\d+)?L\b|병\)|잔\)|1잔|한잔)/i;
// 맥주·소주 상표는 그 단어만 따로 있을 때만 ('테라스'·'카스테라'·'진로식당' 같은 이름은 음식)
const BRAND = /(^|[\s,/(])(테라|카스|켈리|클라우드|진로|하이트|오비|크러시|필라이트)($|[\s,/)])/;
const isDrink = (name) => { const n = String(name).replace(/\s*[+＋]\s*음료.*/, ""); return DRINK.test(n) || BRAND.test(n); };

if (typeof module !== "undefined" && module.exports) { module.exports = { isDrink }; return; }
window.Drink = { isDrink };
})();

// 안주 뽑기 테스트: node scripts/test_pick.js
const assert = require("assert");
const { isDrink, foodMenus } = require("../app/pick.js");

// 술·음료 거르기
["맥주(330ml)", "참이슬, 처음처럼", "하이볼", "콜라(500ml)", "생막걸리", "나마비루(레드락생)", "원두커피", "카시스 오렌지", "카스", "테라 (500ml)", "소주/테라"].forEach((n) => assert.ok(isDrink(n), n));
["짜파게티", "스파게티", "미트볼", "우짬소섬세트+음료", "차돌박이", "녹차아이스크림", "소고기", "테라스 바베큐", "카스테라", "진로집 갈비"].forEach((n) => assert.ok(!isDrink(n), n));
assert.deepStrictEqual(foodMenus({ menus: [{ name: "삼겹살" }, { name: "소주" }, { name: "삼겹살" }, { name: "냉면" }] }).map((m) => m.name), ["삼겹살", "냉면"]);

console.log("ok");

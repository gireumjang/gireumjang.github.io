// 술자리 게임·안주 뽑기 테스트: node scripts/test_game.js
const assert = require("assert");
const { Q, CATS, isDrink, foodMenus, makeDeck } = require("../app/game.js");

// 카테고리마다 30문항, 빈 칸·중복 없음
CATS.forEach((c) => {
  assert.strictEqual(Q[c.key].length, 30, c.key);
  Q[c.key].forEach(([a, b]) => assert.ok(a && b && a !== b, `${c.key}: ${a} / ${b}`));
  assert.strictEqual(new Set(Q[c.key].map((x) => x.join("|"))).size, 30, `${c.key} 중복`);
});

// 술·음료 거르기
["맥주(330ml)", "참이슬, 처음처럼", "하이볼", "콜라(500ml)", "생막걸리", "나마비루(레드락생)", "원두커피", "카시스 오렌지", "카스", "테라 (500ml)", "소주/테라"].forEach((n) => assert.ok(isDrink(n), n));
["짜파게티", "스파게티", "미트볼", "우짬소섬세트+음료", "차돌박이", "녹차아이스크림", "소고기", "테라스 바베큐", "카스테라", "진로집 갈비"].forEach((n) => assert.ok(!isDrink(n), n));
assert.deepStrictEqual(foodMenus({ menus: [{ name: "삼겹살" }, { name: "소주" }, { name: "삼겹살" }, { name: "냉면" }] }).map((m) => m.name), ["삼겹살", "냉면"]);

// 덱: 본 건 빼고, 다 보면 그 카테고리 기록을 비우고 다시
const seen = new Set(["food:0", "food:1"]);
let d = makeDeck(["food"], seen);
assert.strictEqual(d.length, 28); assert.ok(!d.includes("food:0"));
const all = new Set(Q.food.map((_, i) => `food:${i}`).concat(["love:3"]));
d = makeDeck(["food"], all);
assert.strictEqual(d.length, 30); assert.ok(all.has("love:3") && !all.has("food:0"));
d = makeDeck(["food", "love"], new Set());
assert.strictEqual(d.length, 60);

console.log("ok");

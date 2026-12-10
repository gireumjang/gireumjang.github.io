// 정산 계산 테스트: node scripts/test_settle.js
const assert = require("assert");
const { settleCalc } = require("../app/settle.js");

const amounts = (r) => Object.fromEntries(r.perPerson.map((x) => [x.name, x.amount]));

// 1차 4명 12만 원, 2차 3명 6만 원 (지은은 1차만)
let r = settleCalc({ people: ["민수", "영희", "철수", "지은"], rounds: [
  { name: "", amt: 120000, out: [] },
  { name: "", amt: 60000, out: ["지은"] },
] });
assert.deepStrictEqual(amounts(r), { 민수: 50000, 영희: 50000, 철수: 50000, 지은: 30000 });
assert.strictEqual(r.total, 180000);
assert.deepStrictEqual(r.perPerson[3].parts, [{ round: "1차", share: 30000 }]);
assert.deepStrictEqual(r.rounds.map((x) => [x.round, x.amt, x.n, x.share]), [["1차", 120000, 4, 30000], ["2차", 60000, 3, 20000]]);

// 나누어떨어지지 않으면 100원 단위 올림
r = settleCalc({ people: ["a", "b", "c"], rounds: [{ name: "고깃집", amt: 100000, out: [] }] });
assert.deepStrictEqual(amounts(r), { a: 33400, b: 33400, c: 33400 });
assert.strictEqual(r.rounds[0].round, "고깃집");

// 금액 0, 참여자 0명인 차수는 빼고, 없는 사람이 out에 남아 있어도 무시. 차수 이름은 원래 순번
r = settleCalc({ people: ["a", "b"], rounds: [
  { name: "", amt: 0, out: [] },
  { name: "", amt: 5000, out: ["a", "b"] },
  { name: "", amt: 9000, out: ["없는사람"] },
] });
assert.deepStrictEqual(amounts(r), { a: 4500, b: 4500 });
assert.strictEqual(r.total, 9000);
assert.strictEqual(r.rounds[0].round, "3차");

// 사람이 없으면 빈 결과
r = settleCalc({ people: [], rounds: [{ name: "", amt: 10000, out: [] }] });
assert.strictEqual(r.total, 0); assert.deepStrictEqual(r.perPerson, []);

console.log("ok");

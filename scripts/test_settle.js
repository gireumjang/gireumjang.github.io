// 정산 계산 테스트: node scripts/test_settle.js (node 없으면 macOS jsc — CLAUDE.md 참고)
const assert = require("assert");
const { settleCalc } = require("../app/settle.js");

// 4명, 1차 12만(전원) → 한 사람당 30,000
let r = settleCalc({ count: 4, rounds: [{ name: "", amt: 120000 }] });
assert.strictEqual(r.total, 120000); assert.strictEqual(r.full, 30000); assert.strictEqual(r.same, true);

// 1차 12만(4명) + 2차 포차 5만(3명) → 30,000 + 16,700, 금액 0 차수는 뺌
r = settleCalc({ count: 4, rounds: [
  { name: "", amt: 120000 },
  { name: "포차", amt: 50000, n: 3 },
  { name: "", amt: 0 },
] });
assert.strictEqual(r.total, 170000); assert.strictEqual(r.full, 46700); assert.strictEqual(r.same, false);
assert.deepStrictEqual(r.rounds.map((x) => [x.round, x.n, x.share]), [["1차", 4, 30000], ["2차 포차", 3, 16700]]);
assert.strictEqual(r.collected, 120000 + 50100);

// 100원 단위 올림, 장소 이름이 '1차…'로 시작하면 그대로
r = settleCalc({ count: 3, rounds: [{ name: "1차 고깃집", amt: 100000 }] });
assert.strictEqual(r.full, 33400); assert.strictEqual(r.rounds[0].round, "1차 고깃집");

// 차수 인원이 전체보다 많으면 전체로, 인원 없으면 4명
r = settleCalc({ count: 2, rounds: [{ name: "", amt: 10000, n: 5 }] });
assert.strictEqual(r.full, 5000);
r = settleCalc({ rounds: [{ name: "", amt: 10000 }] });
assert.strictEqual(r.count, 4);

console.log("ok");

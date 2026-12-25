const assert = require("assert");
require("../games/alarm/past.js");
require("../games/alarm/key.js");
const M = require("../games/alarm/model.js");
const near = (a, b, tol, msg) => assert.ok(Math.abs(a - b) <= tol, `${msg || ""} ${a} vs ${b}`);

// --- tiny hand-computed example: honest 10, 20, 60; fraud 50, 90
const R = [[10, 0], [20, 0], [60, 0], [50, 1], [90, 1]];
const c = M.confusion(R, 50);
assert.deepStrictEqual([c.tp, c.fp, c.fn, c.tn, c.alarms], [2, 1, 0, 2, 3]);
near(c.precision, 2 / 3, 1e-12); near(c.accuracy, 0.8, 1e-12); near(c.recall, 1, 1e-12);
assert.strictEqual(M.cost(R, 50, 500, 10), 30);
assert.strictEqual(M.cost(R, 101, 500, 10), 1000);
assert.strictEqual(M.confusion(R, 101).precision, null);
assert.strictEqual(M.cost(R, 50, 500, 10), M.best(R, 500, 10).cost);
assert.strictEqual(M.best(R, 500, 10).t, 21, "ties go to the lowest line");
near(M.auc(R), 5 / 6, 1e-12);                        // 5 of the 6 fraud/honest pairs are ordered correctly
near(M.averagePrecision(R), 0.5 * 1 + 0.5 * (2 / 3), 1e-12);
assert.strictEqual(M.sweep(R, 500, 10).length, 102);
near(M.breakEven(500, 10), 0.02, 1e-12); near(M.breakEven(500, 100), 0.2, 1e-12);

// --- the data
[ALARM_PAST, ALARM_NOW].forEach((d) => {
  assert.strictEqual(d.length, 2000); assert.strictEqual(d.filter((r) => r[1] === 1).length, 40);
  assert.ok(d.every((r) => Number.isInteger(r[0]) && r[0] >= 0 && r[0] <= 100 && (r[1] === 0 || r[1] === 1)));
});
const a = M.best(ALARM_NOW, 500, 10), b = M.best(ALARM_NOW, 500, 100), none = M.confusion(ALARM_NOW, 101);
assert.deepStrictEqual([a.t, a.cost, a.alarms, a.tp], [41, 2690, 219, 39]); near(a.precision, 0.178, 0.0005);
assert.deepStrictEqual([b.t, b.cost, b.alarms, b.tp], [58, 12200, 52, 26]); near(b.precision, 0.5, 1e-12); near(b.accuracy, 0.98, 1e-12);
assert.strictEqual(M.cost(ALARM_NOW, 101, 500, 10), 20000); near(none.accuracy, 0.98, 1e-12);
const auc = M.auc(ALARM_NOW), ap = M.averagePrecision(ALARM_NOW);
// AUC cross-check by counting pairs
let win = 0; const F = ALARM_NOW.filter((r) => r[1]), H = ALARM_NOW.filter((r) => !r[1]);
F.forEach((f) => H.forEach((h) => { win += f[0] > h[0] ? 1 : f[0] === h[0] ? 0.5 : 0; }));
near(auc, win / (F.length * H.length), 1e-12);
assert.ok(auc > 0.9 && ap > 0.2 && ap < auc);

// --- validator
const ok = { t1: 41, t2: 58, g: 70, a: 98 };
assert.deepStrictEqual(M.clean(ok), ok);
assert.deepStrictEqual(M.clean(Object.assign({ extra: "<img>" }, ok)), ok, "unknown keys are dropped");
assert.ok(M.clean({ t1: 0, t2: 101, g: 0, a: 100 }));
[null, undefined, "x", 5, [], {}, { ...ok, t1: -1 }, { ...ok, t1: 102 }, { ...ok, t2: 4.5 }, { ...ok, t2: "58" }, { ...ok, g: 101 }, { ...ok, g: NaN },
  { ...ok, g: null }, { ...ok, a: "<script>" }, { ...ok, a: Infinity }, { t1: 1, t2: 2, g: 3 }].forEach((d) => assert.strictEqual(M.clean(d), null, JSON.stringify(d)));

console.log("alarm tests passed");
console.log("best $10", a.t, a.cost, a.alarms, a.tp, a.precision.toFixed(3), "| best $100", b.t, b.cost, b.alarms, b.tp, b.precision, "| AUC", auc.toFixed(4), "AP", ap.toFixed(4));
console.log("last month's best", M.best(ALARM_PAST, 500, 10).t, M.best(ALARM_PAST, 500, 100).t);

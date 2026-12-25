const assert = require("assert");
require("../games/fool/history.js");
const D = require("../games/fool/detector.js");
const M = require("../games/fool/model.js");
const near = (a, b, tol, msg) => assert.ok(Math.abs(a - b) <= tol, `${msg || ""} ${a} vs ${b}`);

assert.strictEqual(FOOL_HISTORY.length, 90);
assert.strictEqual(D.cFactor(1), 0); assert.strictEqual(D.cFactor(2), 1); near(D.cFactor(256), 10.2448, 1e-3);
// a tiny forest: the far point is isolated fastest
const f = D.forest([[0, 0], [0.1, 0.1], [0.2, 0], [0.1, 0.2], [5, 5]], 200, 1);
assert.ok(f.score([5, 5]) > 0.6 && f.score([5, 5]) > f.score([0.1, 0.1]));

// --- scores against the scikit-learn reference
const ref = [[60, 18, 0.41], [100, 18.5, 0.51], [130, 18.5, 0.54], [200, 18, 0.59], [500, 18, 0.64], [60, 3, 0.62], [1000, 3, 0.70], [6, 8, 0.42], [6, 18, 0.60]];
ref.forEach(([a, h, s]) => near(D.score(a, h), s, 0.02, `$${a} at ${h}`));
const all = FOOL_HISTORY.map((x) => D.score(...x)).sort((a, b) => a - b);
near((all[44] + all[45]) / 2, 0.47, 0.01, "median"); near(all[89], 0.68, 0.02); near(all[88], 0.67, 0.02);
const alarm = (a, h) => D.score(a, h) >= D.THRESHOLD;
assert.ok(!alarm(200, 18) && alarm(500, 18) && alarm(60, 3) && alarm(1000, 3) && !alarm(6, 8));
const fa = M.falseAlarms(FOOL_HISTORY);
assert.strictEqual(fa.rule, 0);
assert.deepStrictEqual(fa.single.map((x) => x[0]), [240, 310]);

// --- daily check
assert.deepStrictEqual(D.daily([[100, 8], [100, 12], [150, 18]]), { at: -1, why: null });
assert.deepStrictEqual(D.daily([[100, 8], [100, 12], [151, 18]]), { at: 2, why: "total" });
assert.deepStrictEqual(D.daily([[10, 8], [10, 9], [10, 10]]), { at: 2, why: "burst" });
assert.strictEqual(D.daily([[10, 8], [10, 9], [10, 10.1]]).at, -1);

// --- outcome: the first alarm blocks the card, only earlier purchases count
let o = M.outcome([[6, 8], [28, 13], [62, 18], [1000, 19], [6, 20]]);
assert.deepStrictEqual([o.rule.at, o.rule.stolen, o.single.at, o.single.stolen, o.full.at, o.full.stolen], [3, 96, 3, 96, 3, 96]);
// ordinary-looking purchases that add up to a strange day
o = M.outcome([[60, 8.5], [60, 13], [100, 17], [100, 19.5], [90, 20]]);
assert.ok(!o.single.blocked && !o.rule.blocked, "each purchase passes on its own");
assert.strictEqual(o.rule.stolen, 410); assert.strictEqual(o.single.stolen, 410);
assert.deepStrictEqual([o.full.at, o.full.why, o.full.stolen], [4, "total", 320]);
o = M.outcome([[500, 18], [1, 19], [1, 20], [1, 21], [1, 22]]);
assert.strictEqual(o.rule.blocked, false, "the rule is strictly above $500");
assert.strictEqual(o.single.at, 0); assert.strictEqual(o.full.stolen, 0); assert.strictEqual(o.full.why, "single");

// --- validator
const ok = { p: [[62, 18], [6, 8], [28.55, 13], [5000, 24], [1, 0]] };
assert.deepStrictEqual(M.clean(ok).p, [[1, 0], [6, 8], [28.55, 13], [62, 18], [5000, 24]]);
assert.strictEqual(ok.p[0][0], 62, "input not mutated");
assert.strictEqual(M.total(M.clean(ok).p), 5097.55);
const bad = (x) => ({ p: [x, [6, 8], [6, 8], [6, 8], [6, 8]] });
[null, undefined, 3, "x", {}, { p: "x" }, { p: [] }, { p: ok.p.slice(0, 4) }, { p: ok.p.concat([[1, 1]]) }, bad([0.5, 8]), bad([5001, 8]), bad([6.001, 8]), bad([6, -1]), bad([6, 24.1]),
  bad([6, 8.25]), bad(["6", 8]), bad([6, "<img>"]), bad([NaN, 8]), bad([6, Infinity]), bad([6]), bad([6, 8, 1]), bad(null)].forEach((d) => assert.strictEqual(M.clean(d), null, JSON.stringify(d)));
assert.strictEqual(M.clock(13.5), "13:30"); assert.strictEqual(M.clock(24), "24:00");

console.log("fool tests passed");
console.log("scores", ref.map(([a, h]) => `$${a}@${h} ${D.score(a, h).toFixed(3)}`).join(", "));
console.log("median", ((all[44] + all[45]) / 2).toFixed(3), "top", all[88].toFixed(3), all[89].toFixed(3), "threshold", D.THRESHOLD);

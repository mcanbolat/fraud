const assert = require("assert");
const P = require("../games/titanic/passengers.js");
const K = require("../games/titanic/key.js");
const T = require("../games/titanic/model.js");
const near = (a, b, tol, msg) => assert.ok(Math.abs(a - b) <= tol, `${msg || ""} ${a} vs ${b}`);

// passengers.js must not leak the outcome or the model
P.forEach((p) => { assert.ok(!("survived" in p) && !("p" in p), "answer leaked in passengers.js"); });
assert.strictEqual(P.length, 10); assert.deepStrictEqual(P.map((p) => p.label), T.LABELS);
assert.strictEqual(P[6].ageText, "5 months"); assert.strictEqual(P[1].ageText, "2 years"); assert.strictEqual(P[0].ageText, "22 years");
assert.strictEqual(P[8].name, "Mrs. Alexander Oskar Holverson (Mary Aline Towner)");

// formula reproduces the stored model probability for all 10
P.forEach((p) => near(K.prob(p.cls, p.sex, p.age), K.BY[p.label].p, 0.001, p.label));
assert.strictEqual(Object.values(K.BY).reduce((s, x) => s + x.survived, 0), 6);

// scoring
near(T.mae([10, 20, 30], [20, 20, 25]), 5, 1e-12);
near(T.rmse([10, 20, 30], [20, 20, 25]), Math.sqrt((100 + 0 + 25) / 3), 1e-12);
near(T.brier([100, 0, 50], [1, 0, 1]), (0 + 0 + 0.25) / 3, 1e-12);
near(T.brier([50, 50], [1, 0]), 0.25, 1e-12);
near(T.median([1, 9, 3, 4]), 3.5, 1e-12); near(T.quantile([1, 2, 3, 4, 5], 0.25), 2, 1e-12);
assert.deepStrictEqual(T.ranks([3, 1, 1, 2]), [4, 1, 1, 3]);
assert.ok(T.isValidProbs([0, 100, 1.5, 2, 3, 4, 5, 6, 7, 8], 10)); assert.ok(!T.isValidProbs([1, 2], 10)); assert.ok(!T.isValidProbs([101, 0, 0, 0, 0, 0, 0, 0, 0, 0], 10));
assert.ok(!T.isValidProbs(["5", 0, 0, 0, 0, 0, 0, 0, 0, 0], 10));

// paste parsing
const col01 = "0.979\n0.995\n0.543\n0.218\n0.935\n0.172\n0.496\n0.309\n0.164\n0.325";
let r = T.parsePaste(col01); assert.deepStrictEqual(r.values, [97.9, 99.5, 54.3, 21.8, 93.5, 17.2, 49.6, 30.9, 16.4, 32.5]); assert.strictEqual(r.scale, "0-1");
r = T.parsePaste("97.9\t99.5\t54.3\t21.8\t93.5\t17.2\t49.6\t30.9\t16.4\t32.5\r\n"); assert.strictEqual(r.values[0], 97.9); assert.strictEqual(r.scale, "0-100");
r = T.parsePaste("98, 99, 54, 22, 94, 17, 50, 31, 16, 33"); assert.strictEqual(r.values.length, 10); assert.strictEqual(r.values[9], 33);
r = T.parsePaste("1% 2% 3% 4% 5% 6% 7% 8% 9% 1%"); assert.strictEqual(r.values[0], 1);          // % sign means percent even if small
r = T.parsePaste("1 0 0 0 0 0 0 0 0 0"); assert.strictEqual(r.scale, "0-1");                    // all in 0..1 -> fractions
assert.ok(T.parsePaste("1 2 3").error); assert.ok(T.parsePaste("a b c d e f g h i j").error); assert.ok(T.parsePaste("1 2 3 4 5 6 7 8 9 150").error);
console.log("titanic tests passed");

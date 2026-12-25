const assert = require("assert");
require("../games/tree/train.js"); require("../games/tree/key.js");
const M = require("../games/tree/model.js");
const near = (a, b, tol, msg) => assert.ok(Math.abs(a - b) <= tol, `${msg || ""} ${a} vs ${b}`);

// --- tiny hand-computed example: fraud exactly when amount > 25
const tiny = [[10, 1, 0, 5, 5, 0], [20, 2, 0, 5, 5, 0], [30, 3, 1, 5, 5, 1], [40, 4, 1, 5, 5, 1]];
const s = M.cart(tiny, 1);
assert.deepStrictEqual(s.q, { f: "amount", c: 25 });
assert.strictEqual(M.treeAcc(s, tiny), 1);
// online: Yes means online; an empty group takes the parent's majority
const e = M.stats([{ f: "online", c: 0.5 }, { f: "amount", c: 0 }, null], tiny);
assert.strictEqual(e.yes.n, 2); assert.strictEqual(e.no.verdict, 0);
assert.strictEqual(e.yes.yes.n, 0); assert.strictEqual(e.yes.yes.verdict, 1);
assert.strictEqual(M.yes({ f: "amount", c: 20 }, tiny[1]), false, "Yes means strictly less than");

// --- the validator
const ok = { q: [{ f: "online", c: 0.5 }, { f: "age", c: 400 }, null] };
assert.deepStrictEqual(M.clean(ok), ok);
[null, 1, "x", [], {}, { q: [] }, { q: [null, null, null] }, { q: [{ f: "amount", c: "3" }, null, null] },
  { q: [{ f: "<img>", c: 1 }, null, null] }, { q: [{ f: "online", c: 3 }, null, null] }, { q: [{ f: "amount", c: -1 }, null, null] },
  { q: [{ f: "amount", c: NaN }, null, null] }, { q: [ok.q[0], 5, null] }, { q: [ok.q[0], null] }, { q: [ok.q[0], undefined, null] }]
  .forEach((bad) => assert.strictEqual(M.clean(bad), null, JSON.stringify(bad)));

// --- the data, against scikit-learn reference numbers
assert.strictEqual(TREE_TRAIN.length, 200); assert.strictEqual(TREE_TEST.length, 1000);
const t0 = Date.now(), best = M.bestThree(TREE_TRAIN);
assert.ok(Date.now() - t0 < 1500, "best-three search is fast");
const c = M.computer(TREE_TRAIN, TREE_TEST);
near(c.greedy.train, 0.765, 0.006, "greedy train"); near(c.greedy.test, 0.709, 0.006, "greedy test");
near(c.full.train, 1, 1e-9); near(c.full.test, 0.74, 0.02, "full test");
near(c.forest.train, 0.92, 0.04, "forest train"); near(c.forest.test, 0.825, 0.015, "forest test");
near(c.best.train, 0.89, 0.001, "best train"); near(c.best.test, 0.872, 0.03, "best test");
assert.strictEqual(best.correct, 178); assert.strictEqual(c.best.q[0].f, "online");
const ref = M.evaluate([{ f: "online", c: 0.5 }, { f: "age", c: 400 }, { f: "gap", c: 60 }], TREE_TRAIN, TREE_TEST);
near(ref.train, 0.89, 0.001); near(ref.test, 0.872, 0.001);
assert.strictEqual(c.curve.length, 10); assert.ok(c.curve[9].train > c.curve[9].test + 0.15, "overfitting shows");
console.log("tree: all tests passed", { greedy: [c.greedy.train, c.greedy.test], full: [c.full.train, c.full.test], best: [c.best.train, c.best.test], forest: [c.forest.train, c.forest.test] });

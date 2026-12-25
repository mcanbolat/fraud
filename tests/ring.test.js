const assert = require("assert");
require("../games/ring/claims.js"); require("../games/ring/links.js"); require("../games/ring/key.js");
const M = require("../games/ring/model.js");
const C = RING_CLAIMS.claims, L = RING_LINKS, KEY = RING_KEY;
const sorted = (a) => a.slice().sort((x, y) => x - y);

assert.strictEqual(C.length, 40); assert.strictEqual(KEY.length, 6);
assert.strictEqual(M.hits(M.redFlag(C), KEY), 0, "red-flag score finds none");
assert.deepStrictEqual(M.network(C, L), sorted(KEY), "network method finds exactly the ring");
assert.deepStrictEqual(M.items(L).filter((i) => i.claims.length > M.HUB).map((i) => i.kind), ["Repair shop", "Repair shop"]);

// --- the validator
const good = { picks: [101, 102, 103, 104, 105, 106] };
assert.deepStrictEqual(M.clean(good, C), good);
[null, 3, "x", [], {}, { picks: "101" }, { picks: [101] }, { picks: [101, 101, 103, 104, 105, 106] }, { picks: [101, 102, 103, 104, 105, 999] },
  { picks: ["101", 102, 103, 104, 105, 106] }, { picks: good.picks.concat(107) }].forEach((bad) => assert.strictEqual(M.clean(bad, C), null, JSON.stringify(bad)));

// --- layout: deterministic, finite, inside the box, no overlapping claim circles
const a = M.layout(C, L), b = M.layout(C, L);
assert.deepStrictEqual(a, b);
assert.strictEqual(a.nodes.filter((n) => n.type === "claim").length, 40);
assert.ok(a.nodes.every((n) => isFinite(n.x) && isFinite(n.y) && n.x >= 17 && n.x <= a.w - 17 && n.y >= 17 && n.y <= a.h - 17));
a.nodes.forEach((p, i) => a.nodes.slice(i + 1).forEach((q) => assert.ok(Math.hypot(p.x - q.x, p.y - q.y) > 30, `overlap ${p.key} ${q.key}`)));

// --- neighbours and drawing
const n = M.neighbours(a, "c102", new Set(["Repair shop"]));
assert.ok(n.has("c107") && n.has("c135") && !n.has("c133"));
assert.ok(!M.svg(a, { hidden: new Set(["Repair shop"]) }).includes("City Auto Repair"));
assert.ok(M.svg(a, { ring: KEY, picks: [101], focus: "c102", click: true }).includes('data-n="c101"'));
console.log("ring: all tests passed", { redFlag: M.redFlag(C), mostLinked: M.mostLinked(C, L), mostLinkedHits: M.hits(M.mostLinked(C, L), KEY) });

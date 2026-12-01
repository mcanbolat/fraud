const assert = require("assert");
require("../games/donations/data/taxpayers.js");
const D = require("../games/donations/model.js");
const near = (a, b, tol, msg) => assert.ok(Math.abs(a - b) <= tol, `${msg || ""} ${a} vs ${b}`);

// --- tiny hand-computed example: y = 1,2,4 on x = 0,1,2  (X = [1,x])
// slope = 1.5, intercept = 5/6 (0.8333); residuals = 1/6, -1/3, 1/6; SSE = 1/6; MSE = 1/6 (df 1)
// SST = 4.6667, R2 = 1 - (1/6)/(14/3) = 0.96428571; se(slope) = sqrt(MSE/Sxx) = sqrt((1/6)/2) = 0.288675; t = 5.19615
const m = D.ols([[1, 0], [1, 1], [1, 2]], [1, 2, 4]);
near(m.coef[1], 1.5, 1e-12); near(m.coef[0], 5 / 6, 1e-12);
near(m.resid[0], 1 / 6, 1e-12); near(m.resid[1], -1 / 3, 1e-12); near(m.resid[2], 1 / 6, 1e-12);
near(m.r2, 1 - (1 / 6) / (14 / 3), 1e-12); near(m.adjR2, 1 - (1 - m.r2) * 2 / 1, 1e-12);
near(m.se[1], Math.sqrt(1 / 12), 1e-12); near(m.t[1], 1.5 / Math.sqrt(1 / 12), 1e-9);
near(m.sigma, Math.sqrt(1 / 6), 1e-12);
// SD of residuals (mean 0): sqrt((1/36+1/9+1/36)/2) = sqrt(1/12)
near(m.stdResid[1], (-1 / 3) / Math.sqrt(1 / 12), 1e-12);
// t distribution: df=1 is Cauchy: P(|T|>1) = 0.5 ; P(|T|>5.19615) = 1 - 2/pi*atan(5.19615)
near(D.tTwoSided(1, 1), 0.5, 1e-9); near(m.p[1], 1 - 2 / Math.PI * Math.atan(5.19615242), 1e-9);
near(D.tCdf(0, 7), 0.5, 1e-12); near(D.tCdf(2.228139, 10), 0.975, 1e-5);   // t table: t(0.975, 10) = 2.2281
near(D.tTwoSided(2.0, 97), 0.0484, 5e-4);

// --- the dataset
assert.strictEqual(TAXPAYERS.length, 100);
const f = D.fit(), c = f.coef;
near(f.r2, 0.73, 0.02, "R2"); near(c[0], 1022, 30, "intercept"); near(c[1], 0.0236, 0.001, "income");
near(c[2], -1028, 40, "engineer"); near(c[3], 413, 40, "physician"); near(c[4], 241, 30, "female");
assert.ok(f.p[1] < 0.001);
assert.strictEqual(f.df, 95);
const sorted = f.taxpayers.slice().sort((a, b) => b.stdResid - a.stdResid);
const top5 = sorted.slice(0, 5), sixth = sorted[5];
assert.ok(top5[4].stdResid > 3, "smallest of top 5 should exceed 3");
assert.ok(sixth.stdResid < 1.5 && sixth.stdResid > 1.1, "6th about 1.3");
assert.strictEqual(f.taxpayers.filter((t) => Math.abs(t.stdResid) > 3).length, 5);
// none of the top-5 are teachers' or engineers' ... occupation sanity: none is a physician
assert.ok(top5.every((t) => t.occ !== "Physician"));
const S = D.strategies(f);
assert.deepStrictEqual(S.regression.ids.slice().sort((a, b) => a - b), top5.map((t) => t.id).sort((a, b) => a - b));
assert.strictEqual(S.regression.hits, 5);
assert.strictEqual(S.biggest.hits, 0, "biggest donations must not overlap the outliers");
assert.ok(S.ratio.hits >= 3 && S.ratio.hits <= 5);
assert.ok(S.biggest.ids.every((id) => f.taxpayers.find((t) => t.id === id).occ === "Physician"));
// studentized residuals agree closely in sign and rank at the top
assert.ok(top5.every((t) => t.studResid > 3));
assert.strictEqual(D.score([68, 25, 1, 2, 3], f).hits, 2);
assert.ok(D.isValidPicks([1, 2, 3, 4, 5]) && !D.isValidPicks([1, 2, 3, 4, 4]) && !D.isValidPicks([0, 1, 2, 3, 4]) && !D.isValidPicks([1, 2, 3, 4, 101]) && !D.isValidPicks("x"));
const s1 = D.fitSimple(); assert.ok(s1.r2 > 0.6 && s1.r2 < f.r2);

console.log("donations tests passed");
console.log("coef", c.map((x) => +x.toFixed(4)), "R2", +f.r2.toFixed(4), "adjR2", +f.adjR2.toFixed(4), "sigma", +f.sigma.toFixed(1));
console.log("top5", top5.map((t) => `#${t.id} ${t.stdResid.toFixed(2)}`).join(", "), "| 6th", `#${sixth.id} ${sixth.stdResid.toFixed(2)}`);
console.log("strategies", JSON.stringify(S));

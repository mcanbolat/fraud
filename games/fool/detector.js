// Fool the Detector — the two detectors. Holds the answers: the student page loads this file
// only after the instructor reveals. admin.html loads it before model.js.
(function (root) {
  const TREES = 300, SEED = 1, THRESHOLD = 0.60, DAY_LIMIT = 350, BURST_N = 3, BURST_HOURS = 2;

  function mulberry32(seed) {
    let s = seed >>> 0;
    return () => { s = (s + 0x6D2B79F5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  }
  // average path length of an unsuccessful search in a binary search tree of n points
  const cFactor = (n) => (n > 2 ? 2 * (Math.log(n - 1) + 0.5772156649015329) - 2 * (n - 1) / n : n === 2 ? 1 : 0);

  function grow(X, depth, limit, R) {
    if (depth >= limit || X.length <= 1) return { n: X.length };
    const feats = [];
    for (let f = 0; f < X[0].length; f++) {
      let lo = Infinity, hi = -Infinity;
      for (const x of X) { if (x[f] < lo) lo = x[f]; if (x[f] > hi) hi = x[f]; }
      if (hi > lo) feats.push([f, lo, hi]);
    }
    if (!feats.length) return { n: X.length };
    const [f, lo, hi] = feats[Math.floor(R() * feats.length)], v = lo + R() * (hi - lo);
    return { f, v, l: grow(X.filter((x) => x[f] <= v), depth + 1, limit, R), r: grow(X.filter((x) => x[f] > v), depth + 1, limit, R) };
  }
  // Every tree uses all rows (sample size = number of rows), so trees differ only by their random splits.
  function forest(X, trees, seed) {
    const R = mulberry32(seed), limit = Math.ceil(Math.log2(X.length));
    const T = Array.from({ length: trees }, () => grow(X, 0, limit, R));
    const path = (node, x) => { let d = 0; while (node.f !== undefined) { node = x[node.f] <= node.v ? node.l : node.r; d++; } return d + cFactor(node.n); };
    return { limit, score: (x) => { let s = 0; for (const t of T) s += path(t, x); return Math.pow(2, -(s / T.length) / cFactor(X.length)); } };
  }

  const features = (amount, hour) => [Math.log(amount), hour];
  let model = null;
  function score(amount, hour) {
    if (!model) model = forest(root.FOOL_HISTORY.map(([a, h]) => features(a, h)), TREES, SEED);
    return model.score(features(amount, hour));
  }

  // Daily pattern check: purchases must be in time order. Returns { at, why } for the
  // purchase at which a limit is first crossed, or { at: -1 }.
  function daily(p) {
    let total = 0;
    for (let i = 0; i < p.length; i++) {
      total += p[i][0];
      if (total > DAY_LIMIT + 1e-9) return { at: i, why: "total" };
      if (i >= BURST_N - 1 && p[i][1] - p[i - BURST_N + 1][1] <= BURST_HOURS + 1e-9) return { at: i, why: "burst" };
    }
    return { at: -1, why: null };
  }

  const api = { TREES, SEED, THRESHOLD, DAY_LIMIT, BURST_N, BURST_HOURS, mulberry32, cFactor, forest, features, score, daily };
  root.FOOL_DETECTOR = api;
  if (typeof module !== "undefined" && module.exports) module.exports = api;
})(typeof window !== "undefined" ? window : globalThis);

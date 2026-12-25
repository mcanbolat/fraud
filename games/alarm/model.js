// Set the Alarm — model. An alarm rings for every transaction with score >= line t
// (t = 0..101; 101 never rings). rows = [score 0-100, fraud 0/1].
// Works in the browser (window.ALARM) and in node (module.exports). The data files are passed in.
(function (root) {
  const DEFAULTS = {};
  const MISS = 500, CHECK1 = 10, CHECK2 = 100, NEVER = 101;

  function confusion(rows, t) {
    let tp = 0, fp = 0, fn = 0, tn = 0;
    for (const [s, y] of rows) { if (s >= t) { if (y) tp++; else fp++; } else { if (y) fn++; else tn++; } }
    const alarms = tp + fp, n = rows.length;
    return { t, tp, fp, fn, tn, alarms, n, frauds: tp + fn,
      precision: alarms ? tp / alarms : null, recall: tp + fn ? tp / (tp + fn) : null,
      fpr: fp + tn ? fp / (fp + tn) : null, accuracy: n ? (tp + tn) / n : null };
  }
  // every alarm is checked (cost `check`), every fraud below the line is missed (cost `miss`)
  function cost(rows, t, miss, check) { const c = confusion(rows, t); return c.alarms * check + c.fn * miss; }
  function sweep(rows, miss, check) {
    return Array.from({ length: NEVER + 1 }, (_, t) => { const c = confusion(rows, t); c.cost = c.alarms * check + c.fn * miss; return c; });
  }
  // cheapest line; among equal costs the lowest line
  function best(rows, miss, check) { return sweep(rows, miss, check).reduce((b, c) => (c.cost < b.cost ? c : b)); }
  // an alarm on one transaction pays off when p * miss > check
  const breakEven = (miss, check) => check / miss;

  // ---- ranking measures ----
  // points from the strictest line (nothing flagged) to the loosest (everything flagged)
  function roc(rows) {
    return sweep(rows, 0, 0).reverse().map((c) => ({ t: c.t, x: c.fpr, y: c.recall }))
      .filter((p, i, a) => i === 0 || p.x !== a[i - 1].x || p.y !== a[i - 1].y);
  }
  function auc(rows) {
    const p = roc(rows); let a = 0;
    for (let i = 1; i < p.length; i++) a += (p[i].x - p[i - 1].x) * (p[i].y + p[i - 1].y) / 2;
    return a;
  }
  function prPoints(rows) {                                // x = recall, y = precision
    return sweep(rows, 0, 0).reverse().filter((c) => c.alarms > 0).map((c) => ({ t: c.t, x: c.recall, y: c.precision }))
      .filter((p, i, a) => i === 0 || p.x !== a[i - 1].x || p.y !== a[i - 1].y);
  }
  function averagePrecision(rows) {                       // sum of precision * increase in recall
    let prev = 0, s = 0;
    for (const p of prPoints(rows)) { s += (p.x - prev) * p.y; prev = p.x; }
    return s;
  }

  // ---- submissions (the database does not check them) ----
  const intIn = (v, lo, hi) => typeof v === "number" && Number.isInteger(v) && v >= lo && v <= hi;
  const numIn = (v, lo, hi) => typeof v === "number" && isFinite(v) && v >= lo && v <= hi;
  function clean(d) {
    if (!d || typeof d !== "object" || Array.isArray(d)) return null;
    if (!intIn(d.t1, 0, NEVER) || !intIn(d.t2, 0, NEVER) || !numIn(d.g, 0, 100) || !numIn(d.a, 0, 100)) return null;
    return { t1: d.t1, t2: d.t2, g: d.g, a: d.a };
  }

  const api = { DEFAULTS, MISS, CHECK1, CHECK2, NEVER, confusion, cost, sweep, best, breakEven, roc, auc, prPoints, averagePrecision, clean };
  if (typeof module !== "undefined" && module.exports) module.exports = api; else root.ALARM = api;
})(typeof window !== "undefined" ? window : globalThis);

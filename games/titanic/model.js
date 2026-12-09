// Titanic game: scoring helpers and paste parsing. No answer key here (see key.js).
// Works in the browser (window.TITANIC) and in node (module.exports) for testing.
// All probabilities handed to these functions are in PERCENT (0 to 100); outcomes are 0 or 1.
(function (root) {
  const DEFAULTS = { n: 10 };
  const LABELS = "ABCDEFGHIJ".split("");
  const num = (x) => x != null && x !== "" && isFinite(x);
  const mean = (a) => a.length ? a.reduce((s, x) => s + x, 0) / a.length : null;
  const sorted = (a) => a.slice().sort((x, y) => x - y);
  function quantile(a, q) {                       // linear interpolation (Excel QUARTILE.INC)
    const s = sorted(a); if (!s.length) return null;
    const pos = (s.length - 1) * q, lo = Math.floor(pos), hi = Math.ceil(pos);
    return s[lo] + (s[hi] - s[lo]) * (pos - lo);
  }
  const median = (a) => quantile(a, 0.5);
  const sd = (a) => { if (a.length < 2) return 0; const m = mean(a); return Math.sqrt(a.reduce((s, x) => s + (x - m) * (x - m), 0) / (a.length - 1)); };

  // mean absolute error vs the model, in percentage points
  const mae = (est, model) => mean(est.map((e, i) => Math.abs(e - model[i])));
  const rmse = (est, model) => Math.sqrt(mean(est.map((e, i) => (e - model[i]) * (e - model[i]))));
  // Brier score vs actual outcomes (estimates in percent, outcomes 0/1); 0 is perfect, 0.25 is "always 50%"
  const brier = (est, outcome) => mean(est.map((e, i) => (e / 100 - outcome[i]) * (e / 100 - outcome[i])));

  // valid submission: exactly n numbers from 0 to 100
  const isValidProbs = (p, n) => Array.isArray(p) && p.length === (n || DEFAULTS.n) && p.every((x) => typeof x === "number" && isFinite(x) && x >= 0 && x <= 100);

  // Parse values pasted from Excel: separated by tabs, newlines, commas, semicolons or spaces; "%" allowed.
  // If every value is between 0 and 1 they are read as probabilities (0.97 -> 97%), otherwise as percents.
  // Returns { values: [percent, ...rounded to 1 decimal] } or { error }.
  function parsePaste(text, n) {
    n = n || DEFAULTS.n;
    const raw = String(text || "").split(/[\s,;]+/).filter((s) => s !== ""), hasPct = raw.some((s) => /%$/.test(s));
    const parts = raw.map((s) => s.replace(/%$/, ""));
    if (parts.length !== n) return { error: `Found ${parts.length} value${parts.length === 1 ? "" : "s"}; expected exactly ${n}.` };
    const v = parts.map(Number);
    if (v.some((x) => !isFinite(x))) return { error: "Some values are not numbers." };
    const asFraction = !hasPct && v.every((x) => x >= 0 && x <= 1);
    const pct = v.map((x) => Math.round((asFraction ? x * 100 : x) * 10) / 10);
    if (pct.some((x) => x < 0 || x > 100)) return { error: "Values must be between 0 and 1, or between 0 and 100." };
    return { values: pct, scale: asFraction ? "0-1" : "0-100" };
  }

  // rank (1 = best) of every row by ascending score, ties share the best rank
  function ranks(scores) { return scores.map((s) => 1 + scores.filter((x) => x < s - 1e-12).length); }

  const api = { DEFAULTS, LABELS, mean, median, sd, quantile, mae, rmse, brier, isValidProbs, parsePaste, ranks, num };
  if (typeof module !== "undefined" && module.exports) module.exports = api; else root.TITANIC = api;
})(typeof window !== "undefined" ? window : globalThis);

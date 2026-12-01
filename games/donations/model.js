// Audit the Donors (donations game) — model.
// OLS regression (donation ~ income + occupation + gender), Excel-style standard residuals,
// and the pick-scoring strategies. Works in the browser (window.DONATIONS, needs window.TAXPAYERS
// loaded first) and in node (module.exports) for testing. There is NO answer key here: the
// "outliers" are whatever the regression finds.
(function (root) {
  const DEFAULTS = { k: 5 };
  const N_MAX = 100;
  const COEF_NAMES = ["Intercept", "Income ($)", "Software engineer", "Physician", "Female"];

  // ---- linear algebra (small dense matrices) ----
  function invert(A) {                                   // Gauss-Jordan with partial pivoting
    const n = A.length, M = A.map((r, i) => r.concat(Array.from({ length: n }, (_, j) => (i === j ? 1 : 0))));
    for (let c = 0; c < n; c++) {
      let p = c; for (let r = c + 1; r < n; r++) if (Math.abs(M[r][c]) > Math.abs(M[p][c])) p = r;
      if (Math.abs(M[p][c]) < 1e-12) throw new Error("Singular matrix");
      [M[c], M[p]] = [M[p], M[c]];
      const d = M[c][c]; for (let j = 0; j < 2 * n; j++) M[c][j] /= d;
      for (let r = 0; r < n; r++) if (r !== c) { const f = M[r][c]; if (f) for (let j = 0; j < 2 * n; j++) M[r][j] -= f * M[c][j]; }
    }
    return M.map((r) => r.slice(n));
  }

  // ---- Student t distribution via the regularized incomplete beta ----
  function lgamma(x) {
    const g = [76.18009172947146, -86.50532032941677, 24.01409824083091, -1.231739572450155, 0.1208650973866179e-2, -0.5395239384953e-5];
    let y = x, t = x + 5.5; t -= (x + 0.5) * Math.log(t);
    let s = 1.000000000190015; for (let j = 0; j < 6; j++) s += g[j] / ++y;
    return -t + Math.log(2.5066282746310005 * s / x);
  }
  function betacf(a, b, x) {
    const TINY = 1e-300; let qab = a + b, qap = a + 1, qam = a - 1, c = 1, d = 1 - qab * x / qap;
    if (Math.abs(d) < TINY) d = TINY; d = 1 / d; let h = d;
    for (let m = 1; m <= 300; m++) {
      const m2 = 2 * m; let aa = m * (b - m) * x / ((qam + m2) * (a + m2));
      d = 1 + aa * d; if (Math.abs(d) < TINY) d = TINY; c = 1 + aa / c; if (Math.abs(c) < TINY) c = TINY; d = 1 / d; h *= d * c;
      aa = -(a + m) * (qab + m) * x / ((a + m2) * (qap + m2));
      d = 1 + aa * d; if (Math.abs(d) < TINY) d = TINY; c = 1 + aa / c; if (Math.abs(c) < TINY) c = TINY; d = 1 / d;
      const del = d * c; h *= del; if (Math.abs(del - 1) < 3e-16) break;
    }
    return h;
  }
  function betai(a, b, x) {                              // regularized incomplete beta I_x(a,b)
    if (x <= 0) return 0; if (x >= 1) return 1;
    const bt = Math.exp(lgamma(a + b) - lgamma(a) - lgamma(b) + a * Math.log(x) + b * Math.log(1 - x));
    return x < (a + 1) / (a + b + 2) ? bt * betacf(a, b, x) / a : 1 - bt * betacf(b, a, 1 - x) / b;
  }
  function tCdf(t, df) { const x = df / (df + t * t), p = 0.5 * betai(df / 2, 0.5, x); return t > 0 ? 1 - p : p; }
  function tTwoSided(t, df) { return betai(df / 2, 0.5, df / (df + t * t)); }

  // ---- OLS ----
  // X: n x k design matrix (rows arrays, including the constant column), y: n values.
  function ols(X, y, names) {
    const n = y.length, k = X[0].length, df = n - k;
    const XtX = Array.from({ length: k }, () => new Array(k).fill(0)), Xty = new Array(k).fill(0);
    for (let i = 0; i < n; i++) for (let a = 0; a < k; a++) { Xty[a] += X[i][a] * y[i]; for (let b = 0; b < k; b++) XtX[a][b] += X[i][a] * X[i][b]; }
    const inv = invert(XtX), beta = inv.map((r) => r.reduce((s, v, j) => s + v * Xty[j], 0));
    const pred = X.map((r) => r.reduce((s, v, j) => s + v * beta[j], 0)), resid = y.map((v, i) => v - pred[i]);
    const sse = resid.reduce((s, e) => s + e * e, 0), ybar = y.reduce((s, v) => s + v, 0) / n, sst = y.reduce((s, v) => s + (v - ybar) ** 2, 0);
    const mse = sse / df, se = inv.map((r, i) => Math.sqrt(mse * r[i])), tstat = beta.map((b, i) => b / se[i]);
    const p = tstat.map((t) => tTwoSided(t, df));
    const r2 = 1 - sse / sst, ssr = sst - sse;
    const rbar = resid.reduce((s, e) => s + e, 0) / n, sdRes = Math.sqrt(resid.reduce((s, e) => s + (e - rbar) ** 2, 0) / (n - 1));
    const sigma = Math.sqrt(mse);
    const lev = X.map((r) => { let h = 0; for (let a = 0; a < k; a++) for (let b = 0; b < k; b++) h += r[a] * inv[a][b] * r[b]; return h; });
    return {
      n, k, df, names: names || beta.map((_, i) => "x" + i), coef: beta, se, t: tstat, p, r2, adjR2: 1 - (1 - r2) * (n - 1) / df,
      multR: Math.sqrt(Math.max(0, r2)), sigma, sse, ssr, sst, F: (ssr / (k - 1)) / mse, Fp: betai(df / 2, (k - 1) / 2, df / (df + (k - 1) * (ssr / (k - 1)) / mse)),
      pred, resid, stdResid: resid.map((e) => e / sdRes),                 // Excel "Standard Residuals": residual / sample SD of residuals
      leverage: lev, studResid: resid.map((e, i) => e / (sigma * Math.sqrt(1 - lev[i])))   // internally studentized
    };
  }

  // ---- the taxpayers ----
  // row = [id, occupation, gender, income, donation]
  const rowsOf = (rows) => (rows || root.TAXPAYERS || []).map((r) => ({ id: r[0], occ: r[1], gender: r[2], income: r[3], donation: r[4] }));
  const design = (t) => [1, t.income, t.occ === "Software engineer" ? 1 : 0, t.occ === "Physician" ? 1 : 0, t.gender === "F" ? 1 : 0];

  // Full model, with per-taxpayer fields attached.
  function fit(rows) {
    const T = rowsOf(rows), m = ols(T.map(design), T.map((t) => t.donation), COEF_NAMES);
    m.taxpayers = T.map((t, i) => Object.assign({}, t, { pred: m.pred[i], resid: m.resid[i], stdResid: m.stdResid[i], studResid: m.studResid[i], ratio: t.donation / t.income }));
    return m;
  }
  // Simple regression donation ~ income only (for the comparison chart).
  function fitSimple(rows) {
    const T = rowsOf(rows), m = ols(T.map((t) => [1, t.income]), T.map((t) => t.donation), ["Intercept", "Income ($)"]);
    m.taxpayers = T.map((t, i) => Object.assign({}, t, { pred: m.pred[i], resid: m.resid[i], stdResid: m.stdResid[i] }));
    return m;
  }

  // ---- strategies: each returns the ids of the 5 (k) taxpayers it would audit ----
  const topBy = (T, key, k) => T.slice().sort((a, b) => key(b) - key(a) || a.id - b.id).slice(0, k).map((t) => t.id);
  const STRATEGIES = {
    biggest: (model, k) => topBy(model.taxpayers, (t) => t.donation, k || 5),
    ratio: (model, k) => topBy(model.taxpayers, (t) => t.ratio, k || 5),
    regression: (model, k) => topBy(model.taxpayers, (t) => t.stdResid, k || 5)
  };
  const hits = (picks, target) => { const s = new Set(target); return (picks || []).filter((id) => s.has(id)).length; };
  // Score a list of picks against the regression's k largest (positive) standard residuals: donations far ABOVE what the model predicts.
  function score(picks, model, k) { const target = STRATEGIES.regression(model, k); return { target, hits: hits(picks, target), hitIds: (picks || []).filter((id) => target.includes(id)) }; }
  function strategies(model, k) {
    k = k || 5; const target = STRATEGIES.regression(model, k), out = {};
    Object.keys(STRATEGIES).forEach((key) => { const ids = STRATEGIES[key](model, k); out[key] = { ids, hits: hits(ids, target) }; });
    return out;
  }
  const REASONS = { amount: "Largest amounts", ratio: "Large relative to income", occupation: "Unusual for the occupation", gut: "Gut feeling" };
  function isValidPicks(p, k) {
    k = k || 5; return Array.isArray(p) && p.length === k && new Set(p).size === k && p.every((x) => Number.isInteger(x) && x >= 1 && x <= N_MAX);
  }

  const api = { DEFAULTS, COEF_NAMES, REASONS, N_MAX, invert, lgamma, betai, tCdf, tTwoSided, ols, rowsOf, design, fit, fitSimple, STRATEGIES, hits, score, strategies, isValidPicks };
  if (typeof module !== "undefined" && module.exports) module.exports = api; else root.DONATIONS = api;
})(typeof window !== "undefined" ? window : globalThis);
